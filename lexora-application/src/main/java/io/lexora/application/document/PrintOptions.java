package io.lexora.application.document;

import io.lexora.domain.template.DocumentModelId;

/**
 * Choices made when printing a document.
 *
 * @param modelId        letter template to use
 * @param content        letter text edited for this print, or null to use the template's text
 * @param attachments    number of attachments mentioned in the footer of the first page (0 for none)
 * @param mergeAddresses one letter to all the customers together instead of one copy per customer
 * @param qrBill         a QR-bill at the end of each copy that has something to pay
 */
public record PrintOptions(DocumentModelId modelId, String content, int attachments, boolean mergeAddresses, boolean qrBill) {
}
