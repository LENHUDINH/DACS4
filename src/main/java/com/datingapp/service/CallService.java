package com.datingapp.service;

import com.datingapp.dto.call.CallActionRequest;
import com.datingapp.dto.call.CallRequest;
import com.datingapp.dto.call.CallResponse;
import com.datingapp.dto.call.CallSignalRequest;
import com.datingapp.dto.call.IceCandidateRequest;
import com.datingapp.dto.call.IceServerResponse;
import com.datingapp.entity.Call;
import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.CallStatus;
import com.datingapp.entity.enums.CallType;
import com.datingapp.entity.enums.NotificationType;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.CallRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.CallDeliveryEvent;
import com.datingapp.websocket.CallEvent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.UUID;

@Service
public class CallService {

    private static final EnumSet<CallStatus> BUSY_STATUSES =
            EnumSet.of(CallStatus.RINGING, CallStatus.CONNECTING, CallStatus.ACTIVE);
    private static final Duration RING_TIMEOUT = Duration.ofSeconds(45);
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(90);

    private final CallRepository callRepository;
    private final MatchRepository matchRepository;
    private final UserRepository userRepository;
    private final InteractionPolicy interactionPolicy;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final List<String> stunUrls;
    private final List<String> turnUrls;
    private final String turnUsername;
    private final String turnCredential;
    private final ConcurrentHashMap<Long, Set<Long>> connectedPeers = new ConcurrentHashMap<>();

    public CallService(CallRepository callRepository,
                       MatchRepository matchRepository,
                       UserRepository userRepository,
                       InteractionPolicy interactionPolicy,
                       NotificationService notificationService,
                       ApplicationEventPublisher eventPublisher,
                       @Value("${app.webrtc.stun-urls:stun:stun.l.google.com:19302}") String stunUrls,
                       @Value("${app.webrtc.turn-urls:}") String turnUrls,
                       @Value("${app.webrtc.turn-username:}") String turnUsername,
                       @Value("${app.webrtc.turn-credential:}") String turnCredential) {
        this.callRepository = callRepository;
        this.matchRepository = matchRepository;
        this.userRepository = userRepository;
        this.interactionPolicy = interactionPolicy;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.stunUrls = List.of(stunUrls.split(",")).stream().map(String::trim)
                .filter(value -> !value.isBlank()).toList();
        this.turnUrls = List.of(turnUrls.split(",")).stream().map(String::trim)
                .filter(value -> !value.isBlank()).toList();
        this.turnUsername = turnUsername;
        this.turnCredential = turnCredential;
    }

    @Transactional
    public CallResponse request(DatingUserPrincipal principal, CallRequest request) {
        if (request.matchId() == null || request.clientRequestId() == null || request.callType() == null) {
            throw new BadRequestException("matchId, clientRequestId và callType là bắt buộc.");
        }
        Match initialMatch = matchRepository.findById(request.matchId())
                .orElseThrow(() -> new NotFoundException("Match không tồn tại."));
        Long callerId = principal.getUserId();
        Long calleeId = otherMemberId(initialMatch, callerId);
        lockUsers(callerId, calleeId);

        Call existing = callRepository.findByCaller_IdAndClientRequestId(callerId, request.clientRequestId())
                .orElse(null);
        if (existing != null) {
            if (!existing.getMatch().getId().equals(request.matchId())
                    || existing.getCallType() != request.callType()) {
                throw new ConflictException("clientRequestId đã được dùng cho một cuộc gọi khác.");
            }
            return toResponse(existing, callerId);
        }

        Match match = matchRepository.findByIdForUpdate(request.matchId())
                .orElseThrow(() -> new NotFoundException("Match không tồn tại."));
        interactionPolicy.requireActiveMatch(match.getId(), callerId);
        User caller = userRepository.getReferenceById(callerId);
        User callee = userRepository.getReferenceById(calleeId);
        if (!calleeId.equals(otherMemberId(match, callerId))) {
            throw new ConflictException("Thành viên Match đã thay đổi.");
        }
        if (!callRepository.findActiveForUser(callerId, BUSY_STATUSES).isEmpty()
                || !callRepository.findActiveForUser(calleeId, BUSY_STATUSES).isEmpty()) {
            throw new ConflictException("Một trong hai người đang bận cuộc gọi khác.");
        }

        Call call = new Call(match, caller, callee, request.clientRequestId(), request.callType());
        call = callRepository.saveAndFlush(call);
        notificationService.createIfAbsent(callee, caller, NotificationType.INCOMING_CALL,
                "call:" + call.getId() + ":incoming", null, null, call);
        deliver(calleeId, call, "CALL_REQUEST", null, null, null, null, null);
        deliver(callerId, call, "CALL_OUTGOING", null, null, null, null, null);
        return toResponse(call, callerId);
    }

