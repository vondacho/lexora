package io.lexora.infrastructure.web;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The hourly rate of each type of entry; each test leaves the settings as they were. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SettingsApiTest {

    @Autowired
    MockMvc mvc;

    @Test
    void interviews_and_correspondence_have_the_standard_rate_until_theirs_is_set() throws Exception {
        mvc.perform(get("/api/settings/invoicing").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.meetingHourlyRate").value(200))
                .andExpect(jsonPath("$.interviewHourlyRate").value(150))
                .andExpect(jsonPath("$.correspondenceHourlyRate").value(150))
                .andExpect(jsonPath("$.standardHourlyRate").value(150));
    }

    @Test
    void each_type_has_its_rate() throws Exception {
        mvc.perform(put("/api/settings/invoicing").with(httpBasic("tester", "secret"))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"meetingHourlyRate": 210, "interviewHourlyRate": 160, "correspondenceHourlyRate": 0,
                                 "standardHourlyRate": 140, "vatRatePercent": 8.1}"""))
                .andExpect(status().isOk());

        mvc.perform(get("/api/settings/invoicing").with(httpBasic("tester", "secret")))
                .andExpect(jsonPath("$.meetingHourlyRate").value(210))
                .andExpect(jsonPath("$.interviewHourlyRate").value(160))
                .andExpect(jsonPath("$.correspondenceHourlyRate").value(0))
                .andExpect(jsonPath("$.standardHourlyRate").value(140));
    }
}
