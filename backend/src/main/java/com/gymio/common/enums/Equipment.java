package com.gymio.common.enums;

/**
 * Matériel utilisé pour une série : le contexte de la charge saisie (BESOIN.md section 20).
 *
 * <p>Exemple : curl avec haltère, {@code externalLoadKg = 20}, {@code equipment = DUMBBELL},
 * {@code equipmentCount = 1} (ou 2 si une haltère dans chaque main).
 *
 * <p>Optionnel en V1 : aucune fonctionnalité ne l'exploite encore (pas de calcul, pas de
 * statistique), le champ prépare seulement l'architecture. Les valeurs reprennent exactement la
 * liste de la spécification, plus {@link #KETTLEBELL} et {@link #BAND} (très présents dans le
 * catalogue OpenGym) ; tout autre matériel passe par {@link #OTHER}.
 *
 * <p>Toute nouvelle valeur doit aussi être ajoutée à la contrainte {@code chk_sets_equipment}
 * (migration Liquibase).
 */
public enum Equipment {
    /** Barre. */
    BARBELL,
    /** Haltère. */
    DUMBBELL,
    /** Machine guidée. */
    MACHINE,
    /** Poids du corps seul. */
    BODYWEIGHT,
    /** Lest (ceinture, gilet...) ajouté au poids du corps. */
    ADDED_WEIGHT,
    /** Poulie / câble. */
    CABLE,
    /** Kettlebell. */
    KETTLEBELL,
    /** Élastique de résistance. */
    BAND,
    /** Autre équipement. */
    OTHER
}
