package com.gymio.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * Wires {@link AIService} to {@link OllamaAIService} when explicitly enabled (Ollama is not
 * guaranteed to be installed/running anywhere this app runs), else to the always-transparent
 * {@link NoOpAIService} — the rest of the app can always inject {@code AIService} without a null
 * check either way (Besoin.txt section 43: "le modèle doit pouvoir être remplacé").
 */
@Configuration
@EnableConfigurationProperties(AIProperties.class)
public class AIConfig {

    @Bean
    @ConditionalOnProperty(prefix = "gymio.ai", name = "enabled", havingValue = "true")
    public AIService ollamaAIService(RestClient.Builder restClientBuilder, AIProperties properties, ObjectMapper objectMapper) {
        var requestFactorySettings = ClientHttpRequestFactorySettings.DEFAULTS
                .withConnectTimeout(Duration.ofMillis(properties.timeoutMs()))
                .withReadTimeout(Duration.ofMillis(properties.timeoutMs()));
        RestClient restClient = restClientBuilder
                .baseUrl(properties.ollamaBaseUrl())
                .requestFactory(ClientHttpRequestFactories.get(requestFactorySettings))
                .build();
        return new OllamaAIService(restClient, properties, objectMapper);
    }

    @Bean
    @ConditionalOnMissingBean(AIService.class)
    public AIService noOpAIService() {
        return new NoOpAIService();
    }
}
