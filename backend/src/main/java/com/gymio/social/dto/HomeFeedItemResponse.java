package com.gymio.social.dto;

import java.time.Instant;
import java.util.function.UnaryOperator;

/**
 * One card of the home feed (GYM-201): a shared session ({@code kind} SESSION, {@code session}
 * filled) or a note or article ({@code kind} POST, {@code post} filled). {@code at}: when the
 * session ended or the post was published, the order of the feed.
 */
public record HomeFeedItemResponse(String kind, Instant at, FeedItemResponse session, PostResponse post) {

    public static final String SESSION = "SESSION";
    public static final String POST = "POST";

    public HomeFeedItemResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new HomeFeedItemResponse(
                kind,
                at,
                session == null ? null : session.withAvatarUrl(mapper),
                post == null ? null : post.withMediaUrls(mapper));
    }
}
