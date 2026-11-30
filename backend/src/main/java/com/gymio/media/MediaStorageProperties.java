package com.gymio.media;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * KAN-116. With a Supabase URL and service key, media go to Supabase Storage; otherwise to the
 * local directory {@code storagePath} (dev, tests).
 */
@ConfigurationProperties(prefix = "gymio.media.store")
public record MediaStorageProperties(String supabaseUrl, String supabaseServiceKey, String bucket) {

    public MediaStorageProperties {
        supabaseUrl = supabaseUrl == null ? "" : supabaseUrl.trim().replaceAll("/+$", "");
        supabaseServiceKey = supabaseServiceKey == null ? "" : supabaseServiceKey.trim();
        bucket = bucket == null || bucket.isBlank() ? "gymio-media" : bucket.trim();
    }

    public boolean supabaseConfigured() {
        return !supabaseUrl.isEmpty() && !supabaseServiceKey.isEmpty();
    }
}
