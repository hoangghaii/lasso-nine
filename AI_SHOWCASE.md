# How AI built Lasso Nine

One AI wrote the code inside WebStorm. A second AI, in a terminal, wrote the brief and checked the result. A person carried messages between them, played every build and made the decisions. Both AIs were wrong at times, and measuring or looking closely is what caught it.

The source for this page is the running log in [docs/ai-log.md](docs/ai-log.md).

![WebStorm with the project on the left and a conversation with Claude Agent on the right](docs/images/webstorm-agent.png)

*The builder in WebStorm. The conversation is in Vietnamese: this is its Phase 3 report, with pictures of the game, the tests it narrowed and why, and a list of what it had not checked ("Chưa kiểm tra").*

## Who did what

| Who | Where | Work |
|---|---|---|
| **Builder:** Claude Agent (Claude Code, Opus 5.6) | WebStorm, opened through JetBrains Air | Wrote all of `src/` and `test/`, ran the commands, and played the builds in the IDE's browser |
| **Reviewer:** a second Claude Code session | A terminal, outside JetBrains tools | Wrote the first `AGENTS.md`, specification, phases and prompts. Drafted most of the later prompts and commented on plans. After each phase, read the code and ran the tests and build again. Wrote no code in `src/` |
| **The user** | Between the two | Passed messages both ways, played each build, decided the rules, the name and the look, and approved each phase |

## Where it started

The first prototype was **not** made in a JetBrains tool. It was made with Claude Code in a terminal and is kept unchanged in [reference/prototype-v3.html](reference/prototype-v3.html).

From there the builder rewrote the game as this project in WebStorm. For the Phase 3 checks it also drove a separate Chrome with its own script.

## The way of working

1. **Written rules first.** The reviewer wrote the starting set: [AGENTS.md](AGENTS.md) says what the builder may do, [docs/SPEC.md](docs/SPEC.md) holds the exact behaviour, and [docs/PHASES.md](docs/PHASES.md) splits the work.
2. **A quiz before code.** The reviewer also wrote seven questions with an answer key, to check that the builder had understood the game before it was allowed to write code. See the [English translation](docs/PROMPTS.en.md) or the [Vietnamese original](docs/PROMPTS.md).
3. **One phase at a time.** The prompts ask for a plan, wait for approval, then ask for test, type check and build results and a list of what was not checked.
4. **The prototype as a measuring stick.** A replay test plays the same rounds in the prototype and the new build and compares every frame, sound and stored score. Later phases exclude only what was changed on purpose.
5. **A second look.** After each phase the reviewer read the code and ran the tests and build again, and the user played the build.

![The WebStorm terminal below the conversation: 6 test files and 73 tests passed](docs/images/webstorm-tests.png)

*All 73 tests passing in WebStorm's terminal. The user name in the prompt line has been covered.*

## When the AI was wrong

### It blamed the wrong thing

The soak test plays 200 rounds in a row with an automated player. It hung several times. The builder first blamed only the way its script shared the browser's time. That was wrong.

**How it was found:** pausing the hung page showed what it was really doing. The automated player was collecting clouds over thousands of frames. Its sound had also never started, so notes piled up. Both faults were in the test script, not in the game. After the fix, all 200 rounds finished and each was stored once.

### Its tests were wrong before the game was

The replay test failed twice at first. Both times the cause was the fake browser or the test script. In Phase 2, another test looked for a difference between 8 and 9 for too long: until the result, instead of the end of the freeze.

**How it was handled:** the test code was fixed, not the game. To check that the tests could catch real faults, six deliberate mistakes were put into temporary copies of the game. All six were caught.

### The rule was followed, and the result looked wrong

The first rule for the opening board picked the board with the shortest loop to 9. The code did what the specification said. A screenshot then showed two clouds touching. Counting explained it: 111 of 200 opening boards had touching clouds, against 15 of 200 random ones.

**How it was fixed:** the builder reported it and left the decision to the user. Boards with clouds less than 200 units apart are now left out.

### The reviewer's number was wrong too

Leaving boards out makes it harder to find a good one, so the search had to try more of them. The reviewer proposed 100. The target was a shortest loop at least 15% shorter than on random boards.

**How it was found:** the builder measured it on 200 seeds instead of trusting the number. 100 boards reached 14.9% and just missed. 200 boards reached 15.6%, so 200 was chosen.

## What the AI could not do

The builder cannot hear. It wrote the code that makes the sound, and the user checked it by ear when playing the booth file. The rules, the name, the look and the approval of each phase were the user's decisions.
