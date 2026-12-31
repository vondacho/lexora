package io.lexora.domain.user;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Second factors and their recovery codes; user names are compared without case. */
public interface SecondFactorRepository {

    Optional<SecondFactor> find(Username username);

    /** The names, in lower case, of the users who log in with a second factor. */
    List<String> findEnabledUsernames();

    void save(SecondFactor factor);

    /** Records the step of a code; false when it, or a later one, has already been used. */
    boolean useStep(Username username, long step);

    void replaceRecoveryCodes(Username username, Collection<String> hashes);

    /** Removes a recovery code; false when there is no such code (any more). */
    boolean useRecoveryCode(Username username, String hash);

    int countRecoveryCodes(Username username);

    /** Removes the second factor and its recovery codes. */
    void delete(Username username);
}
