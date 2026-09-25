package com.gymio.subscription;

import com.gymio.common.enums.SubscriptionType;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.subscription.dto.BillingPortalSessionResponse;
import com.gymio.subscription.dto.CheckoutSessionResponse;
import com.gymio.subscription.dto.SubscriptionResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Customer;
import com.stripe.model.Event;
import com.stripe.model.EventDataObjectDeserializer;
import com.stripe.model.StripeObject;
import com.stripe.model.checkout.Session;
import com.stripe.net.Webhook;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Real Stripe-backed subscriptions (v2 only — see main, which never had a real payment
 * integration: the old {@code changeSubscription(type)} PUT just flipped a boolean with no
 * billing behind it). PREMIUM can only be entered via a completed Stripe Checkout Session and
 * only left via a canceled Stripe subscription (through the Billing Portal) — never by a raw
 * client request — so the local {@code subscriptions} table can never drift from what Stripe is
 * actually billing.
 */
@Service
public class SubscriptionService {

    private static final Logger log = LoggerFactory.getLogger(SubscriptionService.class);

    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final StripeProperties stripeProperties;

    public SubscriptionService(
            SubscriptionRepository subscriptionRepository, UserRepository userRepository, StripeProperties stripeProperties) {
        this.subscriptionRepository = subscriptionRepository;
        this.userRepository = userRepository;
        this.stripeProperties = stripeProperties;
    }

    @Transactional
    public SubscriptionResponse getCurrent(UUID userId) {
        return SubscriptionResponse.from(requireActive(userId));
    }

    @Transactional(readOnly = true)
    public Page<SubscriptionResponse> getHistory(UUID userId, Pageable pageable) {
        return subscriptionRepository.findByUserIdOrderByStartDateDesc(userId, pageable).map(SubscriptionResponse::from);
    }

    /** Creates (or reuses) a Stripe Customer for this user and starts a subscription-mode Checkout Session. */
    @Transactional
    public CheckoutSessionResponse createCheckoutSession(UUID userId) {
        requireStripeConfigured();
        Subscription active = requireActive(userId);
        if (active.getType() == SubscriptionType.PREMIUM) {
            throw new BusinessRuleException("subscription.already-premium", "Already on the PREMIUM plan");
        }

        String customerId = active.getStripeCustomerId();
        if (customerId == null) {
            customerId = createStripeCustomer(active.getUser());
            active.setStripeCustomerId(customerId);
            subscriptionRepository.save(active);
        }

        try {
            SessionCreateParams params = SessionCreateParams.builder()
                    .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                    .setCustomer(customerId)
                    .setSuccessUrl(stripeProperties.successUrl())
                    .setCancelUrl(stripeProperties.cancelUrl())
                    .putMetadata("userId", userId.toString())
                    .addLineItem(SessionCreateParams.LineItem.builder()
                            .setPrice(stripeProperties.premiumPriceId())
                            .setQuantity(1L)
                            .build())
                    .build();
            Session session = Session.create(params);
            return new CheckoutSessionResponse(session.getUrl());
        } catch (StripeException e) {
            log.error("Stripe checkout session creation failed for user {}", userId, e);
            throw new BusinessRuleException("stripe.error", "Could not start checkout with Stripe");
        }
    }

    /** Lets an existing Stripe customer manage or cancel their subscription on Stripe's own hosted portal. */
    @Transactional(readOnly = true)
    public BillingPortalSessionResponse createBillingPortalSession(UUID userId) {
        requireStripeConfigured();
        Subscription active = requireActive(userId);
        if (active.getStripeCustomerId() == null) {
            throw new BusinessRuleException(
                    "subscription.no-stripe-customer", "No Stripe customer yet - start a checkout first");
        }

        try {
            com.stripe.param.billingportal.SessionCreateParams params = com.stripe.param.billingportal.SessionCreateParams
                    .builder()
                    .setCustomer(active.getStripeCustomerId())
                    .setReturnUrl(stripeProperties.successUrl())
                    .build();
            com.stripe.model.billingportal.Session portalSession = com.stripe.model.billingportal.Session.create(params);
            return new BillingPortalSessionResponse(portalSession.getUrl());
        } catch (StripeException e) {
            log.error("Stripe billing portal session creation failed for user {}", userId, e);
            throw new BusinessRuleException("stripe.error", "Could not open the Stripe billing portal");
        }
    }

