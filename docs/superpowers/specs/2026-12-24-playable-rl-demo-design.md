# Playable RL demo: design

Status: approved 2026-12-24. Built: everything in scope. The RL was replaced after
the first build (see Choosing the RL). Items marked **(my call)** were not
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

There are four traits. Each has one action, played in a few different ways so it does not feel the same every time:

| Trait | Ways to play it |
|---|---|
| Fight | A pack of three. One brute that winds up and charges. Five quick ones that fall in one hit |
| Restore | Hold while the ring is calm. Tend three spots in turn. Strike in time with a moving marker |
| Explore | Search by hot and cold. Follow a trail in order. Dig up mounds, where empty ones give a direction |
| Deal | A real conversation, below |

Every encounter can be solved in **two ways**, a main one and a second one. Four traits give 12 ordered pairs, so there
are 12 encounters. Example: a wounded wolf is mainly Restore, but can be fought. Which way the player chooses is itself
a strong signal.

Each encounter has **three scenes**, 36 in all, with their own place, picture, words and mix of actions. A scene only
comes back after its encounter's other two have been seen. The RL picks among the 12 encounters and does not know about
scenes, so there is no more for it to learn from the same 24 encounters.

**Talks.** A talk is three exchanges with someone who is worried, gruff or playful. Their first line gives it away. Each
answer is kind, blunt or sly, in shuffled order, and one of those suits the person and one does not. Trust starts at 2
of 5 and ends in good terms, fair terms or no deal. People may open by mentioning something the player finished a
few encounters earlier. How well a talk goes changes the ending text and whether it counts as finished, not what the RL believes about
kind or sly players.

Losing a fight pushes the player back. There is no death. Losing still counts as engaging, so weak players are not
read as disliking fights.

## The RL

A contextual bandit in `game/src/rl/learner.ts`. It keeps up to 15 weighted guesses about who the player is. A guess
holds how much they like each trait, how readily they stop, how much repeats put them off, their pace, how reliably they
finish, and any way they use out of habit.

- **Start:** guesses with one clear favourite each, or none, leaning slightly toward the chosen character.
- **Learn:** after every encounter, whoever picked it, each guess is updated by what the player did: stopped or walked
  past, which way they used, whether they finished, and time spent. Guesses that predicted it badly lose weight.
- **Notice change:** at every step a few new guesses are added in case the player's taste has just changed.
- **Pick:** the encounter with the highest expected engagement score, plus a small bonus for one it has not offered yet.
  Ties are broken at random. The same encounter never appears twice in a row. It does not explore on its own, because
  the fixed menu and random picks already do. If the RL ever picks everything, exploration has to come back.
- **Engagement score:** 0 to 1. 0.5 for using either action, 0.3 for finishing, and up to 0.2 for time spent relative to
  what is normal for that scene. Walking past scores 0. Time with the tab hidden is not counted.

The score weights are **(my call)** and were never tuned: bots are graded with them, so that would only move the target.
They need real yes/no answers.

The guesses are worked out from the session's records each time it is loaded, so they are never saved.

### Choosing the RL

Six designs were built separately, then a seventh from their best ideas. An eighth author wrote 19 more kinds of player
that the designers could not see, and a ninth audited everything. The score combines the average share of possible gain
captured with the five worst kinds of player, with penalties for slow titles and little variety.

| Design | 18 known kinds | 19 unseen kinds |
|---|---|---|
| Several guesses, bonus for variety | 65.8 | **31.6** |
| Models each choice, one guess per favourite | **66.5** | 31.5 |
| Keeps stories of when taste changed | 66.2 | 31.2 |
| Weighs 81 fixed kinds of taste | 65.6 | 29.9 |
| Small neural network, trained on 390,000 simulated players | 64.4 | 29.9 |
| One fading regression with boredom | 62.0 | 28.9 |
| Combination of the others | 65.6 | 28.8 |
| The RL before this | 44.4 | 22.9 |
| The first version | 15.0 | −2.5 |

The top three are tied. The first was chosen because it held up best when time was misleading. Then it was changed twice:

- **Time counts for less.** All of these treat lingering as liking, as the simulated players do. In the game, time mostly
  depends on the scene. With time reversed, the design as delivered fell well below the old RL. It now starts out 60%
  sure that time says nothing, up from 25%.
- **Two small extras were removed.** Looking one pick ahead and a bonus for settling doubt made no difference.

`npm run compare` runs the RL and the one before it. Share of possible gain captured, on average:

| If time spent... | Known: before | Known: now | Unseen: before | Unseen: now |
|---|---|---|---|---|
| shows liking | 59.4% | 68.4% | 39.8% | 44.0% |
| depends on the scene | 58.4% | 64.2% | 39.6% | 42.5% |
| is always short | 58.7% | 63.3% | 39.4% | 41.5% |
| shows *dislike* | 57.3% | 60.3% | 38.7% | 40.2% |

What to know about this:

- **The biggest gain is for people who tire of repeats.** "Wants novelty" went from 23% to 57%, and "true but tires" from
  32% to 69%. The RL's 12 picks hold about 6 different encounters, up from 5.
- **It costs something for players who act like their character:** 85% captured, down from 93%. For them the fixed menu is
  still slightly better.
- **On unseen players the average gain is small,** 1 to 4 points, and it did worse on 9 of the 19 kinds. Most of the gain
  is that the worst-served players are served better.
- **Nobody could handle** players who love particular encounters or pairings rather than traits. All designs only see
  traits.
- The unseen players also helped choose the time setting, so they are no longer a fully independent test.
- Every player here is simulated. This picks the best of these designs on made-up people, not the best RL there is.

### Feasibility check

Run at the start, with the first version of the RL and before the fixed menu was added. I simulated 600 players per setting, over 24 encounters, where the player's real style did not match their character:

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
| Plays like their character | about 6 | about 193 (the fixed menu is slightly better) |
| Plays differently from it | about 7 | about 4 |
| Switches halfway | about 9 | about 23 |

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
- The RL is a separate module with no graphics code, used by both the game and the bots. The RL it replaced
  is kept in `game/bots/` to compare against, and is tested against the Python learner on identical inputs.
- Scenes are data on top of ten shared ways to play, so adding one needs only words and a picture.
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
