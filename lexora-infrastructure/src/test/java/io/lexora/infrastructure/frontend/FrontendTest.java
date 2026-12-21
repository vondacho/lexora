package io.lexora.infrastructure.frontend;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** One jar serves the front end (here a test index.html) next to the API, which stays protected. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FrontendTest {

    @Autowired
    MockMvc mvc;

    @Test
    void serves_the_application_without_login() throws Exception {
        // Spring Boot's welcome page: forwarded to index.html (a browser receives the page itself)
        mvc.perform(get("/"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("index.html"));
        mvc.perform(get("/index.html"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-cache"));
    }

    @Test
    void responses_carry_the_security_headers() throws Exception {
        for (String path : new String[] {"/index.html", "/api/branding"}) {
            mvc.perform(get(path))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                    .andExpect(header().string("Referrer-Policy", "same-origin"));
        }
        // behind the proxy, which serves HTTPS (forwarded headers)
        mvc.perform(get("/index.html").secure(true))
                .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")));
    }

    @Test
    void a_screen_path_gets_the_application() throws Exception {
        for (String screen : new String[] {"/a-traiter", "/dossiers/2", "/utilisateurs"}) {
            mvc.perform(get(screen)).andExpect(status().isOk())
                    .andExpect(content().string(containsString("test front end")));
        }
    }

    @Test
    void a_missing_file_and_the_api_do_not_fall_back() throws Exception {
        mvc.perform(get("/chunk-MISSING.js")).andExpect(status().isNotFound());
        mvc.perform(get("/api/me").header("X-Requested-With", "XMLHttpRequest")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/nowhere").with(httpBasic("tester", "secret"))).andExpect(status().isNotFound());
        mvc.perform(get("/openapi/lexora_openapi_v1.yaml")).andExpect(status().isOk());
        // only GET reaches the files
        mvc.perform(post("/dossiers/2")).andExpect(status().isUnauthorized());
    }

    @Test
    void screens_are_told_apart_from_files() {
        assertThat(FrontendConfiguration.ScreenFallbackResolver.isScreen("dossiers/2")).isTrue();
        assertThat(FrontendConfiguration.ScreenFallbackResolver.isScreen("main-ABC.js")).isFalse();
        assertThat(FrontendConfiguration.ScreenFallbackResolver.isScreen("api/folders")).isFalse();
        assertThat(FrontendConfiguration.ScreenFallbackResolver.isScreen("actuator/env")).isFalse();
    }
}
