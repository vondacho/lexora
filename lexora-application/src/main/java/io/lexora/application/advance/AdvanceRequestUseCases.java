package io.lexora.application.advance;

import io.lexora.application.common.Ids;
import io.lexora.domain.advance.Advance;
import io.lexora.domain.advance.AdvanceRepository;
import io.lexora.domain.advance.AdvanceRequest;
import io.lexora.domain.advance.AdvanceRequestId;
import io.lexora.domain.advance.AdvanceRequestRepository;
import io.lexora.domain.advance.AdvanceRequestTerms;
import io.lexora.domain.billing.RecallId;
import io.lexora.domain.customer.Customer;
import io.lexora.domain.customer.CustomerRepository;
import io.lexora.domain.folder.FolderId;
import io.lexora.domain.folder.FolderRepository;
import io.lexora.domain.honorary.Honorary;
import io.lexora.domain.honorary.HonoraryRepository;
import io.lexora.domain.settings.SettingsRepository;
import io.lexora.domain.shared.Money;
import io.lexora.domain.ticket.TicketRepository;
import jakarta.transaction.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Requesting provisions from the customers of a folder and following their payment. */
@Transactional
public class AdvanceRequestUseCases {

    private final AdvanceRequestRepository requests;
    private final AdvanceRepository advances;
    private final HonoraryRepository honoraries;
    private final CustomerRepository customers;
    private final FolderRepository folders;
    private final SettingsRepository settings;
    private final TicketRepository tickets;
    private final Clock clock;

    public AdvanceRequestUseCases(AdvanceRequestRepository requests, AdvanceRepository advances,
                                  HonoraryRepository honoraries, CustomerRepository customers,
                                  FolderRepository folders, SettingsRepository settings, TicketRepository tickets,
                                  Clock clock) {
        this.requests = requests;
        this.advances = advances;
        this.honoraries = honoraries;
        this.customers = customers;
        this.folders = folders;
        this.settings = settings;
        this.tickets = tickets;
        this.clock = clock;
    }

    public AdvanceRequestDraft prepareRequest(FolderId folderId) {
        Ids.require(folders.findById(folderId), "Folder", folderId.value());
        Money open = openHonorariesSum(folderId);
        Money available = availableAdvancesSum(folderId);
        LocalDate today = LocalDate.now(clock);
        List<Customer> active = customers.findByFolder(folderId).stream().filter(c -> c.isActiveAt(today)).toList();
        return new AdvanceRequestDraft(folderId, open, available, open.minus(available), active,
                settings.invoicing().requestDelayDays());
    }

    public AdvanceRequestSituation createRequest(FolderId folderId, AdvanceRequestTerms terms) {
        Ids.require(folders.findById(folderId), "Folder", folderId.value());
        Money available = availableAdvancesSum(folderId);
        Money uncovered = openHonorariesSum(folderId).minus(available);
        AdvanceRequest request = requests.save(AdvanceRequest.create(folderId, uncovered, available, terms));
        return new AdvanceRequestSituation(request, List.of());
    }

    public AdvanceRequestSituation reviseRequest(AdvanceRequestId id, AdvanceRequestTerms terms) {
        AdvanceRequest request = load(id);
        request.revise(terms);
        return situationOf(requests.save(request));
    }

    /**
     * Deletes the request together with its recalls and the advances received for it (legacy behaviour); the slips
     * issued for it are kept without the link.
     */
    public void deleteRequest(AdvanceRequestId id) {
        load(id);
        tickets.findByRequest(id).forEach(t -> {
            t.forgetRequest();
            tickets.save(t);
        });
        advances.findByRequest(id).forEach(a -> advances.delete(a.id()));
        requests.delete(id);
    }

    public AdvanceRequestSituation getRequest(AdvanceRequestId id) {
        return situationOf(load(id));
    }

    /**
     * @param paid     null for all, otherwise only the paid (true) or open (false) requests
     * @param invoiced null for all, otherwise only the requests whose advances were all invoiced (true) or not
     */
    public List<AdvanceRequestSituation> listRequests(FolderId folderId, Boolean paid, Boolean invoiced) {
        return situationsOf(requests.findByFolder(folderId)).stream()
                .filter(s -> paid == null || s.request().isPaid() == paid)
                .filter(s -> invoiced == null || s.isInvoiced() == invoiced)
                .toList();
    }

    public List<AdvanceRequestSituation> listOpenRequests() {
        return situationsOf(requests.findOpen());
    }

    /** Paid or settled requests, most recently paid first. */
    public List<AdvanceRequestSituation> listPaidRequests() {
        return situationsOf(requests.findPaid());
    }

    public AdvanceRequestSituation settleRequest(AdvanceRequestId id, LocalDate on) {
        AdvanceRequest request = load(id);
        request.settleOn(on != null ? on : LocalDate.now(clock));
        return situationOf(requests.save(request));
    }

    public AdvanceRequestSituation reopenRequest(AdvanceRequestId id) {
        AdvanceRequest request = load(id);
        request.reopen();
        return situationOf(requests.save(request));
    }

    public AdvanceRequestSituation recallRequest(AdvanceRequestId id, LocalDate on) {
        AdvanceRequest request = load(id);
        request.recall(on != null ? on : LocalDate.now(clock), advances.findByRequest(id));
        return situationOf(requests.save(request));
    }

    public AdvanceRequestSituation cancelRecall(AdvanceRequestId id, RecallId recallId) {
        AdvanceRequest request = load(id);
        request.cancelRecall(recallId);
        return situationOf(requests.save(request));
    }

    private AdvanceRequest load(AdvanceRequestId id) {
        return Ids.require(requests.findById(id), "Advance request", id.value());
    }

    private AdvanceRequestSituation situationOf(AdvanceRequest request) {
        return new AdvanceRequestSituation(request, advances.findByRequest(request.id()));
    }

    /** The situations of many requests, with their advances read in one go. */
    private List<AdvanceRequestSituation> situationsOf(List<AdvanceRequest> list) {
        Map<AdvanceRequestId, List<Advance>> byRequest = advances.findByRequests(list.stream().map(AdvanceRequest::id).toList())
                .stream().collect(Collectors.groupingBy(Advance::requestId));
        return list.stream()
                .map(r -> new AdvanceRequestSituation(r, byRequest.getOrDefault(r.id(), List.of())))
                .toList();
    }

    private Money openHonorariesSum(FolderId folderId) {
        return honoraries.findNotInvoicedByFolder(folderId).stream().collect(Money.summing(Honorary::amount));
    }

    private Money availableAdvancesSum(FolderId folderId) {
        return advances.findNotInvoicedByFolder(folderId).stream().collect(Money.summing(Advance::amount));
    }
}
