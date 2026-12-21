package io.lexora.infrastructure.persistence.transfer;

import liquibase.command.CommandScope;
import liquibase.command.core.UpdateCommandStep;
import liquibase.command.core.helpers.DbUrlConnectionArgumentsCommandStep;
import liquibase.database.Database;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.Map;

/**
 * Runs the import of {@code lexora.import.from} at startup, once Liquibase has created the tables of the application's
 * database, then stops the application: exit code 0 when every row was copied, 1 otherwise (nothing is then written).
 * The source is first brought up to date with the application's changelog, as at the first start of Lexora on it.
 */
@Component
@ConditionalOnProperty(prefix = "lexora.import", name = "from")
class DatabaseImportRunner implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DatabaseImportRunner.class);
    private static final String CHANGELOG = "db/changelog/db.changelog-master.yaml";

    private final ImportProperties properties;
    private final DataSource target;
    private final ConfigurableApplicationContext context;

    DatabaseImportRunner(ImportProperties properties, DataSource target, ConfigurableApplicationContext context) {
        this.properties = properties;
        this.target = target;
        this.context = context;
    }

    @Override
    public void run(ApplicationArguments args) {
        int status = 1;
        try {
            Map<String, Long> copied = importFrom(properties.from(), properties.username(), properties.password(), target);
            copied.forEach((table, rows) -> LOG.info("{} {}", "%-24s".formatted(table), rows));
            LOG.info("Import done: {} rows in {} tables", copied.values().stream().mapToLong(Long::longValue).sum(), copied.size());
            status = 0;
        } catch (Exception e) {
            LOG.error("Import failed, nothing was imported: {}", e.getMessage(), e);
        }
        int exit = status;
        System.exit(SpringApplication.exit(context, () -> exit));
    }

    /** Brings the source up to date with the changelog, then copies it into {@code target}. */
    static Map<String, Long> importFrom(String url, String username, String password, DataSource target) throws Exception {
        try (Connection source = DriverManager.getConnection(sourceUrl(url), username, password);
             Connection into = target.getConnection()) {
            LOG.info("Bringing {} up to date with the changelog", url);
            Database database = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(source));
            new CommandScope(UpdateCommandStep.COMMAND_NAME)
                    .addArgumentValue(DbUrlConnectionArgumentsCommandStep.DATABASE_ARG, database)
                    .addArgumentValue(UpdateCommandStep.CHANGELOG_FILE_ARG, CHANGELOG)
                    .execute();
            LOG.info("Copying the tables");
            return DatabaseImport.copy(source, into);
        }
    }

    /** MySQL zero dates ('0000-00-00') of the legacy data are read as null, as by the application. */
    static String sourceUrl(String url) {
        if (url.startsWith("jdbc:mysql:") && !url.contains("zeroDateTimeBehavior")) {
            return url + (url.contains("?") ? "&" : "?") + "zeroDateTimeBehavior=CONVERT_TO_NULL&characterEncoding=UTF-8";
        }
        return url;
    }
}
