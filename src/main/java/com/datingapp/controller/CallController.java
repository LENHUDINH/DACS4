package com.datingapp.controller;

import com.datingapp.dto.call.CallResponse;
import com.datingapp.dto.call.CallRequest;
import com.datingapp.dto.call.CallActionRequest;
import com.datingapp.dto.call.IceServerResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.CallService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.List;

@RestController
@RequestMapping("/api")
public class CallController {

    private final CallService callService;

    public CallController(CallService callService) {
        this.callService = callService;
    }

    // Acknowledged commands let the UI recover from rejected/busy calls immediately.
    // SDP and ICE continue to use the realtime channel.
    @PostMapping("/calls")
    public CallResponse request(@AuthenticationPrincipal DatingUserPrincipal principal,
                                @RequestBody CallRequest request) {
        return callService.request(principal, request);
    }

    @PostMapping("/calls/{callId}/{action:accept|reject|cancel|end}")
    public CallResponse action(@AuthenticationPrincipal DatingUserPrincipal principal,
                              @PathVariable Long callId, @PathVariable String action) {
        CallActionRequest request = new CallActionRequest(callId);
        return switch (action) {
            case "accept" -> callService.accept(principal, request);
            case "reject" -> callService.reject(principal, request);
            case "cancel" -> callService.cancel(principal, request);
            default -> callService.end(principal, request);
        };
    }

    @GetMapping("/calls/active")
    public List<CallResponse> active(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return callService.active(principal);
    }

    @GetMapping("/calls/{callId}")
    public CallResponse get(@AuthenticationPrincipal DatingUserPrincipal principal,
                            @PathVariable Long callId) {
        return callService.get(principal, callId);
    }

    @GetMapping("/webrtc/ice-config")
    public IceServerResponse iceConfiguration() {
        return callService.iceConfiguration();
    }
}
