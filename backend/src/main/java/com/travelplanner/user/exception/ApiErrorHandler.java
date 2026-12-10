package com.travelplanner.user.exception;

import org.springframework.dao.DataAccessException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.net.URI;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestControllerAdvice
public class ApiErrorHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ProblemDetail> apiError(ApiException error) {
        var builder = ResponseEntity.status(error.status());
        if (error.status() == HttpStatus.TOO_MANY_REQUESTS) builder.header(HttpHeaders.RETRY_AFTER, "60");
        return builder.body(problem(error.status(), error.code(), error.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail invalidFields(MethodArgumentNotValidException error) {
        ProblemDetail response = problem(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Kiểm tra lại thông tin đã nhập.");
        response.setProperty("fieldErrors", error.getBindingResult().getFieldErrors().stream()
                .map(field -> Map.of("field", field.getField(), "code", "INVALID_FIELD", "message", "Giá trị không hợp lệ."))
                .distinct().toList());
        return response;
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    public ProblemDetail invalidRequest() {
        return problem(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Dữ liệu gửi lên không hợp lệ.");
    }

    @ExceptionHandler(DataAccessException.class)
    public ProblemDetail databaseUnavailable() {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "DATABASE_UNAVAILABLE", "Dịch vụ TripMind tạm thời chưa sẵn sàng.");
    }

    public static ProblemDetail problem(HttpStatus status, String code, String message) {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(status, message);
        detail.setTitle(message);
        detail.setType(URI.create("urn:tripmind:problem:" + code.toLowerCase(Locale.ROOT).replace('_', '-')));
        detail.setProperty("code", code);
        detail.setProperty("requestId", UUID.randomUUID().toString());
        return detail;
    }
}
