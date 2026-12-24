# Playable RL demo: design

Status: approved 2026-12-24. Built: everything in scope. The RL settings were tuned after
the first build (see Tuning). Items marked **(my call)** were not
discussed separately and are open to change.

## Why

Find out whether the RL part of Driftborn works when a real person is playing, before building anything bigger.
The first players are internal testers. This is not a release.

**It succeeds if** a session shows, in numbers, what the RL believed, what it picked, and whether players engaged more
with its picks than with random ones. A clear "no" also counts as success.

**It fails if** it is fun but we can't tell whether the RL did anything.

## Scope

**In:** one small map, Knight and Healer, 12 encounters, live RL, one unique relic, an end screen, a results page, and
bot players.

**Out:** trading, accounts, a server, the other four characters, skins, companions, AI-written text, sound, mobile
controls, and the offline-trained level generator.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Playable game with live RL (chosen)** | Most work, but learns from real movement and behaviour |
| Click-through cards | Faster, but only learns from clicks |
| Game first, RL later | Safest, but does not answer the question yet |

## What a session looks like

1. Choose Knight or Healer, and choose **Natural** or **Switch test**.
2. Walk (arrow keys or WASD) around a loop road with 8 clearings. Each clearing holds one encounter.
3. Three laps make 24 encounters, about 10 minutes. Light moves from morning to evening across the laps.
4. The road is always open, so any encounter can be walked past.
5. The world's colours and props, and the player's title, lean toward the style the RL currently believes in
   (for example "Knight, turning Healer").
6. At the end: the relic, then "Thanks for playing. More coming soon.", then the results page.

```
+--------------------------------------------+
|  Knight, turning Healer         Lap 2 of 3 |
|                                            |
|      ^^   [wounded wolf]        ^^         |
|   =========@==========================     |
|      ^^        E: heal    F: fight         |
|                                            |
|  Did you like that?   1 yes   2 no         |
+--------------------------------------------+
```

## Encounters

There are four traits, each with one simple action shared by every encounter:

| Trait | Action |
|---|---|
| Fight | Attack until the threat is beaten |
| Restore | Hold a key to heal or repair, without being interrupted |
| Explore | Search the clearing for hidden things |
| Deal | Pick from a short talk or trade menu |

Every encounter can be solved in **two ways**, a main one and a second one. Four traits give 12 ordered pairs, so there
are 12 encounters. Example: a wounded wolf is mainly Restore, but can be fought. Which way the player chooses is itself
a strong signal.

Losing a fight pushes the player back. There is no death. Losing still counts as engaging, so weak players are not
read as disliking fights.

## The RL

The bandit is the forgetting version of the Thompson sampling learner in `experiments/spike_core.py`, cut from 7 traits
to 4.

- **Start:** a belief set by the chosen character, held very weakly (strength 0.4, against 4 in the notebook).
- **Pick:** Thompson sampling over the 12 encounters. The same encounter never appears twice in a row.
- **Learn:** after every encounter, from two things:
  1. An engagement score from 0 to 1: 0.5 for using either action, 0.3 for finishing, and up to 0.2 for time spent
     relative to what is normal for that encounter. Walking past scores 0. Time with the tab hidden is not counted.
  2. Which of the two ways the player passed over, which counts against that trait (weight 0.85).
- **Forget:** older evidence is multiplied by 0.85 after each encounter.
- **Offset:** a constant term is learned too, so someone who engages with everything is not mistaken for someone who
  prefers everything.

The score weights are **(my call)**. The other settings came from the tuning below.

### Tuning

`npm run tune` tries settings in rounds, keeping the best few and re-testing them on players nobody has met. The goal is
the share of possible gain captured: 0% is as good as random picks, 100% is always offering what this player would enjoy
most right then. Settings that got worse at spotting a style or a switch were marked down.

| Setting | Before | After |
|---|---|---|
| Hold on the starting character | 2 | 0.4 |
| Pull toward "no preference" | 1 | 1.7 |
| Adventurousness of picks (noise) | 0.5 | 0.1 |
| Forgetting | 0.85 | 0.85 |
| Credit for the way used | 1 | 0 |
| Mark against the way passed over | 0 | 0.85 |

| On fresh simulated players | Before | After |
|---|---|---|
| Possible gain captured, average of 15 kinds of player | 44.5% | 61.0% |
| Correct top trait by encounter 12 | 87% | 95% |
| Switch noticed within 8 encounters | 64% | 72% |

All 15 kinds improved. Things to know:

- The first searches also won on average but did worse for players who choose a way out of habit, not liking. Such
  players were then added to the tuning, and settings that hurt them were dropped. The final choice was made looking at
  all 15 kinds, so none of them is a fully independent test. The players in the last table are new, but not new in kind.
