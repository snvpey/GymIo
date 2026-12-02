package com.gymio.media;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Optional;

/**
 * Plain directory on the server ({@code gymio.media.storage-path}). Fine for dev and tests; in
 * prod on Render the disk is wiped at each deploy, hence {@link SupabaseBlobStore} (KAN-116).
 */
public class LocalDiskBlobStore implements MediaBlobStore {

    private final Path root;

    public LocalDiskBlobStore(String storagePath) {
        this.root = Paths.get(storagePath).toAbsolutePath().normalize();
        try {
            Files.createDirectories(root);
        } catch (IOException e) {
            throw new IllegalStateException("Could not create media storage directory: " + root, e);
        }
    }

    @Override
    public void put(String name, byte[] content, String contentType) {
        try {
            Files.write(resolve(name).orElseThrow(), content);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to store uploaded file", e);
        }
    }

    @Override
    public Optional<StoredBlob> get(String name) {
        return resolve(name).filter(Files::isRegularFile).map(file -> {
            try {
                return new StoredBlob(Files.readAllBytes(file), Files.probeContentType(file));
            } catch (IOException e) {
                throw new IllegalStateException("Failed to read stored file: " + name, e);
            }
        });
    }

    @Override
    public Optional<MediaStorageService.StoredMediaInfo> stat(String name) {
        return resolve(name).filter(Files::isRegularFile).flatMap(file -> {
            try {
                return Optional.of(new MediaStorageService.StoredMediaInfo(
                        Files.probeContentType(file), Files.size(file), Files.getLastModifiedTime(file).toInstant()));
            } catch (IOException e) {
                return Optional.empty();
            }
        });
    }

    @Override
    public void delete(String name) {
        resolve(name).ifPresent(file -> {
            try {
                Files.deleteIfExists(file);
            } catch (IOException e) {
                throw new IllegalStateException("Failed to delete stored file: " + name, e);
            }
        });
    }

    /** Defensive: the resolved path must stay directly inside the storage directory. */
    private Optional<Path> resolve(String name) {
        Path file = root.resolve(name).normalize();
        return root.equals(file.getParent()) ? Optional.of(file) : Optional.empty();
    }
}
