package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** KAN-108: notice before deletion, deletion only after notice + delay, demo account excluded. */
@ExtendWith(MockitoExtension.class)
class InactiveAccountPurgeServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-23T03:30:00Z");
    private static final Duration RETENTION = Duration.ofDays(1095);
    private static final Duration NOTICE = Duration.ofDays(30);

    @Mock
    private UserRepository userRepository;

    @Mock
    private NotificationSender notificationSender;

    @Mock
    private PrivacyService privacyService;

    private InactiveAccountPurgeService service;

    @BeforeEach
    void setUp() {
        InactiveAccountProperties properties =
                new InactiveAccountProperties(true, RETENTION, NOTICE, List.of("Admin@Gymio.app"));
        service = new InactiveAccountPurgeService(
                properties, userRepository, notificationSender, privacyService, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void run_sendsNoticeToAccountsReachingTheNoticeThreshold_andStoresItsDate() {
        User user = user("old@example.com", NOW.minus(RETENTION).plus(Duration.ofDays(10)));
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtIsNullAndDemoAccountFalse(NOW.minus(RETENTION).plus(NOTICE)))
                .thenReturn(List.of(user));
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtBeforeAndDemoAccountFalse(any(), any())).thenReturn(List.of());

        InactiveAccountPurgeService.Result result = service.run();

        assertThat(result.noticesSent()).isEqualTo(1);
        assertThat(user.getInactivityNoticeSentAt()).isEqualTo(NOW);
        // Deletion is announced no earlier than the notice period, even if the account is already close to the limit.
        verify(notificationSender).sendInactivityNotice(user, NOW.plus(NOTICE));
        verify(privacyService, never()).deleteInactiveAccount(any());
    }

    @Test
    void run_deletesOnlyAccountsWarnedAtLeastTheNoticePeriodAgo() {
        User user = user("gone@example.com", NOW.minus(RETENTION).minusSeconds(1));
        user.setInactivityNoticeSentAt(NOW.minus(NOTICE));
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtIsNullAndDemoAccountFalse(any())).thenReturn(List.of());
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtBeforeAndDemoAccountFalse(
                        NOW.minus(RETENTION), NOW.minus(NOTICE).plusNanos(1)))
                .thenReturn(List.of(user));

        InactiveAccountPurgeService.Result result = service.run();

        assertThat(result.accountsDeleted()).isEqualTo(1);
        verify(privacyService).deleteInactiveAccount(user.getId());
    }

    @Test
    void run_neverWarnsNorDeletesExcludedAccounts() {
        User demo = user("admin@gymio.app", NOW.minus(Duration.ofDays(5000)));
        demo.setInactivityNoticeSentAt(NOW.minus(Duration.ofDays(400)));
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtIsNullAndDemoAccountFalse(any())).thenReturn(List.of(demo));
        when(userRepository.findByLastActiveAtBeforeAndInactivityNoticeSentAtBeforeAndDemoAccountFalse(any(), any())).thenReturn(List.of(demo));

        InactiveAccountPurgeService.Result result = service.run();

        assertThat(result).isEqualTo(new InactiveAccountPurgeService.Result(0, 0));
        verify(notificationSender, never()).sendInactivityNotice(any(), any());
        verify(privacyService, never()).deleteInactiveAccount(eq(demo.getId()));
    }

    @Test
    void properties_refuseANoticePeriodLongerThanRetention() {
        assertThatThrownBy(() -> new InactiveAccountProperties(true, Duration.ofDays(10), Duration.ofDays(10), null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void properties_defaultTo3YearsAnd30Days() {
        InactiveAccountProperties properties = new InactiveAccountProperties(true, null, null, null);

        assertThat(properties.retention()).isEqualTo(Duration.ofDays(1095));
        assertThat(properties.noticePeriod()).isEqualTo(Duration.ofDays(30));
        assertThat(properties.isExcluded("anyone@example.com")).isFalse();
    }

    private static User user(String email, Instant lastActiveAt) {
        User user = new User();
        user.setEmail(email);
        user.setLastActiveAt(lastActiveAt);
        try {
            Field id = User.class.getDeclaredField("id");
            id.setAccessible(true);
            id.set(user, UUID.randomUUID());
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return user;
    }
}
