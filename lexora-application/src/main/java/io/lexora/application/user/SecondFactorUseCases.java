package io.lexora.application.user;

import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.user.SecondFactor;
import io.lexora.domain.user.SecondFactorRepository;
import io.lexora.domain.user.Totp;
import io.lexora.domain.user.Username;
import jakarta.transaction.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.OptionalLong;
import java.util.Set;
import java.util.stream.Stream;

/** Optional second factor of the login: the codes of an authenticator application, and recovery codes without it. */
@Transactional
public class SecondFactorUseCases {

    private static final int RECOVERY_CODES = 10;
    private static final int RECOVERY_LENGTH = 16;

    private final SecondFactorRepository factors;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public SecondFactorUseCases(SecondFactorRepository factors, Clock clock) {
        this.factors = factors;
        this.clock = clock;
    }

    public boolean isEnabled(Username username) {
        return factors.find(username).filter(SecondFactor::enabled).isPresent();
    }

    /** The names, in lower case, of the users who log in with a second factor. */
    public Set<String> enabledUsernames() {
        return Set.copyOf(factors.findEnabledUsernames());
    }

    public int recoveryCodesLeft(Username username) {
        return factors.countRecoveryCodes(username);
    }

    /** A new secret for the authenticator application; the login does not ask for a code until {@link #enable}. */
    public String prepare(Username username) {
        if (isEnabled(username)) {
            throw new DomainException(ErrorCode.SECOND_FACTOR_ACTIVE, "The user already has a second factor");
        }
        String secret = Totp.newSecret(random);
        factors.save(new SecondFactor(username, secret, false, 0));
        return secret;
    }

    /** @return the recovery codes, readable only now: their hashes are stored */
    public List<String> enable(Username username, String code) {
        SecondFactor factor = factors.find(username).orElseThrow(SecondFactorUseCases::wrong);
        if (factor.enabled()) {
            throw new DomainException(ErrorCode.SECOND_FACTOR_ACTIVE, "The user already has a second factor");
        }
        long step = Totp.matchingStep(factor.secret(), normal(code), clock.instant())
                .orElseThrow(SecondFactorUseCases::wrong);
        factors.save(new SecondFactor(username, factor.secret(), true, step));
        List<String> codes = Stream.generate(() -> Totp.newSecret(random).substring(0, RECOVERY_LENGTH))
                .limit(RECOVERY_CODES).toList();
        factors.replaceRecoveryCodes(username, codes.stream().map(SecondFactorUseCases::hash).toList());
        return codes.stream().map(c -> String.join("-", c.split("(?<=\\G.{4})"))).toList();
    }

    /** Uses a code of the application or a recovery code: neither is accepted twice. */
    public boolean use(Username username, String code) {
        SecondFactor factor = factors.find(username).filter(SecondFactor::enabled).orElse(null);
        if (factor == null) {
            return false;
        }
        String given = normal(code);
        if (given.length() == RECOVERY_LENGTH) {
            return factors.useRecoveryCode(username, hash(given));
        }
        OptionalLong step = Totp.matchingStep(factor.secret(), given, clock.instant());
        return step.isPresent() && factors.useStep(username, step.getAsLong());
    }

    public void disable(Username username) {
        factors.delete(username);
    }

    public static DomainException wrong() {
        return new DomainException(ErrorCode.SECOND_FACTOR_WRONG, "The code is wrong, too old or already used");
    }

    /** People type the spaces and dashes they see. */
    private static String normal(String code) {
        return code == null ? "" : code.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
    }

    /** Recovery codes hold 80 random bits: a plain digest cannot be reversed by guessing. */
    private static String hash(String code) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(code.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
