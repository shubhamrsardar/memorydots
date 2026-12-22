import { describe, expect, test } from "vitest";
import { isHallCode } from "@memorydots/session";
import { HALL_CODE_LENGTH, randomHallCode } from "./hallCode";

const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

describe("randomHallCode", () => {
    test("is a valid public code of the set length, in the unambiguous alphabet", () => {
        for (let i = 0; i < 50; i++) {
            const code = randomHallCode();
            expect(code.length).toBe(HALL_CODE_LENGTH);
            expect(isHallCode(code)).toBe(true);
            expect([...code].every((c) => ALPHABET.includes(c))).toBe(true);
        }
    });

    test("is different each time", () => {
        const codes = new Set(Array.from({ length: 50 }, () => randomHallCode()));
        expect(codes.size).toBe(50);
    });

    test("uses a byte only when every character stays equally likely (skips 248 to 255)", () => {
        const bytes = new Uint8Array(32).fill(255); // all rejected...
        bytes.set([0, 1, 2, 3, 4, 5, 6, 7], 8); // ...except these eight
        let calls = 0;
        const code = randomHallCode(() => (calls++ === 0 ? bytes : new Uint8Array(32).fill(0)));
        expect(code).toBe("23456789");
    });

    test("asks for more bytes when too many are rejected", () => {
        let calls = 0;
        const code = randomHallCode(() => (calls++ === 0 ? new Uint8Array(16).fill(255) : new Uint8Array(16).fill(1)));
        expect(code).toBe("33333333");
        expect(calls).toBe(2);
    });
});
