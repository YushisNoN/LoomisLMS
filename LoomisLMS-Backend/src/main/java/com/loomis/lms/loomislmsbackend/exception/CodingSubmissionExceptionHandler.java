package com.loomis.lms.loomislmsbackend.exception;

import com.loomis.lms.loomislmsbackend.controller.CodingSubmissionController;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestControllerAdvice(assignableTypes = CodingSubmissionController.class)
public class CodingSubmissionExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException error) {
        String detail = error.getReason() == null ? "Запрос отклонён" : error.getReason();
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("detail", detail));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleAccessDenied(AccessDeniedException error) {
        String detail = error.getMessage() == null ? "Недостаточно прав для отправки решения" : error.getMessage();
        return ResponseEntity.status(403).body(Map.of("detail", detail));
    }
}
