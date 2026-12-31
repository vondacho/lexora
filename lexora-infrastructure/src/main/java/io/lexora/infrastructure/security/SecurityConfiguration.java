package io.lexora.infrastructure.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import io.lexora.infrastructure.security.token.TokenAuthenticationConverter;
import io.lexora.infrastructure.security.token.TokenService;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.WebAuthenticationDetails;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.header.writers.ContentSecurityPolicyHeaderWriter;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Stateless authentication of the REST API: tokens for the web application, HTTP Basic for scripts.
 * Fine-grained access follows the legacy page grants
 * through {@code @PreAuthorize} on the controllers.
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class SecurityConfiguration {

    /**
     * What the pages may load: their own scripts only, so that a script slipped into some text does not run. Angular
     * writes the styles of its components in the page, hence the inline styles; the fonts are Google's.
     */
    static final String CONTENT_SECURITY_POLICY = String.join("; ",
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data: blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    /** The H2 web console of local runs (profile "h2") manages its own login and is displayed in frames. */
    @Bean
    @Order(1)
    @ConditionalOnBooleanProperty("spring.h2.console.enabled")
    SecurityFilterChain h2ConsoleSecurity(HttpSecurity http,
                                          @Value("${spring.h2.console.path:/h2-console}") String path) throws Exception {
        http
                .securityMatcher(path + "/**")
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                .authorizeHttpRequests(requests -> requests.anyRequest().permitAll());
        return http.build();
    }

    /**
     * Stateless: the web application sends a token ({@code Authorization: Bearer}, see TokenService); scripts may
     * send HTTP Basic credentials while {@code lexora.security.basic-auth} is on. No cookie is used, so there is no
     * CSRF to guard against.
     */
    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, SecurityProperties properties, TokenService tokens,
                                    UserDetailsService users, LoginGuard guard) throws Exception {
        ProblemEntryPoint entryPoint = new ProblemEntryPoint(properties.basicAuth());
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .oauth2ResourceServer(server -> server
                        .jwt(jwt -> jwt.decoder(tokens.decoder())
                                .jwtAuthenticationConverter(new TokenAuthenticationConverter(users)))
                        .authenticationEntryPoint(entryPoint))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint))
                // besides Spring Security's defaults (nosniff, HSTS over HTTPS, no caching of the API): links to other
                // sites do not reveal the screen they were on, whatever proxy serves the application
                .headers(headers -> headers.referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.SAME_ORIGIN))
                        // the API reference runs an inline script
                        .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(
                                new NegatedRequestMatcher(new OrRequestMatcher(
                                        PathPatternRequestMatcher.pathPattern("/scalar"),
                                        PathPatternRequestMatcher.pathPattern("/scalar/**"))),
                                new ContentSecurityPolicyHeaderWriter(CONTENT_SECURITY_POLICY))));
        if (properties.basicAuth()) {
            // not http.httpBasic(): its filter would check passwords without the limit on failed attempts
            http.addFilterAt(new BasicAuthenticationFilter(
                    credentials -> guard.authenticateBasic(credentials,
                            ((WebAuthenticationDetails) credentials.getDetails()).getRemoteAddress()),
                    entryPoint), BasicAuthenticationFilter.class);
        }
        http
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers("/actuator/health/**", "/openapi/**", "/scalar", "/scalar/**").permitAll()
                        // the brand is shown by the login page
                        .requestMatchers(HttpMethod.GET, "/api/branding", "/api/branding/**").permitAll()
                        .requestMatchers("/api/**", "/actuator/**").authenticated()
                        // everything else is the front end's files and screens (FrontendConfiguration): its data
                        // comes from the API above, so the files themselves hold nothing to protect
                        .requestMatchers(HttpMethod.GET, "/**").permitAll()
                        .anyRequest().denyAll());
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder(SecurityProperties properties) {
        return new LegacyAwarePasswordEncoder(properties.legacyPasswordHashing());
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(SecurityProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(properties.allowedOrigins());
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        // X-Requested-With: the frontend asks for a plain 401, without the browser's Basic login popup
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With"));
        cors.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);
        return source;
    }
}
