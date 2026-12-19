package com.gymio.common.enums;

/**
 * Answer to "Quel sexe correspond le mieux à ton corps ?" (GYM-154). The app only needs the body
 * (muscle figure, body-dependent defaults), not a gender. NOT_SPECIFIED is the explicit "Je préfère
 * ne pas préciser"; a NULL column still means the question was never answered. Both fall back to
 * the neutral defaults wherever a value depends on the body.
 */
public enum Sex {
    MALE,
    FEMALE,
    NOT_SPECIFIED
}
