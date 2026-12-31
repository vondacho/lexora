package io.lexora.infrastructure.persistence.transfer;

import liquibase.command.CommandScope;
import liquibase.command.core.UpdateCommandStep;
import liquibase.command.core.helpers.DbUrlConnectionArgumentsCommandStep;
import liquibase.database.Database;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.mysql.MySQLContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * The import of the legacy MySQL database into PostgreSQL, between real databases in containers (skipped without
 * Docker): a MySQL database as the PHP application left it, with its zero dates and tinyint flags, ends up in a
 * PostgreSQL database created by Liquibase, corrected by the changelog's data fixes, and ready for new rows.
 */
class DatabaseImportTest {

    private static final String CHANGELOG = "db/changelog/db.changelog-master.yaml";

    private static MySQLContainer mysql;
    private static PostgreSQLContainer postgres;

    @BeforeAll
    static void start() {
        assumeTrue(DockerClientFactory.instance().isDockerAvailable(), "Docker is needed");
        mysql = new MySQLContainer("mysql:8.4");
        postgres = new PostgreSQLContainer("postgres:17-alpine");
        mysql.start();
        postgres.start();
    }

    @AfterAll
    static void stop() {
        if (mysql != null) {
            mysql.stop();
        }
        if (postgres != null) {
            postgres.stop();
        }
    }

