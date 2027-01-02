"use client";

import { useState } from "react";
import { getColumns } from "../game/boardModel";
import { guideMessage } from "../game/guide";
import type { PlayerInfo } from "../game/guide";
import { avatarOutcome, resultMessage } from "../game/result";
import { reachMessage } from "../game/reach";
import { avatarOffline, rematchView } from "../game/rematchView";
import type { GameTransport } from "../game/transport";
import { borderLevel, ringLevels, turnTransitions } from "../game/turnProgress";
import { displayedActivePlayer } from "../game/turn";
import { useCountdown } from "../game/useCountdown";
import { useGame } from "../game/useGame";
import { useResultStage } from "../game/useResultStage";
import { viewerDotViews } from "../game/viewer";
import Avatar from "./Avatar";
import Board from "./Board";
import BoardArea from "./BoardArea";
import GuideBar from "./GuideBar";
import LeaveDialog from "./LeaveDialog";
import RematchDialog from "./RematchDialog";
import TextButton from "./TextButton";

interface GameViewProps {
    transport: GameTransport;
    /** The two avatars, creator first (left). */
    players: PlayerInfo[];
    /**
     * Which engine player this screen belongs to, or null when two people share it (Local).
     * It decides who a tap is sent as, and which turns this screen may tap in.
     */
    me: number | null;
    onLeave: () => void;
    /** Remote only: this screen's own connection dropped and is being re-opened. */
    reconnecting?: boolean;
    /** Remote only: refuse the other player's rematch request, which ends the game for both. */
    onDecline?: () => void;
}

// Works with any GameTransport: it never knows where the rules run or who the other player is.
export default function GameView({ transport, players, me, onLeave, reconnecting = false, onDecline }: GameViewProps) {
    const { snapshot, send, rematch } = useGame(transport);
    const { state } = snapshot;
    const secondsLeft = useCountdown(snapshot.clock);
    const [confirmingLeave, setConfirmingLeave] = useState(false);

    // While reconnecting nothing can be sent, so nothing looks tappable.
    const viewDots = viewerDotViews(snapshot, me);
    const dots = reconnecting ? viewDots.map((view) => (view.tappable ? { ...view, tappable: false } : view)) : viewDots;
    // How blue each ring (and the border) is, which moves with the turn's progress rather than jumping at the end.
    const levels = ringLevels(snapshot);
    const { ringMs, borderMs } = turnTransitions(snapshot);
    const shownActive = displayedActivePlayer(snapshot);
    const columns = getColumns(dots.length);
    const ended = state.phase === "ended";

    // After a wrong tap the board first reveals the right dot; then the result is declared,
    // and only after that can a rematch be requested.
    const stage = useResultStage(snapshot);
    const resultDeclared = stage === "result" || stage === "rematch";
    const lostConnection = reconnecting && !ended;
    const message = lostConnection
        ? "Reconnecting…"
        : resultDeclared && state.result !== null
          ? resultMessage(state.result, players)
          : guideMessage(snapshot, players);
    // "Reached 14 of 25" sits under the result message, and only once the result is declared.
    const detail = lostConnection ? "The game goes on while you reconnect" : resultDeclared ? reachMessage(snapshot) : null;

    // Remote: a rematch needs the other player's approval (see rematchView).
    const rematchMode = rematchView(stage, me, snapshot.remote, reconnecting);
    const otherName = me === null ? "" : players[me === 0 ? 1 : 0].name;

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
            {/* The border follows your own ring: blue at the start of your turn, grey once it is over. A shared screen (Local) keeps it blue. */}
            <BoardArea borderLevel={borderLevel(snapshot, me, levels)} borderMs={borderMs}>
                <Board
                    dots={dots}
                    columns={columns}
                    onTap={(dot) => send({ type: "tap", player: me ?? state.activePlayer, dot })}
                />
            </BoardArea>

            {/* Directly under the board, so a changing message below never moves them. The creator is always on the left. */}
            <div className="flex justify-between pt-3">
                {players.map((player, index) => (
                    <Avatar
                        key={player.logo}
                        logo={player.logo}
                        name={player.name}
                        active={!ended && shownActive === index}
                        countdown={!ended && shownActive === index ? secondsLeft : null}
                        outcome={resultDeclared ? avatarOutcome(state.result, index) : null}
                        offline={avatarOffline(index, me, snapshot.remote, reconnecting)}
                        ringLevel={levels[index]}
                        ringMs={ringMs}
                    />
                ))}
            </div>

            {/* Leaving a live round counts as a loss (not once it has ended); in Local and Bot mode it returns to the empty board. */}
            <GuideBar message={message} detail={detail}>
                {rematchMode === "link" && <TextButton onClick={rematch}>Rematch</TextButton>}
                <TextButton onClick={() => setConfirmingLeave(true)}>Leave</TextButton>
            </GuideBar>

            {(rematchMode === "asked" || rematchMode === "waiting") && (
                <RematchDialog
                    mode={rematchMode}
                    name={otherName}
                    onAccept={rematch}
                    onDecline={() => onDecline?.()}
                    onLeave={onLeave}
                />
            )}

            {confirmingLeave && (
                <LeaveDialog roundOver={ended} onLeave={onLeave} onStay={() => setConfirmingLeave(false)} />
            )}
        </div>
    );
}