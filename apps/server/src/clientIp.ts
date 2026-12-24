type Headers = Record<string, string | string[] | undefined>;

/**
 * Works out the address a connection really came from, for rate limiting.
 *
 * Behind the host's proxy the socket's own address is the proxy's, and the real one is in `X-Forwarded-For`,
 * a list the client can start with anything it likes while each proxy adds the address it saw to the END.
 * So the only entries to trust are the last `trustedHops` ones: with one trusted proxy, the last entry.
 * With no trusted proxy (local development) the header is ignored and the socket's address is used.
 */
export function clientIp(headers: Headers, remoteAddress: string | undefined, trustedHops: number): string {
    if (trustedHops > 0) {
        const raw = headers["x-forwarded-for"];
        const text = Array.isArray(raw) ? raw.join(",") : raw;
        const entries = (text ?? "").split(",").map((e) => e.trim()).filter((e) => e.length > 0);
        if (entries.length >= trustedHops) return entries[entries.length - trustedHops].slice(0, 64);
    }
    return (remoteAddress ?? "unknown").slice(0, 64);
}
