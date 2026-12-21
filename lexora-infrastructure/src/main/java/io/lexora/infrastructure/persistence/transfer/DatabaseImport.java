package io.lexora.infrastructure.persistence.transfer;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Copies every table of a Lexora database (the legacy MySQL one) into an empty PostgreSQL database that Liquibase
 * created with the same changelog.
 * <p>
 * Both databases must be at the same version of the changelog: the source is brought up to date first (see
 * {@link DatabaseImportRunner}), so that its data corrections are applied before the copy and not after. The tables
 * and columns of the target are copied, and the source must hold all of them and nothing more, so that no column is
 * lost in silence. Values are converted to the type of the target column (MySQL flags to booleans, MySQL floats to
 * reals); MySQL zero dates are read as null. The copy is one transaction: it is complete, or nothing is written.
 * Afterwards the id sequences restart after the highest id copied, and the rows are counted on both sides.
 */
public final class DatabaseImport {

    private static final Set<String> LIQUIBASE_TABLES = Set.of("databasechangelog", "databasechangeloglock");
    private static final int BATCH = 500;

    private DatabaseImport() {
    }

    /** Copies {@code source} into {@code target}, which must be an empty PostgreSQL database; returns the rows per table. */
    public static Map<String, Long> copy(Connection source, Connection target) throws SQLException {
        if (!target.getMetaData().getDatabaseProductName().equals("PostgreSQL")) {
            throw new IllegalStateException("The import writes to PostgreSQL only, not to "
                    + target.getMetaData().getDatabaseProductName());
        }
        List<String> tables = tables(target);
        checkEmpty(target, tables);
        Map<String, List<Column>> columns = new LinkedHashMap<>();
        for (String table : tables) {
            columns.put(table, columnsOf(target, source, table));
        }
        checkNoTableLeftOut(source, tables);

        boolean autoCommit = target.getAutoCommit();
        target.setAutoCommit(false);
        try {
            Map<String, Long> copied = new LinkedHashMap<>();
            for (String table : tables) {
                copied.put(table, copyTable(source, target, table, columns.get(table)));
            }
            restartSequences(target, tables);
            for (String table : tables) {
                long inSource = count(source, table);
                long inTarget = count(target, table);
                if (inSource != inTarget || inTarget != copied.get(table)) {
                    throw new IllegalStateException("%s: %d rows in the source, %d copied, %d in the target"
                            .formatted(table, inSource, copied.get(table), inTarget));
                }
            }
            target.commit();
            return copied;
        } catch (SQLException | RuntimeException e) {
            target.rollback();
            throw e;
        } finally {
            target.setAutoCommit(autoCommit);
        }
    }

    private record Column(String name, int targetType) {
    }

    /** The application tables of the target's schema, Liquibase's own left out. */
    private static List<String> tables(Connection target) throws SQLException {
        List<String> tables = new ArrayList<>();
        try (ResultSet rows = target.getMetaData().getTables(target.getCatalog(), target.getSchema(), "%",
                new String[]{"TABLE"})) {
            while (rows.next()) {
                String table = rows.getString("TABLE_NAME").toLowerCase(Locale.ROOT);
                if (!LIQUIBASE_TABLES.contains(table)) {
                    tables.add(table);
                }
            }
        }
        tables.sort(null);
        if (tables.isEmpty()) {
            throw new IllegalStateException("The target has no tables: start Lexora on it once, so that Liquibase creates them");
        }
        return tables;
    }

    private static void checkEmpty(Connection target, List<String> tables) throws SQLException {
        List<String> filled = new ArrayList<>();
        for (String table : tables) {
            if (count(target, table) > 0) {
                filled.add(table);
            }
        }
        if (!filled.isEmpty()) {
            throw new IllegalStateException("The target is not empty, nothing was imported. Tables with rows: " + filled);
        }
    }

