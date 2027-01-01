import { TURN_FADE_MS } from "../game/config";
import { ringAppearance } from "../game/colour";
import type { AvatarOutcome } from "../game/result";

interface AvatarProps {
  logo: string;
  name: string;
  active: boolean;
  /** Seconds left on the stall countdown; shown as a badge on the avatar when not null. */
  countdown?: number | null;
  /** Set once the result is declared: a crown for the winner, a red ring for the loser. */
  outcome?: AvatarOutcome;
  /** Remote only: this player's connection is down, shown as a low-network icon on the avatar. */
  offline?: boolean;
  /** How blue the ring is, from 0 (dull grey) to 1 (full blue). Defaults to the two-state ring: 1 if active, else 0. */
  ringLevel?: number;
  /** How long the ring takes to move to a new level. */
  ringMs?: number;
}

// The ring says whose turn it is and how far through the turn they are: full blue and thick at the start of a
// turn, dull grey and thin once it is over, and in between as they tap (see turnProgress.ts). The label is also
// bold for the active player, the guide message names the turn in words, and the crown is a symbol, so colour is
// never the only cue. A loser's ring is red.
export default function Avatar({
  logo,
  name,
  active,
  countdown = null,
  outcome = null,
  offline = false,
  ringLevel,
  ringMs = TURN_FADE_MS,
}: AvatarProps) {
  const loser = outcome === "loser";
  const { colour, width } = ringAppearance(ringLevel ?? (active ? 1 : 0));

  return (
    <div className="flex w-28 flex-col items-center gap-1" aria-current={active ? "true" : undefined}>
      <div className="relative">
        {outcome === "winner" && (
          <span aria-hidden="true" className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl">
            👑
          </span>
        )}
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-xl font-bold transition-shadow motion-reduce:transition-none ${loser ? "ring-4 ring-red-600" : ""}`}
          style={{
            transitionDuration: `${ringMs}ms`,
            ...(loser ? {} : { boxShadow: `0 0 0 ${width}px ${colour}` }),
          }}
          aria-hidden="true"
        >
          {logo}
        </div>
        {offline && (
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-black"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
              <rect x="1" y="10" width="3" height="5" rx="0.5" />
              <rect x="6.5" y="6" width="3" height="9" rx="0.5" />
              <rect x="12" y="2" width="3" height="13" rx="0.5" opacity="0.35" />
              <path d="M1 1.5 15 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </svg>
          </span>
        )}
        {countdown !== null && (
          <span
            aria-hidden="true"
            className="absolute -right-2 -top-2 flex h-8 min-w-8 items-center justify-center rounded-full bg-white px-1 text-base font-bold text-black"
          >
            {countdown}
          </span>
        )}
      </div>
      <span className={active ? "text-base font-semibold" : "text-base text-white/70"}>{name}</span>
      {offline && <span className="sr-only">Connection lost</span>}
      {outcome === "winner" && <span className="sr-only">Winner</span>}
      {outcome === "loser" && <span className="sr-only">Lost</span>}
    </div>
  );
}