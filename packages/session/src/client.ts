import type { GameEvent } from "@memorydots/engine";
import type { ClientMessage, ClosedReason, ErrorCode, ServerMessage } from "./protocol";
import type { Snapshot } from "./types";
import { snapshotFromServer } from "./wire";

/**
 * The part of a WebSocket this client uses. A browser `WebSocket` and the `ws` library's both fit, so the same
 * client runs in the web app and in the server's tests.
 */
export interface SocketLike {
    send(text: string): void;
    close(): void;
    // The handlers' events are typed `any` on purpose: a browser WebSocket declares them as `Event` and
    // `MessageEvent`, the `ws` library as its own event classes, and TypeScript only accepts both as a
    // `SocketLike` if the parameter is not narrower than either. The client reads only `event.data`.
    /* eslint-disable @typescript-eslint/no-explicit-any */
    onopen: ((event: any) => void) | null;
    onmessage: ((event: any) => void) | null;
    onclose: ((event: any) => void) | null;
    onerror: ((event: any) => void) | null;
    /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** How a game is entered: open a new hall, or take a seat in the one a link points to. */
export type RemoteIntent = { kind: "create" } | { kind: "join"; hall: string };

/** Where the connection stands, for the screen to draw (a waiting screen, a low-network icon, an error). */
export type RemoteStatus =
    /** Opening the first connection. `since` is when, so the screen can say "waking the server up" after a while. */
    | { phase: "connecting"; since: number }
    /** Seated in a hall and waiting for the opponent; the link lasts until `waitingUntil` (this device's clock). */
    | { phase: "waiting"; waitingUntil: number }
    /** The game is running (or has ended and is being read): snapshots are arriving. */
    | { phase: "playing" }
    /** The connection dropped and is being re-opened; the game's clock keeps running meanwhile. */
    | { phase: "reconnecting"; since: number }
    /** Over for good. The reason is the server's, or "left" (Leave was pressed) or "dismissed" (close() was called). */
    | { phase: "closed"; reason: ClosedReason | "left" | "dismissed" }
    /** Could not get into the game: the server's refusal, or "unreachable" after trying for too long. */
    | { phase: "error"; code: ErrorCode | "unreachable" };

export interface RemoteClientOptions {
    /** The server's WebSocket address, for example `wss://example.com/ws`. */
    url: string;
    /** This browser's secret ID (never put it anywhere but here). */
    playerId: string;
    intent: RemoteIntent;
    createSocket: (url: string) => SocketLike;
    /** This device's clock; replaceable for tests. */
    now?: () => number;
}

/** Waits between attempts to reconnect: quick at first, then every 5 seconds. */
export const RECONNECT_DELAYS_MS = [500, 1_000, 2_000, 4_000, 5_000];

/**
 * How long to keep trying with no success before giving up. It must outlast a free host waking up from
 * sleep, which can take a minute, and the 2 minutes a hall waits for its players (decision 61).
 */
export const GIVE_UP_AFTER_MS = 180_000;

type Listener<T> = (value: T) => void;

/**
 * The browser side of a Remote game: it opens the connection, says who it is, enters the hall, hands the
 * screen each snapshot (with its times moved onto this device's clock), sends what the player does, and
 * reconnects when the connection drops. It has no UI. Its game methods match the UI's `GameTransport`, and
 * the web app wraps it in `RemoteTransport` (the same way `LocalTransport` wraps `GameSession`).
 *
 * Two things are kept apart on purpose. `leave()` is the player's decision to forfeit and is the only thing
 * that tells the server so. `close()` only drops the connection, which is what happens when a screen is
 * unmounted (twice, in development, under React Strict Mode): the server treats that as a stall, not a forfeit.
 */
export class RemoteClient {
    private readonly now: () => number;
    private status: RemoteStatus;
    private snapshot: Snapshot | null = null;
    private seatIndex: number | null = null;
    private hallCode: string | null;
    private socket: SocketLike | null = null;
    private socketOpen = false;
    private seatedOnThisConnection = false;
    private everSeated = false;
    private finished = false;
    private attempt = 0;
    private failingSince: number | null = null;
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly stateListeners = new Set<Listener<Snapshot>>();
    private readonly statusListeners = new Set<Listener<RemoteStatus>>();

    constructor(private readonly options: RemoteClientOptions) {
        this.now = options.now ?? Date.now;
        this.hallCode = options.intent.kind === "join" ? options.intent.hall : null;
        this.status = { phase: "connecting", since: this.now() };
        this.connect();
    }

    // ---------- What the screen reads ----------

    /** Which seat this screen holds (0 is the creator), once the server has seated it. */
    get seat(): number | null {
        return this.seatIndex;
    }

    /** The hall's public code, for the link, once the server has said it. */
    get hall(): string | null {
        return this.hallCode;
    }

    getStatus(): RemoteStatus {
        return this.status;
    }

    onStatus(callback: Listener<RemoteStatus>): () => void {
        this.statusListeners.add(callback);
        callback(this.status);
        return () => {
            this.statusListeners.delete(callback);
        };
    }

    /** The latest snapshot, or null until the game has started. */
    getSnapshot(): Snapshot | null {
        return this.snapshot;
    }

    /** Whether a game has started, so there is a snapshot to show (also after the connection drops). */
    hasSnapshot(): boolean {
        return this.snapshot !== null;
    }

    onState(callback: Listener<Snapshot>): () => void {
        this.stateListeners.add(callback);
        if (this.snapshot) callback(this.snapshot);
        return () => {
            this.stateListeners.delete(callback);
        };
    }

