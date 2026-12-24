/**
 * A burst allowance that refills steadily: `capacity` messages at once, then `perSecond` more each second.
 * Used per connection, so a screen that floods the server is cut off while a person tapping never notices.
 */
export class TokenBucket {
    private tokens: number;
    private last: number;

    constructor(private readonly capacity: number, private readonly perSecond: number, now: number = Date.now()) {
        this.tokens = capacity;
        this.last = now;
    }

    /** Spend one; false if none is left. */
    take(now: number = Date.now()): boolean {
        this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.perSecond);
        this.last = now;
        if (this.tokens < 1) return false;
        this.tokens -= 1;
        return true;
    }
}

/** At most `max` events per key in any `windowMs`. Used per address for opening halls. */
export class SlidingWindowLimiter {
    private readonly events = new Map<string, number[]>();

    constructor(private readonly max: number, private readonly windowMs: number) {}

    /** Whether one more event would be allowed now. Records nothing. */
    check(key: string, now: number = Date.now()): boolean {
        return this.recent(key, now).length < this.max;
    }

    /** Records an event that has happened. */
    record(key: string, now: number = Date.now()): void {
        const recent = this.recent(key, now);
        recent.push(now);
        this.events.set(key, recent);
        if (this.events.size > 1_000) this.sweep(now); // keep the table from growing without bound
    }

    /** Records an event and returns true if it is allowed; a refused event is not recorded. */
    allow(key: string, now: number = Date.now()): boolean {
        if (!this.check(key, now)) return false;
        this.record(key, now);
        return true;
    }

    private recent(key: string, now: number): number[] {
        return (this.events.get(key) ?? []).filter((t) => t > now - this.windowMs);
    }

    private sweep(now: number): void {
        for (const [key, times] of this.events) {
            if (times.every((t) => t <= now - this.windowMs)) this.events.delete(key);
        }
    }
}
