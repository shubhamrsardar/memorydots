# Handoff for the Random chat (after step 5, Remote)

Read `GAME_SPEC.md` first: it is the source of truth. Decisions 15 to 73 record what changed since the original
canon; 53 to 73 are the Remote work (server, protocol, client, screens). Sections 5, 6 and 10 describe Random.

## Where things stand
- Local, Bot and Remote are built and playable, with the rules page. Suggested tag once the phone checks pass:
  `v0.4.0` "Remote mode complete".
- Monorepo (npm workspaces): `packages/engine` (pure rules), `packages/session` (shared: `GameSession`, the wire
  protocol, `RemoteClient`, the clock shift, the round score), `apps/server` (the `ws` server), `apps/web`
  (Next.js), `apps/cli`.
- Tests under real Vitest: engine 21, session 85, server 161, web 167, all green. Typecheck is clean.
- **Not built yet, and in the MVP (spec section 11):** Random mode, and a visible **session scoreboard**. The
  server already counts wins per room (`snapshot.remote.score`, shared ending = one win each, decision 58), but
  no screen shows it in any mode.
- Never run on a real phone or on Render/Vercel yet (see `docs/local-testing.md`, `docs/deploy-server.md`,
  `docs/deploy-web.md`). Say what you could not check.

## How we work (keep)
- Divide each step into 4 small subparts, do them one by one, ask for go before each.
- Each subpart ends with: files (and the expected `git status`, by folder, so a missed folder shows at once),
  commands (`npm test`, `npm run typecheck`, `npm run build -w @memorydots/web`), a short checklist, and a
  suggested commit `type(scope): lowercase subject`.
- Keep the design minimal: the whole game fits the screen with no scrolling, zoom stays blocked.
- Read and reflect before building a step; push back with reasons; record each decision in the spec's decision
  table (next number is 74).
- Check whether the sandbox has network (npm registry) and a browser at the start. The Remote chat did: real
  Vitest, the real `ws` server, and a real Chromium (Playwright) with two phone-sized profiles all worked, and
  caught real bugs. If they are there, use them; do not assume "no network". Background processes end with the
  command that started them, so start servers and run the check in one command. The working copy can vanish
  between turns: keep the step zips and rebuild from the upload plus the zips if it does.

## Architecture to keep
- The UI talks only to `GameTransport`: `send`, `rematch`, `onState`, `getSnapshot`, `close`.
  `LocalTransport` and `RemoteTransport` are thin subclasses of `GameSession` and `RemoteClient`; `BotTransport`
  wraps `LocalTransport`.
- The server owns the rules and the clocks. A screen sends intents (`create`, `join`, `tap`, `leave`, `rematch`,
  `decline`, `ping`; first message `hello` with the secret browser ID) and never says who it is. Messages are
  validated in `packages/session/src/protocol.ts`.
- Server layers: `Hall` (two seats, a `GameSession`, link timer, rematch, leave, abandon timer, no sockets) <
  `HallRegistry` (codes, caps, one hall per player, routing) < `SocketSession` (hello, limits, parsing, one per
  socket) < `gameServer.ts` (HTTP `/health`, `ws`, origin check, heartbeat, caps). Each layer is tested without
  the one above it, and `e2e.test.ts` plays whole games over real sockets.
- Client: `RemoteClient` (connection, reconnect with backoff, status, `leave()` vs `close()`) and the web screens
  `RemoteGame`, `LobbyView`, `GameView` (generic over `players` and `me`), `RematchDialog`, `GameApp`.
- The hall code is public and random; the browser ID is secret and never in a link, a URL, a log or a message to
  the other player (decision 54).

## What Random needs (spec section 5, 6; numbers are guesses to settle)
**Server**
- A second pool in `HallRegistry`: a hall gets a `kind` (`"remote"` or `"random"`), and the pools never match
  (spec: "Random and Remote use separate pools").
- A new client message, `{ t: "random" }` (add it to `protocol.ts` with `parseClientMessage` tests; the first
  message is still `hello`). The registry then: if this player already has a hall, treat like `create`
  (return it); else find the **longest-waiting** random hall that is not this player's own (a device must not
  match with its own hall: compare browser IDs) and join it; else create a random hall that waits 30 seconds.
  The owner of the waiting hall is seat 0 and moves first, so whoever waited longest plays first.
