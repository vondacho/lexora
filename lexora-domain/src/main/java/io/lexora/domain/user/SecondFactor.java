package io.lexora.domain.user;

/**
 * The authenticator application of a user.
 *
 * @param secret   shared with the application, in base 32
 * @param enabled  false until a first code proves that the application holds the secret
 * @param lastStep the step of the last code used: neither it nor an older one is accepted again
 */
public record SecondFactor(Username username, String secret, boolean enabled, long lastStep) {
}
