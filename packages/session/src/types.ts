import type { EngineConfig, GameState, Outcome } from "@memorydots/engine";

// What one moment of a round looks like, as the host (the browser for Local and Bot, the server for
// Remote) hands it to a screen. Shared, so the server and every screen agree on the shape.

/** When the active player's stall timer fires, so the UI can draw the countdown. */
export interface Clock {
    /** Epoch ms when the visible countdown starts (the idle limit has passed). */
    countdownStartsAt: number;
    /** Epoch ms when the active player stalls out and loses. */
    stallsOutAt: number;
}

/**
 * The short pause after a dot is added. The engine has already passed the turn, but for this
 * moment the screen keeps showing the adder as the active player while the new dot is highlighted.
 * The next player's turn and stall clock begin when it ends.
 */
export interface Handoff {
    fromPlayer: number; // who added the dot
    dot: number;        // the dot that was just added
    endsAt: number;     // epoch ms
}

/**
 * What only a networked game (Remote, Random) knows about the room. Local and Bot leave it out of the
 * snapshot, so a screen that has no use for it never needs to look. Every list has one entry per seat.
 */
export interface RemoteInfo {
    /** Whether that player has a live connection right now; false shows the low-network icon on their avatar. */
    online: boolean[];
    /** Whether that player has pressed Leave; the hall stays open for the other player to read the result. */
    left: boolean[];
    /** Rounds won in this room so far (see score.ts); held in server memory and cleared when the hall closes. */
    score: number[];
    /** The seat that asked for a rematch and is waiting for the other player to approve, or null. */
    rematchRequestedBy: number | null;
}

/** Everything the UI needs to render one moment of a round. */
export interface Snapshot {
    config: EngineConfig;
    state: GameState;
    /** What the last event did (e.g. "dot_added", "rejected"); null before any event. */
    outcome: Outcome | null;
    /** null during a handoff and once the round has ended. */
    clock: Clock | null;
    /**
     * The tap that produced this snapshot (accepted or rejected); null for other events
     * and for a fresh round. Lets every screen, including the waiting player's, show which dot was tapped.
     */
    lastTap: { player: number; dot: number } | null;
    /** Set while a newly added dot is being shown off; nobody can tap until it ends. */
    handoff: Handoff | null;
    /** 1 for the first round, +1 for every rematch. */
    roundNumber: number;
    /** Set only by the Remote and Random server. */
    remote?: RemoteInfo;
}
