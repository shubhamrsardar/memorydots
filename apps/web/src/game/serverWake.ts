/**
 * What the landing board knows about the game server, found by asking its health check.
 *
 * A free host goes to sleep when idle and takes up to a minute to wake, so the first answer can be slow or
 * missing. Asking early also starts the wake-up before the player chooses Remote.
 */
export type ServerHealth =
    | "checking" // just asked: say nothing yet
    | "waking" // no good answer for a few seconds: probably starting up
    | "ready"
    | "unreachable"; // no good answer after trying for a long time

export interface WatchOptions {
    /** How long without an answer before saying the server is waking up. */
    slowAfterMs?: number;
    /** How long between attempts while there is no good answer. */
    retryMs?: number;
    /** How long to keep trying before saying it cannot be reached. */
    giveUpAfterMs?: number;
    /** How long one attempt may take before it is cut off and tried again. */
    attemptTimeoutMs?: number;
    fetchFn?: typeof fetch;
}

/**
 * Starts asking `healthUrl` until it answers "ok", reporting each change of state, and returns a function
 * that stops it. An answer that is not "ok" (a host's "starting up" page), a failure and a hang all count as
 * "no good answer yet". The page's address must be allowed by the server's CORS setting; if it is not, the
 * answers cannot be read and this ends as "unreachable", which is also how the game itself would fail.
 */
export function watchServer(healthUrl: string, onChange: (health: ServerHealth) => void, options: WatchOptions = {}): () => void {
    const slowAfterMs = options.slowAfterMs ?? 3_000;
    const retryMs = options.retryMs ?? 3_000;
    const giveUpAfterMs = options.giveUpAfterMs ?? 90_000;
    const attemptTimeoutMs = options.attemptTimeoutMs ?? 10_000;
    const fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));

    const started = Date.now();
    let stopped = false;
    let health: ServerHealth = "checking";
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let controller: AbortController | null = null;

    const set = (next: ServerHealth): void => {
        if (stopped || next === health) return;
        health = next;
        onChange(next);
    };
    const later = (ms: number, fn: () => void): void => {
        const id = setTimeout(() => {
            timers.delete(id);
            fn();
        }, ms);
        timers.add(id);
    };

    async function attempt(): Promise<void> {
        controller = new AbortController();
        const cutOff = setTimeout(() => controller?.abort(), attemptTimeoutMs);
        let good = false;
        try {
            const res = await fetchFn(healthUrl, { cache: "no-store", signal: controller.signal });
            good = res.ok && (await res.text()).trim() === "ok";
        } catch {
            good = false;
        } finally {
            clearTimeout(cutOff);
        }
        if (stopped) return;
        if (good) {
            set("ready");
        } else if (Date.now() - started >= giveUpAfterMs) {
            set("unreachable");
        } else {
            later(retryMs, () => void attempt());
        }
    }

    onChange(health);
    later(slowAfterMs, () => {
        if (health === "checking") set("waking");
    });
    void attempt();

    return () => {
        stopped = true;
        controller?.abort();
        for (const id of timers) clearTimeout(id);
        timers.clear();
    };
}

/**
 * The quiet line on the landing board about Remote, or null when there is nothing to say. Local and Bot do
 * not need the server, so this never replaces the main message.
 */
export function serverNote(health: ServerHealth, online: boolean): string | null {
    if (!online) return "You're offline. Remote needs a connection.";
    switch (health) {
        case "waking":
            return "Waking the server for Remote, about a minute";
        case "unreachable":
            return "Can't reach the server. Remote isn't available right now.";
        default:
            return null;
    }
}
