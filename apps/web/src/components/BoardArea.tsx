import type { ReactNode } from "react";
import { BORDER_FADE_MS } from "../game/config";
import { borderColour } from "../game/colour";

interface BoardAreaProps {
    /** The border, from 0 (grey: the opponent's turn) to 1 (blue: your turn); null when no round is on. */
    borderLevel?: number | null;
    /** How long the border takes to move to a new level. */
    borderMs?: number;
    children: ReactNode;
}

// Takes all the height left over by the avatars and the guide bar, and draws the board as the
// largest square that fits both that height and the width (cqw/cqh are the size of this area),
// capped at 20rem so the dots stay close together. The page therefore never needs to scroll.
// min-h-60 is a floor: on an extremely short screen the page scrolls rather than shrinking the board further.
// The border never disappears during a round: it moves between grey and blue with the turn's progress (see
// turnProgress.ts), so a change of turn is smooth. Nothing covers the dots.
export default function BoardArea({ borderLevel = null, borderMs = BORDER_FADE_MS, children }: BoardAreaProps) {
    return (
        <div className="min-h-60 flex-1 [container-type:size]">
            <div className="flex h-full items-center justify-center">
                <div
                    className="rounded-2xl border-2 p-1.5 transition-colors ease-in-out motion-reduce:transition-none"
                    style={{
                        width: "min(100cqw, 100cqh, 20rem)",
                        borderColor: borderColour(borderLevel),
                        transitionDuration: `${borderMs}ms`,
                    }}
                >
                    {children}
                </div>
            </div>
        </div>
    );
}