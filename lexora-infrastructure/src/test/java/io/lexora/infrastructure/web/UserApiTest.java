package io.lexora.infrastructure.web;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Users and their grants; an administrator cannot lock themselves out. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class UserApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    void manages_a_user_and_its_grants() throws Exception {
        mvc.perform(post("/api/users").with(httpBasic("tester", "secret")).contentType("application/json")
                        .content("""
                                {"username": "anna", "password": "s3cret-long-enough", "firstName": "Anna", "lastName": "Rossi", "shortcut": "ar"}"""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.grants").isEmpty());
        mvc.perform(put("/api/users/anna/grants/invoicing/folder_search").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.grants", hasItem("invoicing:folder_search")));
        mvc.perform(get("/api/folders?name=K").with(httpBasic("anna", "s3cret-long-enough"))).andExpect(status().isOk());
        mvc.perform(delete("/api/users/anna/grants/invoicing/folder_search").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.grants", not(hasItem("invoicing:folder_search"))));
        mvc.perform(delete("/api/users/anna").with(httpBasic("tester", "secret"))).andExpect(status().isNoContent());
        mvc.perform(get("/api/users/anna").with(httpBasic("tester", "secret"))).andExpect(status().isNotFound());
    }

    @Test
    void refuses_a_short_password() throws Exception {
        mvc.perform(post("/api/users").with(httpBasic("tester", "secret")).contentType("application/json")
                        .content("""
                                {"username": "anna", "password": "elevenchars", "shortcut": "ar"}"""))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("PASSWORD_TOO_SHORT"))
                .andExpect(jsonPath("$.params.min").value(12));
        mvc.perform(put("/api/users/tester").with(httpBasic("tester", "secret")).contentType("application/json")
                        .content("{\"password\": \"elevenchars\"}"))
                .andExpect(jsonPath("$.code").value("PASSWORD_TOO_SHORT"));
        mvc.perform(put("/api/users/tester").with(httpBasic("tester", "secret")).contentType("application/json")
                        .content("{\"password\": \"" + "é".repeat(37) + "\"}"))
                .andExpect(jsonPath("$.code").value("FIELD_TOO_LONG"));
    }

    @Test
    void an_administrator_cannot_lock_themselves_out() throws Exception {
        mvc.perform(delete("/api/users/tester").with(httpBasic("tester", "secret")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("OWN_ACCESS"));
        mvc.perform(delete("/api/users/TESTER/grants/admin/users").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.code").value("OWN_ACCESS"));
        mvc.perform(delete("/api/users/tester/grants").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.code").value("OWN_ACCESS"));
        // other grants of their own can go
        mvc.perform(delete("/api/users/tester/grants/invoicing/models").with(httpBasic("tester", "secret")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/me").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.grants", hasItem("admin:users")));
    }
}
