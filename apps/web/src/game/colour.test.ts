import { describe, expect, test } from "vitest";
import { borderColour, mixRgb, ringAppearance } from "./colour";

// Contrast against the black page, as the spec asks for (at least 3:1).
function contrastAgainstBlack(css: string): number {
    const [r, g, b] = (css.match(/\d+/g) ?? []).map(Number);
    const lin = (v: number) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return (luminance + 0.05) / 0.05;
}

describe("mixRgb", () => {
    test("is the first colour at 0, the second at 1 and halfway between at 0.5", () => {
        expect(mixRgb([0, 0, 0], [100, 200, 50], 0)).toBe("rgb(0 0 0)");
        expect(mixRgb([0, 0, 0], [100, 200, 50], 1)).toBe("rgb(100 200 50)");
        expect(mixRgb([0, 0, 0], [100, 200, 50], 0.5)).toBe("rgb(50 100 25)");
    });

    test("never goes outside the two colours", () => {
        expect(mixRgb([10, 10, 10], [20, 20, 20], -3)).toBe("rgb(10 10 10)");
        expect(mixRgb([10, 10, 10], [20, 20, 20], 7)).toBe("rgb(20 20 20)");
    });
});

describe("ringAppearance", () => {
    test("is a thin dull grey at 0, which is what the old inactive ring (white at 40%) looked like", () => {
        expect(ringAppearance(0)).toEqual({ colour: "rgb(102 102 102)", width: 2 });
    });

    test("is a thick full blue at 1, which is what the old active ring looked like", () => {
        expect(ringAppearance(1)).toEqual({ colour: "rgb(59 130 246)", width: 4 });
    });

    test("gets thicker and bluer together as the level rises, so it is never colour alone", () => {
        let previous = ringAppearance(0);
        for (let step = 1; step <= 20; step++) {
            const now = ringAppearance(step / 20);
            expect(now.width).toBeGreaterThanOrEqual(previous.width);
            expect(Number(now.colour.match(/\d+/g)![2])).toBeGreaterThanOrEqual(Number(previous.colour.match(/\d+/g)![2]));
            previous = now;
        }
    });

    test("stays at least 3:1 against the black page at every level, so a ring is never hard to see", () => {
        for (let step = 0; step <= 40; step++) {
            expect(contrastAgainstBlack(ringAppearance(step / 40).colour)).toBeGreaterThanOrEqual(3);
        }
    });

    test("clamps a level outside 0 to 1", () => {
        expect(ringAppearance(-1)).toEqual(ringAppearance(0));
        expect(ringAppearance(5)).toEqual(ringAppearance(1));
    });
});

describe("borderColour", () => {
    test("is no border when no round is on, grey for 0 and blue for 1", () => {
        expect(borderColour(null)).toBe("transparent");
        expect(borderColour(0)).toBe("rgb(115 115 115)");
        expect(borderColour(1)).toBe("rgb(59 130 246)");
    });

    test("stays at least 3:1 against the black page at every level", () => {
        for (let step = 0; step <= 40; step++) {
            expect(contrastAgainstBlack(borderColour(step / 40))).toBeGreaterThanOrEqual(3);
        }
    });
});
