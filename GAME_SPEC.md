# memorydots: Game Canon (v1)

Nov 11, 2026 · @Shubh · updated Dec 1, 2026 (build decisions, see section 14)

This is the single source of truth for what memorydots is and how it behaves. It was built from the framework, brain dump, two grilling rounds, clarifications and the accepted improvements of 2026-11-09 to 2026-11-11. The repo now implements the shared rules engine and Local mode: where code and this canon differ, this canon wins.

**Status:** draft for the owner's validation. After validation, paste it whole into Copilot or any other LLM as context.

**Notation**

- **\[D\]** decided by the owner.
- **\[O\]** open: settle while building, and record the answer in the decision log.
- Requirement words (MUST, SHOULD, MAY) are used loosely as in RFC 2119: MUST is a rule of the game, SHOULD is a strong default, MAY is optional.

## 1. Purpose and audience

**One-sentence pitch \[D\].** memorydots is a two-player, turn-based memory game on a shared 5×5 grid of 25 dots, where players take turns replaying a growing sequence from memory and adding one new dot, and the first to forget loses.

**Why it exists \[D\].**

- A memory and focus training game, aimed at building focus in younger players and keeping ageing players mentally active. It grew out of a park-bench game in which two people take turns naming objects from a growing list.
- Players should feel "I almost knew it" after a loss and want to play again.
- For the builder: a free-to-host, production-ready portfolio project with clean abstractions and good documentation, built as a functional MVP for a limited set of users, with zero budget and a timeline of a few weeks.

**Claims policy \[added by this canon, to confirm\].** The game MUST NOT claim to prevent or treat dementia or any condition. See Appendix A for the evidence. Copy should say "memory and focus game".

**Audience \[D\].**

- Seniors and academic people who want to sharpen memory, in casual-competitive play (friends, strangers, no rankings).
- Not for children who cannot grasp the rules.
- Played on the web, mobile-first with a good desktop experience, in short sessions.

## 2. Glossary

- **Dot:** one of the 25 tappable positions on the 5×5 grid.
- **Sequence array:** the ordered list of dots added so far in a match. It grows by exactly one per turn and is the single source of truth for a match.
- **Turn:** one player's go. It has a **replay phase** (tap the whole sequence from memory) followed by an **add phase** (pick one new dot).
- **Playground:** the rounded-corner square that holds the 25 dots.
- **Creator / joiner:** the player who owns a hall / the player who joins it. The creator is always shown on the left, the joiner on the right.
- **Hall:** the container created when a player generates a Remote link or starts a Random search.
- **Room:** the pairing of exactly two players inside a hall. Room ID is creator ID plus joiner ID.
- **Round:** one match from start to a decided result. A room can hold many rounds (rematches).
- **Level:** a stage inside a round. The MVP has only level 1 (5×5).
- **Stall:** a player taking too long to tap in their turn.
- **Shared ending:** all 25 dots replayed correctly, so both players win. Named **"Perfect Recall – both players win"**.
- **Handoff:** the pause after a dot is added, before the turn transfers. It shows the finished sequence, then fades the whole sequence and the ring around the new dot away together, and always lasts 1 second.
- **Landing board:** the landing screen, which is the game board itself with the dots untappable and an empty opponent slot.
- **Guide bar:** the strip below the avatars, holding the guide message and the text links (Leave, Rematch).

## 3. Core rules

**Players and board \[D\].** Exactly 2 players, always: no spectators, no third player. One may be a bot. The board is a 5×5 grid of 25 dots. The grid size MUST be a parameter in code even though the MVP ships only 5×5.

**The sequence array \[D\].**

1. It starts empty and grows by exactly one dot per turn.
2. A dot MUST NOT appear twice: the new dot is always chosen from dots not already in the array.
3. The maximum length is 25. Player 1 adds dot 1, 3, 5 and so on, so Player 1 adds the 25th. Player 2 then only replays all 25.
4. For remote and random play, the server holds the array. Local and bot play hold it on the client, using the same shared rules code.

**A turn \[D\].**

1. **Replay phase.** The active player taps the array from the first dot, in order, from memory. Each correct tap turns that dot blue at once, in one steady blue with no fade and no number (see Dot states), and the dot is not tappable again for the rest of the turn. Turn 1 has an empty array, so it has no replay phase.
2. **Add phase.** Once the number of correct taps equals the array length, the player must add one new dot. The game does not announce this in any other way, apart from a short guide message ("add one new dot", see section 8); the dots tapped so far stay blue and the untapped ones are white.
3. The player taps one dot. It turns blue like any tapped dot and gets a blue ring. The dots tapped this turn stay blue. At the end of the handoff the whole sequence and the ring fade away together, so the board is clean for the next player and nothing changes abruptly.
4. **Handoff \[D\].** The board holds: the player who added the dot stays highlighted as the active player, nobody can tap, the guide message reads "Player 1 added a dot", and the new dot is ringed in blue while the dots tapped this turn stay blue. After half a second the whole sequence and the ring around the new dot fade away together (0.4 seconds), and after a 0.1 second settle, so the fade has surely finished on screen, the turn transfers and the border crossfades to the other player. The pause is 1 second for every turn, whatever the length of the sequence. The board is fresh for the next player: every dot is tappable, and their stall clock starts only now.

There is no separate replay animation at the switch. The waiting player has watched the active player's taps live, and replaying the sequence would hand over the answer.

**Wrong tap \[D\].** Any wrong tap ends the round immediately, in the MVP (3 hearts is a later idea). Tapping a non-array dot during the replay phase counts as wrong, so players must remember the length of the sequence. The wrong dot shows a red cross and the correct dot shows full blue for about 2 seconds. Then the result is declared for about 2 seconds, and the rematch request becomes available.

**Result \[D\].** The first player to make a mistake or stall out loses and the other wins. The winner gets a crown and the loser a red ring on their avatar. If all 25 dots are replayed correctly, the ending is **"Perfect Recall – both players win"**.

**Opponent visibility \[D\].** Each tap by the active player MUST appear on the waiting player's screen in real time: the dot turns blue when tapped and stays that blue until the turn passes (decision 29 says how Bot taps differ).

## 4. Timing and feedback constants

All values below are configuration constants, not hard-coded numbers, so they can be tuned after playtests. Times are approximate where marked.

| Constant | Value | Applies to | Status |
| --- | --- | --- | --- |
| Idle limit before countdown | 10 s with no tap in your own turn | All modes | \[D\] |
| Visible countdown | 10 s, shown on the avatar, ends the round and the opponent wins | All modes | \[D\] |
| Total stall limit | 20 s (10 s idle + 10 s countdown) | All modes | \[D\] |
| Timer reset | Any tap by the player whose turn it is resets the idle limit; the clock does not run during the handoff | All modes | \[D\] |
| Handoff after a dot is added | 1 s: a 0.5 s hold on the finished pattern, then the whole sequence and the ring around the new dot fade away together (0.4 s), then a 0.1 s settle and the turn transfers. The new dot is ringed in blue, the dots tapped this turn stay blue, the adder stays highlighted and the board is untappable meanwhile | All modes | \[D\] |
| Wrong-tap reveal | about 2 s with the correct dot shown in full blue | All modes | \[D\] |
| Result display | about 2 s, then rematch becomes available | All modes | \[D\] |
| Bot tap pace | Replays at the median gap of the player's last replay, kept within 0.35 to 1.2 s (0.6 s when there is none yet); 1.5 s before adding its new dot | Bot | \[D\] |
| Random search | up to 30 s, then offer bot or search again for another 30 s | Random | \[D\] |
| Unjoined Remote link | expires after 30 s | Remote | \[D\] |
| Hall cap | 10 halls | Remote, Random | \[D\], scope \[O\] |
| Disconnect grace period | none: a disconnect is treated as a stall | Remote, Random | \[D\] |

