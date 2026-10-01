package com.datingapp.service;

import com.datingapp.dto.chat.ChatMessageResponse;
import com.datingapp.entity.Match;
import com.datingapp.entity.MediaFile;
import com.datingapp.entity.Message;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MediaPurpose;
import com.datingapp.entity.enums.MediaState;
import com.datingapp.entity.enums.MessageType;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.MediaFileRepository;
import com.datingapp.repository.MessageRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.storage.StorageService;
import com.datingapp.storage.StoredUpload;
import com.datingapp.websocket.MessageCreatedEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.UUID;

@Service
public class ChatMediaService {

    private static final int MAX_VOICE_DURATION_MS = 10 * 60 * 1000;

    private final UserRepository userRepository;
    private final MatchRepository matchRepository;
    private final MediaFileRepository mediaRepository;
    private final MessageRepository messageRepository;
    private final InteractionPolicy interactionPolicy;
    private final NotificationService notificationService;
    private final StorageService storageService;
    private final ChatService chatService;
    private final ApplicationEventPublisher eventPublisher;

    public ChatMediaService(UserRepository userRepository,
                            MatchRepository matchRepository,
                            MediaFileRepository mediaRepository,
                            MessageRepository messageRepository,
                            InteractionPolicy interactionPolicy,
                            NotificationService notificationService,
                            StorageService storageService,
                            ChatService chatService,
                            ApplicationEventPublisher eventPublisher) {
        this.userRepository = userRepository;
        this.matchRepository = matchRepository;
        this.mediaRepository = mediaRepository;
        this.messageRepository = messageRepository;
        this.interactionPolicy = interactionPolicy;
        this.notificationService = notificationService;
        this.storageService = storageService;
        this.chatService = chatService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(rollbackFor = Exception.class)
    public ChatMessageResponse sendImage(DatingUserPrincipal principal, Long matchId,
                                         UUID clientMessageId, MultipartFile file) {
        return send(principal, matchId, clientMessageId, file,
                MessageType.IMAGE, MediaPurpose.CHAT_IMAGE, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public ChatMessageResponse sendVoice(DatingUserPrincipal principal, Long matchId,
                                         UUID clientMessageId, MultipartFile file, Integer durationMs) {
        if (durationMs != null && (durationMs < 0 || durationMs > MAX_VOICE_DURATION_MS)) {
            throw new BadRequestException("Thời lượng voice phải từ 0 đến 10 phút.");
        }
        return send(principal, matchId, clientMessageId, file,
                MessageType.VOICE, MediaPurpose.CHAT_VOICE, durationMs);
    }

    private ChatMessageResponse send(DatingUserPrincipal principal, Long matchId,
                                     UUID clientMessageId, MultipartFile file,
                                     MessageType messageType, MediaPurpose purpose, Integer durationMs) {
        if (matchId == null || clientMessageId == null) {
            throw new BadRequestException("matchId và clientMessageId là bắt buộc.");
        }
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Message existing = messageRepository.findBySender_IdAndClientMessageId(
                principal.getUserId(), clientMessageId).orElse(null);
        if (existing != null) {
            if (!existing.getMatch().getId().equals(match.getId())
                    || existing.getMessageType() != messageType) {
                throw new ConflictException("clientMessageId đã được dùng cho tin nhắn khác.");
            }
            return chatService.toResponse(existing);
        }

        StoredUpload upload = messageType == MessageType.IMAGE
                ? storageService.storeChatImage(principal.getUserId(), file)
                : storageService.storeVoice(principal.getUserId(), file);
        try {
            User sender = userRepository.getReferenceById(principal.getUserId());
            User recipient = match.getUserLow().getId().equals(principal.getUserId())
                    ? match.getUserHigh() : match.getUserLow();

            MediaFile mediaFile = new MediaFile(upload.id());
            mediaFile.setOwner(sender);
            mediaFile.setPurpose(purpose);
            mediaFile.setStorageKey(upload.storageKey());
            mediaFile.setMimeType(upload.mimeType());
            mediaFile.setSizeBytes(upload.sizeBytes());
            mediaFile.setOriginalName(upload.originalName());
            mediaFile.setDurationMs(durationMs);
            mediaFile.setState(MediaState.ATTACHED);
            mediaRepository.saveAndFlush(mediaFile);

            Message message = messageRepository.saveAndFlush(new Message(
                    match, sender, clientMessageId, messageType, mediaFile));
            match.setUpdatedAt(Instant.now());
            matchRepository.save(match);

            ChatMessageResponse response = chatService.toResponse(message);
            notificationService.createIfAbsent(recipient, sender,
                    com.datingapp.entity.enums.NotificationType.NEW_MESSAGE,
                    "message:" + message.getId() + ":user:" + recipient.getId(),
                    match, message, null);
            eventPublisher.publishEvent(new MessageCreatedEvent(recipient.getId().toString(), response));
            eventPublisher.publishEvent(new MessageCreatedEvent(sender.getId().toString(), response));
            return response;
        } catch (RuntimeException exception) {
            try {
                storageService.delete(upload.storageKey());
            } catch (RuntimeException ignored) {
                // Metadata transaction rolls back; a later orphan cleanup can retry the file.
            }
            throw exception;
        }
    }
}
