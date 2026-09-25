package com.gymio.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;

/**
 * Ollama-backed {@link AIService}. Never lets an Ollama outage or a malformed response reach the
 * caller: {@link #isAvailable()} and {@link #selectPreferredOrder} both degrade to a safe default
 * (unavailable / input order unchanged) on any exception, timeout, or invalid payload.
 *
 * <p>Takes an already-built {@link RestClient} (base URL and timeout configured by the caller —
 * see {@link AIConfig}) rather than a {@code RestClient.Builder}, so tests can hand it a
 * {@code RestClient} bound to a {@code MockRestServiceServer} without this class's own
 * configuration interfering with that binding.
 */
class OllamaAIService implements AIService {

    private static final Logger log = LoggerFactory.getLogger(OllamaAIService.class);

    private final RestClient restClient;
    private final AIProperties properties;
    private final ObjectMapper objectMapper;

    OllamaAIService(RestClient restClient, AIProperties properties, ObjectMapper objectMapper) {
        this.restClient = restClient;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean isAvailable() {
        try {
            restClient.get().uri("/api/tags").retrieve().toBodilessEntity();
            return true;
        } catch (Exception ex) {
            log.debug("Ollama unavailable at {}: {}", properties.ollamaBaseUrl(), ex.getMessage());
            return false;
        }
    }

    @Override
    public List<UUID> selectPreferredOrder(AIRankingContext context) {
        List<UUID> originalOrder = context.candidates().stream().map(CandidateSummary::exerciseId).toList();
        try {
            String responseText = restClient
                    .post()
                    .uri("/api/generate")
                    .body(Map.of(
                            "model", properties.ollamaModel(),
                            "prompt", buildPrompt(context),
                            "format", "json",
                            "stream", false))
                    .retrieve()
                    .body(String.class);

            List<UUID> aiOrder = parseOrder(responseText);
            return isValidPermutation(aiOrder, originalOrder) ? aiOrder : originalOrder;
        } catch (Exception ex) {
            log.debug("Ollama selectPreferredOrder failed, falling back to Rules Engine order: {}", ex.getMessage());
            return originalOrder;
        }
    }

    private List<UUID> parseOrder(String responseText) throws Exception {
        JsonNode envelope = objectMapper.readTree(responseText);
        String generated = envelope.path("response").asText();
        JsonNode idsNode = objectMapper.readTree(generated);

        List<UUID> ids = new java.util.ArrayList<>();
        for (JsonNode idNode : idsNode) {
            ids.add(UUID.fromString(idNode.asText()));
        }
        return ids;
    }

    /** The AI may only permute the given candidates — never add, drop, or substitute one. */
    private static boolean isValidPermutation(List<UUID> aiOrder, List<UUID> originalOrder) {
        if (aiOrder.size() != originalOrder.size()) {
            return false;
        }
        Set<UUID> aiSet = Set.copyOf(aiOrder);
        Set<UUID> originalSet = Set.copyOf(originalOrder);
        return aiSet.equals(originalSet) && aiSet.size() == originalOrder.size();
    }

    private String buildPrompt(AIRankingContext context) {
        Map<UUID, CandidateSummary> byId = new LinkedHashMap<>();
        for (CandidateSummary candidate : context.candidates()) {
            byId.put(candidate.exerciseId(), candidate);
        }
        String candidateLines = byId.values().stream()
                .map(c -> "- id=%s name=%s movementType=%s score=%d".formatted(c.exerciseId(), c.name(), c.movementType(), c.score()))
                .collect(Collectors.joining("\n"));

        return """
                You are ranking already-approved exercise candidates for a workout — you may only reorder them,
                never add, remove, or invent one. User level: %s. Objectives: %s. Constraints: %s.

                Candidates:
                %s

                Respond with ONLY a JSON array of the candidate "id" values above, reordered by how well they
                fit the user's level/objectives/constraints. No explanation, no other text.
                """
                .formatted(
                        context.level(),
                        String.join(", ", context.objectives() == null ? List.of() : context.objectives()),
                        String.join(", ", context.constraints() == null ? List.of() : context.constraints()),
                        candidateLines);
    }
}
