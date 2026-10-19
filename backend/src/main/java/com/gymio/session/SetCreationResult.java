package com.gymio.session;

import com.gymio.session.dto.SetResponse;

/**
 * Résultat d'une création de série : {@code created} vaut {@code false} quand la requête rejoue
 * un {@code clientRequestId} déjà connu et que la série existante est renvoyée telle quelle.
 */
public record SetCreationResult(SetResponse set, boolean created) {}
