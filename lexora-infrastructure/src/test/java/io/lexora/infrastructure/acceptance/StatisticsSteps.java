package io.lexora.infrastructure.acceptance;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static io.lexora.infrastructure.acceptance.OfficeApi.amount;
import static org.assertj.core.api.Assertions.assertThat;

/** The statistics of the folders a user handles. */
public class StatisticsSteps {

    private final OfficeApi api;
    private final FolderSteps folders;
    private MockHttpServletResponse statistics;

    public StatisticsSteps(OfficeApi api, FolderSteps folders) {
        this.api = api;
        this.folders = folders;
    }

    @Given("a folder {string} handled by {string} with a session of {int} minutes at {amount} an hour on {date}")
    public void aFolderHandledByWithASession(String name, String handledBy, int minutes, BigDecimal rate, LocalDate date) {
        folders.aFolderHandledBy(name, handledBy);
        MockHttpServletResponse session = api.post("/api/folders/" + api.folderId() + "/honoraries", """
                {"date": "%s", "minutes": %d, "hourlyRate": %s}""".formatted(date, minutes, rate));
        assertThat(session.getStatus()).as(OfficeApi.body(session)).isEqualTo(201);
    }

    @When("the office asks for the statistics of {string} in {int}")
    public void theStatisticsOf(String username, int year) {
        statistics = api.get("/api/reports/user-statistics?username=" + username + "&from=" + year + "-01-01&to=" + year + "-12-31");
    }

    @Then("they cover {int} folder(s), {string}, with {amount} of sessions")
    public void theyCover(int count, String name, BigDecimal sessions) {
        assertThat(statistics.getStatus()).as(OfficeApi.body(statistics)).isEqualTo(200);
        assertThat(OfficeApi.<List<String>>read(statistics, "$.folders[*].name")).hasSize(count).contains(name);
        assertThat(amount(statistics, "$.honorariesTotal")).isEqualByComparingTo(sessions);
    }

    @Then("there are no statistics for the unknown user {string}")
    public void noStatisticsFor(String username) {
        assertThat(api.get("/api/reports/user-statistics?username=" + username + "&from=2024-01-01&to=2024-12-31").getStatus()).isEqualTo(404);
    }
}
