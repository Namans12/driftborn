# driftborn

A game world that adapts to who you are becoming.

You start as an archetype such as Knight or Healer, and the world shifts as your behaviour does. This repo holds a
small playable demo, the research behind it, and the design for the full game, where notable moments would earn
one-of-a-kind collectibles that players can trade.

The question it is trying to answer: **is it worth having the game learn from each player?**

![A knight beside a wounded wolf. The title reads "Knight, turning Healer", and a panel shows the game's belief in Restore overtaking Fight.](docs/screenshot.jpg)

**Status:** early prototype. The demo is playable from start to finish: three laps of a loop road, the RL picking
encounters, a unique relic at the end, and a results page. Trading is not built yet, and there are no results from real
players so far.

## Play it

You need Node 22.18 or newer and a desktop browser.

```bash
cd game
npm install
npm run dev
```

Then open http://localhost:5188. A session is 24 short encounters, about 10 minutes. Walk with the arrow keys or WASD,
press E or F to choose how to deal with something, and use Space to act. You can always walk past.

Sessions stay in your browser. Nothing is sent anywhere.

## How the demo learns

- **The model:** a contextual bandit, which is a simple form of reinforcement learning. It keeps a belief about how much
  you like fighting, restoring, exploring and dealing, and uses Thompson sampling to pick what you meet next.
- **The reward:** how engaged you were with each encounter: whether you took part, finished it, and how long you spent.
- **Forgetting:** old behaviour fades, so it can follow you when your style changes.
- **The test:** in every four encounters, two are picked by the RL, one comes from a fixed menu for your character and
  one is random. The game never says which. The results page compares them.

With simulated players, it finds a style that does not match the chosen character by encounter 12 in 94% of sessions,
and notices a change of style within 8 encounters in 72%. Its picks clearly beat random ones. They beat the fixed menu
when players act differently from their character, and do very slightly **worse** when players match it. The settings were
tuned on simulated players too, so real people may well be harder. [How it was tuned](docs/superpowers/specs/2026-12-24-playable-rl-demo-design.md#tuning).

## What the earlier simulations say

These came before the demo, and use 6 archetypes and longer play.

**It depends on whether players change over time.**

| Policy | Players never change | After players drift |
|---|---|---|
| Frozen choice of 6 archetypes | **+25.9%** | −20.3% |
| Learning bandit, never forgets | +24.5% | −6.9% |
| Learning bandit, forgets old behaviour | not run | **+30.0%** |
| Perfect knowledge of the player | +26.2% | +38.9% |

*Change in simulated engagement compared with no personalisation. The columns come from Experiments 1 and 8, which use
different player populations, so compare policies within a column, not across.*

- **If players never change,** asking them to pick an archetype is enough. Learning adds nothing unless players of the
  same archetype differ a lot, and even then a longer list of archetypes does as well when they fall into clear types.
- **If players drift,** every frozen policy ends up worse than no personalisation. Of the policies tested, only the
  bandit that forgets old behaviour keeps its advantage.

![Engagement before, during and after drift](spike_figs_sigma1.0/7_drift_clustered.png)

### How far to trust this

- Every player here is simulated, with simple linear preferences that suit the bandit. Nothing has been tested on people.
- In the drift experiment every player drifts, at the same time and all the way to another archetype. Real drift is
  likely to be milder.
- A dropdown that re-checks the player every so often was not tested. It might be a cheaper middle ground.

## What's here

| Path | Contents |
|---|---|
| [game/](game) | The playable demo, its RL module, results page and bot players |
| [persona_bandit_spike.ipynb](persona_bandit_spike.ipynb) | All 8 experiments, with outputs |
| [GAME_DESIGN.md](GAME_DESIGN.md) | World, archetypes and persona design |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Collectibles, trading and what is still open |
| [experiments/](experiments) | Larger standalone runs and their [results](experiments/results) |
| [spike_figs_sigma1.0/](spike_figs_sigma1.0) | Charts: 1–5 are the notebook re-run with `IND_SIGMA = 1.0`, 6–7 cover clustering and drift |
| [docs/superpowers/](docs/superpowers) | Design and build plans for the demo |
| [docs/transcript/](docs/transcript) | The conversation this came from, with personal details removed |

## The experiments

1. Does personalisation beat one-size-fits-all?
2. Can the bandit work out who the player is?
3. Can it follow a player who drifts?
4. Do archetypes really get different content?
5. How different must players be before learning pays off?
6. What can the model never learn about a player?
7. What if players fall into clusters?
8. What if clustered players also drift?

## Run the research

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
jupyter notebook persona_bandit_spike.ipynb
```

The notebook takes two to three minutes and also runs in Google Colab. The standalone scripts:

```bash
python experiments/drift_clustered.py      # drift with clustered players, about 10 seconds
python experiments/js_stability.py         # archetype similarity over 8 seeds, about 10 seconds
python experiments/clustered_variation.py  # full clustering sweep, about 3 minutes on 6 cores
```

The demo's own checks:

```bash
cd game
npm test        # includes a step-by-step comparison with the Python learner
npm run bots    # simulated players, about 2 seconds
npm run tune    # searches for better RL settings, about 20 seconds
```

## Licence

[MIT](LICENSE)
