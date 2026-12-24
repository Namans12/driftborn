# Working on driftborn

Guide for coding agents. For what the project is, read [README.md](README.md). For where it stands and what comes next,
read [docs/HANDOFF.md](docs/HANDOFF.md), and update that file when you finish a piece of work.

## Set up and run

Node 22.18 or newer. It runs the `.ts` bot scripts directly, with no build step.

```bash
cd game
npm install
npm run dev        # http://localhost:5188 (welcome), /play.html (game), /results.html (results)
```

| Check | What it covers | Time |
|---|---|---|
| `npm run typecheck` | Types | seconds |
| `npm test` | Every way of every scene played to the end, RL, saves, relics | about 10 s |
| `npm run bots` | Four pass/fail checks on the RL with simulated players | about 20 s |
| `npm run compare` | This RL against the previous one on 37 kinds of player | about 20 s |
| `npm run build` | Types and production build | seconds |

Run the first two after any change, and all of them after touching `src/rl/` or `bots/`.

## Where things are

Everything is under `game/`. Rules never import graphics.

| Path | Holds |
|---|---|
| `src/rl/learner.ts` | The RL: beliefs about the player, learning, choosing. All settings are in `SETTINGS` |
| `src/rl/session.ts` | One session: who picks each encounter, recording outcomes, the title |
| `src/rl/score.ts` | The engagement score, which is the RL's reward |
| `src/rl/menu.ts` | The 12 encounters, one per ordered pair of traits |
| `src/play/scenes.ts` | All 36 scenes and 18 conversations, as data |
| `src/play/content.ts` | Types for scenes, and lookups such as `sceneOf` and `waysOf` |
| `src/play/clearing.ts` | How each of the 10 ways to play works, step by step |
| `src/play/talk.ts` | Conversation rules: tempers, tones, trust |
| `src/play/save.ts` | Saving, import, export, and `RULES` |
| `src/play/{road,relic,analysis}.ts` | The loop road, relics, and numbers for the results page |
| `src/ui/` | Phaser stage, HTML overlay, sprites drawn in code, keys |
| `src/results/` | The results page |
| `src/welcome/` | The welcome page. Uses the game's art but not Phaser, so it loads fast |
| `bots/` | Simulated players, checks, and the previous RL kept as a baseline |

**Words used in the code.** A *trait* is fight, restore, explore or deal. An *encounter* is a pair of traits, and is all
the RL knows about. A *telling* is which of its three scenes is shown. A *way* is one of the two traits it can be solved
with. A *style* is how a way is played, such as `pack` or `trail`.

## Rules that are easy to break

- **Raise `RULES` in `save.ts`** when a change makes new sessions incomparable with old ones: score weights, normal
  times, difficulty or RL settings. Older sessions then stop counting in the comparison.
- **Do not tune the engagement score with bots.** They are graded with it, so that only moves the target. It needs real
  yes/no answers.
- **Do not lower a bar in `bots/checks.ts`** to make it pass. Find out why it failed and say so.
- **Never tell the player who picked an encounter.** The comparison between RL, fixed menu and random is hidden.
- **The RL does not explore on its own.** It relies on the fixed and random picks. If it ever picks everything, add
  exploration back.
- **The RL's memory is not saved.** `session.ts` rebuilds it from the records, so `learn` must depend only on them.
- **Marks that matter for play go above the evening light** (depth 400 in `stage.ts`). If later laps are harder to see,
  the RL learns the wrong thing.
- Judge an RL change on both groups in `npm run compare`, on more than one seed, and under all four meanings of time.
  Gains on the known players alone have been misleading before.

## Adding or changing a scene

1. Edit the scene in `scenes.ts`. Its `ways` must be exactly the encounter's two traits, and it needs a `foe` if one is
   fight. Every title, intro, picture and deed is unique.
2. Add its picture name to `Prop` in `content.ts` and draw it in `PROPS` in `sprites.ts`. Things that can be restored
   need a `mended` version.
3. Each encounter has exactly three scenes. For more, raise `TELLINGS` in `menu.ts` and add one to every encounter.

The tests check all of this, including text lengths.

## Habits

- The repo is public. Never commit personal details, private notes or exported sessions. `*.docx` is ignored on purpose.
- Commit and push only when asked.
- Write to the owner in plain, short words, and be clear about what comes from simulated players and what from real ones.
- Browser tests: sessions live in localStorage on port 5188. Check it is empty before writing test sessions, and remove
  only your own.
- A hidden browser tab runs the game at about 2 frames a second. That is the browser, not a bug.
