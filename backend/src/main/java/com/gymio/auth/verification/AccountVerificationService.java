package com.gymio.auth.verification;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * E-mail confirmation and password reset. An unconfirmed account keeps full access (the app shows
 * a reminder banner); confirming only sets users.email_verified_at.
 */
@Service
public class AccountVerificationService {

    private static final Logger log = LoggerFactory.getLogger(AccountVerificationService.class);

    /** Minimum delay between two e-mails of the same kind for one account. */
    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);

    private final UserRepository userRepository;
    private final AccountTokenService tokenService;
    private final AccountEmails emails;
    private final EmailSender emailSender;
    private final PasswordEncoder passwordEncoder;

    public AccountVerificationService(
            UserRepository userRepository,
            AccountTokenService tokenService,
            AccountEmails emails,
            EmailSender emailSender,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.tokenService = tokenService;
        this.emails = emails;
        this.emailSender = emailSender;
        this.passwordEncoder = passwordEncoder;
    }

    /** Sends the confirmation link, right after registration. Never fails the caller. */
    @Transactional
    public void sendEmailVerification(User user) {
        if (user.getEmailVerifiedAt() != null) {
            return;
        }
        try {
            String token = tokenService.issue(user.getId(), AccountTokenPurpose.EMAIL_VERIFICATION);
            sendAfterCommit(emails.emailVerification(user, token));
        } catch (RuntimeException e) {
            // The account must be created even if the e-mail cannot be prepared: the user can ask
            // for a new link from the banner.
            log.error("Could not prepare the confirmation e-mail for user {}", user.getId(), e);
        }
    }

    /** "Renvoyer le lien" from the banner. */
    @Transactional
    public void resendEmailVerification(UUID userId) {
        User user = findUser(userId);
        if (user.getEmailVerifiedAt() != null) {
            throw new BusinessRuleException("auth.email-already-verified", "This e-mail is already confirmed");
        }
        if (tokenService.issuedWithin(userId, AccountTokenPurpose.EMAIL_VERIFICATION, RESEND_COOLDOWN)) {
            throw new BusinessRuleException("auth.email-too-soon", "Wait a minute before asking for a new link");
        }
        String token = tokenService.issue(userId, AccountTokenPurpose.EMAIL_VERIFICATION);
        if (!emailSender.send(emails.emailVerification(user, token))) {
            throw new BusinessRuleException("auth.email-send-failed", "The e-mail could not be sent");
        }
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        UUID userId = tokenService.consume(rawToken, AccountTokenPurpose.EMAIL_VERIFICATION);
        User user = findUser(userId);
        if (user.getEmailVerifiedAt() == null) {
            user.setEmailVerifiedAt(Instant.now());
        }
    }

    /**
     * "Mot de passe oublié". Always succeeds from the caller's point of view, whether the address
     * exists or not, so the endpoint cannot be used to find out who has an account.
     */
    @Transactional
    public void requestPasswordReset(String email) {
        if (email == null || email.isBlank()) {
            return;
        }
        userRepository.findByEmail(email.trim().toLowerCase()).ifPresent(user -> {
            if (tokenService.issuedWithin(user.getId(), AccountTokenPurpose.PASSWORD_RESET, RESEND_COOLDOWN)) {
                return;
            }
            String token = tokenService.issue(user.getId(), AccountTokenPurpose.PASSWORD_RESET);
            sendAfterCommit(emails.passwordReset(user, token));
        });
    }

    /** Sets the new password. Following the link also proves the address works, so it is confirmed too. */
    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        UUID userId = tokenService.consume(rawToken, AccountTokenPurpose.PASSWORD_RESET);
        User user = findUser(userId);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        if (user.getEmailVerifiedAt() == null) {
            user.setEmailVerifiedAt(Instant.now());
        }
    }

    /**
     * Sends once the token row is committed, so a link never points to a token that a rollback
     * (for example a failed registration) has removed.
     */
    private void sendAfterCommit(EmailMessage message) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    emailSender.send(message);
                }
            });
        } else {
            emailSender.send(message);
        }
    }

    private User findUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
