package io.lexora.infrastructure.web.admin;

import io.lexora.application.user.SecondFactorUseCases;
import io.lexora.application.user.UserAccount;
import io.lexora.application.user.UserUseCases;
import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import io.lexora.domain.user.Grant;
import io.lexora.domain.user.User;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.web.Json;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.UsersApi;
import io.lexora.infrastructure.web.api.model.CreateUserInputDto;
import io.lexora.infrastructure.web.api.model.GrantDto;
import io.lexora.infrastructure.web.api.model.UpdateUserInputDto;
import io.lexora.infrastructure.web.api.model.UserDto;
import io.lexora.infrastructure.web.api.model.UserSummaryDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Locale;
import java.util.Set;

@RestController
class UserController implements UsersApi {

    private static final Logger LOG = LoggerFactory.getLogger(UserController.class);

    private final UserUseCases users;
    private final SecondFactorUseCases secondFactors;

    UserController(UserUseCases users, SecondFactorUseCases secondFactors) {
        this.users = users;
        this.secondFactors = secondFactors;
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public UserDto getCurrentUser() {
        return toDto(users.getUser(acting()));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public List<UserSummaryDto> listUsers() {
        Set<String> withSecondFactor = secondFactors.enabledUsernames();
        return Json.map(users.listUsers(), u -> toSummary(u).outdatedPassword(users.hasOutdatedPassword(u))
                .secondFactor(withSecondFactor.contains(u.username().value().toLowerCase(Locale.ROOT))));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto createUser(CreateUserInputDto in) {
        return toDto(users.createUser(Username.of(in.getUsername()), in.getPassword(), in.getFirstName(),
                in.getLastName(), in.getShortcut()));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto getUser(String username) {
        return toDto(users.getUser(Username.of(username)));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto updateUser(String username, UpdateUserInputDto in) {
        return toDto(users.updateUser(Username.of(username), in.getPassword(), in.getFirstName(), in.getLastName(),
                in.getShortcut()));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public void deleteUser(String username) {
        users.deleteUser(acting(), Username.of(username));
    }

    /** For a user who has lost both their authenticator application and their recovery codes. */
    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public void resetSecondFactor(String username) {
        Username user = users.getUser(Username.of(username)).user().username();
        if (user.value().equalsIgnoreCase(acting().value())) {
            // their own takes the password and a code: an open session is not enough
            throw new DomainException(ErrorCode.OWN_ACCESS, "An administrator may not reset their own second factor")
                    .with("username", user.value());
        }
        secondFactors.disable(user);
        LOG.info("Second factor of user {} reset by {}", user.value(), acting().value());
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public List<GrantDto> listGrantCatalog() {
        return Json.map(users.grantCatalog(), g -> new GrantDto().module(g.module()).page(g.page()));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto grantAll(String username) {
        return toDto(users.grantAll(Username.of(username)));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto revokeAll(String username) {
        return toDto(users.revokeAll(acting(), Username.of(username)));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto grant(String username, String module, String page) {
        return toDto(users.grant(Username.of(username), Grant.of(module, page)));
    }

    @Override
    @PreAuthorize(Permissions.ADMIN_USERS)
    public UserDto revoke(String username, String module, String page) {
        return toDto(users.revoke(acting(), Username.of(username), Grant.of(module, page)));
    }

    private static Username acting() {
        return Username.of(SecurityContextHolder.getContext().getAuthentication().getName());
    }

    private static UserSummaryDto toSummary(User u) {
        return new UserSummaryDto().username(u.username().value()).firstName(u.firstName()).lastName(u.lastName())
                .shortcut(u.shortcut());
    }

    static UserDto toDto(UserAccount account) {
        User u = account.user();
        return new UserDto().username(u.username().value()).firstName(u.firstName()).lastName(u.lastName())
                .shortcut(u.shortcut()).grants(account.grants().stream().map(Grant::authority).sorted().toList());
    }
}
