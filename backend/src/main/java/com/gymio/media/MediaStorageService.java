package com.gymio.media;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.media.dto.MediaUploadResponse;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Optional;
import java.time.Instant;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stores user-uploaded media (exercise photos/gifs/videos, profile avatars) on local disk and
 * serves it back. No cloud storage yet - {@code gymio.media.storage-path} points at a plain
 * directory, which is fine for a single-instance deployment and easy to swap for S3/GCS later
 * behind this same interface.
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

    private final Path storageRoot;

    public MediaStorageService(@Value("${gymio.media.storage-path:./uploads}") String storagePath) {
        this.storageRoot = Paths.get(storagePath).toAbsolutePath().normalize();
        try {
            Files.createDirectories(storageRoot);
        } catch (IOException e) {
            throw new IllegalStateException("Could not create media storage directory: " + storageRoot, e);
        }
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
        // filename is always our own generated UUID, never user input, so resolve() can't escape
        // storageRoot - no separate traversal check needed here (still asserted defensively in load()).
        Path target = storageRoot.resolve(filename);

        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to store uploaded file", e);
        }

        return new MediaUploadResponse(MediaUrls.FILES_PATH + filename);
    }

    /** File facts for the data export (KAN-109); empty if the name is invalid or the file is gone. */
    public Optional<StoredMediaInfo> describe(String filename) {
        if (!MediaUrls.isValidFilename(filename)) {
            return Optional.empty();
        }
        Path file = storageRoot.resolve(filename).normalize();
        if (!file.getParent().equals(storageRoot) || !Files.isRegularFile(file)) {
            return Optional.empty();
        }
        try {
            return Optional.of(new StoredMediaInfo(
                    Files.probeContentType(file), Files.size(file), Files.getLastModifiedTime(file).toInstant()));
        } catch (IOException e) {
            return Optional.empty();
        }
    }

    public record StoredMediaInfo(String contentType, long sizeBytes, Instant storedAt) {}

    public ResponseEntity<Resource> load(String filename) {
        Path file = storageRoot.resolve(filename).normalize();
        if (!file.getParent().equals(storageRoot) || !Files.exists(file) || !Files.isRegularFile(file)) {
            return ResponseEntity.notFound().build();
        }

        try {
            Resource resource = new UrlResource(file.toUri());
            String contentType = Files.probeContentType(file);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_TYPE, contentType != null ? contentType : "application/octet-stream")
                    // private: the response is only reachable through a per-owner signed URL, shared
                    // caches must not keep it. The content never changes for a given name, so the
                    // device may keep it (offline display, KAN-107).
                    .header(HttpHeaders.CACHE_CONTROL, "private, max-age=31536000, immutable")
                    .body(resource);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read stored file: " + filename, e);
        }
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
