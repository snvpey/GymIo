package com.gymio.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.RegisterRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * KAN-108 on a real database: notice sent once, deletion only after notice + delay, any activity
 * resets the cycle. Retention 10 days, notice 2 days, the scheduled job is off and the service is
 * run directly. Dates are moved back in the database instead of faking the clock.
 */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "gymio.privacy.inactive-accounts.enabled=false",
            "gymio.privacy.inactive-accounts.retention=10d",
            "gymio.privacy.inactive-accounts.notice-period=2d"
        })
class InactiveAccountPurgeIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private InactiveAccountPurgeService purgeService;

    @MockBean
    private NotificationSender notificationSender;

    @Test
    void newAccount_isActive() {
        register("purge-new@example.com", "PurgeNew");

        purgeService.run();

        assertThat(exists("purge-new@example.com")).isTrue();
        assertThat(noticeSentAt("purge-new@example.com")).isNull();
    }

    @Test
    void noticeIsSentOnce_thenAccountIsDeletedOnlyAfterTheNoticePeriod() {
        register("purge-old@example.com", "PurgeOld");
        reset(notificationSender);
        setDates("purge-old@example.com", "9 days", null);

        purgeService.run();
        purgeService.run();

        verify(notificationSender, times(1)).sendInactivityNotice(any(), any());
        assertThat(noticeSentAt("purge-old@example.com")).isNotNull();

        // Past the retention, but warned only 1 day ago: kept.
        setDates("purge-old@example.com", "11 days", "1 day");
        purgeService.run();
        assertThat(exists("purge-old@example.com")).isTrue();

        // Warned 3 days ago: deleted.
        setDates("purge-old@example.com", "11 days", "3 days");
        purgeService.run();
        assertThat(exists("purge-old@example.com")).isFalse();
    }

    @Test
    void activity_cancelsThePendingNotice() {
        String token = register("purge-back@example.com", "PurgeBack");
        setDates("purge-back@example.com", "11 days", "3 days");

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        assertThat(restTemplate
                        .exchange(url("/api/auth/me"), HttpMethod.GET, new HttpEntity<>(headers), String.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.OK);

        assertThat(noticeSentAt("purge-back@example.com")).isNull();
        purgeService.run();
        assertThat(exists("purge-back@example.com")).isTrue();
    }

    private String register(String email, String displayName) {
        AuthResponse response = restTemplate
                .postForEntity(
                        url("/api/auth/register"),
                        new RegisterRequest(email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null),
                        AuthResponse.class)
                .getBody();
        return response.accessToken();
    }

    private void setDates(String email, String inactiveFor, String noticeAgo) {
        jdbcTemplate.update(
                "UPDATE users SET last_active_at = now() - CAST(? AS interval), "
                        + "inactivity_notice_sent_at = CASE WHEN CAST(? AS text) IS NULL THEN NULL ELSE now() - CAST(? AS interval) END "
                        + "WHERE email = ?",
                inactiveFor,
                noticeAgo,
                noticeAgo,
                email);
    }

    private boolean exists(String email) {
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        return count != null && count > 0;
    }

    private Object noticeSentAt(String email) {
        return jdbcTemplate.queryForObject(
                "SELECT inactivity_notice_sent_at FROM users WHERE email = ?", Object.class, email);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
