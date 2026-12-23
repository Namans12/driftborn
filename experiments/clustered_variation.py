"""
Clustered within-archetype variation: does "just add more archetypes" beat the RL layer?

Background
----------
The existing spike (spike_core.py) models a player's hidden preference vector as
    w = PROTO[archetype] + Normal(0, IND_SIGMA)
i.e. DIFFUSE Gaussian variation around a prototype. Under that model the only way to
capture within-archetype variation is to learn per player (the bandit), because there
is no finite menu of "kinds of Knight" to enumerate.

Real people are probably CLUSTERED: there are maybe 2-3 kinds of Knight, not a
continuum. If that is true, a cheap static alternative exists that has no analogue in
the Gaussian world: offer 6*K options on the character-select screen instead of 6.
Zero infrastructure, zero learning.

This script asks: does clustered variation favour that cheap static method over
online RL, and under what conditions does each win?

Generator
---------
For each archetype a and each cluster k:
    c[a][k] = PROTO[a] + CLUSTER_SPREAD * unit_random_direction
A player draws a cluster uniformly and then
    w = c[a][k] + Normal(0, WITHIN_SIGMA),  WITHIN_SIGMA small (0.15)
Cluster centres are FIXED per (seed, config) and the population is generated ONCE so
every policy faces the identical players.

Policies compared
-----------------
  GlobalBest          - one pooled bandit for everyone (baseline for all lift figures)
  ArchetypeOnly       - the 6-option dropdown (frozen, uses declared archetype prototype)
  SubArchOracle       - the 6*K-option dropdown, cluster KNOWN (frozen, no learning)   <- key
  SubArchLearned      - 6*K-option dropdown, cluster INFERRED from the first WARMUP
                        decision points then frozen (the realistic production version)
  Thompson+persona    - the full per-player RL layer
  Oracle              - knows w exactly (ceiling)

Everything else (ARMS, PROTO, engage_probs, run, Player, the policy classes) is reused
verbatim from spike_core.py by exec'ing its prelude.

Outputs: a text results table CSVs and 4 PNGs, written to results/.
"""

import os
import sys
import time
import itertools
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "results")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------------------
# 1. Reuse the existing simulation machinery
# ---------------------------------------------------------------------------
_prelude = open(os.path.join(HERE, "spike_core.py")).read()
exec(_prelude)  # defines FEATURES D ARCHETYPES ARCH_NAMES PROTO unit ARMS arm_names
                # N_ARMS REWARD_SCALE IND_SIGMA Player engage_probs make_population
                # RandomPolicy GlobalBestPolicy ArchetypeOnlyPolicy ThompsonPersonaPolicy
                # OraclePolicy run moving_avg

print("reused from spike_core.py:", N_ARMS, "arms,", D, "dims,", len(ARCH_NAMES), "archetypes")

# ---------------------------------------------------------------------------
# 2. Clustered player generator
# ---------------------------------------------------------------------------
WITHIN_SIGMA_DEFAULT = 0.15   # small on purpose: that is what makes it CLUSTERED


def make_cluster_centres(K, spread, rng):
    """centres[arch] -> (K, D) array. PROTO + spread * unit random direction."""
    centres = {}
    for a in ARCH_NAMES:
        rows = []
        for _ in range(K):
            u = rng.normal(size=D)
            u = u / np.linalg.norm(u)
            rows.append(PROTO[a] + spread * u)
        centres[a] = np.vstack(rows)
    return centres


class ClusteredPlayer(Player):
    """Player whose w0 comes from a sub-archetype cluster centre, not from PROTO."""

    def __init__(self, archetype, centre, cluster_id, rng, within_sigma):
        # deliberately do NOT call Player.__init__ (it would resample from PROTO)
        self.declared = archetype
        self.cluster_id = int(cluster_id)
        self.cluster_centre = np.asarray(centre, dtype=float)
        self.w0 = self.cluster_centre + rng.normal(0, within_sigma, D)
        self.drift_to = None
        self.drift_start = None
        self.drift_len = 120
        self.w1 = None


def make_clustered_population(n, centres, rng, within_sigma=WITHIN_SIGMA_DEFAULT):
    """Round-robin archetypes (same as make_population), uniform cluster choice."""
    players = []
    for i in range(n):
        a = ARCH_NAMES[i % len(ARCH_NAMES)]
        K = centres[a].shape[0]
        k = int(rng.integers(K))
        players.append(ClusteredPlayer(a, centres[a][k], k, rng, within_sigma))
    return players


