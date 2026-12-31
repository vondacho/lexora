package io.lexora.domain.user;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class TotpTest {

    /** The secret of the RFC's examples. */
    private static final String SECRET = Totp.base32("12345678901234567890".getBytes(StandardCharsets.US_ASCII));

    /** RFC 6238, appendix B, SHA-1: the last six of the eight digits given there. */
    @ParameterizedTest
    @CsvSource({"59, 287082", "1111111109, 081804", "1111111111, 050471", "1234567890, 005924", "2000000000, 279037",
            "20000000000, 353130"})
    void computes_the_codes_of_the_rfc(long time, String code) {
        assertThat(Totp.codeAt(SECRET, Instant.ofEpochSecond(time))).isEqualTo(code);
    }

    @Test
    void writes_secrets_in_base_32() {
        assertThat(SECRET).isEqualTo("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
        assertThat(Totp.newSecret(new SecureRandom())).matches("[A-Z2-7]{32}");
    }

    @Test
    void accepts_the_code_before_and_after_but_no_further() {
        Instant now = Instant.ofEpochSecond(1_000_000_005);
        for (int steps = -1; steps <= 1; steps++) {
            assertThat(Totp.matchingStep(SECRET, Totp.codeAt(SECRET, now.plusSeconds(30L * steps)), now))
                    .hasValue(1_000_000_005 / 30 + steps);
        }
        assertThat(Totp.matchingStep(SECRET, Totp.codeAt(SECRET, now.plusSeconds(60)), now)).isEmpty();
        assertThat(Totp.matchingStep(SECRET, Totp.codeAt(SECRET, now.minusSeconds(60)), now)).isEmpty();
        assertThat(Totp.matchingStep(SECRET, "", now)).isEmpty();
    }
}
