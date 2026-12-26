package com.gymio.social.dto;

import com.gymio.social.PostType;
import com.gymio.social.PostVisibility;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A post to publish or the new content of one (GYM-202). The rules per type (note: body of 500
 * characters at most, no title; article: title and body required) are checked by the service.
 * {@code visibility}, when absent: unchanged on edit, the author's default on create (GYM-231). {@code type} cannot change on edit.
 */
public record PostRequest(
        @NotNull PostType type,
        @Size(max = 120) String title,
        @Size(max = 200) String subtitle,
        @Size(max = 20000) String body,
        @Size(max = 500) String imageUrl,
        PostVisibility visibility) {}
