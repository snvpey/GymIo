package com.gymio.auth.apple;

import java.time.Duration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(AppleAuthProperties.class)
public class AppleAuthConfig {

    @Bean
    public AppleIdTokenVerifier appleIdTokenVerifier(RestClient.Builder restClientBuilder, AppleAuthProperties properties) {
        RestClient restClient = appleRestClient(restClientBuilder);
        return new JwksAppleIdTokenVerifier(
                properties.bundleId(),
                () -> restClient.get().uri(JwksAppleIdTokenVerifier.APPLE_KEYS_URL).retrieve().body(String.class));
    }

    @Bean
    public AppleTokenClient appleTokenClient(RestClient.Builder restClientBuilder, AppleAuthProperties properties) {
        return new RestAppleTokenClient(properties, appleRestClient(restClientBuilder));
    }

    private static RestClient appleRestClient(RestClient.Builder restClientBuilder) {
        var settings = ClientHttpRequestFactorySettings.DEFAULTS
                .withConnectTimeout(Duration.ofSeconds(5))
                .withReadTimeout(Duration.ofSeconds(5));
        return restClientBuilder
                .clone()
                .requestFactory(ClientHttpRequestFactories.get(settings))
                .build();
    }
}
