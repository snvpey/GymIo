package com.gymio.privacy;

import com.gymio.constraint.PhysicalConstraintService;
import com.gymio.exercise.Exercise;
import com.gymio.exercise.ExerciseRepository;
import com.gymio.exercise.ExerciseService;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.fonte.FonteService;
import com.gymio.media.MediaStorageService;
import com.gymio.media.MediaUrls;
import com.gymio.privacy.dto.ConsentResponse;
import com.gymio.privacy.dto.DataExportResponse;
import com.gymio.privacy.dto.ExportedMediaResponse;
import com.gymio.session.WorkoutSessionService;
import com.gymio.session.dto.SessionDetailResponse;
import com.gymio.social.SocialDataExportService;
import com.gymio.user.UserService;
import com.gymio.user.dto.UserProfileResponse;
import com.gymio.workout.WorkoutService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Builds the personal data export (KAN-109, follow-up of KAN-87). Every read is scoped to the
 * requesting user: nothing here takes another user's id.
 */
@Service
public class DataExportService {

    static final String AVATAR = "AVATAR";
    static final String EXERCISE_PHOTO = "EXERCISE_PHOTO";
    static final String SESSION_PHOTO = "SESSION_PHOTO";
    static final String EXERCISE_VIDEO = "EXERCISE_VIDEO";

    private final UserService userService;
    private final PhysicalConstraintService physicalConstraintService;
    private final WorkoutService workoutService;
    private final WorkoutSessionService workoutSessionService;
    private final ExerciseRepository exerciseRepository;
    private final ExerciseService exerciseService;
    private final MediaStorageService mediaStorageService;
    private final ConsentRepository consentRepository;
    private final SocialDataExportService socialDataExportService;

    private final FonteService fonteService;

    public DataExportService(
            UserService userService,
            PhysicalConstraintService physicalConstraintService,
            WorkoutService workoutService,
            WorkoutSessionService workoutSessionService,
            ExerciseRepository exerciseRepository,
            ExerciseService exerciseService,
            MediaStorageService mediaStorageService,
            ConsentRepository consentRepository,
            SocialDataExportService socialDataExportService,
            FonteService fonteService) {
        this.fonteService = fonteService;
        this.userService = userService;
        this.physicalConstraintService = physicalConstraintService;
        this.workoutService = workoutService;
        this.workoutSessionService = workoutSessionService;
        this.exerciseRepository = exerciseRepository;
        this.exerciseService = exerciseService;
        this.mediaStorageService = mediaStorageService;
        this.consentRepository = consentRepository;
        this.socialDataExportService = socialDataExportService;
    }

    /** Media URLs are canonical (unsigned) here; the controller signs them (KAN-107). */
    @Transactional(readOnly = true)
    public DataExportResponse export(UUID userId) {
        UserProfileResponse profile = userService.getProfile(userId);
        List<ExerciseDetailResponse> customExercises = exerciseRepository.findByOwnerUser_Id(userId).stream()
                .sorted(Comparator.comparing(Exercise::getCode, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(exercise -> exerciseService.getDetail(userId, exercise.getId()))
                .toList();

        List<SessionDetailResponse> sessionDetails = workoutSessionService.listDetails(userId);

        return new DataExportResponse(
                DataExportResponse.FORMAT_VERSION,
                profile,
                userService.getBodyMeasurementHistory(userId, Pageable.unpaged()).getContent(),
                physicalConstraintService.storedBodyAreas(userId),
                workoutService.list(userId, Pageable.unpaged()).getContent(),
                workoutSessionService.list(userId, Pageable.unpaged()).getContent(),
                sessionDetails,
                customExercises,
                media(profile, customExercises, sessionDetails),
                consentRepository.findByUserId(userId).stream().map(ConsentResponse::from).toList(),
                socialDataExportService.export(userId),
                userService.getSessionGoals(userId),
                fonteService.export(userId),
                Instant.now());
    }

    private List<ExportedMediaResponse> media(
            UserProfileResponse profile, List<ExerciseDetailResponse> customExercises, List<SessionDetailResponse> sessions) {
        List<ExportedMediaResponse> media = new ArrayList<>();
        addIfLocal(media, profile.avatarUrl(), AVATAR, null);
        for (ExerciseDetailResponse exercise : customExercises) {
            addIfLocal(media, exercise.photoUrl(), EXERCISE_PHOTO, exercise.id());
            addIfLocal(media, exercise.videoUrl(), EXERCISE_VIDEO, exercise.id());
        }
        // GYM-208: the session is found through sessionDetails[].photoUrl, exerciseId stays null.
        for (SessionDetailResponse session : sessions) {
            addIfLocal(media, session.photoUrl(), SESSION_PHOTO, null);
        }
        return media;
    }

    /** Only files uploaded to GymIo are the user's media; external catalogue URLs are not listed. */
    private void addIfLocal(List<ExportedMediaResponse> media, String url, String usage, UUID exerciseId) {
        MediaUrls.localFilename(url).ifPresent(filename -> {
            var info = mediaStorageService.describe(filename);
            media.add(new ExportedMediaResponse(
                    filename,
                    usage,
                    exerciseId,
                    info.map(MediaStorageService.StoredMediaInfo::contentType).orElse(null),
                    info.map(MediaStorageService.StoredMediaInfo::sizeBytes).orElse(null),
                    info.map(MediaStorageService.StoredMediaInfo::storedAt).orElse(null),
                    MediaUrls.FILES_PATH + filename));
        });
    }
}
