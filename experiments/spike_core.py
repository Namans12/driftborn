# Shared simulation core, copied from the setup cells (sections 1-4) of
# persona_bandit_spike.ipynb. The scripts here exec() this file rather than importing it,
# because some of them change the IND_SIGMA global that Player reads.

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

RNG = np.random.default_rng(7)

plt.rcParams["figure.figsize"] = (9.5, 4.5)
plt.rcParams["axes.grid"] = True
plt.rcParams["grid.alpha"] = 0.3
plt.rcParams["figure.dpi"] = 110

def moving_avg(x, k=25):
    if k <= 1:
        return x
    c = np.cumsum(np.insert(x, 0, 0.0))
    out = (c[k:] - c[:-k]) / k
    return np.concatenate([np.full(k - 1, np.nan), out])

print("ready")


FEATURES = ["threat", "restore", "lore", "social", "explore", "pace", "decay"]
D = len(FEATURES)

# Archetype prototypes: the "verb" of each lens expressed as content preference.
ARCHETYPES = {
    "Knight":    [ 0.9, -0.2, -0.3,  0.0, -0.2,  0.8,  0.0],
    "Healer":    [-0.6,  0.9,  0.6,  0.1,  0.2, -0.5,  0.7],
    "Trickster": [-0.1, -0.1,  0.2,  0.9,  0.3,  0.2, -0.1],
    "Scholar":   [-0.4,  0.1,  0.9,  0.1,  0.8, -0.6,  0.0],
    "Rebel":     [ 0.5, -0.2,  0.3,  0.4,  0.6,  0.5, -0.2],
    "Builder":   [-0.5,  0.7,  0.3,  0.3,  0.1, -0.7,  0.5],
}
ARCH_NAMES = list(ARCHETYPES)
PROTO = {k: np.array(v, dtype=float) for k, v in ARCHETYPES.items()}

