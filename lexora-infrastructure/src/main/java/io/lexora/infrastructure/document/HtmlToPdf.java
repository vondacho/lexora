package io.lexora.infrastructure.document;

import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import io.lexora.infrastructure.branding.BrandingProperties;
import org.jsoup.Jsoup;
import org.jsoup.helper.W3CDom;
import org.jsoup.nodes.Document;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Set;

/** Turns an HTML page into a PDF with OpenHTMLtoPDF, with the configured fonts and no external resources. */
@Component
class HtmlToPdf {

    static {
        PdfLogging.install();
    }

    /** Fonts every PDF reader has: Times, Helvetica and Courier. */
    private static final Set<String> BUILT_IN = Set.of("serif", "sans-serif", "monospace");
    private static final String STATEMENT_FAMILY = "lexora-statement";

    private final DocumentProperties properties;
    private final BrandingProperties branding;

    HtmlToPdf(DocumentProperties properties, BrandingProperties branding) {
        this.properties = properties;
        this.branding = branding;
    }

    /** CSS font-family of the documents. */
    String fontFamily() {
        return family(properties.fontFile(), properties.fontFamily());
    }

    /** CSS font-family of the invoice statements: the one of the documents unless another is configured. */
    String statementFontFamily() {
        String font = properties.statementFontFile();
        return font == null || font.isBlank() ? fontFamily() : family(font, STATEMENT_FAMILY);
    }

    byte[] render(String html) {
        Document page = Jsoup.parse(html);
        page.outputSettings().syntax(Document.OutputSettings.Syntax.xml);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfRendererBuilder builder = new PdfRendererBuilder()
                .useFastMode()
                .withW3cDocument(new W3CDom().fromJsoup(page), "/")
                // only embedded (data:) images may be loaded: no file or network access from templates
                .useUriResolver((base, uri) -> uri != null && uri.startsWith("data:") ? uri : null)
                .withProducer(branding.productName())
                .toStream(out);
        if (isFile(properties.fontFile())) {
            builder.useFont(new File(properties.fontFile()), properties.fontFamily());
        }
        if (isFile(properties.statementFontFile())) {
            builder.useFont(new File(properties.statementFontFile()), STATEMENT_FAMILY);
        }
        try {
            builder.run();
        } catch (IOException e) {
            throw new UncheckedIOException("Could not render the PDF", e);
        }
        return out.toByteArray();
    }

    private static String family(String font, String name) {
        if (isFile(font)) {
            return "'" + name + "', sans-serif";
        }
        return font == null || font.isBlank() ? "sans-serif" : font;
    }

    private static boolean isFile(String font) {
        return font != null && !font.isBlank() && !BUILT_IN.contains(font);
    }
}
