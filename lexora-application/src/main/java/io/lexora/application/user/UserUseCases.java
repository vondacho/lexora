package io.lexora.application.user;

import io.lexora.application.common.Ids;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.shared.Strings;
import io.lexora.domain.user.Grant;
import io.lexora.domain.user.GrantCatalog;
import io.lexora.domain.user.GrantRepository;
import io.lexora.domain.user.PasswordPolicy;
import io.lexora.domain.user.SecondFactorRepository;
import io.lexora.domain.user.User;
import io.lexora.domain.user.UserRepository;
import io.lexora.domain.user.Username;
import jakarta.transaction.Transactional;

import java.util.List;

/** Administrating users and their grants. */
@Transactional
public class UserUseCases {

    private static final Grant USER_ADMINISTRATION = Grant.of(GrantCatalog.ADMIN, "users");

    private final UserRepository users;
    private final GrantRepository grants;
    private final PasswordHasher passwordHasher;
    private final SecondFactorRepository secondFactors;

    public UserUseCases(UserRepository users, GrantRepository grants, PasswordHasher passwordHasher,
                        SecondFactorRepository secondFactors) {
        this.users = users;
        this.grants = grants;
        this.passwordHasher = passwordHasher;
        this.secondFactors = secondFactors;
    }

    public UserAccount createUser(Username username, String password, String firstName, String lastName,
                                  String shortcut) {
        if (users.findByUsername(username).isPresent()) {
            throw new DomainException(ErrorCode.USER_EXISTS, "User " + username.value() + " already exists")
                    .with("username", username.value());
        }
        PasswordPolicy.check(password);
        User user = users.save(User.register(username, passwordHasher.hash(password), firstName, lastName, shortcut));
        return new UserAccount(user, grants.findByUser(username));
    }

    /** @param newPassword null or blank to keep the current password */
    public UserAccount updateUser(Username username, String newPassword, String firstName, String lastName,
                                  String shortcut) {
        User user = load(username);
        user.updateProfile(firstName, lastName, shortcut);
        if (!Strings.isBlank(newPassword)) {
            PasswordPolicy.check(newPassword);
            user.changePasswordHash(passwordHasher.hash(newPassword));
        }
        return new UserAccount(users.save(user), grants.findByUser(username));
    }

    /** The user's own password; the caller has checked the current one. */
    public void changeOwnPassword(Username username, String newPassword) {
        PasswordPolicy.check(newPassword);
        User user = load(username);
        user.changePasswordHash(passwordHasher.hash(newPassword));
        users.save(user);
    }

    /** @param acting the user asking: they may not delete themselves */
    public void deleteUser(Username acting, Username username) {
        if (same(acting, username)) {
            throw ownAccess(username, "delete their own account");
        }
        load(username);
        grants.removeAll(username);
        secondFactors.delete(username);
        users.delete(username);
    }

    public UserAccount getUser(Username username) {
        return new UserAccount(load(username), grants.findByUser(username));
    }

    public List<User> listUsers() {
        return users.findAll();
    }

    /** The user has not logged in since the PHP application: their password is still stored as a weak MD5 hash. */
    public boolean hasOutdatedPassword(User user) {
        return passwordHasher.isOutdated(user.passwordHash());
    }

    public List<Grant> grantCatalog() {
        return GrantCatalog.ALL;
    }

    public UserAccount grant(Username username, Grant grant) {
        load(username);
        if (!GrantCatalog.contains(grant)) {
            throw new DomainException(ErrorCode.UNKNOWN_GRANT, "Unknown grant " + grant.authority())
                    .with("grant", grant.authority());
        }
        if (!grants.findByUser(username).contains(grant)) {
            grants.add(username, grant);
        }
        return getUser(username);
    }

    /** @param acting the user asking: they may not remove their own user administration */
    public UserAccount revoke(Username acting, Username username, Grant grant) {
        if (same(acting, username) && grant.equals(USER_ADMINISTRATION)) {
            throw ownAccess(username, "remove their own user administration");
        }
        load(username);
        grants.remove(username, grant);
        return getUser(username);
    }

    public UserAccount grantAll(Username username) {
        load(username);
        var current = grants.findByUser(username);
        GrantCatalog.ALL.stream().filter(g -> !current.contains(g)).forEach(g -> grants.add(username, g));
        return getUser(username);
    }

    /** @param acting the user asking: they may not remove their own user administration */
    public UserAccount revokeAll(Username acting, Username username) {
        if (same(acting, username)) {
            throw ownAccess(username, "remove their own user administration");
        }
        load(username);
        grants.removeAll(username);
        return getUser(username);
    }

    /** User names are compared as MySQL does, without case. */
    private static boolean same(Username a, Username b) {
        return a.value().equalsIgnoreCase(b.value());
    }

    /** Keeps at least the administrator who is acting: nobody locks themselves out of the user administration. */
    private static DomainException ownAccess(Username username, String what) {
        return new DomainException(ErrorCode.OWN_ACCESS, "An administrator may not " + what)
                .with("username", username.value());
    }

    private User load(Username username) {
        return Ids.require(users.findByUsername(username), "User", username.value());
    }
}
