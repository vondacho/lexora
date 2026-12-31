package io.lexora.infrastructure.security.token;

import io.lexora.infrastructure.security.SecurityProperties;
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
 * Slows down password guessing, by the login and by HTTP Basic: after {@value #MAX_FAILURES} failed logins of one
 * user name within {@link #WINDOW}, logins of that name are refused for {@link #PAUSE}; a successful login clears
 * the count. The same holds for the failures from one address, whatever the names, with a higher limit
 * ({@code lexora.security.max-failures-per-address}) since an office shares one address; a success does not clear
 * those, or an attacker with an account would.
 */
@Component
public class LoginThrottle {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final Duration PAUSE = Duration.ofMinutes(5);
    /** Beyond so many names and addresses, those without a recent failure are forgotten. */
    private static final int PURGE_ABOVE = 1_000;

    private final Clock clock;
    private final int maxPerAddress;
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();

    LoginThrottle(Clock clock, SecurityProperties properties) {
        this.clock = clock;
        this.maxPerAddress = properties.maxFailuresPerAddress();
    }

    /** Seconds until a login of this name from this address is accepted again, 0 when neither is paused. */
    public long secondsToWait(String username, String address) {
        long name = secondsToWait(nameKey(username), MAX_FAILURES);
        return maxPerAddress == 0 ? name : Math.max(name, secondsToWait(addressKey(address), maxPerAddress));
    }

    public void failed(String username, String address) {
        if (failures.size() > PURGE_ABOVE) {
            purge();
        }
        add(nameKey(username));
        if (maxPerAddress > 0) {
            add(addressKey(address));
        }
    }

    public void succeeded(String username) {
        failures.remove(nameKey(username));
    }

    private long secondsToWait(String key, int limit) {
        Deque<Instant> list = failures.get(key);
        if (list == null) {
            return 0;
        }
        Instant now = clock.instant();
        synchronized (list) {
            dropOld(list, now);
            return list.size() < limit ? 0
                    : Math.max(0, Duration.between(now, list.peekLast().plus(PAUSE)).toSeconds());
        }
    }

    private void add(String key) {
        // within compute, so that a purge at the same time does not lose the failure
        failures.compute(key, (k, known) -> {
            Deque<Instant> list = known == null ? new ArrayDeque<>() : known;
            synchronized (list) {
                Instant now = clock.instant();
                dropOld(list, now);
                list.addLast(now);
            }
            return list;
        });
    }

    private void purge() {
        Instant now = clock.instant();
        for (String key : failures.keySet()) {
            failures.computeIfPresent(key, (k, list) -> {
                synchronized (list) {
                    dropOld(list, now);
                    return list.isEmpty() ? null : list;
                }
            });
        }
    }

    private static void dropOld(Deque<Instant> list, Instant now) {
        Instant from = now.minus(WINDOW);
        while (!list.isEmpty() && list.peekFirst().isBefore(from)) {
            list.pollFirst();
        }
    }

    private static String nameKey(String username) {
        return "name " + (username == null ? "" : username.strip().toLowerCase(Locale.ROOT));
    }

    private static String addressKey(String address) {
        return "address " + address;
    }
}
