package io.lexora.infrastructure.acceptance;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import java.math.BigDecimal;
import java.util.List;

import static io.lexora.infrastructure.acceptance.OfficeApi.amount;
import static io.lexora.infrastructure.acceptance.OfficeApi.id;
import static org.assertj.core.api.Assertions.assertThat;

public class FolderSteps {

    private final OfficeApi api;

    public FolderSteps(OfficeApi api) {
        this.api = api;
    }

    @Given("a folder {string} with the client {client}")
    public void aFolderWithTheClient(String name, String client) {
        String[] names = client.split(" ", 2);
        MockHttpServletResponse opened = api.post("/api/folders", """
                {"folder": {"type": "INVOICING", "openingDate": "2026-01-10", "name": "%s"},
                 "firstCustomer": {"firstName": "%s", "lastName": "%s"}}""".formatted(name, names[0], names[1]));
        assertThat(opened.getStatus()).as(OfficeApi.body(opened)).isEqualTo(201);
        api.folderId(id(opened, "$.folder.id"));
        api.client(client, id(opened, "$.firstCustomer.id"));
    }

    @Given("the folder has a second client {client}")
    public void aSecondClient(String client) {
        String[] names = client.split(" ", 2);
        MockHttpServletResponse added = api.post("/api/folders/" + api.folderId() + "/customers", """
                {"firstName": "%s", "lastName": "%s"}""".formatted(names[0], names[1]));
        assertThat(added.getStatus()).as(OfficeApi.body(added)).isEqualTo(201);
        api.client(client, id(added, "$.id"));
    }

    @When("the office removes the client {client}")
    public void theOfficeRemovesTheClient(String client) {
        api.delete("/api/customers/" + api.client(client));
    }

    @Then("the folder has {int} client(s)")
    public void theFolderHasClients(int count) {
        assertThat(OfficeApi.<List<?>>read(api.get("/api/folders/" + api.folderId() + "/customers"), "$")).hasSize(count);
    }

    @Given("a folder {string} handled by {string}")
    public void aFolderHandledBy(String name, String handledBy) {
        MockHttpServletResponse opened = api.post("/api/folders", """
                {"folder": {"type": "INVOICING", "name": "%s", "handledBy": "%s"}}""".formatted(name, handledBy));
        assertThat(opened.getStatus()).as(OfficeApi.body(opened)).isEqualTo(201);
        api.folderId(id(opened, "$.folder.id"));
    }

    @Then("the folder has {amount} to invoice")
    public void theFolderHasToInvoice(BigDecimal expected) {
        MockHttpServletResponse draft = api.get("/api/folders/" + api.folderId() + "/advance-request-draft");
        assertThat(amount(draft, "$.openHonorariesSum")).isEqualByComparingTo(expected);
    }

    @When("the office deletes the folder")
    public void theOfficeDeletesTheFolder() {
        assertThat(api.delete("/api/folders/" + api.folderId()).getStatus()).isEqualTo(204);
    }

    @Then("the folder, its client, its invoice and its request no longer exist")
    public void everythingIsGone() {
        assertThat(api.get("/api/folders/" + api.folderId()).getStatus()).isEqualTo(404);
        for (long client : api.clientIds()) {
            assertThat(api.get("/api/customers/" + client).getStatus()).isEqualTo(404);
        }
        assertThat(api.get("/api/invoices/" + api.invoiceId()).getStatus()).isEqualTo(404);
        assertThat(api.get("/api/advance-requests/" + api.requestId()).getStatus()).isEqualTo(404);
    }
}
