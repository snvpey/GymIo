package com.gymio.muscle;

import com.gymio.common.cache.CacheConfig;
import com.gymio.muscle.dto.MuscleResponse;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MuscleService {

    private static final String LOCALE = "fr-FR";

    private final MuscleRepository muscleRepository;
    private final MuscleTranslationRepository muscleTranslationRepository;

    public MuscleService(MuscleRepository muscleRepository, MuscleTranslationRepository muscleTranslationRepository) {
        this.muscleRepository = muscleRepository;
        this.muscleTranslationRepository = muscleTranslationRepository;
    }

    @Cacheable(CacheConfig.MUSCLES)
    @Transactional(readOnly = true)
    public List<MuscleResponse> listAll() {
        Map<java.util.UUID, String> namesById = muscleTranslationRepository.findByLocale(LOCALE).stream()
                .collect(Collectors.toMap(t -> t.getMuscle().getId(), MuscleTranslation::getName));

        return muscleRepository.findAll().stream()
                .map(muscle -> new MuscleResponse(
                        muscle.getCode(),
                        namesById.get(muscle.getId()),
                        muscle.getParentMuscle() != null ? muscle.getParentMuscle().getCode() : null,
                        muscle.getFrontPositionX(),
                        muscle.getFrontPositionY(),
                        muscle.getBackPositionX(),
                        muscle.getBackPositionY()))
                // Not Stream.toList(): the result is cached in Redis with GenericJackson2JsonRedisSerializer,
                // which stores no type id for that final immutable list class and then cannot read the
                // entry back (500 on every cache hit). A plain ArrayList round-trips.
                .collect(Collectors.toCollection(java.util.ArrayList::new));
    }
}
