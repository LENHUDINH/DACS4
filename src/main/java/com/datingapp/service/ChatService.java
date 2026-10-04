package com.datingapp.service;

import com.datingapp.dto.chat.ChatHistoryResponse;
import com.datingapp.dto.chat.ChatLocationRequest;
import com.datingapp.dto.chat.ChatMessageResponse;
import com.datingapp.dto.chat.ChatSendRequest;
import com.datingapp.dto.chat.ReactionResponse;
import com.datingapp.dto.chat.ChatSearchResponse;
import com.datingapp.dto.chat.ChatContextResponse;
import com.datingapp.dto.chat.ChatIcebreakersResponse;
import com.datingapp.entity.Match;
import com.datingapp.entity.MediaFile;
import com.datingapp.entity.Message;
import com.datingapp.entity.MessageReaction;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MessageType;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.MessageReactionRepository;
import com.datingapp.repository.MessageRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.repository.CallRepository;
import com.datingapp.repository.ChatTimelineRepository;
import com.datingapp.dto.call.CallResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.MessageCreatedEvent;
import com.datingapp.websocket.MessageSeenEvent;
import com.datingapp.websocket.ReactionEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.ArrayList;
import java.util.stream.Collectors;

@Service
public class ChatService {

    private static final Set<String> ALLOWED_REACTIONS = Set.of(
            "❤️", "😂", "😍", "😮", "😢", "👍", "🔥", "👏", "🎉", "😊", "😅", "🙌");

    private final UserRepository userRepository;
    private final MatchRepository matchRepository;
    private final MessageRepository messageRepository;
    private final MessageReactionRepository messageReactionRepository;
    private final InteractionPolicy interactionPolicy;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final ContentModerationService contentModeration;
    private final ChatTimelineRepository timelineRepository;
    private final CallRepository callRepository;
    private final PersonalKeywordService personalKeywords;

    public ChatService(UserRepository userRepository,
                       MatchRepository matchRepository,
                       MessageRepository messageRepository,
                       MessageReactionRepository messageReactionRepository,
                       InteractionPolicy interactionPolicy,
                       NotificationService notificationService,
                       ApplicationEventPublisher eventPublisher,
                       ContentModerationService contentModeration,
                       ChatTimelineRepository timelineRepository, CallRepository callRepository,
                       PersonalKeywordService personalKeywords) {
        this.userRepository = userRepository;
        this.matchRepository = matchRepository;
        this.messageRepository = messageRepository;
        this.messageReactionRepository = messageReactionRepository;
        this.interactionPolicy = interactionPolicy;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.contentModeration = contentModeration;
        this.timelineRepository = timelineRepository;
        this.callRepository = callRepository;
        this.personalKeywords = personalKeywords;
    }

