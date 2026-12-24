# Writes game/tests/fixtures/learner.json: reference values from the Python learner, so the
# game's TypeScript learner can be checked against it on identical inputs.
#
# Runs the real ThompsonPersonaPolicy from spike_core.py, with its globals swapped for the
# demo's 4 traits (plus a constant offset) and 12 encounters.

import itertools
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import numpy as np

HERE = Path(__file__).resolve().parent
core = {}
exec((HERE / "spike_core.py").read_text(), core)

K = 4
arms = []
for main, second in itertools.permutations(range(K), 2):
    x = np.zeros(K)
    x[main], x[second] = 0.9, 0.45
    arms.append(np.append(x / np.linalg.norm(x), 0.5))

core["D"] = K + 1
core["ARMS"] = np.array(arms)
core["PROTO"] = {
    "knight": np.array([0.9, -0.2, 0.0, 0.0, 0.0]),
    "healer": np.array([-0.4, 0.9, 0.2, 0.1, 0.0]),
}


class FixedNormals:
    """Stands in for the policy's random generator so the draws can be written out."""
    def __init__(self, z): self.z = z
    def standard_normal(self, n): return self.z


rng = np.random.default_rng(2026)
cases = []
for character in ("knight", "healer"):
    policy = core["ThompsonPersonaPolicy"](None, prior_strength=2.0, lam=1.0, noise=0.5, discount=0.85)
    st = policy.new_player(character)
    steps = []
    for _ in range(30):
        arm = int(rng.integers(len(arms)))
        score = float(rng.random())
        z = rng.standard_normal(K + 1)
        policy.update(st, arm, score)
        policy.rng = FixedNormals(z)
        steps.append({
            "arm": arm, "score": score, "z": z.tolist(),
            "belief": policy.w_hat(st).tolist(),
            "pick": policy.select(st, 0, None),
        })
    cases.append({"character": character, "steps": steps})

out = HERE.parent / "game" / "tests" / "fixtures" / "learner.json"
out.write_text(json.dumps({"features": core["ARMS"].tolist(), "cases": cases}, indent=1) + "\n")
print("wrote", out)
