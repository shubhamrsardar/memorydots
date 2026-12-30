# Testing Remote games on your own machine

Everything here runs without Render or Vercel. You need `npm install` done once.

## 1. Start the server and the web app

In two terminals, from the repo root:

```
npm run dev -w @memorydots/server      # the game server on port 8080
npm run dev -w @memorydots/web         # the web app on port 3000
```

Open http://localhost:3000. Leave `NEXT_PUBLIC_SERVER_URL` **unset** (see `apps/web/.env.example`): in
development the app then uses port 8080 of whatever address the page was opened from, so it works from
localhost and from your phone without any setting. Setting it to localhost would break the phone.

The server starts with only `http://localhost:3000` allowed to connect. That is why the phone steps below
need one setting.

A quick check that the server works by itself:

```
npm run smoke -w @memorydots/server
```

## 2. Play against yourself on one computer

One browser is one player: its ID is kept in that browser's storage, and a second tab of the same browser is
the same player (it takes its own seat back instead of joining). So use one of these:

- **A normal window and a private window**, or two different browsers. Create the game in one, copy the link
  (**Copy link**), and open it in the other.
- **Two tabs with a `slot`** (development only, never in a production build): open
  `http://localhost:3000/?slot=a` in one tab, choose Remote, and in a second tab open
  `http://localhost:3000/?slot=b&hall=CODE` using the code from the first tab's address bar. Each slot is its
  own player.

Reloading a tab during a game takes the same seat back, because the hall code stays in the address bar.

## 3. Play with your phone on the same Wi-Fi

1. Find your computer's address on the Wi-Fi. When the web app starts it prints it:
   `Network: http://192.168.1.20:3000`. On a Mac it is also `ipconfig getifaddr en0`.
2. **Tell the server to accept the phone's page.** The address in step 1 must be in `ALLOWED_ORIGINS`, with
   `http://` and the port, and `http://localhost:3000` kept if you also use the computer:

   ```
   ALLOWED_ORIGINS=http://localhost:3000,http://192.168.1.20:3000 npm run dev -w @memorydots/server
   ```

3. Open `http://192.168.1.20:3000` on the phone. Choose Remote, copy the link, and open it in a browser on the
   computer or on a second phone.

The web app's development server accepts pages from the private network ranges (`192.168.*.*`, `10.*.*.*`,
`172.16.*.*` to `172.31.*.*`) and `*.local` names by default. For any other address, such as a VPN, start it with
`ALLOWED_DEV_ORIGINS=that-address`.

These pages are plain `http`, which browsers treat as not secure. The app is built for that: the link is copied
the older way, and the player ID does not use features that need a secure page. (If copying ever fails, the
link is shown on screen to copy by hand.)

### If something does not work

| What you see | Likely cause |
| --- | --- |
| The page loads on the phone but nothing responds to taps | The phone's address is not allowed by the web app's development server. Use `ALLOWED_DEV_ORIGINS`. |
| The landing board keeps saying "Waking the server for Remote" and Remote never connects | The server refuses the page's address. Add `http://<computer address>:3000` to `ALLOWED_ORIGINS` and restart the server. |
| "Can't reach the server" | The server is not running, the phone is not on the same network, or the computer's firewall is blocking port 8080 (and 3000). |
| "This link has expired" | A link lasts 30 seconds if nobody opens it, and a restarted server forgets every game. Make a new one. |
| "This room is full" | Two players are already in that game. |

The computer's firewall may ask whether to allow Node to accept incoming connections: allow it. That is the
one step here I could not try.

## 4. What to check by hand on a real phone

Automated tests cannot tell you how it feels. Worth trying, on two phones if you can:

- The dots: does a tap feel immediate on your side, and how long until the other phone shows it?
- The pause after a dot, and the turn passing, on both screens.
- Locking one phone for a few seconds, then unlocking: the other sees the low-network icon, and the locked
  phone says "Reconnecting…" and carries on. Remember a lost connection is a stall: after 20 seconds the round
  is lost (spec section 7).
- Switching one phone's Wi-Fi off and on.
- A wrong tap, the result, **Rematch** on one phone (the other gets the question), Accept, and Decline.
- **Leave** during a round, and after one.
- Opening a link that has expired, and a link to a full room.

## 5. Automated checks

```
npm test            # all packages; the server's end-to-end tests use real sockets on this machine
npm run typecheck
```

`apps/server/src/e2e.test.ts` plays whole Remote games (meeting through a link, a round, rematch, decline,
leave, a cut connection, a restart) between the real server and real clients, without a screen.
