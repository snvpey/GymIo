package com.gymio.subscription;

import com.gymio.common.enums.SubscriptionType;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.subscription.dto.SubscriptionResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;

    public SubscriptionService(SubscriptionRepository subscriptionRepository, UserRepository userRepository) {
        this.subscriptionRepository = subscriptionRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public SubscriptionResponse getCurrent(UUID userId) {
        return SubscriptionResponse.from(requireActive(userId));
    }

    @Transactional
    public SubscriptionResponse changeSubscription(UUID userId, SubscriptionType newType) {
        Subscription active = requireActive(userId);
        if (active.getType() == newType) {
            return SubscriptionResponse.from(active);
        }

        Instant now = Instant.now();
        active.setEndDate(now);
        // saveAndFlush (not save): the partial unique index allows only one row per user with a
        // null end_date, and Hibernate's default flush order runs inserts before updates, which
        // would otherwise violate it transiently between clearing the old row and inserting the new one.
        subscriptionRepository.saveAndFlush(active);

        Subscription next = new Subscription();
        next.setUser(active.getUser());
        next.setType(newType);
        next.setStartDate(now);
        return SubscriptionResponse.from(subscriptionRepository.save(next));
    }

    @Transactional(readOnly = true)
    public Page<SubscriptionResponse> getHistory(UUID userId, Pageable pageable) {
        return subscriptionRepository.findByUserIdOrderByStartDateDesc(userId, pageable).map(SubscriptionResponse::from);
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
