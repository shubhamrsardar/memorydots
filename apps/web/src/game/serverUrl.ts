const LOCAL_DEFAULT_HOST = "localhost";
const SERVER_PORT = 8080;

/**
 * Where the game server is. In a production build it must be set (`NEXT_PUBLIC_SERVER_URL`), because a
 * silent fallback to localhost would send every player to a server that is not there; it returns null when it
 * is missing in production, so the screen can say so.
 *
 * In development it defaults to the local server on port 8080 *of the machine the page came from*: opened as
 * localhost it is localhost, and opened from a phone as http://192.168.1.20:3000 it is 192.168.1.20, so a phone
 * on the same Wi-Fi reaches the development server with no setting at all.
 */
export function resolveServerUrl(configured: string | undefined, isProduction: boolean, pageHost?: string): string | null {
    const value = configured?.trim();
    if (value) return value;
    if (isProduction) return null;
    const host = pageHost !== undefined && /^[A-Za-z0-9.:[\]-]{1,253}$/.test(pageHost) ? pageHost : LOCAL_DEFAULT_HOST;
    return `ws://${host}:${SERVER_PORT}/ws`;
}

/** The address of the health check that goes with a WebSocket address (used to wake a sleeping host up). */
export function healthUrlFor(webSocketUrl: string): string {
    return webSocketUrl.replace(/^ws(s?):/, "http$1:").replace(/\/ws\/?$/, "/health");
}

// Next replaces `process.env.NEXT_PUBLIC_...` when it is written out in full, so it is read here, once.
const CONFIGURED = process.env.NEXT_PUBLIC_SERVER_URL;
const IS_PRODUCTION = process.env.NODE_ENV === "production";

/**
 * Whether a game server is set up at all. The same on the server and in the browser, so the page can decide
 * what to offer (Remote) without a mismatch between what the server drew and what the browser draws.
 */
export const SERVER_AVAILABLE = resolveServerUrl(CONFIGURED, IS_PRODUCTION) !== null;

/** The server's WebSocket address for this page, or null when there is none. Call it in the browser (effects, handlers). */
export function currentServerUrl(): string | null {
    const pageHost = typeof window === "undefined" ? undefined : window.location.hostname;
    return resolveServerUrl(CONFIGURED, IS_PRODUCTION, pageHost);
}
