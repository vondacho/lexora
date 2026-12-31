package io.lexora.domain.user;

import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.shared.Strings;

import java.nio.charset.StandardCharsets;

/** What a new password must be. Passwords chosen before, also in the PHP application, stay valid until changed. */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 12;
    /** bcrypt reads no more. */
    static final int MAX_BYTES = 72;

    private PasswordPolicy() {
    }

    public static void check(String password) {
        Strings.requireNotBlank(password, "Password");
        if (password.codePointCount(0, password.length()) < MIN_LENGTH) {
            throw new DomainException(ErrorCode.PASSWORD_TOO_SHORT,
                    "A password has at least " + MIN_LENGTH + " characters").with("min", MIN_LENGTH);
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new DomainException(ErrorCode.FIELD_TOO_LONG, "Password must not exceed " + MAX_BYTES + " bytes")
                    .with("field", "Password").with("max", MAX_BYTES);
        }
    }
}
