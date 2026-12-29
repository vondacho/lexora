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
 * Slows down password guessing, by the login and by HTTP Basic: after {@value #MAX_FAILURES} failed logins of one user name within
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
        long seconds = secondsToWait(username);
        if (seconds > 0) {
            throw new DomainException(ErrorCode.TOO_MANY_ATTEMPTS, "Too many failed logins for this user name")
                    .with("retryAfterSeconds", seconds);
        }
    }

    /** Seconds until a login of this name is accepted again, 0 when it is not paused. */
    public long secondsToWait(String username) {
        Deque<Instant> list = failures.get(key(username));
        if (list == null) {
            return 0;
        }
        Instant now = clock.instant();
        Instant from = now.minus(WINDOW);
        synchronized (list) {
            while (!list.isEmpty() && list.peekFirst().isBefore(from)) {
                list.pollFirst();
            }
            return list.size() < MAX_FAILURES ? 0
                    : Math.max(0, Duration.between(now, list.peekLast().plus(PAUSE)).toSeconds());
        }
    }

    public void failed(String username) {
        Deque<Instant> list = failures.computeIfAbsent(key(username), k -> new ArrayDeque<>());
        synchronized (list) {
            list.addLast(clock.instant());
        }
    }

    public void succeeded(String username) {
        failures.remove(key(username));
    }

    private static String key(String username) {
        return username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
    }
}
