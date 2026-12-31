package io.lexora.infrastructure.persistence.user;

import io.lexora.domain.user.SecondFactor;
import io.lexora.domain.user.SecondFactorRepository;
import io.lexora.domain.user.Username;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Repository
class SecondFactorRepositoryAdapter implements SecondFactorRepository {

    private final SecondFactorJpaRepository factors;
    private final RecoveryCodeJpaRepository codes;

    SecondFactorRepositoryAdapter(SecondFactorJpaRepository factors, RecoveryCodeJpaRepository codes) {
        this.factors = factors;
        this.codes = codes;
    }

    @Override
    public Optional<SecondFactor> find(Username username) {
        return factors.findById(key(username)).map(e -> new SecondFactor(username, e.secret, e.enabled, e.lastStep));
    }

    @Override
    public List<String> findEnabledUsernames() {
        return factors.findEnabledUsernames();
    }

    @Override
    public void save(SecondFactor factor) {
        SecondFactorEntity e = factors.findById(key(factor.username())).orElseGet(SecondFactorEntity::new);
        e.username = key(factor.username());
        e.secret = factor.secret();
        e.enabled = factor.enabled();
        e.lastStep = factor.lastStep();
        factors.saveAndFlush(e);
    }

    @Override
    public boolean useStep(Username username, long step) {
        return factors.useStep(key(username), step) == 1;
    }

    @Override
    public void replaceRecoveryCodes(Username username, Collection<String> hashes) {
        codes.deleteAllOf(key(username));
        codes.saveAllAndFlush(hashes.stream().map(hash -> {
            RecoveryCodeEntity e = new RecoveryCodeEntity();
            e.username = key(username);
            e.hash = hash;
            return e;
        }).toList());
    }

    @Override
    public boolean useRecoveryCode(Username username, String hash) {
        return codes.deleteCode(key(username), hash) == 1;
    }

    @Override
    public int countRecoveryCodes(Username username) {
        return codes.countByUsername(key(username));
    }

    @Override
    public void delete(Username username) {
        codes.deleteAllOf(key(username));
        factors.deleteOf(key(username));
    }

    /** Lower case: a name typed in another case must not pass for a user without a second factor. */
    private static String key(Username username) {
        return username.value().toLowerCase(Locale.ROOT);
    }
}
