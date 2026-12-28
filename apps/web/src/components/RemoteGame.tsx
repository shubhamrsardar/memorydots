"use client";

import { useEffect, useState } from "react";
import type { RemoteIntent } from "@memorydots/session";
import { copyText } from "../game/clipboard";
import { getPlayerId } from "../game/playerId";
import { hallLink, syncHallInUrl } from "../game/remoteLink";
import { lobbyMessage, noticeForStatus, secondsUntil } from "../game/remoteNotices";
import { remotePlayers } from "../game/remotePlayers";
import { RemoteTransport } from "../game/remoteTransport";
import { useNow, useOnline, useRemoteStatus } from "../game/useRemote";
import GameView from "./GameView";
import LobbyView from "./LobbyView";
import TextButton from "./TextButton";

interface RemoteGameProps {
    serverUrl: string;
    intent: RemoteIntent;
    /** A development-only separate player ID for this tab (decision 66). */
    slot?: string;
    /** The player left, or the game ended in a way that needs no explanation. */
    onLeave: () => void;
    /** The game ended and the landing board should say why. */
    onEnded: (notice: string) => void;
}

// A Remote game, from opening the connection to the end: connecting, waiting for the friend with a link,
// and then the game itself. The transport is created in an effect so that React Strict Mode's
// mount/unmount/mount cycle gets a fresh one; unmounting only closes the connection (it does not forfeit).
// Only the Leave button forfeits.
export default function RemoteGame({ serverUrl, intent, slot, onLeave, onEnded }: RemoteGameProps) {
    const [transport, setTransport] = useState<RemoteTransport | null>(null);
    const [copy, setCopy] = useState<"copied" | "failed" | null>(null);
    const status = useRemoteStatus(transport);
    const now = useNow(250, status);
    const online = useOnline();

    useEffect(() => {
        const t = new RemoteTransport({
            url: serverUrl,
            playerId: getPlayerId(slot),
            intent,
            createSocket: (url) => new WebSocket(url),
        });
        setTransport(t);
        return () => t.close();
    }, [serverUrl, intent, slot]);

    // The hall code goes in the address bar while the game is on, so reloading the page takes the same
    // seat back and copying the address shares the link.
    const hall = transport?.hall ?? null;
    const phase = status?.phase;
    useEffect(() => {
        if (hall !== null && (phase === "waiting" || phase === "playing" || phase === "reconnecting")) {
            syncHallInUrl(hall);
        }
    }, [hall, phase]);

    // When the connection is finished for good, go back to the landing board, saying why if it was not the player's doing.
    useEffect(() => {
        if (status === null || (status.phase !== "closed" && status.phase !== "error")) return;
        const notice = noticeForStatus(status);
        if (notice !== null) onEnded(notice);
        else onLeave();
    }, [status, onEnded, onLeave]);

    // Leave forfeits a live round (and ends a link nobody has opened); Cancel before that is the same message.
    const leave = () => {
        transport?.leave();
        onLeave();
    };

    useEffect(() => {
        if (copy !== "copied") return;
        const id = setTimeout(() => setCopy(null), 3_000);
        return () => clearTimeout(id);
    }, [copy]);

    if (transport === null || status === null) return null;

    const cancel = <TextButton onClick={leave}>Cancel</TextButton>;

    if (status.phase === "connecting") {
        return (
            <LobbyView message={lobbyMessage("connecting", status.since, now, online)} seatLabel="Remote">
                {cancel}
            </LobbyView>
        );
    }

    if (status.phase === "waiting") {
        const link = hall === null ? "" : hallLink(window.location.origin, hall);
        const copyLink = async () => setCopy((await copyText(link)) ? "copied" : "failed");
        return (
            <LobbyView
                message="Send this link to a friend"
                detail={copy === "copied" ? "Link copied" : copy === "failed" ? link : null}
                seatLabel="Waiting"
                seatBadge={secondsUntil(status.waitingUntil, now)}
            >
                <TextButton onClick={copyLink}>Copy link</TextButton>
                {cancel}
            </LobbyView>
        );
    }

    if ((status.phase === "playing" || status.phase === "reconnecting") && transport.hasSnapshot() && transport.seat !== null) {
        return (
            <GameView
                transport={transport}
                players={remotePlayers(transport.seat)}
                me={transport.seat}
                onLeave={leave}
                reconnecting={status.phase === "reconnecting"}
                onDecline={() => transport.decline()}
            />
        );
    }

    if (status.phase === "reconnecting") {
        return (
            <LobbyView message={lobbyMessage("reconnecting", status.since, now, online)} seatLabel="Remote">
                {cancel}
            </LobbyView>
        );
    }

    return null; // closed or error: the effect above is already taking the player back
}