def unit(v):
    v = np.asarray(v, dtype=float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v

arm_names, arm_vecs = [], []

for name in ARCH_NAMES:                      # 6 archetype-pure configs
    arm_names.append("pure:" + name)
    arm_vecs.append(unit(PROTO[name]))

BLENDS = [("Knight", "Rebel"), ("Healer", "Builder"), ("Scholar", "Healer"),
          ("Trickster", "Rebel"), ("Knight", "Builder"), ("Scholar", "Trickster")]
for a, b in BLENDS:                          # 6 hybrid configs
    arm_names.append("blend:" + a + "+" + b)
    arm_vecs.append(unit(0.5 * PROTO[a] + 0.5 * PROTO[b]))

# The population-optimal single arm. Makes the "no personalisation" baseline strong.
arm_names.append("crowd_pleaser")
arm_vecs.append(unit(np.mean([PROTO[k] for k in ARCH_NAMES], axis=0)))

ARMS = np.vstack(arm_vecs)
N_ARMS = len(arm_names)

print("content menu:", N_ARMS, "arms x", D, "generation parameters")
pd.DataFrame(np.round(ARMS, 2), index=arm_names, columns=FEATURES)


REWARD_SCALE = 1.5     # steepness of engagement response
IND_SIGMA    = 0.25    # within-archetype individual variation

class Player:
    def __init__(self, archetype, rng, drift_to=None, drift_start=None, drift_len=120):
        self.declared   = archetype
        self.w0         = PROTO[archetype] + rng.normal(0, IND_SIGMA, D)
        self.drift_to   = drift_to
        self.drift_start = drift_start
        self.drift_len  = drift_len
        self.w1 = (PROTO[drift_to] + rng.normal(0, IND_SIGMA, D)) if drift_to else None

    def w_at(self, t):
        if self.w1 is None or t < self.drift_start:
            return self.w0
        frac = min(1.0, (t - self.drift_start) / self.drift_len)
        return (1 - frac) * self.w0 + frac * self.w1

def engage_probs(w):
    return 1.0 / (1.0 + np.exp(-REWARD_SCALE * (ARMS @ w)))

def make_population(n, rng, drift=False, drift_start=200, drift_len=120):
    players = []
    for i in range(n):
        a = ARCH_NAMES[i % len(ARCH_NAMES)]
        if drift:
            others = [x for x in ARCH_NAMES if x != a]
            b = others[int(rng.integers(len(others)))]
            players.append(Player(a, rng, drift_to=b, drift_start=drift_start, drift_len=drift_len))
        else:
            players.append(Player(a, rng))
    return players

# Sanity check: how separable are the archetypes at all?
best = {k: arm_names[int(np.argmax(ARMS @ PROTO[k]))] for k in ARCH_NAMES}
pd.DataFrame({"best arm for a pure prototype": best})


class RandomPolicy:
    name = "Random"
    def __init__(self, rng): self.rng = rng
    def new_player(self, arch): return {}
    def select(self, st, t, truth): return int(self.rng.integers(N_ARMS))
    def update(self, st, a, r): pass
    def w_hat(self, st): return None


class GlobalBestPolicy:
    # One non-contextual Beta-Thompson bandit shared by the whole population.
    name = "GlobalBest (no personalisation)"
    def __init__(self, rng):
        self.rng = rng
        self.alpha = np.ones(N_ARMS)
        self.beta  = np.ones(N_ARMS)
    def new_player(self, arch): return {}
    def select(self, st, t, truth):
        return int(np.argmax(self.rng.beta(self.alpha, self.beta)))
    def update(self, st, a, r):
        self.alpha[a] += r
        self.beta[a]  += (1 - r)
    def w_hat(self, st): return None


class ArchetypeOnlyPolicy:
    # Prior only, frozen. Never updates. 6 archetypes -> 6 content configs, forever.
    name = "Archetype only (no learning)"
    def __init__(self, rng): self.rng = rng
    def new_player(self, arch): return {"w": PROTO[arch].copy()}
    def select(self, st, t, truth): return int(np.argmax(ARMS @ st["w"]))
    def update(self, st, a, r): pass
    def w_hat(self, st): return st["w"]


class ThompsonPersonaPolicy:
    # Per-player Bayesian linear regression. The posterior mean IS the persona vector.
    def __init__(self, rng, use_prior=True, prior_strength=4.0, lam=1.0,
                 noise=0.5, discount=1.0, label=None):
        self.rng = rng
        self.use_prior = use_prior
        self.prior_strength = prior_strength
        self.lam = lam
        self.noise = noise
        self.discount = discount
        self.name = label or ("Thompson+persona" if use_prior else "Thompson (cold start)")

    def new_player(self, arch):
        A = self.lam * np.eye(D)
        b = np.zeros(D)
        if self.use_prior:
            A += self.prior_strength * np.eye(D)
            b += self.prior_strength * PROTO[arch]
        return {"A": A, "b": b}

    def select(self, st, t, truth):
        Ainv = np.linalg.inv(st["A"])
        mu = Ainv @ st["b"]
        cov = self.noise ** 2 * Ainv
        L = np.linalg.cholesky(cov + 1e-9 * np.eye(D))
        w = mu + L @ self.rng.standard_normal(D)
        return int(np.argmax(ARMS @ w))

    def update(self, st, a, r):
        if self.discount < 1.0:                      # forgetting, so drift is trackable
            st["A"] *= self.discount
            st["b"] *= self.discount
            st["A"] += (1 - self.discount) * self.lam * np.eye(D)
        x  = ARMS[a]
        rc = 2.0 * r - 1.0                           # centre 0/1 -> -1/+1
        st["A"] += np.outer(x, x)
        st["b"] += rc * x

    def w_hat(self, st): return np.linalg.solve(st["A"], st["b"])


class OraclePolicy:
    name = "Oracle (knows the player)"
    def __init__(self, rng): self.rng = rng
    def new_player(self, arch): return {}
    def select(self, st, t, truth): return int(np.argmax(ARMS @ truth))
    def update(self, st, a, r): pass
    def w_hat(self, st): return None

print("policies defined")


def run(policy, players, T, rng, track_w=False):
    n = len(players)
    rewards = np.zeros((n, T))
    regrets = np.zeros((n, T))
    choices = np.zeros((n, T), dtype=int)
    cosims  = np.full((n, T), np.nan)

    for i, pl in enumerate(players):
        st = policy.new_player(pl.declared)
        for t in range(T):
            w     = pl.w_at(t)
            probs = engage_probs(w)
            a     = policy.select(st, t, w)
            r     = 1 if rng.random() < probs[a] else 0
            policy.update(st, a, r)

            rewards[i, t] = r
            regrets[i, t] = probs.max() - probs[a]
            choices[i, t] = a

            if track_w:
                wh = policy.w_hat(st)
                if wh is not None:
                    den = np.linalg.norm(wh) * np.linalg.norm(w)
                    if den > 1e-12:
                        cosims[i, t] = float(np.dot(wh, w) / den)

    return {"name": policy.name, "rewards": rewards, "regrets": regrets,
            "choices": choices, "cos": cosims,
            "arch": np.array([p.declared for p in players])}
