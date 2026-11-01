package io.lexora.infrastructure.security.token;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import io.lexora.infrastructure.security.SecurityProperties;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

/**
 * Tokens of the web application's sessions: HS256 JWTs naming the user ({@code sub}), the session ({@code sid}),
 * the login time ({@code auth_time}) and a fingerprint of the password hash ({@code pwd}). A token lasts
 * {@code token-idle} and is renewed while the user is active, never beyond {@code token-max} after the login.
 * Grants are not in the token: they are read from the database on each request.
 */
@Component
public class TokenService {

    static final String SESSION = "sid";
    static final String LOGIN_TIME = "auth_time";
    static final String PASSWORD = "pwd";

    private final Clock clock;
    private final Duration idle;
    private final Duration max;
    private final EndedSessions ended;
    private final NimbusJwtEncoder encoder;
    private final NimbusJwtDecoder decoder;

    TokenService(SecurityProperties properties, Clock clock, EndedSessions ended) {
        this.clock = clock;
        this.idle = properties.tokenIdle();
        this.max = properties.tokenMax();
        this.ended = ended;
        SecretKey key = key(properties.tokenSecret());
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        this.decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        JwtTimestampValidator expiry = new JwtTimestampValidator(Duration.ZERO);
        expiry.setClock(clock);
        this.decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(expiry, jwt ->
                ended.isEnded(jwt.getClaimAsString(SESSION))
                        ? OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Session ended", null))
                        : OAuth2TokenValidatorResult.success()));
    }

    /** A token, when it ends unless renewed, and when its session ends. */
    public record Issued(String token, Instant expiresAt, Instant sessionEndsAt) {
    }

    public JwtDecoder decoder() {
        return decoder;
    }

    /** A new session for a user who has just given their password. */
    public Issued login(String username, String passwordHash) {
        return issue(username, UUID.randomUUID().toString(), clock.instant(), passwordHash);
    }

    /** The next token of the same session, ending at the latest with the session. */
    public Issued refresh(Jwt current, String passwordHash) {
        return issue(current.getSubject(), current.getClaimAsString(SESSION), loginTime(current), passwordHash);
    }

    /** Refuses every token of the session from now on. */
    public void end(Jwt current) {
        ended.end(current.getClaimAsString(SESSION), loginTime(current).plus(max));
    }

    /** False when the password changed since the token was issued. */
    public static boolean samePassword(Jwt jwt, String passwordHash) {
        return fingerprint(passwordHash).equals(jwt.getClaimAsString(PASSWORD));
    }

    private Issued issue(String username, String session, Instant loginTime, String passwordHash) {
        Instant now = clock.instant();
        Instant sessionEnd = loginTime.plus(max);
        Instant expires = now.plus(idle).isBefore(sessionEnd) ? now.plus(idle) : sessionEnd;
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(username)
                .issuedAt(now)
                .expiresAt(expires)
                .id(UUID.randomUUID().toString())
                .claim(SESSION, session)
                .claim(LOGIN_TIME, loginTime.getEpochSecond())
                .claim(PASSWORD, fingerprint(passwordHash))
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new Issued(token, expires, sessionEnd);
    }

    private static Instant loginTime(Jwt jwt) {
        Object value = jwt.getClaims().get(LOGIN_TIME);
        return value instanceof Instant instant ? instant : Instant.ofEpochSecond(((Number) value).longValue());
    }

    /** Short digest of the stored password hash: never the hash itself in a token. */
    static String fingerprint(String passwordHash) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(String.valueOf(passwordHash).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest).substring(0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static SecretKey key(String secret) {
        byte[] bytes;
        if (secret == null || secret.isBlank()) {
            bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
        } else {
            bytes = secret.getBytes(StandardCharsets.UTF_8);
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }
}
