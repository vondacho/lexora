package io.lexora.infrastructure.web.invoicing;

import io.lexora.application.document.DocumentUseCases;
import io.lexora.application.document.PrintJob;
import io.lexora.application.document.PrintOptions;
import io.lexora.application.document.PrintedDocument;
import io.lexora.application.document.TemplateText;
import io.lexora.domain.advance.AdvanceRequestId;
import io.lexora.domain.billing.RecallId;
import io.lexora.domain.invoice.InvoiceId;
import io.lexora.domain.template.DocumentModelId;
import io.lexora.domain.user.Username;
import io.lexora.infrastructure.document.DocumentProperties;
import io.lexora.infrastructure.web.Json;
import io.lexora.infrastructure.web.PdfResponses;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.DocumentsApi;
import io.lexora.infrastructure.web.api.model.DocumentAdvanceDto;
import io.lexora.infrastructure.web.api.model.DocumentBalanceDto;
import io.lexora.infrastructure.web.api.model.DocumentCopyDto;
import io.lexora.infrastructure.web.api.model.DocumentPreviewDto;
import io.lexora.infrastructure.web.api.model.DocumentSectionDto;
import io.lexora.infrastructure.web.api.model.DocumentStatementDto;
import io.lexora.infrastructure.web.api.model.DocumentStatementLineDto;
import io.lexora.infrastructure.web.api.model.PrintInputDto;
import org.springframework.core.io.Resource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.RestController;

/** PDF documents, generated on demand and never stored. */
@RestController
class DocumentController implements DocumentsApi {

    private final DocumentUseCases documents;
    private final DocumentProperties properties;

    DocumentController(DocumentUseCases documents, DocumentProperties properties) {
        this.documents = documents;
        this.properties = properties;
    }

    @Override
    @PreAuthorize(Permissions.INVOICE_DISPLAY)
    public Resource printInvoice(Long id, PrintInputDto input) {
        return pdf(documents.printInvoice(InvoiceId.of(id), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.INVOICE_DISPLAY)
    public Resource printInvoiceRecall(Long id, Long recallId, PrintInputDto input) {
        return pdf(documents.printInvoiceRecall(InvoiceId.of(id), RecallId.of(recallId), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.REQUEST_DISPLAY)
    public Resource printAdvanceRequest(Long id, PrintInputDto input) {
        return pdf(documents.printAdvanceRequest(AdvanceRequestId.of(id), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.REQUEST_DISPLAY)
    public Resource printAdvanceRequestRecall(Long id, Long recallId, PrintInputDto input) {
        return pdf(documents.printAdvanceRequestRecall(AdvanceRequestId.of(id), RecallId.of(recallId), options(input),
                issuer()));
    }

    @Override
    @PreAuthorize(Permissions.INVOICE_DISPLAY)
    public DocumentPreviewDto previewInvoice(Long id, PrintInputDto input) {
        return preview(documents.previewInvoice(InvoiceId.of(id), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.INVOICE_DISPLAY)
    public DocumentPreviewDto previewInvoiceRecall(Long id, Long recallId, PrintInputDto input) {
        return preview(documents.previewInvoiceRecall(InvoiceId.of(id), RecallId.of(recallId), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.REQUEST_DISPLAY)
    public DocumentPreviewDto previewAdvanceRequest(Long id, PrintInputDto input) {
        return preview(documents.previewAdvanceRequest(AdvanceRequestId.of(id), options(input), issuer()));
    }

    @Override
    @PreAuthorize(Permissions.REQUEST_DISPLAY)
    public DocumentPreviewDto previewAdvanceRequestRecall(Long id, Long recallId, PrintInputDto input) {
        return preview(documents.previewAdvanceRequestRecall(AdvanceRequestId.of(id), RecallId.of(recallId), options(input),
                issuer()));
    }

    private static PrintOptions options(PrintInputDto input) {
        return new PrintOptions(DocumentModelId.of(input.getModelId()), input.getContent(),
                Json.intOrZero(input.getAttachments()), Json.isTrue(input.getMergeAddresses()),
                !Boolean.FALSE.equals(input.getQrBill()));
    }

    private static Username issuer() {
        return Username.of(SecurityContextHolder.getContext().getAuthentication().getName());
    }

    private static Resource pdf(PrintedDocument document) {
        return PdfResponses.inline(document);
    }

    // ----- previews ----------------------------------------------------------------------------------------------

    private DocumentPreviewDto preview(PrintJob job) {
        return new DocumentPreviewDto()
                .title(job.modelTitle() == null ? "" : job.modelTitle())
                .content(job.htmlContent() ? job.content() : TemplateText.paragraphs(job.content()))
                .reference(job.reference())
                .vatNumber(job.vatNumber())
                .city(properties.city())
                .date(job.date())
                .signature(properties.signature())
                .pages(Json.map(job.pages(), p -> Json.sameName(p, DocumentSectionDto.class)))
                .copies(Json.map(job.copies(), DocumentController::copy))
                .statement(job.pages().contains(PrintJob.PageKind.INVOICE_STATEMENT) ? statement(job.statement()) : null);
    }

    private static DocumentCopyDto copy(PrintJob.Copy copy) {
        PrintJob.PaymentSlip slip = copy.paymentSlip();
        DocumentCopyDto dto = new DocumentCopyDto().addresses(copy.addressBlocks());
        return slip == null ? dto : dto.qrBillAmount(Json.amount(slip.amount())).qrBillDebtor(slip.debtorName());
    }

    private static DocumentStatementDto statement(PrintJob.InvoiceStatement s) {
        return new DocumentStatementDto()
                .lines(Json.map(s.honoraries(), l -> new DocumentStatementLineDto().date(l.date())
                        .description(l.description()).minutes(l.minutes()).hourlyRate(Json.amount(l.hourlyRate()))
                        .expenses(Json.amount(l.expenses())).amount(Json.amount(l.amount()))))
                .honorariesSum(Json.amount(s.honorariesSum()))
                .discount(Json.amount(s.discount()))
                .taxRatePercent(s.taxRatePercent())
                .tax(Json.amount(s.tax()))
                .total(Json.amount(s.total()))
                .balances(Json.map(s.balances(), b -> new DocumentBalanceDto().customerName(b.customerName())
                        .toBear(Json.amount(b.toBear()))
                        .advances(Json.map(b.advances(), a -> new DocumentAdvanceDto().date(a.date())
                                .amount(Json.amount(a.amount()))))
                        .advancesSum(Json.amount(b.advancesSum())).due(Json.amount(b.due()))))
                .delayDays(s.delayDays());
    }
}
