# RL and Bots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A graphics-free RL module that picks 24 encounters and learns from them, with bot players that prove it works before a human plays.

**Architecture:** Plain functions over JSON-safe state, so a session can be saved, exported and replayed. `src/rl/` knows nothing about graphics or bots. `bots/` drives the same functions the game will.

**Tech Stack:** TypeScript 5+, Node 22.18+ (runs `.ts` directly), Vitest. Python with numpy only to regenerate the comparison fixture.

**Spec:** `docs/superpowers/specs/2026-12-24-playable-rl-demo-design.md`

## Global Constraints

- Traits in this order: `fight, restore, explore, deal`, then a constant offset feature of 0.5.
- 12 encounters, one per ordered (main, second) trait pair. Trait weights 0.9 and 0.45, scaled to unit length.
- Starting belief: Knight `[0.9, -0.2, 0, 0, 0]`, Healer `[-0.4, 0.9, 0.2, 0.1, 0]`, strength 2.
- Learner: ridge 1, noise 0.5, forgetting 0.85, way-used weight 1.
- 24 encounters per session, 1 random in every 3, never the same encounter twice in a row, switch after 12.
- Score: 0.5 used an action, 0.3 finished, up to 0.2 time. Walking past is 0.
- `src/rl/` has no dependencies and no `Math.random`. All randomness is seeded.
- No commits or pushes unless the user asks.

## Review Focus

- A player who walks past everything: beliefs stay finite and picks stay valid.
- Zero, negative or huge times (tab hidden, clock jump): score stays within 0 to 1.
- A session that ends early: engagement gain is `null`, never `NaN`.
- Many encounters in a row: the maths stays stable over 500 updates.
- A page reload mid-session: a session saved to JSON and restored continues identically, with the same pending encounter.

## Files

| File | Responsibility |
|---|---|
| `game/package.json`, `game/tsconfig.json` | Tooling |
| `game/src/rl/traits.ts` | Trait and character types, starting beliefs |
| `game/src/rl/menu.ts` | The 12 encounters and their features |
| `game/src/rl/rng.ts` | Seeded random numbers |
| `game/src/rl/linalg.ts` | Inverse, Cholesky, matrix-vector product |
| `game/src/rl/score.ts` | Engagement score |
| `game/src/rl/learner.ts` | Belief, sampling, learning |
| `game/src/rl/session.ts` | Picks encounters and records outcomes |
| `game/src/rl/results.ts` | Engagement gain, uncertainty range, switch detection |
| `game/bots/players.ts` | Simulated players |
| `game/bots/checks.ts`, `game/bots/run.ts` | The four checks, the comparisons, and the command |
| `experiments/make_learner_fixture.py` | Python reference values |

---

### Task 1: Learner that matches the Python one

**Files:** Create the tooling, `traits.ts`, `menu.ts`, `rng.ts`, `linalg.ts`, `learner.ts`, `make_learner_fixture.py`. Test: `game/tests/learner.test.ts`, `game/tests/fixtures/learner.json`.

**Interfaces, produces:**
- `type Trait`, `TRAITS`, `type Character = 'knight' | 'healer'`, `START_BELIEF`
- `interface Encounter { id: string; main: Trait; second: Trait; features: number[] }`, `MENU: Encounter[]`
- `interface Rng { state: number }`, `createRng(seed)`, `uniform(rng)`, `normal(rng)`, `randomInt(rng, n)`
- `interface Learner { A: number[][]; b: number[] }`
- `createLearner(character)`, `belief(learner): number[]`, `sampleBelief(learner, z: number[]): number[]`, `learn(learner, features, score, wayUsed: Trait | null, forget?)`, `topTrait(learner): Trait`

- [x] **Step 1:** Write the fixture script. It runs the real `ThompsonPersonaPolicy` from `spike_core.py` with its globals set to this menu, for 30 updates per character, and records belief and a sampled belief for fixed normals after each.
- [x] **Step 2:** Write failing tests: belief and sample match the fixture to 1e-9; way-used evidence raises that trait; 500 updates stay finite; menu has 12 unique pairs with unit-length trait parts.
- [x] **Step 3:** Run `npm test`, expect failure on missing modules.
- [x] **Step 4:** Implement. Learning order: forget, add ridge back, add the score evidence as `2 * score - 1`, add the way-used evidence as `+1`.
- [x] **Step 5:** Run `npm test`, expect pass.

### Task 2: Score and session

**Files:** Create `score.ts`, `session.ts`. Test: `game/tests/score.test.ts`, `game/tests/session.test.ts`.

**Interfaces, produces:**
- `interface Outcome { wayUsed: Trait | null; finished: boolean; activeSeconds: number; typicalSeconds: number; liked?: boolean }`
- `engagementScore(outcome): number`. Time credit is `0.2 * min(1, active / (2 * typical))`, so a normal time earns half.
- `startSession({ character, mode, seed, policy? }): Session`, where `mode` is `'natural' | 'switch'` and `policy` is `'rl' | 'fixed'`
- `nextEncounter(session): { encounter: Encounter; random: boolean } | null`
- `recordOutcome(session, outcome): EncounterRecord`, with `EncounterRecord { index, encounterId, random, outcome, score, belief, top }`

- [x] **Step 1:** Write failing tests: score values (walked past 0, finished at normal time 0.9, bad times bounded); 24 encounters then `null`; exactly one random per block of 3; no immediate repeats; asking twice returns the same encounter; JSON round trip mid-session continues identically; `liked` never changes the belief; a way that encounter does not offer is rejected; recording with nothing pending throws.
- [x] **Step 2:** Run, expect failure.
- [x] **Step 3:** Implement. The `fixed` policy ranks by the starting belief only.
- [x] **Step 4:** Run, expect pass.

### Task 3: Results maths

**Files:** Create `results.ts`. Test: `game/tests/results.test.ts`.

**Interfaces, produces:**
- `engagementGain(records): number | null`
- `meanWithRange(values, seed, resamples?): { mean, low, high }`, a 95% bootstrap across sessions
- `switchNoticedAfter(records, newTrait): number | null`, the first of two encounters in a row, after the switch, with the new trait on top

- [x] **Step 1:** Write failing tests with hand-computed values, including early-ended sessions and a switch that is never noticed.
- [x] **Step 2:** Run, expect failure.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run, expect pass.

### Task 4: Bots and the four checks

**Files:** Create `bots/players.ts`, `bots/checks.ts`, `bots/run.ts`. Test: `game/tests/bots.test.ts`.

**Interfaces, produces:** `makeStyle(trait | null, clarity, rng)`, `playEncounter(style, encounter, rng): Outcome`, `runChecks(runs, seed): Report`

- [x] **Step 1:** Write a failing test that all four checks pass at 500 runs.
- [x] **Step 2:** Implement the bots from the feasibility model, using a seed not used there. "Switch noticed" is measured as in the design's 68%: the new style is on top at encounter 20.
- [x] **Step 3:** Add two ungated comparisons: RL against the fixed menu, for players who match their character, do not match, and switch; and players with weak preferences.
- [x] **Step 4:** Run `npm run bots`, which exits non-zero if a check fails. Report the numbers as they come out.
