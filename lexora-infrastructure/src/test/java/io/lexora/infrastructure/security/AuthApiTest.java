package io.lexora.infrastructure.security;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Login with tokens: one hour without activity, eight hours at most, refused after logout or a password change. */
class AuthApiTest {

    /** A clock the tests move forward. */
    static final class TestClock extends Clock {
        Instant now = Instant.parse("2026-10-27T08:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @TestConfiguration
    static class Clocks {
        @Bean
        @Primary
        TestClock testClock() {
            return new TestClock();
        }
    }

    @Nested
    @SpringBootTest
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    @Import(Clocks.class)
    @DirtiesContext
    @ExtendWith(OutputCaptureExtension.class)
    class Tokens {

        @Autowired
        MockMvc mvc;
        @Autowired
        TestClock clock;

        @BeforeEach
        void today() {
            clock.now = Instant.parse("2026-10-27T08:00:00Z").plus(Duration.ofDays(clock.now.getEpochSecond() % 97));
        }

        String login(String user, String password) throws Exception {
            String body = mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content("{\"username\": \"" + user + "\", \"password\": \"" + password + "\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.username").value(user))
                    .andReturn().getResponse().getContentAsString();
            return JsonPath.read(body, "$.token");
        }

        ResultActions me(String token) throws Exception {
            return mvc.perform(get("/api/me").header("Authorization", "Bearer " + token));
        }

        String refresh(String token) throws Exception {
            String body = mvc.perform(post("/api/auth/refresh").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            return JsonPath.read(body, "$.token");
        }

        @Test
        void a_token_opens_the_api_and_carries_no_password() throws Exception {
            String token = login("tester", "secret");
            me(token).andExpect(status().isOk()).andExpect(jsonPath("$.grants", hasItem("admin:users")));
            String payload = new String(java.util.Base64.getUrlDecoder().decode(token.split("\\.")[1]));
            org.assertj.core.api.Assertions.assertThat(payload).doesNotContain("secret").contains("\"sub\":\"tester\"");
        }

        @Test
        void wrong_credentials_and_too_many_attempts() throws Exception {
            for (int i = 0; i < 5; i++) {
                mvc.perform(post("/api/auth/login").contentType("application/json")
                                .content("{\"username\": \"reader\", \"password\": \"nope\"}"))
                        .andExpect(status().isUnauthorized())
                        .andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));
            }
            mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content("{\"username\": \"READER\", \"password\": \"secret\"}"))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().string("Retry-After", "300"))
                    .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"))
                    .andExpect(jsonPath("$.params.retryAfterSeconds").value(300));
            clock.advance(Duration.ofMinutes(6));
            login("reader", "secret");
        }

        @Test
        void basic_credentials_share_the_limit_on_failed_attempts() throws Exception {
            for (int i = 0; i < 5; i++) {
                mvc.perform(get("/api/me").with(httpBasic("reader", "nope")))
                        .andExpect(status().isUnauthorized())
                        .andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));
            }
            mvc.perform(get("/api/me").with(httpBasic("READER", "secret")))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().string("Retry-After", "300"))
                    .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"))
                    .andExpect(jsonPath("$.params.retryAfterSeconds").value(300));
            mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content("{\"username\": \"reader\", \"password\": \"secret\"}"))
                    .andExpect(status().isTooManyRequests());
            clock.advance(Duration.ofMinutes(6));
            mvc.perform(get("/api/me").with(httpBasic("reader", "secret"))).andExpect(status().isOk());
        }

        @Test
        void the_session_ends_after_an_hour_without_activity() throws Exception {
            String token = login("tester", "secret");
            clock.advance(Duration.ofMinutes(59));
            token = refresh(token);
            clock.advance(Duration.ofMinutes(59));
            me(token).andExpect(status().isOk());
            clock.advance(Duration.ofMinutes(2));
            me(token).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_ENDED"));
        }

        @Test
        void renewals_never_go_beyond_eight_hours() throws Exception {
            String token = login("tester", "secret");
            for (int i = 0; i < 7; i++) {
                clock.advance(Duration.ofMinutes(55));
                token = refresh(token);
            }
            clock.advance(Duration.ofMinutes(50)); // 7 h 15
            String body = mvc.perform(post("/api/auth/refresh").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            Instant expires = Instant.parse(JsonPath.read(body, "$.expiresAt"));
            Instant ends = Instant.parse(JsonPath.read(body, "$.sessionEndsAt"));
            org.assertj.core.api.Assertions.assertThat(expires).isEqualTo(ends);
            clock.advance(Duration.ofMinutes(46)); // 8 h 01
            me(JsonPath.read(body, "$.token")).andExpect(status().isUnauthorized());
        }

        @Test
        void logout_ends_every_token_of_the_session() throws Exception {
            String first = login("tester", "secret");
            String second = refresh(first);
            String other = login("tester", "secret");
            mvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + second))
                    .andExpect(status().isNoContent());
            me(first).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_ENDED"));
            me(second).andExpect(status().isUnauthorized());
            me(other).andExpect(status().isOk());
        }

        @Test
        void a_password_change_or_a_deleted_user_ends_the_sessions() throws Exception {
            mvc.perform(post("/api/users").with(httpBasic("tester", "secret")).contentType("application/json")
                    .content("""
                            {"username": "tokenuser", "password": "first-password", "shortcut": "tu"}"""))
                    .andExpect(status().isCreated());
            String token = login("tokenuser", "first-password");
            me(token).andExpect(status().isOk());
            mvc.perform(put("/api/users/tokenuser").with(httpBasic("tester", "secret")).contentType("application/json")
                    .content("{\"password\": \"second-password\"}")).andExpect(status().isOk());
            me(token).andExpect(status().isUnauthorized());
            String again = login("tokenuser", "second-password");
            mvc.perform(delete("/api/users/tokenuser").with(httpBasic("tester", "secret")))
                    .andExpect(status().isNoContent());
            me(again).andExpect(status().isUnauthorized());
        }

        @Test
        void a_user_changes_their_own_password() throws Exception {
            mvc.perform(post("/api/users").with(httpBasic("tester", "secret")).contentType("application/json")
                    .content("""
                            {"username": "ownpw", "password": "first-password", "shortcut": "op"}"""))
                    .andExpect(status().isCreated());
            String token = login("ownpw", "first-password");
            change(token, "wrong", "second-password").andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("WRONG_PASSWORD"));
            change(token, "first-password", "short").andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("PASSWORD_TOO_SHORT"));
            me(token).andExpect(status().isOk());
            String body = change(token, "first-password", "second-password").andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            me(token).andExpect(status().isUnauthorized());
            me(JsonPath.read(body, "$.token")).andExpect(status().isOk());
            String again = login("ownpw", "second-password");
            for (int i = 0; i < 5; i++) {
                change(again, "wrong", "third-password").andExpect(status().isUnprocessableContent());
            }
            change(again, "second-password", "third-password").andExpect(status().isTooManyRequests());
            mvc.perform(put("/api/auth/password").contentType("application/json").content("{}"))
                    .andExpect(status().isUnauthorized());
        }

        ResultActions change(String token, String current, String next) throws Exception {
            return mvc.perform(put("/api/auth/password").header("Authorization", "Bearer " + token)
                    .contentType("application/json")
                    .content("{\"currentPassword\": \"" + current + "\", \"newPassword\": \"" + next + "\"}"));
        }

        @Test
        void many_failures_from_one_address_pause_it_whatever_the_names() throws Exception {
            for (int i = 0; i < 30; i++) {
                loginFrom("203.0.113.7", "nobody" + i, "nope").andExpect(status().isUnauthorized());
            }
            loginFrom("203.0.113.7", "tester", "secret").andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
            loginFrom("203.0.113.8", "tester", "secret").andExpect(status().isOk());
            clock.advance(Duration.ofMinutes(6));
            loginFrom("203.0.113.7", "tester", "secret").andExpect(status().isOk());
        }

        ResultActions loginFrom(String address, String user, String password) throws Exception {
            return mvc.perform(post("/api/auth/login").with(request -> {
                request.setRemoteAddr(address);
                return request;
            }).contentType("application/json")
                    .content("{\"username\": \"" + user + "\", \"password\": \"" + password + "\"}"));
        }

        @Test
        void logs_the_logins_but_no_unknown_name(CapturedOutput output) throws Exception {
            login("tester", "secret");
            loginFrom("203.0.113.9", "tester", "nope");
            loginFrom("203.0.113.9", "MyPassw0rd", "nope");
            org.assertj.core.api.Assertions.assertThat(output.getAll())
                    .contains("Login: user tester from 127.0.0.1")
                    .contains("Login failed: user tester from 203.0.113.9")
                    .contains("Login failed: unknown user name from 203.0.113.9")
                    .doesNotContain("MyPassw0rd");
        }

        @Test
        void pages_run_only_their_own_scripts() throws Exception {
            mvc.perform(get("/")).andExpect(header().string("Content-Security-Policy",
                    org.hamcrest.Matchers.containsString("script-src 'self';")));
            mvc.perform(get("/scalar")).andExpect(header().doesNotExist("Content-Security-Policy"));
        }

        @Test
        void basic_stays_accepted_by_default_and_401s_carry_a_code() throws Exception {
            mvc.perform(get("/api/me").with(httpBasic("tester", "secret"))).andExpect(status().isOk());
            mvc.perform(get("/api/me").with(httpBasic("tester", "wrong")))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));
            mvc.perform(get("/api/me").header("X-Requested-With", "XMLHttpRequest"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().string("WWW-Authenticate", "Bearer"))
                    .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
            me("not-a-token").andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_ENDED"));
        }
    }

    @Nested
    @SpringBootTest(properties = {"lexora.security.basic-auth=false", "lexora.security.allowed-origins=",
            "lexora.security.legacy-password-hashing=false"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class WithoutBasic {

        @Autowired
        MockMvc mvc;

        @Test
        void shows_who_still_has_a_password_of_the_php_application() throws Exception {
            String body = mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content("{\"username\": \"tester\", \"password\": \"secret\"}"))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            // the login has just replaced the hash of tester
            mvc.perform(get("/api/users").header("Authorization", "Bearer " + JsonPath.read(body, "$.token")))
                    .andExpect(jsonPath("$[?(@.username == 'tester')].outdatedPassword").value(false))
                    .andExpect(jsonPath("$[?(@.username == 'reader')].outdatedPassword").value(true));
        }

        @Test
        void no_other_site_may_call_the_api_when_no_origin_is_allowed() throws Exception {
            mvc.perform(get("/api/branding").header("Origin", "http://localhost:4200")).andExpect(status().isForbidden());
            mvc.perform(get("/api/branding").header("Origin", "http://localhost")).andExpect(status().isOk());
        }

        @Test
        void basic_credentials_are_refused() throws Exception {
            mvc.perform(get("/api/me").with(httpBasic("tester", "secret"))).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content("{\"username\": \"tester\", \"password\": \"secret\"}"))
                    .andExpect(status().isOk());
        }
    }
}
