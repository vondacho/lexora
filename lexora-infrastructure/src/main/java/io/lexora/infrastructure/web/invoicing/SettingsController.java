package io.lexora.infrastructure.web.invoicing;

import io.lexora.application.settings.SettingsUseCases;
import io.lexora.domain.settings.BookingSettings;
import io.lexora.domain.settings.InvoicingSettings;
import io.lexora.infrastructure.document.DocumentProperties;
import io.lexora.infrastructure.web.Json;
import io.lexora.infrastructure.web.Permissions;
import io.lexora.infrastructure.web.api.SettingsApi;
import io.lexora.infrastructure.web.api.model.BookingSettingsDto;
import io.lexora.infrastructure.web.api.model.InvoicingSettingsDto;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SettingsController implements SettingsApi {

    private final SettingsUseCases settings;
    private final DocumentProperties documents;

    SettingsController(SettingsUseCases settings, DocumentProperties documents) {
        this.settings = settings;
        this.documents = documents;
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public InvoicingSettingsDto getInvoicingSettings() {
        return toDto(settings.invoicingSettings());
    }

    @Override
    @PreAuthorize(Permissions.INVOICING_PARAMETERS)
    public InvoicingSettingsDto changeInvoicingSettings(InvoicingSettingsDto in) {
        return toDto(settings.changeInvoicingSettings(new InvoicingSettings(Json.money(in.getMeetingHourlyRate()),
                in.getInterviewHourlyRate() == null ? null : Json.money(in.getInterviewHourlyRate()),
                in.getCorrespondenceHourlyRate() == null ? null : Json.money(in.getCorrespondenceHourlyRate()),
                Json.money(in.getStandardHourlyRate()), Json.intOrZero(in.getInvoiceDelayDays()),
                Json.intOrZero(in.getRequestDelayDays()), in.getVatNumber(), Json.rate(in.getVatRatePercent()))));
    }

    @Override
    @PreAuthorize(Permissions.AUTHENTICATED)
    public BookingSettingsDto getBookingSettings() {
        return new BookingSettingsDto(Json.percent(settings.bookingSettings().vatRate()));
    }

    @Override
    @PreAuthorize(Permissions.BOOKING_PARAMETERS)
    public BookingSettingsDto changeBookingSettings(BookingSettingsDto in) {
        BookingSettings changed = settings.changeBookingSettings(new BookingSettings(Json.rate(in.getVatRatePercent())));
        return new BookingSettingsDto(Json.percent(changed.vatRate()));
    }

    private InvoicingSettingsDto toDto(InvoicingSettings s) {
        return new InvoicingSettingsDto(Json.amount(s.meetingHourlyRate()), Json.amount(s.standardHourlyRate()),
                Json.percent(s.vatRate()))
                .interviewHourlyRate(Json.amount(s.interviewHourlyRate()))
                .correspondenceHourlyRate(Json.amount(s.correspondenceHourlyRate()))
                .invoiceDelayDays(s.invoiceDelayDays()).requestDelayDays(s.requestDelayDays()).vatNumber(s.vatNumber())
                .qrBillAvailable(documents.qrBill().isConfigured());
    }
}
