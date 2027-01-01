import { BORDER_BLUE_RGB, BORDER_GREY_RGB, RING_BLUE_RGB, RING_GREY_RGB } from "./config";

type Rgb = readonly [number, number, number];

/** The colour a fraction `t` of the way from `from` to `to` (0 is `from`, 1 is `to`), as a CSS colour. */
export function mixRgb(from: Rgb, to: Rgb, t: number): string {
    const k = Math.min(1, Math.max(0, t));
    const channel = (i: 0 | 1 | 2) => Math.round(from[i] + (to[i] - from[i]) * k);
    return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

/**
 * An avatar ring at a level from 0 (dull grey, thin) to 1 (full blue, thick). The thickness moves with the
 * colour, so colour is never the only difference between a ring at its start and at its end.
 */
export function ringAppearance(level: number): { colour: string; width: number } {
    const k = Math.min(1, Math.max(0, level));
    return { colour: mixRgb(RING_GREY_RGB, RING_BLUE_RGB, k), width: 2 + 2 * k };
}

/** The border around the dots at a level from 0 (grey) to 1 (blue); null (no round is on) is no border. */
export function borderColour(level: number | null): string {
    return level === null ? "transparent" : mixRgb(BORDER_GREY_RGB, BORDER_BLUE_RGB, level);
}
