import { CREATES_PER_WINDOW } from "./limits";

export interface ServerConfig {
    port: number;
    /** Websites whose pages may open a connection. A request from any other website is refused. */
    allowedOrigins: string[];
    /** How many proxies sit in front of the server and can be trusted to write `X-Forwarded-For` (0 in development). */
    trustedProxyHops: number;
    /** New halls one address may open per 10 minutes. */
    createsPerWindow: number;
    /** Log the address headers of the first few connections, to check the proxy setting on a new host. */
    logProxyHeaders: boolean;
    /** True when ALLOWED_ORIGINS was not set and the development default is in use. */
    usingDefaultOrigins: boolean;
}

const DEFAULT_ORIGIN = "http://localhost:3000";

function integer(name: string, raw: string | undefined, fallback: number, min: number, max: number): number {
    if (raw === undefined || raw.trim() === "") return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${name} must be a whole number from ${min} to ${max}, not "${raw}"`);
    }
    return value;
}

/**
 * Reads the settings from environment variables and refuses to start on a bad one, so a typo is found when
 * the server starts and not when the first player arrives.
 *
 * ALLOWED_ORIGINS has no production switch on purpose: if it is forgotten on the host, only the local
 * development page is allowed, the real site is refused loudly, and nothing is left open by accident.
 */
export function loadConfig(env: Record<string, string | undefined>): ServerConfig {
    const rawOrigins = (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter((o) => o !== "");
    for (const origin of rawOrigins) {
        if (!/^https?:\/\/[^/\s]+$/.test(origin)) {
            throw new Error(`ALLOWED_ORIGINS has "${origin}", which is not an origin like https://example.com`);
        }
    }
    const usingDefaultOrigins = rawOrigins.length === 0;
    return {
        port: integer("PORT", env.PORT, 8080, 0, 65_535),
        allowedOrigins: usingDefaultOrigins ? [DEFAULT_ORIGIN] : rawOrigins,
        trustedProxyHops: integer("TRUSTED_PROXY_HOPS", env.TRUSTED_PROXY_HOPS, 0, 0, 5),
        createsPerWindow: integer("CREATES_PER_WINDOW", env.CREATES_PER_WINDOW, CREATES_PER_WINDOW, 1, 1_000),
        logProxyHeaders: env.LOG_PROXY_HEADERS === "1" || env.LOG_PROXY_HEADERS === "true",
        usingDefaultOrigins,
    };
}
