package com.gymio.session.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Corps de création et de modification d'une série.
 *
 * <p>{@code clientRequestId} et {@code performedAt} sont optionnels et servent à la saisie hors
 * ligne (KAN-60) : l'app les fixe au moment où l'utilisateur valide la série, puis les renvoie
 * tels quels à chaque tentative de synchronisation. Ils ne sont lus qu'à la création ; une
 * modification ne change jamais l'instant de réalisation d'une série.
 */
public record CreateSetRequest(
        @PositiveOrZero Integer repetitions,
        @PositiveOrZero Integer durationSeconds,
        @PositiveOrZero BigDecimal externalLoadKg,
        @Size(max = 2000) String notes,
        UUID clientRequestId,
        Instant performedAt) {

    /** Forme historique (saisie en ligne, horodatage serveur, sans idempotence). */
    public CreateSetRequest(Integer repetitions, Integer durationSeconds, BigDecimal externalLoadKg, String notes) {
        this(repetitions, durationSeconds, externalLoadKg, notes, null, null);
    }
}
