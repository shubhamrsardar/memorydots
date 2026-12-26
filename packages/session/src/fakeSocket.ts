import type { SocketLike } from "./client";

/** A socket the tests control: they open it, feed it server messages and close it. Not exported from the package. */
export class FakeSocket implements SocketLike {
    onopen: ((event?: unknown) => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onclose: ((event?: unknown) => void) | null = null;
    onerror: ((event?: unknown) => void) | null = null;
    readonly sent: string[] = [];
    closeCalls = 0;

    constructor(readonly url: string) {}

    send(text: string): void {
        this.sent.push(text);
    }

    close(): void {
        this.closeCalls++;
    }

    /** What the client has sent, as messages. */
    messages(): Array<Record<string, unknown>> {
        return this.sent.map((s) => JSON.parse(s) as Record<string, unknown>);
    }

    // The test acting as the network and the server:
    open(): void {
        this.onopen?.();
    }
    receive(message: object | string | ArrayBuffer): void {
        this.onmessage?.({ data: typeof message === "object" && !(message instanceof ArrayBuffer) ? JSON.stringify(message) : message });
    }
    serverCloses(): void {
        this.onclose?.();
    }
}
