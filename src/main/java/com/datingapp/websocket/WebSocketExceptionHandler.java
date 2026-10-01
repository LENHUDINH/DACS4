package com.datingapp.websocket;

import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.web.bind.annotation.ControllerAdvice;

@ControllerAdvice(assignableTypes = {ChatWebSocketController.class, CallWebSocketController.class})
public class WebSocketExceptionHandler {

    @MessageExceptionHandler(Exception.class)
    @SendToUser(value = "/queue/errors", broadcast = false)
    public RealtimeError handle(Exception exception) {
        if (exception instanceof BadRequestException || exception instanceof ConflictException
                || exception instanceof NotFoundException) {
            return new RealtimeError("REQUEST_REJECTED", exception.getMessage());
        }
        return new RealtimeError("REALTIME_ERROR", "Không thể thực hiện thao tác lúc này. Vui lòng thử lại.");
    }

    public record RealtimeError(String code, String message) { }
}
