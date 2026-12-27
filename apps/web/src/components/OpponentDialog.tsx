"use client";

import { opponentOptions } from "../game/opponents";
import type { OpponentKind } from "../game/opponents";
import { useModalDialog } from "./useModalDialog";

interface OpponentDialogProps {
    /** Whether Remote can be offered (a game server is configured). */
    remoteAvailable: boolean;
    onChoose: (kind: OpponentKind) => void;
    onClose: () => void;
}

// A native modal <dialog> listing the opponents: the browser handles the focus trap and Escape.
// Render it only while it should be open. Every option looks the same: none is preselected.
export default function OpponentDialog({ remoteAvailable, onChoose, onClose }: OpponentDialogProps) {
    const ref = useModalDialog();

    return (
        <dialog
            ref={ref}
            tabIndex={-1}
            aria-labelledby="opponent-title"
            onClose={onClose}
            className="m-auto w-[min(90vw,22rem)] rounded-2xl bg-neutral-900 p-6 text-white backdrop:bg-black/60 backdrop:backdrop-blur-sm"
        >
            <h2 id="opponent-title" className="text-xl font-semibold">
                Choose an opponent
            </h2>
            <ul className="mt-4 space-y-2">
                {opponentOptions(remoteAvailable).map((option) => (
                    <li key={option.kind}>
                        <button
                            type="button"
                            onClick={() => onChoose(option.kind)}
                            className="w-full rounded-xl border border-white/40 bg-white/10 px-4 py-3 text-left transition-colors hover:bg-white/15 active:bg-white/25 motion-reduce:transition-none"
                        >
                            <span className="block text-lg font-semibold">{option.title}</span>
                            <span className="block text-base text-white/70">{option.description}</span>
                        </button>
                    </li>
                ))}
            </ul>
            <div className="mt-4 text-right">
                <button type="button" onClick={onClose} className="px-2 py-2 text-lg text-blue-400 underline underline-offset-4">
                    Cancel
                </button>
            </div>
        </dialog>
    );
}