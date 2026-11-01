package io.lexora.infrastructure.acceptance;

import org.junit.platform.suite.api.IncludeEngines;
import org.junit.platform.suite.api.SelectClasspathResource;
import org.junit.platform.suite.api.Suite;

/**
 * Runs the acceptance scenarios of {@code src/test/resources/features} with Cucumber, as part of {@code mvn verify}.
 * Glue and report settings are in {@code junit-platform.properties}; the HTML report is
 * {@code target/cucumber/backend.html}.
 */
@Suite
@IncludeEngines("cucumber")
@SelectClasspathResource("features")
class AcceptanceTest {
}
