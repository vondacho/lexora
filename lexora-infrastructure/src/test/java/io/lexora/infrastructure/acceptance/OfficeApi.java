package io.lexora.infrastructure.acceptance;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;

/**
 * The REST API as the office uses it during one scenario, with what the scenario has named so far: its folder, its
 * clients by full name, the last invoice and request, and the last response.
 */
public class OfficeApi {

    /** User of the test data with every grant. */
    static final String OFFICE_USER = "tester";
    static final String OFFICE_PASSWORD = "secret";

    private final MockMvc mvc;
    private String user = OFFICE_USER;
    private String password = OFFICE_PASSWORD;

    private MockHttpServletResponse last;
    private long folderId;
    private final Map<String, Long> clients = new HashMap<>();
    private Long invoiceId;
    private Long requestId;
    private Long sessionId;

    OfficeApi(MockMvc mvc) {
        this.mvc = mvc;
    }

    /** Calls the API as another user from now on. */
    void signedInAs(String user, String password) {
        this.user = user;
        this.password = password;
    }

    MockHttpServletResponse get(String path) {
        return send(MockMvcRequestBuilders.get(path), null);
    }

    MockHttpServletResponse post(String path, String json) {
        return send(MockMvcRequestBuilders.post(path), json);
    }

    MockHttpServletResponse put(String path, String json) {
        return send(MockMvcRequestBuilders.put(path), json);
    }

    MockHttpServletResponse delete(String path) {
        return send(MockMvcRequestBuilders.delete(path), null);
    }

    MockHttpServletResponse last() {
        return last;
    }

    String lastBody() {
        return body(last);
    }

    // what the scenario named; reached through methods because the bean is a scenario-scoped proxy

    long folderId() {
        return folderId;
    }

    void folderId(long id) {
        folderId = id;
    }

    Long invoiceId() {
        return invoiceId;
    }

    void invoiceId(long id) {
        invoiceId = id;
    }

    Long requestId() {
        return requestId;
    }

    void requestId(long id) {
        requestId = id;
    }

    Long sessionId() {
        return sessionId;
    }

    void sessionId(long id) {
        sessionId = id;
    }

    void client(String fullName, long id) {
        clients.put(fullName, id);
    }

    Collection<Long> clientIds() {
        return clients.values();
    }

    long client(String fullName) {
        Long id = clients.get(fullName);
        if (id == null) {
            throw new IllegalStateException("No client named " + fullName + " in this scenario");
        }
        return id;
    }

    private MockHttpServletResponse send(MockHttpServletRequestBuilder request, String json) {
        request.with(httpBasic(user, password));
        if (json != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        try {
            last = mvc.perform(request).andReturn().getResponse();
            return last;
        } catch (Exception e) {
            throw new IllegalStateException("Could not call " + request, e);
        }
    }

    static String body(MockHttpServletResponse response) {
        try {
            return response.getContentAsString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static long id(MockHttpServletResponse response, String path) {
        return ((Number) JsonPath.read(body(response), path)).longValue();
    }

    static BigDecimal amount(MockHttpServletResponse response, String path) {
        return new BigDecimal(JsonPath.read(body(response), path).toString()).setScale(2);
    }

    static <T> T read(MockHttpServletResponse response, String path) {
        return JsonPath.read(body(response), path);
    }
}
