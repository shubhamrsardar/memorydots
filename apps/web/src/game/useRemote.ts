"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RemoteStatus } from "@memorydots/session";
import type { RemoteTransport } from "./remoteTransport";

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
