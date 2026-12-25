# Working on this game

A 60-second booth game for the Cloud9 x JetBrains hackathon, Category 3 (Event Mini Game). Draw one loop around clouds so their dots add up to exactly 9.

## Read first, in this order

1. `docs/SPEC.md`: exact behaviour and numbers. It wins over your own taste.
2. `reference/prototype-v3.html`: the approved prototype. Open it in a browser and play one round before you change anything.
3. The current phase in `docs/PHASES.md`. Do only that phase.

When SPEC and prototype disagree, SPEC wins. When SPEC is silent, copy the prototype. When both are silent, ask; do not invent.

These project rules replace any workflow described in instruction files of parent folders.

## Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Play locally | `npm run dev` |
| Tests | `npm test` |
| Type check | `npm run typecheck` |
| Production build | `npm run build` |

Before you say a task is done, run tests, type check and build, play one full round in a browser, and report each result. Say plainly what you did not check.

## Rules

- TypeScript strict, Vite, Vitest, plain Canvas 2D and DOM. No game engine, no UI framework, no runtime dependencies.
- `src/core/` holds pure game logic: no DOM, no audio, no `Date.now()`, no `Math.random()` except as a default argument. Everything in it is tested.
- Never edit files in `reference/`. Tests compare the new core with it.
- Never loosen, skip or delete a test to make it pass. If a number in SPEC must change, ask first, then change SPEC, code and test together.
- All art is drawn by code and all sound is synthesised by code. No downloaded images, fonts, audio, or copied designs.
- No Cloud9, JetBrains, Riot, VALORANT or League of Legends names, logos or characters inside the game.
- The game must work offline: no network requests at run time.
- Player names are untrusted text: render them with `textContent` or canvas text, never as HTML.
- Everything a player or judge reads is in English.
- Do not commit, push, publish or deploy unless the user asks.

## Do not add

Online scores, accounts, extra game modes, power-ups, clouds with 5 or more dots, a "play again" button, or a tutorial screen. The user has decided against these.

## Talking to the user

The user writes Vietnamese. Reply in Vietnamese with full diacritics, answer first, keep it short. Ask before anything that changes the rules of the game or the approved look.
