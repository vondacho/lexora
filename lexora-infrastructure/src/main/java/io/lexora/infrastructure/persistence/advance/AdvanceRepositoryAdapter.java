package io.lexora.infrastructure.persistence.advance;

import io.lexora.domain.advance.Advance;
import io.lexora.domain.advance.AdvanceId;
import io.lexora.domain.advance.AdvanceRepository;
import io.lexora.domain.advance.AdvanceRequestId;
import io.lexora.domain.billing.PaymentMeans;
import io.lexora.domain.customer.CustomerId;
import io.lexora.domain.folder.FolderId;
import io.lexora.domain.folder.FolderType;
import io.lexora.domain.invoice.InvoiceId;
import io.lexora.domain.shared.Money;
import io.lexora.domain.shared.Period;
import io.lexora.domain.ticket.TicketId;
import org.springframework.stereotype.Repository;

import java.util.LinkedHashMap;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static io.lexora.infrastructure.persistence.support.Conversions.isTrue;
import static io.lexora.infrastructure.persistence.support.Conversions.money;
import static io.lexora.infrastructure.persistence.support.Conversions.reference;
import static io.lexora.infrastructure.persistence.support.Conversions.toFloat;
import static io.lexora.infrastructure.persistence.support.Conversions.toInt;
import static io.lexora.infrastructure.persistence.support.Conversions.toIntOrNull;
import static io.lexora.infrastructure.persistence.support.Conversions.toIntOrZero;

@Repository
class AdvanceRepositoryAdapter implements AdvanceRepository {

    private final AdvanceJpaRepository jpa;

    AdvanceRepositoryAdapter(AdvanceJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Advance> findById(AdvanceId id) {
        return jpa.findById(toInt(id.value())).map(AdvanceRepositoryAdapter::toDomain);
    }

    @Override
    public List<Advance> findByFolder(FolderId folderId) {
        return toDomain(jpa.findByFolderIdOrderByDateDescIdDesc(toInt(folderId.value())));
    }

    @Override
    public List<Advance> findNotInvoicedByFolder(FolderId folderId) {
        return toDomain(jpa.findByFolderIdAndInvoiceIdIsNullOrderByDateDescIdDesc(toInt(folderId.value())));
    }

    @Override
    public List<Advance> findByRequest(AdvanceRequestId requestId) {
        return toDomain(jpa.findByRequestIdOrderByDateAscIdAsc(toInt(requestId.value())));
    }

    @Override
    public List<Advance> findByRequests(Collection<AdvanceRequestId> requestIds) {
        List<Integer> ids = requestIds.stream().map(id -> toInt(id.value())).toList();
        List<Advance> found = new ArrayList<>();
        // in slices, to keep the IN lists of the query short
        for (int from = 0; from < ids.size(); from += 500) {
            found.addAll(toDomain(jpa.findByRequestIdInOrderByDateAscIdAsc(ids.subList(from, Math.min(ids.size(), from + 500)))));
        }
        return found;
    }

    @Override
    public List<Advance> findByInvoice(InvoiceId invoiceId) {
        return toDomain(jpa.findByInvoiceIdOrderByIdAsc(toInt(invoiceId.value())));
    }

    @Override
    public List<Advance> findByTicket(TicketId ticketId) {
        return toDomain(jpa.findByTicketIdOrderByDateAscIdAsc(toInt(ticketId.value())));
    }

    @Override
    public List<Advance> findReceivedBetween(Period period, FolderType folderType) {
        return toDomain(jpa.findReceivedBetween(period.from(), period.to(), folderType.code()));
    }

    @Override
    public List<Advance> findAll() {
        return toDomain(jpa.findAllByOrderByDateAscIdAsc());
    }

    @Override
    public Map<FolderId, Money> sumNotInvoicedByFolder() {
        Map<FolderId, Money> sums = new LinkedHashMap<>();
        for (Object[] row : jpa.sumNotInvoicedByFolder()) {
            if (row[0] != null) {
                sums.put(FolderId.of(((Number) row[0]).longValue()), money(((Number) row[1]).doubleValue()));
            }
        }
        return sums;
    }

    @Override
    public Advance save(Advance advance) {
        AdvanceEntity e = advance.id() == null
                ? new AdvanceEntity()
                : jpa.findById(toInt(advance.id().value())).orElseThrow();
        e.folderId = toInt(advance.folderId().value());
        e.requestId = toIntOrNull(advance.requestId() == null ? null : advance.requestId().value());
        e.customerId = toIntOrZero(advance.customerId() == null ? null : advance.customerId().value());
        e.date = advance.date();
        e.amount = toFloat(advance.amount());
        e.ticketId = toIntOrNull(advance.means().ticketId() == null ? null : advance.means().ticketId().value());
        e.iban = advance.means().iban();
        e.cash = advance.means().cash();
        e.invoiceId = toIntOrNull(advance.invoiceId() == null ? null : advance.invoiceId().value());
        return toDomain(jpa.saveAndFlush(e));
    }

    @Override
    public void delete(AdvanceId id) {
        jpa.deleteById(toInt(id.value()));
    }

    private static List<Advance> toDomain(List<AdvanceEntity> entities) {
        return entities.stream().map(AdvanceRepositoryAdapter::toDomain).toList();
    }

    static Advance toDomain(AdvanceEntity e) {
        Long request = reference(e.requestId);
        Long customer = reference(e.customerId);
        Long ticket = reference(e.ticketId);
        Long invoice = reference(e.invoiceId);
        return Advance.restore(AdvanceId.of(e.id), FolderId.of(e.folderId == null ? 0 : e.folderId),
                request == null ? null : AdvanceRequestId.of(request),
                customer == null ? null : CustomerId.of(customer),
                e.date, money(e.amount),
                new PaymentMeans(ticket == null ? null : TicketId.of(ticket), e.iban, isTrue(e.cash)),
                invoice == null ? null : InvoiceId.of(invoice));
    }
}