# ---------------------------------------------------------------------------
# 3. New policies
# ---------------------------------------------------------------------------
class SubArchetypeOraclePolicy:
    """The 6*K-option character-select screen, with the player picking correctly.

    Frozen: knows which CLUSTER the player is in and serves that cluster centre's best
    arm forever. Zero learning, zero infrastructure beyond a bigger menu.

    `run()` only hands new_player() the declared archetype string, so we walk the
    population in order (run() calls new_player exactly once per player, in order) and
    read the cluster centre off the player object. reset() must be called before each
    run; the archetype assertion catches any desync.
    """

    name = "SubArchOracle (6*K dropdown)"

    def __init__(self, rng, players):
        self.rng = rng
        self.players = players
        self.i = 0

    def reset(self):
        self.i = 0

    def new_player(self, arch):
        pl = self.players[self.i]
        assert pl.declared == arch, "population/policy desync in SubArchetypeOraclePolicy"
        self.i += 1
        return {"w": pl.cluster_centre.copy()}

    def select(self, st, t, truth):
        return int(np.argmax(ARMS @ st["w"]))

    def update(self, st, a, r):
        pass

    def w_hat(self, st):
        return st["w"]


class SubArchetypeLearnedPolicy:
    """Same 6*K menu, but the cluster is INFERRED rather than known.

    For the first `warmup` decision points behave like ThompsonPersonaPolicy (per-player
    Bayesian linear regression + Thompson sampling, archetype prior). At t == warmup,
    project the fitted w_hat onto the archetype's known catalogue of K cluster centres
    (nearest centre by cosine similarity, which is what matters for argmax(ARMS @ w))
    and FREEZE on that centre. No learning after that.

    This only uses information a production system would actually have: the catalogue of
    sub-archetypes it authored, plus the player's own early behaviour.
    """

    def __init__(self, rng, centres, warmup=20, prior_strength=4.0, lam=1.0, noise=0.5,
                 label=None, audit=None):
        self.rng = rng
        self.centres = centres
        self.warmup = warmup
        self.prior_strength = prior_strength
        self.lam = lam
        self.noise = noise
        self.name = label or f"SubArchLearned (inferred, warmup={warmup})"
        # audit, if given, collects (player_index, inferred_cluster_id) so we can measure
        # how often the inferred sub-archetype is the player's true one.
        self.audit = audit
        self._i = 0

    def new_player(self, arch):
        A = self.lam * np.eye(D) + self.prior_strength * np.eye(D)
        b = self.prior_strength * PROTO[arch].copy()
        st = {"A": A, "b": b, "arch": arch, "frozen": None, "n": 0, "idx": self._i}
        self._i += 1
        return st

    def _freeze(self, st):
        wh = np.linalg.solve(st["A"], st["b"])
        C = self.centres[st["arch"]]
        nwh = np.linalg.norm(wh)
        k = 0
        if nwh >= 1e-12:
            sims = (C @ wh) / (np.linalg.norm(C, axis=1) * nwh)
            k = int(np.argmax(sims))
        st["frozen"] = C[k].copy()
        if self.audit is not None:
            self.audit.append((st["idx"], k))

    def select(self, st, t, truth):
        if st["frozen"] is not None:
            return int(np.argmax(ARMS @ st["frozen"]))
        Ainv = np.linalg.inv(st["A"])
        mu = Ainv @ st["b"]
        L = np.linalg.cholesky(self.noise ** 2 * Ainv + 1e-9 * np.eye(D))
        w = mu + L @ self.rng.standard_normal(D)
        return int(np.argmax(ARMS @ w))

    def update(self, st, a, r):
        if st["frozen"] is not None:
            return
        x = ARMS[a]
        st["A"] += np.outer(x, x)
        st["b"] += (2.0 * r - 1.0) * x
        st["n"] += 1
        if st["n"] >= self.warmup:
            self._freeze(st)

    def w_hat(self, st):
        if st["frozen"] is not None:
            return st["frozen"]
        return np.linalg.solve(st["A"], st["b"])


# ---------------------------------------------------------------------------
# 4. Population diagnostics (cluster separation + total within-archetype variance)
# ---------------------------------------------------------------------------
def population_stats(players):
    """Mean within-cluster distance, mean between-centre distance, total within-arch var."""
    within_d, between_d, tot_var = [], [], []
    for a in ARCH_NAMES:
        grp = [p for p in players if p.declared == a]
        W = np.vstack([p.w0 for p in grp])
        # total within-archetype variance = trace of covariance = E||w - mean||^2
        tot_var.append(float(((W - W.mean(axis=0)) ** 2).sum(axis=1).mean()))
        ks = np.array([p.cluster_id for p in grp])
        for k in np.unique(ks):
            X = W[ks == k]
            if len(X) >= 2:
                dd = np.linalg.norm(X[:, None, :] - X[None, :, :], axis=-1)
                iu = np.triu_indices(len(X), 1)
                within_d.append(float(dd[iu].mean()))
        # between-cluster distance uses the true centres of this archetype
        C = np.vstack([grp[int(np.where(ks == k)[0][0])].cluster_centre for k in np.unique(ks)])
        if len(C) >= 2:
            dd = np.linalg.norm(C[:, None, :] - C[None, :, :], axis=-1)
            iu = np.triu_indices(len(C), 1)
            between_d.append(float(dd[iu].mean()))
    return {
        "within_cluster_dist": float(np.mean(within_d)) if within_d else float("nan"),
        "between_centre_dist": float(np.mean(between_d)) if between_d else float("nan"),
        "total_within_arch_var": float(np.mean(tot_var)),
        "equiv_gaussian_sigma": float(np.sqrt(np.mean(tot_var) / D)),
    }


