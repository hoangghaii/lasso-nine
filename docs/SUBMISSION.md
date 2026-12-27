# Devpost text

Category 3: Event Mini Game

## Short description

**One loop. Exactly nine dots.** Lasso Nine is designed to get a whole crowd counting out loud, then holding its breath at eight.

The player draws one loop around clouds. The dots inside light up one by one, faster and faster, and then freeze after dot 8. It might be 8, a perfect 9 or too many. All three look and sound the same until the freeze ends, so the player and the people watching find out together.

The rule fits in one sentence: draw one loop, catch exactly 9 dots. A row of exact 9s multiplies the score up to five times. One dot off still earns something, but ends the streak.

In an informal playtest, one friend understood the rules without any explanation and found the game fun.

## Made for a booth

- **Short rounds.** The clock runs for 60 seconds and stops during each count. A whole turn, from the first click to the end screen, takes under 3 minutes: two turns by an automated player, practice included, took about 110 seconds each.
- **Only a mouse.** A whole turn can be played with the mouse, by dragging or by clicking. Typing a name is optional.
- **Ready for the next player.** The score is saved at once. "Next player" or 30 seconds without typing brings back the title. An abandoned round returns there after 15 seconds.
- **A second screen without Wi-Fi.** A second window shows today's top 10 and picks up new scores within a second. Scores stay in the browser on that computer.
- **One file.** The booth version is a single HTML file that plays when double-clicked, with no server or network.
- **Staff tools.** Staff can take one score, or the whole day, off the list.
- **Tested for a long day.** An automated player finished 200 rounds in a row on a sped-up clock. Each round was stored once, there were no errors, and memory did not keep growing (2.34 MB after round 20, 2.23 MB after round 200).

## The skills it trains

- **Estimation.** In the real round the game never shows a live count. Players judge groups of 1 to 4 dots at a glance and add them up.
- **Fast decisions under time pressure.** Nine can usually be made in several ways. Players choose between a quick loop and a safer one while the clock runs, the clouds drift and, from second 40, storm clouds get in the way.

The end screen reports both: **decision time**, the median time spent not drawing before each loop, and **precision**, the share of loops that caught exactly 9.

## Methodology

1. **Prototype first.** We settled the rules, look and sound in a playable prototype.
2. **Write it down.** The approved behaviour went into a specification with exact numbers. If a number has to change, the specification, code and test change together.
3. **Rebuild, then improve.** Phase 1 rebuilt the game without changing how it plays. Phase 2 improved the feel: an easier opening board, storm clouds and a bigger moment for exactly 9. Phase 3 made it ready for a booth.
4. **Measure choices.** For example, we compared ways to pick the opening board on 200 seeds. With the best of 200 boards, the median shortest loop to 9 was 15.6% shorter than on random boards, which makes the opening easier.
5. **Check in layers.** 73 automated tests, including a replay that compares the new build with the prototype frame by frame; full rounds in a real browser, also with the network off; the 200-round run; and a check by hand of the look, sound and trackpad.

After the 200-round run, one round at normal speed averaged 59 frames per second on a busy computer, with one gap of 398 ms. The game has not yet been tried on another computer or a real second monitor.

## Tooling Explanation

**In JetBrains tools.** The game was built in **WebStorm** with **Claude Agent** (Claude Code, Opus 5.6), opened through **JetBrains Air**. There the agent wrote all of `src/` and `test/`, ran the commands, and played builds in the IDE's browser. Some later checks used a separate Chrome driven by the agent's script.

**Outside JetBrains tools.** The first prototype was made earlier with Claude Code in a terminal. During the project, a second Claude Code session, also in a terminal, wrote the first rules, specification, phases and prompts, drafted most of the later prompts and commented on plans. After each phase it read the code and ran the tests and build again. It wrote no code in `src/`.

**The person in charge.** The user passed messages between the two sessions, played each build, decided the rules, the name and the look, and approved each phase.

**How we kept it on course.** The agent in WebStorm worked from written rules and one phase at a time, with a plan to approve before each phase and a report of what it had not checked.

**Where AI went wrong.** When the 200-round test hung, the agent first blamed the way its script shared the browser's time. Pausing the hung page showed the real cause: the test's own automated player, not the game. The second session was wrong too: it proposed trying 100 opening boards, but measuring showed that this just missed the target (14.9% instead of 15%), so 200 are used. More examples are in `AI_SHOWCASE.md`, and the full log is in `docs/ai-log.md`.

**What it is built with.** TypeScript, Vite, Vitest and plain Canvas, with no runtime dependencies. All art is drawn and all sound is synthesised by code.

## Links

- Play: https://hoangghaii.github.io/lasso-nine/
- Code: https://github.com/hoangghaii/lasso-nine
- Video: https://youtu.be/TsNfwAvcQR0
