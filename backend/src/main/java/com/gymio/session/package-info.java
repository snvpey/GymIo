/**
 * WorkoutSession and Set: the actual, historical record of what a user did.
 * Preserves the critical distinction between planned/performed/logged
 * (an exercise present in a workout but with zero sets is not "performed").
 * Sessions keep their own history even if the source workout is edited later.
 */
package com.gymio.session;
