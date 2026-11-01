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
import static io.lexora.infrastructure.acceptance.OfficeApi.read;
import static org.assertj.core.api.Assertions.assertThat;

/** Advance requests, advances, payments and receipts. */
public class PaymentSteps {

    private static final String REQUEST_DATE = "2026-04-01";
    private static final String PAYMENT_DATE = "2026-05-10";

    private final OfficeApi api;

    public PaymentSteps(OfficeApi api) {
        this.api = api;
    }

    @Given("the office requested a provision of {amount} from {client}")
    public void theOfficeRequestedAProvision(BigDecimal amount, String client) {
        MockHttpServletResponse request = api.post("/api/folders/" + api.folderId() + "/advance-requests", """
                {"date": "%s", "delayDays": 10, "amount": %s, "shares": [{"customerId": %d, "amount": %s}]}"""
                .formatted(REQUEST_DATE, amount, api.client(client), amount));
        assertThat(request.getStatus()).as(OfficeApi.body(request)).isEqualTo(201);
        api.requestId(id(request, "$.id"));
    }

    @Given("{client} paid an advance of {amount}")
    public void aSpontaneousAdvance(String client, BigDecimal amount) {
        receiveAdvance(client, amount, null);
    }

    @Given("{client} paid an advance of {amount} on {date}")
    public void aSpontaneousAdvanceOn(String client, BigDecimal amount, LocalDate date) {
        MockHttpServletResponse advance = api.post("/api/folders/" + api.folderId() + "/advances", """
                {"customerId": %d, "date": "%s", "amount": %s, "cash": true}""".formatted(api.client(client), date, amount));
        assertThat(advance.getStatus()).as(OfficeApi.body(advance)).isEqualTo(201);
    }

    @Given("{client} paid {amount} on the request")
    @When("{client} pays {amount} on the request")
    public void anAdvanceOnTheRequest(String client, BigDecimal amount) {
        receiveAdvance(client, amount, api.requestId());
    }

    private void receiveAdvance(String client, BigDecimal amount, Long requestId) {
        MockHttpServletResponse advance = api.post("/api/folders/" + api.folderId() + "/advances", """
                {%s"customerId": %d, "date": "%s", "amount": %s, "cash": true}"""
                .formatted(requestId == null ? "" : "\"requestId\": " + requestId + ", ", api.client(client), REQUEST_DATE, amount));
        assertThat(advance.getStatus()).as(OfficeApi.body(advance)).isEqualTo(201);
    }

    @Given("{client} paid {amount} on the invoice")
    public void aPaymentOfTheInvoice(String client, BigDecimal amount) {
        MockHttpServletResponse payment = api.post("/api/invoices/" + api.invoiceId() + "/payments", """
                {"customerId": %d, "date": "%s", "amount": %s, "cash": true}"""
                .formatted(api.client(client), PAYMENT_DATE, amount));
        assertThat(payment.getStatus()).as(OfficeApi.body(payment)).isEqualTo(201);
    }

    @When("{client} pays {amount} on the invoice and {amount} on the request")
    public void oneReceipt(String client, BigDecimal onInvoice, BigDecimal onRequest) {
        MockHttpServletResponse receipt = api.post("/api/folders/" + api.folderId() + "/customers/" + api.client(client) + "/receipts", """
                {"invoices": [{"documentId": %d, "date": "%s", "amount": %s}],
                 "requests": [{"documentId": %d, "date": "%s", "amount": %s}]}"""
                .formatted(api.invoiceId(), PAYMENT_DATE, onInvoice, api.requestId(), PAYMENT_DATE, onRequest));
        assertThat(receipt.getStatus()).as(OfficeApi.body(receipt)).isEqualTo(200);
    }

    @Then("{client} still owes {amount} on the request")
    public void stillOwesOnTheRequest(String client, BigDecimal remaining) {
        MockHttpServletResponse statement = api.get("/api/folders/" + api.folderId() + "/customers/" + api.client(client) + "/statement");
        List<Object> owed = read(statement, "$.requests[?(@.documentId == " + api.requestId() + ")].remaining");
        assertThat(owed).hasSize(1);
        assertThat(new BigDecimal(owed.getFirst().toString())).isEqualByComparingTo(remaining);
    }

    @Then("the request is paid")
    public void theRequestIsPaid() {
        assertThat(OfficeApi.<Boolean>read(api.get("/api/advance-requests/" + api.requestId()), "$.paid")).isTrue();
    }

    @Then("the request is paid on {date}")
    public void theRequestIsPaidOn(LocalDate date) {
        MockHttpServletResponse request = api.get("/api/advance-requests/" + api.requestId());
        assertThat(OfficeApi.<Boolean>read(request, "$.paid")).isTrue();
        assertThat(OfficeApi.<String>read(request, "$.paidOn")).isEqualTo(date.toString());
    }

    @Then("the request is among the open requests")
    public void amongTheOpenRequests() {
        assertThat(requestIds("open")).contains(api.requestId().intValue());
    }

    @Then("the request is no longer among the open requests")
    public void noLongerAmongTheOpenRequests() {
        assertThat(requestIds("open")).doesNotContain(api.requestId().intValue());
    }

    @Then("the request is among the paid requests")
    public void amongThePaidRequests() {
        assertThat(requestIds("paid")).contains(api.requestId().intValue());
    }

    private List<Integer> requestIds(String status) {
        return read(api.get("/api/advance-requests?status=" + status), "$[*].id");
    }

    @When("the office settles the request on {date}")
    public void theOfficeSettlesTheRequest(LocalDate date) {
        MockHttpServletResponse settled = api.post("/api/advance-requests/" + api.requestId() + "/settlement", """
                {"date": "%s"}""".formatted(date));
        assertThat(settled.getStatus()).as(OfficeApi.body(settled)).isEqualTo(200);
    }

    @When("the office reopens the request")
    public void theOfficeReopensTheRequest() {
        MockHttpServletResponse reopened = api.delete("/api/advance-requests/" + api.requestId() + "/settlement");
        assertThat(reopened.getStatus()).as(OfficeApi.body(reopened)).isEqualTo(200);
        assertThat(amount(reopened, "$.remainingSum")).isPositive();
    }
}
