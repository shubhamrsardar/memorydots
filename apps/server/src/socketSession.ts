import { parseClientText } from "@memorydots/session";
import type { ClientMessage, ServerMessage } from "@memorydots/session";
import type { Connection } from "./connection";
import { HELLO_TIMEOUT_MS, MAX_BAD_MESSAGES, MESSAGE_BURST, MESSAGES_PER_SECOND } from "./limits";
import type { SlidingWindowLimiter } from "./rateLimit";
import { TokenBucket } from "./rateLimit";
import type { HallRegistry } from "./registry";

/** The part of a real socket this layer needs. The `ws` server wraps its sockets in this (step 5.3b). */
export interface RawSocket {
    send(text: string): void;
    /**
     * Ends the connection. The session relies on the socket then reporting `onClose`, which is what tells the
     * hall the player is offline, so a real socket must make sure that happens even if the other end never
     * completes the closing handshake.
     */
    close(): void;
}

export interface SocketSessionOptions {
    /** Where the connection came from, for the limit on opening halls. */
    ip: string;
    /** Shared by every connection, so the limit is per address and not per connection. */
    createLimiter: SlidingWindowLimiter;
    helloTimeoutMs?: number;
    messageBurst?: number;
    messagesPerSecond?: number;
    maxBadMessages?: number;
}

/**
 * Everything between one socket and the hall registry: the first message must say who the browser is, every
 * message is read and checked, and a connection that is too slow to introduce itself, too fast, or too
 * confused is dropped. It is also the `Connection` the halls talk to, so it writes their messages to the socket.
 *
 * It knows nothing of `ws`: the tests give it a fake socket, and step 5.3b gives it a real one.
 */
export class SocketSession implements Connection {
    private playerId: string | null = null;
    private closed = false;
    private badMessages = 0;
    private helloTimer: ReturnType<typeof setTimeout> | null;
    private readonly bucket: TokenBucket;
    private readonly maxBadMessages: number;

    constructor(
        private readonly socket: RawSocket,
        private readonly registry: HallRegistry,
        private readonly options: SocketSessionOptions,
    ) {
        this.bucket = new TokenBucket(
            options.messageBurst ?? MESSAGE_BURST,
            options.messagesPerSecond ?? MESSAGES_PER_SECOND,
        );
        this.maxBadMessages = options.maxBadMessages ?? MAX_BAD_MESSAGES;
        this.helloTimer = setTimeout(() => this.close(), options.helloTimeoutMs ?? HELLO_TIMEOUT_MS);
    }

    // ---------- From the socket ----------

    /** A text message arrived. */
    onText(text: string): void {
        if (this.closed) return;
        if (!this.bucket.take()) return this.close(); // flooding
        const message = parseClientText(text);

        if (this.playerId === null) {
            // The first message must be a valid hello, nothing else.
            if (message?.t !== "hello") return this.close();
            this.playerId = message.id;
            this.clearHelloTimer();
            return;
        }
        if (message === null) return this.bad();

        switch (message.t) {
            case "hello":
                return this.bad(); // identity cannot change on a live connection
            case "create":
                this.create(this.playerId, message);
                return;
            default:
                this.registry.handle(this, this.playerId, message);
        }
    }

    /** The socket closed, for whatever reason. */
    onClose(): void {
        this.closed = true;
        this.clearHelloTimer();
        this.registry.disconnect(this);
    }

    // ---------- From the halls (the Connection interface) ----------

    send(message: ServerMessage): void {
        if (this.closed) return;
        this.socket.send(JSON.stringify(message));
    }

    close(): void {
        if (this.closed) return;
        this.closed = true;
        this.clearHelloTimer();
        this.socket.close();
    }

    /**
     * Opening a hall costs one of the address's allowance, but only when a hall is actually opened: asking
     * again for a hall the player already has (a reload, or Strict Mode's double connection) opens nothing,
     * and neither does a request the server turns down because it is full, so neither uses the allowance up.
     */
    private create(playerId: string, message: ClientMessage): void {
        const { createLimiter, ip } = this.options;
        const opensNewHall = !this.registry.hasHall(playerId);
        if (opensNewHall && !createLimiter.check(ip)) {
            this.send({ t: "error", code: "busy" });
            return;
        }
        this.registry.handle(this, playerId, message);
        if (opensNewHall && this.registry.hasHall(playerId)) createLimiter.record(ip);
    }

    // ---------- Housekeeping ----------

    private bad(): void {
        this.send({ t: "error", code: "bad_message" });
        if (++this.badMessages >= this.maxBadMessages) this.close();
    }

    private clearHelloTimer(): void {
        if (this.helloTimer !== null) clearTimeout(this.helloTimer);
        this.helloTimer = null;
    }
}
