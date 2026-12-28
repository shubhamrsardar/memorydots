import { TURN_FADE_MS } from "../game/config";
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
}

// Blue ring marks the active player. The label is also bold, the guide message names the turn
// in words, and the crown is a symbol, so colour is never the only cue.
export default function Avatar({ logo, name, active, countdown = null, outcome = null, offline = false }: AvatarProps) {
  const ring =
    outcome === "loser" ? "ring-4 ring-red-600" : active ? "ring-4 ring-blue-500" : "ring-2 ring-white/40";

  return (
    <div className="flex w-28 flex-col items-center gap-1" aria-current={active ? "true" : undefined}>
      <div className="relative">
        {outcome === "winner" && (
          <span aria-hidden="true" className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl">
            👑
          </span>
        )}
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-xl font-bold transition-shadow motion-reduce:transition-none ${ring}`}
          style={{ transitionDuration: `${TURN_FADE_MS}ms` }}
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