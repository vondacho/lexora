package io.lexora.infrastructure.web.admin;

import io.lexora.application.user.SecondFactorUseCases;
import io.lexora.application.user.UserUseCases;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.branding.BrandingProperties;
import io.lexora.infrastructure.security.LoginGuard;
import io.lexora.infrastructure.security.token.TokenService;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.AuthApi;
import io.lexora.infrastructure.web.api.model.ChangePasswordInputDto;
import io.lexora.infrastructure.web.api.model.CurrentPasswordInputDto;
import io.lexora.infrastructure.web.api.model.DisableSecondFactorInputDto;
import io.lexora.infrastructure.web.api.model.LoginInputDto;
import io.lexora.infrastructure.web.api.model.RecoveryCodesDto;
import io.lexora.infrastructure.web.api.model.SecondFactorCodeInputDto;
import io.lexora.infrastructure.web.api.model.SecondFactorSetupDto;
import io.lexora.infrastructure.web.api.model.SecondFactorStatusDto;
import io.lexora.infrastructure.web.api.model.SessionDto;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.function.Supplier;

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
    private final SecondFactorUseCases secondFactors;
    private final BrandingProperties branding;

    AuthController(LoginGuard guard, UserDetailsService userDetails, UserUseCases users, TokenService tokens,
                   HttpServletRequest request, SecondFactorUseCases secondFactors, BrandingProperties branding) {
        this.guard = guard;
        this.userDetails = userDetails;
        this.users = users;
        this.tokens = tokens;
        this.request = request;
        this.secondFactors = secondFactors;
        this.branding = branding;
    }

    @Override
    public SessionDto login(LoginInputDto in) {
        String name = answering(ErrorCode.BAD_CREDENTIALS, "Unknown user name or wrong password",
                () -> guard.authenticateFully(credentials(in.getUsername().strip(), in.getPassword()), in.getCode(),
                        request.getRemoteAddr()));
        LOG.info("Login: user {} from {}", name, request.getRemoteAddr());
        return newSession(name);
    }

    /** The answer carries a new session: the old token, like every other one of the user, ends with the password. */
    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public SessionDto changePassword(ChangePasswordInputDto in) {
        String name = checkOwnPassword(in.getCurrentPassword());
        users.changeOwnPassword(Username.of(name), in.getNewPassword());
        LOG.info("Password changed: user {} from {}", name, request.getRemoteAddr());
        return newSession(name);
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public SecondFactorStatusDto getSecondFactor() {
        Username user = acting();
        return new SecondFactorStatusDto(secondFactors.isEnabled(user), secondFactors.recoveryCodesLeft(user));
    }

    /** Asks for the password: whoever finds a session open must not lock its user out. */
    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public SecondFactorSetupDto prepareSecondFactor(CurrentPasswordInputDto in) {
        String name = checkOwnPassword(in.getCurrentPassword());
        String secret = secondFactors.prepare(Username.of(name));
        return new SecondFactorSetupDto(secret, AuthenticatorQrCode.dataUri(branding.productName(), name, secret));
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public RecoveryCodesDto enableSecondFactor(SecondFactorCodeInputDto in) {
        Username user = acting();
        List<String> codes = secondFactors.enable(user, in.getCode());
        LOG.info("Second factor enabled: user {} from {}", user.value(), request.getRemoteAddr());
        return new RecoveryCodesDto(codes);
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public void disableSecondFactor(DisableSecondFactorInputDto in) {
        String name = answering(ErrorCode.WRONG_PASSWORD, "The current password is wrong",
                () -> guard.authenticateFully(credentials(acting().value(), in.getCurrentPassword()), in.getCode(),
                        request.getRemoteAddr()));
        secondFactors.disable(Username.of(name));
        LOG.info("Second factor disabled: user {} from {}", name, request.getRemoteAddr());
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

    private static Username acting() {
        return Username.of(SecurityContextHolder.getContext().getAuthentication().getName());
    }

    private static Authentication credentials(String username, String password) {
        return UsernamePasswordAuthenticationToken.unauthenticated(username, password);
    }

    private String checkOwnPassword(String password) {
        return answering(ErrorCode.WRONG_PASSWORD, "The current password is wrong",
                () -> guard.authenticate(credentials(acting().value(), password), request.getRemoteAddr()));
    }

    /** The user's name as stored; {@code refusal} when the password is wrong. */
    private static String answering(ErrorCode refusal, String message, Supplier<Authentication> check) {
        try {
            return check.get().getName();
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