    @BeforeEach
    void legacy_mysql_and_new_postgresql_databases() throws Exception {
        try (Connection connection = mysqlRoot(); Statement sql = connection.createStatement()) {
            sql.execute("DROP DATABASE IF EXISTS legacy");
            sql.execute("CREATE DATABASE legacy");
            sql.execute("GRANT ALL ON legacy.* TO '" + mysql.getUsername() + "'");
        }
        try (Connection connection = legacy(); Statement sql = connection.createStatement()) {
            String schema = new String(getClass().getResourceAsStream("/db/changelog/changes/sql/0001-legacy-schema-mysql.sql")
                    .readAllBytes(), StandardCharsets.UTF_8);
            for (String statement : schema.replaceAll("(?m)^--.*$", "").split(";")) {
                if (!statement.isBlank()) {
                    sql.execute(statement);
                }
            }
            // as the PHP application wrote them: zero dates, flags as tinyint, floats
            sql.execute("SET SESSION sql_mode = ''");
            sql.execute("INSERT INTO invo_folders (fold_id, fold_date, fold_name, fold_type, fold_wayToOurOffice, fold_comment) "
                    + "VALUES (7, '2019-03-04', 'Müller c. Müller', 1, 'recommandé par Me X', 'été'), "
                    + "(9, '0000-00-00', 'Sans type', 0, NULL, NULL)");
            sql.execute("INSERT INTO invo_customers (cust_id, cust_folder_id, cust_last_name, cust_is_billing, cust_ibs) "
                    + "VALUES (3, 7, 'Müller', 1, '2019-03-04')");
            sql.execute("INSERT INTO invo_honoraries (hono_id, hono_folder_id, hono_date, hono_minutes, hono_tariff, hono_amount) "
                    + "VALUES (11, 7, '2019-03-05', 90, 200, 300.5)");
            sql.execute("INSERT INTO invo_advances (adva_id, adva_fold_id, adva_amount, adva_cash, adva_cust_id) VALUES (4, 7, 150.25, 1, 3)");
            sql.execute("INSERT INTO book_orders (ord_id, ord_creditor, ord_amount, ord_day, ord_enabled) VALUES (2, 'Régie', 1450, 28, 0)");
            sql.execute("INSERT INTO invo_models (mode_id, mode_name, mode_content, mode_type) VALUES (1, 'Facture', '<p>Madame,</p>', 1)");
            sql.execute("INSERT INTO all_users (user_name, user_pswd, user_shortcut) VALUES ('mmb', '5ebe2294ecd0e0f08eab7690d2a6ee69', 'mmb')");
            sql.execute("INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('mmb', 'booking', 'tax_summary')");
        }
        try (Connection connection = postgresAdmin(); Statement sql = connection.createStatement()) {
            sql.execute("DROP SCHEMA public CASCADE");
            sql.execute("CREATE SCHEMA public");
        }
        try (Connection connection = target().getConnection()) {
            Database database = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(connection));
            new CommandScope(UpdateCommandStep.COMMAND_NAME)
                    .addArgumentValue(DbUrlConnectionArgumentsCommandStep.DATABASE_ARG, database)
                    .addArgumentValue(UpdateCommandStep.CHANGELOG_FILE_ARG, CHANGELOG)
                    .execute();
        }
    }

    @Test
    void copies_the_migrated_legacy_data_into_postgresql() throws Exception {
        Map<String, Long> copied = DatabaseImportRunner.importFrom(legacyUrl(), mysql.getUsername(), mysql.getPassword(), target());

        assertThat(copied).containsEntry("invo_folders", 2L).containsEntry("invo_customers", 1L)
                .containsEntry("invo_honoraries", 1L).containsEntry("book_vat_payments", 0L)
                // the changelog ran on the source before the copy: its grant for VAT payments came along
                .containsEntry("all_grants", 2L);
        assertThat(copied).as("24 legacy tables, the VAT payments, the bank entries and the two of the second factors").hasSize(28);
        try (Connection connection = target().getConnection(); Statement sql = connection.createStatement()) {
            try (ResultSet row = sql.executeQuery("SELECT fold_name, fold_date, fold_type, fold_waytoouroffice, fold_comment "
                    + "FROM invo_folders ORDER BY fold_id")) {
                row.next();
                assertThat(row.getString(1)).isEqualTo("Müller c. Müller");
                assertThat(row.getObject(2, LocalDate.class)).isEqualTo(LocalDate.of(2019, 3, 4));
                assertThat(row.getInt(3)).isEqualTo(1);
                assertThat(row.getString(4)).isEqualTo("recommandé par Me X");
                assertThat(row.getString(5)).isEqualTo("été");
                row.next();
                assertThat(row.getObject(2)).as("zero date").isNull();
                assertThat(row.getInt(3)).as("type set by 0008").isEqualTo(1);
            }
            try (ResultSet row = sql.executeQuery("SELECT cust_is_billing FROM invo_customers")) {
                row.next();
                assertThat(row.getBoolean(1)).isTrue();
            }
            try (ResultSet row = sql.executeQuery("SELECT ord_enabled, ord_amount, ord_day FROM book_orders")) {
                row.next();
                assertThat(row.getBoolean(1)).isFalse();
                assertThat(row.getFloat(2)).isEqualTo(1450f);
                assertThat(row.getInt(3)).isEqualTo(28);
            }
            try (ResultSet row = sql.executeQuery("SELECT adva_amount, adva_cash FROM invo_advances")) {
                row.next();
                assertThat(row.getFloat(1)).isEqualTo(150.25f);
                assertThat(row.getBoolean(2)).isTrue();
            }
            // new rows continue after the imported ids, and start at 1 in the tables that were empty
            sql.execute("INSERT INTO invo_folders (fold_name, fold_type) VALUES ('Nouveau', 1)");
            sql.execute("INSERT INTO invo_requests (req_folder_id) VALUES (7)");
            try (ResultSet row = sql.executeQuery("SELECT (SELECT MAX(fold_id) FROM invo_folders), (SELECT MAX(req_id) FROM invo_requests)")) {
                row.next();
                assertThat(row.getInt(1)).isEqualTo(10);
                assertThat(row.getInt(2)).isEqualTo(1);
            }
        }
    }

    @Test
    void refuses_a_target_that_holds_data() throws Exception {
        DatabaseImportRunner.importFrom(legacyUrl(), mysql.getUsername(), mysql.getPassword(), target());

        assertThatThrownBy(() -> DatabaseImportRunner.importFrom(legacyUrl(), mysql.getUsername(), mysql.getPassword(), target()))
                .hasMessageContaining("The target is not empty").hasMessageContaining("invo_folders");
    }

    @Test
    void writes_nothing_when_the_source_has_a_column_the_target_lacks() throws Exception {
        try (Connection connection = legacy(); Statement sql = connection.createStatement()) {
            sql.execute("SET SESSION sql_mode = ''"); // the zero date of the folders
            sql.execute("ALTER TABLE invo_folders ADD COLUMN fold_secret varchar(10)");
        }

        assertThatThrownBy(() -> DatabaseImportRunner.importFrom(legacyUrl(), mysql.getUsername(), mysql.getPassword(), target()))
                .hasMessageContaining("invo_folders: columns only in the source [fold_secret]");
        try (Connection connection = target().getConnection(); Statement sql = connection.createStatement();
             ResultSet row = sql.executeQuery("SELECT COUNT(*) FROM all_users")) {
            row.next();
            assertThat(row.getInt(1)).isZero();
        }
    }

    @Test
    void reads_mysql_zero_dates_as_null() {
        assertThat(DatabaseImportRunner.sourceUrl("jdbc:mysql://db:3306/lexora"))
                .isEqualTo("jdbc:mysql://db:3306/lexora?zeroDateTimeBehavior=CONVERT_TO_NULL&characterEncoding=UTF-8");
        assertThat(DatabaseImportRunner.sourceUrl("jdbc:mysql://db/lexora?useSSL=false"))
                .endsWith("?useSSL=false&zeroDateTimeBehavior=CONVERT_TO_NULL&characterEncoding=UTF-8");
        assertThat(DatabaseImportRunner.sourceUrl("jdbc:mysql://db/lexora?zeroDateTimeBehavior=EXCEPTION"))
                .isEqualTo("jdbc:mysql://db/lexora?zeroDateTimeBehavior=EXCEPTION");
    }

    private static String legacyUrl() {
        return "jdbc:mysql://" + mysql.getHost() + ":" + mysql.getMappedPort(3306) + "/legacy";
    }

    private static Connection legacy() throws SQLException {
        return DriverManager.getConnection(legacyUrl(), mysql.getUsername(), mysql.getPassword());
    }

    private static Connection mysqlRoot() throws SQLException {
        return DriverManager.getConnection("jdbc:mysql://" + mysql.getHost() + ":" + mysql.getMappedPort(3306) + "/",
                "root", mysql.getPassword());
    }

    private static Connection postgresAdmin() throws SQLException {
        return DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
    }

    private static DriverManagerDataSource target() {
        return new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
    }
}
