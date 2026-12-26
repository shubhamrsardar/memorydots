/**
 * Where the game server is. In a production build it must be set (`NEXT_PUBLIC_SERVER_URL`), because a
 * silent fallback to localhost would send every player to a server that is not there; in development it
 * defaults to the local server. Returns null when it is missing in production, so the screen can say so.
 */
export function resolveServerUrl(configured: string | undefined, isProduction: boolean): string | null {
    const value = configured?.trim();
    if (value) return value;
    return isProduction ? null : "ws://localhost:8080/ws";
}

/** The address of the health check that goes with a WebSocket address (used to wake a sleeping host up). */
export function healthUrlFor(webSocketUrl: string): string {
    return webSocketUrl.replace(/^ws(s?):/, "http$1:").replace(/\/ws\/?$/, "/health");
}

// Next replaces `process.env.NEXT_PUBLIC_...` when it is written out in full, so it is read here, once.
export const SERVER_URL = resolveServerUrl(process.env.NEXT_PUBLIC_SERVER_URL, process.env.NODE_ENV === "production");