def gaussian_population_stats(players):
    """Same variance measure for a plain Gaussian population (no cluster ids)."""
    tot_var = []
    for a in ARCH_NAMES:
        W = np.vstack([p.w0 for p in players if p.declared == a])
        tot_var.append(float(((W - W.mean(axis=0)) ** 2).sum(axis=1).mean()))
    return {"total_within_arch_var": float(np.mean(tot_var)),
            "equiv_gaussian_sigma": float(np.sqrt(np.mean(tot_var) / D))}


# ---------------------------------------------------------------------------
# 5. One trial = one (K, spread, T, seed): generate population once, run all policies
# ---------------------------------------------------------------------------
GB = "GlobalBest (no personalisation)"
AO = "Archetype only (no learning)"
SO = "SubArchOracle (6*K dropdown)"
SL = "SubArchLearned (inferred)"
TP = "Thompson+persona"
OR = "Oracle (knows the player)"

N_PLAYERS = 180   # 30 per archetype
WARMUP = 20


def run_trial(K, spread, T, seed, within_sigma=WITHIN_SIGMA_DEFAULT, n=N_PLAYERS):
    """Clustered condition. Returns (mean engagement per policy, population stats)."""
    centres = make_cluster_centres(K, spread, np.random.default_rng(5000 + seed))
    pop = make_clustered_population(n, centres, np.random.default_rng(100 + seed), within_sigma)

    policies = [
        GlobalBestPolicy(np.random.default_rng(200 + seed)),
        ArchetypeOnlyPolicy(np.random.default_rng(201 + seed)),
        SubArchetypeOraclePolicy(np.random.default_rng(202 + seed), pop),
        SubArchetypeLearnedPolicy(np.random.default_rng(203 + seed), centres,
                                  warmup=WARMUP, label=SL),
        ThompsonPersonaPolicy(np.random.default_rng(204 + seed), use_prior=True),
        OraclePolicy(np.random.default_rng(205 + seed)),
    ]
    out = {}
    for P in policies:
        if hasattr(P, "reset"):
            P.reset()
        # identical reward-noise stream for every policy in this trial
        out[P.name] = float(run(P, pop, T, np.random.default_rng(300 + seed))["rewards"].mean())
    return out, population_stats(pop)


def run_gaussian_trial(sigma, T, seed, n=N_PLAYERS):
    """Matched-variance Gaussian control: w = PROTO + N(0, sigma). No cluster structure,
    so SubArchOracle/SubArchLearned do not exist here."""
    global IND_SIGMA
    saved, IND_SIGMA = IND_SIGMA, sigma
    try:
        pop = make_population(n, np.random.default_rng(100 + seed))
        out = {}
        for P in [GlobalBestPolicy(np.random.default_rng(200 + seed)),
                  ArchetypeOnlyPolicy(np.random.default_rng(201 + seed)),
                  ThompsonPersonaPolicy(np.random.default_rng(204 + seed), use_prior=True),
                  OraclePolicy(np.random.default_rng(205 + seed))]:
            out[P.name] = float(run(P, pop, T, np.random.default_rng(300 + seed))["rewards"].mean())
        return out, gaussian_population_stats(pop)
    finally:
        IND_SIGMA = saved


# Every trial is a pure function of its arguments (all RNGs are seeded inside), so trials
# can run in worker processes in any order without changing a single number.
WORKERS = int(os.environ.get("SWEEP_WORKERS", max(1, (os.cpu_count() or 2) - 4)))
_pool = None


def pmap(fn, jobs):
    """fn(*job) for every job, in order, across worker processes."""
    return list(_pool.map(fn, *zip(*jobs)))


def lifts(agg):
    """% lift over GlobalBest for each policy present."""
    gb = agg[GB]
    return {k: 100 * (v - gb) / gb for k, v in agg.items()}


