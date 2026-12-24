# driftborn

A game world that adapts to who you are becoming.

You start as an archetype such as Knight, Healer or Trickster, and the world shifts as your behaviour does. Notable
moments earn one-of-a-kind collectibles that players can trade. This repo holds the design and the simulations used
to test its riskiest idea: **is it worth having the game learn from each player?**

**Status:** early prototype. One clearing is playable in the browser, with the RL picking each encounter. The full map,
relic and results page are not built yet, and it has only been tested with simulated players.

## What the simulations say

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
| [persona_bandit_spike.ipynb](persona_bandit_spike.ipynb) | All 8 experiments, with outputs |
| [GAME_DESIGN.md](GAME_DESIGN.md) | World, archetypes and persona design |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Collectibles, trading and what is still open |
| [experiments/](experiments) | Larger standalone runs and their [results](experiments/results) |
| [game/](game) | The playable demo in progress: one clearing, the RL module and its bot players |
| [spike_figs_sigma1.0/](spike_figs_sigma1.0) | Charts: 1–5 are the notebook re-run with `IND_SIGMA = 1.0`, 6–7 cover clustering and drift |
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

## Run it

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

The game needs Node 22.18 or newer:

```bash
cd game
npm install
npm run dev     # then open http://localhost:5188
npm test        # includes a step-by-step comparison with the Python learner
npm run bots    # simulated players, about 2 seconds
```

## Licence

No licence has been chosen yet, so all rights are reserved.
