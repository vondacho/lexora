package io.lexora.infrastructure.acceptance;

import io.cucumber.java.ParameterType;

import java.math.BigDecimal;
import java.time.LocalDate;

/** The words of the scenarios that carry values: amounts in francs, dates, and the clients' names. */
public class ParameterTypes {

    /** {@code CHF 312.50}. */
    @ParameterType("CHF (-?\\d+(?:\\.\\d{1,2})?)")
    public BigDecimal amount(String value) {
        return new BigDecimal(value).setScale(2);
    }

    /** {@code 2026-06-30}. */
    @ParameterType("\\d{4}-\\d{2}-\\d{2}")
    public LocalDate date(String value) {
        return LocalDate.parse(value);
    }

    /** A first and a last name, both capitalised: {@code Anne Dupont}. */
    @ParameterType("\\p{Lu}[\\p{L}-]+ \\p{Lu}[\\p{L}-]+")
    public String client(String fullName) {
        return fullName;
    }
}
