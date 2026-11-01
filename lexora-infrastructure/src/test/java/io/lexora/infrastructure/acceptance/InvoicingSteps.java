package io.lexora.infrastructure.acceptance;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static io.lexora.infrastructure.acceptance.OfficeApi.amount;
import static io.lexora.infrastructure.acceptance.OfficeApi.id;
import static org.assertj.core.api.Assertions.assertThat;

/** Sessions and invoices. */
public class InvoicingSteps {

    private static final String SESSION_DATE = "2026-05-01";
    private static final String INVOICE_DATE = "2026-05-02";

    private final OfficeApi api;
    private MockHttpServletResponse session;
    private MockHttpServletResponse invoice;

    public InvoicingSteps(OfficeApi api) {
        this.api = api;
    }

    @Given("a session of {int} minutes at {amount} an hour")
    public void aSession(int minutes, BigDecimal rate) {
        aSessionWithExpenses(minutes, rate, BigDecimal.ZERO);
    }

    @Given("a session of {int} minutes at {amount} an hour with {amount} of expenses")
    @When("the office records a session of {int} minutes at {amount} an hour with {amount} of expenses")
    public void aSessionWithExpenses(int minutes, BigDecimal rate, BigDecimal expenses) {
        String expenseList = expenses.signum() == 0 ? "[]" : """
                [{"amount": %s, "description": "Frais"}]""".formatted(expenses);
        session = api.post("/api/folders/" + api.folderId() + "/honoraries", """
                {"date": "%s", "description": "Séance", "minutes": %d, "hourlyRate": %s, "expenses": %s}"""
                .formatted(SESSION_DATE, minutes, rate, expenseList));
        assertThat(session.getStatus()).as(OfficeApi.body(session)).isEqualTo(201);
        api.sessionId(id(session, "$.id"));
    }

    @Then("the session amounts to {amount}")
    public void theSessionAmountsTo(BigDecimal expected) {
        assertThat(amount(session, "$.amount")).isEqualByComparingTo(expected);
    }

    @Given("the office issued an invoice")
    public void theOfficeIssuedAnInvoice() {
        issue("0", null);
        assertThat(invoice.getStatus()).as(OfficeApi.body(invoice)).isEqualTo(201);
    }

    @When("the office issues an invoice with {bigdecimal} % VAT")
    public void theOfficeIssuesAnInvoice(BigDecimal taxRate) {
        issue(taxRate.toPlainString(), null);
    }

    @When("the office issues an invoice with {bigdecimal} % VAT, shared {amount} by {client} and {amount} by {client}")
    public void theOfficeIssuesASharedInvoice(BigDecimal taxRate, BigDecimal first, String firstClient, BigDecimal second, String secondClient) {
        invoice = api.post("/api/folders/" + api.folderId() + "/invoices", """
                {"date": "%s", "delayDays": 30, "taxRatePercent": %s,
                 "shares": [{"customerId": %d, "amount": %s}, {"customerId": %d, "amount": %s}]}"""
                .formatted(INVOICE_DATE, taxRate.toPlainString(), api.client(firstClient), first, api.client(secondClient), second));
        assertThat(invoice.getStatus()).as(OfficeApi.body(invoice)).isEqualTo(201);
        api.invoiceId(id(invoice, "$.id"));
    }

    @Given("the office issued an invoice billed to {client}")
    public void theOfficeIssuedAnInvoiceBilledTo(String client) {
        invoice = api.post("/api/folders/" + api.folderId() + "/invoices", """
                {"date": "%s", "delayDays": 30, "shares": [{"customerId": %d, "amount": 200}]}""".formatted(INVOICE_DATE, api.client(client)));
        assertThat(invoice.getStatus()).as(OfficeApi.body(invoice)).isEqualTo(201);
        api.invoiceId(id(invoice, "$.id"));
    }

    @Then("{client}'s share is {amount}")
    public void theShareOf(String client, BigDecimal share) {
        List<Object> shares = OfficeApi.read(invoice, "$.shares[?(@.customerId == " + api.client(client) + ")].amount");
        assertThat(new BigDecimal(shares.getFirst().toString())).isEqualByComparingTo(share);
    }

    @Then("the invoice is due on {date}")
    public void theInvoiceIsDueOn(LocalDate date) {
        assertThat(OfficeApi.<String>read(invoice, "$.dueDate")).isEqualTo(date.toString());
    }

    @Then("the invoice is among the open debts")
    public void amongTheOpenDebts() {
        assertThat(OfficeApi.<List<Integer>>read(api.get("/api/debtors/overview"), "$.openInvoices[*].documentId"))
                .contains(api.invoiceId().intValue());
    }

