/**
 * Achievements: a fixed, versioned-in-code catalog of ~100 milestones across 5 categories,
 * evaluated live against real user data — never persisted as "unlocked" rows. Consistent with
 * performance/statistics (never materialize what can be recomputed): an achievement is unlocked
 * because the underlying data justifies it right now, not because a flag was flipped once.
 */
package com.gymio.achievement;
