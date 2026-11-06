package com.gymio.auth.verification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.ForgotPasswordRequest;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.PhoneCodeRequest;
import com.gymio.auth.dto.PhoneVerifyRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.ResetPasswordRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.dto.VerifyEmailRequest;
import com.gymio.notification.EmailMessage;
import com.gymio.notification.EmailSender;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** E-mail confirmation, password reset and SMS check end to end, the e-mail provider mocked. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "gymio.notification.app-base-url=https://app.example.test",
            "gymio.notification.sms-dev-code=123456"
        })
class AccountVerificationControllerTest {

    private static final Pattern TOKEN = Pattern.compile("token=([A-Za-z0-9_-]+)");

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

    @MockBean
    private EmailSender emailSender;

    @BeforeEach
    void setUp() {
        clearInvocations(emailSender);
        when(emailSender.send(any())).thenReturn(true);
    }

    @Test
    void register_sendsConfirmationLink_andLinkConfirmsEmailOnce() {
        AuthResponse registered = register("verify@example.com", "verify_me");
        assertThat(registered.user().emailVerified()).isFalse();

        EmailMessage mail = lastEmail();
        assertThat(mail.to()).isEqualTo("verify@example.com");
        assertThat(mail.text()).contains("https://app.example.test/verify-email?token=");
        String token = tokenFrom(mail);

        ResponseEntity<Void> verify =
                restTemplate.postForEntity(url("/api/auth/email/verify"), new VerifyEmailRequest(token), Void.class);
        assertThat(verify.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(me(registered.accessToken()).emailVerified()).isTrue();

        ResponseEntity<ProblemDetail> reused =
                restTemplate.postForEntity(url("/api/auth/email/verify"), new VerifyEmailRequest(token), ProblemDetail.class);
        assertThat(reused.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(reused.getBody().getProperties()).containsEntry("errorCode", "auth.token-invalid");
    }

    @Test
    void resend_isThrottledRightAfterRegistration() {
        AuthResponse registered = register("resend@example.com", "resend_me");

        ResponseEntity<ProblemDetail> response = restTemplate.exchange(
                url("/api/auth/email/resend"), HttpMethod.POST, authorized(registered.accessToken(), null), ProblemDetail.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody().getProperties()).containsEntry("errorCode", "auth.email-too-soon");
    }

    @Test
    void forgotPassword_thenReset_allowsLoginWithNewPasswordOnly() {
        register("reset@example.com", "reset_me");
        clearInvocations(emailSender);

        ResponseEntity<Void> forgot = restTemplate.postForEntity(
                url("/api/auth/password/forgot"), new ForgotPasswordRequest("Reset@Example.com"), Void.class);
        assertThat(forgot.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        EmailMessage mail = lastEmail();
        assertThat(mail.text()).contains("/reset-password?token=");

        ResponseEntity<Void> reset = restTemplate.postForEntity(
                url("/api/auth/password/reset"), new ResetPasswordRequest(tokenFrom(mail), "brand-new-pass"), Void.class);
        assertThat(reset.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<AuthResponse> newLogin = restTemplate.postForEntity(
                url("/api/auth/login"), new LoginRequest("reset@example.com", "brand-new-pass"), AuthResponse.class);
        assertThat(newLogin.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(newLogin.getBody().user().emailVerified()).isTrue();

        ResponseEntity<ProblemDetail> oldLogin = restTemplate.postForEntity(
                url("/api/auth/login"), new LoginRequest("reset@example.com", "password123"), ProblemDetail.class);
        assertThat(oldLogin.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void forgotPassword_unknownEmail_stillReturns204AndSendsNothing() {
        clearInvocations(emailSender);

        ResponseEntity<Void> response = restTemplate.postForEntity(
                url("/api/auth/password/forgot"), new ForgotPasswordRequest("ghost@example.com"), Void.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        verify(emailSender, org.mockito.Mockito.never()).send(any());
    }

    @Test
    void phone_sendCodeThenVerifyWithDevCode() {
        AuthResponse registered = register("phone@example.com", "phone_me");

        ResponseEntity<Void> send = restTemplate.exchange(
                url("/api/auth/phone/send-code"),
                HttpMethod.POST,
                authorized(registered.accessToken(), new PhoneCodeRequest("+33 6 12 34 56 78")),
                Void.class);
        assertThat(send.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<ProblemDetail> wrong = restTemplate.exchange(
                url("/api/auth/phone/verify"),
                HttpMethod.POST,
                authorized(registered.accessToken(), new PhoneVerifyRequest("000000")),
                ProblemDetail.class);
        assertThat(wrong.getBody().getProperties()).containsEntry("errorCode", "auth.phone-code-invalid");

        ResponseEntity<UserSummaryResponse> ok = restTemplate.exchange(
                url("/api/auth/phone/verify"),
                HttpMethod.POST,
                authorized(registered.accessToken(), new PhoneVerifyRequest("123456")),
                UserSummaryResponse.class);
        assertThat(ok.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ok.getBody().phoneVerified()).isTrue();
        assertThat(ok.getBody().phoneNumber()).isEqualTo("+33 6 12 34 56 78");
    }

    private AuthResponse register(String email, String displayName) {
        RegisterRequest request = new RegisterRequest(
                email, "password123", "Test", "User", displayName, null, null, null, null, null, null, null);
        ResponseEntity<AuthResponse> response =
                restTemplate.postForEntity(url("/api/auth/register"), request, AuthResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private UserSummaryResponse me(String accessToken) {
        return restTemplate
                .exchange(url("/api/auth/me"), HttpMethod.GET, authorized(accessToken, null), UserSummaryResponse.class)
                .getBody();
    }

    private EmailMessage lastEmail() {
        ArgumentCaptor<EmailMessage> captor = ArgumentCaptor.forClass(EmailMessage.class);
        verify(emailSender, atLeastOnce()).send(captor.capture());
        List<EmailMessage> all = captor.getAllValues();
        return all.get(all.size() - 1);
    }

    private static String tokenFrom(EmailMessage mail) {
        Matcher matcher = TOKEN.matcher(mail.text());
        assertThat(matcher.find()).isTrue();
        return matcher.group(1);
    }

    private static <T> HttpEntity<T> authorized(String token, T body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return new HttpEntity<>(body, headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
