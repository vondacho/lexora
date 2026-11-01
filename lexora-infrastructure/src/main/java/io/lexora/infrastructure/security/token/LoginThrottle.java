package io.lexora.infrastructure.security.token;

import io.lexora.domain.shared.DomainException;
import io.lexora.domain.shared.ErrorCode;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Slows down password guessing: after {@value #MAX_FAILURES} failed logins of one user name within
 * {@link #WINDOW}, logins of that name are refused for {@link #PAUSE}. A successful login clears the count.
 */
@Component
public class LoginThrottle {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final Duration PAUSE = Duration.ofMinutes(5);

    private final Clock clock;
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();

    LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    /** @throws DomainException TOO_MANY_ATTEMPTS while the name is paused */
    public void check(String username) {
        Deque<Instant> recent = recent(username);
        if (recent.size() >= MAX_FAILURES) {
            Instant until = recent.peekLast().plus(PAUSE);
            long seconds = Duration.between(clock.instant(), until).toSeconds();
            if (seconds > 0) {
                throw new DomainException(ErrorCode.TOO_MANY_ATTEMPTS, "Too many failed logins for this user name")
                        .with("retryAfterSeconds", seconds);
            }
        }
    }

    public void failed(String username) {
        failures.computeIfAbsent(key(username), k -> new ArrayDeque<>()).addLast(clock.instant());
    }

    public void succeeded(String username) {
        failures.remove(key(username));
    }

    private Deque<Instant> recent(String username) {
        Deque<Instant> list = failures.getOrDefault(key(username), new ArrayDeque<>());
        Instant from = clock.instant().minus(WINDOW);
        synchronized (list) {
            while (!list.isEmpty() && list.peekFirst().isBefore(from)) {
                list.pollFirst();
            }
        }
        return list;
    }

    private static String key(String username) {
        return username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
    }
}
