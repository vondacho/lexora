package io.lexora.infrastructure.security;

import io.lexora.application.user.SecondFactorUseCases;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.shared.Strings;
import io.lexora.domain.user.UserRepository;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.security.token.LoginThrottle;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Component;

import java.util.function.Consumer;

/**
 * The only place where passwords are checked, for the login, HTTP Basic and a change of password: limits the failed
 * attempts ({@link LoginThrottle}) and logs them.
 */
@Component
public class LoginGuard {

    private static final Logger LOG = LoggerFactory.getLogger(LoginGuard.class);

    /** The user name or the address is paused: answered as a 429. */
    public static class TooManyAttemptsException extends AuthenticationException {

        private final long retryAfterSeconds;

        TooManyAttemptsException(long retryAfterSeconds) {
            super("Too many failed logins");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long retryAfterSeconds() {
            return retryAfterSeconds;
        }
    }

    private final AuthenticationConfiguration authentication;
    private final LoginThrottle throttle;
    private final UserRepository users;
    private final SecondFactorUseCases secondFactors;

    LoginGuard(AuthenticationConfiguration authentication, LoginThrottle throttle, UserRepository users,
               SecondFactorUseCases secondFactors) {
        this.authentication = authentication;
        this.throttle = throttle;
        this.users = users;
        this.secondFactors = secondFactors;
    }

    /**
     * HTTP Basic: a user with a second factor is refused as if the password were wrong, since Basic carries no code.
     */
    public Authentication authenticateBasic(Authentication credentials, String address) {
        return check(credentials, address, user -> {
            if (secondFactors.isEnabled(user)) {
                LOG.warn("HTTP Basic refused, the user has a second factor: user {} from {}", user.value(), address);
                throw new BadCredentialsException("HTTP Basic carries no second factor");
            }
        });
    }

    /**
     * The password and, for a user who has a second factor, its code.
     *
     * @throws DomainException SECOND_FACTOR_REQUIRED without a code, SECOND_FACTOR_WRONG with a wrong one, which counts
     *                         as a failed login; neither tells anything to who does not know the password
     */
    public Authentication authenticateFully(Authentication credentials, String code, String address) {
        return check(credentials, address, user -> {
            if (!secondFactors.isEnabled(user)) {
                return;
            }
            if (Strings.isBlank(code)) {
                throw new DomainException(ErrorCode.SECOND_FACTOR_REQUIRED, "The code of the second factor is needed");
            }
            if (!secondFactors.use(user, code)) {
                throttle.failed(user.value(), address);
                LOG.warn("Login failed, wrong second factor: user {} from {}", user.value(), address);
                throw SecondFactorUseCases.wrong();
            }
        });
    }

    /**
     * The password alone, of a user already logged in.
     *
     * @throws TooManyAttemptsException without looking at the password, while the name or the address is paused
     * @throws AuthenticationException  when the name or the password is wrong
     */
    public Authentication authenticate(Authentication credentials, String address) {
        return check(credentials, address, user -> {
        });
    }

    /** @param secondCheck run once the password is right, before the failures of the name are forgotten */
    private Authentication check(Authentication credentials, String address, Consumer<Username> secondCheck) {
        String username = credentials.getName();
        long seconds = throttle.secondsToWait(username, address);
        if (seconds > 0) {
            LOG.warn("Login refused for {} s after too many failures: {} from {}", seconds, known(username), address);
            throw new TooManyAttemptsException(seconds);
        }
        Authentication authenticated;
        try {
            authenticated = manager().authenticate(credentials);
            secondCheck.accept(Username.of(authenticated.getName()));
        } catch (BadCredentialsException e) {
            throttle.failed(username, address);
            LOG.warn("Login failed: {} from {}", known(username), address);
            throw e;
        }
        throttle.succeeded(username);
        return authenticated;
    }

    /** An unknown name is not logged: it may be a password typed in the wrong field. */
    private String known(String username) {
        try {
            return users.findByUsername(Username.of(username)).map(user -> "user " + user.username().value())
                    .orElse("unknown user name");
        } catch (RuntimeException invalid) {
            return "unknown user name";
        }
    }

    private AuthenticationManager manager() {
        try {
            return authentication.getAuthenticationManager();
        } catch (Exception e) {
            throw new IllegalStateException("No authentication manager", e);
        }
    }
}
