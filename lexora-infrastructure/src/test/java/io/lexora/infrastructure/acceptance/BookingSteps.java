package io.lexora.infrastructure.acceptance;

import io.cucumber.java.After;
import io.cucumber.java.en.But;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.springframework.mock.web.MockHttpServletResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static io.lexora.infrastructure.acceptance.OfficeApi.amount;
import static io.lexora.infrastructure.acceptance.OfficeApi.id;
import static io.lexora.infrastructure.acceptance.OfficeApi.read;
import static org.assertj.core.api.Assertions.assertThat;

/** The office books: expenses, standing orders, VAT payments and the reports on them. */
public class BookingSteps {

    private final OfficeApi api;
    private final List<Long> orders = new ArrayList<>();
    private MockHttpServletResponse executed;
    private long expenseId;
    private long executedPaymentId;
    private MockHttpServletResponse vatPayment;

    public BookingSteps(OfficeApi api) {
        this.api = api;
    }

    /** Executing a month books every active order: the shared test database must not keep this scenario's ones. */
    @After
    public void deleteTheOrders() {
        orders.forEach(order -> api.delete("/api/booking/standing-orders/" + order));
    }

    @Given("a standing order of {amount} to {string} on day {int} of each month")
    public void aStandingOrder(BigDecimal amount, String creditor, int day) {
        MockHttpServletResponse order = api.post("/api/booking/standing-orders", """
                {"creditor": "%s", "title": "Ordre", "amount": %s, "taxRatePercent": 0, "dayOfMonth": %d, "enabled": true}"""
                .formatted(creditor, amount, day));
        assertThat(order.getStatus()).as(OfficeApi.body(order)).isEqualTo(201);
        orders.add(id(order, "$.id"));
    }

    @When("the office executes the standing orders of {word}")
    public void theOfficeExecutesTheStandingOrders(String month) {
        executed = api.post("/api/booking/standing-orders/executions", """
                {"month": "%s"}""".formatted(month));
        assertThat(executed.getStatus()).as(OfficeApi.body(executed)).isEqualTo(201);
    }

    private Map<String, Object> executedPaymentTo(String creditor) {
        List<Map<String, Object>> payments = read(executed, "$[?(@.creditor == '" + creditor + "')]");
        assertThat(payments).hasSize(1);
        return payments.getFirst();
    }

    @Then("the order to {string} is paid on {date}")
    public void theOrderIsPaidOn(String creditor, LocalDate date) {
        Map<String, Object> payment = executedPaymentTo(creditor);
        assertThat(payment.get("kind")).isEqualTo("PERMANENT");
        assertThat(payment.get("paidOn")).isEqualTo(date.toString());
    }

    @Then("the next month to execute is {word}")
    public void theNextMonthToExecute(String month) {
        assertThat(OfficeApi.<String>read(api.get("/api/booking/standing-orders/next-execution"), "$.month")).isEqualTo(month);
    }

    @Then("the expenses from {date} to {date} amount to {amount}")
    public void theExpensesAmountTo(LocalDate from, LocalDate to, BigDecimal total) {
        assertThat(amount(api.get("/api/reports/expenses?from=" + from + "&to=" + to), "$.total")).isEqualByComparingTo(total);
    }

    @Given("an expense of {amount} to {string} on {date}")
    public void anExpense(BigDecimal amount, String creditor, LocalDate date) {
        MockHttpServletResponse expense = api.post("/api/booking/payments", """
                {"kind": "EXPENSE", "date": "%s", "creditor": "%s", "title": "Fournitures", "amount": %s}"""
                .formatted(date, creditor, amount));
        assertThat(expense.getStatus()).as(OfficeApi.body(expense)).isEqualTo(201);
        assertThat(OfficeApi.<Boolean>read(expense, "$.editable")).isTrue();
        expenseId = id(expense, "$.id");
    }

    @When("the office changes it to {amount} with {bigdecimal} % VAT, paid on {date}")
    public void theOfficeChangesTheExpense(BigDecimal amount, BigDecimal taxRate, LocalDate paidOn) {
        MockHttpServletResponse changed = api.put("/api/booking/payments/" + expenseId, """
                {"kind": "EXPENSE", "date": "2024-03-04", "creditor": "Papeterie", "title": "Fournitures",
                 "amount": %s, "taxRatePercent": %s, "paidOn": "%s"}""".formatted(amount, taxRate.toPlainString(), paidOn));
        assertThat(changed.getStatus()).as(OfficeApi.body(changed)).isEqualTo(200);
    }

