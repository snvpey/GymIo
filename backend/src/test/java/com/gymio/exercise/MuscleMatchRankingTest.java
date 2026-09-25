package com.gymio.exercise;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;

class MuscleMatchRankingTest {

    @Test
    void tier1_exactMainAndSubMatch() {
        int tier = MuscleMatchRanking.computeTier(Set.of("CHEST"), Set.of("TRICEPS"), Set.of("CHEST"), Set.of("TRICEPS"));

        assertThat(tier).isEqualTo(1);
    }

    @Test
    void tier2_mainExactButSubDiffers() {
        int tier = MuscleMatchRanking.computeTier(Set.of("CHEST"), Set.of("SHOULDERS"), Set.of("CHEST"), Set.of("TRICEPS"));

        assertThat(tier).isEqualTo(2);
    }

    @Test
    void tier2_mainExactWithNoSubSelected() {
        int tier = MuscleMatchRanking.computeTier(Set.of("CHEST"), Set.of("TRICEPS"), Set.of("CHEST"), Set.of());

        assertThat(tier).isEqualTo(2);
    }

    @Test
    void tier3_sameGroupsDifferentRoles() {
        // Selected CHEST as main, TRICEPS as sub — exercise has it flipped (TRICEPS primary, CHEST secondary).
        int tier = MuscleMatchRanking.computeTier(Set.of("TRICEPS"), Set.of("CHEST"), Set.of("CHEST"), Set.of("TRICEPS"));

        assertThat(tier).isEqualTo(3);
    }

    @Test
    void tier4_onlyMainGroupContained() {
        // Selected CHEST as main; exercise has CHEST primary plus other muscles not selected at all.
        int tier = MuscleMatchRanking.computeTier(Set.of("CHEST", "SHOULDERS"), Set.of("TRICEPS"), Set.of("CHEST"), Set.of("BICEPS"));

        assertThat(tier).isEqualTo(4);
    }

    @Test
    void tier5_onlySubGroupContainedSomewhere() {
        // Selected TRICEPS as sub only (no main); exercise touches TRICEPS plus an unselected extra
        // muscle, so it can't be a tier-3 "same groups" match — only the sub-group containment holds.
        int tier = MuscleMatchRanking.computeTier(Set.of("TRICEPS"), Set.of("SHOULDERS"), Set.of(), Set.of("TRICEPS"));

        assertThat(tier).isEqualTo(5);
    }

    @Test
    void tier0_noMatchAtAll() {
        int tier = MuscleMatchRanking.computeTier(Set.of("QUADRICEPS"), Set.of("GLUTES"), Set.of("CHEST"), Set.of("TRICEPS"));

        assertThat(tier).isEqualTo(0);
    }

    @Test
    void tier0_emptySelectionMatchesNothing() {
        int tier = MuscleMatchRanking.computeTier(Set.of("CHEST"), Set.of("TRICEPS"), Set.of(), Set.of());

        assertThat(tier).isEqualTo(0);
    }
}
