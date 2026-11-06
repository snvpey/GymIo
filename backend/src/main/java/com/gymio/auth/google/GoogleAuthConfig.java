package com.gymio.auth.google;

import java.time.Duration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(GoogleAuthProperties.class)
public class GoogleAuthConfig {

    @Bean
    public GoogleIdTokenVerifier googleIdTokenVerifier(RestClient.Builder restClientBuilder, GoogleAuthProperties properties) {
        var settings = ClientHttpRequestFactorySettings.DEFAULTS
                .withConnectTimeout(Duration.ofSeconds(5))
                .withReadTimeout(Duration.ofSeconds(5));
        RestClient restClient = restClientBuilder
                .clone()
                .requestFactory(ClientHttpRequestFactories.get(settings))
                .build();
        return new JwksGoogleIdTokenVerifier(
                properties.clientId(),
                () -> restClient.get().uri(JwksGoogleIdTokenVerifier.GOOGLE_CERTS_URL).retrieve().body(String.class));
    }
}
