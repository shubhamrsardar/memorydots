import type { Snapshot } from "./types";

/**
 * The server stamps every state message with its own clock (`serverNow`), and the snapshot's times
 * (the stall clock and the handoff end) are on that clock. A phone's clock can be seconds away from the
 * server's, which would make the countdown wrong. So the screen moves every time by the same amount,
 * `receivedAt - serverNow`, to put them on its own clock.
 *
 * This is deliberately simple: the one-way delay of the message is not taken out, so on the screen a time
 * comes a little later than it does on the server. Latency policy is an open item (spec section 7).
 */
export function snapshotFromServer(snapshot: Snapshot, serverNow: number, receivedAt: number): Snapshot {
    const delta = receivedAt - serverNow;
    return {
        ...snapshot,
        clock: snapshot.clock && {
            countdownStartsAt: snapshot.clock.countdownStartsAt + delta,
            stallsOutAt: snapshot.clock.stallsOutAt + delta,
        },
        handoff: snapshot.handoff && { ...snapshot.handoff, endsAt: snapshot.handoff.endsAt + delta },
    };
}
