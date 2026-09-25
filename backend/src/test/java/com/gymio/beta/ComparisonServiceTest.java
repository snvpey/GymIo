package com.gymio.beta;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.gymio.common.enums.Sex;
import com.gymio.exercise.Exercise;
import com.gymio.performance.EpleyOneRepMaxEstimator;
import com.gymio.performance.OneRepMaxEstimator;
import com.gymio.session.SessionExercise;
import com.gymio.session.SessionExerciseRepository;
import com.gymio.session.Set;
import com.gymio.session.SetRepository;
import com.gymio.session.WorkoutSession;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ComparisonServiceTest {

    @Mock
    private SessionExerciseRepository sessionExerciseRepository;

    @Mock
    private SetRepository setRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private BetaAccessGuard betaAccessGuard;

    private final OneRepMaxEstimator oneRepMaxEstimator = new EpleyOneRepMaxEstimator();

    private ComparisonService service;

    @BeforeEach
    void setUp() {
        service = new ComparisonService(sessionExerciseRepository, setRepository, oneRepMaxEstimator, userRepository, betaAccessGuard);
    }

    private static void setId(Object entity, UUID id) {
        try {
            var field = entity.getClass().getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException(e);
        }
    }

    private SessionExercise slotFor(UUID userId, Sex sex) {
        User user = new User();
        setId(user, userId);
        user.setSex(sex);

        WorkoutSession session = new WorkoutSession();
        setId(session, UUID.randomUUID());
        session.setUser(user);

        SessionExercise slot = new SessionExercise();
        setId(slot, UUID.randomUUID());
        slot.setSession(session);
        slot.setExercise(new Exercise());
        return slot;
    }

    private Set setOf(int reps, BigDecimal load) {
        Set set = new Set();
        set.setRepetitions(reps);
        set.setExternalLoadKg(load);
        set.setEstimatedTotalLoadKg(load);
        return set;
    }

    @Test
    void compare_returnsInsufficientDataWhenUserHasNeverPerformedIt() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        when(sessionExerciseRepository.findByExercise_Id(exerciseId)).thenReturn(List.of());

        var response = service.compare(userId, exerciseId);

        assertThat(response.sufficientData()).isFalse();
        assertThat(response.yourValueKg()).isNull();
    }

    @Test
    void compare_returnsInsufficientDataWhenFewerThanThreeOtherUsers() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();

        SessionExercise mine = slotFor(userId, Sex.MALE);
        SessionExercise other1 = slotFor(UUID.randomUUID(), Sex.MALE);

        when(sessionExerciseRepository.findByExercise_Id(exerciseId)).thenReturn(List.of(mine, other1));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(mine.getId())).thenReturn(List.of(setOf(5, new BigDecimal("100"))));
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(other1.getId())).thenReturn(List.of(setOf(5, new BigDecimal("90"))));

        var response = service.compare(userId, exerciseId);

        assertThat(response.sufficientData()).isFalse();
        assertThat(response.yourValueKg()).isNotNull();
        assertThat(response.sampleSize()).isEqualTo(1);
    }

    @Test
    void compare_segmentsBySexWhenEnoughSameSexData() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();

        List<SessionExercise> slots = new ArrayList<>();
        SessionExercise mine = slotFor(userId, Sex.FEMALE);
        slots.add(mine);
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(mine.getId())).thenReturn(List.of(setOf(5, new BigDecimal("60"))));

        for (int i = 0; i < 3; i++) {
            SessionExercise sameSex = slotFor(UUID.randomUUID(), Sex.FEMALE);
            slots.add(sameSex);
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(sameSex.getId()))
                    .thenReturn(List.of(setOf(5, new BigDecimal("50"))));
        }
        for (int i = 0; i < 3; i++) {
            SessionExercise otherSex = slotFor(UUID.randomUUID(), Sex.MALE);
            slots.add(otherSex);
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(otherSex.getId()))
                    .thenReturn(List.of(setOf(5, new BigDecimal("120"))));
        }

        when(sessionExerciseRepository.findByExercise_Id(exerciseId)).thenReturn(slots);
        User self = new User();
        setId(self, userId);
        self.setSex(Sex.FEMALE);
        when(userRepository.findById(userId)).thenReturn(java.util.Optional.of(self));
        when(userRepository.findAllById(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            List<User> users = new ArrayList<>();
            for (SessionExercise slot : slots) {
                if (!slot.getSession().getUser().getId().equals(userId)) {
                    users.add(slot.getSession().getUser());
                }
            }
            return users;
        });

        var response = service.compare(userId, exerciseId);

        assertThat(response.sufficientData()).isTrue();
        assertThat(response.segmentedBySex()).isTrue();
        assertThat(response.sampleSize()).isEqualTo(3);
    }

    @Test
    void compare_toleratesOtherUsersWithNoSexSetWithoutThrowing() {
        // Regression: Collectors.toMap(User::getId, User::getSex) throws NPE the moment any other
        // user's sex is null (a legitimately optional profile field) — found via manual curl
        // verification against real accumulated dev data, not from this test alone.
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();

        List<SessionExercise> slots = new ArrayList<>();
        SessionExercise mine = slotFor(userId, Sex.MALE);
        slots.add(mine);
        when(setRepository.findBySessionExerciseIdOrderByOrderIndex(mine.getId())).thenReturn(List.of(setOf(5, new BigDecimal("100"))));

        for (int i = 0; i < 3; i++) {
            SessionExercise noSex = slotFor(UUID.randomUUID(), null);
            slots.add(noSex);
            when(setRepository.findBySessionExerciseIdOrderByOrderIndex(noSex.getId())).thenReturn(List.of(setOf(5, new BigDecimal("80"))));
        }

        when(sessionExerciseRepository.findByExercise_Id(exerciseId)).thenReturn(slots);
        User self = new User();
        setId(self, userId);
        self.setSex(Sex.MALE);
        when(userRepository.findById(userId)).thenReturn(java.util.Optional.of(self));
        when(userRepository.findAllById(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            List<User> users = new ArrayList<>();
            for (SessionExercise slot : slots) {
                if (!slot.getSession().getUser().getId().equals(userId)) {
                    users.add(slot.getSession().getUser());
                }
            }
            return users;
        });

        var response = service.compare(userId, exerciseId);

        assertThat(response.sufficientData()).isTrue();
        assertThat(response.segmentedBySex()).isFalse(); // no same-sex peers -> falls back to everyone
        assertThat(response.sampleSize()).isEqualTo(3);
    }
}
