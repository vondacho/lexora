package io.lexora.infrastructure.acceptance;

import io.cucumber.spring.CucumberContextConfiguration;
import io.cucumber.spring.ScenarioScope;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The application the scenarios run against: the whole Spring context on the in-memory H2 test database, called
 * through MockMvc like the API tests. Each scenario gets a fresh {@link OfficeApi}; the database is shared, so every
 * scenario opens its own folder.
 */
@CucumberContextConfiguration
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CucumberSpringConfiguration {

    @TestConfiguration
    static class ScenarioBeans {

        @Bean
        @ScenarioScope
        OfficeApi officeApi(MockMvc mvc) {
            return new OfficeApi(mvc);
        }
    }
}
