package com.gymio.session;

import com.gymio.common.enums.SessionStatus;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.media.MediaStorageService;
import com.gymio.media.MediaUrls;
import com.gymio.session.dto.SessionPhotoResponse;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Photo taken at the end of a session (GYM-208), stored with the media module. Always optional.
 * Followers only see it through the feed, which only lists shared sessions: the photo follows the
 * sharing choice. The file goes away with the photo, the session or the account (RGPD).
 */
@Service
public class SessionPhotoService {

    static final Set<String> PHOTO_EXTENSIONS = Set.of("jpg", "jpeg", "png", "heic", "heif", "webp");
    static final long PHOTO_MAX_BYTES = 10L * 1024 * 1024;

    private final WorkoutSessionRepository workoutSessionRepository;
    private final WorkoutSessionService workoutSessionService;
    private final MediaStorageService mediaStorageService;

    public SessionPhotoService(
            WorkoutSessionRepository workoutSessionRepository,
            WorkoutSessionService workoutSessionService,
            MediaStorageService mediaStorageService) {
        this.workoutSessionRepository = workoutSessionRepository;
        this.workoutSessionService = workoutSessionService;
        this.mediaStorageService = mediaStorageService;
    }

    /** Sets (or, with null, removes) the photo of one of the user's own completed sessions. */
    @Transactional
    public SessionPhotoResponse setPhoto(UUID userId, UUID sessionId, String photoUrl) {
        WorkoutSession session = workoutSessionRepository
                .findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
        if (session.getStatus() != SessionStatus.COMPLETED) {
            throw new BusinessRuleException("session.not-completed", "Only a completed session can have a photo");
        }
        // The canonical unsigned reference is stored, never the signed URL the client sends back (KAN-107).
        String canonical = MediaUrls.canonicalize(photoUrl);
        String previous = session.getPhotoUrl();
        if (canonical != null && !canonical.equals(previous)) {
            requireValidPhoto(canonical);
        }
        session.setPhotoUrl(canonical);
        if (previous != null && !previous.equals(canonical)) {
            deleteFileAfterCommit(previous);
        }
        return new SessionPhotoResponse(session.getId(), canonical);
    }

    /** Deletes one of the user's sessions and, once it is gone, its photo file. */
    @Transactional
    public void deleteSession(UUID userId, UUID sessionId) {
        String photo = workoutSessionRepository
                .findByIdAndUserId(sessionId, userId)
                .map(WorkoutSession::getPhotoUrl)
                .orElse(null);
        workoutSessionService.delete(userId, sessionId);
        if (photo != null) {
            deleteFileAfterCommit(photo);
        }
    }

    /** Account deletion: the session rows cascade with the user, the photo files are removed here. */
    @Transactional
    public void deletePhotosOf(UUID userId) {
        List<String> photos = workoutSessionRepository.findPhotoUrlsByUserId(userId);
        photos.forEach(this::deleteFileAfterCommit);
    }

    private void requireValidPhoto(String canonicalUrl) {
        String filename = MediaUrls.localFilename(canonicalUrl)
                .orElseThrow(() -> new BusinessRuleException("session.photo-invalid", "The photo must be uploaded to GymIo"));
        String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!PHOTO_EXTENSIONS.contains(extension)) {
            throw new BusinessRuleException("session.photo-unsupported-type", "Unsupported photo format: " + extension);
        }
        Optional<MediaStorageService.StoredMediaInfo> stored = mediaStorageService.describe(filename);
        if (stored.isEmpty()) {
            throw new BusinessRuleException("session.photo-invalid", "The photo file does not exist");
        }
        if (stored.get().sizeBytes() > PHOTO_MAX_BYTES) {
            throw new BusinessRuleException("session.photo-too-large", "The photo is larger than 10 MB");
        }
    }

    private void deleteFileAfterCommit(String photoUrl) {
        MediaUrls.localFilename(photoUrl).ifPresent(filename -> {
            Runnable delete = () -> mediaStorageService.delete(filename);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        delete.run();
                    }
                });
            } else {
                delete.run();
            }
        });
    }
}