## 5. The four modes \[D\]

All four modes ship in the MVP. They share one mode-agnostic abstraction and one rules implementation. A mode differs only in where the other player's input comes from. Build order: Local, then Bot, then Remote, then Random (decision 24).

**Local.** Two people share one screen, so neither is "You": the creator is **Player 1** (logo 1) on the left and goes first, and the other player is **Player 2** (logo 2) on the right. No link is needed: choosing Local from the opponent list on the landing board starts the game with the dots ready. It runs fully on the client, outside the hall cap, and the waiting player watches the live taps, like sitting beside a chess board.

**Remote.** The creator generates a link and sends it to a friend. The first person to open it joins; a third person sees "room is full". The creator goes first. The opponent is labelled "Remote" (logo R). The server is authoritative.

**Random.** A matchmaking mode in the spirit of chess.com. Starting a search creates a hall, or joins the longest-waiting hall if one exists. The owner of the waiting hall is the creator and goes first; the joiner enters a room in that hall. The opponent is labelled "Random" with logo R, and the name written under the avatar tells Remote and Random apart. Random and Remote use separate pools and can never match each other. After 30 seconds with no match, the player is offered a bot or another 30-second search. The server is authoritative.

**Bot.** One human against a bot that never forgets, so the human can at best reach the shared ending and can lose. The bot picks each new dot at random from the remaining dots and replays at the pace of the player's own last replay, then pauses a little longer before adding its new dot, so it looks like it is simply copying the player without failing. The bot is labelled "Bot" (logo B). It runs on the client, outside the hall cap. A smarter dot-choice heuristic is a post-MVP idea.

## 6. Halls, rooms, rounds and levels \[D\]

**Hierarchy.** A hall holds one room. A room holds many rounds. A round holds many levels (the MVP has one). Local and Bot modes do not create server halls.

**Remote lifecycle.**

1. The creator generates a link. This creates a hall with a random public code, which is what the link carries (decision 54). The creator takes seat 0 and waits on a waiting screen that shows the link.
2. The link expires after 30 seconds if nobody joins, and also if the creator presses Leave before anyone joins. A dropped connection alone does not end it early (decision 57).
3. The joiner opens the link, has their own anonymous ID, and takes seat 1 of the room.
4. Round 1 starts. A third visitor sees "room is full".
5. Rematches happen in the same room as new rounds.

**Random lifecycle.** A hall is created when a search starts. If a waiting hall already exists, the searcher joins the longest-waiting one and a room forms inside it. Otherwise a new hall is created and waits up to 30 seconds. A device MUST NOT match with its own hall.

**First turn \[D\].** The creator always starts the first round. In Random, the creator is the owner of the waiting hall, so whoever waited longest plays first. After a rematch, **the starter alternates** each round.

**Rematch \[D\].** After a round ends, either player can send a rematch request. The other player sees a chess.com-style pop-up where the mode selection normally appears. The requester sees a pop-up with an animation reading "waiting for approval". If accepted, a new round starts in the same room. If declined, the game ends and both players return to the landing board.

**Session scoreboard \[D\].** The room keeps a running score across rounds (for example 2–1), held in server memory only, and cleared when the hall closes.

**Leaving \[D\].** The Leave button opens a blurred confirmation dialog. Leaving on purpose during a live round counts as a loss, so the other player wins; once the round has ended (the result is decided) leaving is not a loss, and the dialog says only that the game is over and the player will go back to the start (decision 76). In Remote and Random, the hall stays open until the remaining player also leaves, so they can see a win message instead of the game silently closing. After both have left, the hall closes, and players must create a new link or search again. In Local and Bot, leaving returns to the landing board (section 8).

**Cap \[D\].** At most 10 server halls at once, to protect the free-tier host. The 10 applies to Remote and Random together, and halls still waiting for an opponent have a smaller cap of their own, 3 (decision 59).

## 7. Stalls, disconnects and latency

**Stall \[D\].** If the active player makes no tap for 10 seconds, a visible 10-second countdown starts on their avatar. Any tap resets it. If it reaches zero, the round ends and the opponent wins. Total allowance: 20 seconds. This applies in all modes, and the clock MUST be kept by the server in Remote and Random.

**Disconnect \[D\].** A disconnect, whether from a network problem or a closed tab, is treated exactly like a stall. The disconnected player's avatar shows a low-network icon. If they rejoin and tap, the timer resets. There is no separate grace period.

**Rejoin \[D\].** Without accounts, a returning player is recognised by the anonymous browser ID stored on their device. If the ID is lost (storage cleared, another device), rejoining is simply not possible, and the owner accepts that.

**Latency \[O\].** A real concern. The owner's direction: a player whose lag is too large should not be allowed to move, as on chess.com, and the low-network icon plus the stall timer are the first tools. Two cases need design: one player on a poor network, and both players on poor networks. Candidate techniques, all undecided: instant local feedback for a player's own taps, a short buffer to replay the opponent's taps at their original rhythm, and a stall clock that allows for measured round-trip time. Develop this while building, using a real two-device test.

## 8. UX, design and accessibility \[D\]

The design file is in Figma and is still incomplete. This section records the behaviour that is decided.

**Layout \[D\].** The creator is always on the left and the joiner on the right. In Remote, Random and Bot your own avatar is "You" (logo Y). In Local, two people share one screen, so the avatars are Player 1 (logo 1) and Player 2 (logo 2). The opponent's avatar is labelled Remote (R), Random (R, with the name written under it) or Bot (B). From top to bottom: the playground, the avatars directly under it, the guide bar, and the Learn Rules button (not yet built).

**Landing board \[D\].** The landing screen is the game board itself: the 25 dots are dimmed and untappable, You (Y) is on the left, and the opponent's place on the right holds an empty slot, a human icon with a plus, labelled "Add opponent". The guide message reads "Add an opponent to start". Tapping the slot opens a list of opponent types (Local, Remote, Random, Bot; only the ones that are built are listed). Local and Bot start at once; Remote and Random show a waiting state in the slot first. Leaving a game returns to the landing board.

**Phone layout \[D\].** The whole game (playground, avatars and guide bar) MUST fit the visible screen with no scrolling and no need to zoom. The playground takes the height left over and is the largest square that fits, up to 20 rem wide. Dots are drawn at 72% of their grid cell and at most 42 px, three quarters of an avatar's 56 px, so they read as dots; the whole grid cell is the tap target. The "memorydots" title is shown only on tall screens (at least 700 px high) to save space on short ones. The game is portrait only: a website cannot lock the orientation, so a touch screen held sideways and short shows "Turn your phone upright to play" (the stall clock keeps running behind it). The page uses a dark colour scheme from the first paint; a blank frame from the browser itself before the page loads cannot be controlled.

