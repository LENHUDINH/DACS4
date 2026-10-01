package com.datingapp.controller;

import com.datingapp.dto.call.CallActionRequest;
import com.datingapp.dto.call.CallRequest;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.CallType;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.CallService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class CallControllerTest {
    @Mock private CallService service;
    private MockMvc mvc;
    private final DatingUserPrincipal principal = new DatingUserPrincipal(1L, "caller@example.test", "hash", AccountStatus.ACTIVE);

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.standaloneSetup(new CallController(service))
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.getParameterType() == DatingUserPrincipal.class;
                    }
                    @Override public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                            NativeWebRequest request, WebDataBinderFactory binder) { return principal; }
                }).build();
    }

    @Test
    void requestBindsCallTypeAndIdempotencyKey() throws Exception {
        UUID requestId = UUID.randomUUID();
        mvc.perform(post("/api/calls").contentType("application/json")
                .content("{\"matchId\":10,\"clientRequestId\":\"" + requestId + "\",\"callType\":\"VIDEO\"}"))
                .andExpect(status().isOk());
        verify(service).request(principal, new CallRequest(10L, requestId, CallType.VIDEO));
    }

    @Test
    void acknowledgedActionsDispatchToTheCorrectServiceOperation() throws Exception {
        for (String action : new String[]{"accept", "reject", "cancel", "end"}) {
            mvc.perform(post("/api/calls/20/" + action)).andExpect(status().isOk());
        }
        CallActionRequest request = new CallActionRequest(20L);
        verify(service).accept(principal, request);
        verify(service).reject(principal, request);
        verify(service).cancel(principal, request);
        verify(service).end(principal, request);
        mvc.perform(post("/api/calls/20/unknown")).andExpect(status().isNotFound());
    }
}
