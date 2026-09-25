package com.gymio.beta;

import com.gymio.beta.dto.ComparisonResponse;
import com.gymio.common.enums.Sex;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.performance.OneRepMaxEstimator;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.SetRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Comparaison statistique" BETA (Besoin.txt section 45): compares the user's own best estimated
 * 1RM on an exercise against an anonymized aggregate of every other user who has really performed
 * it. Segments by sex when there's enough same-sex data (≥{@value #MIN_SAMPLE_SIZE}), otherwise
 * falls back to the whole population; below that even unsegmented, refuses to answer rather than
 * present a comparison built on too little data.
 */
@Service
public class ComparisonService {

    private static final int MIN_SAMPLE_SIZE = 3;

    private final SessionExerciseRepository sessionExerciseRepository;
    private final SetRepository setRepository;
    private final OneRepMaxEstimator oneRepMaxEstimator;
    private final UserRepository userRepository;
    private final BetaAccessGuard betaAccessGuard;

    public ComparisonService(
            SessionExerciseRepository sessionExerciseRepository,
            SetRepository setRepository,
            OneRepMaxEstimator oneRepMaxEstimator,
            UserRepository userRepository,
            BetaAccessGuard betaAccessGuard) {
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.setRepository = setRepository;
        this.oneRepMaxEstimator = oneRepMaxEstimator;
        this.userRepository = userRepository;
        this.betaAccessGuard = betaAccessGuard;
    }

    @Transactional(readOnly = true)
    public ComparisonResponse compare(UUID userId, UUID exerciseId) {
        betaAccessGuard.requireEnabled(userId);

        Map<UUID, BigDecimal> bestByUser = OneRepMaxAggregation.bestPerUser(
                sessionExerciseRepository.findByExercise_Id(exerciseId), setRepository, oneRepMaxEstimator);

        BigDecimal yourValue = bestByUser.get(userId);
        if (yourValue == null) {
            return new ComparisonResponse(null, null, 0, false, false);
        }

        Map<UUID, BigDecimal> others = new HashMap<>(bestByUser);
        others.remove(userId);

        if (others.size() < MIN_SAMPLE_SIZE) {
            return new ComparisonResponse(yourValue, null, others.size(), false, false);
        }

        User self = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        // Plain HashMap, not Collectors.toMap: sex is a nullable profile field and toMap's default
        // merge function rejects null values with an NPE — a real user whose sex isn't set yet
        // must still be excluded from the same-sex segment, not crash the whole comparison.
        Map<UUID, Sex> sexByUser = new java.util.HashMap<>();
        for (User other : userRepository.findAllById(others.keySet())) {
            sexByUser.put(other.getId(), other.getSex());
        }

        List<BigDecimal> sameSexValues = self.getSex() != null
                ? others.entrySet().stream()
                        .filter(e -> self.getSex().equals(sexByUser.get(e.getKey())))
                        .map(Map.Entry::getValue)
                        .toList()
                : List.of();

        List<BigDecimal> valuesToUse;
        boolean segmented;
        if (sameSexValues.size() >= MIN_SAMPLE_SIZE) {
            valuesToUse = sameSexValues;
            segmented = true;
        } else {
            valuesToUse = List.copyOf(others.values());
            segmented = false;
        }

        BigDecimal average = valuesToUse.stream()
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(valuesToUse.size()), 2, RoundingMode.HALF_UP);

        return new ComparisonResponse(yourValue, average, valuesToUse.size(), segmented, true);
    }
}
