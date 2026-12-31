package io.lexora.infrastructure.document;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.io.Resource;

/**
 * Identity of the office printed on the documents.
 *
 * @param city        place written before the date ("Neuchâtel, le ...")
 * @param signature   name under the letters
 * @param fontFile    TrueType font to embed, or a built-in one: {@code serif}, {@code sans-serif} (when empty) or
 *                    {@code monospace}
 * @param fontFamily  CSS name given to that font
 * @param statementFontFile font of the invoice statement, in the same way; empty for the one of the letters
 * @param qrBill      creditor of the QR-bills; no QR-bill without IBAN
 */
@ConfigurationProperties(prefix = "lexora.documents")
public record DocumentProperties(
        String city,
        String signature,
        String author,
        Resource headerImage,
        Resource footerImage,
        String fontFile,
        String fontFamily,
        String statementFontFile,
        QrBill qrBill) {

    public DocumentProperties {
        qrBill = qrBill == null ? new QrBill(null, null, null, null, null, null, null) : qrBill;
    }

    public record QrBill(String iban, String creditorName, String street, String houseNumber, String postalCode,
                         String town, String country) {

        public boolean isConfigured() {
            return iban != null && !iban.isBlank();
        }
    }
}
