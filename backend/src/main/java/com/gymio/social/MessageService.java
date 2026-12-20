package com.gymio.social;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.social.dto.ConversationMessagesResponse;
import com.gymio.social.dto.ConversationResponse;
import com.gymio.social.dto.MessageResponse;
import com.gymio.social.dto.UnreadMessagesResponse;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Private messages (GYM-203): two-person conversations, only between accounts that follow each
 * other (both follows accepted). A block either way cuts the conversation: it leaves the list and
 * answers 404, without being deleted. When the two accounts stop following each other, the
 * conversation stays readable but no message can be sent. A reported message disappears for its
 * reporter at once and is logged for moderation. Everything goes with the account (cascade).
 */
@Service
public class MessageService {

    private static final Logger log = LoggerFactory.getLogger(MessageService.class);
    /** Latest messages sent with a conversation. */
    static final int MESSAGES_PAGE = 100;

    private final ConversationRepository conversationRepository;
    private final DirectMessageRepository messageRepository;
    private final MessageReportRepository reportRepository;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;
    private final UserRepository userRepository;

    public MessageService(
            ConversationRepository conversationRepository,
            DirectMessageRepository messageRepository,
            MessageReportRepository reportRepository,
            FollowRepository followRepository,
            UserBlockRepository userBlockRepository,
            UserRepository userRepository) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.reportRepository = reportRepository;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
        this.userRepository = userRepository;
    }

    /** Conversations with at least one message, most recent first, blocked accounts left out. */
    @Transactional(readOnly = true)
    public List<ConversationResponse> conversations(UUID viewerId) {
        Set<UUID> hidden = new HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        List<Conversation> conversations = conversationRepository.findActiveOf(viewerId).stream()
                .filter(c -> !hidden.contains(c.otherThan(viewerId)))
                .toList();
        if (conversations.isEmpty()) {
            return List.of();
        }
        Map<UUID, Long> unread = unreadByConversation(viewerId, conversations);
        Map<UUID, User> others = userRepository
                .findAllById(conversations.stream().map(c -> c.otherThan(viewerId)).toList())
                .stream()
                .collect(Collectors.toMap(User::getId, u -> u));
        return conversations.stream()
                .filter(c -> others.containsKey(c.otherThan(viewerId)))
                .map(c -> toResponse(c, viewerId, others.get(c.otherThan(viewerId)), unread.getOrDefault(c.getId(), 0L)))
                .toList();
    }

    /** Opens (or creates) the conversation with {@code username}: mutual follow and no block. */
    @Transactional
    public ConversationResponse open(UUID viewerId, String username) {
        User other = userRepository
                .findByDisplayNameIgnoreCase(username == null ? "" : username.trim())
                .filter(User::isProfileComplete)
                .filter(found -> !found.getId().equals(viewerId))
                .filter(found -> !userBlockRepository.existsBetween(viewerId, found.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
        if (!mutual(viewerId, other.getId())) {
            throw new BusinessRuleException("messages.not-mutual", "Messages are only between accounts that follow each other");
        }
        Conversation pair = new Conversation(viewerId, other.getId());
        Conversation conversation = conversationRepository
                .findByUserAIdAndUserBId(pair.getUserAId(), pair.getUserBId())
                .orElseGet(() -> conversationRepository.save(pair));
        return toResponse(conversation, viewerId, other, unreadByConversation(viewerId, List.of(conversation))
                .getOrDefault(conversation.getId(), 0L));
    }

    /** The latest messages, oldest first; opening them marks the received ones read. */
    @Transactional
    public ConversationMessagesResponse messages(UUID viewerId, UUID conversationId) {
        Conversation conversation = requireOpenConversation(viewerId, conversationId);
        messageRepository.markRead(conversationId, viewerId, Instant.now());
        Set<UUID> reported = new HashSet<>(reportRepository.findMessageIdsReportedBy(viewerId));
        List<DirectMessage> latest = new java.util.ArrayList<>(
                messageRepository.findByConversationIdOrderByCreatedAtDesc(conversationId, PageRequest.of(0, MESSAGES_PAGE)));
        java.util.Collections.reverse(latest);
        List<MessageResponse> messages = latest.stream()
                .filter(m -> !reported.contains(m.getId()))
                .map(m -> toMessage(m, viewerId))
                .toList();
        User other = requireUser(conversation.otherThan(viewerId));
        return new ConversationMessagesResponse(toResponse(conversation, viewerId, other, 0L), messages);
    }

    @Transactional
    public MessageResponse send(UUID viewerId, UUID conversationId, String body) {
        Conversation conversation = requireOpenConversation(viewerId, conversationId);
        String text = body == null ? "" : body.strip();
        if (text.isEmpty() || text.length() > DirectMessage.MAX_LENGTH) {
            throw new BusinessRuleException("messages.invalid", "A message has 1 to 1000 characters");
        }
        if (!mutual(viewerId, conversation.otherThan(viewerId))) {
            throw new BusinessRuleException("messages.not-mutual", "Messages are only between accounts that follow each other");
        }
        DirectMessage saved = messageRepository.save(new DirectMessage(conversationId, viewerId, text));
        conversation.setLastMessageAt(saved.getCreatedAt());
        return toMessage(saved, viewerId);
    }

    @Transactional
    public void report(UUID viewerId, UUID messageId, String reason) {
        DirectMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException("Message not found"));
        requireOpenConversation(viewerId, message.getConversationId());
        if (message.getSenderId().equals(viewerId)) {
            throw new BusinessRuleException("social.report-own", "You cannot report your own message");
        }
        if (!reportRepository.existsByMessageIdAndReporterId(messageId, viewerId)) {
            String text = reason == null || reason.isBlank() ? null : reason.trim();
            reportRepository.save(new MessageReport(messageId, viewerId, text));
            log.warn("Private message reported (moderation): message={} reports={}",
                    messageId, reportRepository.countByMessageId(messageId));
        }
    }

    @Transactional(readOnly = true)
    public UnreadMessagesResponse unread(UUID viewerId) {
        Set<UUID> hidden = new HashSet<>(userBlockRepository.findHiddenUserIds(viewerId));
        List<Conversation> open = conversationRepository.findActiveOf(viewerId).stream()
                .filter(c -> !hidden.contains(c.otherThan(viewerId)))
                .toList();
        long total = open.isEmpty() ? 0 : unreadByConversation(viewerId, open).values().stream().mapToLong(Long::longValue).sum();
        return new UnreadMessagesResponse(total);
    }

    private Conversation requireOpenConversation(UUID viewerId, UUID conversationId) {
        Conversation conversation = conversationRepository
                .findById(conversationId)
                .filter(c -> c.involves(viewerId))
                .orElseThrow(() -> new ResourceNotFoundException("Conversation not found"));
        if (userBlockRepository.existsBetween(viewerId, conversation.otherThan(viewerId))) {
            throw new ResourceNotFoundException("Conversation not found");
        }
        return conversation;
    }

    private boolean mutual(UUID one, UUID other) {
        return accepted(one, other) && accepted(other, one);
    }

    private boolean accepted(UUID follower, UUID followed) {
        return followRepository
                .findByFollowerIdAndFollowedId(follower, followed)
                .filter(f -> f.getStatus() == FollowStatus.ACCEPTED)
                .isPresent();
    }

    private Map<UUID, Long> unreadByConversation(UUID viewerId, List<Conversation> conversations) {
        return messageRepository
                .countUnreadByConversation(conversations.stream().map(Conversation::getId).toList(), viewerId)
                .stream()
                .collect(Collectors.toMap(row -> (UUID) row[0], row -> ((Number) row[1]).longValue()));
    }

    private User requireUser(UUID id) {
        return userRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Conversation not found"));
    }

    private ConversationResponse toResponse(Conversation conversation, UUID viewerId, User other, long unread) {
        DirectMessage last = messageRepository
                .findByConversationIdOrderByCreatedAtDesc(conversation.getId(), PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .orElse(null);
        return new ConversationResponse(
                conversation.getId(),
                other.getDisplayName(),
                other.getAvatarUrl(),
                last == null ? null : last.getBody(),
                last == null ? null : last.getCreatedAt(),
                last != null && last.getSenderId().equals(viewerId),
                unread,
                mutual(viewerId, other.getId()));
    }

    private static MessageResponse toMessage(DirectMessage message, UUID viewerId) {
        return new MessageResponse(message.getId(), message.getBody(), message.getCreatedAt(), message.getSenderId().equals(viewerId));
    }
}
