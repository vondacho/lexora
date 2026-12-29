package io.lexora.infrastructure.security;

import io.lexora.domain.shared.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;

import java.io.IOException;

/**
 * The 401 of the API, as a problem detail with a code the clients translate: {@code SESSION_ENDED} for a token
 * that is no longer valid, {@code BAD_CREDENTIALS} for wrong Basic credentials, {@code UNAUTHENTICATED} without
 * either. A user name paused after too many failed attempts gets a 429 {@code TOO_MANY_ATTEMPTS}. Browsers get a Basic challenge only when Basic is on and the call is not made by the web application
 * ({@code X-Requested-With}), so it never shows its own login popup.
 */
class ProblemEntryPoint implements AuthenticationEntryPoint {

    private final boolean basicAuth;

    ProblemEntryPoint(boolean basicAuth) {
        this.basicAuth = basicAuth;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException failure)
            throws IOException {
        if (failure instanceof ThrottledAuthenticationManager.TooManyAttemptsException paused) {
            long seconds = paused.retryAfterSeconds();
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(seconds));
            write(request, response, 429, "Too many attempts", paused.getMessage(), ErrorCode.TOO_MANY_ATTEMPTS,
                    "{\"retryAfterSeconds\":" + seconds + "}");
            return;
        }
        String authorization = String.valueOf(request.getHeader(HttpHeaders.AUTHORIZATION)).toLowerCase();
        ErrorCode code = authorization.startsWith("bearer ") ? ErrorCode.SESSION_ENDED
                : authorization.startsWith("basic ") ? ErrorCode.BAD_CREDENTIALS
                : ErrorCode.UNAUTHENTICATED;
        boolean fromApplication = request.getHeader("X-Requested-With") != null;
        response.setHeader(HttpHeaders.WWW_AUTHENTICATE,
                basicAuth && !fromApplication && code != ErrorCode.SESSION_ENDED ? "Basic realm=\"Lexora\"" : "Bearer");
        write(request, response, HttpServletResponse.SC_UNAUTHORIZED, "Unauthorized", detail(code), code, "{}");
    }

    private static void write(HttpServletRequest request, HttpServletResponse response, int status, String title,
                              String detail, ErrorCode code, String params) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("""
                {"type":"about:blank","title":"%s","status":%d,"detail":"%s","instance":"%s","code":"%s","params":%s}"""
                .formatted(title, status, detail, jsonEscape(request.getRequestURI()), code.name(), params));
    }

    private static String detail(ErrorCode code) {
        return switch (code) {
            case SESSION_ENDED -> "The token has expired or its session has ended";
            case BAD_CREDENTIALS -> "Unknown user name or wrong password";
            default -> "Authentication is needed";
        };
    }

    private static String jsonEscape(String text) {
        return text.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
