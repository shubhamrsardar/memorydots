import { getDotViews } from "./boardModel";
import type { DotView } from "./boardModel";
import type { Snapshot } from "./transport";

// What one person's screen shows. `me` is the engine player index this screen belongs to, or null
// when the screen is shared (Local: two people, one playground, so everything is for whoever is active).

/**
 * The board for this viewer. The waiting player watches the active player's taps live (the blue dots
 * come from the shared state), but cannot tap: only the viewer's own turn is tappable.
 */
export function viewerDotViews(snapshot: Snapshot, me: number | null): DotView[] {
    const views = getDotViews(snapshot);
    if (me === null || snapshot.state.activePlayer === me) return views;
    return views.map((view) => (view.tappable ? { ...view, tappable: false } : view));
}
