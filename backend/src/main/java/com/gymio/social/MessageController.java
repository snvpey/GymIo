package com.gymio.social;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.media.MediaUrlSigner;
import com.gymio.social.dto.ConversationMessagesResponse;
import com.gymio.social.dto.ConversationResponse;
import com.gymio.social.dto.MessageRequest;
import com.gymio.social.dto.MessageResponse;
import com.gymio.social.dto.ReportRequest;
import com.gymio.social.dto.UnreadMessagesResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Private messages between accounts that follow each other (GYM-203). Signed-in users only. */
@RestController
@RequestMapping("/api/messages")
public class MessageController {

    private final MessageService messageService;
    private final MediaUrlSigner mediaUrlSigner;

    public MessageController(MessageService messageService, MediaUrlSigner mediaUrlSigner) {
        this.messageService = messageService;
        this.mediaUrlSigner = mediaUrlSigner;
    }

    @GetMapping("/conversations")
    public List<ConversationResponse> conversations(@AuthenticationPrincipal AuthenticatedUser user) {
        return messageService.conversations(user.id()).stream()
                .map(c -> c.withAvatarUrl(mediaUrlSigner::toClientUrl))
                .toList();
    }

    /** Opens or creates the conversation with an account. The user name is free text: query string. */
    @PostMapping("/conversations")
    public ConversationResponse open(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam String username) {
        return messageService.open(user.id(), username).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @GetMapping("/conversations/{conversationId}")
    public ConversationMessagesResponse messages(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID conversationId) {
        return messageService.messages(user.id(), conversationId).withAvatarUrl(mediaUrlSigner::toClientUrl);
    }

    @PostMapping("/conversations/{conversationId}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageResponse send(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID conversationId,
            @Valid @RequestBody MessageRequest request) {
        return messageService.send(user.id(), conversationId, request.body());
    }

    @PostMapping("/{messageId}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID messageId,
            @Valid @RequestBody(required = false) ReportRequest request) {
        messageService.report(user.id(), messageId, request == null ? null : request.reason());
    }

    @GetMapping("/unread-count")
    public UnreadMessagesResponse unread(@AuthenticationPrincipal AuthenticatedUser user) {
        return messageService.unread(user.id());
    }
}
