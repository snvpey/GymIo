package com.gymio.ai;

import java.util.List;
import java.util.UUID;

/**
 * Abstraction the rest of the app depends on instead of any concrete AI provider (Besoin.txt
 * section 43: "Le reste de l'application ne doit pas dépendre directement des API Ollama").
 *
 * <p>The AI is never the source of truth (section 40): {@link #selectPreferredOrder} may only
 * reorder the candidates it was given — the same set of IDs back, permuted. It must never add,
 * drop, or substitute a candidate. Callers must validate the returned list against the input
 * before trusting it; a well-behaved implementation upholds this itself, but callers cannot rely
 * on that alone.
 */
public interface AIService {

    /** Whether this implementation can currently be reached (e.g. Ollama running and responsive). */
    boolean isAvailable();

    /** Returns {@code context.candidates()}' exercise IDs, reordered by preference. */
    List<UUID> selectPreferredOrder(AIRankingContext context);
}
