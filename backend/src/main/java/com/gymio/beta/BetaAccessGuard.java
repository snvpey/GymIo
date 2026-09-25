package com.gymio.beta;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.user.UserPreferenceRepository;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Defense in depth: the frontend also hides BETA entry points when disabled, but the API refuses too. */
@Component
class BetaAccessGuard {

    private final UserPreferenceRepository userPreferenceRepository;

    BetaAccessGuard(UserPreferenceRepository userPreferenceRepository) {
        this.userPreferenceRepository = userPreferenceRepository;
    }

    void requireEnabled(UUID userId) {
        boolean enabled = userPreferenceRepository.findByUserId(userId).map(p -> p.isBetaFeaturesEnabled()).orElse(true);
        if (!enabled) {
            throw new BusinessRuleException("beta.disabled", "BETA features are disabled for this user");
        }
    }
}
