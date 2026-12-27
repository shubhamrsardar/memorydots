"use client";

import type { ReactNode } from "react";
import { getColumns, getIdleDotViews } from "../game/boardModel";
import { BOARD_DOT_COUNT, YOU } from "../game/config";
import Avatar from "./Avatar";
import Board from "./Board";
import BoardArea from "./BoardArea";
import GuideBar from "./GuideBar";

interface LobbyViewProps {
    /** The guide message, for example "Send this link to a friend". */
    message: string;
    /** A quiet line under it. */
    detail?: string | null;
    /** Under the empty seat on the right, for example "Waiting". */
    seatLabel: string;
    /** A number on the empty seat, such as the seconds the link has left. */
    seatBadge?: number | null;
    /** The text links under the avatars. */
    children?: ReactNode;
}

// The Remote game before it starts (connecting, or waiting for the friend): the same layout as a game, so
// nothing jumps when it begins, with an untappable board and the opponent's seat still empty.
export default function LobbyView({ message, detail = null, seatLabel, seatBadge = null, children }: LobbyViewProps) {
    const dots = getIdleDotViews(BOARD_DOT_COUNT);

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
            <BoardArea>
                <Board dots={dots} columns={getColumns(dots.length)} onTap={() => {}} />
            </BoardArea>

            <div className="flex justify-between pt-3">
                <Avatar logo={YOU.logo} name={YOU.name} active={false} />
                <div className="flex w-28 flex-col items-center gap-1">
                    <div className="relative">
                        <span
                            aria-hidden="true"
                            className="flex h-14 w-14 animate-pulse items-center justify-center rounded-full border-2 border-dashed border-blue-500 text-xl font-bold text-blue-500 motion-reduce:animate-none"
                        >
                            R
                        </span>
                        {seatBadge !== null && (
                            <span
                                aria-hidden="true"
                                className="absolute -right-2 -top-2 flex h-8 min-w-8 items-center justify-center rounded-full bg-white px-1 text-base font-bold text-black"
                            >
                                {seatBadge}
                            </span>
                        )}
                    </div>
                    <span className="text-base text-white/70">{seatLabel}</span>
                </div>
            </div>

            <GuideBar message={message} detail={detail}>
                {children}
            </GuideBar>
        </div>
    );
}
