import { RemoteClient } from "@memorydots/session";
import type { RemoteClientOptions, Snapshot } from "@memorydots/session";
import type { GameTransport } from "./transport";

/**
 * A game against another person over the network. All of the behaviour (the connection, the reconnecting, the
 * clock shift, leave versus close) lives in the shared `RemoteClient`; this class gives it the name the UI
 * knows, checks that it fits `GameTransport`, and makes `getSnapshot` follow that contract.
 *
 * A remote game has no snapshot until the server sends the first one, so the screen must show its own
 * waiting and connecting views while `getStatus().phase` is not "playing", and mount `GameView` only then.
 */
export class RemoteTransport extends RemoteClient implements GameTransport {
    constructor(options: RemoteClientOptions) {
        super(options);
    }

    override getSnapshot(): Snapshot {
        const snapshot = super.getSnapshot();
        if (snapshot === null) {
            throw new Error("There is no snapshot yet: wait until the status is playing");
        }
        return snapshot;
    }
}
