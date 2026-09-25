package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class EpleyOneRepMaxEstimatorTest {

    private final EpleyOneRepMaxEstimator estimator = new EpleyOneRepMaxEstimator();

    @Test
    void estimate_appliesEpleyFormula() {
        BigDecimal result = estimator.estimate(new BigDecimal("100"), 10);

        assertThat(result).isEqualTo(new BigDecimal("133.33"));
    }

    @Test
    void estimate_returnsLoadDirectlyForSingleRep() {
        assertThat(estimator.estimate(new BigDecimal("120"), 1)).isEqualTo(new BigDecimal("120.00"));
    }

    @Test
    void estimate_returnsNullWithoutLoad() {
        assertThat(estimator.estimate(null, 10)).isNull();
    }

    @Test
    void estimate_returnsNullForZeroRepetitions() {
        assertThat(estimator.estimate(new BigDecimal("100"), 0)).isNull();
    }
}
