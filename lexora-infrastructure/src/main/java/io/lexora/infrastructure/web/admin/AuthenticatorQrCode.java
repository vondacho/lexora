package io.lexora.infrastructure.web.admin;

import io.nayuki.qrcodegen.QrCode;
import org.springframework.web.util.UriComponentsBuilder;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** The QR code an authenticator application scans to receive the secret, as an image made here: no other site sees it. */
final class AuthenticatorQrCode {

    private static final int BORDER = 4;

    private AuthenticatorQrCode() {
    }

    static String dataUri(String issuer, String username, String secret) {
        QrCode code = QrCode.encodeText(uri(issuer, username, secret), QrCode.Ecc.MEDIUM);
        StringBuilder path = new StringBuilder();
        for (int y = 0; y < code.size; y++) {
            for (int x = 0; x < code.size; x++) {
                if (code.getModule(x, y)) {
                    path.append("M%d,%dh1v1h-1z".formatted(x + BORDER, y + BORDER));
                }
            }
        }
        int size = code.size + 2 * BORDER;
        String svg = """
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %1$d %1$d" shape-rendering="crispEdges">\
                <rect width="100%%" height="100%%" fill="#fff"/><path d="%2$s"/></svg>""".formatted(size, path);
        return "data:image/svg+xml;base64," + Base64.getEncoder().encodeToString(svg.getBytes(StandardCharsets.UTF_8));
    }

    static String uri(String issuer, String username, String secret) {
        return UriComponentsBuilder.fromUriString("otpauth://totp/{issuer}:{user}?secret={secret}&issuer={issuer2}")
                .encode().buildAndExpand(issuer, username, secret, issuer).toUriString();
    }
}
