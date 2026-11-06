package com.gymio.auth.verification;

import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.notification.SmsVerifier;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Optional phone number check by SMS code (Twilio Verify). Changing the number clears the
 * previous confirmation.
 */
@Service
public class PhoneVerificationService {

    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);

    private static final Pattern E164 = Pattern.compile("^\\+[1-9]\\d{7,14}$");
    private static final Pattern SEPARATORS = Pattern.compile("[\\s.\\-()]");

    private final UserRepository userRepository;
    private final SmsVerifier smsVerifier;
    private final Clock clock;

    @Autowired
    public PhoneVerificationService(UserRepository userRepository, SmsVerifier smsVerifier) {
        this(userRepository, smsVerifier, Clock.systemUTC());
    }

    PhoneVerificationService(UserRepository userRepository, SmsVerifier smsVerifier, Clock clock) {
        this.userRepository = userRepository;
        this.smsVerifier = smsVerifier;
        this.clock = clock;
    }

    /**
     * Sends a code to {@code requestedPhone}, or to the number already on the account when null.
     * A new number replaces the stored one (and its confirmation) once the SMS has been sent.
     */
    @Transactional
    public void sendCode(UUID userId, String requestedPhone) {
        if (!smsVerifier.isAvailable()) {
            throw new BusinessRuleException("auth.sms-unavailable", "SMS verification is not configured");
        }
        User user = findUser(userId);
        String phone = requestedPhone != null && !requestedPhone.isBlank() ? requestedPhone.trim() : user.getPhoneNumber();
        if (phone == null || phone.isBlank()) {
            throw new BusinessRuleException("auth.phone-missing", "No phone number on this account");
        }
        String e164 = toE164(phone);
        Instant now = clock.instant();
        if (user.getPhoneCodeSentAt() != null && user.getPhoneCodeSentAt().isAfter(now.minus(RESEND_COOLDOWN))) {
            throw new BusinessRuleException("auth.phone-code-too-soon", "Wait a minute before asking for a new code");
        }
        if (!Objects.equals(phone, user.getPhoneNumber())) {
            user.setPhoneNumber(phone);
            user.setPhoneVerifiedAt(null);
        }
        if (!smsVerifier.sendCode(e164)) {
            throw new BusinessRuleException("auth.sms-send-failed", "The SMS could not be sent");
        }
        user.setPhoneCodeSentAt(now);
    }

    @Transactional
    public UserSummaryResponse verifyCode(UUID userId, String code) {
        User user = findUser(userId);
        if (user.getPhoneNumber() == null || user.getPhoneNumber().isBlank()) {
            throw new BusinessRuleException("auth.phone-missing", "No phone number on this account");
        }
        if (user.getPhoneVerifiedAt() == null) {
            if (!smsVerifier.checkCode(toE164(user.getPhoneNumber()), code)) {
                throw new BusinessRuleException("auth.phone-code-invalid", "Wrong or expired code");
            }
            user.setPhoneVerifiedAt(clock.instant());
        }
        return UserSummaryResponse.from(user);
    }

    /** "+33 6 12 34 56 78" or "0033612345678" become "+33612345678". */
    static String toE164(String phone) {
        String compact = SEPARATORS.matcher(phone).replaceAll("");
        if (compact.startsWith("00")) {
            compact = "+" + compact.substring(2);
        }
        if (!E164.matcher(compact).matches()) {
            throw new BusinessRuleException("auth.phone-invalid", "Phone number must include its country code");
        }
        return compact;
    }

    private User findUser(UUID userId) {
        return userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
