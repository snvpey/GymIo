/**
 * AI abstraction. Exposes an {@code AIService} interface the rest of the
 * app depends on, with {@code OllamaAIService} as the only implementation
 * for now. The AI is never the source of truth for business rules — see
 * the {@code recommendation} module's Rules Engine for that boundary.
 */
package com.gymio.ai;
