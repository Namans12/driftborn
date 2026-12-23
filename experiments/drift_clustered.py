# Drift under CLUSTERED variation: can a frozen sub-archetype assignment survive a drifting player?
import os
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "results")
os.makedirs(OUT, exist_ok=True)
import matplotlib; matplotlib.use("Agg")
import numpy as np, pandas as pd, matplotlib.pyplot as plt
exec(open(os.path.join(HERE, "spike_core.py")).read())

K, SPREAD, WITHIN = 3, 3.0, 0.15
T, DRIFT_START, DRIFT_LEN = 400, 200, 120
N_PLAYERS, SEEDS = 120, 3

def centres(rng):
    C = {}
    for a in ARCH_NAMES:
        C[a] = [PROTO[a] + SPREAD * unit(rng.normal(0, 1, D)) for _ in range(K)]
    return C

class CPlayer:
    """Clustered player who drifts toward a cluster of a DIFFERENT archetype."""
    def __init__(self, arch, C, rng, drift=True):
        self.declared = arch
        self.ci = int(rng.integers(K))
        self.centre = C[arch][self.ci]
        self.w0 = self.centre + rng.normal(0, WITHIN, D)
        if drift:
            other = [x for x in ARCH_NAMES if x != arch][int(rng.integers(len(ARCH_NAMES)-1))]
            self.w1 = C[other][int(rng.integers(K))] + rng.normal(0, WITHIN, D)
        else:
            self.w1 = None
    def w_at(self, t):
        if self.w1 is None or t < DRIFT_START: return self.w0
        f = min(1.0, (t - DRIFT_START) / DRIFT_LEN)
        return (1 - f) * self.w0 + f * self.w1

# --- policies that need the player object -----------------------------------
class SubArchOracle:
    name = "SubArch dropdown (cluster KNOWN, frozen)"
    def new_player(self, pl, C): return {"w": pl.centre}
    def select(self, st, t, w): return int(np.argmax(ARMS @ st["w"]))
    def update(self, st, a, r): pass

class SubArchLearned:
    """Fit w_hat for `warmup` steps, snap to nearest of ALL 6*K centres, freeze.
    Generous to the static side: it may snap across archetypes."""
    def __init__(self, warmup=100): self.warmup = warmup; self.name = f"SubArch dropdown (INFERRED @{warmup}, frozen)"
    def new_player(self, pl, C):
        allc = [c for a in ARCH_NAMES for c in C[a]]
        return {"A": 5*np.eye(D), "b": 5*PROTO[pl.declared].copy(), "w": PROTO[pl.declared].copy(),
                "all": allc, "frozen": False, "t": 0}
    def select(self, st, t, w): return int(np.argmax(ARMS @ st["w"]))
    def update(self, st, a, r):
        st["t"] += 1
        if st["frozen"]: return
        x = ARMS[a]; st["A"] += np.outer(x, x); st["b"] += (2*r-1) * x
        if st["t"] >= self.warmup:
            wh = np.linalg.solve(st["A"], st["b"])
            st["w"] = min(st["all"], key=lambda c: np.linalg.norm(unit(c) - unit(wh)))
            st["frozen"] = True

class Wrap:
    """Adapt the existing archetype-keyed policies to the (player, C) signature."""
    def __init__(self, inner): self.inner = inner; self.name = inner.name
    def new_player(self, pl, C): return self.inner.new_player(pl.declared)
    def select(self, st, t, w): return self.inner.select(st, t, w)
    def update(self, st, a, r): self.inner.update(st, a, r)

def run_c(policy, players, C, rng):
    R = np.zeros((len(players), T))
    for i, pl in enumerate(players):
        st = policy.new_player(pl, C)
        for t in range(T):
            w = pl.w_at(t); p = engage_probs(w)
            a = policy.select(st, t, w)
            r = 1 if rng.random() < p[a] else 0
            policy.update(st, a, r); R[i, t] = r
    return R

rows, curves = [], {}
for s in range(SEEDS):
    rng = np.random.default_rng(900 + s)
    C = centres(rng)
    pop = [CPlayer(ARCH_NAMES[i % 6], C, rng) for i in range(N_PLAYERS)]
    pols = [Wrap(GlobalBestPolicy(np.random.default_rng(910+s))),
            Wrap(ArchetypeOnlyPolicy(np.random.default_rng(911+s))),
            SubArchOracle(), SubArchLearned(100),
            Wrap(ThompsonPersonaPolicy(np.random.default_rng(913+s), discount=1.00, label="Bandit (no forgetting)")),
            Wrap(ThompsonPersonaPolicy(np.random.default_rng(914+s), discount=0.97, label="Bandit (forgetting 0.97)")),
            Wrap(OraclePolicy(np.random.default_rng(915+s)))]
    for P in pols:
        R = run_c(P, pop, C, np.random.default_rng(920+s))
        rows.append({"seed": s, "policy": P.name, "all": R.mean(),
                     "pre_drift": R[:, :DRIFT_START].mean(), "post_drift": R[:, DRIFT_START+DRIFT_LEN:].mean()})
        curves.setdefault(P.name, []).append(R.mean(axis=0))

df = pd.DataFrame(rows).groupby("policy").agg(["mean", "std"]).round(4)
g = pd.DataFrame(rows).groupby("policy")[["pre_drift", "post_drift", "all"]].mean()
base = g.loc["GlobalBest (no personalisation)"]
out = pd.DataFrame({
    "pre-drift lift %": 100*(g.pre_drift-base.pre_drift)/base.pre_drift,
    "POST-drift lift %": 100*(g.post_drift-base.post_drift)/base.post_drift,
    "collapse (pp)": 100*(g.post_drift-g.pre_drift),
}).round(2).sort_values("POST-drift lift %", ascending=False)
print("DRIFT UNDER CLUSTERED VARIATION  (K=3, spread=3.0, drift at t=200 to a different archetype)")
print(f"{SEEDS} seeds x {N_PLAYERS} players x T={T}\n")
print(out.to_string())
print("\nper-seed std of post-drift engagement:")
print(pd.DataFrame(rows).groupby("policy").post_drift.std().round(4).to_string())

plt.figure(figsize=(10,5))
for n, cs in curves.items():
    plt.plot(moving_avg(np.mean(cs, axis=0), 25), lw=1.8, label=n)
plt.axvspan(DRIFT_START, DRIFT_START+DRIFT_LEN, color="orange", alpha=0.12)
plt.text(DRIFT_START+5, 0.60, "drift window", fontsize=8, color="darkorange")
plt.xlabel("decision point"); plt.ylabel("engagement (25-step moving avg)")
plt.title("Drift under clustered variation: frozen assignments cannot follow the player")
plt.legend(fontsize=7.5, loc="lower left"); plt.grid(alpha=.3); plt.tight_layout()
plt.savefig(os.path.join(OUT, "drift_clustered.png"), dpi=125, bbox_inches="tight", facecolor="white")
print("\nsaved figure")