- Caps are shared: 10 halls in all, 3 waiting (decision 59). A searcher who *joins* a waiting hall creates
  nothing, so only creating counts against the waiting cap, and the per-address limit of 5 halls per 10 minutes
  should count only halls actually opened (see `SocketSession.create`).
- After 30 seconds with no match the existing link timer closes the hall with `closed: expired`. For Random the
  screen should read that as "offer a bot or search again", not as a notice.

**Client**
- `RemoteIntent` gets `{ kind: "random" }`. `RemoteClient` already reconnects by joining the hall code it was
  given in `welcome`, which works for a random hall too.
- `RemoteGame` needs a Random waiting view ("Looking for an opponent", the 30 second countdown, Cancel) in
  place of the link view, then, on expiry, a two-choice pop-up: **Play a bot** (switch to the existing
  `BotGame`) or **Search again** for another 30 seconds.
- The opponent is labelled "Random" with logo R and the name written under the avatar (spec section 8, open
  item 4). Add a `RANDOM` player and a `randomPlayers(seat)` beside `REMOTE` and `remotePlayers`; the avatars
  need an optional name line.
- Add "Random" to `opponentOptions`.
- **Decide with the owner:** whether a Random game keeps `?hall=CODE` in the address bar. With it, reloading
  rejoins the game, but the address then works as an invite into that room. Without it, a reload leaves the
  game (the stall rule then loses the round).
- The scoreboard screen, if done here, should read `snapshot.remote.score`.

**Suggested split for step 6**
1. Protocol and registry pool (server logic and tests, no sockets).
2. Client intent and the end-to-end tests with two real clients (match, own hall never matches itself, longest
   waiter first, 30 second expiry, separate pools).
3. Screens: Random option, search view, bot offer, avatars, address handling.
4. The session scoreboard, docs, the final MVP check on devices.

## Known open items and loose ends
- Latency policy (spec section 7, open item 1): the plain version is built (server clock, no round-trip
  compensation). Decide after a real two-phone test.
- Link length (open item 3): 30 seconds, to tune after sending a link through a messaging app.
- The share sheet for the link (post-MVP, decision 69) and the CAPTCHA (skipped, decision 68).
- `npm run lint` fails to start in the web app: `typescript-eslint` does not support TypeScript 7. Fix the
  toolchain (pin TypeScript 6 or update the lint packages) before relying on lint.
- `npm audit` reports a critical `cross-spawn` and a low `minimatch`, both through the lint tooling (not the
  server's runtime); fix with `npm audit fix` in its own commit.
- `handoff.zip` is committed in the repo root and can be removed.
- Spec section 12 still mentions the Colyseus testing package; it is no longer used.
- Render's real behaviour (wake-up time, what its sleeping host answers, the real `X-Forwarded-For` layout,
  the Node version setting) is untested. Read the first-deploy checks in `docs/deploy-server.md`.

## Things that bit us (so they do not again)
- A zip step applied only in part: the `packages/session` files were missing and 27 server tests failed in a
  confusing way. Always compare `git status` with the expected list.
- `crypto.randomUUID` does not exist on pages that are not secure (plain http over a Wi-Fi address). The player
  ID uses `getRandomValues`. Check any new browser API for the same limit.
- `next dev` blocks other addresses (a phone) unless `allowedDevOrigins` allows them; `next.config.ts` allows
  the private ranges.
- A browser `WebSocket` and the `ws` library only both fit `SocketLike` because the event parameters are `any`.
- React Strict Mode mounts, unmounts and mounts every effect in development: `close()` must never forfeit; only
  `leave()` does.
- One browser is one player (its ID is in `localStorage`); use two browsers, a private window, or `?slot=`.
- Tests that wait for real sockets need `until(...)` helpers, not fixed sleeps; run the server suite a few times
  to look for flakiness.

## Parked
- Rules page with images or a bot-vs-bot demo, and a blue fingerprint on tapped dots (decisions 30, 50, 51).
