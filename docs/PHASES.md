# Phases

One phase per session. Tick a box only after its check passed.

## Phase 1: same game, clean code

- [x] Vite + TypeScript + Vitest project with the commands listed in `AGENTS.md`.
- [x] `src/core/`: geometry, clouds (`body`, `spots`), world, scoring (`judge`, `revealPlan`), ranking.
- [x] `src/`: game loop and states, drawing, input, sound, screens, storage, board window.
- [x] Parity test: load the block between `CORE-START` and `CORE-END` of `reference/prototype-v3.html` as `reference/check-v3.mjs` does. For all 80 shapes `body` and `spots` are deep-equal to the new core; so are `judge` for sums 0-20 with and without hazard, `revealPlan` for 0-30, `ranking`, and 600 steps of a `World` started with the same seeded random function.
- [x] Every check in `reference/check-v3.mjs` is ported to Vitest with the same limits.

Done when a player cannot tell the new build from the prototype. Change nothing on purpose in this phase.

## Phase 2: feel

- [x] Easier opening board, used after practice and after skipping it.
- [x] Storm clouds instead of spikes.
- [x] Decision time and precision on the end screen.
- [x] Stronger payoff for exactly 9.

After this phase the parity test covers only what SPEC still marks Approved. List every parity case you changed and why.

## Phase 3: booth ready

- [x] Rename the game to "Lasso Nine".
- [x] Final look of title, end screen and leaderboard, consistent with the approved clouds and sky.
- [x] Staff tools with in-page confirmation; playtest log behind `?playtest`.
- [x] Booth file: `npm run build` also writes one self-contained HTML file that plays, saves scores and opens the second-screen leaderboard when double-clicked, without a server.
- [x] Offline check: production build plays with the network turned off.
- [x] Soak test: an automated player finishes 200 rounds in a row; no errors, every round saved once, memory does not keep growing, still about 60 frames per second at the end.
- [x] Readable and playable at 1280 x 720 and 1920 x 1080, with mouse and trackpad.

## Phase 4: playtest and fixes

Driven by the user. Fix only what the playtest showed.

## Phase 5: submission

README, licence, public repository, hosted build and video. Every publishing step needs the user's explicit yes.

## After the first submission: the Last Loop

- [x] Trial on the branch `last-loop`, played by the user and approved on 2026-12-29. Not merged.
- [x] Planned and written again in WebStorm on `feat/last-loop`; exact behaviour in `docs/SPEC.md`.
- [x] Tests, type check, build and the 200-round run pass.
