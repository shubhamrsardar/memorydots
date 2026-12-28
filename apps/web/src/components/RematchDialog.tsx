"use client";

import { useModalDialog } from "./useModalDialog";

interface RematchDialogProps {
    /** "asked": the other player wants a rematch and this player answers. "waiting": this player asked. */
    mode: "asked" | "waiting";
    /** The other player's name, for example "Remote". */
    name: string;
    onAccept: () => void;
    onDecline: () => void;
    /** In the waiting pop-up: a way out, so a player is never stuck behind an opponent who does not answer. */
    onLeave: () => void;
}

// A native modal <dialog>, like the leave question. Escape does nothing: the player answers it, or (while
// waiting) leaves. Declining ends the game for both players.
export default function RematchDialog({ mode, name, onAccept, onDecline, onLeave }: RematchDialogProps) {
    const ref = useModalDialog();

    return (
        <dialog
            ref={ref}
            tabIndex={-1}
            aria-labelledby="rematch-title"
            onCancel={(event) => event.preventDefault()}
            className="m-auto w-[min(90vw,22rem)] rounded-2xl bg-neutral-900 p-6 text-white backdrop:bg-black/60 backdrop:backdrop-blur-sm"
        >
            {mode === "asked" ? (
                <>
                    <h2 id="rematch-title" className="text-xl font-semibold">
                        {name} wants a rematch
                    </h2>
                    <p className="mt-2 text-base text-white/70">Accept to play another round. Decline to end the game.</p>
                    <div className="mt-6 flex items-center justify-end gap-4">
                        <button type="button" onClick={onDecline} className="px-2 py-2 text-lg text-blue-400 underline underline-offset-4">
                            Decline
                        </button>
                        <button
                            type="button"
                            onClick={onAccept}
                            className="rounded bg-blue-600 px-5 py-2.5 text-lg font-semibold text-white"
                        >
                            Accept
                        </button>
                    </div>
                </>
            ) : (
                <>
                    <h2 id="rematch-title" className="text-xl font-semibold">
                        Waiting for approval
                    </h2>
                    <p className="mt-2 text-base text-white/70">Waiting for {name} to answer your rematch request.</p>
                    <div aria-hidden="true" className="mt-5 flex justify-center gap-3">
                        {[0, 1, 2].map((i) => (
                            <span
                                key={i}
                                className="h-3 w-3 animate-pulse rounded-full bg-blue-500 motion-reduce:animate-none"
                                style={{ animationDelay: `${i * 200}ms` }}
                            />
                        ))}
                    </div>
                    <div className="mt-6 flex items-center justify-end">
                        <button type="button" onClick={onLeave} className="px-2 py-2 text-lg text-blue-400 underline underline-offset-4">
                            Leave
                        </button>
                    </div>
                </>
            )}
        </dialog>
    );
}
