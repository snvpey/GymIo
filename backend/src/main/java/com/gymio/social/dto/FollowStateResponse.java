package com.gymio.social.dto;

import com.gymio.social.ViewerRelation;

/** Relation after a follow action: FOLLOWING for a public account, REQUESTED for a private one. */
public record FollowStateResponse(ViewerRelation relation) {}
