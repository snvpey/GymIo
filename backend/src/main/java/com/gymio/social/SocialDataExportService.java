package com.gymio.social;

import com.gymio.session.WorkoutSessionRepository;
import com.gymio.social.dto.SocialExportResponse;
import com.gymio.social.dto.SocialExportResponse.Comment;
import com.gymio.social.dto.SocialExportResponse.ExportedPost;
import com.gymio.social.dto.SocialExportResponse.PostReportEntry;
import com.gymio.social.dto.SocialExportResponse.ProfileReportEntry;
import com.gymio.social.dto.SocialExportResponse.Relation;
import com.gymio.social.dto.SocialExportResponse.Report;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds the social part of the data export (GYM-178), read by the privacy module. */
@Service
public class SocialDataExportService {

    private final PublicProfileService publicProfileService;
    private final FollowRepository followRepository;
    private final UserBlockRepository userBlockRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final SessionKudosRepository kudosRepository;
    private final SessionCommentRepository commentRepository;
    private final CommentReportRepository reportRepository;
    private final ProfileReportRepository profileReportRepository;
    private final PostRepository postRepository;
    private final PostReportRepository postReportRepository;
    private final PostKudosRepository postKudosRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostCommentReportRepository postCommentReportRepository;
    private final ConversationRepository conversationRepository;
    private final DirectMessageRepository directMessageRepository;
    private final MessageReportRepository messageReportRepository;
    private final PostRepostRepository postRepostRepository;
    private final UserRepository userRepository;

