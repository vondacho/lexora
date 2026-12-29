package io.lexora.infrastructure.security;

import io.lexora.infrastructure.security.token.LoginThrottle;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;

/** Checks HTTP Basic credentials with the same limit on failed attempts as the login ({@link LoginThrottle}). */
class ThrottledAuthenticationManager implements AuthenticationManager {

    /** The user name is paused: answered as a 429 by {@link ProblemEntryPoint}. */
    static class TooManyAttemptsException extends AuthenticationException {

        private final long retryAfterSeconds;

        TooManyAttemptsException(long retryAfterSeconds) {
            super("Too many failed logins for this user name");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        long retryAfterSeconds() {
            return retryAfterSeconds;
        }
    }

    private final AuthenticationManager delegate;
    private final LoginThrottle throttle;

    ThrottledAuthenticationManager(AuthenticationManager delegate, LoginThrottle throttle) {
        this.delegate = delegate;
        this.throttle = throttle;
    }

    @Override
    public Authentication authenticate(Authentication credentials) {
        String username = credentials.getName();
        long seconds = throttle.secondsToWait(username);
        if (seconds > 0) {
            throw new TooManyAttemptsException(seconds);
        }
        Authentication authenticated;
        try {
            authenticated = delegate.authenticate(credentials);
        } catch (BadCredentialsException e) {
            throttle.failed(username);
            throw e;
        }
        throttle.succeeded(username);
        return authenticated;
    }
}
