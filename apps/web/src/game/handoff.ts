// The pause after a dot is added is one timeline that the host (when the turn switches) and the board
// (when each step starts) both read, so they always agree. It lives in the shared package so the Remote
// server switches the turn at the same moment the screens finish fading; this file re-exports it.
export { HANDOFF_MS, RELEASE_START_MS } from "@memorydots/session";
