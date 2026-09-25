package com.gymio.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gymio.common.enums.ExperienceLevel;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class OllamaAIServiceTest {

    private static final String BASE_URL = "http://ollama.test";

    private MockRestServiceServer server;
    private OllamaAIService service;
    private UUID exerciseAId;
    private UUID exerciseBId;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        RestClient restClient = builder.build();

        AIProperties properties = new AIProperties(true, BASE_URL, "llama3.2", 4000);
        service = new OllamaAIService(restClient, properties, new ObjectMapper());

        exerciseAId = UUID.randomUUID();
        exerciseBId = UUID.randomUUID();
    }

    private AIRankingContext context() {
        return new AIRankingContext(
                List.of(
                        new CandidateSummary(exerciseAId, "A", "Exercise A", "PUSH", 2),
                        new CandidateSummary(exerciseBId, "B", "Exercise B", "PUSH", 1)),
                ExperienceLevel.BEGINNER,
                List.of("strength"),
                List.of());
    }

    @Test
    void isAvailable_trueWhenOllamaResponds() {
        server.expect(requestTo(BASE_URL + "/api/tags")).andExpect(method(HttpMethod.GET)).andRespond(withSuccess());

        assertThat(service.isAvailable()).isTrue();
    }

    @Test
    void isAvailable_falseWhenOllamaErrors() {
        server.expect(requestTo(BASE_URL + "/api/tags")).andExpect(method(HttpMethod.GET)).andRespond(withServerError());

        assertThat(service.isAvailable()).isFalse();
    }

    @Test
    void selectPreferredOrder_appliesValidOllamaReordering() {
        String generated = "[\"" + exerciseBId + "\",\"" + exerciseAId + "\"]";
        String envelope = "{\"response\":" + toJsonString(generated) + "}";
        server.expect(requestTo(BASE_URL + "/api/generate"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(envelope, MediaType.APPLICATION_JSON));

        List<UUID> order = service.selectPreferredOrder(context());

        assertThat(order).containsExactly(exerciseBId, exerciseAId);
    }

    @Test
    void selectPreferredOrder_fallsBackToInputOrderOnInvalidJson() {
        String envelope = "{\"response\":\"not a json array\"}";
        server.expect(requestTo(BASE_URL + "/api/generate"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(envelope, MediaType.APPLICATION_JSON));

        List<UUID> order = service.selectPreferredOrder(context());

        assertThat(order).containsExactly(exerciseAId, exerciseBId);
    }

    @Test
    void selectPreferredOrder_fallsBackToInputOrderWhenResponseContainsUnknownId() {
        String generated = "[\"" + exerciseAId + "\",\"" + UUID.randomUUID() + "\"]";
        String envelope = "{\"response\":" + toJsonString(generated) + "}";
        server.expect(requestTo(BASE_URL + "/api/generate"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(envelope, MediaType.APPLICATION_JSON));

        List<UUID> order = service.selectPreferredOrder(context());

        assertThat(order).containsExactly(exerciseAId, exerciseBId);
    }

    @Test
    void selectPreferredOrder_fallsBackToInputOrderOnServerError() {
        server.expect(requestTo(BASE_URL + "/api/generate")).andExpect(method(HttpMethod.POST)).andRespond(withServerError());

        List<UUID> order = service.selectPreferredOrder(context());

        assertThat(order).containsExactly(exerciseAId, exerciseBId);
    }

    private static String toJsonString(String raw) {
        return "\"" + raw.replace("\"", "\\\"") + "\"";
    }
}
