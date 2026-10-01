package com.datingapp.security;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory guard against brute force and request floods.
 *
 * <p>State lives in this JVM only, which matches the single-instance deployment the
 * application already requires for its in-memory match queue. Nothing sensitive is
 * stored here: keys are IP addresses, emails, and fixed prefixes, and they expire.
 */
@Component
public class RateLimitService {

    private record Window(long resetAt, AtomicInteger count) {
    }

    private record Block(long until) {
    }

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Block> blocks = new ConcurrentHashMap<>();

    /** Consumes one slot; returns false once {@code limit} calls happened inside the window. */
    public boolean tryConsume(String key, int limit, Duration window) {
        long now = System.currentTimeMillis();
        Window current = windows.compute(key, (ignored, existing) -> {
            if (existing == null || existing.resetAt() <= now) {
                return new Window(now + window.toMillis(), new AtomicInteger(1));
            }
            existing.count().incrementAndGet();
            return existing;
        });
        purge(now);
        return current.count().get() <= limit;
    }

    /** Records a failed attempt and starts a block once {@code threshold} failures pile up. */
    public void fail(String key, int threshold, Duration blockFor) {
        long now = System.currentTimeMillis();
        Window current = windows.compute(key, (ignored, existing) -> {
            if (existing == null || existing.resetAt() <= now) {
                return new Window(now + blockFor.toMillis(), new AtomicInteger(1));
            }
            existing.count().incrementAndGet();
            return existing;
        });
        if (current.count().get() >= threshold) {
            blocks.put(key, new Block(now + blockFor.toMillis()));
        }
    }

    public boolean isBlocked(String key) {
        Block block = blocks.get(key);
        if (block == null) {
            return false;
        }
        if (block.until() <= System.currentTimeMillis()) {
            blocks.remove(key);
            return false;
        }
        return true;
    }

    /** Whole seconds left on an active block, or 0 when the key is not blocked. */
    public long blockedSeconds(String key) {
        Block block = blocks.get(key);
        if (block == null) {
            return 0;
        }
        long remaining = block.until() - System.currentTimeMillis();
        return remaining > 0 ? Math.max(1, remaining / 1000) : 0;
    }

    /** Clears counters and blocks for a key; used after a successful login. */
    public void clear(String key) {
        windows.remove(key);
        blocks.remove(key);
    }

    private void purge(long now) {
        if (windows.size() < 512 && blocks.size() < 512) {
            return;
        }
        windows.entrySet().removeIf(entry -> entry.getValue().resetAt() <= now);
        blocks.entrySet().removeIf(entry -> entry.getValue().until() <= now);
    }
}