    /** The target's columns of {@code table}, after checking that the source has exactly the same ones. */
    private static List<Column> columnsOf(Connection target, Connection source, String table) throws SQLException {
        List<Column> columns = new ArrayList<>();
        DatabaseMetaData metaData = target.getMetaData();
        try (ResultSet rows = metaData.getColumns(target.getCatalog(), target.getSchema(), table, "%")) {
            while (rows.next()) {
                columns.add(new Column(rows.getString("COLUMN_NAME").toLowerCase(Locale.ROOT), rows.getInt("DATA_TYPE")));
            }
        }
        Set<String> inSource = new LinkedHashSet<>();
        try (Statement sql = source.createStatement();
             ResultSet rows = sql.executeQuery("SELECT * FROM " + table + " WHERE 1 = 0")) {
            ResultSetMetaData shape = rows.getMetaData();
            for (int i = 1; i <= shape.getColumnCount(); i++) {
                inSource.add(shape.getColumnName(i).toLowerCase(Locale.ROOT));
            }
        } catch (SQLException e) {
            throw new IllegalStateException("The source has no table " + table + " (" + e.getMessage() + ")", e);
        }
        Set<String> inTarget = new LinkedHashSet<>();
        columns.forEach(column -> inTarget.add(column.name()));
        if (!inSource.equals(inTarget)) {
            Set<String> onlySource = new TreeSet<>(inSource);
            onlySource.removeAll(inTarget);
            Set<String> onlyTarget = new TreeSet<>(inTarget);
            onlyTarget.removeAll(inSource);
            throw new IllegalStateException("%s: columns only in the source %s, only in the target %s. Are both at the same changelog version?"
                    .formatted(table, onlySource, onlyTarget));
        }
        return columns;
    }

    private static void checkNoTableLeftOut(Connection source, List<String> tables) throws SQLException {
        Set<String> leftOut = new TreeSet<>();
        try (ResultSet rows = source.getMetaData().getTables(source.getCatalog(), source.getSchema(), "%",
                new String[]{"TABLE"})) {
            while (rows.next()) {
                String table = rows.getString("TABLE_NAME").toLowerCase(Locale.ROOT);
                if (!LIQUIBASE_TABLES.contains(table) && !tables.contains(table)) {
                    leftOut.add(table);
                }
            }
        }
        if (!leftOut.isEmpty()) {
            throw new IllegalStateException("Tables of the source that the target does not have: " + leftOut);
        }
    }

    private static long copyTable(Connection source, Connection target, String table, List<Column> columns)
            throws SQLException {
        String names = String.join(", ", columns.stream().map(Column::name).toList());
        String marks = String.join(", ", columns.stream().map(column -> "?").toList());
        long copied = 0;
        try (Statement read = source.createStatement();
             ResultSet rows = read.executeQuery("SELECT " + names + " FROM " + table);
             PreparedStatement write = target.prepareStatement("INSERT INTO " + table + " (" + names + ") VALUES (" + marks + ")")) {
            while (rows.next()) {
                for (int i = 0; i < columns.size(); i++) {
                    transfer(rows, write, i + 1, columns.get(i).targetType());
                }
                write.addBatch();
                if (++copied % BATCH == 0) {
                    write.executeBatch();
                }
            }
            write.executeBatch();
        } catch (SQLException e) {
            throw new SQLException("Copying " + table + " failed after " + copied + " rows: " + e.getMessage(), e);
        }
        return copied;
    }

    /** Reads column {@code i} of the source row as the type of the target column, and binds it. */
    private static void transfer(ResultSet row, PreparedStatement write, int i, int targetType) throws SQLException {
        Object value = switch (targetType) {
            case Types.BOOLEAN, Types.BIT -> row.getBoolean(i);
            case Types.DATE -> row.getObject(i, LocalDate.class);
            case Types.REAL -> row.getFloat(i);
            case Types.FLOAT, Types.DOUBLE -> row.getDouble(i);
            case Types.SMALLINT, Types.TINYINT, Types.INTEGER -> row.getInt(i);
            default -> row.getObject(i);
        };
        if (row.wasNull()) {
            write.setNull(i, targetType);
        } else {
            write.setObject(i, value, targetType == Types.BIT ? Types.BOOLEAN : targetType);
        }
    }

    /** Each serial column continues after the highest id copied (or at 1 in an empty table). */
    private static void restartSequences(Connection target, List<String> tables) throws SQLException {
        for (String table : tables) {
            try (ResultSet rows = target.getMetaData().getColumns(target.getCatalog(), target.getSchema(), table, "%")) {
                List<String> serials = new ArrayList<>();
                while (rows.next()) {
                    String fallback = rows.getString("COLUMN_DEF");
                    if (fallback != null && fallback.startsWith("nextval(")) {
                        serials.add(rows.getString("COLUMN_NAME"));
                    }
                }
                for (String column : serials) {
                    try (Statement sql = target.createStatement()) {
                        sql.execute("SELECT setval(pg_get_serial_sequence('%1$s', '%2$s'), COALESCE(MAX(%2$s), 1), MAX(%2$s) IS NOT NULL) FROM %1$s"
                                .formatted(table, column));
                    }
                }
            }
        }
    }

    private static long count(Connection connection, String table) throws SQLException {
        try (Statement sql = connection.createStatement(); ResultSet rows = sql.executeQuery("SELECT COUNT(*) FROM " + table)) {
            rows.next();
            return rows.getLong(1);
        }
    }
}
