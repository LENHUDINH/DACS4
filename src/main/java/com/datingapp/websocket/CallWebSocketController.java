package com.datingapp.websocket;

import com.datingapp.dto.call.CallActionRequest;
import com.datingapp.dto.call.CallRequest;
import com.datingapp.dto.call.CallSignalRequest;
import com.datingapp.dto.call.IceCandidateRequest;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.CallService;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;

@Controller
public class CallWebSocketController {

    private final CallService callService;

    public CallWebSocketController(CallService callService) {
        this.callService = callService;
    }

    @MessageMapping("call.request")
    public void request(@AuthenticationPrincipal DatingUserPrincipal principal,
                        @Payload CallRequest request) {
        callService.request(principal, request);
    }

    @MessageMapping("call.accept")
    public void accept(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @Payload CallActionRequest request) {
        callService.accept(principal, request);
    }

    @MessageMapping("call.reject")
    public void reject(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @Payload CallActionRequest request) {
        callService.reject(principal, request);
    }

    @MessageMapping("call.cancel")
    public void cancel(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @Payload CallActionRequest request) {
        callService.cancel(principal, request);
    }

    @MessageMapping("call.end")
    public void end(@AuthenticationPrincipal DatingUserPrincipal principal,
                    @Payload CallActionRequest request) {
        callService.end(principal, request);
    }

    @MessageMapping("call.connected")
    public void connected(@AuthenticationPrincipal DatingUserPrincipal principal,
                          @Payload CallActionRequest request) {
        callService.connected(principal, request);
    }

    @MessageMapping("call.offer")
    public void offer(@AuthenticationPrincipal DatingUserPrincipal principal,
                      @Payload CallSignalRequest request) {
        callService.offer(principal, request);
    }

    @MessageMapping("call.answer")
    public void answer(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @Payload CallSignalRequest request) {
        callService.answer(principal, request);
    }

    @MessageMapping("call.ice")
    public void iceCandidate(@AuthenticationPrincipal DatingUserPrincipal principal,
                             @Payload IceCandidateRequest request) {
        callService.iceCandidate(principal, request);
    }
}
