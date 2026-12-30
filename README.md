# Lasso Nine

**One loop. Exactly nine dots.** Lasso Nine is designed to get a whole crowd counting out loud, then holding its breath at eight.

You draw a loop around some clouds. Their dots light up one by one, faster and faster. After dot 8 everything freezes. Is there a ninth, and is it the last? Until that moment 8, 9 and more than 9 look and sound the same, for the player and for everyone watching.

![A loop around clouds with 4, 3 and 2 dots: exactly 9](docs/images/exactly-nine.png)

**Play it:** https://hoangghaii.github.io/lasso-nine/

**Watch:** [2-minute demo video](https://youtu.be/TsNfwAvcQR0)

**Then comes the Last Loop.** When the 60 seconds are over, the sky stands still for one final loop, and everyone watching can help find the 9.

![The Last Loop: an evening sky with still clouds, nine seconds and one loop](docs/images/last-loop.png)

## Who it is for

Visitors at an event booth. A new player can step up, play and leave, and the game gets itself ready for the next one. It needs a computer with a browser and a mouse or trackpad, and no network.

## How to play

1. Click to play. One practice loop shows how it works; it is not timed or scored, and you can skip it.
2. Hold and drag around whole clouds, then release. Or click once to start and click again to close the loop.
3. Make the dots inside add up to exactly 9.

| Your loop | Points | Streak |
|---|---|---|
| Exactly 9 | 900 x streak | grows by 1, up to x5 |
| 8 or 10 | 300 | back to 0 |
| Anything else | 0 | back to 0 |
| Any storm cloud inside | 0 | back to 0 |

A cloud counts when its centre is inside the loop. The clock runs for 60 seconds and stops while the dots are counted. Storm clouds arrive in the last 20 seconds. Then comes the Last Loop: one loop on a fresh board of still clouds, with 9 seconds to start it. Exactly 9 scores 3,000, anything else scores 0.

![The end screen with score, rank, decision time and precision](docs/images/end-screen.png)

The pictures on this page come from the real game, played by an automated player.

## Install and run

You need Node.js 24.

```sh
npm install
npm run dev
```

| Task | Command |
|---|---|
| Tests | `npm test` |
| Type check | `npm run typecheck` |
| Production build, in `dist/` and `booth/` | `npm run build` |
| 200 rounds by an automated player, after a build | `npm run soak` |

The soak test needs Google Chrome. If it is not in the usual macOS place, set `CHROME` to its path.

## At the booth

**The booth file.** `npm run build` writes `booth/lasso-nine.html`, the whole game in one file. Copy it to the booth computer and double-click it. It needs no server and no network.

**The second screen.** Open the menu (bottom left, or Esc), choose Leaderboard, then "Open on second screen". Move the new window to the other monitor and click it for full screen. You can also add `#board` to the game's address. It shows today's top 10 and picks up new scores within a second. Use the same browser on the same computer, because that is where the scores are stored.

![The leaderboard for the second screen](docs/images/second-screen.png)

**The Staff menu.** Open the menu and choose Staff to remove one round or clear today's list. Both ask for confirmation. They only hide scores; the rounds stay stored in the browser. There is no password, so visitors can open it too.

**Between players.** The score is saved at once, and typing a name is optional. "Next player" returns to the title, and so do 30 seconds without typing. A round left alone for 15 seconds returns to the title without being saved.

Keys: Esc menu, M sound, B leaderboard.

## About the project

- TypeScript and plain Canvas, with no runtime dependencies. All art and sound is made by code.
- [AI_SHOWCASE.md](AI_SHOWCASE.md) tells how it was built with AI, and [docs/SPEC.md](docs/SPEC.md) holds the exact rules.
- The comments and messages in the two `reference/` files are in Vietnamese, the author's language. They belong to the first prototype and are kept unchanged because the tests compare the game with it. `docs/PROMPTS.md` is also Vietnamese and has an [English translation](docs/PROMPTS.en.md).

## Licence

[MIT](LICENSE)
