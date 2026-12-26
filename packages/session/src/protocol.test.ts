import { describe, expect, test } from "vitest";
import { isHallCode, isPlayerId, MAX_MESSAGE_CHARS, parseClientMessage, parseClientText } from "./protocol";

describe("isPlayerId", () => {
    test("accepts a random id of a sensible length and rejects the rest", () => {
        expect(isPlayerId("3f9c2a7e-1b4d-4c8e-9a10-5d6e7f8a9b0c")).toBe(true);
        expect(isPlayerId("A1b2C3d4E5f6G7h8I9j0K1")).toBe(true);
        expect(isPlayerId("short")).toBe(false);
        expect(isPlayerId("x".repeat(65))).toBe(false);
        expect(isPlayerId("has spaces in it 1234567890")).toBe(false);
        expect(isPlayerId(12345678901234567)).toBe(false);
        expect(isPlayerId(null)).toBe(false);
    });
});

describe("isHallCode", () => {
    test("accepts a short url-safe code and rejects the rest", () => {
        expect(isHallCode("k7Qp-x9Z")).toBe(true);
        expect(isHallCode("abc")).toBe(false);
        expect(isHallCode("with/slash")).toBe(false);
        expect(isHallCode("")).toBe(false);
        expect(isHallCode(undefined)).toBe(false);
    });
});

describe("parseClientMessage", () => {
    test("accepts each message a screen may send", () => {
        expect(parseClientMessage({ t: "hello", id: "3f9c2a7e-1b4d-4c8e-9a10-5d6e7f8a9b0c" })).toEqual({
            t: "hello",
            id: "3f9c2a7e-1b4d-4c8e-9a10-5d6e7f8a9b0c",
        });
        expect(parseClientMessage({ t: "create" })).toEqual({ t: "create" });
        expect(parseClientMessage({ t: "join", hall: "k7Qp-x9Z" })).toEqual({ t: "join", hall: "k7Qp-x9Z" });
        expect(parseClientMessage({ t: "tap", dot: 0 })).toEqual({ t: "tap", dot: 0 });
        expect(parseClientMessage({ t: "tap", dot: 24 })).toEqual({ t: "tap", dot: 24 });
        expect(parseClientMessage({ t: "leave" })).toEqual({ t: "leave" });
        expect(parseClientMessage({ t: "rematch" })).toEqual({ t: "rematch" });
        expect(parseClientMessage({ t: "decline" })).toEqual({ t: "decline" });
        expect(parseClientMessage({ t: "ping", at: 123.5 })).toEqual({ t: "ping", at: 123.5 });
    });

    test("never lets a client say who it is: a player field is dropped, not passed on", () => {
        expect(parseClientMessage({ t: "tap", dot: 3, player: 1 })).toEqual({ t: "tap", dot: 3 });
        expect(parseClientMessage({ t: "leave", player: 0 })).toEqual({ t: "leave" });
    });

    test("never accepts a timeout, which only the server may declare", () => {
        expect(parseClientMessage({ t: "timeout", player: 1 })).toBeNull();
    });

    test("rejects anything that is not a plain well-formed message", () => {
        expect(parseClientMessage(null)).toBeNull();
        expect(parseClientMessage("tap")).toBeNull();
        expect(parseClientMessage([])).toBeNull();
        expect(parseClientMessage({})).toBeNull();
        expect(parseClientMessage({ t: 5 })).toBeNull();
        expect(parseClientMessage({ t: "dance" })).toBeNull();
        expect(parseClientMessage({ t: "hello" })).toBeNull();
        expect(parseClientMessage({ t: "hello", id: "short" })).toBeNull();
        expect(parseClientMessage({ t: "hello", id: 1234567890123456 })).toBeNull();
        expect(parseClientMessage({ t: "join" })).toBeNull();
        expect(parseClientMessage({ t: "join", hall: "../etc" })).toBeNull();
        expect(parseClientMessage({ t: "tap" })).toBeNull();
        expect(parseClientMessage({ t: "tap", dot: -1 })).toBeNull();
        expect(parseClientMessage({ t: "tap", dot: 1.5 })).toBeNull();
        expect(parseClientMessage({ t: "tap", dot: "3" })).toBeNull();
        expect(parseClientMessage({ t: "tap", dot: 100000 })).toBeNull();
        expect(parseClientMessage({ t: "tap", dot: Number.NaN })).toBeNull();
        expect(parseClientMessage({ t: "ping" })).toBeNull();
        expect(parseClientMessage({ t: "ping", at: Number.POSITIVE_INFINITY })).toBeNull();
    });
});

describe("parseClientText", () => {
    test("reads a JSON message", () => {
        expect(parseClientText('{"t":"tap","dot":7}')).toEqual({ t: "tap", dot: 7 });
    });

    test("rejects text that is not JSON, or too long", () => {
        expect(parseClientText("not json")).toBeNull();
        expect(parseClientText("")).toBeNull();
        expect(parseClientText('{"t":"ping","at":1,"pad":"' + "x".repeat(MAX_MESSAGE_CHARS) + '"}')).toBeNull();
    });
});
