package io.lexora.infrastructure.security;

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

    LoginGuard(AuthenticationConfiguration authentication, LoginThrottle throttle, UserRepository users) {
        this.authentication = authentication;
        this.throttle = throttle;
        this.users = users;
    }

    /**
     * @throws TooManyAttemptsException without looking at the password, while the name or the address is paused
     * @throws AuthenticationException  when the name or the password is wrong
     */
    public Authentication authenticate(Authentication credentials, String address) {
        String username = credentials.getName();
        long seconds = throttle.secondsToWait(username, address);
        if (seconds > 0) {
            LOG.warn("Login refused for {} s after too many failures: {} from {}", seconds, known(username), address);
            throw new TooManyAttemptsException(seconds);
        }
        Authentication authenticated;
        try {
            authenticated = manager().authenticate(credentials);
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
