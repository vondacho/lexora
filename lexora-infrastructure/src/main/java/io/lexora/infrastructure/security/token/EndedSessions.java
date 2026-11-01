package io.lexora.infrastructure.security.token;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Sessions ended by a logout, kept in memory until they would have ended anyway: their tokens are refused. A restart
 * forgets them, but it also changes the signing key unless one is configured.
 */
@Component
public class EndedSessions {

    private final Clock clock;
    private final Map<String, Instant> ended = new ConcurrentHashMap<>();

    EndedSessions(Clock clock) {
        this.clock = clock;
    }

    void end(String sessionId, Instant sessionEnd) {
        purge();
        ended.put(sessionId, sessionEnd);
    }

    boolean isEnded(String sessionId) {
        return sessionId != null && ended.containsKey(sessionId);
    }

    private void purge() {
        Instant now = clock.instant();
        ended.values().removeIf(end -> end.isBefore(now));
    }
}
