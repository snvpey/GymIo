package com.gymio.muscle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class MuscleServiceTest {

    @Mock
    private MuscleRepository muscleRepository;

    @Mock
    private MuscleTranslationRepository muscleTranslationRepository;

    private static void setId(Object entity, java.util.UUID id) {
        try {
            var field = entity.getClass().getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void listAll_resolvesTranslationsAndParentCode() {
        Muscle upperBody = new Muscle();
        upperBody.setCode("UPPER_BODY");
        setId(upperBody, java.util.UUID.randomUUID());

        Muscle chest = new Muscle();
        chest.setCode("CHEST");
        chest.setParentMuscle(upperBody);
        setId(chest, java.util.UUID.randomUUID());

        MuscleTranslation upperBodyTranslation = new MuscleTranslation();
        upperBodyTranslation.setMuscle(upperBody);
        upperBodyTranslation.setLocale("fr-FR");
        upperBodyTranslation.setName("Haut du corps");

        MuscleTranslation chestTranslation = new MuscleTranslation();
        chestTranslation.setMuscle(chest);
        chestTranslation.setLocale("fr-FR");
        chestTranslation.setName("Pectoraux");

        when(muscleRepository.findAll()).thenReturn(List.of(upperBody, chest));
        when(muscleTranslationRepository.findByLocale("fr-FR"))
                .thenReturn(List.of(upperBodyTranslation, chestTranslation));

        MuscleService service = new MuscleService(muscleRepository, muscleTranslationRepository);
        var responses = service.listAll();

        assertThat(responses).hasSize(2);
        assertThat(responses)
                .filteredOn(r -> r.code().equals("CHEST"))
                .first()
                .satisfies(r -> {
                    assertThat(r.name()).isEqualTo("Pectoraux");
                    assertThat(r.parentCode()).isEqualTo("UPPER_BODY");
                });
        assertThat(responses)
                .filteredOn(r -> r.code().equals("UPPER_BODY"))
                .first()
                .satisfies(r -> assertThat(r.parentCode()).isNull());
    }
}
