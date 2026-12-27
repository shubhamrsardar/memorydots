"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RemoteStatus } from "@memorydots/session";
import type { RemoteTransport } from "./remoteTransport";
import { watchServer } from "./serverWake";
import type { ServerHealth } from "./serverWake";

const NO_TRANSPORT = () => () => {};

/** The connection status of a Remote game, or null before the transport exists. */
export function useRemoteStatus(transport: RemoteTransport | null): RemoteStatus | null {
    return useSyncExternalStore(
        (onChange) => (transport ? transport.onStatus(() => onChange()) : NO_TRANSPORT()),
        () => (transport ? transport.getStatus() : null),
        () => null,
    );
}

/**
 * This device's clock, refreshed every `intervalMs`, for countdowns and "still waiting" messages. It also
 * refreshes at once when `refreshKey` changes (for instance when the status changes), so a deadline that has
 * just been set is never measured against a reading taken before it existed.
 */
export function useNow(intervalMs: number, refreshKey?: unknown): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        setNow(Date.now());
        const id = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(id);
    }, [intervalMs, refreshKey]);
    return now;
}

function subscribeOnline(onChange: () => void): () => void {
    window.addEventListener("online", onChange);
    window.addEventListener("offline", onChange);
    return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
    };
}

/** Whether the browser thinks it has a network connection (it cannot tell whether the server is reachable). */
export function useOnline(): boolean {
    return useSyncExternalStore(
        subscribeOnline,
        () => navigator.onLine,
        () => true,
    );
}

/**
 * What the game server's health check says, while `healthUrl` is given (pass null to stop asking). It asks
 * again from the start when the browser comes back online.
 */
export function useServerHealth(healthUrl: string | null): ServerHealth {
    const [health, setHealth] = useState<ServerHealth>("checking");
    const [round, setRound] = useState(0);

    useEffect(() => {
        if (healthUrl === null) return;
        return watchServer(healthUrl, setHealth);
    }, [healthUrl, round]);

    useEffect(() => {
        const again = () => setRound((n) => n + 1);
        window.addEventListener("online", again);
        return () => window.removeEventListener("online", again);
    }, []);

    return health;
}
