import { describe, expect, test } from "vitest";
import { clientIp } from "./clientIp";

describe("clientIp", () => {
    test("with no trusted proxy, uses the socket's address and ignores the header", () => {
        expect(clientIp({ "x-forwarded-for": "6.6.6.6" }, "127.0.0.1", 0)).toBe("127.0.0.1");
    });

    test("with one trusted proxy, takes the last entry, the one the proxy added", () => {
        expect(clientIp({ "x-forwarded-for": "203.0.113.9" }, "10.0.0.1", 1)).toBe("203.0.113.9");
    });

    test("cannot be fooled by a client that puts its own entries first", () => {
        expect(clientIp({ "x-forwarded-for": "6.6.6.6, 1.2.3.4, 203.0.113.9" }, "10.0.0.1", 1)).toBe("203.0.113.9");
    });

    test("with two trusted proxies, takes the second from the end", () => {
        expect(clientIp({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.1.1.1" }, "10.0.0.1", 2)).toBe("203.0.113.9");
    });

    test("falls back to the socket's address when the header is missing or too short", () => {
        expect(clientIp({}, "10.0.0.1", 1)).toBe("10.0.0.1");
        expect(clientIp({ "x-forwarded-for": "203.0.113.9" }, "10.0.0.1", 2)).toBe("10.0.0.1");
        expect(clientIp({ "x-forwarded-for": " , " }, "10.0.0.1", 1)).toBe("10.0.0.1");
    });

    test("reads a header that arrived as a list, and tolerates a missing address", () => {
        expect(clientIp({ "x-forwarded-for": ["1.1.1.1", "203.0.113.9"] }, undefined, 1)).toBe("203.0.113.9");
        expect(clientIp({}, undefined, 0)).toBe("unknown");
    });

    test("never returns an absurdly long value", () => {
        expect(clientIp({ "x-forwarded-for": "x".repeat(500) }, "10.0.0.1", 1).length).toBe(64);
    });
});
