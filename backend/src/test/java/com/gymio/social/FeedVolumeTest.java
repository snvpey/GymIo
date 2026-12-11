package com.gymio.social;

import static org.assertj.core.api.Assertions.assertThat;

import com.gymio.session.Set;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

/** GYM-167: the feed volume only counts the external load, and is unknown (null) rather than 0. */
class FeedVolumeTest {

    @Test
    void sumsRepsTimesExternalLoad() {
        assertThat(FeedService.externalVolume(List.of(set(5, "80"), set(10, "20")))).isEqualByComparingTo("600");
    }

    @Test
    void ignoresBodyWeight() {
        Set pullUp = set(8, "0");
        pullUp.setBodyWeightAtSetKg(new BigDecimal("75"));
        Set weighted = set(5, "10");
        weighted.setBodyWeightAtSetKg(new BigDecimal("75"));

        assertThat(FeedService.externalVolume(List.of(pullUp, weighted))).isEqualByComparingTo("50");
    }

    @Test
    void isNullWithoutAnyExternalLoad() {
        assertThat(FeedService.externalVolume(List.of(set(12, "0")))).isNull();
        assertThat(FeedService.externalVolume(List.of())).isNull();
    }

    private static Set set(int reps, String loadKg) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(new BigDecimal(loadKg));
        return set;
    }
}
