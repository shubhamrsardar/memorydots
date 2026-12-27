import { isHallCode } from "@memorydots/session";

/** The address parameter that carries a hall's public code. */
export const HALL_PARAM = "hall";

/** The link a creator sends to a friend. The code is public (decision 54); the browser ID is never in it. */
export function hallLink(origin: string, code: string): string {
    return `${origin}/?${HALL_PARAM}=${code}`;
}

/** The hall code in the page address (`location.search`), if there is a valid one. */
export function readHallParam(search: string): string | null {
    const value = new URLSearchParams(search).get(HALL_PARAM);
    return isHallCode(value) ? value : null;
}

/**
 * A development-only way to give each tab of one browser its own player ID (`?slot=b`), so one person can
 * test a game against themselves (decision 66). A production build ignores it.
 */
export function readSlot(search: string, isProduction: boolean): string | undefined {
    if (isProduction) return undefined;
    const value = new URLSearchParams(search).get("slot");
    return value !== null && /^[a-z0-9]{1,8}$/.test(value) ? value : undefined;
}

/** `search` with the hall code set (replacing any other), keeping the rest such as the slot. */
export function searchWithHall(search: string, code: string): string {
    const params = new URLSearchParams(search);
    params.set(HALL_PARAM, code);
    return `?${params.toString()}`;
}

/** `search` without the hall code; an empty string when nothing else is left. */
export function searchWithoutHall(search: string): string {
    const params = new URLSearchParams(search);
    params.delete(HALL_PARAM);
    const rest = params.toString();
    return rest === "" ? "" : `?${rest}`;
}

/** The part of `window` used to keep the address bar in step with the game (replaceable in tests). */
export interface AddressBar {
    location: { pathname: string; search: string; hash: string };
    history: { replaceState(data: unknown, unused: string, url: string): void };
}

/**
 * Puts the hall code in the address bar (or takes it out with null) without adding a history entry. With the
 * code there, reloading the page takes the same seat back, and copying the address shares the link.
 */
export function syncHallInUrl(code: string | null, win: AddressBar = window): void {
    const { pathname, search, hash } = win.location;
    const next = code === null ? searchWithoutHall(search) : searchWithHall(search, code);
    if (next !== search) win.history.replaceState(null, "", `${pathname}${next}${hash}`);
}
