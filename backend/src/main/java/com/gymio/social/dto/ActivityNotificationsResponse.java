package com.gymio.social.dto;

import java.util.List;
import java.util.function.UnaryOperator;

/** The in-app notifications, most recent first, and how many are unread (GYM-200). */
public record ActivityNotificationsResponse(List<ActivityNotificationResponse> items, long unreadCount) {

    public ActivityNotificationsResponse withAvatarUrls(UnaryOperator<String> mapper) {
        return new ActivityNotificationsResponse(items.stream().map(item -> item.withAvatarUrl(mapper)).toList(), unreadCount);
    }
}
