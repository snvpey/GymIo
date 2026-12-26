package com.gymio.fonte;

import com.gymio.fonte.dto.FonteEntryResponse;
import com.gymio.fonte.dto.FonteSummaryResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Fonte, the GymIo currency (GYM-215). 10 per completed session, 5 per published note or article,
 * at most 50 a day (UTC) so that nobody farms it: the gain that goes over is cut to what is left,
 * or not recorded at all. Each source earns once; deleting the session or the post takes its gain
 * back. The total is the sum of the journal.
 */
@Service
public class FonteService {

    public static final int SESSION_REWARD = 10;
    public static final int POST_REWARD = 5;
    public static final int DAILY_CAP = 50;

    private final FonteEntryRepository repository;
    private final Clock clock;

    @Autowired
    public FonteService(FonteEntryRepository repository) {
        this(repository, Clock.systemUTC());
    }

    FonteService(FonteEntryRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** Records the gain of {@code sourceId} for {@code userId}; returns what was earned (0 at the cap or if already earned). */
    @Transactional
    public int award(UUID userId, FonteSource source, UUID sourceId) {
        if (repository.existsBySourceTypeAndSourceId(source, sourceId)) {
            return 0;
        }
        Instant now = clock.instant();
        long earnedToday = repository.sumByUserIdSince(userId, startOfDay(now));
        int amount = (int) Math.min(reward(source), Math.max(0, DAILY_CAP - earnedToday));
        if (amount <= 0) {
            return 0;
        }
        repository.save(new FonteEntry(userId, source, sourceId, amount, now));
        return amount;
    }

    /** Takes back the gain of a deleted session or post (nothing if it earned nothing). */
    @Transactional
    public void revoke(UUID userId, FonteSource source, UUID sourceId) {
        repository.deleteSource(userId, source, sourceId);
    }

    /** What {@code sourceId} earned, 0 when nothing. */
    @Transactional(readOnly = true)
    public int earnedFor(UUID userId, FonteSource source, UUID sourceId) {
        return repository.findByUserIdAndSourceTypeAndSourceId(userId, source, sourceId)
                .map(FonteEntry::getAmount)
                .orElse(0);
    }

    @Transactional(readOnly = true)
    public long total(UUID userId) {
        return repository.sumByUserId(userId);
    }

    @Transactional(readOnly = true)
    public FonteSummaryResponse summary(UUID userId) {
        return new FonteSummaryResponse(
                repository.sumByUserId(userId), repository.sumByUserIdSince(userId, startOfDay(clock.instant())), DAILY_CAP);
    }

    @Transactional(readOnly = true)
    public List<FonteEntryResponse> export(UUID userId) {
        return repository.findByUserIdOrderByCreatedAtAsc(userId).stream().map(FonteEntryResponse::from).toList();
    }

    private static int reward(FonteSource source) {
        return source == FonteSource.SESSION ? SESSION_REWARD : POST_REWARD;
    }

    private static Instant startOfDay(Instant now) {
        return LocalDate.ofInstant(now, ZoneOffset.UTC).atStartOfDay(ZoneOffset.UTC).toInstant();
    }
}
