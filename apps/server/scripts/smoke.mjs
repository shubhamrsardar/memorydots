// A quick end-to-end check of a running server, local or deployed:
//   npm run smoke -w @memorydots/server -- wss://your-service.onrender.com/ws
//   npm run smoke -w @memorydots/server                (defaults to ws://localhost:8080/ws)
// It plays a short game between two scripted players and prints each step with its timing.
// Add --origin=https://your-site.vercel.app if the server only allows that website.
import { randomUUID } from "node:crypto";
import WebSocket from "ws";

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--")) ?? "ws://localhost:8080/ws";
const origin = args.find((a) => a.startsWith("--origin="))?.slice("--origin=".length);
const healthUrl = url.replace(/^ws/, "http").replace(/\/ws$/, "/health");

let failed = false;
const step = (ok, text, ms) => {
    if (!ok) failed = true;
    console.log(`${ok ? "ok  " : "FAIL"} ${text}${ms === undefined ? "" : ` (${ms} ms)`}`);
};

class Player {
    constructor(name) {
        this.name = name;
        this.id = randomUUID();
        this.messages = [];
    }
    open() {
        return new Promise((resolve, reject) => {
            this.socket = new WebSocket(url, origin ? { headers: { Origin: origin } } : {});
            this.socket.on("message", (d) => this.messages.push(JSON.parse(d.toString())));
            this.socket.once("open", () => {
                this.send({ t: "hello", id: this.id });
                resolve();
            });
            this.socket.once("unexpected-response", (_q, res) => reject(new Error(`refused with HTTP ${res.statusCode}`)));
            this.socket.once("error", reject);
        });
    }
    send(m) {
        this.socket.send(JSON.stringify(m));
    }
    waitFor(test, ms = 10_000) {
        return new Promise((resolve, reject) => {
            const t0 = Date.now();
            const look = () => {
                const m = this.messages.find(test);
                if (m) return resolve(m);
                if (Date.now() - t0 > ms) return reject(new Error(`${this.name}: no matching message in ${ms} ms`));
                setTimeout(look, 10);
            };
            look();
        });
    }
}

async function timed(fn) {
    const t0 = Date.now();
    const value = await fn();
    return [value, Date.now() - t0];
}

try {
    console.log(`checking ${url}`);
    console.log("waking the server up (a free host can take a minute)...");
    const [res, wake] = await timed(() => fetch(healthUrl, origin ? { headers: { Origin: origin } } : {}));
    step(res.ok, `health check answered ${res.status}`, wake);

    const a = new Player("A");
    const b = new Player("B");
    const [, openMs] = await timed(() => a.open());
    step(true, "player A connected", openMs);

    a.send({ t: "create" });
    const [welcome, createMs] = await timed(() => a.waitFor((m) => m.t === "welcome"));
    step(welcome.seat === 0 && typeof welcome.hall === "string", `A opened hall ${welcome.hall}, link lasts ${welcome.waitingMs} ms`, createMs);

    await b.open();
    b.send({ t: "join", hall: welcome.hall });
    const [joined, joinMs] = await timed(() => b.waitFor((m) => m.t === "welcome"));
    step(joined.seat === 1, "B joined the hall", joinMs);
    await a.waitFor((m) => m.t === "state");
    step(true, "both players received the first state");

    const t0 = Date.now();
    a.send({ t: "tap", dot: 7 });
    const tapState = await b.waitFor((m) => m.t === "state" && m.snapshot.lastTap?.dot === 7);
    step(tapState.snapshot.lastTap.player === 0, "A's tap reached B", Date.now() - t0);

    a.send({ t: "ping", at: Date.now() });
    const pong = await a.waitFor((m) => m.t === "pong");
    step(Math.abs(pong.serverNow - Date.now()) < 60_000, `server clock differs from this machine by ${pong.serverNow - Date.now()} ms`);

    b.socket.terminate();
    await a.waitFor((m) => m.t === "state" && m.snapshot.remote.online[1] === false);
    step(true, "A saw B go offline");

    const b2 = new Player("B again");
    b2.id = b.id;
    await b2.open();
    b2.send({ t: "join", hall: welcome.hall });
    const back = await b2.waitFor((m) => m.t === "welcome");
    step(back.seat === 1, "B came back on a new connection and kept seat 1");

    a.send({ t: "leave" });
    await b2.waitFor((m) => m.t === "state" && m.snapshot.state.result?.reason === "left");
    step(true, "A left, and B was told it won");
    b2.socket.close();
} catch (error) {
    step(false, String(error.message ?? error));
}
console.log(failed ? "\nSMOKE TEST FAILED" : "\nsmoke test passed");
process.exit(failed ? 1 : 0);