def inference_accuracy(K, spread, T, seed, warmup=WARMUP, n=N_PLAYERS):
    """How often does SubArchLearned freeze onto the player's TRUE sub-archetype?

    This is the mechanism behind the K effect: with more sub-archetypes the menu is
    finer, so a wrong guess is likelier and each wrong guess is also cheaper to make.
    """
    centres = make_cluster_centres(K, spread, np.random.default_rng(5000 + seed))
    pop = make_clustered_population(n, centres, np.random.default_rng(100 + seed))
    audit = []
    P = SubArchetypeLearnedPolicy(np.random.default_rng(203 + seed), centres,
                                  warmup=warmup, label=SL, audit=audit)
    run(P, pop, T, np.random.default_rng(300 + seed))
    hits = sum(1 for idx, k in audit if pop[idx].cluster_id == k)
    return hits / max(len(audit), 1), len(audit)


def inference_diagnostic():
    print("\n" + "=" * 78)
    print("DIAGNOSTIC - can the cluster be INFERRED? (SubArchLearned, warmup=%d, T=400)" % WARMUP)
    print("fraction of players frozen onto their TRUE sub-archetype; chance = 1/K")
    print("=" * 78)
    print(f"{'K':>3} {'spread':>7} {'accuracy':>9} {'chance':>7}")
    rows = []
    res = iter(pmap(inference_accuracy, list(itertools.product(
        [2, 3, 5], [0.6, 1.2, 2.0, 3.0], [400], range(3)))))
    for K in [2, 3, 5]:
        for spread in [0.6, 1.2, 2.0, 3.0]:
            accs = [next(res)[0] for s in range(3)]
            a = float(np.mean(accs))
            print(f"{K:>3} {spread:>7.1f} {a:>9.2f} {1.0/K:>7.2f}")
            rows.append(dict(K=K, spread=spread, accuracy=a, chance=1.0 / K))
    return pd.DataFrame(rows)


def warmup_trial(K, spread, wu, seed):
    centres = make_cluster_centres(K, spread, np.random.default_rng(5000 + seed))
    pop = make_clustered_population(180, centres, np.random.default_rng(100 + seed))
    audit = []
    PL = SubArchetypeLearnedPolicy(np.random.default_rng(203 + seed), centres,
                                   warmup=wu, label=SL, audit=audit)
    gb = run(GlobalBestPolicy(np.random.default_rng(200 + seed)), pop, 400,
             np.random.default_rng(300 + seed))["rewards"].mean()
    le = run(PL, pop, 400, np.random.default_rng(300 + seed))["rewards"].mean()
    tp = run(ThompsonPersonaPolicy(np.random.default_rng(204 + seed),
                                   use_prior=True), pop, 400,
             np.random.default_rng(300 + seed))["rewards"].mean()
    acc = sum(1 for i, k in audit if pop[i].cluster_id == k) / len(audit)
    return acc, gb, le, tp


def warmup_sensitivity():
    """Is the inferred-cluster policy just starved of data at warmup=20?

    Longer warmup buys a better cluster guess but pays more exploration cost, and it
    also makes the policy strictly more bandit-like. If accuracy stays near chance even
    at warmup=100, the bottleneck is identifiability, not budget.
    """
    print("\n" + "=" * 78)
    print("DIAGNOSTIC - warmup sensitivity for the inferred sub-archetype (T=400)")
    print("=" * 78)
    print(f"{'K':>3} {'spread':>7} {'warmup':>7} {'accuracy':>9} {'chance':>7} "
          f"{'6K-learned lift':>16} {'bandit lift':>12} {'bandit-learned %':>17}")
    rows = []
    res = iter(pmap(warmup_trial, list(itertools.product(
        [2, 3], [1.2, 3.0], [20, 50, 100], range(3)))))
    for K in [2, 3]:
        for spread in [1.2, 3.0]:
            for wu in [20, 50, 100]:
                accs, bvl, ll, bl = [], [], [], []
                for seed in range(3):
                    acc, gb, le, tp = next(res)
                    accs.append(acc)
                    ll.append(100 * (le - gb) / gb)
                    bl.append(100 * (tp - gb) / gb)
                    bvl.append(100 * (tp - le) / le)
                print(f"{K:>3} {spread:>7.1f} {wu:>7} {np.mean(accs):>9.2f} {1.0/K:>7.2f} "
                      f"{np.mean(ll):>16.2f} {np.mean(bl):>12.2f} {np.mean(bvl):>17.2f}")
                rows.append(dict(K=K, spread=spread, warmup=wu, accuracy=float(np.mean(accs)),
                                 learned_lift=float(np.mean(ll)), bandit_lift=float(np.mean(bl)),
                                 bandit_minus_learned=float(np.mean(bvl)),
                                 bandit_minus_learned_sd=float(np.std(bvl))))
    return pd.DataFrame(rows)


