package com.gymio.privacy;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Daily trigger of {@link InactiveAccountPurgeService} (KAN-108). Off when the feature is disabled. */
@Component
@ConditionalOnProperty(prefix = "gymio.privacy.inactive-accounts", name = "enabled", havingValue = "true")
public class InactiveAccountPurgeJob {

    private final InactiveAccountPurgeService purgeService;

    public InactiveAccountPurgeJob(InactiveAccountPurgeService purgeService) {
        this.purgeService = purgeService;
    }

    @Scheduled(cron = "${gymio.privacy.inactive-accounts.cron:0 30 3 * * *}", zone = "UTC")
    public void purge() {
        purgeService.run();
    }
}
