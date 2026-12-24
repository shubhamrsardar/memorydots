import { describe, expect, test } from "vitest";
import { loadConfig } from "./env";

describe("loadConfig", () => {
    test("has safe defaults for local development", () => {
        expect(loadConfig({})).toEqual({
            port: 8080,
            allowedOrigins: ["http://localhost:3000"],
            trustedProxyHops: 0,
            createsPerWindow: 5,
            logProxyHeaders: false,
            usingDefaultOrigins: true,
        });
    });

    test("reads every setting", () => {
        const config = loadConfig({
            PORT: "10000",
            ALLOWED_ORIGINS: "https://memorydots.vercel.app, http://localhost:3000/",
            TRUSTED_PROXY_HOPS: "1",
            CREATES_PER_WINDOW: "50",
            LOG_PROXY_HEADERS: "1",
        });
        expect(config).toEqual({
            port: 10000,
            allowedOrigins: ["https://memorydots.vercel.app", "http://localhost:3000"],
            trustedProxyHops: 1,
            createsPerWindow: 50,
            logProxyHeaders: true,
            usingDefaultOrigins: false,
        });
    });

    test("a forgotten ALLOWED_ORIGINS leaves only the development page allowed, never everything", () => {
        expect(loadConfig({ ALLOWED_ORIGINS: " , " }).allowedOrigins).toEqual(["http://localhost:3000"]);
    });

    test("refuses to start on a setting that is wrong", () => {
        expect(() => loadConfig({ PORT: "eighty" })).toThrow(/PORT/);
        expect(() => loadConfig({ PORT: "70000" })).toThrow(/PORT/);
        expect(() => loadConfig({ TRUSTED_PROXY_HOPS: "-1" })).toThrow(/TRUSTED_PROXY_HOPS/);
        expect(() => loadConfig({ TRUSTED_PROXY_HOPS: "1.5" })).toThrow(/TRUSTED_PROXY_HOPS/);
        expect(() => loadConfig({ CREATES_PER_WINDOW: "0" })).toThrow(/CREATES_PER_WINDOW/);
        expect(() => loadConfig({ ALLOWED_ORIGINS: "memorydots.vercel.app" })).toThrow(/ALLOWED_ORIGINS/);
        expect(() => loadConfig({ ALLOWED_ORIGINS: "https://a.com/path" })).toThrow(/ALLOWED_ORIGINS/);
        expect(() => loadConfig({ ALLOWED_ORIGINS: "*" })).toThrow(/ALLOWED_ORIGINS/);
    });

    test("treats an empty value as unset", () => {
        expect(loadConfig({ PORT: "", TRUSTED_PROXY_HOPS: " " }).port).toBe(8080);
    });
});
