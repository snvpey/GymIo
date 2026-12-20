package com.gymio.social.dto;

import java.time.Instant;
import java.util.List;
import java.util.function.UnaryOperator;

/**
 * A page of the home feed (GYM-201), most recent first. {@code nextBefore} is the cursor of the
 * next page (send it back as {@code before}), null on the last page.
 */
public record HomeFeedResponse(List<HomeFeedItemResponse> items, Instant nextBefore) {

    public HomeFeedResponse withMediaUrls(UnaryOperator<String> mapper) {
        return new HomeFeedResponse(items.stream().map(item -> item.withMediaUrls(mapper)).toList(), nextBefore);
    }
}
