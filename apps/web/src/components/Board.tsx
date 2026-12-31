import { dotLabel } from "../game/boardModel";
import { RELEASE_FADE_MS, RING_FADE_IN_MS, TAPPED_COLOUR, TAP_MARK_FADE_MS } from "../game/config";
import { RELEASE_START_MS } from "../game/handoff";
import type { CSSProperties } from "react";
import type { DotTone, DotView } from "../game/boardModel";

// The only text on a dot is the cross of a wrong tap (white on red); everything else is just colour.
const TONE: Record<DotTone, string> = {
    idle: "bg-white",
    dim: "bg-white/40",
    tapped: "bg-[var(--tapped)]",
    blue: "bg-blue-500",
    red: "bg-red-600 text-white",
};

interface BoardProps {
    dots: DotView[];
    columns: number;
    onTap: (dot: number) => void;
}

// Each button is a whole grid cell, so a loose tap near a dot still counts. The visible dot is
// 72% of the cell, never more than 2.625rem (42px, three quarters of an avatar).
export default function Board({ dots, columns, onTap }: BoardProps) {
    return (
        <div
            role="group"
            aria-label="Dot board"
            className="grid w-full select-none"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, "--tapped": TAPPED_COLOUR } as CSSProperties}
        >
            {dots.map((view) => (
                <button
                    key={view.dot}
                    type="button"
                    disabled={!view.tappable}
                    aria-label={dotLabel(view, columns)}
                    onClick={() => onTap(view.dot)}
                    className="group flex aspect-square items-center justify-center focus-visible:outline-none disabled:cursor-default"
                >
                    {/* No colour transition on the dot: when the turn switches, the white layer that hid the fading
                        dot is removed, and a transition would show its old blue again for an instant (a flicker).
                        Everything that fades does so through its own animation or layer. */}
                    <span
                        className={[
                            "relative flex aspect-square w-[min(72%,2.625rem)] items-center justify-center rounded-full text-xl font-bold",
                            "group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-blue-500",
                            TONE[view.tone],
                            // A dot being pressed is already the blue it will stay, so a tap has no step in colour.
                            view.tappable ? "group-active:bg-[var(--tapped)]" : "",
                        ].join(" ")}
                    >
                        {/* The cross fades in; it is the only mark. */}
                        <span
                            aria-hidden="true"
                            className={`absolute inset-0 flex items-center justify-center transition-opacity motion-reduce:transition-none ${view.mark === "cross" ? "opacity-100" : "opacity-0"}`}
                            style={{ transitionDuration: `${TAP_MARK_FADE_MS}ms` }}
                        >
                            ✕
                        </span>
                        {/* After a dot is added, every tapped dot is covered by a white layer that fades in, all at
                            once, so the whole sequence fades to white together (see handoff.ts). */}
                        {view.releasing && (
                            <span
                                aria-hidden="true"
                                className="dot-release-cover pointer-events-none absolute inset-0 rounded-full bg-white"
                                style={{ animationDuration: `${RELEASE_FADE_MS}ms`, animationDelay: `${RELEASE_START_MS}ms` }}
                            />
                        )}
                        {/* The ring marks the dot just added, so the player can see their turn is over. It fades
                            in, stays constant, and fades away together with the sequence (same start, same
                            length, same easing as the white layer above), so the turn passes in one smooth move. */}
                        {view.added && (
                            <span
                                aria-hidden="true"
                                className="dot-ring pointer-events-none absolute -inset-[5px] rounded-full border-[3px] border-blue-500"
                                style={{
                                    animationDuration: `${RING_FADE_IN_MS}ms, ${RELEASE_FADE_MS}ms`,
                                    animationDelay: `0ms, ${RELEASE_START_MS}ms`,
                                }}
                            />
                        )}
                        {/* After a wrong tap the right dot is ringed too, so it stands out among the blue dots. */}
                        {view.revealed && (
                            <span
                                aria-hidden="true"
                                className="dot-ring-still pointer-events-none absolute -inset-[5px] rounded-full border-[3px] border-blue-500"
                                style={{ animationDuration: `${RING_FADE_IN_MS}ms` }}
                            />
                        )}
                    </span>
                </button>
            ))}
        </div>
    );
}