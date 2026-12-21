package com.gymio.social.dto;

/** GYM-222: the reposts of a post after the viewer reposted it or took their repost back. */
public record RepostResponse(long repostsCount, boolean viewerReposted) {}
