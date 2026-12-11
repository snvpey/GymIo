package com.gymio.performance;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.session.Set;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** GYM-165: a public record never carries the body weight, so it cannot reveal it. */
class PublicRecordLoadTest {

    @Test
    void externalLoadOnly_isUsedForPublicRecords() {
        Set set = new Set();
        set.setExternalLoadKg(new BigDecimal("80"));

        assertThat(PerformanceService.publicLoad(set)).isEqualByComparingTo("80");
    }

    @Test
    void setWithBodyWeight_isLeftOut() {
        Set set = new Set();
        set.setExternalLoadKg(new BigDecimal("10"));
        set.setBodyWeightAtSetKg(new BigDecimal("72"));

        assertThat(PerformanceService.publicLoad(set)).isNull();
    }

    @Test
    void setWithoutExternalLoad_isLeftOut() {
        Set set = new Set();
        set.setExternalLoadKg(BigDecimal.ZERO);

        assertThat(PerformanceService.publicLoad(set)).isNull();
    }
}