    /**
     * Verifies the signature (never trust the payload otherwise - anyone could POST a fake
     * "you're PREMIUM now" event) then reacts to the two events this integration cares about.
     * Both handlers are idempotent, since Stripe retries webhook deliveries.
     */
    @Transactional
    public void handleWebhookEvent(String payload, String signatureHeader) {
        requireStripeConfigured();
        Event event;
        try {
            event = Webhook.constructEvent(payload, signatureHeader, stripeProperties.webhookSecret());
        } catch (SignatureVerificationException e) {
            throw new BusinessRuleException("stripe.invalid-signature", "Invalid Stripe webhook signature");
        }

        EventDataObjectDeserializer deserializer = event.getDataObjectDeserializer();
        Optional<StripeObject> stripeObject = deserializer.getObject();
        if (stripeObject.isEmpty()) {
            log.warn("Stripe event {} ({}) could not be deserialized - likely an API version mismatch", event.getId(), event.getType());
            return;
        }

        switch (event.getType()) {
            case "checkout.session.completed" -> handleCheckoutCompleted((Session) stripeObject.get());
            case "customer.subscription.deleted" -> handleSubscriptionDeleted((com.stripe.model.Subscription) stripeObject.get());
            default -> log.debug("Ignoring unhandled Stripe event type {}", event.getType());
        }
    }

    private void handleCheckoutCompleted(Session session) {
        String userIdRaw = session.getMetadata() != null ? session.getMetadata().get("userId") : null;
        if (userIdRaw == null) {
            log.warn("checkout.session.completed for Stripe session {} carried no userId metadata", session.getId());
            return;
        }

        UUID userId = UUID.fromString(userIdRaw);
        Subscription active = requireActive(userId);
        if (active.getType() == SubscriptionType.PREMIUM) {
            return; // already applied - Stripe retried this delivery
        }

        Instant now = Instant.now();
        active.setEndDate(now);
        // saveAndFlush: see the identical comment in the old changeSubscription - the partial
        // unique index only allows one row per user with a null end_date.
        subscriptionRepository.saveAndFlush(active);

        Subscription next = new Subscription();
        next.setUser(active.getUser());
        next.setType(SubscriptionType.PREMIUM);
        next.setStartDate(now);
        next.setStripeCustomerId(session.getCustomer());
        next.setStripeSubscriptionId(session.getSubscription());
        subscriptionRepository.save(next);
    }

    private void handleSubscriptionDeleted(com.stripe.model.Subscription stripeSubscription) {
        Optional<Subscription> activeOpt =
                subscriptionRepository.findFirstByStripeSubscriptionIdAndEndDateIsNull(stripeSubscription.getId());
        if (activeOpt.isEmpty()) {
            log.warn("customer.subscription.deleted for unknown Stripe subscription {}", stripeSubscription.getId());
            return;
        }

        Subscription active = activeOpt.get();
        Instant now = Instant.now();
        active.setEndDate(now);
        subscriptionRepository.saveAndFlush(active);

        Subscription next = new Subscription();
        next.setUser(active.getUser());
        next.setType(SubscriptionType.FREE);
        next.setStartDate(now);
        // Keep the Stripe customer id - a future checkout for this user reuses the same customer
        // instead of creating a duplicate one.
        next.setStripeCustomerId(active.getStripeCustomerId());
        subscriptionRepository.save(next);
    }

    private String createStripeCustomer(User user) {
        try {
            CustomerCreateParams params = CustomerCreateParams.builder()
                    .setEmail(user.getEmail())
                    .setName(user.getDisplayName())
                    .putMetadata("userId", user.getId().toString())
                    .build();
            return Customer.create(params).getId();
        } catch (StripeException e) {
            log.error("Stripe customer creation failed for user {}", user.getId(), e);
            throw new BusinessRuleException("stripe.error", "Could not create a Stripe customer");
        }
    }

    private void requireStripeConfigured() {
        if (!stripeProperties.isConfigured()) {
            throw new BusinessRuleException("stripe.not-configured", "Stripe is not configured on this server");
        }
    }

    private Subscription requireActive(UUID userId) {
        return subscriptionRepository.findFirstByUserIdAndEndDateIsNull(userId).orElseGet(() -> {
            User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
            Subscription created = new Subscription();
            created.setUser(user);
            created.setType(SubscriptionType.FREE);
            created.setStartDate(Instant.now());
            return subscriptionRepository.save(created);
        });
    }
}
