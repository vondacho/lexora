package io.lexora.infrastructure.web.admin;

import io.lexora.application.user.UserUseCases;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.security.LoginGuard;
import io.lexora.infrastructure.security.token.TokenService;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.AuthApi;
import io.lexora.infrastructure.web.api.model.ChangePasswordInputDto;
import io.lexora.infrastructure.web.api.model.LoginInputDto;
import io.lexora.infrastructure.web.api.model.SessionDto;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Login of the web application: the password is checked once (with the same rules and hash upgrade as HTTP
 * Basic), then the browser holds only a token, renewed while it is used and refused after the logout.
 */
@RestController
class AuthController implements AuthApi {

    private static final Logger LOG = LoggerFactory.getLogger(AuthController.class);

    private final LoginGuard guard;
    private final UserDetailsService userDetails;
    private final UserUseCases users;
    private final TokenService tokens;
    private final HttpServletRequest request;

    AuthController(LoginGuard guard, UserDetailsService userDetails, UserUseCases users, TokenService tokens,
                   HttpServletRequest request) {
        this.guard = guard;
        this.userDetails = userDetails;
        this.users = users;
        this.tokens = tokens;
        this.request = request;
    }

    @Override
    public SessionDto login(LoginInputDto in) {
        String name = checkPassword(in.getUsername().strip(), in.getPassword(), ErrorCode.BAD_CREDENTIALS,
                "Unknown user name or wrong password");
        LOG.info("Login: user {} from {}", name, request.getRemoteAddr());
        return newSession(name);
    }

    /** The answer carries a new session: the old token, like every other one of the user, ends with the password. */
    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public SessionDto changePassword(ChangePasswordInputDto in) {
        String name = checkPassword(SecurityContextHolder.getContext().getAuthentication().getName(),
                in.getCurrentPassword(), ErrorCode.WRONG_PASSWORD, "The current password is wrong");
        users.changeOwnPassword(Username.of(name), in.getNewPassword());
        LOG.info("Password changed: user {} from {}", name, request.getRemoteAddr());
        return newSession(name);
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public SessionDto refreshSession() {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken current)) {
            throw new IllegalArgumentException("Only a token can be renewed: log in with POST /api/auth/login");
        }
        String name = current.getName();
        return session(name, tokens.refresh(current.getToken(), userDetails.loadUserByUsername(name).getPassword()));
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public void logout() {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken current) {
            tokens.end(current.getToken());
        }
    }

    private SessionDto session(String username, TokenService.Issued issued) {
        return new SessionDto(issued.token(), utc(issued.expiresAt()), utc(issued.sessionEndsAt()),
                UserController.toDto(users.getUser(Username.of(username))));
    }

    /** The user's name as stored; {@code refusal} when the password is wrong. */
    private String checkPassword(String username, String password, ErrorCode refusal, String message) {
        try {
            return guard.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(username, password),
                    request.getRemoteAddr()).getName();
        } catch (LoginGuard.TooManyAttemptsException e) {
            throw new DomainException(ErrorCode.TOO_MANY_ATTEMPTS, e.getMessage())
                    .with("retryAfterSeconds", e.retryAfterSeconds());
        } catch (AuthenticationException e) {
            throw new DomainException(refusal, message);
        }
    }

    private SessionDto newSession(String name) {
        // read again: the login may have upgraded a legacy password hash
        return session(name, tokens.login(name, userDetails.loadUserByUsername(name).getPassword()));
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
