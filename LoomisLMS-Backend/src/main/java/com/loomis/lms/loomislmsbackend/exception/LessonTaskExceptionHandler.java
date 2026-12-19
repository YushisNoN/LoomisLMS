package com.loomis.lms.loomislmsbackend.exception;

import com.loomis.lms.loomislmsbackend.controller.LessonTaskController;
import com.loomis.lms.loomislmsbackend.controller.StudentTestController;
import com.loomis.lms.loomislmsbackend.controller.TestController;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(assignableTypes = {
        LessonTaskController.class, TestController.class, StudentTestController.class
})
public class LessonTaskExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Void> handleStatus(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).build();
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Void> handleInvalidPath() {
        return ResponseEntity.badRequest().build();
    }
}
