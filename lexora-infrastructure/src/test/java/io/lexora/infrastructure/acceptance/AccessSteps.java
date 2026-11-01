package io.lexora.infrastructure.acceptance;

import io.cucumber.java.en.But;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.List;

import static io.lexora.infrastructure.acceptance.OfficeApi.read;
import static org.assertj.core.api.Assertions.assertThat;

/** Who may call the API, and how refusals are reported. */
public class AccessSteps {

    private final OfficeApi api;

    public AccessSteps(OfficeApi api) {
        this.api = api;
    }

    @When("someone calls the API as {string} with the password {string}")
    public void someoneCallsTheApiAs(String user, String password) {
        api.signedInAs(user, password);
        api.get("/api/folders");
    }

    @Then("the call is refused as unauthenticated")
    public void refusedAsUnauthenticated() {
        assertThat(api.last().getStatus()).isEqualTo(401);
    }

    @Then("the call is refused with the code {string}")
    public void refusedWithTheCode(String code) {
        assertThat(api.last().getStatus()).isEqualTo(403);
        assertThat(OfficeApi.<String>read(api.last(), "$.code")).isEqualTo(code);
    }

    @But("{string} can still see who they are, without any grant")
    public void canStillSeeWhoTheyAre(String user) {
        MockHttpServletResponse me = api.get("/api/me");
        assertThat(me.getStatus()).isEqualTo(200);
        assertThat(OfficeApi.<String>read(me, "$.username")).isEqualTo(user);
        assertThat(OfficeApi.<List<?>>read(me, "$.grants")).isEmpty();
    }

    @Then("it is refused because the session is invoiced")
    public void refusedBecauseInvoiced() {
        assertRefused("HONORARY_INVOICED");
    }

    @Then("it is refused because there is nothing to invoice")
    public void refusedBecauseNothingToInvoice() {
        assertRefused("NOTHING_TO_INVOICE");
    }

    @Then("it is refused because the client has a history")
    public void refusedBecauseOfHistory() {
        assertRefused("CUSTOMER_HAS_HISTORY");
    }

    @Then("it is refused because the period overlaps the one from {date} to {date}")
    public void refusedBecauseOfOverlap(java.time.LocalDate from, java.time.LocalDate to) {
        assertRefused("VAT_PERIOD_OVERLAP");
        assertThat(OfficeApi.<String>read(api.last(), "$.params.from")).isEqualTo(from.toString());
        assertThat(OfficeApi.<String>read(api.last(), "$.params.to")).isEqualTo(to.toString());
        // the detail stays in English; the web application translates the code
        assertThat(OfficeApi.<String>read(api.last(), "$.detail")).contains("periods cannot overlap");
    }

    private void assertRefused(String code) {
        assertThat(api.last().getStatus()).as(api.lastBody()).isEqualTo(422);
        assertThat(OfficeApi.<String>read(api.last(), "$.code")).isEqualTo(code);
    }
}
