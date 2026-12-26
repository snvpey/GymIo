package com.gymio.fonte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;

/** GYM-215: barème (10 par séance, 5 par post), plafond de 50 par jour UTC, une fois par source. */
class FonteServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-26T18:30:00Z");
    private static final Instant START_OF_DAY = Instant.parse("2026-12-26T00:00:00Z");

    private final UUID userId = UUID.randomUUID();
    private FonteEntryRepository repository;
    private FonteService service;

    @BeforeEach
    void setUp() {
        repository = Mockito.mock(FonteEntryRepository.class);
        service = new FonteService(repository, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void session_earnsTen_andPost_earnsFive() {
        when(repository.sumByUserIdSince(userId, START_OF_DAY)).thenReturn(0L);

        assertThat(service.award(userId, FonteSource.SESSION, UUID.randomUUID())).isEqualTo(10);
        assertThat(service.award(userId, FonteSource.POST, UUID.randomUUID())).isEqualTo(5);
    }

    @Test
    void dailyCap_cutsTheLastGain_thenRecordsNothing() {
        when(repository.sumByUserIdSince(userId, START_OF_DAY)).thenReturn(45L);
        ArgumentCaptor<FonteEntry> saved = ArgumentCaptor.forClass(FonteEntry.class);

        assertThat(service.award(userId, FonteSource.SESSION, UUID.randomUUID())).isEqualTo(5);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getAmount()).isEqualTo(5);
        assertThat(saved.getValue().getCreatedAt()).isEqualTo(NOW);

        Mockito.reset(repository);
        when(repository.sumByUserIdSince(userId, START_OF_DAY)).thenReturn(50L);
        assertThat(service.award(userId, FonteSource.POST, UUID.randomUUID())).isZero();
        verify(repository, never()).save(any());
    }

    @Test
    void aSource_earnsOnlyOnce() {
        UUID sessionId = UUID.randomUUID();
        when(repository.existsBySourceTypeAndSourceId(FonteSource.SESSION, sessionId)).thenReturn(true);

        assertThat(service.award(userId, FonteSource.SESSION, sessionId)).isZero();
        verify(repository, never()).save(any());
    }

    @Test
    void revoke_deletesTheGainOfThatSourceOnly() {
        UUID postId = UUID.randomUUID();
        service.revoke(userId, FonteSource.POST, postId);
        verify(repository).deleteSource(eq(userId), eq(FonteSource.POST), eq(postId));
    }
}
