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

    test("in development, follows the address the page was opened from, so a phone on the Wi-Fi finds the server", () => {
        expect(resolveServerUrl(undefined, false, "192.168.1.20")).toBe("ws://192.168.1.20:8080/ws");
        expect(resolveServerUrl(undefined, false, "my-mac.local")).toBe("ws://my-mac.local:8080/ws");
        expect(resolveServerUrl(undefined, false, "[::1]")).toBe("ws://[::1]:8080/ws");
    });

    test("ignores a page host that is not a plain host name, and a configured address always wins", () => {
        expect(resolveServerUrl(undefined, false, "evil.com/x?y")).toBe("ws://localhost:8080/ws");
        expect(resolveServerUrl(undefined, false, "a b")).toBe("ws://localhost:8080/ws");
        expect(resolveServerUrl(undefined, false, "")).toBe("ws://localhost:8080/ws");
        expect(resolveServerUrl("wss://game.example.com/ws", false, "192.168.1.20")).toBe("wss://game.example.com/ws");
    });

    test("never uses the page host in production", () => {
        expect(resolveServerUrl(undefined, true, "192.168.1.20")).toBeNull();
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
