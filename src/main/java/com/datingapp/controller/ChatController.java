package com.datingapp.controller;

import com.datingapp.dto.chat.ChatHistoryResponse;
import com.datingapp.dto.chat.ChatMessageResponse;
import com.datingapp.dto.chat.ChatSendRequest;
import com.datingapp.dto.chat.ChatLocationRequest;
import com.datingapp.dto.chat.ChatSearchResponse;
import com.datingapp.dto.chat.ChatContextResponse;
import com.datingapp.dto.chat.ChatIcebreakersResponse;
import com.datingapp.dto.chat.ReactionRequest;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ChatService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.MediaType;
import java.util.UUID;

@RestController
@RequestMapping("/api/messages")
public class ChatController {

    private final ChatService chatService;
    private final com.datingapp.service.ChatMediaService chatMediaService;

    public ChatController(ChatService chatService, com.datingapp.service.ChatMediaService chatMediaService) {
        this.chatService = chatService;
        this.chatMediaService = chatMediaService;
    }

    @GetMapping("/{matchId}")
    public ChatHistoryResponse history(@AuthenticationPrincipal DatingUserPrincipal principal,
                                       @PathVariable Long matchId,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "30") int size) {
        return chatService.history(principal, matchId, page, size);
    }

    @GetMapping("/{matchId}/timeline")
    public ChatHistoryResponse timeline(@AuthenticationPrincipal DatingUserPrincipal principal,
                                        @PathVariable Long matchId,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "40") int size) {
        return chatService.timeline(principal, matchId, page, size);
    }

    @PostMapping("/{matchId}")
    @ResponseStatus(HttpStatus.CREATED)
    public ChatMessageResponse sendText(@AuthenticationPrincipal DatingUserPrincipal principal,
                                        @PathVariable Long matchId,
                                        @RequestBody ChatSendRequest request) {
        ChatSendRequest normalized = new ChatSendRequest(matchId, request.clientMessageId(), request.content(), request.replyToId());
        return chatService.sendText(principal, normalized);
    }

    @GetMapping("/{matchId}/search")
    public ChatSearchResponse search(@AuthenticationPrincipal DatingUserPrincipal principal,
                                     @PathVariable Long matchId, @RequestParam String q,
                                     @RequestParam(defaultValue = "0") int page,
                                     @RequestParam(defaultValue = "12") int size) {
        return chatService.search(principal, matchId, q, page, size);
    }

    @GetMapping("/{matchId}/{messageId}/context")
    public ChatContextResponse context(@AuthenticationPrincipal DatingUserPrincipal principal,
                                       @PathVariable Long matchId, @PathVariable Long messageId) {
        return chatService.context(principal, matchId, messageId);
    }

    @GetMapping("/{matchId}/icebreakers")
    public ChatIcebreakersResponse icebreakers(@AuthenticationPrincipal DatingUserPrincipal principal,
                                              @PathVariable Long matchId) {
        return chatService.icebreakers(principal, matchId);
    }

    @GetMapping("/{matchId}/pinned")
    public java.util.List<ChatMessageResponse> pinned(@AuthenticationPrincipal DatingUserPrincipal principal,
                                                     @PathVariable Long matchId) {
        return chatService.pinned(principal, matchId);
    }

    @PostMapping("/{matchId}/{messageId}/recall")
    public ChatMessageResponse recall(@AuthenticationPrincipal DatingUserPrincipal principal,
                                       @PathVariable Long matchId, @PathVariable Long messageId) {
        return chatService.recall(principal, matchId, messageId);
    }

    @org.springframework.web.bind.annotation.PutMapping("/{matchId}/{messageId}/pin")
    public ChatMessageResponse pin(@AuthenticationPrincipal DatingUserPrincipal principal,
                                    @PathVariable Long matchId, @PathVariable Long messageId,
                                    @RequestBody PinRequest request) {
        return chatService.pin(principal, matchId, messageId, request.pinned());
    }

    public record PinRequest(boolean pinned) {}

    @PostMapping("/{matchId}/{messageId}/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void seen(@AuthenticationPrincipal DatingUserPrincipal principal,
                     @PathVariable Long matchId,
                     @PathVariable Long messageId) {
        chatService.markSeen(principal, matchId, messageId);
    }

    @PostMapping("/{matchId}/{messageId}/reactions")
    public ChatMessageResponse react(@AuthenticationPrincipal DatingUserPrincipal principal,
                                     @PathVariable Long matchId,
                                     @PathVariable Long messageId,
                                     @RequestBody(required = false) ReactionRequest request) {
        return chatService.react(principal, matchId, messageId, request == null ? null : request.emoji());
    }

    @PostMapping("/{matchId}/location")
    @ResponseStatus(HttpStatus.CREATED)
    public ChatMessageResponse sendLocation(@AuthenticationPrincipal DatingUserPrincipal principal,
                                            @PathVariable Long matchId,
                                            @RequestBody ChatLocationRequest request) {
        return chatService.sendLocation(principal, matchId, request);
    }

    @PostMapping(value = "/{matchId}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ChatMessageResponse sendImage(@AuthenticationPrincipal DatingUserPrincipal principal,
                                         @PathVariable Long matchId,
                                         @RequestParam UUID clientMessageId,
                                         @RequestPart("file") MultipartFile file) {
        return chatMediaService.sendImage(principal, matchId, clientMessageId, file);
    }

    @PostMapping(value = "/{matchId}/voice", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ChatMessageResponse sendVoice(@AuthenticationPrincipal DatingUserPrincipal principal,
                                         @PathVariable Long matchId,
                                         @RequestParam UUID clientMessageId,
                                         @RequestParam(required = false) Integer durationMs,
                                         @RequestPart("file") MultipartFile file) {
        return chatMediaService.sendVoice(principal, matchId, clientMessageId, file, durationMs);
    }
}
