package io.lexora.application.user;

/** Port hashing user passwords before they are stored. */
public interface PasswordHasher {

    String hash(String rawPassword);

    /** True for a weak hash of the PHP application, which the next login of the user replaces. */
    boolean isOutdated(String hash);
}
