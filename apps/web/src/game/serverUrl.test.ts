import { describe, expect, test } from "vitest";
import { healthUrlFor, resolveServerUrl } from "./serverUrl";

describe("resolveServerUrl", () => {
    test("uses what is configured", () => {
        expect(resolveServerUrl("wss://game.example.com/ws", true)).toBe("wss://game.example.com/ws");
        expect(resolveServerUrl(" wss://game.example.com/ws ", false)).toBe("wss://game.example.com/ws");
    });

    test("falls back to the local server in development", () => {
        expect(resolveServerUrl(undefined, false)).toBe("ws://localhost:8080/ws");
        expect(resolveServerUrl("", false)).toBe("ws://localhost:8080/ws");
    });

    test("never falls back in production: it reports that nothing is configured", () => {
        expect(resolveServerUrl(undefined, true)).toBeNull();
        expect(resolveServerUrl("  ", true)).toBeNull();
    });
});

describe("healthUrlFor", () => {
    test("turns a WebSocket address into the health check's address", () => {
        expect(healthUrlFor("wss://game.example.com/ws")).toBe("https://game.example.com/health");
        expect(healthUrlFor("ws://localhost:8080/ws")).toBe("http://localhost:8080/health");
        expect(healthUrlFor("ws://localhost:8080/ws/")).toBe("http://localhost:8080/health");
    });
});
