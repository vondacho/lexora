package io.lexora.infrastructure.security.token;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/**
 * Turns a valid token into the user's authentication, with the grants read now from the database: a deleted user,
 * or a password changed since the login, ends the session.
 */
public class TokenAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final UserDetailsService users;

    public TokenAuthenticationConverter(UserDetailsService users) {
        this.users = users;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        UserDetails user;
        try {
            user = users.loadUserByUsername(jwt.getSubject());
        } catch (UsernameNotFoundException e) {
            throw new InvalidBearerTokenException("Unknown user");
        }
        if (!TokenService.samePassword(jwt, user.getPassword())) {
            throw new InvalidBearerTokenException("The password changed since the login");
        }
        return new JwtAuthenticationToken(jwt, user.getAuthorities(), user.getUsername());
    }
}