# ---------------------------------------------------------------------------
# 6. Sanity checks
# ---------------------------------------------------------------------------
def sanity_checks():
    print("\n" + "=" * 78)
    print("SANITY CHECK A - are the clusters actually clusters?")
    print("=" * 78)
    print(f"{'K':>3} {'spread':>7} {'within-clu dist':>16} {'between-centre dist':>21} "
          f"{'ratio':>7} {'tot var':>8} {'sigma_eq':>9}")
    rows = []
    for K in [1, 2, 3, 5]:
        for spread in [0.0, 0.3, 0.6, 1.2, 2.0, 3.0]:
            centres = make_cluster_centres(K, spread, np.random.default_rng(5000))
            pop = make_clustered_population(600, centres, np.random.default_rng(1))
            s = population_stats(pop)
            ratio = (s["between_centre_dist"] / s["within_cluster_dist"]
                     if s["within_cluster_dist"] > 0 else float("nan"))
            print(f"{K:>3} {spread:>7.2f} {s['within_cluster_dist']:>16.3f} "
                  f"{s['between_centre_dist']:>21.3f} {ratio:>7.2f} "
                  f"{s['total_within_arch_var']:>8.3f} {s['equiv_gaussian_sigma']:>9.3f}")
            rows.append(dict(K=K, spread=spread, **s, ratio=ratio))
    print("\nInterpretation: ratio >> 1 means real clusters (points much closer to their")
    print("own centre than centres are to each other). ratio near 1 means diffuse.")

    print("\n" + "=" * 78)
    print("SANITY CHECK B - degenerate control: K=1, spread=0 must reproduce Gaussian")
    print("=" * 78)
    print("K=1/spread=0 makes w = PROTO + N(0, WITHIN_SIGMA), which IS the existing")
    print("generator at IND_SIGMA = WITHIN_SIGMA. Engagement should agree to noise.")
    for sig in [0.15, 0.50]:
        for T in [100, 400]:
            cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(3)]
            ga = [run_gaussian_trial(sig, T, s)[0] for s in range(3)]
            cla = {k: float(np.mean([c[k] for c in cl])) for k in cl[0]}
            gaa = {k: float(np.mean([g[k] for g in ga])) for k in ga[0]}
            print(f"\n  sigma={sig}  T={T}")
            for k in [GB, AO, TP, OR]:
                d = cla[k] - gaa[k]
                flag = "OK" if abs(d) < 0.012 else "**DIFFERS**"
                print(f"    {k:34s} clustered={cla[k]:.4f} gaussian={gaa[k]:.4f} "
                      f"diff={d:+.4f}  {flag}")
    return pd.DataFrame(rows)


# ---------------------------------------------------------------------------
# 7. Main sweep
# ---------------------------------------------------------------------------
KS = [1, 2, 3, 5]
# The spread grid must reach far enough that total within-archetype variance covers the
# regime where the bandit is ALREADY known to beat the 6-option dropdown under Gaussian
# variation (IND_SIGMA >= ~0.5). With WITHIN_SIGMA=0.15 the equivalent sigma is
#   sigma_eq = sqrt((spread^2 * (K-1)/K + D*WITHIN_SIGMA^2) / D)
# so spread must go to ~3 to reach sigma_eq ~0.9. A grid stopping at 1.0 only probes
# sigma_eq <= 0.37, i.e. entirely inside the region where static already wins - that
# would make the comparison untestable rather than decisive.
SPREADS = [0.3, 0.6, 1.2, 2.0, 3.0]
TS = [100, 400]
SEEDS = [0, 1, 2, 3]


