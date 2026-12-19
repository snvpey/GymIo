package com.gymio.social;

import com.gymio.social.dto.ReportedCommentResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin review of reported comments (GYM-179). ADMIN role only (SecurityConfig, /api/admin/**). */
@RestController
@RequestMapping("/api/admin/comment-reports")
public class ModerationController {

    private final ModerationService moderationService;

    public ModerationController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @GetMapping
    public List<ReportedCommentResponse> reportedComments() {
        return moderationService.reportedComments();
    }

    @DeleteMapping("/{commentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteComment(@PathVariable UUID commentId) {
        moderationService.deleteComment(commentId);
    }

    @PostMapping("/{commentId}/dismiss")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void dismissReports(@PathVariable UUID commentId) {
        moderationService.dismissReports(commentId);
    }
}
