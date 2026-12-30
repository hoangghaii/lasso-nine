# How AI built Lasso Nine

One AI wrote the code inside WebStorm. A second AI, in a terminal, wrote the brief and checked the result. A person carried messages between them, played every build and made the decisions. Both AIs were wrong at times, and measuring or looking closely is what caught it.

The source for this page is the running log in [docs/ai-log.md](docs/ai-log.md), the saved conversations and a screen recording.

## JetBrains tools at a glance

| Tool | What we used it for |
|---|---|
| **WebStorm** | The project's home: the specification, the code, the Git branch for the Last Loop, and the terminal where the user ran the build, the tests and the 200-round run |
| **JetBrains Air** | Opened Claude Agent inside WebStorm. The Last Loop had a session of its own, with the plan, the approval and the report in one conversation |
| **The IDE's browser** | The agent played the game in a WebStorm tab: it drew loops, took screenshots and read the console, where the user could watch |

We did not use Junie. The agent was Claude Agent (Claude Code, Opus 5.6).

![WebStorm with the project on the left and a conversation with Claude Agent on the right](docs/images/webstorm-agent.png)

*The builder in WebStorm. The conversation is in Vietnamese: this is its Phase 3 report, with pictures of the game, the tests it narrowed and why, and a list of what it had not checked ("Chưa kiểm tra").*

## Who did what

| Who | Where | Work |
|---|---|---|
| **Builder:** Claude Agent (Claude Code, Opus 5.6) | WebStorm, opened through JetBrains Air | Wrote all of `src/` and `test/`, ran the commands, and played the builds in the IDE's browser |
| **Reviewer:** a second Claude Code session | A terminal, outside JetBrains tools | After each phase, read the code and ran the tests and build again. Later built a trial of the Last Loop on a separate branch. Wrote no code in the published `src/` |
| **The user** | Between the two | Played each build, decided the rules, the name and the look, and approved each phase |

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

*All 73 tests of that time passing in WebStorm's terminal; the Last Loop brought the number to 94. The user name in the prompt line has been covered.*

## One feature from start to finish: the Last Loop

After the first submission the game still lacked a big finish. The reviewer proposed the **Last Loop**: when the clock runs out, the sky stands still for one more loop, and everyone watching can help. It built a rough trial in a terminal, on a separate branch, to find out whether the idea was fun. The user played it, changed the prize and approved the idea.

The version in the game was then planned, written and tested again in WebStorm.

### 1. The prompt that worked

The reviewer drafted the prompt and the user gave it to the builder in WebStorm. It described the behaviour, not the code. These lines did the most work (translated from Vietnamese):

> Do not open, copy or cherry-pick code from that branch: design and write it yourself from the description below.
>
> **Before writing code:** give a short plan with the files you will change, which old tests will break and why, and what is unclear in the description. Wait for my approval.
>
> In the test against the prototype you may switch off only this part. Do not loosen any other test.

### 2. The builder found ten gaps before writing any code

It read the project, ran the 73 existing tests and named the five that would break. Then it listed ten things the description had left open, each with a proposal. Three of them:

- A rule sends an abandoned round back to the title after 15 seconds without input. A player who stopped at second 50 would have lost their score in the middle of the Last Loop. The builder proposed that the rule must not apply there.
- Opening the menu while drawing: the line is lost, but not the try.
- If none of the ten boards it tries is good enough, keep searching until one is, so a loop for 9 always exists.

![The builder's plan in WebStorm with ten numbered open points, and the user's approval below it](docs/images/webstorm-last-loop-plan.png)

*The end of the plan. The grey reply says: "Plan approved, keep all 10 points, start working."*

### 3. It wrote the feature, then played it in the IDE

Less than three minutes after the approval, all 94 tests passed, 21 of them new. Then the builder opened the production build in the IDE's browser and played.

Its first round failed. Each browser command took one to four seconds, and the game went back to the title for lack of input. The builder measured the delay, started again and used the game's own menu as a pause button. It caught a 9 in the round and another in the Last Loop: 900 + 3,000 points.

![The end screen in the WebStorm browser tab: 3,900 points, two exact 9s out of two](docs/images/webstorm-ide-browser.png)

*The builder's own round in WebStorm's browser tab.*

### 4. It tested its own tests

The builder put eight deliberate mistakes into temporary copies of the game. Two were not caught. One showed that a check in its new code was not needed, so it was removed. The other had moved a text too little to touch a cloud. Both were tried again in a corrected form and caught.

### 5. A person ran the long test

The user ran the build and the 200-round run in WebStorm's terminal: every round stored once, no errors, 59.9 frames per second at normal speed.

![The result of 200 rounds in the WebStorm terminal: every check says ok](docs/images/webstorm-soak.png)

*The user's run in WebStorm's terminal.*

The reviewer then read the code and ran the checks again. It found nothing to fix.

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

### Double points were the wrong prize

The first trial of the Last Loop, made outside WebStorm, doubled the points of that loop, streak included.

**How it was found:** the user questioned it. With a streak of 5 a single loop was worth 9,000 points, and without one only 1,800, so the finish helped those who were already ahead. The prize is now 3,000 points for everyone.

## What the AI could not do

The builder cannot hear. It wrote the code that makes the sound, and the user checked it by ear when playing the booth file of the first version. The rules, the name, the look and the approval of each phase were the user's decisions.
