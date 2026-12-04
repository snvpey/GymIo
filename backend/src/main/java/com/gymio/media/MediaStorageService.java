package com.gymio.media;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.media.dto.MediaUploadResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stores user-uploaded media (exercise photos/gifs/videos, profile avatars) and serves it back.
 * The bytes live in a {@link MediaBlobStore}: Supabase Storage in prod (KAN-116, the Render disk is
 * wiped at each deploy), a local directory in dev and tests.
 */
@Service
public class MediaStorageService {

    // Extensions we accept from the device's photo/video library (item 6/7 of the profile
    // redesign request - exercise photo+video/gif, and a profile picture). Deliberately narrow:
    // this directly controls what an authenticated user can make the server write to disk.
    // heic/heif added after the profile-avatar upload was found to fail end-to-end ("l'envoi de
    // la photo a échoué") - a modern iPhone's photo library returns HEIC by default when picking
    // a *photo* (not a screenshot), so a plain jpg/png/webp allowlist rejected exactly the file
    // most iOS users would actually pick, with the biz-rule error surfacing to the user as a
    // generic upload failure. HEIC decode support in <Image>/ImageView varies by platform (native
    // on iOS, not guaranteed on Android/web) - accepted here so the upload itself succeeds
    // everywhere; cross-platform *display* of a HEIC avatar is a follow-up, not fixed by this.
    private static final Set<String> ALLOWED_EXTENSIONS =
            Set.of("jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "mp4", "mov", "m4v");

    private static final Map<String, String> CONTENT_TYPES = Map.of(
            "jpg", "image/jpeg",
            "jpeg", "image/jpeg",
            "png", "image/png",
            "gif", "image/gif",
            "webp", "image/webp",
            "heic", "image/heic",
            "heif", "image/heif",
            "mp4", "video/mp4",
            "mov", "video/quicktime",
            "m4v", "video/x-m4v");

    private final MediaBlobStore blobStore;

    public MediaStorageService(MediaBlobStore blobStore) {
        this.blobStore = blobStore;
    }

    public MediaUploadResponse store(MultipartFile file) {
        if (file.isEmpty()) {
            throw new BusinessRuleException("media.empty-file", "Uploaded file is empty");
        }

        String extension = extensionOf(file.getOriginalFilename());
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new BusinessRuleException("media.unsupported-type", "Unsupported file type: " + extension);
        }

        String filename = UUID.randomUUID() + "." + extension;
        try {
            blobStore.put(filename, file.getBytes(), CONTENT_TYPES.get(extension));
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read uploaded file", e);
        }

        return new MediaUploadResponse(MediaUrls.FILES_PATH + filename);
    }

    /** File facts for the data export (KAN-109); empty if the name is invalid or the file is gone. */
    public Optional<StoredMediaInfo> describe(String filename) {
        if (!MediaUrls.isValidFilename(filename)) {
            return Optional.empty();
        }
        return blobStore.stat(filename);
    }

    /** Deletes a stored file (avatar replaced or removed, account deleted); ignores invalid names. */
    public void delete(String filename) {
        if (MediaUrls.isValidFilename(filename)) {
            blobStore.delete(filename);
        }
    }

    public record StoredMediaInfo(String contentType, long sizeBytes, Instant storedAt) {}

    public ResponseEntity<Resource> load(String filename) {
        if (!MediaUrls.isValidFilename(filename)) {
            return ResponseEntity.notFound().build();
        }
        return blobStore.get(filename)
                .map(blob -> ResponseEntity.ok()
                        .header(HttpHeaders.CONTENT_TYPE, contentTypeOf(filename, blob.contentType()))
                        // private: the response is only reachable through a per-owner signed URL, shared
                        // caches must not keep it. The content never changes for a given name, so the
                        // device may keep it (offline display, KAN-107).
                        .header(HttpHeaders.CACHE_CONTROL, "private, max-age=31536000, immutable")
                        .<Resource>body(new ByteArrayResource(blob.content())))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private static String contentTypeOf(String filename, String stored) {
        if (stored != null && !stored.isBlank() && !"application/octet-stream".equals(stored)) {
            return stored;
        }
        String extension = filename.substring(filename.lastIndexOf('.') + 1);
        return CONTENT_TYPES.getOrDefault(extension, "application/octet-stream");
    }

    private String extensionOf(String originalFilename) {
        String cleaned = StringUtils.cleanPath(originalFilename == null ? "" : originalFilename);
        int dot = cleaned.lastIndexOf('.');
        if (dot < 0 || dot == cleaned.length() - 1) {
            throw new BusinessRuleException("media.missing-extension", "File name has no extension");
        }
        return cleaned.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