- Picks are less varied: about 5 different encounters in the RL's 12 picks, down from 6. Bots only get bored if told to,
  so watch for this with real players.
- The engagement score's weights were **not** tuned. Bots are scored with them, so that would only move the target. They
  need real yes/no answers.

### Feasibility check

Run before the fixed menu was added, with the original settings. I simulated 600 players per setting, over 24 encounters, where the player's real style did not match their character:

| | Forgetting 0.85 (chosen) | No forgetting |
|---|---|---|
| Correct top trait by encounter 12 | 88% | 79% |
| Correct top trait by encounter 24 | 95% | 95% |
| Mid-session switch noticed within 8 encounters | 68% | 8% |
| Extra engagement over random picks | +0.17 | +0.17 |
| Same, when the player has no preference | about 0 | about 0 |

These are made-up players with clear styles. Real people will be messier.

## How we test it

**Hidden comparison.** In every group of 4 encounters, two are picked by the RL, one comes from a **fixed menu** and one
is random, in shuffled order. The game never says which. The RL learns from all of them. The main results are average
engagement on RL picks minus random picks, and minus fixed-menu picks, with uncertainty ranges computed across sessions.

The fixed menu is what the game would do with no learning: it rotates through the three encounters built around the
chosen character's own trait. Added on 2026-12-24, after the bots showed it slightly beats the RL for players who play
like their character. Before that the split was two RL picks to one random.

**Sample size.** Sessions needed to detect the gap reliably, going by the bots:

| Player | RL over random | RL over fixed menu |
|---|---|---|
| Plays like their character | about 5 | over 999 (the fixed menu is very slightly better) |
| Plays differently from it | about 7 | about 4 |
| Switches halfway | about 9 | about 39 |

Real gaps are likely to be smaller, so real numbers will be higher. Until there are 15 Natural sessions, the results
page says "too early to tell".

**Independent check.** The optional "Did you like that?" prompt appears after each encounter and never blocks play.
Answers are recorded but **not** fed to the RL, so they can show whether the engagement score matches what people say.
GAME_DESIGN.md uses this feedback to calibrate the signals; here that calibration happens by comparison only.
**(my call)**

**Switch test.** After encounter 12 the game asks the tester to play in the style of the other character. We measure how
many encounters the RL takes to notice. These sessions are left out of the hidden comparison.

**Belief panel.** A key toggles a side panel with the current beliefs. It is on in Switch tests and off in Natural
sessions. Seeing it can change how someone plays, so a Natural session where it was opened is also left out of the
comparison.

**Bots first.** Bot players run through the same learning, picking and scoring code, without graphics. Before any human
plays, over at least 500 runs per check:

| Check | Must reach |
|---|---|
| Correct top trait by encounter 12 | 80% |
| Switch noticed within 8 encounters | 60% |
| Engagement gain over random | above 0, with its uncertainty range |
| Gain for players with no preference | range includes 0 |

If a check fails we look into it and report it. The bar does not get lowered quietly.

Bots go through the same hidden comparison as people, including the fixed menu.

## Results page

- What the RL believed after each encounter
- What it picked, and which picks came from the fixed menu or were random
- Engagement on RL picks against both, for this session and all saved sessions. The 95% range appears from 5 sessions
  and a verdict from 15
- When a switch was noticed
- How well engagement matched the yes/no answers
- Real times for each action, next to the normal times the score assumes
- Buttons to export a session file and import others

## Relic

A small pixel-art object drawn from the session's most notable moment. Its seed combines the session's event history
with a one-time random value, and it is compared with relics already saved in that browser. It has a name and one line
saying what the player did. The moment is, in order: the encounter that last changed the player's title, the only time
they used one of the four actions, or their most engaged encounter **(my call)**. Uniqueness across all players needs a server and is out of scope.

## Build

All **(my call)**:

- TypeScript, Vite and Phaser, in a new `game/` folder. Runs locally in a desktop browser.
- The RL is a separate module with no graphics code, used by both the game and the bots. It is tested against the
  Python learner on identical inputs.
- Encounters are data on top of the four shared actions, so adding one needs no new code.
- Sprites are simple pixel art made in code, so nothing needs licensing.
- Sessions are saved in the browser. Nothing is sent anywhere, and no name is asked for.

**Build order:** RL module and bots, then one playable clearing, then the full loop, then the relic, end screen and
results page.

## Limits

- It tests picking from a hand-made menu. It does not test RL that *creates* content.
- If testers mostly play like the character they chose, it will not separate the RL from the fixed menu.
- The Switch test shows whether the RL can follow a change, not whether real players change on their own.
- Internal testers know the idea, so their results will be kinder than strangers' would be.

## Left to the builder

Encounter names and text, map layout, art details, normal time per encounter, and panel styling.