    @When("{client} pays {amount} on the invoice")
    public void paysOnTheInvoice(String client, BigDecimal amount) {
        MockHttpServletResponse receipt = api.post("/api/folders/" + api.folderId() + "/customers/" + api.client(client) + "/receipts", """
                {"invoices": [{"documentId": %d, "date": "2026-05-15", "amount": %s}]}""".formatted(api.invoiceId(), amount));
        assertThat(receipt.getStatus()).as(OfficeApi.body(receipt)).isEqualTo(200);
    }

    @When("the office cancels that payment")
    public void theOfficeCancelsThatPayment() {
        long paymentId = id(api.get("/api/invoices/" + api.invoiceId()), "$.payments[0].id");
        MockHttpServletResponse cancelled = api.delete("/api/invoices/" + api.invoiceId() + "/payments/" + paymentId);
        assertThat(cancelled.getStatus()).as(OfficeApi.body(cancelled)).isEqualTo(200);
    }

    @Then("the invoice is not paid")
    public void theInvoiceIsNotPaid() {
        assertThat(OfficeApi.<Boolean>read(api.get("/api/invoices/" + api.invoiceId()), "$.paid")).isFalse();
    }

    @When("the office sends a reminder on {date}")
    public void theOfficeSendsAReminder(LocalDate date) {
        invoice = api.post("/api/invoices/" + api.invoiceId() + "/recalls", """
                {"date": "%s"}""".formatted(date));
        assertThat(invoice.getStatus()).as(OfficeApi.body(invoice)).isIn(200, 201);
    }

    @Then("the reminder is number {int} and claims {amount}")
    public void theReminderClaims(int degree, BigDecimal amount) {
        assertThat(OfficeApi.<Integer>read(invoice, "$.recalls[-1].degree")).isEqualTo(degree);
        assertThat(amount(invoice, "$.recalls[-1].amount")).isEqualByComparingTo(amount);
    }

    @When("the office issues an invoice with {bigdecimal} % VAT and a discount of {amount}")
    public void theOfficeIssuesAnInvoiceWithDiscount(BigDecimal taxRate, BigDecimal discount) {
        issue(taxRate.toPlainString(), discount);
    }

    private void issue(String taxRate, BigDecimal discount) {
        invoice = api.post("/api/folders/" + api.folderId() + "/invoices", """
                {"date": "%s", "delayDays": 30, "taxRatePercent": %s%s}"""
                .formatted(INVOICE_DATE, taxRate, discount == null ? "" : ", \"discount\": " + discount));
        if (invoice.getStatus() == 201) {
            api.invoiceId(id(invoice, "$.id"));
        }
    }

    @Then("the invoice bills {amount} of sessions and deducts {amount} of advances")
    public void theInvoiceBills(BigDecimal sessions, BigDecimal advances) {
        assertThat(amount(invoice, "$.honorariesSum")).isEqualByComparingTo(sessions);
        assertThat(amount(invoice, "$.advancedSum")).isEqualByComparingTo(advances);
    }

    @Then("the invoice has {amount} of VAT")
    public void theInvoiceHasVat(BigDecimal tax) {
        assertThat(amount(invoice, "$.tax")).isEqualByComparingTo(tax);
    }

    @Then("the invoice has a discount of {amount}")
    public void theInvoiceHasADiscount(BigDecimal discount) {
        assertThat(amount(invoice, "$.discount")).isEqualByComparingTo(discount);
    }

    @Then("the invoice amounts to {amount}")
    public void theInvoiceAmountsTo(BigDecimal total) {
        assertThat(amount(invoice, "$.amount")).isEqualByComparingTo(total);
    }

    @When("the office changes the session to {int} minutes")
    public void theOfficeChangesTheSession(int minutes) {
        api.put("/api/honoraries/" + api.sessionId(), """
                {"date": "%s", "description": "Séance", "minutes": %d, "hourlyRate": 200}""".formatted(SESSION_DATE, minutes));
    }

    @When("the office deletes the session")
    public void theOfficeDeletesTheSession() {
        api.delete("/api/honoraries/" + api.sessionId());
    }

    @When("the office deletes the invoice")
    public void theOfficeDeletesTheInvoice() {
        assertThat(api.delete("/api/invoices/" + api.invoiceId()).getStatus()).isEqualTo(204);
    }

    @Then("the invoice is paid")
    public void theInvoiceIsPaid() {
        assertThat(OfficeApi.<Boolean>read(api.get("/api/invoices/" + api.invoiceId()), "$.paid")).isTrue();
    }
}
