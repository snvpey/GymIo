package com.gymio.media;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.client.ClientHttpRequestFactories;
import org.springframework.boot.web.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(MediaStorageProperties.class)
public class MediaStorageConfig {

    private static final Logger log = LoggerFactory.getLogger(MediaStorageConfig.class);

    @Bean
    public MediaBlobStore mediaBlobStore(
            MediaStorageProperties properties,
            RestClient.Builder restClientBuilder,
            @Value("${gymio.media.storage-path:./uploads}") String storagePath) {
        if (!properties.supabaseConfigured()) {
            log.info("Media stored on local disk ({}). Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for persistent storage.",
                    storagePath);
            return new LocalDiskBlobStore(storagePath);
        }
        var settings = ClientHttpRequestFactorySettings.DEFAULTS
                .withConnectTimeout(Duration.ofSeconds(10))
                .withReadTimeout(Duration.ofSeconds(60));
        RestClient restClient = restClientBuilder
                .clone()
                .baseUrl(properties.supabaseUrl() + "/storage/v1")
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + properties.supabaseServiceKey())
                .defaultHeader("apikey", properties.supabaseServiceKey())
                .requestFactory(ClientHttpRequestFactories.get(settings))
                .build();
        log.info("Media stored in Supabase Storage, bucket {}", properties.bucket());
        SupabaseBlobStore store = new SupabaseBlobStore(restClient, properties.bucket());
        store.ensureBucket();
        return store;
    }
}
