"use client";

import { useCallback, useEffect, useState } from "react";
import type { RemoteIntent } from "@memorydots/session";
import type { OpponentKind } from "../game/opponents";
import { readHallParam, readSlot, syncHallInUrl } from "../game/remoteLink";
import { SERVER_AVAILABLE, currentServerUrl, healthUrlFor } from "../game/serverUrl";
import { serverNote } from "../game/serverWake";
import { useOnline, useServerHealth } from "../game/useRemote";
import BotGame from "./BotGame";
import EmptyBoard from "./EmptyBoard";
import LearnRules from "./LearnRules";
import LocalGame from "./LocalGame";
import RemoteGame from "./RemoteGame";

type Mode =
    | { kind: "local" }
    | { kind: "bot" }
    // The intent is kept in state so that its identity is stable: a new object would restart the connection.
    | { kind: "remote"; intent: RemoteIntent; slot: string | undefined };

const IS_PRODUCTION = process.env.NODE_ENV === "production";

// Single-page shell: no page loads. With no opponent it shows the empty board, or the rules page when the
// player asked to learn how to play; closing the rules or leaving a game goes back to the empty board,
// and unmounting a game also closes its transport. A link with a hall code in it opens that Remote game.
export default function GameApp() {
    const [mode, setMode] = useState<Mode | null>(null);
    const [learning, setLearning] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    // On the landing board, ask the game server's health check: it starts a sleeping host waking up before the
    // player chooses Remote, and lets the board say so. Not asked while a game or the rules page is open.
    const onLanding = mode === null && !learning;
    const serverUrl = SERVER_AVAILABLE ? currentServerUrl() : null;
    const health = useServerHealth(onLanding && serverUrl !== null ? healthUrlFor(serverUrl) : null);
    const online = useOnline();

    // A friend opening the link: the hall code is in the address. (Read after the page has loaded, so the
    // first render matches what the server drew.)
    useEffect(() => {
        const search = window.location.search;
        const hall = readHallParam(search);
        if (hall === null) return;
        if (!SERVER_AVAILABLE) {
            setNotice("Remote games are not available here.");
            syncHallInUrl(null);
            return;
        }
        setMode({ kind: "remote", intent: { kind: "join", hall }, slot: readSlot(search, IS_PRODUCTION) });
    }, []);

    const choose = (kind: OpponentKind) => {
        setNotice(null);
        if (kind === "remote") {
            setMode({ kind, intent: { kind: "create" }, slot: readSlot(window.location.search, IS_PRODUCTION) });
        } else {
            setMode({ kind });
        }
    };

    const leave = useCallback(() => {
        syncHallInUrl(null);
        setMode(null);
    }, []);

    const ended = useCallback((why: string) => {
        syncHallInUrl(null);
        setNotice(why);
        setMode(null);
    }, []);

    if (mode?.kind === "local") return <LocalGame onLeave={leave} />;
    if (mode?.kind === "bot") return <BotGame onLeave={leave} />;
    if (mode?.kind === "remote" && serverUrl !== null) {
        return <RemoteGame serverUrl={serverUrl} intent={mode.intent} slot={mode.slot} onLeave={leave} onEnded={ended} />;
    }
    if (learning) return <LearnRules onClose={() => setLearning(false)} />;
    return (
        <EmptyBoard
            onChoose={choose}
            onLearn={() => {
                setNotice(null);
                setLearning(true);
            }}
            notice={notice}
            remoteAvailable={SERVER_AVAILABLE}
            serverNote={SERVER_AVAILABLE ? serverNote(health, online) : null}
        />
    );
}
