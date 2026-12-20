package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.ActivityNotificationsResponse;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** In-app notifications of the signed-in user (GYM-200): list, unread count, mark as read. */
@RestController
@RequestMapping("/api/notifications")
public class ActivityNotificationController {

    private final ActivityNotificationService notificationService;
    private final MediaUrlSigner mediaUrlSigner;

    public ActivityNotificationController(ActivityNotificationService notificationService, MediaUrlSigner mediaUrlSigner) {
        this.notificationService = notificationService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @GetMapping
    public ActivityNotificationsResponse list(@AuthenticationPrincipal AuthenticatedUser user) {
        return notificationService.list(user.id()).withAvatarUrls(mediaUrlSigner::toClientUrl);
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount(@AuthenticationPrincipal AuthenticatedUser user) {
        return Map.of("unreadCount", notificationService.unreadCount(user.id()));
    }

    @PostMapping("/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markSeen(@AuthenticationPrincipal AuthenticatedUser user) {
        notificationService.markSeen(user.id());
    }
}