def main():
    t0 = time.time()
    sanity_df = sanity_checks()

    print("\n" + "=" * 78)
    print("MAIN SWEEP - clustered variation")
    print(f"K={KS}  CLUSTER_SPREAD={SPREADS}  T={TS}  seeds={SEEDS}  "
          f"n={N_PLAYERS}  WITHIN_SIGMA={WITHIN_SIGMA_DEFAULT}")
    print("=" * 78)

    records = []
    per_seed = []
    res = iter(pmap(run_trial, list(itertools.product(KS, SPREADS, TS, SEEDS))))
    for K, spread, T in itertools.product(KS, SPREADS, TS):
        trials, stats = [], None
        for s in SEEDS:
            o, st = next(res)
            trials.append(o)
            stats = st
            per_seed.append(dict(K=K, spread=spread, T=T, seed=s,
                                 **{k: v for k, v in o.items()}))
        agg = {k: float(np.mean([t[k] for t in trials])) for k in trials[0]}
        L = lifts(agg)
        # seed-level spread of the headline contrast (bandit vs the 6*K dropdown)
        bvd = [100 * (t[TP] - t[SO]) / t[SO] for t in trials]
        bvs = [100 * (t[TP] - t[SL]) / t[SL] for t in trials]
        records.append({
            "K": K, "spread": spread, "T": T,
            "sigma_eq": stats["equiv_gaussian_sigma"],
            "tot_var": stats["total_within_arch_var"],
            "clu_ratio": stats["between_centre_dist"] / stats["within_cluster_dist"]
                         if stats["within_cluster_dist"] > 0 else np.nan,
            "lift_dropdown6": L[AO],
            "lift_subarch_oracle": L[SO],
            "lift_subarch_learned": L[SL],
            "lift_bandit": L[TP],
            "lift_oracle": L[OR],
            "bandit_vs_subarch": float(np.mean(bvd)),
            "bandit_vs_subarch_sd": float(np.std(bvd)),
            "bandit_vs_subarch_min": float(np.min(bvd)),
            "bandit_vs_subarch_max": float(np.max(bvd)),
            "bandit_vs_subarch_learned": float(np.mean(bvs)),
            "bandit_vs_subarch_learned_sd": float(np.std(bvs)),
            "winner": "bandit" if np.mean(bvd) > 0 else "6K-dropdown",
        })
        print(f"  K={K} spread={spread} T={T}  done  ({time.time()-t0:.0f}s)")

    df = pd.DataFrame(records)
    seed_df = pd.DataFrame(per_seed)

    # ---- matched-variance Gaussian control -------------------------------
    print("\n" + "=" * 78)
    print("MATCHED-VARIANCE GAUSSIAN CONTROL")
    print("For each clustered config, run a Gaussian population with the SAME measured")
    print("total within-archetype variance (sigma_eq), and compare like with like.")
    print("=" * 78)
    grows = []
    keys = sorted({(round(float(r["sigma_eq"]), 3), int(r["T"])) for _, r in df.iterrows()})
    gres = iter(pmap(run_gaussian_trial, [(sg, T, sd) for sg, T in keys for sd in SEEDS]))
    gcache = {key: [next(gres)[0] for _ in SEEDS] for key in keys}
    def gauss_trials(sig, T):
        return gcache[(round(sig, 3), T)]
    for _, r in df.iterrows():
        sig = float(r["sigma_eq"])
        trials = gauss_trials(sig, int(r["T"]))
        agg = {k: float(np.mean([t[k] for t in trials])) for k in trials[0]}
        L = lifts(agg)
        bvd = [100 * (t[TP] - t[AO]) / t[AO] for t in trials]
        grows.append({"K": int(r["K"]), "spread": float(r["spread"]), "T": int(r["T"]),
                      "sigma_eq": sig,
                      "g_lift_dropdown6": L[AO], "g_lift_bandit": L[TP],
                      "g_lift_oracle": L[OR],
                      "g_bandit_vs_dropdown6": float(np.mean(bvd)),
                      "g_bandit_vs_dropdown6_sd": float(np.std(bvd))})
    gdf = pd.DataFrame(grows)
    print(f"  matched Gaussian control done ({time.time()-t0:.0f}s)")

    merged = df.merge(gdf, on=["K", "spread", "T"], suffixes=("", "_g"))

    # ---- tables -----------------------------------------------------------
    pd.set_option("display.width", 250)
    pd.set_option("display.max_columns", 60)

    print("\n" + "=" * 78)
    print("TABLE 1 - % lift over GlobalBest (no personalisation), clustered populations")
    print("=" * 78)
    t1 = df[["K", "spread", "T", "sigma_eq", "clu_ratio", "lift_dropdown6",
             "lift_subarch_oracle", "lift_subarch_learned", "lift_bandit",
             "lift_oracle"]].copy()
    t1.columns = ["K", "spread", "T", "sigma_eq", "clu_sep",
                  "6-dropdown", "6K-dropdown", "6K-learned", "bandit", "oracle"]
    print(t1.round(2).to_string(index=False))

    print("\n" + "=" * 78)
    print("TABLE 2 - HEADLINE: bandit vs the 6*K dropdown  (positive = RL wins)")
    print(f"mean over {len(SEEDS)} seeds, with seed sd and min/max")
    print("=" * 78)
    t2 = df[["K", "spread", "T", "bandit_vs_subarch", "bandit_vs_subarch_sd",
             "bandit_vs_subarch_min", "bandit_vs_subarch_max",
             "bandit_vs_subarch_learned", "bandit_vs_subarch_learned_sd",
             "winner"]].copy()
    t2.columns = ["K", "spread", "T", "vs 6K-oracle %", "sd", "min", "max",
                  "vs 6K-learned %", "sd_l", "winner"]
    print(t2.round(2).to_string(index=False))

    print("\n" + "=" * 78)
    print("TABLE 3 - matched total within-archetype variance: clustered vs Gaussian")
    print("'bandit vs best static' = bandit lift minus the best zero-learning option")
    print("(clustered: the 6K dropdown; Gaussian: the 6 dropdown, the only static option)")
    print("=" * 78)
    t3 = merged[["K", "spread", "T", "sigma_eq", "lift_bandit", "g_lift_bandit",
                 "lift_subarch_oracle", "g_lift_dropdown6",
                 "bandit_vs_subarch", "g_bandit_vs_dropdown6",
                 "g_bandit_vs_dropdown6_sd"]].copy()
    t3.columns = ["K", "spread", "T", "sigma_eq", "bandit(clu)", "bandit(gauss)",
                  "best static(clu)", "best static(gauss)",
                  "RL-static (clu)", "RL-static (gauss)", "sd"]
    print(t3.round(2).to_string(index=False))

    df.to_csv(os.path.join(OUT, "results_clustered.csv"), index=False)
    seed_df.to_csv(os.path.join(OUT, "results_per_seed.csv"), index=False)
    merged.to_csv(os.path.join(OUT, "results_matched_variance.csv"), index=False)
    sanity_df.to_csv(os.path.join(OUT, "cluster_separation.csv"), index=False)

    acc_df = inference_diagnostic()
    acc_df.to_csv(os.path.join(OUT, "inference_accuracy.csv"), index=False)
    wu_df = warmup_sensitivity()
    wu_df.to_csv(os.path.join(OUT, "warmup_sensitivity.csv"), index=False)

    # ---- figures ----------------------------------------------------------
    make_figs(df, merged, seed_df, acc_df)

    # ---- verdict ----------------------------------------------------------
    print("\n" + "=" * 78)
    print("VERDICT")
    print("=" * 78)
    for T in TS:
        sub = df[(df["T"] == T) & (df["K"] > 1)]
        w = (sub["bandit_vs_subarch"] > 0).sum()
        print(f"T={T}: bandit beats the 6*K dropdown in {w}/{len(sub)} clustered configs "
              f"(K>=2); range {sub['bandit_vs_subarch'].min():+.1f}% .. "
              f"{sub['bandit_vs_subarch'].max():+.1f}%")
    print(f"\ntotal runtime {time.time()-t0:.0f}s")


