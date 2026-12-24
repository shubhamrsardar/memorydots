import type { ServerMessage, Snapshot } from "@memorydots/session";
import type { Connection } from "./connection";
import type { RawSocket } from "./socketSession";

/** A connection that only records what it was sent. */
export class FakeConnection implements Connection {
    readonly sent: ServerMessage[] = [];
    closed = false;

    send(message: ServerMessage): void {
        this.sent.push(message);
    }

    close(): void {
        this.closed = true;
    }

    /** The most recent game state this screen was sent, or null. */
    lastState(): Snapshot | null {
        for (let i = this.sent.length - 1; i >= 0; i--) {
            const m = this.sent[i];
            if (m.t === "state") return m.snapshot;
        }
        return null;
    }

    /** How many game states this screen has been sent. */
    stateCount(): number {
        return this.sent.filter((m) => m.t === "state").length;
    }

    lastError(): string | null {
        for (let i = this.sent.length - 1; i >= 0; i--) {
            const m = this.sent[i];
            if (m.t === "error") return m.code;
        }
        return null;
    }
}

export const CREATOR_ID = "creator-id-0123456789abcdef";
export const JOINER_ID = "joiner-id-0123456789abcdef";
export const THIRD_ID = "third-id-0123456789abcdef";

/** A socket that only records what was written to it. */
export class FakeSocket implements RawSocket {
    readonly sent: string[] = [];
    closed = false;

    send(text: string): void {
        this.sent.push(text);
    }

    close(): void {
        this.closed = true;
    }

    /** Everything sent, as messages. */
    messages(): Array<Record<string, unknown>> {
        return this.sent.map((text) => JSON.parse(text) as Record<string, unknown>);
    }

    last(): Record<string, unknown> | null {
        const all = this.messages();
        return all.length > 0 ? all[all.length - 1] : null;
    }
}