    @Then("the expense amounts to {amount}, paid on {date}")
    public void theExpenseAmountsTo(BigDecimal amount, LocalDate paidOn) {
        MockHttpServletResponse expense = api.get("/api/booking/payments/" + expenseId);
        assertThat(amount(expense, "$.amount")).isEqualByComparingTo(amount);
        assertThat(OfficeApi.<String>read(expense, "$.paidOn")).isEqualTo(paidOn.toString());
    }

    @Then("a standing-order payment cannot be entered by hand")
    public void aStandingOrderPaymentCannotBeEnteredByHand() {
        assertThat(api.post("/api/booking/payments", """
                {"kind": "PERMANENT", "creditor": "Régie", "amount": 100}""").getStatus()).isEqualTo(422);
    }

    @Then("the payment to {string} cannot be changed")
    public void thePaymentCannotBeChanged(String creditor) {
        Map<String, Object> payment = executedPaymentTo(creditor);
        assertThat(payment.get("editable")).isEqualTo(false);
        executedPaymentId = ((Number) payment.get("id")).longValue();
        assertThat(api.put("/api/booking/payments/" + executedPaymentId, """
                {"kind": "EXPENSE", "creditor": "%s", "amount": 90}""".formatted(creditor)).getStatus()).isEqualTo(422);
    }

    @But("it can be deleted")
    public void itCanBeDeleted() {
        assertThat(api.delete("/api/booking/payments/" + executedPaymentId).getStatus()).isEqualTo(204);
    }

    @Then("the income from {date} to {date} is {amount} with {amount} of VAT due")
    public void theIncome(LocalDate from, LocalDate to, BigDecimal total, BigDecimal vatDue) {
        MockHttpServletResponse income = api.get("/api/reports/income?from=" + from + "&to=" + to);
        assertThat(amount(income, "$.total")).isEqualByComparingTo(total);
        assertThat(amount(income, "$.vatDue")).isEqualByComparingTo(vatDue);
    }

    @When("the office records the VAT of {date} to {date} paid on {date}")
    public void theOfficeRecordsTheVat(LocalDate from, LocalDate to, LocalDate paidOn) {
        MockHttpServletResponse recorded = api.post("/api/booking/vat-payments", """
                {"from": "%s", "to": "%s", "paidOn": "%s"}""".formatted(from, to, paidOn));
        if (recorded.getStatus() == 201) {
            vatPayment = recorded;
        }
    }

    @Then("the VAT payment is {amount} on a revenue of {amount} at {bigdecimal} %")
    public void theVatPayment(BigDecimal amount, BigDecimal revenue, BigDecimal rate) {
        assertThat(amount(vatPayment, "$.amount")).isEqualByComparingTo(amount);
        assertThat(amount(vatPayment, "$.vatDue")).isEqualByComparingTo(amount);
        assertThat(amount(vatPayment, "$.revenue")).isEqualByComparingTo(revenue);
        assertThat(new BigDecimal(OfficeApi.read(vatPayment, "$.vatRatePercent").toString())).isEqualByComparingTo(rate);
    }

    @Then("it is booked as an expense of {amount} to {string} paid on {date}")
    public void itIsBookedAsAnExpense(BigDecimal amount, String creditor, LocalDate paidOn) {
        expenseId = id(vatPayment, "$.expenseId");
        MockHttpServletResponse expense = api.get("/api/booking/payments/" + expenseId);
        assertThat(OfficeApi.<String>read(expense, "$.kind")).isEqualTo("BANK");
        assertThat(OfficeApi.<String>read(expense, "$.creditor")).isEqualTo(creditor);
        assertThat(amount(expense, "$.amount")).isEqualByComparingTo(amount);
        assertThat(OfficeApi.<String>read(expense, "$.paidOn")).isEqualTo(paidOn.toString());
        assertThat(id(expense, "$.vatPaymentId")).isEqualTo(id(vatPayment, "$.id"));
    }

    @Then("that expense can neither be changed nor deleted")
    public void thatExpenseIsLocked() {
        assertThat(api.put("/api/booking/payments/" + expenseId, """
                {"kind": "BANK", "creditor": "AFC", "amount": 1}""").getStatus()).isEqualTo(422);
        assertThat(api.delete("/api/booking/payments/" + expenseId).getStatus()).isEqualTo(422);
    }

    @When("the office deletes the VAT payment")
    public void theOfficeDeletesTheVatPayment() {
        assertThat(api.delete("/api/booking/vat-payments/" + id(vatPayment, "$.id")).getStatus()).isEqualTo(204);
    }

    @Then("its expense is gone too")
    public void itsExpenseIsGone() {
        assertThat(api.get("/api/booking/payments/" + expenseId).getStatus()).isEqualTo(404);
    }
}
