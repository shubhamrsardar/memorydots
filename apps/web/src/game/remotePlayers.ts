import { REMOTE, YOU } from "./config";
import type { PlayerInfo } from "./guide";

/**
 * The two avatars of a Remote game, creator first (on the left), from the seat this screen holds:
 * the creator (seat 0) sees [You, Remote] and the joiner (seat 1) sees [Remote, You].
 */
export function remotePlayers(seat: number): PlayerInfo[] {
    return seat === 0 ? [YOU, REMOTE] : [REMOTE, YOU];
}
