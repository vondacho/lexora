package io.lexora.infrastructure.acceptance;

import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

/** Payment slips registered for documents, and the lookup of a scanned reference. */
public class SlipSteps {

    private final OfficeApi api;
    private long ticketId;

    public SlipSteps(OfficeApi api) {
        this.api = api;
    }

    @When("the office registers the slip {string} for the invoice")
    public void theOfficeRegistersTheSlip(String reference) {
        long client = api.clientIds().iterator().next();
        MockHttpServletResponse slip = api.post("/api/folders/" + api.folderId() + "/tickets", """
                {"reference": "%s", "customerId": %d, "invoiceId": %d}""".formatted(reference, client, api.invoiceId()));
        assertThat(slip.getStatus()).as(OfficeApi.body(slip)).isEqualTo(201);
        ticketId = OfficeApi.id(slip, "$.id");
    }

    @Then("looking up {string} finds the invoice")
    public void lookingUpFindsTheInvoice(String reference) {
        assertThat(OfficeApi.id(api.get("/api/debtors/lookup?reference=" + reference), "$.invoiceId")).isEqualTo(api.invoiceId());
    }

    @Then("the slip is no longer linked to an invoice")
    public void theSlipIsNoLongerLinked() {
        assertThat(OfficeApi.<Object>read(api.get("/api/tickets/" + ticketId), "$.invoiceId")).isNull();
    }
}