    public SocialDataExportService(
            PublicProfileService publicProfileService,
            FollowRepository followRepository,
            UserBlockRepository userBlockRepository,
            WorkoutSessionRepository workoutSessionRepository,
            SessionKudosRepository kudosRepository,
            SessionCommentRepository commentRepository,
            CommentReportRepository reportRepository,
            ProfileReportRepository profileReportRepository,
            PostRepository postRepository,
            PostReportRepository postReportRepository,
            PostKudosRepository postKudosRepository,
            PostCommentRepository postCommentRepository,
            PostCommentReportRepository postCommentReportRepository,
            ConversationRepository conversationRepository,
            DirectMessageRepository directMessageRepository,
            MessageReportRepository messageReportRepository,
            PostRepostRepository postRepostRepository,
            UserRepository userRepository) {
        this.publicProfileService = publicProfileService;
        this.followRepository = followRepository;
        this.userBlockRepository = userBlockRepository;
        this.workoutSessionRepository = workoutSessionRepository;
        this.kudosRepository = kudosRepository;
        this.commentRepository = commentRepository;
        this.reportRepository = reportRepository;
        this.profileReportRepository = profileReportRepository;
        this.postRepository = postRepository;
        this.postReportRepository = postReportRepository;
        this.postKudosRepository = postKudosRepository;
        this.postCommentRepository = postCommentRepository;
        this.postCommentReportRepository = postCommentReportRepository;
        this.conversationRepository = conversationRepository;
        this.directMessageRepository = directMessageRepository;
        this.messageReportRepository = messageReportRepository;
        this.postRepostRepository = postRepostRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public SocialExportResponse export(UUID userId) {
        List<Follow> outgoing = followRepository.findByFollowerId(userId);
        List<Follow> incoming = followRepository.findByFollowedId(userId);
        List<UserBlock> blocks = userBlockRepository.findByBlockerId(userId);
        List<ProfileReport> profileReports = profileReportRepository.findByReporterIdOrderByCreatedAtAsc(userId);

        java.util.Set<UUID> otherIds = new java.util.HashSet<>();
        outgoing.forEach(f -> otherIds.add(f.getFollowedId()));
        incoming.forEach(f -> otherIds.add(f.getFollowerId()));
        blocks.forEach(b -> otherIds.add(b.getBlockedId()));
        profileReports.forEach(r -> otherIds.add(r.getReportedId()));
        Map<UUID, String> names = usernames(otherIds);

        return new SocialExportResponse(
                publicProfileService.getSettings(userId),
                relations(outgoing, FollowStatus.ACCEPTED, Follow::getFollowedId, names),
                relations(incoming, FollowStatus.ACCEPTED, Follow::getFollowerId, names),
                relations(outgoing, FollowStatus.PENDING, Follow::getFollowedId, names),
                relations(incoming, FollowStatus.PENDING, Follow::getFollowerId, names),
                blocks.stream()
                        .filter(b -> names.containsKey(b.getBlockedId()))
                        .map(b -> new Relation(names.get(b.getBlockedId()), b.getCreatedAt()))
                        .toList(),
                workoutSessionRepository.findIdsByUserIdAndSharedTrue(userId),
                kudosRepository.findByUserId(userId).stream().map(SessionKudos::getSessionId).toList(),
                commentRepository.findByAuthorIdOrderByCreatedAtAsc(userId).stream()
                        .map(c -> new Comment(c.getId(), c.getSessionId(), c.getBody(), c.getCreatedAt()))
                        .toList(),
                reportRepository.findByReporterId(userId).stream()
                        .map(r -> new Report(r.getCommentId(), r.getReason(), r.getCreatedAt()))
                        .toList(),
                profileReports.stream()
                        .map(r -> new ProfileReportEntry(names.get(r.getReportedId()), r.getReason(), r.getCreatedAt()))
                        .toList(),
                postRepository.findByAuthor_IdOrderByCreatedAtAsc(userId).stream()
                        .map(p -> new ExportedPost(
                                p.getId(),
                                p.getType().name(),
                                p.getTitle(),
                                p.getSubtitle(),
                                p.getBody(),
                                p.getImageUrl(),
                                p.getVisibility().name(),
                                p.getCreatedAt(),
                                p.getUpdatedAt()))
                        .toList(),
                postReportRepository.findByReporterIdOrderByCreatedAtAsc(userId).stream()
                        .map(r -> new PostReportEntry(r.getPostId(), r.getReason(), r.getCreatedAt()))
                        .toList(),
                postKudosRepository.findByUserId(userId).stream().map(PostKudos::getPostId).toList(),
                postCommentRepository.findByAuthorIdOrderByCreatedAtAsc(userId).stream()
                        .map(c -> new SocialExportResponse.PostCommentEntry(c.getId(), c.getPostId(), c.getBody(), c.getCreatedAt()))
                        .toList(),
                postCommentReportRepository.findByReporterId(userId).stream()
                        .map(r -> new Report(r.getCommentId(), r.getReason(), r.getCreatedAt()))
                        .toList(),
                messages(userId),
                messageReportRepository.findByReporterIdOrderByCreatedAtAsc(userId).stream()
                        .map(r -> new SocialExportResponse.MessageReportEntry(r.getMessageId(), r.getReason(), r.getCreatedAt()))
                        .toList(),
                postRepostRepository.findByUserIdOrderByCreatedAtAsc(userId).stream()
                        .map(r -> new SocialExportResponse.RepostEntry(r.getPostId(), r.getCreatedAt()))
                        .toList());
    }

    /** GYM-203: every message of the user's conversations, oldest first, conversation by conversation. */
    private List<SocialExportResponse.ExportedMessage> messages(UUID userId) {
        List<Conversation> conversations = conversationRepository.findAllOf(userId);
        Map<UUID, String> names = usernames(conversations.stream().map(c -> c.otherThan(userId)).toList());
        List<SocialExportResponse.ExportedMessage> messages = new java.util.ArrayList<>();
        for (Conversation conversation : conversations) {
            List<DirectMessage> all = new java.util.ArrayList<>(directMessageRepository.findByConversationIdOrderByCreatedAtDesc(
                    conversation.getId(), org.springframework.data.domain.Pageable.unpaged()));
            java.util.Collections.reverse(all);
            for (DirectMessage message : all) {
                messages.add(new SocialExportResponse.ExportedMessage(
                        message.getId(),
                        names.get(conversation.otherThan(userId)),
                        message.getSenderId().equals(userId),
                        message.getBody(),
                        message.getCreatedAt()));
            }
        }
        return messages;
    }

    private static List<Relation> relations(
            List<Follow> follows, FollowStatus status, Function<Follow, UUID> other, Map<UUID, String> names) {
        return follows.stream()
                .filter(f -> f.getStatus() == status && names.containsKey(other.apply(f)))
                .map(f -> new Relation(
                        names.get(other.apply(f)), status == FollowStatus.ACCEPTED ? f.getAcceptedAt() : f.getCreatedAt()))
                .sorted(Comparator.comparing(Relation::username, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private Map<UUID, String> usernames(Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(ids).stream().collect(Collectors.toMap(User::getId, User::getDisplayName));
    }
}
