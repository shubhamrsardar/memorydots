// The public code in a link. It is random and has nothing to do with any player's ID (decision 54).
// It leaves out the letters and digits that look alike (0 o 1 l i) because people read links out loud and retype them.
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz"; // 31 characters
export const HALL_CODE_LENGTH = 8;

/** Fills a buffer with random bytes; the default is the platform's cryptographic generator. */
export type RandomBytes = (length: number) => Uint8Array;

const platformRandomBytes: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

export function randomHallCode(randomBytes: RandomBytes = platformRandomBytes): string {
    // A byte is used only if it falls in the largest multiple of 31 that fits (0..247), so every character is equally likely.
    const limit = 256 - (256 % ALPHABET.length);
    let code = "";
    while (code.length < HALL_CODE_LENGTH) {
        for (const byte of randomBytes(HALL_CODE_LENGTH * 2)) {
            if (byte < limit && code.length < HALL_CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length];
        }
    }
    return code;
}
