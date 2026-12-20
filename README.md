# Xmas Quiz 🎄

Christmas party trivia for one TV and a room full of phones. Three Swedish games, one running score.

- **TV / host**: `/` on the laptop plugged into the TV
- **Phones**: scan the QR code, which opens `/play/CODE`

## How it runs

| Part | Where | What |
|---|---|---|
| `web/` | Cloudflare (static assets of the same worker) | Vite + React. The TV screen and the phone screen |
| `worker/` | Cloudflare | One Durable Object per room: game state, timers (alarms), websockets |
| `shared/` | both | Protocol types and game names. **Answers only live in `worker/src/questions.ts`** so they never reach a phone |

Deploys to **https://xmas-party.frexity.workers.dev** (taken down after Christmas 2026; `npm run deploy` brings it back). One worker serves the page and the websockets, so there is nothing to configure.

## Host controls (on the laptop)

| Key | Does |
|---|---|
| `Space` / `Enter` / `→` | Next step (lobby → menu → intro → question → reveal → … → standings → menu) |
| `1` `2` `3` | Start a game from the menu |
| `R` | Reveal now (skip the timer) |
| `Esc` | Back to the menu (abandons a game in progress) |
| `P` | Crown the winner (the podium). After all three games, scores stay hidden until this |
| `Q` | Back to the lobby with the big QR code |
| `F` | Full screen · `M` mute |

The menu also lets you set seconds per question (10/15/20/30), reset scores, or start a new party with a new code. Click a player in the lobby to remove them.

## Rules of play

- Every question has a 3-second "get ready" countdown, then the timer starts
- The answer is revealed when everyone connected has answered, or when time runs out
- A correct answer scores 500–1000 points depending on speed (no other bonuses). Right answers are also counted (e.g. 13/30) and shown next to the points; ranking is by points, so with the same number right, the faster player wins
- A phone that refreshes or rejoins with the same name (not case sensitive) gets its score back. The phone also remembers the name and rejoins on its own

## Develop

```bash
npm install
npm run dev        # worker on :8788, web on :5173 (both on your LAN)
```

To test with real phones, open the TV page on your LAN IP (e.g. `http://192.168.0.10:5173`) so the QR code points somewhere phones can reach.

## Deploy

```bash
npm run deploy   # builds web/ and deploys the worker + page to Cloudflare
```

Prefer Vercel for the page? Set `VITE_WS_URL=wss://xmas-party.frexity.workers.dev` in Vercel's env vars; `vercel.json` already builds `web/`.

Edit questions in `worker/src/questions.ts` (answers + notes) and `shared/games.ts` (titles, button labels, skins), then run `npm run deploy`.
