package com.gymio.ai;

import com.gymio.common.enums.ExperienceLevel;
import java.util.List;

/** Everything the AI is given to re-order {@link #candidates()} with — never enough to invent a new one. */
public record AIRankingContext(
        List<CandidateSummary> candidates, ExperienceLevel level, List<String> objectives, List<String> constraints) {}
