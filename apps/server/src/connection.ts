import type { ServerMessage } from "@memorydots/session";

/**
 * One screen's link to the server, as the game logic sees it. The real one wraps a WebSocket (Step 5.3);
 * the tests use a fake, so the rules of a hall are tested without any network.
 *
 * A connection is compared by identity: it is the thing that holds a seat, so a message from an old
 * connection that has since been replaced is simply not from anybody.
 */
export interface Connection {
    send(message: ServerMessage): void;
    close(): void;
}
