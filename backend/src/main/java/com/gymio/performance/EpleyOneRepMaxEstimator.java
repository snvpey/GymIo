package com.gymio.performance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

/** Epley formula: 1RM = load × (1 + reps / 30). Default estimator — see {@link OneRepMaxEstimator}. */
@Component
public class EpleyOneRepMaxEstimator implements OneRepMaxEstimator {

    private static final BigDecimal THIRTY = BigDecimal.valueOf(30);

    @Override
    public BigDecimal estimate(BigDecimal loadKg, int repetitions) {
        if (loadKg == null || loadKg.signum() <= 0 || repetitions <= 0) {
            return null;
        }
        if (repetitions == 1) {
            return loadKg.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal factor = BigDecimal.ONE.add(BigDecimal.valueOf(repetitions).divide(THIRTY, 6, RoundingMode.HALF_UP));
        return loadKg.multiply(factor).setScale(2, RoundingMode.HALF_UP);
    }
}
