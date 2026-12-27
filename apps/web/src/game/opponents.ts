// The opponents a player can add from the empty board. Local, Bot and Remote exist so far; Random is added
// here when it is built, so the list never offers dead options.
export type OpponentKind = "local" | "bot" | "remote";

export interface OpponentOption {
    kind: OpponentKind;
    title: string;
    description: string;
}

const LOCAL: OpponentOption = { kind: "local", title: "Local", description: "Two players, one device" };
const BOT: OpponentOption = { kind: "bot", title: "Bot", description: "You against a bot that never forgets" };
const REMOTE_OPTION: OpponentOption = { kind: "remote", title: "Remote", description: "A friend, with a link" };

/** The options to offer. Remote needs a game server, so it is left out when none is configured. */
export function opponentOptions(remoteAvailable: boolean): OpponentOption[] {
    return remoteAvailable ? [LOCAL, BOT, REMOTE_OPTION] : [LOCAL, BOT];
}
