package com.gymio.exercise;

import com.gymio.common.cache.CacheConfig;
import com.gymio.common.enums.MeasurementProfile;
import com.gymio.common.enums.MuscleRole;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.exercise.dto.CreateExerciseRequest;
import com.gymio.exercise.dto.ExerciseCatalogResponse;
import com.gymio.exercise.dto.ExerciseDetailResponse;
import com.gymio.exercise.dto.ExerciseSummaryResponse;
import com.gymio.exercise.dto.MuscleSearchResultResponse;
import com.gymio.exercise.dto.MuscleTargetRequest;
import com.gymio.exercise.dto.MuscleTargetResponse;
import com.gymio.media.MediaUrls;
import com.gymio.muscle.Muscle;
import com.gymio.muscle.MuscleRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExerciseService {

    private static final String LOCALE = "fr-FR";
    private static final int MAX_CODES_PER_LOOKUP = 50;
    /** GYM-198: the catalog only changes with a migration, rebuilt at most this often per instance. */
    private static final Duration CATALOG_REFRESH = Duration.ofMinutes(10);

    private final ExerciseRepository exerciseRepository;
    private final ExerciseTranslationRepository exerciseTranslationRepository;
    private final ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository;
    private final ExerciseMuscleRepository exerciseMuscleRepository;
    private final MuscleRepository muscleRepository;
    private final UserRepository userRepository;

    private volatile ExerciseCatalogResponse catalogSnapshot;
    private volatile Instant catalogBuiltAt = Instant.EPOCH;

    public ExerciseService(
            ExerciseRepository exerciseRepository,
            ExerciseTranslationRepository exerciseTranslationRepository,
            ExerciseMeasurementProfileRepository exerciseMeasurementProfileRepository,
            ExerciseMuscleRepository exerciseMuscleRepository,
            MuscleRepository muscleRepository,
            UserRepository userRepository) {
        this.exerciseRepository = exerciseRepository;
        this.exerciseTranslationRepository = exerciseTranslationRepository;
        this.exerciseMeasurementProfileRepository = exerciseMeasurementProfileRepository;
        this.exerciseMuscleRepository = exerciseMuscleRepository;
        this.muscleRepository = muscleRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public Page<ExerciseSummaryResponse> search(
            UUID userId, String muscleCode, MeasurementProfile measurementProfile, String query, Pageable pageable) {
        Specification<Exercise> spec = ExerciseSpecifications.visibleToUser(userId);
        if (muscleCode != null && !muscleCode.isBlank()) {
            spec = spec.and(ExerciseSpecifications.hasMuscle(muscleCode));
        }
        if (measurementProfile != null) {
            spec = spec.and(ExerciseSpecifications.hasMeasurementProfile(measurementProfile));
        }
        if (query != null && !query.isBlank()) {
            spec = spec.and(ExerciseSpecifications.nameContains(query, LOCALE));
        }

        // User-created exercises (systemExercise == false) always lead the list, ahead of the
        // catalog's system exercises - "on affiche en premier les exos personnalisés". Prepending
        // this to whatever sort the caller asked for (or to no sort at all) keeps it in force across
        // every page, not just page one.
        //
        // "systemExercise" only has two values, so on its own (or stacked with no caller sort at
        // all) it gives Postgres no deterministic order among the ~1300 exercises that share a
        // value - LIMIT/OFFSET over an unordered tie is free to come back differently between two
        // separate page requests. That is exactly what broke the exercises screen's infinite
        // scroll: the same exercise row could land on two different fetched pages, and React saw
        // the same id twice ("Encountered two children with the same key"). Appending the row's
        // own id last - always unique, so it can never itself introduce a tie - guarantees a fully
        // deterministic order regardless of what came before it.
        Sort customFirst = Sort.by(Sort.Order.asc("systemExercise"));
        Sort deterministic = customFirst.and(pageable.getSort()).and(Sort.by(Sort.Order.asc("id")));
        Pageable sortedPageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), deterministic);

        Page<Exercise> page = exerciseRepository.findAll(spec, sortedPageable);
        List<UUID> exerciseIds = page.getContent().stream().map(Exercise::getId).toList();
        SummaryLookups lookups = loadSummaryLookups(exerciseIds);

        return page.map(exercise -> toSummary(exercise, lookups));
    }

    /**
     * Ranks visible exercises touching at least one of the selected muscles by how closely they
     * match the requested main(PRIMARY)/sub(SECONDARY) selection — see {@link MuscleMatchRanking}.
     * Not paginated: the catalog is small enough that ranking needs the full candidate set upfront.
     */
    @Cacheable(CacheConfig.EXERCISE_MUSCLE_SEARCH)
    @Transactional(readOnly = true)
    public List<MuscleSearchResultResponse> searchByMuscleSelection(UUID userId, List<String> mainCodes, List<String> subCodes) {
        Set<String> mainSet = Set.copyOf(mainCodes);
        Set<String> subSet = Set.copyOf(subCodes);
        Set<String> allSelected = new java.util.HashSet<>(mainSet);
        allSelected.addAll(subSet);

        Specification<Exercise> spec =
                ExerciseSpecifications.visibleToUser(userId).and(ExerciseSpecifications.hasAnyMuscle(allSelected));
        List<Exercise> candidates = exerciseRepository.findAll(spec);
        List<UUID> exerciseIds = candidates.stream().map(Exercise::getId).toList();
        SummaryLookups lookups = loadSummaryLookups(exerciseIds);

        record Scored(Exercise exercise, int tier) {}

        return candidates.stream()
                .map(exercise -> {
                    List<MuscleTargetResponse> muscles = lookups.musclesById().getOrDefault(exercise.getId(), List.of());
                    Set<String> primary = muscles.stream()
                            .filter(m -> m.role() == MuscleRole.PRIMARY)
                            .map(MuscleTargetResponse::muscleCode)
                            .collect(Collectors.toSet());
                    Set<String> secondary = muscles.stream()
                            .filter(m -> m.role() == MuscleRole.SECONDARY)
                            .map(MuscleTargetResponse::muscleCode)
                            .collect(Collectors.toSet());
                    return new Scored(exercise, MuscleMatchRanking.computeTier(primary, secondary, mainSet, subSet));
                })
                .filter(scored -> scored.tier() > 0)
                // Within the same match tier, user-created exercises still lead (same "exos
                // personnalisés en tête" rule as the plain search() listing above) before falling
                // back to alphabetical.
                .sorted(Comparator.<Scored>comparingInt(Scored::tier)
                        .thenComparing(scored -> scored.exercise().isSystemExercise())
                        .thenComparing(scored ->
                                lookups.namesById().getOrDefault(scored.exercise().getId(), scored.exercise().getCode())))
                .map(scored -> new MuscleSearchResultResponse(toSummary(scored.exercise(), lookups), scored.tier()))
                // Cached in Redis: an ArrayList, not Stream.toList() (see MuscleService.listAll).
                .collect(Collectors.toCollection(java.util.ArrayList::new));
    }

    /**
     * Visible exercises for the given catalog codes, in the order they were asked for (GYM-150:
     * the ready-made workouts of the Workouts "Exemples" tab are lists of codes). Unknown or
     * hidden codes are skipped rather than failing the whole call, so a catalog clean-up never
     * breaks an example: it just comes back one exercise shorter.
     */
    @Transactional(readOnly = true)
    public List<ExerciseSummaryResponse> findByCodes(UUID userId, List<String> codes) {
        List<String> wanted = codes.stream()
                .filter(code -> code != null && !code.isBlank())
                .map(String::trim)
                .distinct()
                .limit(MAX_CODES_PER_LOOKUP)
                .toList();
        if (wanted.isEmpty()) {
            return List.of();
        }

        List<Exercise> found = exerciseRepository.findAll(
                ExerciseSpecifications.visibleToUser(userId).and(ExerciseSpecifications.codeIn(wanted)));
        SummaryLookups lookups = loadSummaryLookups(found.stream().map(Exercise::getId).toList());
        Map<String, Exercise> byCode =
                found.stream().collect(Collectors.toMap(Exercise::getCode, exercise -> exercise, (first, second) -> first));

        return wanted.stream()
                .map(byCode::get)
                .filter(Objects::nonNull)
                .map(exercise -> toSummary(exercise, lookups))
                .toList();
    }

    /**
     * GYM-198. Every system exercise, in a stable order, with a version that changes whenever any
     * field the app shows changes (names, muscles, profiles, media). The app ships a copy and only
     * downloads the list again when its version differs.
     */
    @Transactional(readOnly = true)
    public ExerciseCatalogResponse catalog() {
        ExerciseCatalogResponse snapshot = catalogSnapshot;
        if (snapshot != null && Instant.now().isBefore(catalogBuiltAt.plus(CATALOG_REFRESH))) {
            return snapshot;
        }
        List<Exercise> system = exerciseRepository.findAll(ExerciseSpecifications.systemOnly(), Sort.by("id"));
        SummaryLookups lookups = loadSummaryLookups(system.stream().map(Exercise::getId).toList());
        List<ExerciseSummaryResponse> exercises = system.stream().map(exercise -> toSummary(exercise, lookups)).toList();
        snapshot = new ExerciseCatalogResponse(catalogVersion(exercises), exercises);
        catalogSnapshot = snapshot;
        catalogBuiltAt = Instant.now();
        return snapshot;
    }

    /** GYM-198: the exercises this user created, kept next to the shipped catalog by the app. */
    @Transactional(readOnly = true)
    public List<ExerciseSummaryResponse> listOwn(UUID userId) {
        List<Exercise> own = exerciseRepository.findAll(ExerciseSpecifications.ownedBy(userId), Sort.by("id"));
        SummaryLookups lookups = loadSummaryLookups(own.stream().map(Exercise::getId).toList());
        return own.stream().map(exercise -> toSummary(exercise, lookups)).toList();
    }

    /** First 16 hex digits of a SHA-256 over every shown field, sets sorted so the order never matters. */
    static String catalogVersion(List<ExerciseSummaryResponse> exercises) {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
        for (ExerciseSummaryResponse exercise : exercises) {
            StringBuilder line = new StringBuilder()
                    .append(exercise.id()).append('|')
                    .append(exercise.code()).append('|')
                    .append(exercise.name()).append('|')
                    .append(exercise.movementType()).append('|');
            exercise.measurementProfiles().stream().map(Enum::name).sorted().forEach(p -> line.append(p).append(','));
            line.append('|');
            exercise.muscles().stream()
                    .map(m -> m.muscleCode() + ":" + m.role())
                    .sorted()
                    .forEach(m -> line.append(m).append(','));
            line.append('|').append(exercise.photoUrl())
                    .append('|').append(exercise.videoUrl())
                    .append('|').append(exercise.mediaAttribution())
                    .append('\n');
            digest.update(line.toString().getBytes(StandardCharsets.UTF_8));
        }
        return HexFormat.of().formatHex(digest.digest()).substring(0, 16);
    }

    private record SummaryLookups(
            Map<UUID, String> namesById,
            Map<UUID, List<MeasurementProfile>> profilesById,
            Map<UUID, List<MuscleTargetResponse>> musclesById) {}

    private SummaryLookups loadSummaryLookups(List<UUID> exerciseIds) {
        // A set: the whole catalog (1300+ ids) goes through here for GYM-198.
        Set<UUID> wanted = new HashSet<>(exerciseIds);
        Map<UUID, String> namesById = exerciseTranslationRepository.findByLocale(LOCALE).stream()
                .filter(t -> wanted.contains(t.getExercise().getId()))
                .collect(Collectors.toMap(t -> t.getExercise().getId(), ExerciseTranslation::getName));
        Map<UUID, List<MeasurementProfile>> profilesById = exerciseMeasurementProfileRepository
                .findByExerciseIdIn(exerciseIds)
                .stream()
                .collect(Collectors.groupingBy(
                        p -> p.getExercise().getId(),
                        Collectors.mapping(ExerciseMeasurementProfile::getProfile, Collectors.toList())));
        Map<UUID, List<MuscleTargetResponse>> musclesById = exerciseMuscleRepository
                .findByExerciseIdIn(exerciseIds)
                .stream()
                .collect(Collectors.groupingBy(
                        m -> m.getExercise().getId(),
                        Collectors.mapping(
                                m -> new MuscleTargetResponse(m.getMuscle().getCode(), m.getRole()), Collectors.toList())));
        return new SummaryLookups(namesById, profilesById, musclesById);
    }

    private ExerciseSummaryResponse toSummary(Exercise exercise, SummaryLookups lookups) {
        return new ExerciseSummaryResponse(
                exercise.getId(),
                exercise.getCode(),
                lookups.namesById().get(exercise.getId()),
                exercise.isSystemExercise(),
                exercise.getMovementType(),
                Set.copyOf(lookups.profilesById().getOrDefault(exercise.getId(), List.of())),
                lookups.musclesById().getOrDefault(exercise.getId(), List.of()),
                exercise.getPhotoUrl(),
                exercise.getVideoUrl(),
                exercise.getMediaAttribution());
    }

    @Cacheable(CacheConfig.EXERCISE_DETAIL)
    @Transactional(readOnly = true)
    public ExerciseDetailResponse getDetail(UUID userId, UUID exerciseId) {
        Exercise exercise = requireVisibleExercise(userId, exerciseId);

        String name = exerciseTranslationRepository
                .findByExerciseIdAndLocale(exerciseId, LOCALE)
                .map(ExerciseTranslation::getName)
                .orElse(exercise.getCode());
        String description = exerciseTranslationRepository
                .findByExerciseIdAndLocale(exerciseId, LOCALE)
                .map(ExerciseTranslation::getDescription)
                .orElse(null);
        Set<MeasurementProfile> profiles = exerciseMeasurementProfileRepository.findByExerciseId(exerciseId).stream()
                .map(ExerciseMeasurementProfile::getProfile)
                .collect(Collectors.toSet());
        List<MuscleTargetResponse> muscles = exerciseMuscleRepository.findByExerciseId(exerciseId).stream()
                .map(m -> new MuscleTargetResponse(m.getMuscle().getCode(), m.getRole()))
                .toList();

        return new ExerciseDetailResponse(
                exercise.getId(),
                exercise.getCode(),
                name,
                description,
                exercise.isSystemExercise(),
                exercise.getMovementType(),
                exercise.getEstimatedCaloriesPerMinute(),
                exercise.getInstructions(),
                profiles,
                muscles,
                exercise.getPhotoUrl(),
                exercise.getVideoUrl(),
                exercise.getMediaAttribution());
    }

    @CacheEvict(value = CacheConfig.EXERCISE_MUSCLE_SEARCH, allEntries = true)
    @Transactional
    public ExerciseDetailResponse createCustomExercise(UUID userId, CreateExerciseRequest request) {
        User owner = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        List<Muscle> muscles = request.muscles().stream()
                .map(MuscleTargetRequest::muscleCode)
                .distinct()
                .map(code -> muscleRepository
                        .findByCode(code)
                        .orElseThrow(() -> new BusinessRuleException(
                                "exercise.unknown-muscle-code", "Unknown muscle code: " + code)))
                .toList();
        Map<String, Muscle> muscleByCode = muscles.stream().collect(Collectors.toMap(Muscle::getCode, m -> m));

        Exercise exercise = new Exercise();
        exercise.setCode(generateCode(request.name()));
        exercise.setSystemExercise(false);
        exercise.setOwnerUser(owner);
        exercise.setMovementType(request.movementType());
        exercise.setInstructions(request.instructions());
        // Canonical unsigned references only, never the signed URL the client echoes back (KAN-107).
        exercise.setPhotoUrl(MediaUrls.canonicalize(request.photoUrl()));
        exercise.setVideoUrl(MediaUrls.canonicalize(request.videoUrl()));
        exercise = exerciseRepository.save(exercise);

        ExerciseTranslation translation = new ExerciseTranslation();
        translation.setExercise(exercise);
        translation.setLocale(LOCALE);
        translation.setName(request.name());
        translation.setDescription(request.description());
        exerciseTranslationRepository.save(translation);

        for (MeasurementProfile profile : request.measurementProfiles()) {
            ExerciseMeasurementProfile emp = new ExerciseMeasurementProfile();
            emp.setExercise(exercise);
            emp.setProfile(profile);
            exerciseMeasurementProfileRepository.save(emp);
        }

        for (MuscleTargetRequest target : request.muscles()) {
            ExerciseMuscle exerciseMuscle = new ExerciseMuscle();
            exerciseMuscle.setExercise(exercise);
            exerciseMuscle.setMuscle(muscleByCode.get(target.muscleCode()));
            exerciseMuscle.setRole(target.role());
            exerciseMuscleRepository.save(exerciseMuscle);
        }

        return getDetail(userId, exercise.getId());
    }

    /** Exposed for other modules (e.g. {@code workout.WorkoutService}) that reference an exercise by id. */
    @Transactional(readOnly = true)
    public Exercise getVisibleExercise(UUID userId, UUID exerciseId) {
        return requireVisibleExercise(userId, exerciseId);
    }

    private Exercise requireVisibleExercise(UUID userId, UUID exerciseId) {
        Exercise exercise =
                exerciseRepository.findById(exerciseId).orElseThrow(() -> new ResourceNotFoundException("Exercise not found"));
        boolean ownedByUser = exercise.getOwnerUser() != null && userId.equals(exercise.getOwnerUser().getId());
        if (!exercise.isSystemExercise() && !ownedByUser) {
            throw new ResourceNotFoundException("Exercise not found");
        }
        return exercise;
    }

    private String generateCode(String name) {
        String slug = name.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
        String suffix = UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        return (slug.isEmpty() ? "EXERCISE" : slug) + "_" + suffix;
    }
}
