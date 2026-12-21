package io.lexora.infrastructure.persistence.transfer;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * One-off import of the legacy MySQL database into the PostgreSQL database of the application (docs/kubernetes.md).
 *
 * @param from     JDBC URL of the database to import, e.g. {@code jdbc:mysql://lexora-mysql:3306/lexora}; the import
 *                 runs at startup when it is set, then the application stops
 * @param username user of that database
 * @param password its password
 */
@ConfigurationProperties(prefix = "lexora.import")
public record ImportProperties(String from, String username, String password) {
}