    // ---------- What the player does ----------

    /** A tap. Leave is also accepted as an event; a timeout never is, because only the server keeps the clock. */
    send(event: GameEvent): void {
        if (event.type === "tap") this.post({ t: "tap", dot: event.dot });
        else if (event.type === "leave") this.leave();
    }

    /** Ask for a rematch, or approve the opponent's request. */
    rematch(): void {
        this.post({ t: "rematch" });
    }

    /** Refuse the opponent's rematch request: the game ends for both. */
    decline(): void {
        this.post({ t: "decline" });
    }

    /**
     * The Leave button: forfeits a live round (a loss) and gives up the seat. If the connection is down at
     * that moment there is no way to say so, and the stall rule ends the round for this player instead.
     */
    leave(): void {
        if (this.finished) return;
        if (this.socketOpen) this.rawSend({ t: "leave" });
        this.finish({ phase: "closed", reason: "left" });
    }

    /** Drops the connection without forfeiting (see the class comment). Safe to call twice. */
    close(): void {
        if (this.finished) return;
        this.finished = true;
        this.clearRetry();
        this.dropSocket();
        this.status = { phase: "closed", reason: "dismissed" };
        this.stateListeners.clear();
        this.statusListeners.clear();
    }

    // ---------- Connecting ----------

    private connect(): void {
        const socket = this.options.createSocket(this.options.url);
        this.socket = socket;
        this.socketOpen = false;
        this.seatedOnThisConnection = false;

        // Each handler first checks that its socket is still the current one: a late event from an old
        // connection must not act on a newer one.
        socket.onopen = () => {
            if (socket !== this.socket || this.finished) return;
            this.socketOpen = true;
            this.rawSend({ t: "hello", id: this.options.playerId });
            // Once a hall is known, every connection joins it (also for the creator). Before that, a creator's
            // connection that dropped before the welcome asks to create again, which gives the same hall back.
            this.rawSend(this.hallCode !== null ? { t: "join", hall: this.hallCode } : { t: "create" });
        };
        socket.onmessage = (event) => {
            if (socket !== this.socket || this.finished) return;
            this.handle(event.data);
        };
        socket.onclose = () => {
            if (socket !== this.socket) return;
            this.socket = null;
            this.socketOpen = false;
            this.dropped();
        };
        socket.onerror = () => {}; // the close that follows does the work
    }

    private handle(data: unknown): void {
        if (typeof data !== "string") return;
        let message: ServerMessage;
        try {
            message = JSON.parse(data) as ServerMessage;
        } catch {
            return;
        }
        switch (message?.t) {
            case "welcome":
                this.seatedOnThisConnection = true;
                this.everSeated = true;
                this.seatIndex = message.seat;
                this.hallCode = message.hall;
                this.attempt = 0;
                this.failingSince = null;
                if (message.waitingMs !== null) {
                    this.setStatus({ phase: "waiting", waitingUntil: this.now() + message.waitingMs });
                }
                return;
            case "state":
                if (typeof message.serverNow !== "number" || !message.snapshot) return;
                this.snapshot = snapshotFromServer(message.snapshot, message.serverNow, this.now());
                if (this.status.phase !== "playing") this.setStatus({ phase: "playing" });
                for (const listener of [...this.stateListeners]) listener(this.snapshot);
                return;
            case "closed":
                this.finish({ phase: "closed", reason: message.reason });
                return;
            case "error":
                // A refusal before the seat is given (full hall, bad link, busy server) ends the attempt. An error
                // after that (a tap that was not allowed, say) is the server correcting this screen and changes nothing.
                if (!this.seatedOnThisConnection) this.finish({ phase: "error", code: message.code });
                return;
            default:
                return; // pong, or something from a newer server
        }
    }

    /** The connection ended without our asking: try again, unless we have been trying for too long. */
    private dropped(): void {
        if (this.finished) return;
        const now = this.now();
        this.failingSince ??= now;
        if (now - this.failingSince >= GIVE_UP_AFTER_MS) {
            this.finish({ phase: "error", code: "unreachable" });
            return;
        }
        const since = this.status.phase === "connecting" || this.status.phase === "reconnecting" ? this.status.since : now;
        this.setStatus(this.everSeated ? { phase: "reconnecting", since } : { phase: "connecting", since });
        const delay = RECONNECT_DELAYS_MS[Math.min(this.attempt, RECONNECT_DELAYS_MS.length - 1)];
        this.attempt++;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            if (!this.finished) this.connect();
        }, delay);
    }

    // ---------- Housekeeping ----------

    private post(message: ClientMessage): void {
        // Only a seated, open connection can act; anything else (a tap while reconnecting) is not sent.
        if (this.socketOpen && this.seatedOnThisConnection) this.rawSend(message);
    }

    private rawSend(message: ClientMessage): void {
        this.socket?.send(JSON.stringify(message));
    }

    /** Ends the game for good with this status, and tells the screen. */
    private finish(status: RemoteStatus): void {
        if (this.finished) return;
        this.finished = true;
        this.clearRetry();
        this.dropSocket();
        this.setStatus(status);
    }

    private dropSocket(): void {
        const socket = this.socket;
        this.socket = null; // so its close event, which is ours, is ignored
        this.socketOpen = false;
        socket?.close();
    }

    private clearRetry(): void {
        if (this.retryTimer !== null) clearTimeout(this.retryTimer);
        this.retryTimer = null;
    }

    private setStatus(status: RemoteStatus): void {
        this.status = status;
        for (const listener of [...this.statusListeners]) listener(status);
    }
}
