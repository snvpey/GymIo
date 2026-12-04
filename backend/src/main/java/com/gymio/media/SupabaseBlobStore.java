package com.gymio.media;

import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/**
 * Supabase Storage (KAN-116), same project and region as the database (Frankfurt). The bucket is
 * private and only the backend holds the service key; clients still go through the API's signed
 * URLs. Uses the Storage REST API (no extra dependency).
 */
public class SupabaseBlobStore implements MediaBlobStore {

    private static final Logger log = LoggerFactory.getLogger(SupabaseBlobStore.class);
    private static final long MAX_FILE_BYTES = 25L * 1024 * 1024;

    private final RestClient restClient;
    private final String bucket;

    /** {@code restClient} must carry the base URL {@code <project>/storage/v1} and the service key. */
    public SupabaseBlobStore(RestClient restClient, String bucket) {
        this.restClient = restClient;
        this.bucket = bucket;
    }

    /**
     * Creates the private bucket if it does not exist yet, so a fresh Supabase project needs no
     * manual step. Never fails startup: a problem is logged and uploads will report it.
     */
    public void ensureBucket() {
        try {
            restClient.get().uri("/bucket/{id}", bucket).retrieve().toBodilessEntity();
        } catch (HttpClientErrorException missing) {
            try {
                restClient
                        .post()
                        .uri("/bucket")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("id", bucket, "name", bucket, "public", false, "file_size_limit", MAX_FILE_BYTES))
                        .retrieve()
                        .toBodilessEntity();
                log.info("Created private Supabase Storage bucket {}", bucket);
            } catch (RuntimeException e) {
                log.error("Could not create Supabase Storage bucket {}: {}", bucket, e.getMessage());
            }
        } catch (RuntimeException e) {
            log.error("Could not check Supabase Storage bucket {}: {}", bucket, e.getMessage());
        }
    }

    @Override
    public void put(String name, byte[] content, String contentType) {
        restClient
                .post()
                .uri("/object/{bucket}/{name}", bucket, name)
                .contentType(contentType != null ? MediaType.parseMediaType(contentType) : MediaType.APPLICATION_OCTET_STREAM)
                .header("x-upsert", "true")
                .body(content)
                .retrieve()
                .toBodilessEntity();
    }

    @Override
    public Optional<StoredBlob> get(String name) {
        try {
            ResponseEntity<byte[]> response = restClient
                    .get()
                    .uri("/object/authenticated/{bucket}/{name}", bucket, name)
                    .retrieve()
                    .toEntity(byte[].class);
            MediaType type = response.getHeaders().getContentType();
            return Optional.of(new StoredBlob(
                    response.getBody() != null ? response.getBody() : new byte[0], type != null ? type.toString() : null));
        } catch (HttpClientErrorException e) {
            // Supabase answers 400 or 404 for a missing object.
            if (e.getStatusCode().value() == 404 || e.getStatusCode().value() == 400) {
                return Optional.empty();
            }
            throw e;
        }
    }

    @Override
    public void delete(String name) {
        try {
            restClient.delete().uri("/object/{bucket}/{name}", bucket, name).retrieve().toBodilessEntity();
        } catch (HttpClientErrorException e) {
            // Already gone: Supabase answers 400 or 404 for a missing object.
            if (e.getStatusCode().value() != 404 && e.getStatusCode().value() != 400) {
                throw e;
            }
        }
    }

    @Override
    public Optional<MediaStorageService.StoredMediaInfo> stat(String name) {
        try {
            HttpHeaders headers = restClient
                    .head()
                    .uri("/object/authenticated/{bucket}/{name}", bucket, name)
                    .retrieve()
                    .toBodilessEntity()
                    .getHeaders();
            MediaType type = headers.getContentType();
            return Optional.of(new MediaStorageService.StoredMediaInfo(
                    type != null ? type.toString() : null,
                    Math.max(headers.getContentLength(), 0),
                    lastModified(headers.getFirst(HttpHeaders.LAST_MODIFIED))));
        } catch (HttpClientErrorException e) {
            return Optional.empty();
        }
    }

    private static Instant lastModified(String value) {
        if (value == null) {
            return null;
        }
        try {
            return ZonedDateTime.parse(value, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
        } catch (RuntimeException e) {
            return null;
        }
    }
}
