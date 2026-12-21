package com.gymio.social.dto;

import java.time.Instant;
import java.util.function.UnaryOperator;

/**
 * One card of the home feed (GYM-201): a shared session ({@code kind} SESSION, {@code session}
 * filled) or a note or article ({@code kind} POST, {@code post} filled). {@code at}: when the
 * session ended or the post was published, the order of the feed. GYM-222: {@code kind} REPOST is a
 * post reposted by an account the viewer follows ({@code post} filled, {@code repostedBy} its user
 * name, {@code at} the time of the repost); {@code repostedBy} is null for the other kinds.
 */
public record HomeFeedItemResponse(
        String kind, Instant at, FeedItemResponse session, PostResponse post, String repostedBy) {

    public static final String SESSION = "SESSION";
    public static final String POST = "POST";
    public static final String REPOST = "REPOST";

    public HomeFeedItemResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new HomeFeedItemResponse(
                kind,
                at,
                session == null ? null : session.withAvatarUrl(mapper),
                post == null ? null : post.withMediaUrls(mapper),
                repostedBy);
    }
}
