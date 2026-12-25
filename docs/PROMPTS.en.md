# Prompts to paste into the AI in WebStorm

English translation of [PROMPTS.md](PROMPTS.md), the Vietnamese original.

Open a new conversation for each phase. Choose **Claude Agent**.

## 1. Check that the AI has understood (paste this first, no code yet)

```text
Read AGENTS.md, docs/SPEC.md, docs/PHASES.md and reference/prototype-v3.html. Do not write or edit any file yet.
Answer briefly in Vietnamese, and with each answer name the file you relied on:
1. A loop catches 10 dots while the streak is 3: how many points, and what is the streak afterwards?
2. When does the player see the number of dots while drawing?
3. A loop touches half a cloud but the cloud's centre is outside: does that cloud count?
4. What happens when the count reaches 8, and why must 8, 9 and 10 be identical until then?
5. When time is up, what can the player do next? Can they play again?
6. Name three things you must not add on your own.
7. What may Phase 1 change compared with the prototype?
Then list anything you find unclear.
```

Answers to compare with:

1. 300 points, the streak goes back to 0.
2. Only in the practice loop.
3. No. A cloud counts only when its centre is inside the loop.
4. It freezes for 0.7 seconds and only then reveals the result; if they differed earlier, people watching could guess it and the suspense would be gone.
5. Enter a name, then Next player. There is no playing again.
6. Three of these: online scores, accounts, new game modes, power-ups, clouds with 5 or more dots, a play again button, a tutorial screen.
7. Nothing the player can see; it only reorganises the code.

If an answer is wrong, tell it to read that section again. Allow it to write code only when all seven answers are right.

## 2. Start a phase (change the phase number)

```text
Do Phase 1 in docs/PHASES.md, only this phase. Give a short plan and wait for my approval before writing code.
When done: run npm test, npm run typecheck, npm run build, play one round yourself in a browser,
then report each result, what you have not checked and the files you changed. Do not commit or push.
```

## 3. When the AI drifts from the intent

```text
This differs from docs/SPEC.md: <description>. Read the relevant section again, say why it drifted, fix the code to match SPEC
and add a test so this mistake does not come back. Do not edit SPEC and do not loosen a test.
```
