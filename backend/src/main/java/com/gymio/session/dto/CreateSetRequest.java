package com.gymio.session.dto;

import com.gymio.common.enums.Equipment;
import jakarta.validation.constraints.Positive;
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
 *
 * <p>{@code equipment} et {@code equipmentCount} (KAN-49) sont optionnels et décrivent le contexte
 * de la charge (ex. 2 haltères de 20 kg). Ils sont lus à la création et à la modification ; un
 * {@code equipmentCount} sans {@code equipment} est refusé ({@code set.equipment-count-without-equipment}).
 */
public record CreateSetRequest(
        @PositiveOrZero Integer repetitions,
        @PositiveOrZero Integer durationSeconds,
        @PositiveOrZero BigDecimal externalLoadKg,
        @Size(max = 2000) String notes,
        UUID clientRequestId,
        Instant performedAt,
        Equipment equipment,
        @Positive Integer equipmentCount) {

    /** Forme historique (saisie en ligne, horodatage serveur, sans idempotence). */
    public CreateSetRequest(Integer repetitions, Integer durationSeconds, BigDecimal externalLoadKg, String notes) {
        this(repetitions, durationSeconds, externalLoadKg, notes, null, null, null, null);
    }

    /** Forme KAN-60 (saisie hors ligne), sans matériel. */
    public CreateSetRequest(
            Integer repetitions,
            Integer durationSeconds,
            BigDecimal externalLoadKg,
            String notes,
            UUID clientRequestId,
            Instant performedAt) {
        this(repetitions, durationSeconds, externalLoadKg, notes, clientRequestId, performedAt, null, null);
    }
}
