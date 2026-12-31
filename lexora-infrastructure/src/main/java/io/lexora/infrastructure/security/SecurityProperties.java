package io.lexora.infrastructure.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.List;

/**
 * @param legacyPasswordHashing keep hashing new passwords with unsalted MD5 so that the PHP application can still
 *                              authenticate the same users; set to false once it is retired, passwords are then
 *                              hashed with bcrypt and legacy hashes upgraded at the next login
 * @param allowedOrigins        origins of the web front end allowed to call the API (CORS)
 * @param basicAuth             accept HTTP Basic credentials (scripts, curl, the API reference); the web application
 *                              uses tokens. Turn it off in production when no script needs it
 * @param tokenSecret           key signing the tokens, at least 32 characters; a random one when absent, so that
 *                              a restart ends every session
 * @param tokenIdle             a token ends after this time without renewal: the session ends after so much
 *                              inactivity
 * @param tokenMax              no renewal goes beyond this time after the login
 * @param maxFailuresPerAddress failed logins from one address within 15 minutes, whatever the user names, before it
 *                              is paused; 0 for no limit, when the proxy hides the addresses of the clients
 */
@ConfigurationProperties(prefix = "lexora.security")
public record SecurityProperties(Boolean legacyPasswordHashing, List<String> allowedOrigins, Boolean basicAuth,
                                 String tokenSecret, Duration tokenIdle, Duration tokenMax,
                                 Integer maxFailuresPerAddress) {

    public SecurityProperties {
        legacyPasswordHashing = legacyPasswordHashing == null || legacyPasswordHashing;
        allowedOrigins = allowedOrigins == null ? List.of("http://localhost:4200") : List.copyOf(allowedOrigins);
        basicAuth = basicAuth == null || basicAuth;
        tokenIdle = tokenIdle == null ? Duration.ofHours(1) : tokenIdle;
        tokenMax = tokenMax == null ? Duration.ofHours(8) : tokenMax;
        maxFailuresPerAddress = maxFailuresPerAddress == null ? 30 : maxFailuresPerAddress;
        if (maxFailuresPerAddress < 0) {
            throw new IllegalStateException("lexora.security.max-failures-per-address must not be negative");
        }
        if (tokenSecret != null && !tokenSecret.isBlank() && tokenSecret.length() < 32) {
            throw new IllegalStateException("lexora.security.token-secret must hold at least 32 characters");
        }
    }
}
