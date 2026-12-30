# Deploying the web app, and joining it to the server

The web app is a static-ish Next.js app. It talks to the game server (see `deploy-server.md`) only for Remote
games; Local and Bot work without it.

## The order

1. **Deploy the server first** (`docs/deploy-server.md`) and run its smoke test. Note its address, for example
   `https://memorydots-server.onrender.com`.
2. **Deploy the web app** (below) with `NEXT_PUBLIC_SERVER_URL=wss://memorydots-server.onrender.com/ws`.
3. **Tell the server which website may connect.** On Render set
   `ALLOWED_ORIGINS=https://YOUR-SITE.vercel.app` (the exact address, no path, no trailing slash; add a custom
   domain too if you have one) and let the service restart.
4. Run the server's smoke test with that origin:
   `npm run smoke -w @memorydots/server -- wss://memorydots-server.onrender.com/ws --origin=https://YOUR-SITE.vercel.app`
5. Check the first-deploy items in `deploy-server.md` (the `proxy check:` log lines and `TRUSTED_PROXY_HOPS`).
6. Play on two phones.

## Vercel

I could not open Vercel, so check each setting against its dashboard.

- **Project:** import the repo. Set the **Root Directory** to `apps/web`. The framework is detected as Next.js.
- **The workspace packages:** the app imports `packages/engine` and `packages/session` from outside its folder.
  Vercel must be allowed to use files outside the root directory during the build (the project setting is
  usually called "Include files outside of the Root Directory in the Build Step"), and the install must run
  from the repo root so the workspaces are linked. `next.config.ts` already lists both packages in
  `transpilePackages`, and a production build of this repo succeeds locally.
- **Environment variable:** `NEXT_PUBLIC_SERVER_URL` = the server's secure WebSocket address, ending `/ws`.
  It is read **when the app is built**, not when it runs, so changing it needs a new deployment.
- **Without that variable** a production build does not offer Remote at all (and a link with a hall code says
  "Remote games are not available here"), on purpose: it will not guess a server.
- **Preview deployments** have different addresses, which the server's `ALLOWED_ORIGINS` does not include, so
  Remote will not connect on a preview. Add a preview address to `ALLOWED_ORIGINS` when you want to test one.

## When something is wrong in production

| What you see | Likely cause |
| --- | --- |
| No Remote option in the opponent list | `NEXT_PUBLIC_SERVER_URL` was not set at build time. Set it and redeploy. |
| The landing board says "Waking the server for Remote" for more than about a minute, then "Can't reach the server" | The server is down, or `ALLOWED_ORIGINS` does not list the site's exact address, or `NEXT_PUBLIC_SERVER_URL` is wrong. Open `https://<server>/health`: it should say `ok`. |
| Remote connects, then "Servers are busy, try again soon" | The server is at its hall cap (10, with 3 waiting), or one address has opened 5 halls in 10 minutes. |
| Everyone seems to share one limit | `TRUSTED_PROXY_HOPS` is wrong, so every visitor counts as one address. See the proxy check in `deploy-server.md`. |

## First real test, in this order

1. Open the site on a phone, wait for the landing board to settle, and note whether the "waking" line showed.
2. Create a link, send it to a second phone through your usual messaging app, and see how long it takes to
   arrive and open (the link lasts 30 seconds; spec open item 3 asks whether that is enough).
3. Play a round, a rematch, a decline, and a Leave.
4. Let the server sit idle until the host puts it to sleep, then start a game: this is the real wake-up time.
