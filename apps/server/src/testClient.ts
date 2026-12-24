import WebSocket from "ws";
import type { ClientOptions } from "ws";

type Message = Record<string, unknown> & { t: string };

/** A real WebSocket client for the tests: it keeps everything it receives and lets a test wait for a message. */
export class TestClient {
    readonly messages: Message[] = [];
    closeCode: number | null = null;
    private readonly closedPromise: Promise<number>;

    private constructor(readonly socket: WebSocket) {
        socket.on("message", (data) => this.messages.push(JSON.parse(data.toString()) as Message));
        this.closedPromise = new Promise((resolve) =>
            socket.on("close", (code) => {
                this.closeCode = code;
                resolve(code);
            }),
        );
    }

    /** Opens a connection; resolves when it is open, rejects with the HTTP status if the server refuses it. */
    static open(url: string, options: ClientOptions = {}): Promise<TestClient> {
        return new Promise((resolve, reject) => {
            const socket = new WebSocket(url, options);
            const client = new TestClient(socket);
            socket.once("open", () => resolve(client));
            socket.once("unexpected-response", (_req, res) => reject(new Error(String(res.statusCode))));
            socket.once("error", () => {}); // a refusal is reported through unexpected-response
        });
    }

    send(message: object): void {
        this.socket.send(JSON.stringify(message));
    }

    sendRaw(data: string | Buffer, binary = false): void {
        this.socket.send(data, { binary });
    }

    /** Resolves with the first message (already received or yet to come) that satisfies the test. */
    waitFor(test: (m: Message) => boolean, timeoutMs = 2_000): Promise<Message> {
        return new Promise((resolve, reject) => {
            const started = Date.now();
            const look = (): void => {
                const found = this.messages.find(test);
                if (found) return resolve(found);
                if (Date.now() - started > timeoutMs) return reject(new Error("timed out waiting for a message"));
                setTimeout(look, 5);
            };
            look();
        });
    }

    /** Resolves with the close code once the connection is closed. */
    closed(timeoutMs = 3_000): Promise<number> {
        return Promise.race([
            this.closedPromise,
            new Promise<number>((_, reject) => setTimeout(() => reject(new Error("socket did not close")), timeoutMs)),
        ]);
    }

    /** Ends the connection from this side, as a closed tab does. */
    drop(): void {
        this.socket.terminate();
    }
}
