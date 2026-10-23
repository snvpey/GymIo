package com.gymio.user;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserActivityServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-23T12:00:00Z");

    @Mock
    private UserRepository userRepository;

    @Test
    void recordActivity_writesAtMostOncePerDay() {
        UUID userId = UUID.randomUUID();
        UserActivityService service = new UserActivityService(userRepository, Clock.fixed(NOW, ZoneOffset.UTC));

        service.recordActivity(userId);

        verify(userRepository).touchLastActive(userId, NOW, NOW.minus(Duration.ofDays(1)));
    }

    @Test
    void recordActivity_neverPropagatesAFailure() {
        when(userRepository.touchLastActive(any(), any(), any())).thenThrow(new IllegalStateException("db down"));
        UserActivityService service = new UserActivityService(userRepository, Clock.fixed(NOW, ZoneOffset.UTC));

        service.recordActivity(UUID.randomUUID());
    }
}
