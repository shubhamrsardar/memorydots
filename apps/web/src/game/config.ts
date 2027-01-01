import type { EngineConfig } from "@memorydots/engine";
import type { PlayerInfo } from "./guide";

// The match, and the timing of the pause after a dot is added, are shared with the server (packages/session),
// so the screens and the Remote server cannot disagree. They are re-exported here so the rest of the app
// keeps importing from this file. LOCAL_CONFIG is the same standard match under its old name.
import { STANDARD_CONFIG } from "@memorydots/session";
export {
  HANDOFF_HOLD_MS,
  HANDOFF_SETTLE_MS,
  RELEASE_FADE_MS,
} from "@memorydots/session";

export const LOCAL_CONFIG: EngineConfig = STANDARD_CONFIG;

// Number of dots on the board, also used for the empty board shown before an opponent is added.
export const BOARD_DOT_COUNT = LOCAL_CONFIG.levels[0].dotCount;

// How long the ring around the new dot takes to fade in after a dot is added. Purely visual, so it stays
// here; the steps that decide when the turn switches (hold, fade, settle) are shared.
export const RING_FADE_IN_MS = 200;

// One person looking at their own screen (the empty board now; Bot, Remote and Random later).
export const YOU: PlayerInfo = { name: "You", logo: "Y", turnLabel: "Your turn", winLabel: "You win" };

// Local mode: two people share one screen, so neither is "You". The creator is Player 1,
// on the left, and goes first.
export const LOCAL_PLAYERS: PlayerInfo[] = [
  { name: "Player 1", logo: "1", turnLabel: "Player 1's turn", winLabel: "Player 1 wins" },
  { name: "Player 2", logo: "2", turnLabel: "Player 2's turn", winLabel: "Player 2 wins" },
];

// Bot mode: one human against a bot that never forgets. The human is the creator: on the left,
// first to play in round 1 (the starter alternates after that). Engine player 0 is the human,
// player 1 is the bot.
export const BOT_PLAYERS: PlayerInfo[] = [
  YOU,
  { name: "Bot", logo: "B", turnLabel: "Bot's turn", winLabel: "Bot wins" },
];
export const BOT_HUMAN_INDEX = 0;

// Remote mode: the other person is "Remote" (logo R). On your own screen you are "You", and the creator is
// always on the left, so the order depends on which seat you hold (see remotePlayers).
export const REMOTE: PlayerInfo = { name: "Remote", logo: "R", turnLabel: "Remote's turn", winLabel: "Remote wins" };
export const BOT_PLAYER_INDEX = 1;

// Bot pacing. The bot replays at the pace the player replayed at in their last turn (the median gap
// between their replay taps), kept within these limits, so it looks like it is simply copying them.
// With no replay to copy yet it uses the default gap. Before adding its new dot it pauses a little
// longer, so the player can register which dot is the new one.
export const BOT_DEFAULT_GAP_MS = 600;
export const BOT_MIN_GAP_MS = 350;
export const BOT_MAX_GAP_MS = 1_200;
export const BOT_ADD_PAUSE_MS = 1_500;

// How long the avatar rings take to fade when the turn changes (only when TURN_PROGRESS_RINGS is off).
export const TURN_FADE_MS = 300;

// Turn progress rings (decision 75). When on, the two avatar rings and the border show how far through its turn
// the active player is: the active ring starts fully blue and the other grey, and each tap dims one and brightens
// the other by one step (1 of the turn's taps), so the turn has passed, with no sudden move, by the last tap.
// When off, the rings are the old two-state ones: blue for the active player, grey for the other, crossfading
// at the turn change. One switch, so the two can be compared by playing.
export const TURN_PROGRESS_RINGS = true;
// How long one step of a ring takes to glide. The last step of a turn (the added dot) glides over the whole
// handoff pause instead, so the ring arrives exactly when the other player may tap.
export const RING_STEP_MS = 250;
// The two ends of a ring, as red, green, blue. The grey is what a white ring at 40% looks like on the black page
// (about 5.5:1 against it) and the blue is the brand blue (about 5.9:1). Every shade between stays above 3:1.
export const RING_GREY_RGB: readonly [number, number, number] = [102, 102, 102];
export const RING_BLUE_RGB: readonly [number, number, number] = [59, 130, 246];

// How long the red cross on a wrong tap takes to fade in. It answers a tap, so it is quick.
export const TAP_MARK_FADE_MS = 120;

// The border around the dots. It is blue while it is your turn (and on a shared screen, always, while a round
// is live) and grey while it is the opponent's turn, so the blue coming back says "your turn". It crossfades
// between the two over BORDER_FADE_MS, and fades in and out at the start and end of a round. The grey is about
// 4.4:1 against the black board (the spec asks for 3:1); a lighter grey, rgb(163 163 163), is 8.3:1.
export const BORDER_BLUE_RGB: readonly [number, number, number] = [59, 130, 246];
export const BORDER_GREY_RGB: readonly [number, number, number] = [115, 115, 115];
export const BORDER_FADE_MS = 400;

// The blue of a tapped dot: one steady colour from the moment of the tap until the turn ends, with no fading
// and no shades, and also the colour a dot shows while it is pressed. This is 90% of the brand blue
// (rgb(59 130 246)) mixed with white, a little lighter than full blue; it is 3.2:1 against a white dot, and
// the spec asks for 3:1, since a tapped dot and an untapped one differ by colour alone. Do not go lighter
// than about 85% (3.0:1). The brand blue itself is 3.7:1.
export const TAPPED_COLOUR = "rgb(79 142 247)";