    @Transactional
    public CallResponse accept(DatingUserPrincipal principal, CallActionRequest request) {
        Call call = lockCall(request);
        requireMember(call, principal.getUserId());
        interactionPolicy.requireActiveMatch(call.getMatch().getId(), principal.getUserId());
        if (!call.getCallee().getId().equals(principal.getUserId()) || call.getStatus() != CallStatus.RINGING) {
            throw new ConflictException("Không thể nhận cuộc gọi ở trạng thái hiện tại.");
        }
        call.setStatus(CallStatus.CONNECTING);
        call.setAcceptedAt(Instant.now());
        callRepository.save(call);
        deliver(call.getCaller().getId(), call, "CALL_ACCEPT", null, null, null, null, null);
        deliver(call.getCallee().getId(), call, "CALL_ACCEPT", null, null, null, null, null);
        return toResponse(call, principal.getUserId());
    }

    @Transactional
    public CallResponse reject(DatingUserPrincipal principal, CallActionRequest request) {
        Call call = lockCall(request);
        requireMember(call, principal.getUserId());
        if (!call.getCallee().getId().equals(principal.getUserId()) || call.getStatus() != CallStatus.RINGING) {
            throw new ConflictException("Không thể từ chối cuộc gọi ở trạng thái hiện tại.");
        }
        call.setStatus(CallStatus.REJECTED);
        finish(call, "REJECTED");
        notificationService.createIfAbsent(call.getCaller(), call.getCallee(), NotificationType.CALL_REJECTED,
                "call:" + call.getId() + ":rejected", null, null, call);
        deliver(call.getCaller().getId(), call, "CALL_REJECT", null, null, null, null, "REJECTED");
        deliver(call.getCallee().getId(), call, "CALL_REJECT", null, null, null, null, "REJECTED");
        return toResponse(call, principal.getUserId());
    }

    @Transactional
    public CallResponse cancel(DatingUserPrincipal principal, CallActionRequest request) {
        Call call = lockCall(request);
        requireMember(call, principal.getUserId());
        if (!call.getCaller().getId().equals(principal.getUserId()) || call.getStatus() != CallStatus.RINGING) {
            throw new ConflictException("Chỉ người gọi mới có thể hủy khi đang đổ chuông.");
        }
        call.setStatus(CallStatus.CANCELLED);
        finish(call, "CANCELLED");
        deliver(call.getCallee().getId(), call, "CALL_CANCEL", null, null, null, null, "CANCELLED");
        deliver(call.getCaller().getId(), call, "CALL_CANCEL", null, null, null, null, "CANCELLED");
        return toResponse(call, principal.getUserId());
    }

    @Transactional
    public CallResponse end(DatingUserPrincipal principal, CallActionRequest request) {
        Call call = lockCall(request);
        requireMember(call, principal.getUserId());
        interactionPolicy.requireActiveMatch(call.getMatch().getId(), principal.getUserId());
        if (!BUSY_STATUSES.contains(call.getStatus())) {
            return toResponse(call, principal.getUserId());
        }
        call.setStatus(CallStatus.ENDED);
        finish(call, "USER_ENDED");
        deliver(call.getCaller().getId(), call, "CALL_END", null, null, null, null, "USER_ENDED");
        deliver(call.getCallee().getId(), call, "CALL_END", null, null, null, null, "USER_ENDED");
        return toResponse(call, principal.getUserId());
    }

