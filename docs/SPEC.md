# Specification

Status words: **Approved** = the user accepted it in the prototype, do not change it. **New** = must be built, values are starting points. Code names in backticks refer to `reference/prototype-v3.html`.

## Rules (Approved)

- Playfield 1600 x 900 units, scaled to the window.
- Clouds carry 1, 2, 3 or 4 dots. At most two 1-dot clouds at once. When a refill can add a 3-dot cloud and fewer than two are in play, it adds one, so 9 stays reachable. This is a preference, not a guarantee: after some refills only one remains. Keep the logic of `size()` exactly.
- 28 dots in total. Caught dots are replaced 0.25 s later, never while the player is drawing.
- A loop catches a whole cloud when the cloud's centre is inside it. Never a part of a cloud.
- Exactly 9 scores 900 x streak; the streak grows by 1 and is capped at x5.
- 8 or 10 scores 300 and resets the streak. Anything else scores 0 and resets the streak.
- A hazard inside the loop scores 0 and resets the streak, whatever the sum.
- A loop with no dots and no hazard is ignored: it is not counted.
- One round lasts 60 s. The clock keeps running while drawing and stops during the reveal.

## Drawing a loop (Approved)

- Hold and drag, release to close. A quick click starts click mode: move, then click again to close (for trackpads).
- The loop also closes when the line crosses itself, returns within 45 units of its start after 350 units, reaches 2600 units, or takes 6 s.
- Loops under 4000 square units are ignored.
- While drawing, clouds slow to 6% speed, and clouds inside the loop get a yellow outline.
- The live dot count is shown only in practice, never in the real round.

## Reveal (Approved, the heart of the game)

- Caught dots light up one by one, faster and faster, then freeze for 0.7 s after dot 8.
- 8, 9 and more than 9 must look and sound identical until that freeze ends. `revealPlan` defines the timing.
- Count notes rise; note 8 is a leading tone, note 9 resolves to the tonic.

## Round flow (Approved)

1. Title: demo loop plays by itself, "Click to play", today's best score, player number.
2. Practice: one loop per player along a dashed guide around 4 + 3 + 2. Not timed, not scored, live count shown. Right or wrong, the real round follows. "Skip practice" jumps to the real round with a fresh board.
3. Real round, 60 s.
4. End: score, rank today, stats, name field (max 10 characters, default "Player N"), top list with the player's row highlighted. The score is saved at once, before a name is typed.
5. "Next player" or Enter returns to the title; so do 30 s without typing. Clicks in the first second are ignored because the player may still be drawing. There is no "play again".

15 s without input during play returns to the title without saving. The menu pauses the game; 45 s without input in it returns to the title.

## Leaderboard (Approved)

- Stored in `localStorage`, works without a network.
- Counts only today, local time. Highest score first; on a tie the earlier score wins. Scores of 0 are not listed.
- A second window (`#board`) shows the top 10 for another monitor, updates within 1 s and highlights the newest score for as long as the prototype does.
- Re-read storage before every write, so two open windows never erase each other's scores.

## Look and sound (Approved)

- Flat white clouds: straight base, round ends, uneven round bumps. Crisp edges, never blurred. 20 shapes for each dot count, no two clouds on screen with the same shape.
- Dots sit in symmetric formations (single, row, isosceles triangle, rectangle), centred on the cloud, at least 10 units from its edge, colour `#3367c2`, radius 10.5.
- Daytime blue sky. Clouds bob and drift smoothly; velocity must not jump between frames.
- Warm wooden mallet sound with light background music at 104 BPM. The music ducks while drawing and nearly stops during the count.
- Menu button: 52 x 52 px, bottom left, icon only. Keys: Esc menu, M sound, B leaderboard.

## New in the real version

- **Easier opening.** The real round always starts on a fresh opening board, both after practice and after "Skip practice", so every player starts under the same conditions. In the prototype the round continues on the practice board; that changes in Phase 2, with a short, smooth transition. The opening board is the best of up to 200 random boards, tried one per frame from the title on: among the boards whose cloud centres are all at least 200 units apart, the one whose shortest valid loop is shortest. If practice is skipped before all 200 were tried, it is the best one so far; if none qualified yet, more are tried until one has both the distance and a valid loop. A valid loop is the convex hull around the centres of 3 or 4 clouds summing to 9, grown by 60 units, as `grow` does in `reference/check-v3.mjs`; it must catch exactly 9 when tested with `take` (so no other cloud and no hazard inside) and be shorter than the ink limit. Its length is the perimeter. Do not simply use fewer dots: measured, 18 dots leave about 6 ways to make 9, 28 dots about 21.
- **Last Loop (approved 2026-12-29).** When the 60 s are over, the evening sky comes in and a fresh board replaces the old one in 0.5 s. The clouds stand still and there are no storms. The player has 9 s to look, listen and start one loop. The 9 s stop while a line is drawn; drawing has its own limit of 6 s and the ink limit. Exactly 9 scores 3,000, the same with or without a streak, so the streak decides the round and the Last Loop can still turn it around. Everything else scores 0. The freeze after dot 8 lasts 1.4 s, again the same for 8, 9 and more, and the result stays for 1.8 s. Loops that are too small or empty are ignored and do not use up the try. The loop counts in the end-screen numbers. Then the round ends as before. The board is the best of 10 random boards by the rule of the opening board, so a loop for 9 always exists.
- **Speeds.** Keep 28 / 34 / 45 units per second for 0-20 s / 20-40 s / 40-60 s unless playtests say otherwise.
- **Storm clouds replace the red spikes.** Two of them, from second 40. Dark, with a small lightning bolt, readable at a glance, clearly not a dot cloud. Same size of danger area as before: only the centre counts. They never appear while the player is drawing or a result is being counted: if second 40 falls in such a moment, they wait until the simulation runs at normal speed again (`slow` is false). They puff up in about 0.3 s, which is drawing only: the danger point counts at once.
- **Two skill numbers on the end screen.** "Decision time": median seconds spent not drawing before each counted loop. Waiting before an ignored loop (too small or empty) carries over to the next counted one, as `waitT` does in the prototype. "Precision": exact 9s divided by loops.
- **Payoff.** A stronger moment for exactly 9, growing with the streak, readable from 3 metres away.
- **Staff tools**, in the menu: remove one round from today's list, clear today's list. The list shows name, score and time of each round; removing takes off exactly the chosen round, so two players with the same name do not affect each other. Both ask for confirmation inside the page, not with a browser dialog. They only hide entries from the leaderboard, the title and the end screen (an optional `hidden` flag on the round). The rounds stay stored, so playtest data and player numbers are not affected.
- **Playtest log** is hidden: only shown with `?playtest` in the address.
- **Title.** The final name is "Lasso Nine", chosen by the user. Phase 2 still shows the prototype's "Nine in the Loop"; Phase 3 changes the one constant, the package name and the README. Keep the `localStorage` keys.
