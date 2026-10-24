package com.gymio.privacy;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Inactive account purge (KAN-108, politique de confidentialité).
 *
 * @param enabled master switch for the daily job
 * @param retention inactivity after which an account is deleted (default 3 years, product
 *     decision still to confirm)
 * @param noticePeriod how long before deletion the notice is sent; deletion also waits at least
 *     this long after the notice was actually sent
 * @param excludedEmails accounts never purged (demo account)
 */
@ConfigurationProperties(prefix = "gymio.privacy.inactive-accounts")
public record InactiveAccountProperties(
        boolean enabled, Duration retention, Duration noticePeriod, List<String> excludedEmails) {

    public InactiveAccountProperties {
        if (retention == null) {
            retention = Duration.ofDays(3 * 365);
        }
        if (noticePeriod == null) {
            noticePeriod = Duration.ofDays(30);
        }
        if (noticePeriod.isNegative() || noticePeriod.isZero() || noticePeriod.compareTo(retention) >= 0) {
            throw new IllegalArgumentException(
                    "gymio.privacy.inactive-accounts.notice-period must be positive and shorter than retention");
        }
        excludedEmails = excludedEmails == null
                ? List.of()
                : excludedEmails.stream().map(email -> email.trim().toLowerCase()).toList();
    }

    public boolean isExcluded(String email) {
        return email != null && excludedEmails.contains(email.trim().toLowerCase());
    }
}
