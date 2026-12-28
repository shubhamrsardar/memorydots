import type { RemoteInfo } from "@memorydots/session";
import type { ResultStage } from "./result";

/**
 * What a screen shows about a rematch once the round is over:
 *  - "none":    nothing (the round is not over yet, the opponent has left, or this screen is reconnecting)
 *  - "link":    the Rematch text link (Local and Bot restart at once; in Remote it sends a request)
 *  - "waiting": this player asked, and the other has not answered yet
 *  - "asked":   the other player asked, and this player must accept or decline
 */
export type RematchView = "none" | "link" | "waiting" | "asked";

export function rematchView(
    stage: ResultStage | null,
    me: number | null,
    remote: RemoteInfo | undefined,
    reconnecting = false,
): RematchView {
    if (stage !== "rematch" || reconnecting) return "none";
    if (remote === undefined || me === null) return "link"; // Local and Bot: no approval
    const other = me === 0 ? 1 : 0;
    if (remote.left[other]) return "none"; // nobody to play against
    const asked = remote.rematchRequestedBy;
    if (asked === null) return "link";
    return asked === me ? "waiting" : "asked";
}

/**
 * Whether to show the low-network icon on a player's avatar: their connection is down (the server says so for
 * the opponent; this screen knows it for itself while it is reconnecting). A player who has left is not
 * "offline", they are gone, and the result message already says so.
 */
export function avatarOffline(index: number, me: number | null, remote: RemoteInfo | undefined, reconnecting: boolean): boolean {
    if (reconnecting && me === index) return true;
    if (remote === undefined) return false;
    return remote.online[index] === false && remote.left[index] === false;
}
