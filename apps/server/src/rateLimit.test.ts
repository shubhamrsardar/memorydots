import { describe, expect, test } from "vitest";
import { SlidingWindowLimiter, TokenBucket } from "./rateLimit";

describe("TokenBucket", () => {
    test("allows a burst up to its capacity, then refuses", () => {
        const bucket = new TokenBucket(3, 1, 0);
        expect([bucket.take(0), bucket.take(0), bucket.take(0), bucket.take(0)]).toEqual([true, true, true, false]);
    });

    test("refills steadily: one more per 1/rate seconds", () => {
        const bucket = new TokenBucket(2, 2, 0);
        bucket.take(0);
        bucket.take(0);
        expect(bucket.take(100)).toBe(false); // 0.2 of a token back
        expect(bucket.take(500)).toBe(true); // one whole token back
        expect(bucket.take(500)).toBe(false);
    });

    test("never holds more than its capacity, however long it rests", () => {
        const bucket = new TokenBucket(2, 10, 0);
        expect([bucket.take(60_000), bucket.take(60_000), bucket.take(60_000)]).toEqual([true, true, false]);
    });
});

describe("SlidingWindowLimiter", () => {
    test("allows up to the maximum in a window, then refuses", () => {
        const limiter = new SlidingWindowLimiter(2, 1_000);
        expect([limiter.allow("a", 0), limiter.allow("a", 10), limiter.allow("a", 20)]).toEqual([true, true, false]);
    });

    test("allows again once the earliest event has left the window", () => {
        const limiter = new SlidingWindowLimiter(2, 1_000);
        limiter.allow("a", 0);
        limiter.allow("a", 500);
        expect(limiter.allow("a", 999)).toBe(false);
        expect(limiter.allow("a", 1_001)).toBe(true); // the one at 0 has expired
    });

    test("a refused event is not recorded, so refusing does not extend the lock", () => {
        const limiter = new SlidingWindowLimiter(1, 1_000);
        limiter.allow("a", 0);
        limiter.allow("a", 900); // refused
        expect(limiter.allow("a", 1_001)).toBe(true);
    });

    test("check looks without recording, and record counts without checking", () => {
        const limiter = new SlidingWindowLimiter(2, 1_000);
        expect([limiter.check("a", 0), limiter.check("a", 0), limiter.check("a", 0)]).toEqual([true, true, true]);
        limiter.record("a", 0);
        limiter.record("a", 1);
        expect(limiter.check("a", 2)).toBe(false);
        expect(limiter.check("a", 1_001)).toBe(true); // the first has expired
    });

    test("keeps each key apart", () => {
        const limiter = new SlidingWindowLimiter(1, 1_000);
        expect(limiter.allow("a", 0)).toBe(true);
        expect(limiter.allow("b", 0)).toBe(true);
        expect(limiter.allow("a", 1)).toBe(false);
    });

    test("does not let the table grow without bound", () => {
        const limiter = new SlidingWindowLimiter(1, 1_000);
        for (let i = 0; i < 1_500; i++) limiter.allow(`ip-${i}`, 0);
        // A new key long after: the sweep removes the expired ones, and nothing breaks.
        expect(limiter.allow("fresh", 5_000)).toBe(true);
        expect(limiter.allow("ip-0", 5_000)).toBe(true);
    });
});