    @Transactional
    public ChatMessageResponse sendText(DatingUserPrincipal principal, ChatSendRequest request) {
        if (request == null || request.matchId() == null || request.clientMessageId() == null) {
            throw new BadRequestException("matchId và clientMessageId là bắt buộc.");
        }
        Match match = interactionPolicy.requireActiveMatch(request.matchId(), principal.getUserId());
        String content = normalizeContent(request.content());
        ContentModerationService.Verdict verdict = contentModeration.check(content);
        if (verdict.blocked()) {
            throw new BadRequestException(verdict.reason());
        }
        Message existing = messageRepository.findBySender_IdAndClientMessageId(
                principal.getUserId(), request.clientMessageId()).orElse(null);
        if (existing != null) {
            if (!existing.getMatch().getId().equals(match.getId())
                    || existing.getMessageType() != MessageType.TEXT) {
                throw new com.datingapp.exception.ConflictException("clientMessageId đã được dùng cho tin nhắn khác.");
            }
            return toResponse(existing);
        }
        User sender = userRepository.getReferenceById(principal.getUserId());
        User recipient = match.getUserLow().getId().equals(principal.getUserId())
                ? match.getUserHigh() : match.getUserLow();
        personalKeywords.assertAllowed(recipient.getId(), content);
        Message message = new Message(match, sender, request.clientMessageId(), MessageType.TEXT, content);
        if (request.replyToId() != null) {
            Message parent = requireMessage(match, request.replyToId());
            if (parent.getRecalledAt() != null) throw new BadRequestException("Tin nhắn được trả lời đã thu hồi.");
            message.setReplyTo(parent);
        }
        if (verdict.sensitive()) {
            message.setSensitive(true);
            message.setModerationNote(verdict.reason());
        }
        messageRepository.saveAndFlush(message);
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);
        ChatMessageResponse response = toResponse(message);
        notificationService.createIfAbsent(recipient, sender, com.datingapp.entity.enums.NotificationType.NEW_MESSAGE,
                "message:" + message.getId() + ":user:" + recipient.getId(), match, message, null);
        eventPublisher.publishEvent(new MessageCreatedEvent(recipient.getId().toString(), response));
        eventPublisher.publishEvent(new MessageCreatedEvent(sender.getId().toString(), response));
        return response;
    }

    @Transactional
    public ChatMessageResponse sendLocation(DatingUserPrincipal principal, Long matchId,
                                            ChatLocationRequest request) {
        if (request == null || matchId == null || request.clientMessageId() == null
                || request.latitude() == null || request.longitude() == null) {
            throw new BadRequestException("clientMessageId, latitude và longitude là bắt buộc.");
        }
        if (request.latitude().compareTo(new java.math.BigDecimal("-90")) < 0
                || request.latitude().compareTo(new java.math.BigDecimal("90")) > 0
                || request.longitude().compareTo(new java.math.BigDecimal("-180")) < 0
                || request.longitude().compareTo(new java.math.BigDecimal("180")) > 0) {
            throw new BadRequestException("Tọa độ nằm ngoài phạm vi hợp lệ.");
        }
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        String label = request.label() == null ? null : request.label().trim();
        if (label != null && label.isEmpty()) {
            label = null;
        }
        if (label != null && label.length() > 120) {
            throw new BadRequestException("Nhãn vị trí tối đa 120 ký tự.");
        }
        Message existing = messageRepository.findBySender_IdAndClientMessageId(
                principal.getUserId(), request.clientMessageId()).orElse(null);
        if (existing != null) {
            if (!existing.getMatch().getId().equals(match.getId())
                    || existing.getMessageType() != MessageType.LOCATION) {
                throw new com.datingapp.exception.ConflictException("clientMessageId đã được dùng cho tin nhắn khác.");
            }
            return toResponse(existing);
        }

        User sender = userRepository.getReferenceById(principal.getUserId());
        User recipient = match.getUserLow().getId().equals(principal.getUserId())
                ? match.getUserHigh() : match.getUserLow();
        Message message = new Message(match, sender, request.clientMessageId(), MessageType.LOCATION, (String) null);
        message.setLatitude(request.latitude().setScale(6, RoundingMode.HALF_UP));
        message.setLongitude(request.longitude().setScale(6, RoundingMode.HALF_UP));
        personalKeywords.assertAllowed(recipient.getId(), label);
        message.setLocationLabel(label);
        messageRepository.saveAndFlush(message);
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);
        ChatMessageResponse response = toResponse(message);
        notificationService.createIfAbsent(recipient, sender,
                com.datingapp.entity.enums.NotificationType.NEW_MESSAGE,
                "message:" + message.getId() + ":user:" + recipient.getId(), match, message, null);
        eventPublisher.publishEvent(new MessageCreatedEvent(recipient.getId().toString(), response));
        eventPublisher.publishEvent(new MessageCreatedEvent(sender.getId().toString(), response));
        return response;
    }

    @Transactional(readOnly = true)
    public ChatHistoryResponse history(DatingUserPrincipal principal, Long matchId, int page, int size) {
        interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Page<Message> result = messageRepository.findByMatch_IdOrderByIdDesc(matchId,
                PageRequest.of(safePage, safeSize));
        List<Message> ordered = result.getContent().stream()
                .sorted(Comparator.comparing(Message::getId))
                .toList();
        Map<Long, List<ReactionResponse>> reactions = reactionsFor(
                ordered.stream().map(Message::getId).toList());
        return new ChatHistoryResponse(ordered.stream()
                .map(message -> toResponse(message, reactions.getOrDefault(message.getId(), List.of())))
                .toList(), safePage, safeSize, result.hasNext());
    }

    @Transactional(readOnly = true)
    public ChatHistoryResponse timeline(DatingUserPrincipal principal, Long matchId, int page, int size) {
        interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        var result = timelineRepository.findTimeline(matchId, PageRequest.of(safePage, safeSize));
        List<Long> messageIds = result.stream().filter(entry -> "MESSAGE".equals(entry.getEntryType()))
                .map(ChatTimelineRepository.Entry::getId).toList();
        List<Long> callIds = result.stream().filter(entry -> "CALL".equals(entry.getEntryType()))
                .map(ChatTimelineRepository.Entry::getId).toList();
        var reactions = reactionsFor(messageIds);
        var messages = messageRepository.findAllById(messageIds).stream()
                .sorted(Comparator.comparing(Message::getCreatedAt).thenComparing(Message::getId))
                .map(message -> toResponse(message, reactions.getOrDefault(message.getId(), List.of()))).toList();
        var calls = callRepository.findAllById(callIds).stream()
                .map(call -> CallResponse.from(call, principal.getUserId())).toList();
        return new ChatHistoryResponse(messages, safePage, safeSize, result.hasNext(), calls);
    }

    @Transactional(readOnly = true)
    public ChatSearchResponse search(DatingUserPrincipal principal, Long matchId, String query, int page, int size) {
        interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        String term = query == null ? "" : query.strip();
        if (term.length() < 2 || term.length() > 120 || term.codePoints().anyMatch(Character::isISOControl)) {
            throw new BadRequestException("Từ khóa tìm kiếm cần từ 2 đến 120 ký tự.");
        }
        if (page < 0 || page > 1000 || size < 1 || size > 20) {
            throw new BadRequestException("Trang tìm kiếm không hợp lệ; mỗi trang tối đa 20 kết quả.");
        }
        List<String> keywords = normalizedKeywords(principal.getUserId());
        int skip = page * size, visible = 0, candidatePage = 0;
        List<ChatSearchResponse.Item> items = new ArrayList<>();
        boolean more;
        do {
            // Filter before visible pagination, so private keyword matches cannot create missing pages.
            var candidates = messageRepository.searchLiteral(matchId, term, PageRequest.of(candidatePage++, 100));
            for (Message message : candidates) {
                if (message.getRecalledAt() != null || Boolean.TRUE.equals(message.getSensitive())
                        || keywordHidden(message, principal.getUserId(), keywords)) continue;
                if (visible++ < skip) continue;
                String text = message.getContent() != null ? message.getContent() : message.getLocationLabel();
                items.add(new ChatSearchResponse.Item(message.getId(),
                        message.getSender() == null ? null : message.getSender().getId(), message.getMessageType(),
                        searchExcerpt(text, term), message.getCreatedAt()));
                if (items.size() > size) {
                    return new ChatSearchResponse(List.copyOf(items.subList(0, size)), page, size, true);
                }
            }
            more = candidates.hasNext();
        } while (more);
        return new ChatSearchResponse(List.copyOf(items), page, size, false);
    }

    @Transactional(readOnly = true)
    public ChatContextResponse context(DatingUserPrincipal principal, Long matchId, Long messageId) {
        interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message target = messageRepository.findById(messageId)
                .filter(message -> message.getMatch().getId().equals(matchId))
                .orElseThrow(() -> new NotFoundException("Tin nhắn không tồn tại."));
        List<String> keywords = normalizedKeywords(principal.getUserId());
        if (target.getRecalledAt() != null || Boolean.TRUE.equals(target.getSensitive())
                || keywordHidden(target, principal.getUserId(), keywords)) {
            throw new NotFoundException("Tin nhắn không còn hiển thị trong tìm kiếm.");
        }
        List<Message> context = new ArrayList<>(messageRepository.findByMatch_IdAndIdLessThanOrderByIdDesc(
                matchId, messageId, PageRequest.of(0, 8)));
        context.add(target);
        context.addAll(messageRepository.findByMatch_IdAndIdGreaterThanOrderByIdAsc(
                matchId, messageId, PageRequest.of(0, 8)));
        var ordered = context.stream().filter(message -> !keywordHidden(message, principal.getUserId(), keywords))
                .sorted(Comparator.comparing(Message::getId)).toList();
        var reactions = reactionsFor(ordered.stream().map(Message::getId).toList());
        return new ChatContextResponse(messageId, ordered.stream().map(message -> {
            var parent = message.getReplyTo();
            var reply = parent != null && keywordHidden(parent, principal.getUserId(), keywords)
                    ? new ChatMessageResponse.ReplyPreview(parent.getId(),
                        parent.getSender() == null ? null : parent.getSender().getId(), parent.getMessageType(),
                        "Tin nhắn được ẩn theo tùy chọn của bạn", parent.getRecalledAt() != null)
                    : replyPreview(parent);
            return toResponse(message, reactions.getOrDefault(message.getId(), List.of()), reply);
        }).toList());
    }

    @Transactional(readOnly = true)
    public ChatIcebreakersResponse icebreakers(DatingUserPrincipal principal, Long matchId) {
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        User self = match.getUserLow().getId().equals(principal.getUserId()) ? match.getUserLow() : match.getUserHigh();
        User other = self == match.getUserLow() ? match.getUserHigh() : match.getUserLow();
        List<String> shared = List.of();
        if (self.getProfile() != null && other.getProfile() != null) {
            var otherIds = other.getProfile().getInterests().stream().map(com.datingapp.entity.Interest::getId)
                    .filter(java.util.Objects::nonNull).collect(Collectors.toSet());
            shared = self.getProfile().getInterests().stream()
                    .filter(interest -> otherIds.contains(interest.getId()))
                    .map(com.datingapp.entity.Interest::getName).filter(java.util.Objects::nonNull)
                    .distinct().sorted().limit(3).toList();
        }
        List<String> suggestions = new ArrayList<>();
        for (String interest : shared) {
            suggestions.add("Mình thấy chúng ta cùng thích " + interest + ". Bạn bắt đầu thích điều này từ khi nào?");
        }
        if (suggestions.isEmpty()) {
            suggestions.addAll(List.of("Gần đây có điều gì nhỏ làm bạn thấy vui không?",
                    "Nếu có một ngày rảnh hoàn toàn, bạn muốn làm gì?", "Bạn muốn kể một điều thú vị về mình không?"));
        }
        // Suggestions must respect the recipient's receiving preferences too.
        List<String> recipientKeywords = normalizedKeywords(other.getId());
        suggestions.removeIf(suggestion -> containsKeyword(suggestion, recipientKeywords));
        return new ChatIcebreakersResponse(shared, List.copyOf(suggestions));
    }

    private List<String> normalizedKeywords(Long userId) {
        return personalKeywords.list(userId).stream().map(PersonalKeywordService::normalize)
                .filter(term -> !term.isBlank()).toList();
    }

    private boolean keywordHidden(Message message, Long viewerId, List<String> keywords) {
        return message.getSender() != null && !message.getSender().getId().equals(viewerId)
                && (containsKeyword(message.getContent(), keywords) || containsKeyword(message.getLocationLabel(), keywords));
    }

    private boolean containsKeyword(String content, List<String> keywords) {
        if (content == null || keywords.isEmpty()) return false;
        String normalized = " " + PersonalKeywordService.normalize(content) + " ";
        return keywords.stream().anyMatch(keyword -> normalized.contains(" " + keyword + " "));
    }

    private String searchExcerpt(String value, String term) {
        if (value == null) return "";
        int match = value.toLowerCase(java.util.Locale.ROOT).indexOf(term.toLowerCase(java.util.Locale.ROOT));
        int start = Math.max(0, match - 55), end = Math.min(value.length(), start + 180);
        // Do not split UTF-16 pairs at excerpt boundaries.
        if (start > 0 && Character.isLowSurrogate(value.charAt(start))) start--;
        if (end < value.length() && end > 0 && Character.isHighSurrogate(value.charAt(end - 1))) end--;
        return (start > 0 ? "…" : "") + value.substring(start, end) + (end < value.length() ? "…" : "");
    }

    @Transactional
    public ChatMessageResponse react(DatingUserPrincipal principal, Long matchId, Long messageId, String emoji) {
        if (matchId == null || messageId == null) {
            throw new BadRequestException("matchId và messageId là bắt buộc.");
        }
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message message = messageRepository.findByIdForUpdate(messageId)
                .orElseThrow(() -> new NotFoundException("Tin nhắn không tồn tại."));
        if (!message.getMatch().getId().equals(match.getId())) {
            throw new NotFoundException("Tin nhắn không tồn tại.");
        }
        if (message.getRecalledAt() != null) throw new BadRequestException("Tin nhắn đã được thu hồi.");
        String normalized = emoji == null ? "" : emoji.trim();
        if (!ALLOWED_REACTIONS.contains(normalized)) {
            throw new BadRequestException("Biểu tượng cảm xúc không hợp lệ.");
        }
        MessageReaction existing = messageReactionRepository
                .findByMessage_IdAndUser_Id(messageId, principal.getUserId()).orElse(null);
        if (existing != null) {
            if (existing.getEmoji().equals(normalized)) {
                messageReactionRepository.delete(existing);
            } else {
                existing.setEmoji(normalized);
                messageReactionRepository.save(existing);
            }
        } else {
            User user = userRepository.getReferenceById(principal.getUserId());
            messageReactionRepository.save(new MessageReaction(message, user, normalized));
        }
        messageReactionRepository.flush();
        ChatMessageResponse response = toResponse(message);
        User recipient = match.getUserLow().getId().equals(principal.getUserId())
                ? match.getUserHigh() : match.getUserLow();
        eventPublisher.publishEvent(new ReactionEvent(recipient.getId().toString(), response));
        eventPublisher.publishEvent(new ReactionEvent(principal.getUserId().toString(), response));
        return response;
    }

    @Transactional
    public void markSeen(DatingUserPrincipal principal, Long matchId, Long messageId) {
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message message = messageRepository.findByIdForUpdate(messageId)
                .orElseThrow(() -> new NotFoundException("Tin nhắn không tồn tại."));
        if (!message.getMatch().getId().equals(match.getId())) {
            throw new NotFoundException("Tin nhắn không tồn tại.");
        }
        if (message.getSender() != null && !message.getSender().getId().equals(principal.getUserId())
                && message.getSeenAt() == null) {
            message.setSeenAt(Instant.now());
            messageRepository.save(message);
            eventPublisher.publishEvent(new MessageSeenEvent(message.getSender().getId().toString(), matchId, messageId));
        }
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> pinned(DatingUserPrincipal principal, Long matchId) {
        interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        List<Message> messages = messageRepository.findByMatch_IdAndPinnedTrueAndRecalledAtIsNullOrderByIdDesc(matchId);
        Map<Long, List<ReactionResponse>> reactions = reactionsFor(messages.stream().map(Message::getId).toList());
        return messages.stream()
                .map(message -> toResponse(message, reactions.getOrDefault(message.getId(), List.of())))
                .toList();
    }

    @Transactional
    public ChatMessageResponse recall(DatingUserPrincipal principal, Long matchId, Long messageId) {
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message message = requireMessage(match, messageId);
        if (message.getSender() == null || !message.getSender().getId().equals(principal.getUserId())) {
            throw new BadRequestException("Bạn chỉ có thể thu hồi tin nhắn của mình.");
        }
        if (message.getRecalledAt() != null) return toResponse(message);
        Instant now = Instant.now();
        if (message.getCreatedAt() == null || !now.isBefore(message.getCreatedAt().plusSeconds(300))) {
            throw new BadRequestException("Chỉ có thể thu hồi trong 5 phút sau khi gửi.");
        }
        message.setRecalledAt(now);
        message.setPinned(false);
        messageRepository.saveAndFlush(message);
        return publishUpdate(match, message);
    }

    @Transactional
    public ChatMessageResponse pin(DatingUserPrincipal principal, Long matchId, Long messageId, boolean pinned) {
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message message = requireMessage(match, messageId);
        if (message.getRecalledAt() != null) throw new BadRequestException("Tin nhắn đã được thu hồi.");
        message.setPinned(pinned);
        messageRepository.saveAndFlush(message);
        return publishUpdate(match, message);
    }

    private Message requireMessage(Match match, Long messageId) {
        Message message = messageRepository.findByIdForUpdate(messageId)
                .orElseThrow(() -> new NotFoundException("Tin nhắn không tồn tại."));
        if (!message.getMatch().getId().equals(match.getId())) throw new NotFoundException("Tin nhắn không tồn tại.");
        return message;
    }

    private ChatMessageResponse publishUpdate(Match match, Message message) {
        ChatMessageResponse response = toResponse(message);
        for (User member : List.of(match.getUserLow(), match.getUserHigh())) {
            eventPublisher.publishEvent(new com.datingapp.websocket.MessageUpdatedEvent(member.getId().toString(), response));
        }
        return response;
    }

    private String normalizeContent(String content) {
        if (content == null || content.trim().isEmpty()) {
            throw new BadRequestException("Nội dung tin nhắn không được để trống.");
        }
        String normalized = content.trim();
        if (normalized.length() > 4000) {
            throw new BadRequestException("Tin nhắn tối đa 4000 ký tự.");
        }
        return normalized;
    }

    public ChatMessageResponse toResponse(Message message) {
        List<ReactionResponse> reactions = message.getId() == null ? List.of()
                : reactionsFor(List.of(message.getId())).getOrDefault(message.getId(), List.of());
        return toResponse(message, reactions);
    }

    private ChatMessageResponse toResponse(Message message, List<ReactionResponse> reactions) {
        return toResponse(message, reactions, replyPreview(message.getReplyTo()));
    }

    private ChatMessageResponse toResponse(Message message, List<ReactionResponse> reactions,
                                            ChatMessageResponse.ReplyPreview reply) {
        boolean recalled = message.getRecalledAt() != null;
        MediaFile media = recalled ? null : message.getMediaFile();
        return new ChatMessageResponse(message.getId(), message.getMatch().getId(),
                message.getSender() == null ? null : message.getSender().getId(), message.getClientMessageId(),
                message.getMessageType(), recalled ? null : message.getContent(),
                media == null ? null : media.getId(),
                media == null ? null : "/api/media/" + media.getId(),
                media == null ? null : media.getMimeType(),
                media == null ? null : media.getSizeBytes(),
                media == null ? null : media.getDurationMs(),
                recalled ? null : message.getLatitude(), recalled ? null : message.getLongitude(), recalled ? null : message.getLocationLabel(),
                message.getCreatedAt(), message.getSeenAt(), recalled ? List.of() : reactions,
                !recalled && Boolean.TRUE.equals(message.getSensitive()), recalled ? null : message.getModerationNote(),
                recalled ? null : reply, message.getRecalledAt(), !recalled && message.isPinned(),
                message.getVersion() == null ? 0 : message.getVersion());
    }

    private ChatMessageResponse.ReplyPreview replyPreview(Message parent) {
        if (parent == null) return null;
        boolean recalled = parent.getRecalledAt() != null;
        String excerpt;
        if (recalled) excerpt = "Tin nhắn đã thu hồi";
        else if (Boolean.TRUE.equals(parent.getSensitive())) excerpt = "Nội dung nhạy cảm";
        else excerpt = switch (parent.getMessageType()) {
            case IMAGE -> "Ảnh";
            case VOICE -> "Tin nhắn thoại";
            case LOCATION -> "Vị trí";
            default -> parent.getContent() == null ? "" : parent.getContent().substring(0, Math.min(parent.getContent().length(), 160));
        };
        return new ChatMessageResponse.ReplyPreview(parent.getId(),
                parent.getSender() == null ? null : parent.getSender().getId(), parent.getMessageType(), excerpt, recalled);
    }

    private Map<Long, List<ReactionResponse>> reactionsFor(List<Long> messageIds) {
        if (messageIds.isEmpty()) return Map.of();
        return messageReactionRepository.findByMessage_IdIn(messageIds).stream()
                .collect(Collectors.groupingBy(
                        reaction -> reaction.getMessage().getId(),
                        Collectors.mapping(
                                reaction -> new ReactionResponse(reaction.getUser().getId(), reaction.getEmoji()),
                                Collectors.toList())));
    }
}