    @Transactional
    public void connected(DatingUserPrincipal principal, CallActionRequest request) {
        Call call = lockCall(request);
        requireMember(call, principal.getUserId());
        interactionPolicy.requireActiveMatch(call.getMatch().getId(), principal.getUserId());
        if (call.getStatus() == CallStatus.ACTIVE) {
            return;
        }
        if (call.getStatus() != CallStatus.CONNECTING) {
            throw new ConflictException("Cuộc gọi chưa ở trạng thái kết nối.");
        }
        Set<Long> participants = connectedPeers.computeIfAbsent(call.getId(), ignored -> ConcurrentHashMap.newKeySet());
        participants.add(principal.getUserId());
        if (!participants.contains(call.getCaller().getId()) || !participants.contains(call.getCallee().getId())) {
            return;
        }
        call.setStatus(CallStatus.ACTIVE);
        call.setConnectedAt(Instant.now());
        callRepository.save(call);
        connectedPeers.remove(call.getId());
        deliver(call.getCaller().getId(), call, "CALL_CONNECTED", null, null, null, null, null);
        deliver(call.getCallee().getId(), call, "CALL_CONNECTED", null, null, null, null, null);
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void failCallsLeftByPreviousRun() {
        for (Call call : callRepository.findByStatusIn(BUSY_STATUSES)) {
            call.setStatus(CallStatus.FAILED);
            finish(call, "SERVER_RESTART");
        }
        connectedPeers.clear();
    }

    @Transactional
    public void offer(DatingUserPrincipal principal, CallSignalRequest request) {
        Call call = signalingCall(principal, request.callId());
        if (!call.getCaller().getId().equals(principal.getUserId())) {
            throw new ConflictException("Chỉ người gọi mới gửi SDP offer.");
        }
        String sdp = validateSdp(request.sdp());
        deliver(call.getCallee().getId(), call, "WEBRTC_OFFER", sdp, null, null, null, null);
    }

    @Transactional
    public void answer(DatingUserPrincipal principal, CallSignalRequest request) {
        Call call = signalingCall(principal, request.callId());
        if (!call.getCallee().getId().equals(principal.getUserId())) {
            throw new ConflictException("Chỉ người nhận mới gửi SDP answer.");
        }
        String sdp = validateSdp(request.sdp());
        deliver(call.getCaller().getId(), call, "WEBRTC_ANSWER", sdp, null, null, null, null);
    }

    @Transactional
    public void iceCandidate(DatingUserPrincipal principal, IceCandidateRequest request) {
        Call call = signalingCall(principal, request.callId());
        String candidate = request.candidate();
        if (candidate != null && (candidate.isBlank() || candidate.length() > 4096)) {
            throw new BadRequestException("ICE candidate không hợp lệ.");
        }
        if (candidate != null && request.sdpMid() == null && request.sdpMLineIndex() == null) {
            throw new BadRequestException("ICE candidate cần sdpMid hoặc sdpMLineIndex.");
        }
        Long recipient = otherMemberId(call.getMatch(), principal.getUserId());
        deliver(recipient, call, "ICE_CANDIDATE", null, candidate,
                request.sdpMid(), request.sdpMLineIndex(), null);
    }

    @Transactional(readOnly = true)
    public List<CallResponse> active(DatingUserPrincipal principal) {
        return callRepository.findActiveForUser(principal.getUserId(), BUSY_STATUSES).stream()
                .map(call -> toResponse(call, principal.getUserId())).toList();
    }

    @Transactional(readOnly = true)
    public CallResponse get(DatingUserPrincipal principal, Long callId) {
        Call call = callRepository.findById(callId)
                .orElseThrow(() -> new NotFoundException("Cuộc gọi không tồn tại."));
        requireMember(call, principal.getUserId());
        return toResponse(call, principal.getUserId());
    }

    @Transactional(readOnly = true)
    public IceServerResponse iceConfiguration() {
        List<IceServerResponse.IceServer> servers = new ArrayList<>();
        if (!stunUrls.isEmpty()) servers.add(new IceServerResponse.IceServer(stunUrls));
        if (!turnUrls.isEmpty() && !turnUsername.isBlank() && !turnCredential.isBlank()) {
            servers.add(new IceServerResponse.IceServer(turnUrls, turnUsername, turnCredential));
        }
        return new IceServerResponse(servers);
    }

    @Transactional
    public void closeActiveForMatch(Long matchId, String reason) {
        for (Call candidate : callRepository.findByMatchIdAndStatuses(matchId, BUSY_STATUSES)) {
            Call call = callRepository.findByIdForUpdate(candidate.getId()).orElse(null);
            if (call == null || !BUSY_STATUSES.contains(call.getStatus())) {
                continue;
            }
            call.setStatus(CallStatus.ENDED);
            finish(call, reason);
            deliver(call.getCaller().getId(), call, "CALL_END", null, null, null, null, reason);
            deliver(call.getCallee().getId(), call, "CALL_END", null, null, null, null, reason);
        }
    }

    @Scheduled(fixedDelay = 5000)
    @Transactional
    public void expirePendingCalls() {
        Instant ringingCutoff = Instant.now().minus(RING_TIMEOUT);
        List<Call> stale = new ArrayList<>(callRepository.findByStatusAndCreatedAtBefore(CallStatus.RINGING, ringingCutoff));
        Instant connectingCutoff = Instant.now().minus(CONNECT_TIMEOUT);
        stale.addAll(callRepository.findByStatusAndAcceptedAtBefore(CallStatus.CONNECTING, connectingCutoff));
        for (Call candidate : stale) {
            Call call = callRepository.findByIdForUpdate(candidate.getId()).orElse(null);
            if (call == null) {
                continue;
            }
            String eventType;
            String reason;
            if (call.getStatus() == CallStatus.RINGING && call.getCreatedAt().isBefore(ringingCutoff)) {
                call.setStatus(CallStatus.MISSED);
                eventType = "CALL_MISSED";
                reason = "TIMEOUT";
            } else if (call.getStatus() == CallStatus.CONNECTING && call.getAcceptedAt() != null
                    && call.getAcceptedAt().isBefore(connectingCutoff)) {
                call.setStatus(CallStatus.FAILED);
                eventType = "CALL_FAILED";
                reason = "CONNECTION_TIMEOUT";
            } else {
                continue;
            }
            finish(call, reason);
            deliver(call.getCaller().getId(), call, eventType, null, null, null, null, reason);
            deliver(call.getCallee().getId(), call, eventType, null, null, null, null, reason);
        }
    }

    private Call signalingCall(DatingUserPrincipal principal, Long callId) {
        if (callId == null) {
            throw new BadRequestException("callId là bắt buộc.");
        }
        Call call = lockCall(new CallActionRequest(callId));
        requireMember(call, principal.getUserId());
        interactionPolicy.requireActiveMatch(call.getMatch().getId(), principal.getUserId());
        if (call.getStatus() != CallStatus.CONNECTING && call.getStatus() != CallStatus.ACTIVE) {
            throw new ConflictException("Signaling chỉ được phép khi cuộc gọi đang kết nối.");
        }
        return call;
    }

    private Call lockCall(CallActionRequest request) {
        if (request == null || request.callId() == null) {
            throw new BadRequestException("callId là bắt buộc.");
        }
        return callRepository.findByIdForUpdate(request.callId())
                .orElseThrow(() -> new NotFoundException("Cuộc gọi không tồn tại."));
    }

    private void lockUsers(Long firstId, Long secondId) {
        long low = Math.min(firstId, secondId);
        long high = Math.max(firstId, secondId);
        userRepository.findByIdForUpdate(low)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        userRepository.findByIdForUpdate(high)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }

    private Long otherMemberId(Match match, Long userId) {
        if (match.getUserLow().getId().equals(userId)) {
            return match.getUserHigh().getId();
        }
        if (match.getUserHigh().getId().equals(userId)) {
            return match.getUserLow().getId();
        }
        throw new NotFoundException("Match không tồn tại.");
    }

    private void requireMember(Call call, Long userId) {
        if (!call.getCaller().getId().equals(userId) && !call.getCallee().getId().equals(userId)) {
            throw new NotFoundException("Cuộc gọi không tồn tại.");
        }
    }

    private String validateSdp(String sdp) {
        if (sdp == null || sdp.isBlank() || sdp.length() > 100_000) {
            throw new BadRequestException("SDP không hợp lệ.");
        }
        return sdp;
    }

    private void finish(Call call, String reason) {
        Instant now = Instant.now();
        call.setEndedAt(now);
        call.setEndReason(reason);
        callRepository.save(call);
        connectedPeers.remove(call.getId());
    }

    private void deliver(Long recipientId, Call call, String eventType, String sdp, String candidate,
                         String sdpMid, Integer sdpMLineIndex, String reason) {
        CallEvent event = new CallEvent(eventType, call.getId(), call.getMatch().getId(),
                call.getCaller().getId(), call.getCallee().getId(), call.getCallType(), call.getStatus(),
                sdp, candidate, sdpMid, sdpMLineIndex, reason, Instant.now(),
                eventType.startsWith("CALL_") ? toResponse(call, recipientId) : null);
        eventPublisher.publishEvent(new CallDeliveryEvent(recipientId.toString(), event));
    }

    private CallResponse toResponse(Call call, Long viewerId) {
        return CallResponse.from(call, viewerId);
    }
}