**Whose turn.**

- The avatar rings say whose turn it is and how far through the turn that player is (decision 75): at the start of a turn the active player's ring is full blue and thick and the other's is dull grey and thin, each tap of the turn moves one step from the first to the second, and when the new dot has been added the turn has fully passed. The active player's name is also bold.
- The playground has a border for the whole round. On a screen that belongs to one player (Bot, Remote, Random) it follows that player's own ring (decision 75): blue at the start of their turn, grey once it is over, and in between as their ring moves, so the blue coming back says "your turn"; the grey is about 4.4:1 against the black board. Nothing covers the dots: the grey border, the avatar ring and the guide message say you cannot tap now, and a tap on a dot does nothing. In Local there is one shared playground, so the border stays blue while a round is live. The border fades out when the round ends.
- The countdown and the low-network icon appear on the avatar.
- The guide bar sits below the avatars, at the bottom, so a message that changes never moves the playground or the avatars. It holds a short guide message saying whose turn it is and what to do next, and a row of text links: Leave, and Rematch when available. The message is a screen-reader live announcement. The message box always has room for two lines, a quiet detail line under it is always present (it holds the reach marker once a result is declared and is empty otherwise), and the links row is always present, so the playground never changes size. The guide message MUST NOT reveal how many dots are in the sequence, because players must remember it.

**Dot states.** Dim means not tappable (the landing board and the dots after a round). Full white means tappable. A dot being pressed turns blue, the same steady blue a tapped dot keeps (90% of the brand blue, about 3.2:1 against a white dot), so a tap has no step in colour. A tapped dot turns that blue at once and keeps it until the turn passes, with no fade, no shades and no numbers: players remember the sequence by where the dots are, not by names. Untapped dots are plain white; there are no question or plus marks. A white cross on a red dot is a wrong tap. The newly added dot has a blue ring, and after a wrong tap the right dot has one too. A state is carried by more than hue: a tapped dot differs from a white one by lightness (at least 3:1), and the ring and the cross are shapes.

