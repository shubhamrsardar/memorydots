> **Done.** Remote mode was built in steps 5.1 to 5.4. This file is kept for history; the current handoff is `handoff-random.md`.

# Handoff for the Remote chat (after v0.3.0)

Read `GAME_SPEC.md` first: it is the source of truth, and decisions 15 to 52 record what changed during the Bot work.

## Where things stand
- Local mode and Bot mode are playable, with a rules page ("Learn how to play"). `v0.3.0` is the tag (once the phone checks pass).
- Monorepo (npm workspaces): `packages/engine` (pure rules, shared), `apps/web` (Next.js), `apps/server` (still empty), `apps/cli`.
- Tests pass under Vitest. During the Bot work the sandbox had no network, browser or real Vitest, so visual and timing behaviour was checked only on the owner's phone; say what you could not check.

## How we work (keep)
- Divide each step into 4 small subparts and do them one by one.
- Each subpart ends with: files to add, commands (`npm test`, `npm run typecheck`, `npm run build -w @memorydots/web`), a short checklist, and a suggested commit.
- Commit format: `type(scope): lowercase subject`, for example `feat(web): add guide message`.
- Keep the design minimal. The whole game fits the screen with no scrolling. Zoom stays blocked.

## Architecture to keep
- The UI talks only to `GameTransport`: `send`, `rematch`, `onState`, `getSnapshot`, `close`. A `Snapshot` has `state`, `config`, `handoff`, `roundNumber`, `outcome`, `lastTap`, `clock`.
- `LocalTransport` runs the engine in the browser, keeps the 20 s stall clock and the handoff after a dot is added. `BotTransport` wraps it and plays the second seat. `RemoteTransport` should be the third implementation, with the server owning the rules and the clocks.
- `GameView` is generic: it takes the transport, the two players and `me` (the engine player this screen belongs to, or null on a shared screen). `viewer.ts` makes the waiting player's board untappable and decides the border (blue on your turn, grey on the opponent's).
- The engine is pure and shared. Anything the server and the screens must agree on has to live in a shared package, not in `apps/web`.

## Things Remote must take care of
- **The handoff timeline** (`apps/web/src/game/handoff.ts` and its constants in `config.ts`, 1.3 s for every turn) is used by both the transport and the board. It must move to the shared package so the server switches the turn at the same moment the screens finish fading.
- **Server choice** is still open (decision 21 and open item 10 in the spec): a thin custom server or Colyseus. Settle it first.
- **Opponent visibility:** the waiting player sees each tap live. Bot taps turn blue at once with no separate "pressed" moment (decision 29); real remote taps arrive over the network and could carry press and release if wanted.
- **Waiting screen:** `me` and `viewer.ts` already handle a screen that belongs to one player. Remote and Random can reuse them.
- **Random mode** offers a bot after 30 seconds; `BotTransport` already exists for that.
- The pace the bot copies is measured from the real player's taps passing through `BotTransport.send`; it has nothing to copy in a demo (why the demo was dropped).

## Parked
- Rules page with images or a bot-vs-bot demo, and a blue fingerprint on tapped dots (decisions 30, 50 and 51).