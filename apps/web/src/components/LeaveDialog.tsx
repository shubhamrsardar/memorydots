"use client";

import { leaveMessage } from "../game/leave";
import { useModalDialog } from "./useModalDialog";

interface LeaveDialogProps {
    /** Whether the round has already ended: then leaving is not a loss, and the text must not say so. */
    roundOver: boolean;
    onLeave: () => void;
    onStay: () => void;
}

// A native modal <dialog>: the browser handles the focus trap, Escape, and inert background.
// Render it only while it should be open; Escape counts as "Stay".
export default function LeaveDialog({ roundOver, onLeave, onStay }: LeaveDialogProps) {
    const ref = useModalDialog();

    return (
        <dialog
            ref={ref}
            tabIndex={-1}
            aria-labelledby="leave-title"
            onClose={onStay}
            className="m-auto w-[min(90vw,22rem)] rounded-2xl bg-neutral-900 p-6 text-white backdrop:bg-black/60 backdrop:backdrop-blur-sm"
        >
            <h2 id="leave-title" className="text-xl font-semibold">
                Leave the game?
            </h2>
            <p className="mt-2 text-base text-white/70">{leaveMessage(roundOver)}</p>
            <div className="mt-6 flex items-center justify-end gap-4">
                <button type="button" onClick={onStay} className="px-2 py-2 text-lg text-blue-400 underline underline-offset-4">
                    Stay
                </button>
                <button
                    type="button"
                    onClick={onLeave}
                    className="rounded bg-blue-600 px-5 py-2.5 text-lg font-semibold text-white"
                >
                    Leave
                </button>
            </div>
        </dialog>
    );
}