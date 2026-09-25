package com.gymio.exercise;

import java.util.Set;

/**
 * Deterministic tier ranking for the body-map muscle selector: a "main" tap means the user wants
 * that muscle as PRIMARY, a "sub" tap means SECONDARY. Tiers, most to least specific:
 *
 * <ol>
 *   <li>exact — primary set and secondary set both match exactly what was selected</li>
 *   <li>main exact — primary set matches exactly, secondary set can be anything</li>
 *   <li>same groups, any role — the exercise touches exactly the selected muscles, roles ignored</li>
 *   <li>main only — every selected "main" muscle is at least a primary of the exercise</li>
 *   <li>sub only — every selected "sub" muscle appears somewhere in the exercise</li>
 * </ol>
 *
 * Returns 0 (no match, excluded from results) if none apply.
 */
final class MuscleMatchRanking {

    private MuscleMatchRanking() {}

    static int computeTier(Set<String> exercisePrimary, Set<String> exerciseSecondary, Set<String> selectedMain, Set<String> selectedSub) {
        if (exercisePrimary.equals(selectedMain) && exerciseSecondary.equals(selectedSub)) {
            return 1;
        }
        if (exercisePrimary.equals(selectedMain)) {
            return 2;
        }

        Set<String> exerciseAll = union(exercisePrimary, exerciseSecondary);
        Set<String> selectedAll = union(selectedMain, selectedSub);
        if (exerciseAll.equals(selectedAll)) {
            return 3;
        }
        if (!selectedMain.isEmpty() && exercisePrimary.containsAll(selectedMain)) {
            return 4;
        }
        if (!selectedSub.isEmpty() && exerciseAll.containsAll(selectedSub)) {
            return 5;
        }
        return 0;
    }

    private static Set<String> union(Set<String> a, Set<String> b) {
        Set<String> result = new java.util.HashSet<>(a);
        result.addAll(b);
        return result;
    }
}