**Colours.** Blue is the brand colour: the "memorydots" title, the avatar ring, the border around the playground (grey while it is the opponent's turn), the tapped dots and the ring around the newly added dot, and clickable text such as Leave and Rematch, which is also underlined. There is no green. Red means the wrongly tapped dot and the loser's ring. Black is the default dark-mode background. White and its shades are the dots. Dark mode is the default; a light-mode toggle is later. Colour is not the only cue: a tapped dot also differs from a white one in lightness (at least 3:1), and crosses, the ring on the new dot and the crown carry meaning too.

**Result display.** After a wrong tap the board reveals the wrong dot (red cross) and the correct dot (full blue, with a ring) for about 2 seconds, then the result message shows for about 2 seconds, then Rematch becomes available as a text link in the guide bar. Other endings skip the reveal. A crown goes on the winner's avatar and a red ring on the loser's; in the shared ending both players get a crown. In Remote and Random the rematch pop-up flow applies (section 6).

**Message wording \[O\].** Current wording, to be settled after playtests: "Add an opponent to start"; "Player 1's turn: tap the dots in order"; "Player 1's turn: add one new dot"; "Player 1 added a dot"; "Wrong tap"; "Player 1 wins: Player 2 tapped the wrong dot" (or "ran out of time", or "left"); "Perfect Recall – both players win". In Remote, Random and Bot the local player's turn would read "Your turn".

**Screens.** A single-page app with seamless components, not separate page loads: the landing board, Learn Rules, Waiting (Remote link or Random search), Game, Result overlay, Leave dialog, and the messages Room full, Expired link and Offline. The Learn Rules page is written text only for now (images and a bot-vs-bot demo are later ideas), in English. It opens from a "Learn how to play" text button in the links row under the avatars on the landing screen, has Close at the top and Back at the bottom (both return to the landing screen, and Escape does too), and carries the honour-system line.

**Language \[D\].** English only. The rules page may get more languages later.

**Accessibility \[D\].** Large tap targets and text, strong contrast, colour-blind-safe cues, short screen-reader announcements for turn changes and the add phase, and reduced-motion support.

**Accessibility boundary for the MVP \[D\].** Keyboard navigation, focus management and spoken dot positions are post-MVP. memorydots is a primarily visual, spatial game, and non-visual play is better served by a separate audio-first game than by a retrofit. The MVP's screen-reader support is the live guide message. Pinch-zoom is blocked in the viewport settings by the owner's choice: if a screen is too short to tap comfortably, a smaller grid level is the intended answer, not zoom; see open item 11.

**Readability \[D\].** Text meets 4.5:1 contrast and dots, rings and borders meet 3:1 against their background. Small text links use a lighter blue (about 8:1 on black); the brand blue is kept for the title, rings and borders. Dimmed dots are white at 40% (about 3.7:1) and the inactive avatar ring matches. The Leave confirm button is white on a darker blue. The guide message is 18 px, labels are at least 16 px, links are 18 px in a 40 px tall row, and focus rings are 3 px white. Motion (the border crossfade and the handoff fades) switches off under "reduce motion".

## 9. Architecture and stack

**Stack \[D\].**

- **Client:** Next.js, deployed on Vercel, styled with Tailwind. React Native is a possible later step.
- **Real-time server:** a thin custom `ws` server, deployed on Render, kept behind a thin transport interface so the real-time provider can be swapped. Socket.io and Firebase were considered. Firebase Cloud Functions need the pay-as-you-go Blaze plan, which conflicts with a zero-cost goal. **Settled (decision 53):** Remote and Random use a thin custom server built on the `ws` library, not Colyseus. It stays behind the transport interface either way.
- **Persistence:** none in the MVP. Halls, rooms and scoreboards live in server memory. A database comes later, with auth and telemetry.
- **Tools:** the repo on GitHub is the source of truth. Development uses VS Code with Copilot Agent and other LLMs. Design lives in Figma.

**Transport interface \[D\].** At minimum: create hall, join hall, send tap, on event, reconnect. The rest of the app MUST depend only on this interface, never on Colyseus types directly.

**Shared rules engine \[D\].** One implementation of the rules, written as pure functions or a state machine with no network or UI code. It is used by the client for Local and Bot, and by the server for Remote and Random.

- Inputs: a tap or an add-dot event and the current state.
- Outputs: the new state, or a loss with its reason.
- It owns the sequence array, the phase (replay or add), the tap position, the turn, and the result.

**Repo layout \[D\].** An npm workspaces monorepo: `packages/engine` (the shared rules), `apps/web` (Next.js), `apps/server` (Remote and Random) and `apps/cli` (a terminal adapter over the engine). The engine is never deployed on its own: each app bundles it at build time from the same commit.

**Game transport \[D\].** The UI talks to a `GameTransport` and never runs the rules itself: `send(event)`, `rematch()`, `onState(callback)`, `getSnapshot()` and `close()`. A snapshot carries the config, the engine state, the last outcome, the stall clock times, the last tap, the handoff and the round number. Local and Bot use an in-browser `LocalTransport`, which also keeps the stall clock and the handoff pause. Remote and Random will use a network implementation, where the server keeps them, so the UI is the same in every mode.

**Authority \[D\].** In Remote and Random the server decides everything: it holds the array, validates taps, keeps the stall clock and declares the result. Clients send intents and render the state they receive.

**Hosting limits (verified 2026-11-10).**

- A free Render web service spins down after 15 minutes without inbound traffic (WebSocket messages count), takes about a minute to spin back up, and may be restarted at any time. So all server state is disposable, and a restart can end a live match. The owner accepts this for the MVP.
- The landing board SHOULD ping the server on load to wake it early, and show "Waking the server, about a minute" if it is still starting.

**Known scaffold issue.** Two players ended up in one Colyseus room from a single browser tab because the connect effect ran twice. This is most likely React Strict Mode running effects twice in development. The client MUST clean up its connection in the effect cleanup, and treat the connection as a single owned resource. The web package currently lists both `@colyseus/sdk` and the older `colyseus.js`; only one should remain.

**Out of scope for the MVP \[D\].** Accounts, high scores, chat, spectators, leaderboards, telemetry, and any persistent database.

## 10. Identity, abuse protection and limits \[D\]

**Anonymous player ID.** On first visit the browser generates a random ID and stores it locally. The server uses it as the player's identity. It replaces any idea of identifying people by IP or Wi-Fi, so two people on the same network are two players. It also prevents a device matching with its own hall, and serves as the rejoin token, so it is a secret: it is never put in a link and never sent to the other player (decision 54). Weakness: clearing storage or using incognito creates a new ID.

**Protection against abuse.**

- Limit hall creation per IP as a rate limit, not as identity.
- Keep the 30-second expiry on unmatched halls, and give waiting halls their own small cap so they cannot crowd out real games.
- Keep the overall cap of 10 halls, which protects scalability on the free tier.
- Add a free CAPTCHA-style check before creating a hall (Cloudflare Turnstile is one option, as far as the author knows).
- Residual risk accepted: a determined person with several browsers can still hold slots. This is acceptable for a demo.

**Cheating \[D\].** Noting the sequence down on paper cannot be prevented. It is accepted for the MVP. The Learn Rules page carries an honour-system line. Revisit if rankings or accounts are introduced.

**Telemetry \[D\].** None in the MVP. If gameplay is later logged (for example to train the bot), it MUST come after authentication and with consent, since the audience includes seniors.

## 11. MVP scope and build order

**In the MVP \[D\].**

- Web app, mobile-first and good on desktop, no sign-in.
- Level 1 only, a 5×5 grid, with the grid size kept flexible in code.
- All four modes: Local, Remote, Random, Bot.
- A reach marker: under the result message, "Reached N of 25", where N is the number of dots in the sequence when the round ended. It shows in every mode once the result is declared, is never shown while a round is live, and nothing is stored.
- Stall timers, rematch, session scoreboard, the Learn Rules page, dark mode, and the accessibility basics listed in section 8.
- Server pre-warm and wake-up message.

**Later ideas \[D, not scheduled\].**

- More levels with a new playground, possibly other dot shapes such as a star.
- Three hearts instead of instant loss.
- A sound for each dot.
- Keyboard navigation and focus management (arrow keys between dots, focus returning after dialogs), and spoken dot positions.
- A separate audio-first game for non-visual play.
- A 4x4 level with bigger dots and more room, for short screens, as part of the multiple-levels work.
- A richer rules page: images, or the bot-vs-bot demo of a short round that reuses the bot transport (decision 30), which needs a design for the bot's pace since there is no real player to copy.
- A fingerprint on tapped dots: instead of a plain blue dot, a blue fingerprint like an ink thumbprint on paper, the same design for every tap, so it reads as the opponent's finger leaving a mark rather than dry paint. Probably only on touch screens, because with a mouse the metaphor makes less sense (decision 50).
- A bot with a smarter dot-choice heuristic: avoid dots adjacent to the last dot or aligned with the last two, prefer jumps, and keep some randomness. It is a hypothesis to test with real players.
- A light-mode toggle.
- A personal-best display and a warm-up grid were considered and declined for now.
- Accounts, a persistent database and telemetry.
- A VR idea, and React Native.

**Build order \[D\].** Local, then Bot, then Remote, then Random, all on one mode-agnostic abstraction. Bot moved ahead of Remote because it needs no server, it exercises the transport with a second kind of opponent, and Random's fallback offers a bot (decision 24). First, get a minimal working abstraction running end to end and shape it later.

**Status after step 5.** Local, Bot and Remote are built and tested; Random and the visible session scoreboard (the server already counts it) are what remains of the MVP. Nothing has been run on a real phone or on the hosts yet; see `docs/handoff-random.md`, `docs/local-testing.md`, `docs/deploy-server.md` and `docs/deploy-web.md`.

## 12. Working agreements for the repo and Copilot \[D\]

- This canon lives in the repo as `GAME_SPEC.md`. A short `.github/copilot-instructions.md` points to it and repeats only the non-negotiables: the sequence array is the source of truth, the server is authoritative in Remote and Random, no repeated dots, the transport interface, and the claims policy.
- A dated `docs/decisions.md` log records every change to this canon, especially the resolution of \[O\] items.
- An LLM MUST NOT invent a rule. If a behaviour is marked \[O\] or is not covered here, it asks the owner and records the answer in the decision log.
- Work in thin vertical slices, one mode or one behaviour at a time, in the build order of section 11.
- The shared rules engine is tested first. Its unit tests act as the executable version of section 3. The scaffold already includes the Colyseus testing package for the server side.
- Each task states which section numbers of this canon it implements, and the change references them.
- The Next.js version in this repo is recent and may differ from an LLM's training data. The web package's `AGENTS.md` tells agents to read the docs bundled in `node_modules/next/dist/docs` before writing code, and that instruction should be followed.
- Keep the repo documented as it goes: README, an architecture note for the transport interface and rules engine, and a short runbook for the Vercel and Render deployments.

## 13. Open items

These are not blockers. Settle each while building, and record the answer in `docs/decisions.md`.

1. **Latency policy \[O\].** See section 7.
2. **Hall cap scope.** Settled by decision 59: 10 in total, with 3 for waiting halls. The text for a full server is still open. Suggested: a "servers are busy, try again soon" message, which is not yet in the screen list.
3. **Link expiry length \[O\].** 30 seconds for an unjoined Remote link is tight when the link is sent through a messaging app. Tune it after the first real test.
4. **Random's logo \[O\].** The decision is that Random keeps R with its name written under the avatar, because M for "Match" is ambiguous. Confirm.
5. **Rematch in Local and Bot \[O\].** The pop-up flow is specified for Remote and Random. Assumed for Local and Bot: an immediate restart with alternating starter and no approval pop-up. Confirm. Implemented this way in Local and Bot.
6. **Shared ending presentation \[O\].** Do both players get a crown, and how does the session scoreboard count it? Implemented so far: both players get a crown, and on the scoreboard the shared ending counts one win for each player (decision 58).
7. **Exact message texts \[O\].** Result messages, the guide message wording and the "waiting for approval" text. The current wording is recorded in section 8.
8. **Claims policy \[O\].** Confirm the rule in section 1 that the game never claims to prevent or treat dementia.
9. **Add-phase cue \[O\].** The plus signs are gone (decision 41): the add phase is told by the guide message and the ring on the new dot. The owner may revisit this after more playtests with older players, one of whom passed the device before adding their dot.
10. **Real-time server choice.** Settled by decision 53: a thin custom `ws` server. See section 9.
11. **Pinch-zoom \[O\].** Blocked for now (the owner finds zoom unnecessary now that the layout fits the screen, and zooming would only complicate tapping). The cost is known: Lighthouse accessibility drops from 100 to 93, blocking zoom limits low-vision players, and iPhones ignore the setting anyway. Revisit at the final Lighthouse round, and when levels arrive, since a 4x4 level is the intended answer for short screens.

## 14. Decision log (improvements, 2026-11-11)

| # | Improvement | Decision | Where in this canon |
| --- | --- | --- | --- |
| 1 | Anonymous browser ID instead of IP | Accepted | Section 10 |
| 2 | Cap abuse protection (per-IP rate limit, overall cap, CAPTCHA-style check) | Accepted, both limits stay | Section 10 |
| 3 | Cheating (noting the sequence down) | Accepted for the MVP, with an honour-system line | Section 10 |
| 4 | Bot dot-choice heuristic | MVP stays purely random in bot mode | Sections 5, 11 |
| 5 | Slow-connection handling | Undecided, develop while building | Sections 7, 13 |
| 6 | Real-time stack | Keep Colyseus behind a thin transport interface | Section 9 |
| 7 | Name for the 25-dot ending | "Perfect Recall – both players win"; "M" for Random rejected | Sections 2, 5 |
| 8 | Rematch starter | Alternate each round | Section 6 |
| 9 | Screen-reader announcements | Accepted, plus a guide message below the playground | Section 8 |
| 10 | Server pre-warm | Accepted | Section 9 |
| 11 | Session scoreboard per room | Accepted | Section 6 |
| 12 | Personal best in the browser | Declined for the MVP, maybe later | Section 11 |
| 13 | Warm-up grid | Declined: people warm up in a real game | Section 11 |
| 14 | Repo alignment docs | Accepted | Section 12 |

### Build decisions (up to 2026-12-01)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 15 | The landing screen is the board itself, with an empty "Add opponent" slot that opens the opponent list, instead of a separate mode-selection page | Section 8 |
| 16 | Local players are named Player 1 and Player 2, not You and Local, because two people share one screen | Sections 5, 8 |
| 17 | A handoff after a dot is added (new dot fades, adder stays highlighted, board untappable, then the turn transfers), replacing the 3-second flash; its length is now set by decision 43 | Sections 3, 4 |
| 18 | Leave and Rematch are underlined text links in the guide bar, not separate buttons | Section 8 |
| 19 | The game fits the visible screen with no scrolling; dots are three quarters of an avatar with whole-cell tap areas; the title shows only on tall screens; portrait only, with a rotate notice | Section 8 |
| 20 | Keyboard navigation and spoken dot positions are post-MVP; non-visual play suits a separate audio-first game | Sections 8, 11 |
| 21 | Real-time server: a thin custom server is preferred if feasible, Colyseus otherwise (settled by decision 53) | Section 9 |
| 22 | Contrast pass: dimmed dots and inactive rings lifted to 3:1, small links lightened, text enlarged | Section 8 |
| 23 | Pinch-zoom stays blocked for now, at the cost of the Lighthouse accessibility score (93); a smaller-grid level is preferred over zoom for short screens; revisit at the final Lighthouse round | Section 8, open item 11 |

### Build decisions (2026-12-03, Bot mode)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 24 | Build order is Local, Bot, Remote, Random: Bot needs no server, exercises the transport with a second kind of opponent, and Random's fallback offers a bot | Sections 5, 11 |
| 25 | Bot mode wraps the Local transport: a `BotTransport` plays the second seat, waits before every tap (replays and the added dot alike; the pacing is decision 31, which replaced the first rule of 1 s plus a random 0–2 s), and never acts during a handoff or after the round ends. Events from the screen addressed to the bot's seat are dropped | Sections 4, 5, 9 |
| 26 | The reach marker moves from later ideas into the MVP: "Reached N of 25" is the sequence length when the round ended (25 of 25 for Perfect Recall), shown under the result message in every mode once the result is declared. Nothing is stored; the personal-best display stays declined | Sections 8, 11 |
| 27 | The guide bar keeps a permanent one-line detail row for the reach marker (about 24 px), so the board never resizes when a round ends | Section 8 |
| 28 | A screen that belongs to one player (Bot, later Remote and Random) sends its taps as that player. On the other player's turn its dots are untappable and its border is grey (decision 44). A shared screen (Local) has the border only | Section 8 |
| 29 | Bot taps flash blue at once, without a separate "pressed" moment the opponent-visibility rule describes; to revisit for Remote, where real press and release events could exist | Section 8 |
| 30 | [Dropped for the MVP, see decision 51] The Learn Rules page gets a bot-vs-bot demo of a short round, reusing the bot transport, alongside or instead of the written rules | Sections 8, 11 |

### Build decisions (2026-12-04, Bot mode refinements after a phone test)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 31 | The bot copies the player's pace: it replays at the median gap between the player's replay taps in their last replay (the median, so one long hesitation is ignored), kept within 0.35 and 1.2 s, using 0.6 s until it has measured one and remembering the last measured pace across rematches. Before adding its new dot it pauses a fixed 1.5 s so the player can register it; the 1 s handoff after a dot stays. This replaces the random 1 to 3 s delay | Sections 4, 5 |
| 32 | A question mark while a player replays, a plus while adding and a red cross on a wrong tap; a tapped dot has no mark (decision 35 replaced the tick). Marks fade in and out (250 ms; 120 ms for the cross, which answers a tap). Superseded: decision 41 removed the question and plus marks, leaving the cross | Sections 4, 8 |
| 33 | A change of turn fades instead of switching: the border (0.4 s, blue and grey) and the avatar rings (0.3 s) fade (decision 44); all instant when the system asks for reduced motion | Section 8 |
| 34 | A dialog puts its first focus on the dialog itself, never on its first option, so no opponent looks preselected; keyboard Tab and Escape work as before | Section 8 |

### Build decisions (2026-12-05, Bot mode visual changes after more phone tests)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 35 | [Superseded by decision 46] Tapped dots replace the tick: a tapped dot flashes full blue and fades over 1.5 s to a resting shade of blue that stays until the turn passes. The shade grows with the dot's place in the sequence, from 30% of full blue (first dot) to 55% (newest). The range is fixed, not proportional to the sequence length, so a tapped dot never looks untapped even in a sequence of 25; beyond about 8 dots neighbouring shades cannot be told apart, so only "tapped" and "newest" are readable. A tapped dot has no mark, so state is not carried by colour alone | Sections 4, 8 |
| 36 | Green is removed from the game. Blue means pressed, tapped, the right dot after a wrong tap, and the ring on the new dot; red stays for a wrong tap and the loser's ring (blue and red stay distinguishable for red-green colour blindness). The question and plus marks are dark blue (blue-600, about 5.2:1) on white dots, and the cross is white on red | Section 8 |
| 37 | [Ring timing superseded by decision 48] The newly added dot carries a constant 3 px blue ring during the handoff and no mark, so a player can see their turn is over (an older player passed the device in Local mode before adding). Its fade is the same as for other tapped dots, and the dots tapped this turn keep their shades through the handoff | Sections 4, 8 |
| 38 | The blue border stays for the whole round and says "a game is on"; whose turn it is is shown by the avatar ring and the guide message. Superseded by decision 44: the border now follows the turn again, as blue and grey, with no covering over the dots | Section 8 |
| 39 | The add-phase guide message reads "add one new dot" instead of "pick any dot", because an older player passed the device before adding their dot and the ring on the new dot only confirms a finished turn. The wording stays an open item until after more playtests | Section 8 |

### Build decisions (2026-12-06, numbers, no marks, wash and release)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 40 | [Superseded by decision 47] A tapped dot shows its place in the sequence as a number: white on the full-blue flash, dark navy once settled (white on the resting shades would be only 1.4 to 2:1; navy is 5 to 7:1). Numbers show on a shared screen, on the board of the player whose turn it is, after a round has ended and, by default, on the waiting player's screen too (one setting hides them there, so the board does not spell the whole ordered sequence out to the player who must recall it). A screen reader hears the number. This replaces the tick | Sections 4, 8 |
| 41 | The question and plus marks are removed; only the cross on a wrong tap remains. The add phase is told by the guide message ("add one new dot"), the numbers and the ring; a hidden flag keeps "available to add" in the screen-reader labels (and "not available" on the waiting player's board). To re-check with the older player who passed the device early | Sections 4, 8 |
| 42 | The waiting indicator is a light blue wash (20% of the brand blue, fading over 0.4 s) instead of the dark veil, which felt as if every dot were pressed. With numbers on tapped dots, tapped and untapped dots no longer depend on colour, so the wash may be blue. Superseded by decision 44, which removed the covering | Section 8 |
| 43 | [Superseded by decision 48] The handoff shows the finished sequence for 0.5 s, then fades the dots, with their numbers, to white one by one in the order of the sequence (0.3 s each, at most 0.2 s apart, the whole ripple within 1.2 s), and the turn switches only after the last has faded. Its length depends on the sequence (about 0.9 s for one dot, 2.1 s for seven or more, including a 0.1 s settle that keeps the switch from cutting the last fade short) and comes from one pure function used by both the transport and the board, which moves to the shared package when Remote is built. The ring fades in over 0.2 s and out with the new dot. Because the waiting player's numbers show, the ripple also shows them the order again right before their turn; shrink the window or set the step to zero to soften it | Sections 4, 8 |
| 44 | The border around the dots follows the turn as a colour, and nothing covers the dots any more. On a screen that belongs to one player it is blue on their turn and grey (neutral-500, about 4.4:1 against black) on the opponent's, crossfading over 0.4 s and never disappearing during a round, so the blue returning says "your turn"; a shared Local screen stays blue; it fades out when a round ends. This replaces the dark veil and the blue wash (decisions 38 and 42), which felt as if the screen were not working, and it reverses the earlier idea of a border that stays blue all game. The dots still look tappable, so the cues are the grey border, the avatar ring, the guide message and a tap doing nothing | Section 8 |
| 45 | The avatars sit directly under the playground, above the guide bar and its buttons, so that the guide message changing never disturbs the game and players who know the game can follow the avatars (turn, countdown, crown) and ignore the message. The landing board has the same order, so the board does not jump when a game starts. The space above the avatars (24 px) is kept for the crown and the countdown badge | Sections 5, 8 |

### Build decisions (2026-12-07, one blue, no numbers, all-at-once release)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 46 | One steady blue: a tapped dot turns one blue at once (90% of the brand blue, rgb(79 142 247), about 3.2:1 against a white dot, and not lighter than about 85%) and keeps it until the turn passes. There is no fade after the tap and no graded shades, because a fade that stopped partway looked as if something had broken. A dot being pressed shows the same blue. Supersedes decision 35 | Section 8 |
| 47 | No numbers on the dots: players should remember the sequence by where the dots are, not by names that would differ from game to game, and numbers also spelled the ordered sequence out to the waiting player. Supersedes decision 40 | Sections 4, 8 |
| 48 | The end of a turn is calm and always the same length: the pattern holds 0.5 s; the whole sequence fades to white at once over 0.4 s (fading the dots one by one over a randomly placed pattern looked like a chaotic event that pulled attention from the sequence the next player must remember); then the ring around the new dot fades over 0.3 s; then a 0.1 s settle and the turn switches while the border crossfades. 1.3 s every turn, whatever the length of the sequence. Supersedes decision 43 and the ring timing of 37 | Sections 4, 8 |
| 49 | After a wrong tap the right dot gets the same ring as the new dot, so it stands out among dots that are all the same blue (full blue alone would look almost the same as the tapped dots) | Section 8 |
| 50 | Parked until after the MVP: a blue fingerprint on each tapped dot, like an ink thumbprint, the same design for every tap. It is probably only sensible on touch screens, because with a mouse the metaphor breaks. Listed under later ideas | Section 11 |

### Build decisions (2026-12-07, rules page)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 51 | The Learn Rules page is written text only for the MVP: six short numbered sentences in the simplest words, opened from a blue underlined "Learn how to play" button in the links row under the avatars on the landing screen (the row Leave and Rematch use in a game, so the landing layout does not change). Close at the top and Back at the bottom both return to the landing screen, and Escape does too. Images and the bot-vs-bot demo of decision 30 are dropped for now and listed under later ideas | Sections 8, 11 |
| 52 | The rules page tells new players that a ring around the new dot means their turn is over (an older player passed the device before adding a dot), and it carries the honour-system line: "Remember where the dots are. Please don't write them down" | Sections 8, 10 |

### Build decisions (Remote: server choice and protocol)

| # | Decision | Where in this canon |
| --- | --- | --- |
| 53 | The real-time server for Remote (and later Random) is a thin custom server on the `ws` library, deployed on Render, not Colyseus. Reasons: the rules, the stall clock and the handoff already exist as one small unit (the Local transport) that the server can run as it is, so Colyseus's state sync would be bypassed; a seat is keyed by the anonymous player ID, so a second connection from the same browser takes back the same seat (this also removes the Strict Mode double-connect of the old scaffold) and rejoin after a closed tab needs no grace window; and the room logic is written against a small connection interface, so it is tested without sockets. The cost is that heartbeat, origin check, rate limit and hall cap are written by hand. The handoff timeline, the standard match config and the snapshot types move to the shared package `packages/session`, so the server and every screen agree on them. Settles decision 21 and open item 10 | Sections 9, 13 |
| 54 | The hall code in a link is random and public. It is never derived from a player's anonymous browser ID, because that ID is the rejoin token and a link would hand it to the joiner. The server keeps the ID-to-seat mapping to itself, and no message to a screen carries any player's ID. The room has no ID of its own: it is the hall's two seats | Sections 6, 10 |
| 55 | Every state message from the server carries the server's clock reading, and the snapshot's times (the stall clock, the end of a handoff) are on that clock. The screen shifts them by its receive time minus that reading, so a phone whose clock is wrong still draws the right countdown. The message's own delay is not removed; the latency policy stays open | Section 7 |
| 56 | A screen may send only hello, create, join, tap, leave, rematch, decline and ping. The server takes the player from the seat and never from the message, `timeout` is the server's alone, and every message is checked before use (a size limit, known fields only) | Section 9 |
| 57 | While nobody has joined, only the creator pressing Leave ends the link early. A dropped connection does not, since it also happens when React Strict Mode opens and closes a connection in development, and the 30 s expiry covers a creator who just closes the tab | Section 6 |
| 58 | Session scoreboard: a win is one point for the winner, whether the loser stalled, tapped wrong or left; the shared ending is one point for each player | Section 6, open item 6 |
| 59 | Hall cap: 10 in total for Remote and Random together, with a separate cap of 3 for halls still waiting for an opponent; past either, the player sees a "servers are busy" message (error code `busy`) | Sections 6, 10, open item 2 |
| 60 | Rematch on the server: it can be asked for only when the round is over and the other player has not left. The other player approves by sending a rematch request too, which starts the next round in the same room with the starter alternated and the score kept; declining closes the hall for both, who are told and disconnected. A pending request is dropped as soon as either player leaves, and a player who was offline sees it when they return | Section 6 |
| 61 | A started hall with nobody connected is dropped after 2 minutes, so closed tabs do not hold one of the 10 slots for good. The spec had no rule for this; 2 minutes is a first guess, shorter than the host's 15 minute spin-down, to tune after a real test. A hall with a player connected but idle is not dropped, and the heartbeat and rate limit in step 5.3 are what guard against dead sockets and abuse | Sections 6, 10 |
| 62 | A connection says who it is in its first message, `hello` with the browser ID, never in the address of the connection, because addresses end up in the logs of the host and its proxies and the ID is a secret. The first message must be a valid hello within 5 seconds or the connection is dropped, and the identity cannot change afterwards | Sections 9, 10 |
| 63 | Connection limits, each a constant to tune after a real test: a burst of 20 messages and then 20 a second per connection, with the connection dropped beyond that; a connection that sends 10 unreadable messages is dropped; one address may open 5 new halls in 10 minutes (only a hall that is really opened counts: asking again for a hall the player already has, or being turned down because the server is full, costs nothing), and past that the player sees the "servers are busy" message. The address is taken from the last `X-Forwarded-For` entry the host's proxy added, never from entries a client could have written | Section 10 |
| 64 | The real server is one Node process with `GET /health` and a text-only WebSocket at `/ws`, bundled by esbuild into one file (the engine and session are TypeScript source). An upgrade from a website not in `ALLOWED_ORIGINS` is refused; a client with no origin, such as a script, is allowed since it can do nothing a browser could not; if the setting is forgotten only the local development page is allowed. A message over 1 KB or a binary one ends the connection. A ping goes out every 25 seconds and a socket that did not answer the last one is cut off, so its hall sees the player as offline. At most 200 connections in all and 10 per address. A shutdown closes every socket and hall at once. The settings are environment variables checked at start, and a wrong one stops the server with a message that names it | Sections 9, 10 |
| 65 | On the screen, pressing Leave and closing the connection are different things. Only Leave (or declining a rematch) tells the server anything; closing, which also happens when a screen unmounts (twice in development under React Strict Mode), just drops the connection and the server treats it as a stall. A dropped connection is retried after 0.5, 1, 2, 4 and then every 5 seconds, always by joining the hall it was in (a creator that never got the hall code asks to create again, which returns the same hall), and the client gives up after 3 minutes with no connection, which is longer than a free host takes to wake up. A refusal before the seat is given ends the attempt; an error after it only corrects the screen; a `closed` message from the server ends it for good with no retry. If the connection is down when Leave is pressed, nothing can be sent and the stall rule ends the round | Sections 7, 9 |
| 66 | The browser's anonymous ID lives in `localStorage`, so every tab of one browser is the same player: a reload or second tab takes the seat back, and a person cannot play against themselves in two tabs of one browser (use two browsers, a private window, or a phone). If storage is unavailable the ID lasts for the page. For development only, a short `slot` gives each tab its own ID; it is never enabled in a production build | Section 10 |
| 67 | The web app finds the game server through `NEXT_PUBLIC_SERVER_URL`. In development it falls back to the local server; a production build has no fallback and reports that nothing is configured, because a silent fallback to localhost would send every player to a server that is not there. The same address, with `/ws` swapped for `/health`, is what wakes a sleeping host up. A Remote game has no snapshot until the server sends one, so the screen shows its own connecting and waiting views and mounts the game board only once the connection says it is playing | Sections 9, 10 |
| 68 | The CAPTCHA-style check before creating a hall (section 10) is left out of the MVP. The protection against abuse is the limit of 5 new halls per address per 10 minutes, the cap of 10 halls (3 waiting), the 30 second link and the connection limits. A check can be added later if abuse shows up | Section 10 |
| 69 | The waiting screen has a "Copy link" button and nothing more for the MVP. A native share sheet on phones is a later improvement. If copying is refused (for instance over plain http on a local network, where browsers hide the clipboard), the link is shown on the screen to copy by hand | Section 6 |
| 70 | While a Remote game is on, the hall code is kept in the address bar (`/?hall=CODE`, with no history entry), for the creator too. Reloading the page then takes the same seat back, and copying the address shares the link; the code is removed on leaving. A game that ends without the player choosing it (full room, expired or missing link, busy server, declined rematch, unreachable server, opened in another tab) returns to the landing board with one line saying why, in the place of "Add an opponent to start". Remote is offered in the opponent list only when a server address is configured | Sections 6, 8 |
| 71 | While the landing board is shown (and a server address is configured) it asks the server's health check, which also starts a sleeping host waking up before Remote is chosen. A good answer is the text "ok" read with the page's allowed origin; a failure, a bad status, a wrong body and a hang all count as "not yet", retried every 3 seconds. After 3 seconds without a good answer the board adds a quiet line under its message, "Waking the server for Remote, about a minute"; after 90 seconds it says it cannot reach the server; and while the browser is offline it says so first. The main message ("Add an opponent to start") never changes, because Local and Bot need no server. While connecting, the Remote screen says "Connecting…", then "Waking the server, about a minute" after 8 seconds, "Reconnecting…" after a drop, and "You're offline" when the browser is offline | Sections 7, 8 |
| 72 | In a Remote game a rematch is shown as pop-ups, as the spec's rematch rule says, once this screen's own result sequence has reached the rematch stage. The player who asks sees "Waiting for approval" with a slow animation, and the other player sees "Remote wants a rematch" with Accept and Decline. Escape does not dismiss either, because a request must be answered; to avoid a player being stuck behind an opponent who never answers, the waiting pop-up has a Leave link, which after a finished round costs nothing. Decline ends the game for both, who return to the landing board with a notice. No rematch is offered once the opponent has left, or while this screen is reconnecting. A player whose connection is down gets a low-network icon on their avatar (white, with a crossed signal glyph, so no new colour and not colour alone), with the text "Connection lost" for screen readers; this screen's own avatar shows it too while reconnecting, the guide says "Reconnecting…" with "The game goes on while you reconnect", and the dots stop looking tappable. A player who has left is not shown as offline | Sections 6, 8 |
| 73 | Remote on a phone over the local network in development: `next dev` allows the private network ranges and `.local` names as origins (`allowedDevOrigins`, extendable with `ALLOWED_DEV_ORIGINS`), and with `NEXT_PUBLIC_SERVER_URL` unset the app uses port 8080 of the address the page was opened from, so no setting is needed on the phone; the server must still list the page's address in `ALLOWED_ORIGINS`. Pages opened over plain http are not secure pages, so nothing may depend on secure-page-only features: the browser ID is made from `getRandomValues` and not `randomUUID`, and the link is copied by the older method when the modern clipboard is missing, with the link shown for copying by hand if that fails. A production build never uses the page's address and never guesses a server | Sections 9, 10 |
| 74 | The ring around the newly added dot no longer fades after the rest: it fades away together with the sequence (same start, 0.4 s, same easing), because a ring that lingered alone read as a glitch and not as a decision. The ring on the last dot is still what says "this was the dot you added", and the turn then passes smoothly. The pause is now 1 second for every turn: a 0.5 s hold, a 0.4 s shared fade and a 0.1 s settle, in the shared package so the server and every screen agree. Supersedes the ring timing of decisions 37 and 48 | Sections 4, 8 |
| 75 | The turn no longer switches with a sudden move of the rings. Each avatar ring has a level from 0 (dull grey, 2 px) to 1 (full blue, 4 px), moving in steps with the taps of the turn. A turn is the replay of the N dots in the sequence plus one new dot, so N + 1 taps (only N in the very last turn, when the sequence already uses every dot); the player whose turn it is has the level 1 minus the fraction of taps done, and the other has that fraction. So with 4 taps the steps are 25% each, with 5 they are 20%, and when the new dot is added the turn has fully passed: the adder is at 0 and the other at 1. The step made by adding the dot glides over the whole handoff pause, so the ring arrives exactly when the other player can tap, and nothing moves when the turn then switches. The colour is mixed in steps between the old grey and blue, so every level is at least 3:1 against the black page, and the thickness moves with it, so colour is never the only cue (the bold name and the guide message remain). The border follows the screen's own player's level (a shared Local screen stays blue). After the round both rings are empty and the result display takes over. Accepted trade-off: the rings now show progress through the turn, which tells a player how far through the replay they are and so how long the sequence is, a little help that the game did not give before; `TURN_PROGRESS_RINGS` in `apps/web/src/game/config.ts` turns it off (the two-state rings return) to compare by playing. Supersedes the ring and border crossfade of decision 44 | Sections 8, 9 |
| 76 | The Leave question depends on whether the round has ended. During a live round it says "Leaving counts as a loss." Once the round has ended, whether by a wrong tap, a stall or a Leave, it says "The game is over. You will go back to the start." and does not mention a loss, because there is nothing left to forfeit (the server already counts nothing for a Leave after a finished round, decision 60). The text follows the round live: a dialog left open when the round ends changes its message | Sections 6, 8 |

## Appendix A: answers to the five open questions

### A1. How long will it take with free LLM assistants?

About 4 weeks, with a realistic range of 3 to 6. This is my estimate, not researched. It assumes 2–3 focused hours a day, which you haven't told me. Free-tier message limits on assistants can slow things down, and I can't predict them. Real-time reliability (stalls, disconnects, rejoin, cold starts) is the riskiest part, so it gets its own time.

| Phase | Scope | Rough effort |
| --- | --- | --- |
| 1 | Shared rules engine with unit tests, then Local mode UI | about 1 week |
| 2 | Transport interface, Remote halls and rooms, server stall clock, rejoin | about 1 week |
| 3 | Random matchmaking, Bot, rematch, session scoreboard | about 1 week |
| 4 | Accessibility, pre-warm, abuse protection, docs, real two-device latency tests | about 1 week |
| Buffer | Bugs, tuning, playtest feedback | 1–2 weeks |

If time slips, protect the rules engine and Local mode first, and cut Random last-in, first-out.

### A2. How do I keep Copilot aligned?

See section 12. In short: keep this canon in the repo as `GAME_SPEC.md`, keep `.github/copilot-instructions.md` short and pointing to it, work in thin slices that cite section numbers, test the rules engine first, and log every decision. Never let the assistant invent a rule.

### A3. Where are the likely knowledge gaps?

I don't know your current skills, so these are the places where projects like this usually trip, not a judgement of you:

- Authoritative game state and state machines.
- WebSocket lifecycle: reconnection, timers on the server, ordering of events.
- React effect cleanup and Strict Mode, which is the cause of your current double-connection bug.
- Testing real-time code, including two simulated clients.
- Free-tier hosting behaviour: cold starts and lost in-memory state.
- Accessibility for seniors and colour-blind players.
- Abuse basics: rate limits and bot checks.

### A4. Is this a good full-stack project idea?

Yes for a portfolio, with one warning.

- **Strengths:** it touches the full stack (client, real-time server, deployment, docs). It has real engineering problems worth showing: an authoritative server, timers, reconnection, a shared rules engine and abuse limits. The scope is clear and the rules are small.
- **Risks:** four modes plus matchmaking plus timers plus abuse protection in a few weeks is a lot. The game's novelty is modest, so the engineering quality and documentation are what will impress. You said your biggest uncertainty is how exciting the game is.
- **Recommendation:** playtest Local mode with three to five real people before building the real-time parts. It tests fun cheaply.

### A5. Is it a copy, and who are the competitors?

It is not a copy of any product I found, but the mechanic descends from Simon, and the limits of my search matter: it was a handful of web searches, so check the app stores before you commit to a name.

| Prior art | What it is | Multiplayer | Difference from memorydots |
| --- | --- | --- | --- |
| Simon (Milton Bradley/Hasbro, 1978) | Electronic game with four coloured pads; the machine adds a step each round and you repeat the sequence | Not by default | Two humans co-create the sequence on a 25-dot grid |
| Browser Simon clones, for example Memozor | Free web versions with a training mode, speed settings and high scores | Solo | No opponent |
| "Genius Game" on GitHub (React, TypeScript, Firebase) | Hobby project with 1vs1 and cooperative rooms where players take turns repeating the sequence and the first wrong loses | Yes, rooms | Closest mechanic found. Four coloured pads, Google login for solo mode, and its README doesn't say who adds each step |
| Pair-matching apps, for example Memory Match – Online Battle, Memento Omnis, Memory Geek | Concentration card games with online battles, bots, local two-player and room codes | Yes | A different mechanic (find pairs), but the same market: online memory duels, bot practice and pass-and-play |
|  |  |  |  |

The traditional park-bench game you started from is the older ancestor. Two further notes: avoid "Simon" in branding, since it is Hasbro's game (as far as I know), and keep the name memorydots distinct from the pair-matching apps.

### A6. What does the evidence say about memory games and dementia?

The game MUST NOT claim to prevent dementia. The best evidence is the ACTIVE trial: 2,802 adults aged 65 and over were randomised in 1998–99 to memory, reasoning or speed-of-processing training, or no training. In the 20-year follow-up using Medicare records, 40% of the speed-training group with booster sessions (105 of 264) were diagnosed with dementia, against 49% of the control group (239 of 491), a 25% lower incidence. That was the only statistically significant result, so memory training did not show the same effect. The authors say more studies are needed to understand why. Speed training in ACTIVE was adaptive and computer-based, and it differs from this game. The honest claim is "a memory and focus game".