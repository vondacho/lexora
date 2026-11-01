package io.lexora.infrastructure.web.admin;

import io.lexora.application.user.UserUseCases;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.security.token.LoginThrottle;
import io.lexora.infrastructure.security.token.TokenService;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.AuthApi;
import io.lexora.infrastructure.web.api.model.LoginInputDto;
import io.lexora.infrastructure.web.api.model.SessionDto;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.core.Authentication;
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

    private final AuthenticationConfiguration authentication;
    private final UserDetailsService userDetails;
    private final UserUseCases users;
    private final TokenService tokens;
    private final LoginThrottle throttle;

    AuthController(AuthenticationConfiguration authentication, UserDetailsService userDetails, UserUseCases users,
                   TokenService tokens, LoginThrottle throttle) {
        this.authentication = authentication;
        this.userDetails = userDetails;
        this.users = users;
        this.tokens = tokens;
        this.throttle = throttle;
    }

    @Override
    public SessionDto login(LoginInputDto in) {
        String username = in.getUsername().strip();
        throttle.check(username);
        Authentication authenticated;
        try {
            authenticated = manager().authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(username, in.getPassword()));
        } catch (AuthenticationException e) {
            throttle.failed(username);
            throw new DomainException(ErrorCode.BAD_CREDENTIALS, "Unknown user name or wrong password");
        }
        throttle.succeeded(username);
        String name = authenticated.getName();
        // read again: the login may have upgraded a legacy password hash
        return session(name, tokens.login(name, userDetails.loadUserByUsername(name).getPassword()));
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

    private AuthenticationManager manager() {
        try {
            return authentication.getAuthenticationManager();
        } catch (Exception e) {
            throw new IllegalStateException("No authentication manager", e);
        }
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
