package io.lexora.domain.advance;

import io.lexora.domain.folder.FolderId;
import io.lexora.domain.folder.FolderType;
import io.lexora.domain.invoice.InvoiceId;
import io.lexora.domain.shared.Money;
import io.lexora.domain.shared.Period;
import io.lexora.domain.ticket.TicketId;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface AdvanceRepository {

    Optional<Advance> findById(AdvanceId id);

    /** Advances of a folder, most recent first. */
    List<Advance> findByFolder(FolderId folderId);

    List<Advance> findNotInvoicedByFolder(FolderId folderId);

    List<Advance> findByRequest(AdvanceRequestId requestId);

    /** Advances of several requests at once, oldest first. */
    List<Advance> findByRequests(Collection<AdvanceRequestId> requestIds);

    List<Advance> findByInvoice(InvoiceId invoiceId);

    List<Advance> findByTicket(TicketId ticketId);

    /** Advances received in the period for folders of the given type. */
    List<Advance> findReceivedBetween(Period period, FolderType folderType);

    List<Advance> findAll();

    /** Sum of positive advances not yet deducted on an invoice, per folder. */
    Map<FolderId, Money> sumNotInvoicedByFolder();

    Advance save(Advance advance);

    void delete(AdvanceId id);
}
