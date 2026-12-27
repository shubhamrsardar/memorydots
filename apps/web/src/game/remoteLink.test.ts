import { describe, expect, test } from "vitest";
import { hallLink, readHallParam, readSlot, searchWithHall, searchWithoutHall, syncHallInUrl } from "./remoteLink";
import type { AddressBar } from "./remoteLink";

describe("hallLink", () => {
    test("is the site address with the hall code, and nothing about the player", () => {
        expect(hallLink("https://memorydots.example", "k7qpx9zz")).toBe("https://memorydots.example/?hall=k7qpx9zz");
    });
});

describe("readHallParam", () => {
    test("reads a valid code", () => {
        expect(readHallParam("?hall=k7qpx9zz")).toBe("k7qpx9zz");
        expect(readHallParam("?slot=b&hall=k7qpx9zz")).toBe("k7qpx9zz");
    });

    test("ignores anything that could not be a hall code", () => {
        expect(readHallParam("")).toBeNull();
        expect(readHallParam("?hall=")).toBeNull();
        expect(readHallParam("?hall=abc")).toBeNull();
        expect(readHallParam("?hall=../etc/passwd")).toBeNull();
        expect(readHallParam("?hall=<script>")).toBeNull();
        expect(readHallParam("?hall=" + "x".repeat(65))).toBeNull();
        expect(readHallParam("?other=k7qpx9zz")).toBeNull();
    });
});

describe("readSlot", () => {
    test("reads a short slot in development", () => {
        expect(readSlot("?slot=b", false)).toBe("b");
        expect(readSlot("?hall=k7qpx9zz&slot=p2", false)).toBe("p2");
    });

    test("is ignored in a production build", () => {
        expect(readSlot("?slot=b", true)).toBeUndefined();
    });

    test("ignores an odd slot", () => {
        expect(readSlot("?slot=B", false)).toBeUndefined();
        expect(readSlot("?slot=../x", false)).toBeUndefined();
        expect(readSlot("?slot=waytoolongslot", false)).toBeUndefined();
        expect(readSlot("", false)).toBeUndefined();
    });
});

describe("the address", () => {
    test("searchWithHall sets the code and keeps the rest, replacing an older code", () => {
        expect(searchWithHall("", "k7qpx9zz")).toBe("?hall=k7qpx9zz");
        expect(searchWithHall("?slot=b", "k7qpx9zz")).toBe("?slot=b&hall=k7qpx9zz");
        expect(searchWithHall("?hall=oldcode1&slot=b", "k7qpx9zz")).toBe("?hall=k7qpx9zz&slot=b");
    });

    test("searchWithoutHall removes the code and leaves nothing behind when nothing else is there", () => {
        expect(searchWithoutHall("?hall=k7qpx9zz")).toBe("");
        expect(searchWithoutHall("?hall=k7qpx9zz&slot=b")).toBe("?slot=b");
        expect(searchWithoutHall("")).toBe("");
    });

    function fakeWindow(search: string) {
        const calls: string[] = [];
        const win: AddressBar = {
            location: { pathname: "/play", search, hash: "#top" },
            history: { replaceState: (_d, _u, url) => calls.push(url) },
        };
        return { win, calls };
    }

    test("syncHallInUrl puts the code in the address without adding a history entry", () => {
        const { win, calls } = fakeWindow("?slot=b");
        syncHallInUrl("k7qpx9zz", win);
        expect(calls).toEqual(["/play?slot=b&hall=k7qpx9zz#top"]);
    });

    test("syncHallInUrl takes it out again, and does nothing when the address is already right", () => {
        const a = fakeWindow("?hall=k7qpx9zz");
        syncHallInUrl(null, a.win);
        expect(a.calls).toEqual(["/play#top"]);
        const b = fakeWindow("?hall=k7qpx9zz");
        syncHallInUrl("k7qpx9zz", b.win);
        expect(b.calls).toEqual([]);
        const c = fakeWindow("");
        syncHallInUrl(null, c.win);
        expect(c.calls).toEqual([]);
    });
});
