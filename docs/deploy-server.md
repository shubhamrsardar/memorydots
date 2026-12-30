# Deploying the game server

The order of the whole deployment (server first, then the web app, then `ALLOWED_ORIGINS`) is in `docs/deploy-web.md`.

The server is one Node process: `GET /health` for a health check and a WebSocket at `/ws` for the game.
Halls live in its memory, so a restart ends every game (spec section 9).

## Run it locally

```
npm run dev -w @memorydots/server                 # restarts on change, listens on :8080
npm run smoke -w @memorydots/server               # plays a short game between two scripted players
```

The smoke script takes a URL, so the same check works against a deployed server:

```
npm run smoke -w @memorydots/server -- wss://YOUR-SERVICE.onrender.com/ws --origin=https://YOUR-SITE.vercel.app
```

Each step is printed with its timing. The first line shows how long the host took to wake up.

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8080 | Port to listen on. Render sets it for you. |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Websites allowed to connect, comma separated, no path, for example `https://memorydots.vercel.app`. **Set this on the host.** If it is forgotten, only the local development page is allowed and the real site is refused, which is loud but safe. |
| `TRUSTED_PROXY_HOPS` | 0 | How many proxies in front of the server write `X-Forwarded-For`. Use 1 behind the host's proxy, 0 locally. It decides which address the per-address limits count. |
| `CREATES_PER_WINDOW` | 5 | New halls one address may open per 10 minutes. |
| `LOG_PROXY_HEADERS` | off | Set to `1` for the first deploy: logs the address headers of the first 5 connections so you can check `TRUSTED_PROXY_HOPS`. Turn it off afterwards. |

A wrong value stops the server at start with a message that names it.

A client with no `Origin` header (a script such as the smoke test) is allowed, because it can do nothing a
browser page could not. The check keeps other websites from using visitors' browsers to reach the server.

## Render (free web service)

These values come from what I could test in a clean copy of the repo (the install, the build and the start
all ran). I could not open Render itself, so check each setting against its dashboard.

- **Repository:** this repo, root directory left empty (it is a monorepo).
- **Build command:** `npm ci -w @memorydots/server && npm run build -w @memorydots/server`
  (installs only the server's packages, about 50, and bundles the engine and session into `dist/server.js`).
- **Start command:** `npm run start -w @memorydots/server`
- **Health check path:** `/health`
- **Node version:** 20 or newer (the package says `engines.node >= 20`). Render picks the version from a
  `NODE_VERSION` environment variable or an `.nvmrc` file; check which it uses now.
- **Environment:** `ALLOWED_ORIGINS`, `TRUSTED_PROXY_HOPS=1`, and for  first deploy `LOG_PROXY_HEADERS=1`.the

### First-deploy checks

1. Run the smoke script against `wss://…/ws` (above). Expect every line `ok`. The first request may take
   up to a minute if the service was asleep, which is the "server is waking up" case the app must handle.
2. Read the service log for the `proxy check:` lines. With one proxy in front, `used=` should be your own
   public address and `x-forwarded-for=` should end with it. If `used=` shows the proxy's address, or every
   visitor would share one address, change `TRUSTED_PROXY_HOPS`. Then remove `LOG_PROXY_HEADERS`.
3. Open `https://…/health` in a browser: it should say `ok`.
4. Let the service sit idle until the host spins it down, then run the smoke script again to see the real
   wake-up time.

## What stops a restart

When the host redeploys it sends `SIGTERM`. The server closes every socket with a "going away" code, drops
its halls and exits at once (about a millisecond when idle), so players are not left waiting on a dead
connection. They will reconnect to the new process, find no hall, and see the "link expired" message.
