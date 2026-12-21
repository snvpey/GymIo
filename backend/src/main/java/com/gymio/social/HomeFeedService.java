package com.gymio.social;

import com.gymio.social.dto.FeedItemResponse;
import com.gymio.social.dto.HomeFeedItemResponse;
import com.gymio.social.dto.HomeFeedResponse;
import com.gymio.social.dto.PostResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Home feed (GYM-201): the shared sessions (GYM-167) and the notes and articles (GYM-202) of the
 * accounts the viewer follows (accepted follows only) and of the viewer, mixed and most recent
 * first. Paged by a time cursor, since two sources cannot share a page number: each page reads one
 * more item than asked from both sources, merges them and keeps the most recent ones. No health
 * data: session cards follow the feed rule, posts are free text written by their author. GYM-222:
 * the posts these accounts reposted join the mix as REPOST cards, at the time of the repost.
 */
@Service
public class HomeFeedService {

    static final int MAX_PAGE_SIZE = 50;

    private final FeedService feedService;
    private final PostService postService;

    public HomeFeedService(FeedService feedService, PostService postService) {
        this.feedService = feedService;
        this.postService = postService;
    }

    @Transactional(readOnly = true)
    public HomeFeedResponse getHomeFeed(UUID viewerId, Instant before, int size) {
        int limit = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        // No cursor: everything up to now (a little ahead, for clocks slightly out of step).
        Instant cursor = before == null ? Instant.now().plus(1, ChronoUnit.MINUTES) : before;
        List<UUID> authorIds = feedService.feedAuthorIds(viewerId);

        List<HomeFeedItemResponse> merged = new ArrayList<>();
        for (FeedItemResponse session : feedService.sharedSessionsBefore(viewerId, authorIds, cursor, limit + 1)) {
            Instant at = session.endedAt() != null ? session.endedAt() : session.startedAt();
            merged.add(new HomeFeedItemResponse(HomeFeedItemResponse.SESSION, at, session, null, null));
        }
        for (PostResponse post : postService.feedBefore(viewerId, authorIds, cursor, limit + 1)) {
            merged.add(new HomeFeedItemResponse(HomeFeedItemResponse.POST, post.createdAt(), null, post, null));
        }
        for (PostService.RepostedPost repost : postService.repostsBefore(viewerId, authorIds, cursor, limit + 1)) {
            merged.add(new HomeFeedItemResponse(
                    HomeFeedItemResponse.REPOST, repost.at(), null, repost.post(), repost.repostedBy()));
        }
        merged.sort(Comparator.comparing(HomeFeedItemResponse::at).reversed());

        if (merged.size() <= limit) {
            return new HomeFeedResponse(merged, null);
        }
        List<HomeFeedItemResponse> page = List.copyOf(merged.subList(0, limit));
        return new HomeFeedResponse(page, page.get(page.size() - 1).at());
    }
}
