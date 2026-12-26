package com.gymio.social.dto;

import com.gymio.social.PostType;
import com.gymio.social.PostVisibility;
import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * A post as the viewer sees it (GYM-202). {@code updatedAt} is null when never edited,
 * {@code readingMinutes} is null for a note. {@code mine}: the viewer wrote it (edit and delete
 * instead of report and block). GYM-220: {@code kudosCount}, {@code viewerGaveKudos} and
 * {@code commentsCount}, like a shared session in the feed. GYM-222: {@code repostsCount},
 * {@code viewerReposted} and {@code canRepost} (someone else's PUBLIC post of a public profile).
 * GYM-233: {@code authorDemo}, the author is a GymIo demo account (« Compte GymIo » badge).
 */
public record PostResponse(
        UUID id,
        PostType type,
        String authorUsername,
        String authorAvatarUrl,
        String title,
        String subtitle,
        String body,
        String imageUrl,
        PostVisibility visibility,
        Instant createdAt,
        Instant updatedAt,
        Integer readingMinutes,
        boolean mine,
        long kudosCount,
        boolean viewerGaveKudos,
        long commentsCount,
        long repostsCount,
        boolean viewerReposted,
        boolean canRepost,
        boolean authorDemo) {

    public PostResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new PostResponse(
                id,
                type,
                authorUsername,
                mapper.apply(authorAvatarUrl),
                title,
                subtitle,
                body,
                mapper.apply(imageUrl),
                visibility,
                createdAt,
                updatedAt,
                readingMinutes,
                mine,
                kudosCount,
                viewerGaveKudos,
                commentsCount,
                repostsCount,
                viewerReposted,
                canRepost,
                authorDemo);
    }
}