def make_figs(df, merged, seed_df, acc_df=None):
    # ---- Fig 1: lift vs CLUSTER_SPREAD, K=3, bandit vs sub-archetype dropdown ----
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6), sharey=True)
    for ax, T in zip(axes, TS):
        sub = df[(df["K"] == 3) & (df["T"] == T)].sort_values("spread")
        ax.plot(sub["spread"], sub["lift_dropdown6"], "o--", color="tab:grey",
                label="6-option dropdown (archetype only)")
        ax.plot(sub["spread"], sub["lift_subarch_oracle"], "s-", color="tab:blue", lw=2.2,
                label="6xK dropdown, cluster known (static)")
        ax.plot(sub["spread"], sub["lift_subarch_learned"], "^-", color="tab:cyan",
                label="6xK dropdown, cluster inferred")
        ax.plot(sub["spread"], sub["lift_bandit"], "D-", color="tab:red", lw=2.2,
                label="Thompson bandit (RL layer)")
        ax.plot(sub["spread"], sub["lift_oracle"], ":", color="black",
                label="oracle (ceiling)")
        ax.set_xlabel("CLUSTER_SPREAD (how far apart sub-archetypes are)")
        ax.set_title(f"K=3 clusters per archetype, T={T}")
        ax.grid(alpha=0.3)
    axes[0].set_ylabel("% lift over GlobalBest (no personalisation)")
    axes[0].legend(fontsize=8, loc="upper left")
    fig.suptitle("Clustered variation: static sub-archetype menu vs online RL", y=1.0)
    fig.tight_layout()
    p1 = os.path.join(OUT, "fig1_lift_vs_spread.png")
    fig.savefig(p1, dpi=120, bbox_inches="tight")
    plt.close(fig)

    # ---- Fig 2: effect of K, against BOTH versions of the bigger dropdown ----
    fig, axes = plt.subplots(2, 2, figsize=(12, 8.4), sharex=True)
    cols = plt.cm.viridis(np.linspace(0, 0.85, len(SPREADS)))
    panels = [("bandit_vs_subarch", "bandit_vs_subarch_sd",
               "vs 6xK dropdown, cluster KNOWN"),
              ("bandit_vs_subarch_learned", "bandit_vs_subarch_learned_sd",
               "vs 6xK dropdown, cluster INFERRED (warmup=%d)" % WARMUP)]
    for row, (col, sdcol, lab) in enumerate(panels):
        for j, T in enumerate(TS):
            ax = axes[row][j]
            for spread, c in zip(SPREADS, cols):
                sub = df[(df["spread"] == spread) & (df["T"] == T)].sort_values("K")
                ax.errorbar(sub["K"], sub[col], yerr=sub[sdcol], marker="o", capsize=3,
                            color=c, lw=1.9, label=f"spread={spread}")
            ax.axhline(0, color="black", lw=1)
            ax.set_xticks(KS)
            ax.set_xlim(0.5, 5.5)
            ax.grid(alpha=0.3)
            ax.set_title(f"{lab}   |   T={T}", fontsize=9)
            lo, hi = ax.get_ylim()
            ax.fill_between([0.5, 5.5], lo, 0, color="tab:blue", alpha=0.06)
            ax.fill_between([0.5, 5.5], 0, hi, color="tab:red", alpha=0.06)
            ax.set_ylim(lo, hi)
            if row == 1:
                ax.set_xlabel("K (sub-archetypes per archetype)")
        axes[row][0].set_ylabel("bandit advantage (%)")
    axes[0][0].legend(fontsize=7.5, ncol=2)
    axes[0][0].text(0.7, axes[0][0].get_ylim()[1] * 0.6, "RL wins", fontsize=9, color="tab:red")
    axes[0][0].text(0.7, axes[0][0].get_ylim()[0] * 0.7, "bigger dropdown wins",
                    fontsize=9, color="tab:blue")
    fig.suptitle("Does adding more archetypes remove the need for the RL layer?\n"
                 "top: the player picks the right sub-archetype.  "
                 "bottom: the system must infer it.", y=0.99, fontsize=11)
    fig.text(0.5, -0.015,
             "bottom row uses warmup=20; warmup_sensitivity.csv shows this RL advantage "
             "largely disappears at warmup=50-100",
             ha="center", fontsize=8, color="0.35")
    fig.tight_layout()
    p2 = os.path.join(OUT, "fig2_effect_of_K.png")
    fig.savefig(p2, dpi=120, bbox_inches="tight")
    plt.close(fig)

    # ---- Fig 3: matched-variance clustered vs Gaussian ----
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6))
    for ax, T in zip(axes, TS):
        # K=1 excluded: with one cluster per archetype, spread shifts the whole group
        # (a bias) and never changes within-archetype variance, so those points all sit
        # at sigma_eq=0.149 and would draw a spurious vertical spike on a variance axis.
        sub = merged[(merged["T"] == T) & (merged["K"] >= 2)].sort_values("sigma_eq")
        ax.plot(sub["sigma_eq"], sub["g_bandit_vs_dropdown6"], "o--", color="tab:grey",
                label="GAUSSIAN population: RL - best static (6 dropdown)")
        ax.plot(sub["sigma_eq"], sub["bandit_vs_subarch"], "s-", color="tab:blue", lw=2.2,
                label="CLUSTERED population: RL - best static (6xK dropdown)")
        ax.axhline(0, color="black", lw=1)
        ax.set_xlabel("matched total within-archetype variation (equivalent sigma)")
        ax.set_title(f"T={T}")
        ax.grid(alpha=0.3)
    axes[0].set_ylabel("RL advantage over the best zero-learning option (%)")
    axes[0].legend(fontsize=8, loc="upper left")
    fig.suptitle("Matched total within-archetype variance: clustering flips the decision\n(clustered points are K=2,3,5; K=1 is a bias control and is excluded)", y=1.02, fontsize=11)
    fig.tight_layout()
    p3 = os.path.join(OUT, "fig3_matched_variance.png")
    fig.savefig(p3, dpi=120, bbox_inches="tight")
    plt.close(fig)

    paths = [p1, p2, p3]
    if acc_df is not None and len(acc_df):
        fig, ax = plt.subplots(figsize=(6.6, 4.4))
        for K, c in zip([2, 3, 5], ["tab:blue", "tab:orange", "tab:green"]):
            sub = acc_df[acc_df["K"] == K].sort_values("spread")
            ax.plot(sub["spread"], sub["accuracy"], "o-", color=c, lw=2, label=f"K={K}")
            ax.axhline(1.0 / K, ls=":", color=c, lw=1)
        ax.set_ylim(0, 1.02)
        ax.set_xlabel("CLUSTER_SPREAD")
        ax.set_ylabel("fraction assigned to the TRUE sub-archetype")
        ax.set_title("Can the sub-archetype be inferred from %d decision points?\n"
                     "(dotted lines = chance, 1/K)" % WARMUP, fontsize=10)
        ax.legend(fontsize=8)
        ax.grid(alpha=0.3)
        fig.tight_layout()
        p4 = os.path.join(OUT, "fig4_inference_accuracy.png")
        fig.savefig(p4, dpi=120, bbox_inches="tight")
        plt.close(fig)
        paths.append(p4)
    print("\nfigures written:")
    for p in paths:
        print("  ", p)


if __name__ == "__main__":
    with ProcessPoolExecutor(WORKERS) as _pool:
        main()
