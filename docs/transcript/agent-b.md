# Agent B: clustered variation

Emails, a personal name, a private file name and local paths have been removed. Hidden reasoning, system prompts and skill text are not included.

---

### User · 2026-09-10 11:33 UTC

You are running a decisive experiment for a game-design research spike. Write and RUN code, and report only numbers you actually produced. Do not report success without execution output.

## Environment (absolute paths, use exactly)

- Python with numpy/pandas/matplotlib: `<scratch>/venv/bin/python`
- Existing simulation code you should REUSE: `<scratch>/run_spike.py`
- Your working dir (create it): `<scratch>/agentB/`

Write ALL your files into your agentB dir. Do NOT modify `run_spike.py`, `gen_nb.py`, or `~/rl-play/persona_bandit_spike.ipynb` — another agent is editing those concurrently.

To reuse the existing machinery, exec the prelude of run_spike.py (everything before the string `## Experiment 1`), which defines the globals and classes described below. Pattern that works:
```python
import matplotlib; matplotlib.use("Agg")
src = open("/private/.../scratchpad/run_spike.py").read()
exec(src.split("## Experiment 1")[0].replace('import matplotlib; matplotlib.use("Agg")',''))
```

## What the existing simulation does

Players have a hidden 7-dim linear preference vector `w`. Engagement on content arm `a` is `Bernoulli(sigmoid(1.5 * w·a))`. There are 13 content arms (`ARMS`, 13x7, unit-normalised, `arm_names`). Six archetypes (`ARCHETYPES`/`PROTO`, dict name -> 7-vector; `ARCH_NAMES`).

Currently a player is generated as `w = PROTO[archetype] + Normal(0, IND_SIGMA)` — **Gaussian variation around a prototype.**

Available policies (all share the interface `new_player(archetype)`, `select(state, t, true_w)`, `update(state, arm_idx, reward01)`, `w_hat(state)`):
- `RandomPolicy(rng)`
- `GlobalBestPolicy(rng)` — one pooled non-contextual bandit for the whole population (the "no personalisation" baseline)
- `ArchetypeOnlyPolicy(rng)` — frozen archetype prototype, never learns. This is "a dropdown on the character-select screen": 6 archetypes -> 6 fixed content configs, zero infrastructure.
- `ThompsonPersonaPolicy(rng, use_prior=True, discount=1.0, label=None)` — per-player Bayesian linear regression + Thompson sampling. The full RL layer.
- `OraclePolicy(rng)` — knows `w` exactly. Ceiling.

Runner: `run(policy, players, T, rng, track_w=False)` -> dict with `rewards` (n x T 0/1), `regrets`, `choices`, `cos`, `arch`.

Player class: `Player(archetype, rng, drift_to=None, drift_start=None, drift_len=120)` with `.w_at(t)` and `.declared`. You will need your OWN player generator — see below.

## Established result so far (Gaussian variation)

Whether the RL layer beats the free dropdown depends entirely on `IND_SIGMA`:
- IND_SIGMA = 0.25: dropdown +25.9% vs no-personalisation, bandit +24.5% -> **dropdown wins** (bandit is 1.1% WORSE)
- IND_SIGMA = 1.00: dropdown +26.4%, bandit +35.8% -> **bandit wins** (+7.4% over dropdown)
- Crossover at IND_SIGMA ≈ 0.50 (T=400) / ≈ 0.75 (T=100)

## THE QUESTION YOU ARE ANSWERING

Gaussian noise around a prototype is probably the wrong model of real people. Real within-archetype variation is more likely **clustered**: there aren't infinitely many slightly-different Knights, there are maybe two or three *kinds* of Knight (say, a reckless one and a defensive one).

This matters enormously, because under clustered variation there is a **cheap alternative to per-player RL that does not exist under Gaussian variation: just offer more archetypes.** If variation is 3 discrete clusters per archetype, then an 18-option character-select screen is a static, zero-infrastructure system that could capture most of the benefit the bandit fights for.

So: **does clustered variation favour the cheap static method over online RL?**

## Experiment design (follow this)

Replace the player generator. For each archetype, define `K` sub-archetype cluster centres, generated as `PROTO[arch] + CLUSTER_SPREAD * unit_random_direction`. A player picks a cluster (uniformly) and gets `w = cluster_centre + Normal(0, WITHIN_CLUSTER_SIGMA)` where WITHIN_CLUSTER_SIGMA is SMALL (e.g. 0.15) — that is what makes it clustered rather than diffuse. Cluster centres must be FIXED across policies within a comparison so all policies face the identical population (generate the population once, run every policy on it).

Compare these policies:
1. `GlobalBestPolicy` — no personalisation (baseline for all lift figures)
2. `ArchetypeOnlyPolicy` — the 6-option dropdown (uses the player's DECLARED archetype prototype)
3. **`SubArchetypeOraclePolicy`** — YOU MUST WRITE THIS. A frozen policy that knows which CLUSTER the player belongs to and uses that cluster's centre as its fixed `w`. This is the "6*K-option dropdown" — a bigger character-select screen, still zero learning. This is the key comparison and the whole point of the experiment. Implement it like ArchetypeOnlyPolicy but seeded with the cluster centre; you will need to attach the cluster id to each player and have `new_player` receive it (simplest: keep a dict mapping player index -> cluster centre, and instantiate a fresh policy object per player, or extend the player objects and pass through — your choice, just make it correct).
4. **`SubArchetypeLearnedPolicy`** — optional but valuable if time permits: same as 3 but the cluster must be INFERRED from early play rather than known (e.g. after 20 decision points, assign the player to the nearest cluster centre by fitted w_hat, then freeze). This is the realistic version of 3, since in production you would not know the cluster for free.
5. `ThompsonPersonaPolicy(use_prior=True)` — the full RL layer
6. `OraclePolicy` — ceiling

Sweep at minimum:
- `K` (clusters per archetype) in [2, 3, 5]
- `CLUSTER_SPREAD` in [0.3, 0.6, 1.0] — how far apart the sub-archetypes are
- `T` in [100, 400]
- Use >= 3 random seeds per configuration and average; report variability (std or min/max across seeds) so I can tell whether differences are real.
- Population >= 120 players. Keep total runtime reasonable (under ~10 minutes); reduce seeds or population if needed and say what you reduced.

Headline metric for every configuration: **% lift over GlobalBest** for each policy, and explicitly **bandit vs sub-archetype-dropdown** (positive = RL wins).

## Sanity checks you must run

- Verify your clustered generator actually produces clusters: report the mean within-cluster distance vs mean between-cluster distance. If they are similar, your clusters are not clusters and the experiment is meaningless.
- Include a degenerate control: `K=1` should approximately reproduce the existing Gaussian result at the equivalent total variance. If it does not, something is wrong — investigate and say so.
- Report total variance of `w` within each archetype for your clustered populations, so results can be compared fairly against the Gaussian runs at matched total variance. **This matters: a comparison at unmatched variance is not a fair comparison, and the honest version of this experiment matches total within-archetype variance between the Gaussian and clustered conditions.** Do this matching if you can.

## Deliverables

1. A runnable script in your agentB dir (well commented) that reproduces everything.
2. 2-3 matplotlib PNGs saved into your agentB dir: at minimum (i) lift vs CLUSTER_SPREAD showing bandit and sub-archetype-dropdown as separate lines, (ii) something showing the effect of K.
3. A results table printed as text.

## Report back — be concise and lead with the answer

State plainly: **does clustered variation favour the cheap static method (more archetypes) over online RL, and under what conditions does each win?** Give the numbers that support it, including seed variability. Give the file paths of your script and PNGs. Report any place your results were ambiguous, noisy, or contradicted the expectation — do NOT smooth over inconvenient results, and do not overclaim from noisy differences. If a sanity check failed, say so prominently.

---

### Claude · 2026-09-10 11:33 UTC

I'll start by reading the existing simulation code to understand what I'm reusing.

<details><summary>Tool: Read</summary>

```json
{
 "file_path": "<scratch>/run_spike.py"
}
```

</details>

<details><summary>Output</summary>

```
1	import matplotlib; matplotlib.use("Agg")
2	
3	import numpy as np
4	import pandas as pd
5	import matplotlib.pyplot as plt
6	
7	RNG = np.random.default_rng(7)
8	
9	plt.rcParams["figure.figsize"] = (9.5, 4.5)
10	plt.rcParams["axes.grid"] = True
11	plt.rcParams["grid.alpha"] = 0.3
12	plt.rcParams["figure.dpi"] = 110
13	
14	def moving_avg(x, k=25):
15	    if k <= 1:
16	        return x
17	    c = np.cumsum(np.insert(x, 0, 0.0))
18	    out = (c[k:] - c[:-k]) / k
19	    return np.concatenate([np.full(k - 1, np.nan), out])
20	
21	print("ready")
22	
23	FEATURES = ["threat", "restore", "lore", "social", "explore", "pace", "decay"]
24	D = len(FEATURES)
25	
26	# Archetype prototypes: the "verb" of each lens expressed as content preference.
27	ARCHETYPES = {
28	    "Knight":    [ 0.9, -0.2, -0.3,  0.0, -0.2,  0.8,  0.0],
29	    "Healer":    [-0.6,  0.9,  0.6,  0.1,  0.2, -0.5,  0.7],
30	    "Trickster": [-0.1, -0.1,  0.2,  0.9,  0.3,  0.2, -0.1],
31	    "Scholar":   [-0.4,  0.1,  0.9,  0.1,  0.8, -0.6,  0.0],
32	    "Rebel":     [ 0.5, -0.2,  0.3,  0.4,  0.6,  0.5, -0.2],
33	    "Builder":   [-0.5,  0.7,  0.3,  0.3,  0.1, -0.7,  0.5],
34	}
35	ARCH_NAMES = list(ARCHETYPES)
36	PROTO = {k: np.array(v, dtype=float) for k, v in ARCHETYPES.items()}
37	
38	def unit(v):
39	    v = np.asarray(v, dtype=float)
40	    n = np.linalg.norm(v)
41	    return v / n if n > 1e-12 else v
42	
43	arm_names, arm_vecs = [], []
44	
45	for name in ARCH_NAMES:                      # 6 archetype-pure configs
46	    arm_names.append("pure:" + name)
47	    arm_vecs.append(unit(PROTO[name]))
48	
49	BLENDS = [("Knight", "Rebel"), ("Healer", "Builder"), ("Scholar", "Healer"),
50	          ("Trickster", "Rebel"), ("Knight", "Builder"), ("Scholar", "Trickster")]
51	for a, b in BLENDS:                          # 6 hybrid configs
52	    arm_names.append("blend:" + a + "+" + b)
53	    arm_vecs.append(unit(0.5 * PROTO[a] + 0.5 * PROTO[b]))
54	
55	# The population-optimal single arm. Makes the "no personalisation" baseline strong.
56	arm_names.append("crowd_pleaser")
57	arm_vecs.append(unit(np.mean([PROTO[k] for k in ARCH_NAMES], axis=0)))
58	
59	ARMS = np.vstack(arm_vecs)
60	N_ARMS = len(arm_names)
61	
62	print("content menu:", N_ARMS, "arms x", D, "generation parameters")
63	pd.DataFrame(np.round(ARMS, 2), index=arm_names, columns=FEATURES)
64	
65	REWARD_SCALE = 1.5     # steepness of engagement response
66	IND_SIGMA    = 0.25    # within-archetype individual variation
67	
68	class Player:
69	    def __init__(self, archetype, rng, drift_to=None, drift_start=None, drift_len=120):
70	        self.declared   = archetype
71	        self.w0         = PROTO[archetype] + rng.normal(0, IND_SIGMA, D)
72	        self.drift_to   = drift_to
73	        self.drift_start = drift_start
74	        self.drift_len  = drift_len
75	        self.w1 = (PROTO[drift_to] + rng.normal(0, IND_SIGMA, D)) if drift_to else None
76	
77	    def w_at(self, t):
78	        if self.w1 is None or t < self.drift_start:
79	            return self.w0
80	        frac = min(1.0, (t - self.drift_start) / self.drift_len)
81	        return (1 - frac) * self.w0 + frac * self.w1
82	
83	def engage_probs(w):
84	    return 1.0 / (1.0 + np.exp(-REWARD_SCALE * (ARMS @ w)))
85	
86	def make_population(n, rng, drift=False, drift_start=200, drift_len=120):
87	    players = []
88	    for i in range(n):
89	        a = ARCH_NAMES[i % len(ARCH_NAMES)]
90	        if drift:
91	            others = [x for x in ARCH_NAMES if x != a]
92	            b = others[int(rng.integers(len(others)))]
93	            players.append(Player(a, rng, drift_to=b, drift_start=drift_start, drift_len=drift_len))
94	        else:
95	            players.append(Player(a, rng))
96	    return players
97	
98	# Sanity check: how separable are the archetypes at all?
99	best = {k: arm_names[int(np.argmax(ARMS @ PROTO[k]))] for k in ARCH_NAMES}
100	pd.DataFrame({"best arm for a pure prototype": best})
101	
102	class RandomPolicy:
103	    name = "Random"
104	    def __init__(self, rng): self.rng = rng
105	    def new_player(self, arch): return {}
106	    def select(self, st, t, truth): return int(self.rng.integers(N_ARMS))
107	    def update(self, st, a, r): pass
108	    def w_hat(self, st): return None
109	
110	
111	class GlobalBestPolicy:
112	    # One non-contextual Beta-Thompson bandit shared by the whole population.
113	    name = "GlobalBest (no personalisation)"
114	    def __init__(self, rng):
115	        self.rng = rng
116	        self.alpha = np.ones(N_ARMS)
117	        self.beta  = np.ones(N_ARMS)
118	    def new_player(self, arch): return {}
119	    def select(self, st, t, truth):
120	        return int(np.argmax(self.rng.beta(self.alpha, self.beta)))
121	    def update(self, st, a, r):
122	        self.alpha[a] += r
123	        self.beta[a]  += (1 - r)
124	    def w_hat(self, st): return None
125	
126	
127	class ArchetypeOnlyPolicy:
128	    # Prior only, frozen. Never updates. 6 archetypes -> 6 content configs, forever.
129	    name = "Archetype only (no learning)"
130	    def __init__(self, rng): self.rng = rng
131	    def new_player(self, arch): return {"w": PROTO[arch].copy()}
132	    def select(self, st, t, truth): return int(np.argmax(ARMS @ st["w"]))
133	    def update(self, st, a, r): pass
134	    def w_hat(self, st): return st["w"]
135	
136	
137	class ThompsonPersonaPolicy:
138	    # Per-player Bayesian linear regression. The posterior mean IS the persona vector.
139	    def __init__(self, rng, use_prior=True, prior_strength=4.0, lam=1.0,
140	                 noise=0.5, discount=1.0, label=None):
141	        self.rng = rng
142	        self.use_prior = use_prior
143	        self.prior_strength = prior_strength
144	        self.lam = lam
145	        self.noise = noise
146	        self.discount = discount
147	        self.name = label or ("Thompson+persona" if use_prior else "Thompson (cold start)")
148	
149	    def new_player(self, arch):
150	        A = self.lam * np.eye(D)
151	        b = np.zeros(D)
152	        if self.use_prior:
153	            A += self.prior_strength * np.eye(D)
154	            b += self.prior_strength * PROTO[arch]
155	        return {"A": A, "b": b}
156	
157	    def select(self, st, t, truth):
158	        Ainv = np.linalg.inv(st["A"])
159	        mu = Ainv @ st["b"]
160	        cov = self.noise ** 2 * Ainv
161	        L = np.linalg.cholesky(cov + 1e-9 * np.eye(D))
162	        w = mu + L @ self.rng.standard_normal(D)
163	        return int(np.argmax(ARMS @ w))
164	
165	    def update(self, st, a, r):
166	        if self.discount < 1.0:                      # forgetting, so drift is trackable
167	            st["A"] *= self.discount
168	            st["b"] *= self.discount
169	            st["A"] += (1 - self.discount) * self.lam * np.eye(D)
170	        x  = ARMS[a]
171	        rc = 2.0 * r - 1.0                           # centre 0/1 -> -1/+1
172	        st["A"] += np.outer(x, x)
173	        st["b"] += rc * x
174	
175	    def w_hat(self, st): return np.linalg.solve(st["A"], st["b"])
176	
177	
178	class OraclePolicy:
179	    name = "Oracle (knows the player)"
180	    def __init__(self, rng): self.rng = rng
181	    def new_player(self, arch): return {}
182	    def select(self, st, t, truth): return int(np.argmax(ARMS @ truth))
183	    def update(self, st, a, r): pass
184	    def w_hat(self, st): return None
185	
186	print("policies defined")
187	
188	def run(policy, players, T, rng, track_w=False):
189	    n = len(players)
190	    rewards = np.zeros((n, T))
191	    regrets = np.zeros((n, T))
192	    choices = np.zeros((n, T), dtype=int)
193	    cosims  = np.full((n, T), np.nan)
194	
195	    for i, pl in enumerate(players):
196	        st = policy.new_player(pl.declared)
197	        for t in range(T):
198	            w     = pl.w_at(t)
199	            probs = engage_probs(w)
200	            a     = policy.select(st, t, w)
201	            r     = 1 if rng.random() < probs[a] else 0
202	            policy.update(st, a, r)
203	
204	            rewards[i, t] = r
205	            regrets[i, t] = probs.max() - probs[a]
206	            choices[i, t] = a
207	
208	            if track_w:
209	                wh = policy.w_hat(st)
210	                if wh is not None:
211	                    den = np.linalg.norm(wh) * np.linalg.norm(w)
212	                    if den > 1e-12:
213	                        cosims[i, t] = float(np.dot(wh, w) / den)
214	
215	    return {"name": policy.name, "rewards": rewards, "regrets": regrets,
216	            "choices": choices, "cos": cosims,
217	            "arch": np.array([p.declared for p in players])}
218	
219	N_PLAYERS = 180     # 30 per archetype
220	T_STEPS   = 400     # decision points per player
221	print(f"{N_PLAYERS} players x {T_STEPS} steps")
222	
223	rng1 = np.random.default_rng(11)
224	pop1 = make_population(N_PLAYERS, rng1)
225	
226	policies1 = [
227	    RandomPolicy(np.random.default_rng(1)),
228	    GlobalBestPolicy(np.random.default_rng(2)),
229	    ArchetypeOnlyPolicy(np.random.default_rng(3)),
230	    ThompsonPersonaPolicy(np.random.default_rng(4), use_prior=True),
231	    OraclePolicy(np.random.default_rng(5)),
232	]
233	
234	res1 = {}
235	for p in policies1:
236	    res1[p.name] = run(p, pop1, T_STEPS, np.random.default_rng(99), track_w=True)
237	    m = res1[p.name]["rewards"].mean()
238	    print(f"{p.name:34s} mean engagement = {m:.3f}")
239	
240	plt.figure()
241	for name, r in res1.items():
242	    plt.plot(moving_avg(r["rewards"].mean(axis=0), 25), label=name, lw=1.8)
243	plt.xlabel("decision point")
244	plt.ylabel("engagement rate (25-step moving avg)")
245	plt.title("Experiment 1 - engagement over time")
246	plt.legend(fontsize=8, loc="lower right")
247	plt.tight_layout(); plt.show()
248	
249	plt.figure()
250	for name, r in res1.items():
251	    if name.startswith("Oracle"):
252	        continue
253	    plt.plot(np.cumsum(r["regrets"].mean(axis=0)), label=name, lw=1.8)
254	plt.xlabel("decision point")
255	plt.ylabel("cumulative regret vs oracle")
256	plt.title("Experiment 1 - cumulative regret (lower is better)")
257	plt.legend(fontsize=8, loc="upper left")
258	plt.tight_layout(); plt.show()
259	
260	# Headline numbers. "% of oracle headroom captured" is the fair way to score:
261	# it measures how much of the AVAILABLE improvement over no-personalisation was actually taken.
262	base = res1["GlobalBest (no personalisation)"]["rewards"].mean()
263	orac = res1["Oracle (knows the player)"]["rewards"].mean()
264	
265	rows = []
266	for name, r in res1.items():
267	    m = r["rewards"].mean()
268	    rows.append({
269	        "policy": name,
270	        "engagement": round(m, 4),
271	        "lift vs GlobalBest": f"{100 * (m - base) / base:+.1f}%",
272	        "% of oracle headroom": ("-" if orac <= base else f"{100 * (m - base) / (orac - base):.1f}%"),
273	        "total regret": round(r["regrets"].mean(axis=0).sum(), 1),
274	    })
275	pd.DataFrame(rows).set_index("policy")
276	
277	rng2 = np.random.default_rng(21)
278	pop2 = make_population(N_PLAYERS, rng2)
279	
280	warm = ThompsonPersonaPolicy(np.random.default_rng(6), use_prior=True,
281	                             label="with archetype prior")
282	cold = ThompsonPersonaPolicy(np.random.default_rng(7), use_prior=False,
283	                             label="cold start (no prior)")
284	
285	res2 = {p.name: run(p, pop2, T_STEPS, np.random.default_rng(98), track_w=True)
286	        for p in (warm, cold)}
287	
288	plt.figure()
289	for name, r in res2.items():
290	    plt.plot(np.nanmean(r["cos"], axis=0), label=name, lw=1.8)
291	plt.axhline(0.9, ls="--", c="grey", lw=1)
292	plt.text(2, 0.905, "0.9 - persona essentially recovered", fontsize=8, color="grey")
293	plt.xlabel("decision point")
294	plt.ylabel("cosine(estimated persona, true persona)")
295	plt.title("Experiment 2 - persona recovery")
296	plt.ylim(-0.1, 1.05)
297	plt.legend(fontsize=8, loc="lower right")
298	plt.tight_layout(); plt.show()
299	
300	plt.figure()
301	gb = moving_avg(res1["GlobalBest (no personalisation)"]["rewards"].mean(axis=0), 25)
302	for name, r in res2.items():
303	    plt.plot(moving_avg(r["rewards"].mean(axis=0), 25), label=name, lw=1.8)
304	plt.plot(gb, label="GlobalBest (no personalisation)", lw=1.5, ls="--", c="grey")
305	plt.xlabel("decision point")
306	plt.ylabel("engagement rate (25-step moving avg)")
307	plt.title("Experiment 2 - cold-start cost")
308	plt.legend(fontsize=8, loc="lower right")
309	plt.tight_layout(); plt.show()
310	
311	# Cold-start cost, measured where it actually bites: the opening minutes.
312	gb_raw = res1["GlobalBest (no personalisation)"]["rewards"]
313	print("engagement in the FIRST 50 decision points")
314	print(f"  {'GlobalBest (no personalisation)':30s} {gb_raw[:, :50].mean():.3f}")
315	for name, r in res2.items():
316	    print(f"  {name:30s} {r['rewards'][:, :50].mean():.3f}")
317	
318	print("\nengagement over the WHOLE run")
319	for name, r in res2.items():
320	    print(f"  {name:30s} {r['rewards'].mean():.3f}")
321	
322	print("\nfinal persona recovery (cosine)")
323	for name, r in res2.items():
324	    print(f"  {name:30s} {np.nanmean(r['cos'][:, -20:]):.3f}")
325	
326	rng3 = np.random.default_rng(31)
327	pop3 = make_population(N_PLAYERS, rng3, drift=True, drift_start=200, drift_len=120)
328	
329	variants = [
330	    ThompsonPersonaPolicy(np.random.default_rng(8), discount=1.00, label="no forgetting (gamma=1.0)"),
331	    ThompsonPersonaPolicy(np.random.default_rng(9), discount=0.99, label="forgetting (gamma=0.99)"),
332	    ThompsonPersonaPolicy(np.random.default_rng(10), discount=0.97, label="fast forgetting (gamma=0.97)"),
333	]
334	res3 = {p.name: run(p, pop3, T_STEPS, np.random.default_rng(97), track_w=True) for p in variants}
335	
336	plt.figure()
337	for name, r in res3.items():
338	    plt.plot(np.nanmean(r["cos"], axis=0), label=name, lw=1.8)
339	plt.axvspan(200, 320, color="orange", alpha=0.12)
340	plt.text(205, 0.15, "drift window", fontsize=8, color="darkorange")
341	plt.xlabel("decision point")
342	plt.ylabel("cosine(estimated persona, CURRENT true persona)")
343	plt.title("Experiment 3 - tracking a drifting player")
344	plt.ylim(-0.1, 1.05)
345	plt.legend(fontsize=8, loc="lower left")
346	plt.tight_layout(); plt.show()
347	
348	rows = []
349	for name, r in res3.items():
350	    pre  = np.nanmean(r["cos"][:, 180:200])     # just before drift
351	    post = np.nanmean(r["cos"][:, -20:])        # well after drift completes
352	    rows.append({"variant": name,
353	                 "recovery before drift": round(float(pre), 3),
354	                 "recovery after drift":  round(float(post), 3),
355	                 "recovered": "yes" if post > 0.85 else ("partial" if post > 0.6 else "NO"),
356	                 "engagement": round(r["rewards"].mean(), 4)})
357	pd.DataFrame(rows).set_index("variant")
358	
359	def arm_distributions(res, from_frac=0.5):
360	    T = res["choices"].shape[1]
361	    lo = int(T * from_frac)
362	    out = {}
363	    for a in ARCH_NAMES:
364	        sel = res["choices"][res["arch"] == a, lo:].ravel()
365	        counts = np.bincount(sel, minlength=N_ARMS).astype(float)
366	        out[a] = counts / max(counts.sum(), 1.0)
367	    return out
368	
369	def js_divergence(p, q):
370	    m = 0.5 * (p + q)
371	    def kl(x, y):
372	        mask = x > 0
373	        return float(np.sum(x[mask] * np.log2(x[mask] / y[mask])))
374	    return 0.5 * kl(p, m) + 0.5 * kl(q, m)
375	
376	def js_matrix(dists):
377	    M = np.zeros((len(ARCH_NAMES), len(ARCH_NAMES)))
378	    for i, a in enumerate(ARCH_NAMES):
379	        for j, b in enumerate(ARCH_NAMES):
380	            M[i, j] = js_divergence(dists[a], dists[b])
381	    return M
382	
383	def mean_pairwise(M):
384	    iu = np.triu_indices_from(M, k=1)
385	    return float(M[iu].mean())
386	
387	diff_scores = {}
388	for name, r in res1.items():
389	    diff_scores[name] = mean_pairwise(js_matrix(arm_distributions(r)))
390	
391	for k, v in sorted(diff_scores.items(), key=lambda kv: kv[1]):
392	    print(f"{k:34s} mean pairwise JS = {v:.3f}")
393	
394	M = js_matrix(arm_distributions(res1["Thompson+persona"]))
395	
396	plt.figure(figsize=(6.2, 5.2))
397	im = plt.imshow(M, cmap="viridis", vmin=0, vmax=1)
398	plt.colorbar(im, label="Jensen-Shannon divergence")
399	plt.xticks(range(len(ARCH_NAMES)), ARCH_NAMES, rotation=45, ha="right")
400	plt.yticks(range(len(ARCH_NAMES)), ARCH_NAMES)
401	for i in range(len(ARCH_NAMES)):
402	    for j in range(len(ARCH_NAMES)):
403	        plt.text(j, i, f"{M[i, j]:.2f}", ha="center", va="center",
404	                 color="white" if M[i, j] < 0.6 else "black", fontsize=7.5)
405	plt.title("Content divergence between archetypes\n(Thompson+persona)")
406	plt.grid(False)
407	plt.tight_layout(); plt.show()
408	
409	# Concretely: what content does each archetype actually get served?
410	dists = arm_distributions(res1["Thompson+persona"])
411	rows = []
412	for a in ARCH_NAMES:
413	    top = np.argsort(dists[a])[::-1][:3]
414	    rows.append({"archetype": a,
415	                 "#1": f"{arm_names[top[0]]} ({dists[a][top[0]]:.0%})",
416	                 "#2": f"{arm_names[top[1]]} ({dists[a][top[1]]:.0%})",
417	                 "#3": f"{arm_names[top[2]]} ({dists[a][top[2]]:.0%})"})
418	pd.DataFrame(rows).set_index("archetype")
419	
420	def sweep_trial(sigma, T, n=120, seed=0):
421	    global IND_SIGMA
422	    saved, IND_SIGMA = IND_SIGMA, sigma
423	    try:
424	        pop = make_population(n, np.random.default_rng(100 + seed))
425	        out = {}
426	        for P in [GlobalBestPolicy(np.random.default_rng(200 + seed)),
427	                  ArchetypeOnlyPolicy(np.random.default_rng(201 + seed)),
428	                  ThompsonPersonaPolicy(np.random.default_rng(202 + seed), use_prior=True),
429	                  OraclePolicy(np.random.default_rng(203 + seed))]:
430	            out[P.name] = run(P, pop, T, np.random.default_rng(300 + seed))["rewards"].mean()
431	        return out
432	    finally:
433	        IND_SIGMA = saved
434	
435	SIGMAS = [0.1, 0.25, 0.5, 0.75, 1.0, 1.5]
436	N_SEEDS = 3
437	sweep_rows = []
438	for sigma in SIGMAS:
439	    for T in [100, 400]:
440	        trials = [sweep_trial(sigma, T, seed=s) for s in range(N_SEEDS)]
441	        agg = {k: float(np.mean([t[k] for t in trials])) for k in trials[0]}
442	        gb  = agg["GlobalBest (no personalisation)"]
443	        ao  = agg["Archetype only (no learning)"]
444	        tp  = agg["Thompson+persona"]
445	        orc = agg["Oracle (knows the player)"]
446	        sweep_rows.append({
447	            "IND_SIGMA": sigma, "T": T,
448	            "dropdown lift":     100 * (ao - gb) / gb,
449	            "bandit lift":       100 * (tp - gb) / gb,
450	            "bandit - dropdown": 100 * (tp - ao) / ao,
451	            "oracle lift":       100 * (orc - gb) / gb,
452	            "winner": "bandit" if tp > ao else "dropdown",
453	        })
454	
455	sweep = pd.DataFrame(sweep_rows)
456	sweep.round(2)
457	
458	plt.figure()
459	for T, ls in [(100, "--"), (400, "-")]:
460	    sub = sweep[sweep["T"] == T]
461	    plt.plot(sub["IND_SIGMA"], sub["bandit - dropdown"], ls, marker="o",
462	             label=f"T={T} decision points", lw=1.8)
463	plt.axhline(0, c="black", lw=1)
464	plt.fill_between([0.05, 1.6], -5, 0, color="tab:red",  alpha=0.07)
465	plt.fill_between([0.05, 1.6],  0, 25, color="tab:green", alpha=0.07)
466	plt.text(0.12, -3.2, "dropdown wins - do not build the RL layer", fontsize=8, color="tab:red")
467	plt.text(0.12, 20,   "bandit wins - RL layer earns its keep",     fontsize=8, color="tab:green")
468	plt.xlim(0.05, 1.6)
469	plt.xlabel("IND_SIGMA  (how much two players of the same archetype differ)")
470	plt.ylabel("bandit advantage over frozen dropdown (%)")
471	plt.title("Experiment 5 - the crossover: when does online learning pay for itself?")
472	plt.legend(fontsize=8, loc="upper left")
473	plt.tight_layout(); plt.show()
474	
475	# Locate the crossover precisely: the smallest IND_SIGMA at which the bandit overtakes the dropdown.
476	for T in [100, 400]:
477	    sub = sweep[sweep["T"] == T].sort_values("IND_SIGMA")
478	    win = sub[sub["bandit - dropdown"] > 0]
479	    where = f"{win['IND_SIGMA'].iloc[0]:.2f}" if len(win) else "never in swept range"
480	    print(f"T={T:3d}: bandit overtakes dropdown at IND_SIGMA = {where}")
481	
482	print()
483	print("Read this as: unless two players who both picked the same archetype genuinely differ")
484	print("by roughly this much, the character-select dropdown is the better engineering decision.")
485	
486	gb_eng   = res1["GlobalBest (no personalisation)"]["rewards"].mean()
487	tp_eng   = res1["Thompson+persona"]["rewards"].mean()
488	or_eng   = res1["Oracle (knows the player)"]["rewards"].mean()
489	ao_eng   = res1["Archetype only (no learning)"]["rewards"].mean()
490	
491	lift     = 100 * (tp_eng - gb_eng) / gb_eng
492	headroom = 100 * (tp_eng - gb_eng) / (or_eng - gb_eng)
493	recov    = float(np.nanmean(res2["with archetype prior"]["cos"][:, -20:]))
494	js_tp    = diff_scores["Thompson+persona"]
495	js_or    = diff_scores["Oracle (knows the player)"]
496	js_ratio = 100 * js_tp / js_or if js_or > 0 else 0.0
497	
498	def verdict(v, go, marg):
499	    return "GO" if v > go else ("MARGINAL" if v > marg else "NO")
500	
501	print("=" * 62)
502	print("SPIKE VERDICT")
503	print("=" * 62)
504	print(f"1. lift over one-size-fits-all      {lift:6.1f}%      {verdict(lift, 8, 3)}")
505	print(f"2. oracle headroom captured         {headroom:6.1f}%      {verdict(headroom, 60, 30)}")
506	print(f"3. persona recovery (cosine)        {recov:6.3f}       {verdict(recov, 0.90, 0.75)}")
507	print(f"4. differentiation vs oracle        {js_ratio:6.1f}%      {verdict(js_ratio, 70, 40)}")
508	print("-" * 62)
509	print(f"   reference: archetype-only lift   {100*(ao_eng-gb_eng)/gb_eng:6.1f}%")
510	print(f"   reference: oracle lift (ceiling) {100*(or_eng-gb_eng)/gb_eng:6.1f}%")
511	print("=" * 62)
512	delta = 100 * (tp_eng - ao_eng) / ao_eng
513	print()
514	print("THE DECISION THAT ACTUALLY MATTERS")
515	print(f"  bandit vs frozen dropdown:        {delta:+6.2f}%")
516	if delta <= 0:
517	    print("  -> The dropdown wins at this IND_SIGMA. Do not build the RL layer yet.")
518	    print("     Run Experiment 5 to find the crossover, then decide whether real")
519	    print("     players plausibly sit above it.")
520	else:
521	    print("  -> The bandit earns its keep at this IND_SIGMA.")
522	print("=" * 62)
```

</details>

<details><summary>Ran: command</summary>

```bash
ls -la <scratch>/ && <scratch>/venv/bin/python -c "import numpy, pandas, matplotlib; print('ok')"
```

</details>

<details><summary>Output</summary>

```
total 256
drwx------@ 14 user  wheel    448 Sep 10 17:02 .
drwx------@  4 user  wheel    128 Sep 10 16:48 ..
drwxr-xr-x@  2 user  wheel     64 Sep 10 17:02 agentA
drwxr-xr-x@  9 user  wheel    288 Sep 10 16:57 figs_s10
-rw-r--r--@  1 user  wheel  20442 Sep 10 16:54 final_check.py
-rw-r--r--@  1 user  wheel  33829 Sep 10 16:54 gen_nb.py
-rw-r--r--@  1 user  wheel   1816 Sep 10 16:58 identifiability.py
-rw-r--r--@  1 user  wheel   6514 Sep 10 16:53 patch.py
-rw-r--r--@  1 user  wheel   4601 Sep 10 16:54 patch2.py
-rw-r--r--@  1 user  wheel   1579 Sep 10 16:59 perdir.py
-rw-r--r--@  1 user  wheel  20806 Sep 10 16:56 run_s10.py
-rw-r--r--@  1 user  wheel  20442 Sep 10 16:53 run_spike.py
-rw-r--r--@  1 user  wheel   1490 Sep 10 16:51 sweep.py
drwxr-xr-x@  8 user  wheel    256 Sep 10 16:50 venv
ok
```

</details>

Now I'll write the experiment script.

<details><summary>Ran: command</summary>

```bash
mkdir -p <scratch>/agentB && echo ok
```

</details>

<details><summary>Output</summary>

```
ok
```

</details>

<details><summary>Tool: Write</summary>

```json
{
 "file_path": "<scratch>/agentB/clustered_variation.py",
 "content": "\"\"\"\nClustered within-archetype variation: does \"just add more archetypes\" beat the RL layer?\n\nBackground\n----------\nThe existing spike (run_spike.py) models a player's hidden preference vector as\n    w = PROTO[archetype] + Normal(0, IND_SIGMA)\ni.e. DIFFUSE Gaussian variation around a prototype. Under that model the only way to\ncapture within-archetype variation is to learn per player (the bandit), because there\nis no finite menu of \"kinds of Knight\" to enumerate.\n\nReal people are probably CLUSTERED: there are maybe 2-3 kinds of Knight, not a\ncontinuum. If that is true, a cheap static alternative exists that has no analogue in\nthe Gaussian world: offer 6*K options on the character-select screen instead of 6.\nZero infrastructure, zero learning.\n\nThis script asks: does clustered variation favour that cheap static method over\nonline RL, and under what conditions does each win?\n\nGenerator\n---------\nFor each archetype a and each cluster k:\n    c[a][k] = PROTO[a] + CLUSTER_SPREAD * unit_random_direction\nA player draws a cluster uniformly and then\n    w = c[a][k] + Normal(0, WITHIN_SIGMA),  WITHIN_SIGMA small (0.15)\nCluster centres are FIXED per (seed, config) and the population is generated ONCE so\nevery policy faces the identical players.\n\nPolicies compared\n-----------------\n  GlobalBest          - one pooled bandit for everyone (baseline for all lift figures)\n  ArchetypeOnly       - the 6-option dropdown (frozen, uses declared archetype prototype)\n  SubArchOracle       - the 6*K-option dropdown, cluster KNOWN (frozen, no learning)   <- key\n  SubArchLearned      - 6*K-option dropdown, cluster INFERRED from the first WARMUP\n                        decision points then frozen (the realistic production version)\n  Thompson+persona    - the full per-player RL layer\n  Oracle              - knows w exactly (ceiling)\n\nEverything else (ARMS, PROTO, engage_probs, run, Player, the policy classes) is reused\nverbatim from run_spike.py by exec'ing its prelude.\n\nOutputs: a text results table plus 3 PNGs in this directory.\n\"\"\"\n\nimport os\nimport sys\nimport time\nimport itertools\nimport numpy as np\nimport pandas as pd\nimport matplotlib\nmatplotlib.use(\"Agg\")\nimport matplotlib.pyplot as plt\n\nHERE = os.path.dirname(os.path.abspath(__file__))\nSPIKE = \"<scratch>/run_spike.py\"\n\n# ---------------------------------------------------------------------------\n# 1. Reuse the existing simulation machinery (prelude only, before Experiment 1)\n# ---------------------------------------------------------------------------\n_src = open(SPIKE).read()\n_prelude = _src.split(\"## Experiment 1\")[0].replace('import matplotlib; matplotlib.use(\"Agg\")', \"\")\nexec(_prelude)  # defines FEATURES D ARCHETYPES ARCH_NAMES PROTO unit ARMS arm_names\n                # N_ARMS REWARD_SCALE IND_SIGMA Player engage_probs make_population\n                # RandomPolicy GlobalBestPolicy ArchetypeOnlyPolicy ThompsonPersonaPolicy\n                # OraclePolicy run moving_avg\n\nprint(\"reused from run_spike.py:\", N_ARMS, \"arms,\", D, \"dims,\", len(ARCH_NAMES), \"archetypes\")\n\n# ---------------------------------------------------------------------------\n# 2. Clustered player generator\n# ---------------------------------------------------------------------------\nWITHIN_SIGMA_DEFAULT = 0.15   # small on purpose: that is what makes it CLUSTERED\n\n\ndef make_cluster_centres(K, spread, rng):\n    \"\"\"centres[arch] -> (K, D) array. PROTO + spread * unit random direction.\"\"\"\n    centres = {}\n    for a in ARCH_NAMES:\n        rows = []\n        for _ in range(K):\n            u = rng.normal(size=D)\n            u = u / np.linalg.norm(u)\n            rows.append(PROTO[a] + spread * u)\n        centres[a] = np.vstack(rows)\n    return centres\n\n\nclass ClusteredPlayer(Player):\n    \"\"\"Player whose w0 comes from a sub-archetype cluster centre, not from PROTO.\"\"\"\n\n    def __init__(self, archetype, centre, cluster_id, rng, within_sigma):\n        # deliberately do NOT call Player.__init__ (it would resample from PROTO)\n        self.declared = archetype\n        self.cluster_id = int(cluster_id)\n        self.cluster_centre = np.asarray(centre, dtype=float)\n        self.w0 = self.cluster_centre + rng.normal(0, within_sigma, D)\n        self.drift_to = None\n        self.drift_start = None\n        self.drift_len = 120\n        self.w1 = None\n\n\ndef make_clustered_population(n, centres, rng, within_sigma=WITHIN_SIGMA_DEFAULT):\n    \"\"\"Round-robin archetypes (same as make_population), uniform cluster choice.\"\"\"\n    players = []\n    for i in range(n):\n        a = ARCH_NAMES[i % len(ARCH_NAMES)]\n        K = centres[a].shape[0]\n        k = int(rng.integers(K))\n        players.append(ClusteredPlayer(a, centres[a][k], k, rng, within_sigma))\n    return players\n\n\n# ---------------------------------------------------------------------------\n# 3. New policies\n# ---------------------------------------------------------------------------\nclass SubArchetypeOraclePolicy:\n    \"\"\"The 6*K-option character-select screen, with the player picking correctly.\n\n    Frozen: knows which CLUSTER the player is in and serves that cluster centre's best\n    arm forever. Zero learning, zero infrastructure beyond a bigger menu.\n\n    `run()` only hands new_player() the declared archetype string, so we walk the\n    population in order (run() calls new_player exactly once per player, in order) and\n    read the cluster centre off the player object. reset() must be called before each\n    run; the archetype assertion catches any desync.\n    \"\"\"\n\n    name = \"SubArchOracle (6*K dropdown)\"\n\n    def __init__(self, rng, players):\n        self.rng = rng\n        self.players = players\n        self.i = 0\n\n    def reset(self):\n        self.i = 0\n\n    def new_player(self, arch):\n        pl = self.players[self.i]\n        assert pl.declared == arch, \"population/policy desync in SubArchetypeOraclePolicy\"\n        self.i += 1\n        return {\"w\": pl.cluster_centre.copy()}\n\n    def select(self, st, t, truth):\n        return int(np.argmax(ARMS @ st[\"w\"]))\n\n    def update(self, st, a, r):\n        pass\n\n    def w_hat(self, st):\n        return st[\"w\"]\n\n\nclass SubArchetypeLearnedPolicy:\n    \"\"\"Same 6*K menu, but the cluster is INFERRED rather than known.\n\n    For the first `warmup` decision points behave like ThompsonPersonaPolicy (per-player\n    Bayesian linear regression + Thompson sampling, archetype prior). At t == warmup,\n    project the fitted w_hat onto the archetype's known catalogue of K cluster centres\n    (nearest centre by cosine similarity, which is what matters for argmax(ARMS @ w))\n    and FREEZE on that centre. No learning after that.\n\n    This only uses information a production system would actually have: the catalogue of\n    sub-archetypes it authored, plus the player's own early behaviour.\n    \"\"\"\n\n    def __init__(self, rng, centres, warmup=20, prior_strength=4.0, lam=1.0, noise=0.5,\n                 label=None):\n        self.rng = rng\n        self.centres = centres\n        self.warmup = warmup\n        self.prior_strength = prior_strength\n        self.lam = lam\n        self.noise = noise\n        self.name = label or f\"SubArchLearned (inferred, warmup={warmup})\"\n\n    def new_player(self, arch):\n        A = self.lam * np.eye(D) + self.prior_strength * np.eye(D)\n        b = self.prior_strength * PROTO[arch].copy()\n        return {\"A\": A, \"b\": b, \"arch\": arch, \"frozen\": None, \"n\": 0}\n\n    def _freeze(self, st):\n        wh = np.linalg.solve(st[\"A\"], st[\"b\"])\n        C = self.centres[st[\"arch\"]]\n        nwh = np.linalg.norm(wh)\n        if nwh < 1e-12:\n            st[\"frozen\"] = C[0].copy()\n            return\n        sims = (C @ wh) / (np.linalg.norm(C, axis=1) * nwh)\n        st[\"frozen\"] = C[int(np.argmax(sims))].copy()\n\n    def select(self, st, t, truth):\n        if st[\"frozen\"] is not None:\n            return int(np.argmax(ARMS @ st[\"frozen\"]))\n        Ainv = np.linalg.inv(st[\"A\"])\n        mu = Ainv @ st[\"b\"]\n        L = np.linalg.cholesky(self.noise ** 2 * Ainv + 1e-9 * np.eye(D))\n        w = mu + L @ self.rng.standard_normal(D)\n        return int(np.argmax(ARMS @ w))\n\n    def update(self, st, a, r):\n        if st[\"frozen\"] is not None:\n            return\n        x = ARMS[a]\n        st[\"A\"] += np.outer(x, x)\n        st[\"b\"] += (2.0 * r - 1.0) * x\n        st[\"n\"] += 1\n        if st[\"n\"] >= self.warmup:\n            self._freeze(st)\n\n    def w_hat(self, st):\n        if st[\"frozen\"] is not None:\n            return st[\"frozen\"]\n        return np.linalg.solve(st[\"A\"], st[\"b\"])\n\n\n# ---------------------------------------------------------------------------\n# 4. Population diagnostics (cluster separation + total within-archetype variance)\n# ---------------------------------------------------------------------------\ndef population_stats(players):\n    \"\"\"Mean within-cluster distance, mean between-centre distance, total within-arch var.\"\"\"\n    within_d, between_d, tot_var = [], [], []\n    for a in ARCH_NAMES:\n        grp = [p for p in players if p.declared == a]\n        W = np.vstack([p.w0 for p in grp])\n        # total within-archetype variance = trace of covariance = E||w - mean||^2\n        tot_var.append(float(((W - W.mean(axis=0)) ** 2).sum(axis=1).mean()))\n        ks = np.array([p.cluster_id for p in grp])\n        for k in np.unique(ks):\n            X = W[ks == k]\n            if len(X) >= 2:\n                dd = np.linalg.norm(X[:, None, :] - X[None, :, :], axis=-1)\n                iu = np.triu_indices(len(X), 1)\n                within_d.append(float(dd[iu].mean()))\n        # between-cluster distance uses the true centres of this archetype\n        C = np.vstack([grp[int(np.where(ks == k)[0][0])].cluster_centre for k in np.unique(ks)])\n        if len(C) >= 2:\n            dd = np.linalg.norm(C[:, None, :] - C[None, :, :], axis=-1)\n            iu = np.triu_indices(len(C), 1)\n            between_d.append(float(dd[iu].mean()))\n    return {\n        \"within_cluster_dist\": float(np.mean(within_d)) if within_d else float(\"nan\"),\n        \"between_centre_dist\": float(np.mean(between_d)) if between_d else float(\"nan\"),\n        \"total_within_arch_var\": float(np.mean(tot_var)),\n        \"equiv_gaussian_sigma\": float(np.sqrt(np.mean(tot_var) / D)),\n    }\n\n\ndef gaussian_population_stats(players):\n    \"\"\"Same variance measure for a plain Gaussian population (no cluster ids).\"\"\"\n    tot_var = []\n    for a in ARCH_NAMES:\n        W = np.vstack([p.w0 for p in players if p.declared == a])\n        tot_var.append(float(((W - W.mean(axis=0)) ** 2).sum(axis=1).mean()))\n    return {\"total_within_arch_var\": float(np.mean(tot_var)),\n            \"equiv_gaussian_sigma\": float(np.sqrt(np.mean(tot_var) / D))}\n\n\n# ---------------------------------------------------------------------------\n# 5. One trial = one (K, spread, T, seed): generate population once, run all policies\n# ---------------------------------------------------------------------------\nGB = \"GlobalBest (no personalisation)\"\nAO = \"Archetype only (no learning)\"\nSO = \"SubArchOracle (6*K dropdown)\"\nSL = \"SubArchLearned (inferred)\"\nTP = \"Thompson+persona\"\nOR = \"Oracle (knows the player)\"\n\nN_PLAYERS = 120\nWARMUP = 20\n\n\ndef run_trial(K, spread, T, seed, within_sigma=WITHIN_SIGMA_DEFAULT, n=N_PLAYERS):\n    \"\"\"Clustered condition. Returns (mean engagement per policy, population stats).\"\"\"\n    centres = make_cluster_centres(K, spread, np.random.default_rng(5000 + seed))\n    pop = make_clustered_population(n, centres, np.random.default_rng(100 + seed), within_sigma)\n\n    policies = [\n        GlobalBestPolicy(np.random.default_rng(200 + seed)),\n        ArchetypeOnlyPolicy(np.random.default_rng(201 + seed)),\n        SubArchetypeOraclePolicy(np.random.default_rng(202 + seed), pop),\n        SubArchetypeLearnedPolicy(np.random.default_rng(203 + seed), centres,\n                                  warmup=WARMUP, label=SL),\n        ThompsonPersonaPolicy(np.random.default_rng(204 + seed), use_prior=True),\n        OraclePolicy(np.random.default_rng(205 + seed)),\n    ]\n    out = {}\n    for P in policies:\n        if hasattr(P, \"reset\"):\n            P.reset()\n        # identical reward-noise stream for every policy in this trial\n        out[P.name] = float(run(P, pop, T, np.random.default_rng(300 + seed))[\"rewards\"].mean())\n    return out, population_stats(pop)\n\n\ndef run_gaussian_trial(sigma, T, seed, n=N_PLAYERS):\n    \"\"\"Matched-variance Gaussian control: w = PROTO + N(0, sigma). No cluster structure,\n    so SubArchOracle/SubArchLearned do not exist here.\"\"\"\n    global IND_SIGMA\n    saved, IND_SIGMA = IND_SIGMA, sigma\n    try:\n        pop = make_population(n, np.random.default_rng(100 + seed))\n        out = {}\n        for P in [GlobalBestPolicy(np.random.default_rng(200 + seed)),\n                  ArchetypeOnlyPolicy(np.random.default_rng(201 + seed)),\n                  ThompsonPersonaPolicy(np.random.default_rng(204 + seed), use_prior=True),\n                  OraclePolicy(np.random.default_rng(205 + seed))]:\n            out[P.name] = float(run(P, pop, T, np.random.default_rng(300 + seed))[\"rewards\"].mean())\n        return out, gaussian_population_stats(pop)\n    finally:\n        IND_SIGMA = saved\n\n\ndef lifts(agg):\n    \"\"\"% lift over GlobalBest for each policy present.\"\"\"\n    gb = agg[GB]\n    return {k: 100 * (v - gb) / gb for k, v in agg.items()}\n\n\n# ---------------------------------------------------------------------------\n# 6. Sanity checks\n# ---------------------------------------------------------------------------\ndef sanity_checks():\n    print(\"\\n\" + \"=\" * 78)\n    print(\"SANITY CHECK A - are the clusters actually clusters?\")\n    print(\"=\" * 78)\n    print(f\"{'K':>3} {'spread':>7} {'within-clu dist':>16} {'between-centre dist':>21} \"\n          f\"{'ratio':>7} {'tot var':>8} {'sigma_eq':>9}\")\n    rows = []\n    for K in [1, 2, 3, 5]:\n        for spread in [0.0, 0.3, 0.6, 1.0]:\n            centres = make_cluster_centres(K, spread, np.random.default_rng(5000))\n            pop = make_clustered_population(600, centres, np.random.default_rng(1))\n            s = population_stats(pop)\n            ratio = (s[\"between_centre_dist\"] / s[\"within_cluster_dist\"]\n                     if s[\"within_cluster_dist\"] > 0 else float(\"nan\"))\n            print(f\"{K:>3} {spread:>7.2f} {s['within_cluster_dist']:>16.3f} \"\n                  f\"{s['between_centre_dist']:>21.3f} {ratio:>7.2f} \"\n                  f\"{s['total_within_arch_var']:>8.3f} {s['equiv_gaussian_sigma']:>9.3f}\")\n            rows.append(dict(K=K, spread=spread, **s, ratio=ratio))\n    print(\"\\nInterpretation: ratio >> 1 means real clusters (points much closer to their\")\n    print(\"own centre than centres are to each other). ratio near 1 means diffuse.\")\n\n    print(\"\\n\" + \"=\" * 78)\n    print(\"SANITY CHECK B - degenerate control: K=1, spread=0 must reproduce Gaussian\")\n    print(\"=\" * 78)\n    print(\"K=1/spread=0 makes w = PROTO + N(0, WITHIN_SIGMA), which IS the existing\")\n    print(\"generator at IND_SIGMA = WITHIN_SIGMA. Engagement should agree to noise.\")\n    for sig in [0.15, 0.25, 0.50]:\n        for T in [100, 400]:\n            cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(3)]\n            ga = [run_gaussian_trial(sig, T, s)[0] for s in range(3)]\n            cla = {k: float(np.mean([c[k] for c in cl])) for k in cl[0]}\n            gaa = {k: float(np.mean([g[k] for g in ga])) for k in ga[0]}\n            print(f\"\\n  sigma={sig}  T={T}\")\n            for k in [GB, AO, TP, OR]:\n                d = cla[k] - gaa[k]\n                flag = \"OK\" if abs(d) < 0.012 else \"**DIFFERS**\"\n                print(f\"    {k:34s} clustered={cla[k]:.4f} gaussian={gaa[k]:.4f} \"\n                      f\"diff={d:+.4f}  {flag}\")\n    return pd.DataFrame(rows)\n\n\n# ---------------------------------------------------------------------------\n# 7. Main sweep\n# ---------------------------------------------------------------------------\nKS = [1, 2, 3, 5]\nSPREADS = [0.3, 0.6, 1.0]\nTS = [100, 400]\nSEEDS = [0, 1, 2]\n\n\ndef main():\n    t0 = time.time()\n    sanity_df = sanity_checks()\n\n    print(\"\\n\" + \"=\" * 78)\n    print(\"MAIN SWEEP - clustered variation\")\n    print(f\"K={KS}  CLUSTER_SPREAD={SPREADS}  T={TS}  seeds={SEEDS}  \"\n          f\"n={N_PLAYERS}  WITHIN_SIGMA={WITHIN_SIGMA_DEFAULT}\")\n    print(\"=\" * 78)\n\n    records = []\n    per_seed = []\n    for K, spread, T in itertools.product(KS, SPREADS, TS):\n        trials, stats = [], None\n        for s in SEEDS:\n            o, st = run_trial(K, spread, T, s)\n            trials.append(o)\n            stats = st\n            per_seed.append(dict(K=K, spread=spread, T=T, seed=s,\n                                 **{k: v for k, v in o.items()}))\n        agg = {k: float(np.mean([t[k] for t in trials])) for k in trials[0]}\n        L = lifts(agg)\n        # seed-level spread of the headline contrast (bandit vs the 6*K dropdown)\n        bvd = [100 * (t[TP] - t[SO]) / t[SO] for t in trials]\n        bvs = [100 * (t[TP] - t[SL]) / t[SL] for t in trials]\n        records.append({\n            \"K\": K, \"spread\": spread, \"T\": T,\n            \"sigma_eq\": stats[\"equiv_gaussian_sigma\"],\n            \"tot_var\": stats[\"total_within_arch_var\"],\n            \"clu_ratio\": stats[\"between_centre_dist\"] / stats[\"within_cluster_dist\"]\n                         if stats[\"within_cluster_dist\"] > 0 else np.nan,\n            \"lift_dropdown6\": L[AO],\n            \"lift_subarch_oracle\": L[SO],\n            \"lift_subarch_learned\": L[SL],\n            \"lift_bandit\": L[TP],\n            \"lift_oracle\": L[OR],\n            \"bandit_vs_subarch\": float(np.mean(bvd)),\n            \"bandit_vs_subarch_sd\": float(np.std(bvd)),\n            \"bandit_vs_subarch_min\": float(np.min(bvd)),\n            \"bandit_vs_subarch_max\": float(np.max(bvd)),\n            \"bandit_vs_subarch_learned\": float(np.mean(bvs)),\n            \"bandit_vs_subarch_learned_sd\": float(np.std(bvs)),\n            \"winner\": \"bandit\" if np.mean(bvd) > 0 else \"6K-dropdown\",\n        })\n        print(f\"  K={K} spread={spread} T={T}  done  ({time.time()-t0:.0f}s)\")\n\n    df = pd.DataFrame(records)\n    seed_df = pd.DataFrame(per_seed)\n\n    # ---- matched-variance Gaussian control -------------------------------\n    print(\"\\n\" + \"=\" * 78)\n    print(\"MATCHED-VARIANCE GAUSSIAN CONTROL\")\n    print(\"For each clustered config, run a Gaussian population with the SAME measured\")\n    print(\"total within-archetype variance (sigma_eq), and compare like with like.\")\n    print(\"=\" * 78)\n    grows = []\n    for _, r in df.iterrows():\n        sig = float(r[\"sigma_eq\"])\n        trials = [run_gaussian_trial(sig, int(r[\"T\"]), s)[0] for s in SEEDS]\n        agg = {k: float(np.mean([t[k] for t in trials])) for k in trials[0]}\n        L = lifts(agg)\n        bvd = [100 * (t[TP] - t[AO]) / t[AO] for t in trials]\n        grows.append({\"K\": int(r[\"K\"]), \"spread\": float(r[\"spread\"]), \"T\": int(r[\"T\"]),\n                      \"sigma_eq\": sig,\n                      \"g_lift_dropdown6\": L[AO], \"g_lift_bandit\": L[TP],\n                      \"g_lift_oracle\": L[OR],\n                      \"g_bandit_vs_dropdown6\": float(np.mean(bvd)),\n                      \"g_bandit_vs_dropdown6_sd\": float(np.std(bvd))})\n    gdf = pd.DataFrame(grows)\n    print(f\"  matched Gaussian control done ({time.time()-t0:.0f}s)\")\n\n    merged = df.merge(gdf, on=[\"K\", \"spread\", \"T\"], suffixes=(\"\", \"_g\"))\n\n    # ---- tables -----------------------------------------------------------\n    pd.set_option(\"display.width\", 250)\n    pd.set_option(\"display.max_columns\", 60)\n\n    print(\"\\n\" + \"=\" * 78)\n    print(\"TABLE 1 - % lift over GlobalBest (no personalisation), clustered populations\")\n    print(\"=\" * 78)\n    t1 = df[[\"K\", \"spread\", \"T\", \"sigma_eq\", \"clu_ratio\", \"lift_dropdown6\",\n             \"lift_subarch_oracle\", \"lift_subarch_learned\", \"lift_bandit\",\n             \"lift_oracle\"]].copy()\n    t1.columns = [\"K\", \"spread\", \"T\", \"sigma_eq\", \"clu_sep\",\n                  \"6-dropdown\", \"6K-dropdown\", \"6K-learned\", \"bandit\", \"oracle\"]\n    print(t1.round(2).to_string(index=False))\n\n    print(\"\\n\" + \"=\" * 78)\n    print(\"TABLE 2 - HEADLINE: bandit vs the 6*K dropdown  (positive = RL wins)\")\n    print(\"mean over 3 seeds, with seed sd and min/max\")\n    print(\"=\" * 78)\n    t2 = df[[\"K\", \"spread\", \"T\", \"bandit_vs_subarch\", \"bandit_vs_subarch_sd\",\n             \"bandit_vs_subarch_min\", \"bandit_vs_subarch_max\",\n             \"bandit_vs_subarch_learned\", \"bandit_vs_subarch_learned_sd\",\n             \"winner\"]].copy()\n    t2.columns = [\"K\", \"spread\", \"T\", \"vs 6K-oracle %\", \"sd\", \"min\", \"max\",\n                  \"vs 6K-learned %\", \"sd_l\", \"winner\"]\n    print(t2.round(2).to_string(index=False))\n\n    print(\"\\n\" + \"=\" * 78)\n    print(\"TABLE 3 - matched total within-archetype variance: clustered vs Gaussian\")\n    print(\"'bandit vs best static' = bandit lift minus the best zero-learning option\")\n    print(\"(clustered: the 6K dropdown; Gaussian: the 6 dropdown, the only static option)\")\n    print(\"=\" * 78)\n    t3 = merged[[\"K\", \"spread\", \"T\", \"sigma_eq\", \"lift_bandit\", \"g_lift_bandit\",\n                 \"lift_subarch_oracle\", \"g_lift_dropdown6\",\n                 \"bandit_vs_subarch\", \"g_bandit_vs_dropdown6\",\n                 \"g_bandit_vs_dropdown6_sd\"]].copy()\n    t3.columns = [\"K\", \"spread\", \"T\", \"sigma_eq\", \"bandit(clu)\", \"bandit(gauss)\",\n                  \"best static(clu)\", \"best static(gauss)\",\n                  \"RL-static (clu)\", \"RL-static (gauss)\", \"sd\"]\n    print(t3.round(2).to_string(index=False))\n\n    df.to_csv(os.path.join(HERE, \"results_clustered.csv\"), index=False)\n    seed_df.to_csv(os.path.join(HERE, \"results_per_seed.csv\"), index=False)\n    merged.to_csv(os.path.join(HERE, \"results_matched_variance.csv\"), index=False)\n    sanity_df.to_csv(os.path.join(HERE, \"cluster_separation.csv\"), index=False)\n\n    # ---- figures ----------------------------------------------------------\n    make_figs(df, merged, seed_df)\n\n    # ---- verdict ----------------------------------------------------------\n    print(\"\\n\" + \"=\" * 78)\n    print(\"VERDICT\")\n    print(\"=\" * 78)\n    for T in TS:\n        sub = df[(df[\"T\"] == T) & (df[\"K\"] > 1)]\n        w = (sub[\"bandit_vs_subarch\"] > 0).sum()\n        print(f\"T={T}: bandit beats the 6*K dropdown in {w}/{len(sub)} clustered configs \"\n              f\"(K>=2); range {sub['bandit_vs_subarch'].min():+.1f}% .. \"\n              f\"{sub['bandit_vs_subarch'].max():+.1f}%\")\n    print(f\"\\ntotal runtime {time.time()-t0:.0f}s\")\n\n\ndef make_figs(df, merged, seed_df):\n    # ---- Fig 1: lift vs CLUSTER_SPREAD, K=3, bandit vs sub-archetype dropdown ----\n    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6), sharey=True)\n    for ax, T in zip(axes, TS):\n        sub = df[(df[\"K\"] == 3) & (df[\"T\"] == T)].sort_values(\"spread\")\n        ax.plot(sub[\"spread\"], sub[\"lift_dropdown6\"], \"o--\", color=\"tab:grey\",\n                label=\"6-option dropdown (archetype only)\")\n        ax.plot(sub[\"spread\"], sub[\"lift_subarch_oracle\"], \"s-\", color=\"tab:blue\", lw=2.2,\n                label=\"6xK dropdown, cluster known (static)\")\n        ax.plot(sub[\"spread\"], sub[\"lift_subarch_learned\"], \"^-\", color=\"tab:cyan\",\n                label=\"6xK dropdown, cluster inferred\")\n        ax.plot(sub[\"spread\"], sub[\"lift_bandit\"], \"D-\", color=\"tab:red\", lw=2.2,\n                label=\"Thompson bandit (RL layer)\")\n        ax.plot(sub[\"spread\"], sub[\"lift_oracle\"], \":\", color=\"black\",\n                label=\"oracle (ceiling)\")\n        ax.set_xlabel(\"CLUSTER_SPREAD (how far apart sub-archetypes are)\")\n        ax.set_title(f\"K=3 clusters per archetype, T={T}\")\n        ax.grid(alpha=0.3)\n    axes[0].set_ylabel(\"% lift over GlobalBest (no personalisation)\")\n    axes[0].legend(fontsize=8, loc=\"upper left\")\n    fig.suptitle(\"Clustered variation: static sub-archetype menu vs online RL\", y=1.0)\n    fig.tight_layout()\n    p1 = os.path.join(HERE, \"fig1_lift_vs_spread.png\")\n    fig.savefig(p1, dpi=120, bbox_inches=\"tight\")\n    plt.close(fig)\n\n    # ---- Fig 2: effect of K on the headline contrast ----\n    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6), sharey=True)\n    for ax, T in zip(axes, TS):\n        for spread, c in zip(SPREADS, [\"tab:green\", \"tab:orange\", \"tab:purple\"]):\n            sub = df[(df[\"spread\"] == spread) & (df[\"T\"] == T)].sort_values(\"K\")\n            ax.errorbar(sub[\"K\"], sub[\"bandit_vs_subarch\"],\n                        yerr=sub[\"bandit_vs_subarch_sd\"], marker=\"o\", capsize=3,\n                        color=c, lw=1.9, label=f\"spread={spread}\")\n        ax.axhline(0, color=\"black\", lw=1)\n        ax.set_xlabel(\"K (sub-archetypes per archetype)\")\n        ax.set_xticks(KS)\n        ax.set_title(f\"T={T}\")\n        ax.grid(alpha=0.3)\n    axes[0].set_ylabel(\"bandit advantage over 6xK dropdown (%)\")\n    axes[0].legend(fontsize=8)\n    ymin = min(df[\"bandit_vs_subarch\"] - df[\"bandit_vs_subarch_sd\"]) - 1\n    ymax = max(df[\"bandit_vs_subarch\"] + df[\"bandit_vs_subarch_sd\"]) + 1\n    for ax in axes:\n        ax.fill_between([0.5, 5.5], ymin, 0, color=\"tab:blue\", alpha=0.06)\n        ax.fill_between([0.5, 5.5], 0, ymax, color=\"tab:red\", alpha=0.06)\n        ax.set_xlim(0.5, 5.5)\n        ax.set_ylim(ymin, ymax)\n    axes[0].text(0.7, ymax * 0.75, \"RL wins\", fontsize=9, color=\"tab:red\")\n    axes[0].text(0.7, ymin * 0.75, \"bigger dropdown wins\", fontsize=9, color=\"tab:blue\")\n    fig.suptitle(\"Does adding more archetypes remove the need for the RL layer?\", y=1.0)\n    fig.tight_layout()\n    p2 = os.path.join(HERE, \"fig2_effect_of_K.png\")\n    fig.savefig(p2, dpi=120, bbox_inches=\"tight\")\n    plt.close(fig)\n\n    # ---- Fig 3: matched-variance clustered vs Gaussian ----\n    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6))\n    for ax, T in zip(axes, TS):\n        sub = merged[merged[\"T\"] == T].sort_values(\"sigma_eq\")\n        ax.plot(sub[\"sigma_eq\"], sub[\"g_bandit_vs_dropdown6\"], \"o--\", color=\"tab:grey\",\n                label=\"GAUSSIAN population: RL - best static (6 dropdown)\")\n        ax.plot(sub[\"sigma_eq\"], sub[\"bandit_vs_subarch\"], \"s-\", color=\"tab:blue\", lw=2.2,\n                label=\"CLUSTERED population: RL - best static (6xK dropdown)\")\n        ax.axhline(0, color=\"black\", lw=1)\n        ax.set_xlabel(\"matched total within-archetype variation (equivalent sigma)\")\n        ax.set_title(f\"T={T}\")\n        ax.grid(alpha=0.3)\n    axes[0].set_ylabel(\"RL advantage over the best zero-learning option (%)\")\n    axes[0].legend(fontsize=8, loc=\"upper left\")\n    fig.suptitle(\"Matched total variance: clustering changes who wins\", y=1.0)\n    fig.tight_layout()\n    p3 = os.path.join(HERE, \"fig3_matched_variance.png\")\n    fig.savefig(p3, dpi=120, bbox_inches=\"tight\")\n    plt.close(fig)\n\n    print(\"\\nfigures written:\")\n    for p in (p1, p2, p3):\n        print(\"  \", p)\n\n\nif __name__ == \"__main__\":\n    main()\n"
}
```

</details>

<details><summary>Output</summary>

```
File created successfully at: <scratch>/agentB/clustered_variation.py (file state is current in your context — no need to Read it back)
```

</details>

<details><summary>Ran: command</summary>

```bash
grep -n "Experiment 1" <scratch>/run_spike.py | head
```

</details>

<details><summary>Output</summary>

```
245:plt.title("Experiment 1 - engagement over time")
256:plt.title("Experiment 1 - cumulative regret (lower is better)")
```

</details>

The prelude marker `## Experiment 1` doesn't exist in the file — I need a real cutoff.

<details><summary>Tool: Edit</summary>

```json
{
 "replace_all": false,
 "file_path": "<scratch>/agentB/clustered_variation.py",
 "old_string": "_src = open(SPIKE).read()\n_prelude = _src.split(\"## Experiment 1\")[0].replace('import matplotlib; matplotlib.use(\"Agg\")', \"\")",
 "new_string": "# NOTE: run_spike.py has no literal \"## Experiment 1\" marker (the string only appears\n# inside plt.title calls), so splitting on it would exec the WHOLE file - every\n# experiment, several minutes of work we do not want. Cut at the first line of\n# Experiment 1 instead, which is the population-size constant.\n_src = open(SPIKE).read()\n_MARK = \"N_PLAYERS = 180\"\nassert _MARK in _src, \"prelude cut marker not found in run_spike.py\"\n_prelude = _src.split(_MARK)[0].replace('import matplotlib; matplotlib.use(\"Agg\")', \"\")"
}
```

</details>

<details><summary>Output</summary>

```
The file <scratch>/agentB/clustered_variation.py has been updated successfully. (file state is current in your context — no need to Read it back)
```

</details>

Now a quick timing/correctness probe before the full run.

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && cat > <scratch>/agentB/_probe.py <<'EOF'
import time, sys, numpy as np
sys.path.insert(0,"<scratch>/agentB")
import clustered_variation as cv
t=time.time(); o,s = cv.run_trial(3,0.6,400,0); print("trial T=400 took %.1fs"%(time.time()-t))
for k,v in o.items(): print("  %-36s %.4f"%(k,v))
print(s)
t=time.time(); o,s = cv.run_trial(3,0.6,100,0); print("trial T=100 took %.1fs"%(time.time()-t))
t=time.time(); o,s = cv.run_gaussian_trial(0.4,400,0); print("gauss T=400 took %.1fs"%(time.time()-t))
EOF
<scratch>/venv/bin/python <scratch>/agentB/_probe.py
```

</details>

<details><summary>Output</summary>

```
ready
content menu: 13 arms x 7 generation parameters
policies defined
reused from run_spike.py: 13 arms, 7 dims, 6 archetypes
trial T=400 took 1.5s
  GlobalBest (no personalisation)      0.6315
  Archetype only (no learning)         0.8402
  SubArchOracle (6*K dropdown)         0.8441
  SubArchLearned (inferred)            0.8325
  Thompson+persona                     0.8326
  Oracle (knows the player)            0.8481
{'within_cluster_dist': 0.5418109688513503, 'between_centre_dist': 0.9004295920683828, 'total_within_arch_var': 0.41546260882487757, 'equiv_gaussian_sigma': 0.2436222511608839}
trial T=100 took 0.4s
gauss T=400 took 1.2s
```

</details>

Fast enough to increase the population and seeds.

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && python3 - <<'EOF'
import re
p="<scratch>/agentB/clustered_variation.py"
s=open(p).read()
s=s.replace("N_PLAYERS = 120","N_PLAYERS = 180   # 30 per archetype")
s=s.replace("SEEDS = [0, 1, 2]","SEEDS = [0, 1, 2, 3]")
s=s.replace('cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(3)]','cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(4)]')
s=s.replace('ga = [run_gaussian_trial(sig, T, s)[0] for s in range(3)]','ga = [run_gaussian_trial(sig, T, s)[0] for s in range(4)]')
s=s.replace('print("mean over 3 seeds, with seed sd and min/max")','print(f"mean over {len(SEEDS)} seeds, with seed sd and min/max")')
open(p,"w").write(s)
print("patched")
EOF
<scratch>/venv/bin/python <scratch>/agentB/clustered_variation.py 2>&1 | tee <scratch>/agentB/output.txt | tail -160
```

</details>

<details><summary>Output</summary>

```
patched
    Archetype only (no learning)       clustered=0.8572 gaussian=0.8572 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8424 gaussian=0.8424 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8604 gaussian=0.8604 diff=+0.0000  OK

  sigma=0.25  T=400
    GlobalBest (no personalisation)    clustered=0.6817 gaussian=0.6817 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8568 gaussian=0.8568 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8466 gaussian=0.8466 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8600 gaussian=0.8600 diff=+0.0000  OK

  sigma=0.5  T=100
    GlobalBest (no personalisation)    clustered=0.6532 gaussian=0.6532 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8364 gaussian=0.8364 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8336 gaussian=0.8336 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8627 gaussian=0.8627 diff=+0.0000  OK

  sigma=0.5  T=400
    GlobalBest (no personalisation)    clustered=0.6634 gaussian=0.6634 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8357 gaussian=0.8357 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8413 gaussian=0.8413 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8615 gaussian=0.8615 diff=+0.0000  OK

==============================================================================
MAIN SWEEP - clustered variation
K=[1, 2, 3, 5]  CLUSTER_SPREAD=[0.3, 0.6, 1.0]  T=[100, 400]  seeds=[0, 1, 2, 3]  n=180  WITHIN_SIGMA=0.15
==============================================================================
  K=1 spread=0.3 T=100  done  (66s)
  K=1 spread=0.3 T=400  done  (75s)
  K=1 spread=0.6 T=100  done  (78s)
  K=1 spread=0.6 T=400  done  (87s)
  K=1 spread=1.0 T=100  done  (90s)
  K=1 spread=1.0 T=400  done  (100s)
  K=2 spread=0.3 T=100  done  (102s)
  K=2 spread=0.3 T=400  done  (112s)
  K=2 spread=0.6 T=100  done  (115s)
  K=2 spread=0.6 T=400  done  (124s)
  K=2 spread=1.0 T=100  done  (127s)
  K=2 spread=1.0 T=400  done  (136s)
  K=3 spread=0.3 T=100  done  (139s)
  K=3 spread=0.3 T=400  done  (149s)
  K=3 spread=0.6 T=100  done  (151s)
  K=3 spread=0.6 T=400  done  (160s)
  K=3 spread=1.0 T=100  done  (163s)
  K=3 spread=1.0 T=400  done  (172s)
  K=5 spread=0.3 T=100  done  (175s)
  K=5 spread=0.3 T=400  done  (184s)
  K=5 spread=0.6 T=100  done  (187s)
  K=5 spread=0.6 T=400  done  (196s)
  K=5 spread=1.0 T=100  done  (199s)
  K=5 spread=1.0 T=400  done  (209s)

==============================================================================
MATCHED-VARIANCE GAUSSIAN CONTROL
For each clustered config, run a Gaussian population with the SAME measured
total within-archetype variance (sigma_eq), and compare like with like.
==============================================================================
  matched Gaussian control done (323s)

==============================================================================
TABLE 1 - % lift over GlobalBest (no personalisation), clustered populations
==============================================================================
 K  spread   T  sigma_eq  clu_sep  6-dropdown  6K-dropdown  6K-learned  bandit  oracle
 1     0.3 100      0.14      NaN       29.84        29.86       29.34   27.41   30.03
 1     0.3 400      0.14      NaN       27.34        27.35       27.23   25.57   27.51
 1     0.6 100      0.14      NaN       31.02        31.21       30.64   28.43   31.60
 1     0.6 400      0.14      NaN       29.18        29.39       29.25   27.60   29.76
 1     1.0 100      0.14      NaN       28.62        30.04       29.33   26.73   30.85
 1     1.0 400      0.14      NaN       27.07        28.48       28.29   26.51   29.25
 2     0.3 100      0.16     0.76       32.07        32.08       31.58   29.55   32.23
 2     0.3 400      0.16     0.76       28.20        28.20       28.04   26.42   28.34
 2     0.6 100      0.21     1.52       30.99        31.21       30.55   28.47   31.54
 2     0.6 400      0.21     1.52       30.03        30.20       29.82   28.37   30.49
 2     1.0 100      0.30     2.54       33.04        34.61       32.77   30.88   35.02
 2     1.0 400      0.30     2.54       31.41        32.90       31.59   30.67   33.33
 3     0.3 100      0.17     0.73       29.97        30.03       29.51   27.59   30.18
 3     0.3 400      0.17     0.73       28.33        28.38       28.14   26.63   28.53
 3     0.6 100      0.23     1.46       31.12        31.44       30.40   28.68   31.64
 3     0.6 400      0.23     1.46       30.47        30.85       29.97   28.98   31.06
 3     1.0 100      0.33     2.43       32.57        34.03       31.61   30.67   34.41
 3     1.0 400      0.33     2.43       32.00        33.41       31.35   31.26   33.81
 5     0.3 100      0.17     0.74       28.88        28.90       28.40   26.45   29.04
 5     0.3 400      0.17     0.74       26.72        26.74       26.58   25.00   26.87
 5     0.6 100      0.24     1.48       28.76        29.13       27.95   26.53   29.38
 5     0.6 400      0.24     1.48       26.85        27.15       26.15   25.40   27.44
 5     1.0 100      0.35     2.47       28.45        30.47       27.33   26.82   30.81
 5     1.0 400      0.35     2.47       28.22        30.24       26.83   27.76   30.58

==============================================================================
TABLE 2 - HEADLINE: bandit vs the 6*K dropdown  (positive = RL wins)
mean over 4 seeds, with seed sd and min/max
==============================================================================
 K  spread   T  vs 6K-oracle %   sd   min   max  vs 6K-learned %  sd_l      winner
 1     0.3 100           -1.89 0.22 -2.25 -1.65            -1.49  0.18 6K-dropdown
 1     0.3 400           -1.40 0.05 -1.44 -1.31            -1.30  0.04 6K-dropdown
 1     0.6 100           -2.12 0.21 -2.47 -1.94            -1.70  0.15 6K-dropdown
 1     0.6 400           -1.38 0.10 -1.53 -1.26            -1.28  0.09 6K-dropdown
 1     1.0 100           -2.55 0.43 -3.18 -1.99            -2.01  0.31 6K-dropdown
 1     1.0 400           -1.54 0.34 -1.88 -0.99            -1.39  0.30 6K-dropdown
 2     0.3 100           -1.92 0.15 -2.17 -1.78            -1.54  0.14 6K-dropdown
 2     0.3 400           -1.39 0.10 -1.56 -1.30            -1.27  0.13 6K-dropdown
 2     0.6 100           -2.09 0.15 -2.33 -1.95            -1.59  0.21 6K-dropdown
 2     0.6 400           -1.41 0.04 -1.46 -1.34            -1.12  0.18 6K-dropdown
 2     1.0 100           -2.78 0.23 -3.06 -2.43            -1.42  0.42 6K-dropdown
 2     1.0 400           -1.68 0.15 -1.86 -1.46            -0.70  0.16 6K-dropdown
 3     0.3 100           -1.88 0.17 -2.09 -1.65            -1.49  0.10 6K-dropdown
 3     0.3 400           -1.36 0.13 -1.57 -1.24            -1.18  0.02 6K-dropdown
 3     0.6 100           -2.10 0.21 -2.33 -1.83            -1.32  0.16 6K-dropdown
 3     0.6 400           -1.43 0.17 -1.67 -1.18            -0.76  0.40 6K-dropdown
 3     1.0 100           -2.52 0.58 -3.48 -2.00            -0.71  0.64 6K-dropdown
 3     1.0 400           -1.61 0.34 -2.16 -1.27            -0.05  0.66 6K-dropdown
 5     0.3 100           -1.90 0.15 -2.04 -1.64            -1.52  0.13 6K-dropdown
 5     0.3 400           -1.37 0.07 -1.44 -1.29            -1.24  0.10 6K-dropdown
 5     0.6 100           -2.02 0.27 -2.25 -1.57            -1.11  0.16 6K-dropdown
 5     0.6 400           -1.38 0.16 -1.50 -1.10            -0.59  0.24 6K-dropdown
 5     1.0 100           -2.79 0.27 -3.12 -2.47            -0.40  0.75 6K-dropdown
 5     1.0 400           -1.90 0.13 -2.07 -1.73             0.74  0.95 6K-dropdown

==============================================================================
TABLE 3 - matched total within-archetype variance: clustered vs Gaussian
'bandit vs best static' = bandit lift minus the best zero-learning option
(clustered: the 6K dropdown; Gaussian: the 6 dropdown, the only static option)
==============================================================================
 K  spread   T  sigma_eq  bandit(clu)  bandit(gauss)  best static(clu)  best static(gauss)  RL-static (clu)  RL-static (gauss)   sd
 1     0.3 100      0.14        27.41          25.59             29.86               27.99            -1.89              -1.87 0.12
 1     0.3 400      0.14        25.57          24.13             27.35               25.86            -1.40              -1.37 0.10
 1     0.6 100      0.14        28.43          25.59             31.21               27.99            -2.12              -1.87 0.12
 1     0.6 400      0.14        27.60          24.13             29.39               25.86            -1.38              -1.37 0.10
 1     1.0 100      0.14        26.73          25.59             30.04               27.99            -2.55              -1.87 0.12
 1     1.0 400      0.14        26.51          24.13             28.48               25.86            -1.54              -1.37 0.10
 2     0.3 100      0.16        29.55          25.21             32.08               27.59            -1.92              -1.86 0.11
 2     0.3 400      0.16        26.42          24.20             28.20               25.93            -1.39              -1.38 0.10
 2     0.6 100      0.21        28.47          26.12             31.21               28.36            -2.09              -1.75 0.13
 2     0.6 400      0.21        28.37          24.42             30.20               25.99            -1.41              -1.25 0.05
 2     1.0 100      0.30        30.88          26.13             34.61               28.11            -2.78              -1.55 0.23
 2     1.0 400      0.30        30.67          24.94             32.90               26.23            -1.68              -1.02 0.12
 3     0.3 100      0.17        27.59          25.21             30.03               27.57            -1.88              -1.85 0.10
 3     0.3 400      0.17        26.63          24.29             28.38               26.03            -1.36              -1.38 0.12
 3     0.6 100      0.23        28.68          25.51             31.44               27.79            -2.10              -1.78 0.17
 3     0.6 400      0.23        28.98          24.46             30.85               25.99            -1.43              -1.22 0.09
 3     1.0 100      0.33        30.67          26.59             34.03               28.44            -2.52              -1.44 0.25
 3     1.0 400      0.33        31.26          24.97             33.41               26.13            -1.61              -0.92 0.13
 5     0.3 100      0.17        26.45          25.57             28.90               27.94            -1.90              -1.85 0.09
 5     0.3 400      0.17        25.00          24.45             26.74               26.16            -1.37              -1.35 0.12
 5     0.6 100      0.24        26.53          26.39             29.13               28.67            -2.02              -1.77 0.17
 5     0.6 400      0.24        25.40          24.54             27.15               26.06            -1.38              -1.21 0.09
 5     1.0 100      0.35        26.82          26.84             30.47               28.64            -2.79              -1.40 0.23
 5     1.0 400      0.35        27.76          24.88             30.24               25.90            -1.90              -0.81 0.10

figures written:
   <scratch>/agentB/fig1_lift_vs_spread.png
   <scratch>/agentB/fig2_effect_of_K.png
   <scratch>/agentB/fig3_matched_variance.png

==============================================================================
VERDICT
==============================================================================
T=100: bandit beats the 6*K dropdown in 0/9 clustered configs (K>=2); range -2.8% .. -1.9%
T=400: bandit beats the 6*K dropdown in 0/9 clustered configs (K>=2); range -1.9% .. -1.4%

total runtime 324s
```

</details>

The sweep ran clean, but every config landed in the low-variance regime (sigma_eq 0.14–0.35), well below the known crossover — so the bandit loses everywhere, including to the plain 6-dropdown. I need to extend the spread range to reach the regime where RL is known to win under Gaussian, or the comparison is untestable.

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && head -60 output.txt
```

</details>

<details><summary>Output</summary>

```
ready
content menu: 13 arms x 7 generation parameters
policies defined
reused from run_spike.py: 13 arms, 7 dims, 6 archetypes

==============================================================================
SANITY CHECK A - are the clusters actually clusters?
==============================================================================
  K  spread  within-clu dist   between-centre dist   ratio  tot var  sigma_eq
  1    0.00            0.541                   nan     nan    0.156     0.149
  1    0.30            0.541                   nan     nan    0.156     0.149
  1    0.60            0.541                   nan     nan    0.156     0.149
  1    1.00            0.541                   nan     nan    0.156     0.149
  2    0.00            0.541                 0.000    0.00    0.156     0.149
  2    0.30            0.541                 0.425    0.79    0.204     0.171
  2    0.60            0.541                 0.850    1.57    0.343     0.221
  2    1.00            0.541                 1.416    2.62    0.669     0.309
  3    0.00            0.542                 0.000    0.00    0.156     0.149
  3    0.30            0.542                 0.450    0.83    0.225     0.179
  3    0.60            0.542                 0.900    1.66    0.430     0.248
  3    1.00            0.542                 1.501    2.77    0.916     0.362
  5    0.00            0.541                 0.000    0.00    0.156     0.149
  5    0.30            0.541                 0.430    0.80    0.226     0.180
  5    0.60            0.541                 0.861    1.59    0.446     0.252
  5    1.00            0.541                 1.435    2.65    0.972     0.373

Interpretation: ratio >> 1 means real clusters (points much closer to their
own centre than centres are to each other). ratio near 1 means diffuse.

==============================================================================
SANITY CHECK B - degenerate control: K=1, spread=0 must reproduce Gaussian
==============================================================================
K=1/spread=0 makes w = PROTO + N(0, WITHIN_SIGMA), which IS the existing
generator at IND_SIGMA = WITHIN_SIGMA. Engagement should agree to noise.

  sigma=0.15  T=100
    GlobalBest (no personalisation)    clustered=0.6753 gaussian=0.6753 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8632 gaussian=0.8632 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8469 gaussian=0.8469 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8636 gaussian=0.8636 diff=+0.0000  OK

  sigma=0.15  T=400
    GlobalBest (no personalisation)    clustered=0.6851 gaussian=0.6851 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8624 gaussian=0.8624 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8506 gaussian=0.8506 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8628 gaussian=0.8628 diff=+0.0000  OK

  sigma=0.25  T=100
    GlobalBest (no personalisation)    clustered=0.6725 gaussian=0.6725 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8572 gaussian=0.8572 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8424 gaussian=0.8424 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8604 gaussian=0.8604 diff=+0.0000  OK

  sigma=0.25  T=400
    GlobalBest (no personalisation)    clustered=0.6817 gaussian=0.6817 diff=+0.0000  OK
    Archetype only (no learning)       clustered=0.8568 gaussian=0.8568 diff=+0.0000  OK
    Thompson+persona                   clustered=0.8466 gaussian=0.8466 diff=+0.0000  OK
    Oracle (knows the player)          clustered=0.8600 gaussian=0.8600 diff=+0.0000  OK

  sigma=0.5  T=100
```

</details>

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && python3 - <<'PYEOF'
p="<scratch>/agentB/clustered_variation.py"
s=open(p).read()

# 1. widen the spread grid so the sweep actually reaches the variance regime where the
#    bandit is known to beat the 6-option dropdown under Gaussian variation.
old="""KS = [1, 2, 3, 5]
SPREADS = [0.3, 0.6, 1.0]
TS = [100, 400]
SEEDS = [0, 1, 2, 3]"""
new="""KS = [1, 2, 3, 5]
# The spread grid must reach far enough that total within-archetype variance covers the
# regime where the bandit is ALREADY known to beat the 6-option dropdown under Gaussian
# variation (IND_SIGMA >= ~0.5). With WITHIN_SIGMA=0.15 the equivalent sigma is
#   sigma_eq = sqrt((spread^2 * (K-1)/K + D*WITHIN_SIGMA^2) / D)
# so spread must go to ~3 to reach sigma_eq ~0.9. A grid stopping at 1.0 only probes
# sigma_eq <= 0.37, i.e. entirely inside the region where static already wins - that
# would make the comparison untestable rather than decisive.
SPREADS = [0.3, 0.6, 1.2, 2.0, 3.0]
TS = [100, 400]
SEEDS = [0, 1, 2, 3]"""
assert old in s; s=s.replace(old,new)

# 2. cache the matched-variance Gaussian runs: they depend only on (sigma_eq, T, seed),
#    and many clustered configs (all K=1 rows especially) share the same sigma_eq.
old="""    grows = []
    for _, r in df.iterrows():
        sig = float(r["sigma_eq"])
        trials = [run_gaussian_trial(sig, int(r["T"]), s)[0] for s in SEEDS]"""
new="""    grows = []
    gcache = {}
    def gauss_trials(sig, T):
        key = (round(sig, 3), T)
        if key not in gcache:
            gcache[key] = [run_gaussian_trial(key[0], T, s)[0] for s in SEEDS]
        return gcache[key]
    for _, r in df.iterrows():
        sig = float(r["sigma_eq"])
        trials = gauss_trials(sig, int(r["T"]))"""
assert old in s; s=s.replace(old,new)

# 3. trim sanity check B (the degenerate control) - it is exact, 2 sigmas x 3 seeds is plenty
s=s.replace("for sig in [0.15, 0.25, 0.50]:","for sig in [0.15, 0.50]:")
s=s.replace("cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(4)]",
            "cl = [run_trial(1, 0.0, T, s, within_sigma=sig)[0] for s in range(3)]")
s=s.replace("ga = [run_gaussian_trial(sig, T, s)[0] for s in range(4)]",
            "ga = [run_gaussian_trial(sig, T, s)[0] for s in range(3)]")
s=s.replace("for spread in [0.0, 0.3, 0.6, 1.0]:","for spread in [0.0, 0.3, 0.6, 1.2, 2.0, 3.0]:")

# 4. more colours for the wider spread grid in fig2
s=s.replace('for spread, c in zip(SPREADS, ["tab:green", "tab:orange", "tab:purple"]):',
            'cols = plt.cm.viridis(np.linspace(0, 0.85, len(SPREADS)))\n        for spread, c in zip(SPREADS, cols):')
open(p,"w").write(s)
print("patched")
PYEOF
<scratch>/venv/bin/python <scratch>/agentB/clustered_variation.py 2>&1 | tee <scratch>/agentB/output.txt | sed -n '1,40p;/MAIN SWEEP/,$p'
```

</details>

<details><summary>Output</summary>

```
patched
ready
content menu: 13 arms x 7 generation parameters
policies defined
reused from run_spike.py: 13 arms, 7 dims, 6 archetypes

==============================================================================
SANITY CHECK A - are the clusters actually clusters?
==============================================================================
  K  spread  within-clu dist   between-centre dist   ratio  tot var  sigma_eq
  1    0.00            0.541                   nan     nan    0.156     0.149
  1    0.30            0.541                   nan     nan    0.156     0.149
  1    0.60            0.541                   nan     nan    0.156     0.149
  1    1.20            0.541                   nan     nan    0.156     0.149
  1    2.00            0.541                   nan     nan    0.156     0.149
  1    3.00            0.541                   nan     nan    0.156     0.149
  2    0.00            0.541                 0.000    0.00    0.156     0.149
  2    0.30            0.541                 0.425    0.79    0.204     0.171
  2    0.60            0.541                 0.850    1.57    0.343     0.221
  2    1.20            0.541                 1.700    3.14    0.892     0.357
  2    2.00            0.541                 2.833    5.24    2.190     0.559
  2    3.00            0.541                 4.249    7.86    4.718     0.821
  3    0.00            0.542                 0.000    0.00    0.156     0.149
  3    0.30            0.542                 0.450    0.83    0.225     0.179
  3    0.60            0.542                 0.900    1.66    0.430     0.248
  3    1.20            0.542                 1.801    3.32    1.250     0.423
  3    2.00            0.542                 3.001    5.54    3.192     0.675
  3    3.00            0.542                 4.502    8.31    6.985     0.999
  5    0.00            0.541                 0.000    0.00    0.156     0.149
  5    0.30            0.541                 0.430    0.80    0.226     0.180
  5    0.60            0.541                 0.861    1.59    0.446     0.252
  5    1.20            0.541                 1.722    3.19    1.335     0.437
  5    2.00            0.541                 2.870    5.31    3.451     0.702
  5    3.00            0.541                 4.305    7.96    7.594     1.042

Interpretation: ratio >> 1 means real clusters (points much closer to their
own centre than centres are to each other). ratio near 1 means diffuse.

==============================================================================
SANITY CHECK B - degenerate control: K=1, spread=0 must reproduce Gaussian
==============================================================================
MAIN SWEEP - clustered variation
K=[1, 2, 3, 5]  CLUSTER_SPREAD=[0.3, 0.6, 1.2, 2.0, 3.0]  T=[100, 400]  seeds=[0, 1, 2, 3]  n=180  WITHIN_SIGMA=0.15
==============================================================================
  K=1 spread=0.3 T=100  done  (34s)
  K=1 spread=0.3 T=400  done  (43s)
  K=1 spread=0.6 T=100  done  (46s)
  K=1 spread=0.6 T=400  done  (55s)
  K=1 spread=1.2 T=100  done  (58s)
  K=1 spread=1.2 T=400  done  (67s)
  K=1 spread=2.0 T=100  done  (70s)
  K=1 spread=2.0 T=400  done  (79s)
  K=1 spread=3.0 T=100  done  (81s)
  K=1 spread=3.0 T=400  done  (91s)
  K=2 spread=0.3 T=100  done  (94s)
  K=2 spread=0.3 T=400  done  (103s)
  K=2 spread=0.6 T=100  done  (106s)
  K=2 spread=0.6 T=400  done  (117s)
  K=2 spread=1.2 T=100  done  (119s)
  K=2 spread=1.2 T=400  done  (129s)
  K=2 spread=2.0 T=100  done  (131s)
  K=2 spread=2.0 T=400  done  (140s)
  K=2 spread=3.0 T=100  done  (143s)
  K=2 spread=3.0 T=400  done  (152s)
  K=3 spread=0.3 T=100  done  (154s)
  K=3 spread=0.3 T=400  done  (164s)
  K=3 spread=0.6 T=100  done  (166s)
  K=3 spread=0.6 T=400  done  (175s)
  K=3 spread=1.2 T=100  done  (178s)
  K=3 spread=1.2 T=400  done  (187s)
  K=3 spread=2.0 T=100  done  (189s)
  K=3 spread=2.0 T=400  done  (198s)
  K=3 spread=3.0 T=100  done  (202s)
  K=3 spread=3.0 T=400  done  (212s)
  K=5 spread=0.3 T=100  done  (215s)
  K=5 spread=0.3 T=400  done  (225s)
  K=5 spread=0.6 T=100  done  (227s)
  K=5 spread=0.6 T=400  done  (237s)
  K=5 spread=1.2 T=100  done  (239s)
  K=5 spread=1.2 T=400  done  (248s)
  K=5 spread=2.0 T=100  done  (251s)
  K=5 spread=2.0 T=400  done  (260s)
  K=5 spread=3.0 T=100  done  (263s)
  K=5 spread=3.0 T=400  done  (272s)

==============================================================================
MATCHED-VARIANCE GAUSSIAN CONTROL
For each clustered config, run a Gaussian population with the SAME measured
total within-archetype variance (sigma_eq), and compare like with like.
==============================================================================
  matched Gaussian control done (423s)

==============================================================================
TABLE 1 - % lift over GlobalBest (no personalisation), clustered populations
==============================================================================
 K  spread   T  sigma_eq  clu_sep  6-dropdown  6K-dropdown  6K-learned  bandit  oracle
 1     0.3 100      0.14      NaN       29.84        29.86       29.34   27.41   30.03
 1     0.3 400      0.14      NaN       27.34        27.35       27.23   25.57   27.51
 1     0.6 100      0.14      NaN       31.02        31.21       30.64   28.43   31.60
 1     0.6 400      0.14      NaN       29.18        29.39       29.25   27.60   29.76
 1     1.2 100      0.14      NaN       27.13        30.02       29.11   25.78   31.06
 1     1.2 400      0.14      NaN       25.58        28.54       28.28   26.30   29.50
 1     2.0 100      0.14      NaN       14.49        28.87       26.08   20.41   29.54
 1     2.0 400      0.14      NaN       13.23        27.47       26.78   23.33   28.13
 1     3.0 100      0.14      NaN       -1.36        28.79       24.16   17.49   29.13
 1     3.0 400      0.14      NaN       -1.58        28.43       27.29   23.88   28.80
 2     0.3 100      0.16     0.76       32.07        32.08       31.58   29.55   32.23
 2     0.3 400      0.16     0.76       28.20        28.20       28.04   26.42   28.34
 2     0.6 100      0.21     1.52       30.99        31.21       30.55   28.47   31.54
 2     0.6 400      0.21     1.52       30.03        30.20       29.82   28.37   30.49
 2     1.2 100      0.34     3.05       31.98        34.86       31.54   30.18   35.31
 2     1.2 400      0.34     3.05       30.13        32.90       29.90   30.18   33.41
 2     2.0 100      0.54     5.08       23.90        36.27       27.75   28.13   36.92
 2     2.0 400      0.54     5.08       22.00        34.22       26.52   30.31   34.86
 2     3.0 100      0.79     7.62       13.42        41.88       29.98   31.21   42.26
 2     3.0 400      0.79     7.62       12.70        41.28       33.26   37.06   41.68
 3     0.3 100      0.17     0.73       29.97        30.03       29.51   27.59   30.18
 3     0.3 400      0.17     0.73       28.33        28.38       28.14   26.63   28.53
 3     0.6 100      0.23     1.46       31.12        31.44       30.40   28.68   31.64
 3     0.6 400      0.23     1.46       30.47        30.85       29.97   28.98   31.06
 3     1.2 100      0.38     2.92       35.03        37.57       34.07   33.39   38.03
 3     1.2 400      0.38     2.92       33.08        35.55       32.39   33.20   36.03
 3     2.0 100      0.60     4.86       31.82        41.58       31.10   34.42   41.85
 3     2.0 400      0.60     4.86       31.70        41.34       30.57   37.71   41.63
 3     3.0 100      0.89     7.29       28.01        48.04       34.66   38.81   48.28
 3     3.0 400      0.89     7.29       26.16        46.18       34.64   41.97   46.40
 5     0.3 100      0.17     0.74       28.88        28.90       28.40   26.45   29.04
 5     0.3 400      0.17     0.74       26.72        26.74       26.58   25.00   26.87
 5     0.6 100      0.24     1.48       28.76        29.13       27.95   26.53   29.38
 5     0.6 400      0.24     1.48       26.85        27.15       26.15   25.40   27.44
 5     1.2 100      0.41     2.97       28.53        31.86       27.49   27.41   32.29
 5     1.2 400      0.41     2.97       27.10        30.38       25.86   27.62   30.78
 5     2.0 100      0.65     4.95       29.53        40.96       31.05   33.50   41.48
 5     2.0 400      0.65     4.95       27.32        38.55       28.76   34.86   39.01
 5     3.0 100      0.96     7.42       25.93        50.28       34.35   40.20   50.39
 5     3.0 400      0.96     7.42       21.62        45.34       31.50   41.14   45.47

==============================================================================
TABLE 2 - HEADLINE: bandit vs the 6*K dropdown  (positive = RL wins)
mean over 4 seeds, with seed sd and min/max
==============================================================================
 K  spread   T  vs 6K-oracle %   sd   min   max  vs 6K-learned %  sd_l      winner
 1     0.3 100           -1.89 0.22 -2.25 -1.65            -1.49  0.18 6K-dropdown
 1     0.3 400           -1.40 0.05 -1.44 -1.31            -1.30  0.04 6K-dropdown
 1     0.6 100           -2.12 0.21 -2.47 -1.94            -1.70  0.15 6K-dropdown
 1     0.6 400           -1.38 0.10 -1.53 -1.26            -1.28  0.09 6K-dropdown
 1     1.2 100           -3.28 1.01 -4.84 -2.10            -2.59  0.74 6K-dropdown
 1     1.2 400           -1.74 0.60 -2.39 -0.91            -1.54  0.54 6K-dropdown
 1     2.0 100           -6.57 0.87 -7.94 -5.51            -4.49  0.41 6K-dropdown
 1     2.0 400           -3.25 0.53 -3.67 -2.34            -2.72  0.55 6K-dropdown
 1     3.0 100           -8.78 0.68 -9.48 -7.88            -5.38  0.76 6K-dropdown
 1     3.0 400           -3.55 0.43 -4.10 -2.90            -2.68  0.50 6K-dropdown
 2     0.3 100           -1.92 0.15 -2.17 -1.78            -1.54  0.14 6K-dropdown
 2     0.3 400           -1.39 0.10 -1.56 -1.30            -1.27  0.13 6K-dropdown
 2     0.6 100           -2.09 0.15 -2.33 -1.95            -1.59  0.21 6K-dropdown
 2     0.6 400           -1.41 0.04 -1.46 -1.34            -1.12  0.18 6K-dropdown
 2     1.2 100           -3.47 0.26 -3.71 -3.06            -1.04  0.23 6K-dropdown
 2     1.2 400           -2.05 0.22 -2.36 -1.81             0.22  0.18 6K-dropdown
 2     2.0 100           -5.97 1.15 -7.43 -4.21             0.30  0.59 6K-dropdown
 2     2.0 400           -2.91 0.47 -3.33 -2.12             3.02  1.22 6K-dropdown
 2     3.0 100           -7.52 1.18 -8.86 -5.67             0.98  2.13 6K-dropdown
 2     3.0 400           -2.99 0.71 -4.15 -2.38             2.88  1.77 6K-dropdown
 3     0.3 100           -1.88 0.17 -2.09 -1.65            -1.49  0.10 6K-dropdown
 3     0.3 400           -1.36 0.13 -1.57 -1.24            -1.18  0.02 6K-dropdown
 3     0.6 100           -2.10 0.21 -2.33 -1.83            -1.32  0.16 6K-dropdown
 3     0.6 400           -1.43 0.17 -1.67 -1.18            -0.76  0.40 6K-dropdown
 3     1.2 100           -3.04 0.71 -4.20 -2.38            -0.50  0.63 6K-dropdown
 3     1.2 400           -1.74 0.36 -2.23 -1.37             0.62  0.59 6K-dropdown
 3     2.0 100           -5.07 1.08 -6.53 -3.51             2.59  2.13 6K-dropdown
 3     2.0 400           -2.57 0.45 -2.96 -1.85             5.60  3.29 6K-dropdown
 3     3.0 100           -6.25 1.29 -7.56 -4.43             3.16  2.74 6K-dropdown
 3     3.0 400           -2.88 0.55 -3.49 -2.16             5.61  4.30 6K-dropdown
 5     0.3 100           -1.90 0.15 -2.04 -1.64            -1.52  0.13 6K-dropdown
 5     0.3 400           -1.37 0.07 -1.44 -1.29            -1.24  0.10 6K-dropdown
 5     0.6 100           -2.02 0.27 -2.25 -1.57            -1.11  0.16 6K-dropdown
 5     0.6 400           -1.38 0.16 -1.50 -1.10            -0.59  0.24 6K-dropdown
 5     1.2 100           -3.37 0.16 -3.61 -3.18            -0.06  0.64 6K-dropdown
 5     1.2 400           -2.12 0.02 -2.14 -2.08             1.40  0.57 6K-dropdown
 5     2.0 100           -5.30 0.56 -5.75 -4.37             1.86  0.78 6K-dropdown
 5     2.0 400           -2.66 0.23 -3.05 -2.44             4.75  0.97 6K-dropdown
 5     3.0 100           -6.71 0.71 -7.14 -5.48             4.37  2.15 6K-dropdown
 5     3.0 400           -2.89 0.34 -3.41 -2.52             7.35  2.03 6K-dropdown

==============================================================================
TABLE 3 - matched total within-archetype variance: clustered vs Gaussian
'bandit vs best static' = bandit lift minus the best zero-learning option
(clustered: the 6K dropdown; Gaussian: the 6 dropdown, the only static option)
==============================================================================
 K  spread   T  sigma_eq  bandit(clu)  bandit(gauss)  best static(clu)  best static(gauss)  RL-static (clu)  RL-static (gauss)   sd
 1     0.3 100      0.14        27.41          25.53             29.86               27.93            -1.89              -1.87 0.12
 1     0.3 400      0.14        25.57          24.21             27.35               25.94            -1.40              -1.38 0.10
 1     0.6 100      0.14        28.43          25.53             31.21               27.93            -2.12              -1.87 0.12
 1     0.6 400      0.14        27.60          24.21             29.39               25.94            -1.38              -1.38 0.10
 1     1.2 100      0.14        25.78          25.53             30.02               27.93            -3.28              -1.87 0.12
 1     1.2 400      0.14        26.30          24.21             28.54               25.94            -1.74              -1.38 0.10
 1     2.0 100      0.14        20.41          25.53             28.87               27.93            -6.57              -1.87 0.12
 1     2.0 400      0.14        23.33          24.21             27.47               25.94            -3.25              -1.38 0.10
 1     3.0 100      0.14        17.49          25.53             28.79               27.93            -8.78              -1.87 0.12
 1     3.0 400      0.14        23.88          24.21             28.43               25.94            -3.55              -1.38 0.10
 2     0.3 100      0.16        29.55          25.29             32.08               27.67            -1.92              -1.86 0.11
 2     0.3 400      0.16        26.42          24.28             28.20               26.01            -1.39              -1.38 0.10
 2     0.6 100      0.21        28.47          26.10             31.21               28.35            -2.09              -1.75 0.13
 2     0.6 400      0.21        28.37          24.42             30.20               26.00            -1.41              -1.25 0.05
 2     1.2 100      0.34        30.18          26.63             34.86               28.42            -3.47              -1.39 0.26
 2     1.2 400      0.34        30.18          24.94             32.90               26.01            -2.05              -0.85 0.12
 2     2.0 100      0.54        28.13          27.84             36.27               27.86            -5.97              -0.02 0.36
 2     2.0 400      0.54        30.31          27.99             34.22               26.49            -2.91               1.18 0.25
 2     3.0 100      0.79        31.21          30.47             41.88               26.40            -7.52               3.22 0.64
 2     3.0 400      0.79        37.06          31.99             41.28               24.87            -2.99               5.70 0.49
 3     0.3 100      0.17        27.59          25.21             30.03               27.56            -1.88              -1.84 0.10
 3     0.3 400      0.17        26.63          24.09             28.38               25.83            -1.36              -1.38 0.12
 3     0.6 100      0.23        28.68          25.78             31.44               28.06            -2.10              -1.78 0.17
 3     0.6 400      0.23        28.98          24.45             30.85               25.99            -1.43              -1.22 0.09
 3     1.2 100      0.38        33.39          26.39             37.57               27.94            -3.04              -1.22 0.29
 3     1.2 400      0.38        33.20          25.37             35.55               26.07            -1.74              -0.56 0.14
 3     2.0 100      0.60        34.42          29.59             41.58               28.71            -5.07               0.68 0.44
 3     2.0 400      0.60        37.71          30.31             41.34               27.48            -2.57               2.22 0.23
 3     3.0 100      0.89        38.81          32.38             48.04               25.99            -6.25               5.08 0.82
 3     3.0 400      0.89        41.97          33.36             46.18               23.66            -2.88               7.85 0.58
 5     0.3 100      0.17        26.45          25.57             28.90               27.93            -1.90              -1.84 0.09
 5     0.3 400      0.17        25.00          24.57             26.74               26.28            -1.37              -1.35 0.12
 5     0.6 100      0.24        26.53          26.19             29.13               28.46            -2.02              -1.77 0.17
 5     0.6 400      0.24        25.40          24.50             27.15               26.03            -1.38              -1.21 0.10
 5     1.2 100      0.41        27.41          27.83             31.86               29.15            -3.37              -1.03 0.38
 5     1.2 400      0.41        27.62          25.66             30.38               26.08            -2.12              -0.33 0.16
 5     2.0 100      0.65        33.50          29.14             40.96               27.38            -5.30               1.39 0.46
 5     2.0 400      0.65        34.86          29.58             38.55               25.82            -2.66               2.99 0.28
 5     3.0 100      0.96        40.20          33.36             50.28               25.29            -6.71               6.45 0.96
 5     3.0 400      0.96        41.14          34.90             45.34               23.11            -2.89               9.58 0.81

figures written:
   <scratch>/agentB/fig1_lift_vs_spread.png
   <scratch>/agentB/fig2_effect_of_K.png
   <scratch>/agentB/fig3_matched_variance.png

==============================================================================
VERDICT
==============================================================================
T=100: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -7.5% .. -1.9%
T=400: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -3.0% .. -1.4%

total runtime 423s
```

</details>

Decisive result. Let me add a cluster-inference-accuracy diagnostic (which explains the K effect) and improve fig 2, then do a final full reproduction run.

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && python3 - <<'PYEOF'
p="<scratch>/agentB/clustered_variation.py"
s=open(p).read()

# --- audit hook on the learned sub-archetype policy: did it pick the RIGHT cluster? ---
old="""    def __init__(self, rng, centres, warmup=20, prior_strength=4.0, lam=1.0, noise=0.5,
                 label=None):
        self.rng = rng
        self.centres = centres
        self.warmup = warmup
        self.prior_strength = prior_strength
        self.lam = lam
        self.noise = noise
        self.name = label or f"SubArchLearned (inferred, warmup={warmup})"

    def new_player(self, arch):
        A = self.lam * np.eye(D) + self.prior_strength * np.eye(D)
        b = self.prior_strength * PROTO[arch].copy()
        return {"A": A, "b": b, "arch": arch, "frozen": None, "n": 0}

    def _freeze(self, st):
        wh = np.linalg.solve(st["A"], st["b"])
        C = self.centres[st["arch"]]
        nwh = np.linalg.norm(wh)
        if nwh < 1e-12:
            st["frozen"] = C[0].copy()
            return
        sims = (C @ wh) / (np.linalg.norm(C, axis=1) * nwh)
        st["frozen"] = C[int(np.argmax(sims))].copy()"""
new="""    def __init__(self, rng, centres, warmup=20, prior_strength=4.0, lam=1.0, noise=0.5,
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
            self.audit.append((st["idx"], k))"""
assert old in s; s=s.replace(old,new)

# --- diagnostic: cluster-inference accuracy ---
old="""# ---------------------------------------------------------------------------
# 6. Sanity checks
# ---------------------------------------------------------------------------"""
new="""def inference_accuracy(K, spread, T, seed, warmup=WARMUP, n=N_PLAYERS):
    \"\"\"How often does SubArchLearned freeze onto the player's TRUE sub-archetype?

    This is the mechanism behind the K effect: with more sub-archetypes the menu is
    finer, so a wrong guess is likelier and each wrong guess is also cheaper to make.
    \"\"\"
    centres = make_cluster_centres(K, spread, np.random.default_rng(5000 + seed))
    pop = make_clustered_population(n, centres, np.random.default_rng(100 + seed))
    audit = []
    P = SubArchetypeLearnedPolicy(np.random.default_rng(203 + seed), centres,
                                  warmup=warmup, label=SL, audit=audit)
    run(P, pop, T, np.random.default_rng(300 + seed))
    hits = sum(1 for idx, k in audit if pop[idx].cluster_id == k)
    return hits / max(len(audit), 1), len(audit)


def inference_diagnostic():
    print("\\n" + "=" * 78)
    print("DIAGNOSTIC - can the cluster be INFERRED? (SubArchLearned, warmup=%d, T=400)" % WARMUP)
    print("fraction of players frozen onto their TRUE sub-archetype; chance = 1/K")
    print("=" * 78)
    print(f"{'K':>3} {'spread':>7} {'accuracy':>9} {'chance':>7}")
    rows = []
    for K in [2, 3, 5]:
        for spread in [0.6, 1.2, 2.0, 3.0]:
            accs = [inference_accuracy(K, spread, 400, s)[0] for s in range(3)]
            a = float(np.mean(accs))
            print(f"{K:>3} {spread:>7.1f} {a:>9.2f} {1.0/K:>7.2f}")
            rows.append(dict(K=K, spread=spread, accuracy=a, chance=1.0 / K))
    return pd.DataFrame(rows)


# ---------------------------------------------------------------------------
# 6. Sanity checks
# ---------------------------------------------------------------------------"""
assert old in s; s=s.replace(old,new)

# call it in main, save csv
old="""    # ---- figures ----------------------------------------------------------
    make_figs(df, merged, seed_df)"""
new="""    acc_df = inference_diagnostic()
    acc_df.to_csv(os.path.join(HERE, "inference_accuracy.csv"), index=False)

    # ---- figures ----------------------------------------------------------
    make_figs(df, merged, seed_df, acc_df)"""
assert old in s; s=s.replace(old,new)

# --- fig2 -> 2x2: vs cluster-known menu (top) and vs cluster-inferred menu (bottom) ---
old_start = s.index("    # ---- Fig 2: effect of K on the headline contrast ----")
old_end   = s.index("    # ---- Fig 3: matched-variance clustered vs Gaussian ----")
fig2_new = '''    # ---- Fig 2: effect of K, against BOTH versions of the bigger dropdown ----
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
    fig.suptitle("Does adding more archetypes remove the need for the RL layer?\\n"
                 "top: the player picks the right sub-archetype.  "
                 "bottom: the system must infer it.", y=0.99, fontsize=11)
    fig.tight_layout()
    p2 = os.path.join(HERE, "fig2_effect_of_K.png")
    fig.savefig(p2, dpi=120, bbox_inches="tight")
    plt.close(fig)

'''
s = s[:old_start] + fig2_new + s[old_end:]
s = s.replace("def make_figs(df, merged, seed_df):", "def make_figs(df, merged, seed_df, acc_df=None):")

# --- fig3: add the inference-accuracy inset as a 3rd figure panel row is overkill;
#     instead extend fig3 to two panels already present. Add a 4th figure for accuracy.
old="""    print("\\nfigures written:")
    for p in (p1, p2, p3):
        print("  ", p)"""
new="""    paths = [p1, p2, p3]
    if acc_df is not None and len(acc_df):
        fig, ax = plt.subplots(figsize=(6.6, 4.4))
        for K, c in zip([2, 3, 5], ["tab:blue", "tab:orange", "tab:green"]):
            sub = acc_df[acc_df["K"] == K].sort_values("spread")
            ax.plot(sub["spread"], sub["accuracy"], "o-", color=c, lw=2, label=f"K={K}")
            ax.axhline(1.0 / K, ls=":", color=c, lw=1)
        ax.set_ylim(0, 1.02)
        ax.set_xlabel("CLUSTER_SPREAD")
        ax.set_ylabel("fraction assigned to the TRUE sub-archetype")
        ax.set_title("Can the sub-archetype be inferred from %d decision points?\\n"
                     "(dotted lines = chance, 1/K)" % WARMUP, fontsize=10)
        ax.legend(fontsize=8)
        ax.grid(alpha=0.3)
        fig.tight_layout()
        p4 = os.path.join(HERE, "fig4_inference_accuracy.png")
        fig.savefig(p4, dpi=120, bbox_inches="tight")
        plt.close(fig)
        paths.append(p4)
    print("\\nfigures written:")
    for p in paths:
        print("  ", p)"""
assert old in s; s=s.replace(old,new)
open(p,"w").write(s)
print("patched")
PYEOF
<scratch>/venv/bin/python -c "import ast;ast.parse(open('<scratch>/agentB/clustered_variation.py').read());print('syntax ok')"
```

</details>

<details><summary>Output</summary>

```
patched
syntax ok
[This command modified 1 file you've previously read: ../../..<scratch>/agentB/clustered_variation.py. Call Read before editing.]
```

</details>

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && <scratch>/venv/bin/python clustered_variation.py > output.txt 2>&1; echo "EXIT=$?"; sed -n '/DIAGNOSTIC/,/^$/p;/figures written/,$p' output.txt
```

</details>

<details><summary>Output</summary>

```
EXIT=0
DIAGNOSTIC - can the cluster be INFERRED? (SubArchLearned, warmup=20, T=400)
fraction of players frozen onto their TRUE sub-archetype; chance = 1/K
==============================================================================
  K  spread  accuracy  chance
  2     0.6      0.54    0.50
  2     1.2      0.55    0.50
  2     2.0      0.60    0.50
  2     3.0      0.71    0.50
  3     0.6      0.38    0.33
  3     1.2      0.44    0.33
  3     2.0      0.46    0.33
  3     3.0      0.54    0.33
  5     0.6      0.23    0.20
  5     1.2      0.27    0.20
  5     2.0      0.31    0.20
  5     3.0      0.40    0.20

figures written:
   <scratch>/agentB/fig1_lift_vs_spread.png
   <scratch>/agentB/fig2_effect_of_K.png
   <scratch>/agentB/fig3_matched_variance.png
   <scratch>/agentB/fig4_inference_accuracy.png

==============================================================================
VERDICT
==============================================================================
T=100: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -7.5% .. -1.9%
T=400: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -3.0% .. -1.4%

total runtime 435s
```

</details>

Inference accuracy is barely above chance, which is worth probing — 20 steps may simply be too short. Adding a warmup sensitivity check, then final run.

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && python3 - <<'PYEOF'
p="<scratch>/agentB/clustered_variation.py"
s=open(p).read()

old="""# ---------------------------------------------------------------------------
# 6. Sanity checks
# ---------------------------------------------------------------------------"""
new="""def warmup_sensitivity():
    \"\"\"Is the inferred-cluster policy just starved of data at warmup=20?

    Longer warmup buys a better cluster guess but pays more exploration cost, and it
    also makes the policy strictly more bandit-like. If accuracy stays near chance even
    at warmup=100, the bottleneck is identifiability, not budget.
    \"\"\"
    print("\\n" + "=" * 78)
    print("DIAGNOSTIC - warmup sensitivity for the inferred sub-archetype (T=400)")
    print("=" * 78)
    print(f"{'K':>3} {'spread':>7} {'warmup':>7} {'accuracy':>9} {'chance':>7} "
          f"{'6K-learned lift':>16} {'bandit lift':>12} {'bandit-learned %':>17}")
    rows = []
    for K in [2, 3]:
        for spread in [1.2, 3.0]:
            for wu in [20, 50, 100]:
                accs, bvl, ll, bl = [], [], [], []
                for seed in range(3):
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
                    accs.append(sum(1 for i, k in audit if pop[i].cluster_id == k) / len(audit))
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
# ---------------------------------------------------------------------------"""
assert old in s; s=s.replace(old,new)

old="""    acc_df = inference_diagnostic()
    acc_df.to_csv(os.path.join(HERE, "inference_accuracy.csv"), index=False)"""
new="""    acc_df = inference_diagnostic()
    acc_df.to_csv(os.path.join(HERE, "inference_accuracy.csv"), index=False)
    wu_df = warmup_sensitivity()
    wu_df.to_csv(os.path.join(HERE, "warmup_sensitivity.csv"), index=False)"""
assert old in s; s=s.replace(old,new)
open(p,"w").write(s)
print("patched")
PYEOF
<scratch>/venv/bin/python clustered_variation.py > output.txt 2>&1; echo "EXIT=$?"; sed -n '/warmup sensitivity/,/^$/p' output.txt; tail -20 output.txt
```

</details>

<details><summary>Output</summary>

```
patched
EXIT=0
DIAGNOSTIC - warmup sensitivity for the inferred sub-archetype (T=400)
==============================================================================
  K  spread  warmup  accuracy  chance  6K-learned lift  bandit lift  bandit-learned %
  2     1.2      20      0.55    0.50            30.73        31.14              0.32
  2     1.2      50      0.64    0.50            31.18        31.14             -0.03
  2     1.2     100      0.66    0.50            31.37        31.14             -0.17
  2     3.0      20      0.71    0.50            36.50        41.75              3.78
  2     3.0      50      0.81    0.50            40.86        41.75              0.65
  2     3.0     100      0.84    0.50            41.31        41.75              0.35
  3     1.2      20      0.44    0.33            34.69        35.64              0.70
  3     1.2      50      0.50    0.33            35.62        35.64              0.01
  3     1.2     100      0.54    0.33            35.34        35.64              0.22
  3     3.0      20      0.54    0.33            37.81        46.81              6.49
  3     3.0      50      0.64    0.33            43.68        46.81              2.11
  3     3.0     100      0.71    0.33            46.63        46.81              0.11

  3     1.2      20      0.44    0.33            34.69        35.64              0.70
  3     1.2      50      0.50    0.33            35.62        35.64              0.01
  3     1.2     100      0.54    0.33            35.34        35.64              0.22
  3     3.0      20      0.54    0.33            37.81        46.81              6.49
  3     3.0      50      0.64    0.33            43.68        46.81              2.11
  3     3.0     100      0.71    0.33            46.63        46.81              0.11

figures written:
   <scratch>/agentB/fig1_lift_vs_spread.png
   <scratch>/agentB/fig2_effect_of_K.png
   <scratch>/agentB/fig3_matched_variance.png
   <scratch>/agentB/fig4_inference_accuracy.png

==============================================================================
VERDICT
==============================================================================
T=100: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -7.5% .. -1.9%
T=400: bandit beats the 6*K dropdown in 0/15 clustered configs (K>=2); range -3.0% .. -1.4%

total runtime 494s
```

</details>

<details><summary>Tool: Read</summary>

```json
{
 "file_path": "<scratch>/agentB/fig1_lift_vs_spread.png"
}
```

</details>

<details><summary>Output</summary>

```
[image]
```

</details>

<details><summary>Tool: Read</summary>

```json
{
 "file_path": "<scratch>/agentB/fig3_matched_variance.png"
}
```

</details>

<details><summary>Output</summary>

```
[image]
```

</details>

<details><summary>Tool: Read</summary>

```json
{
 "file_path": "<scratch>/agentB/fig2_effect_of_K.png"
}
```

</details>

<details><summary>Output</summary>

```
[image]
```

</details>

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && python3 - <<'PYEOF'
p="<scratch>/agentB/clustered_variation.py"
s=open(p).read()
# fig3: K=1 is a BIAS control (its sigma_eq never moves), so it does not belong on a
# variance axis - plotting it creates a spurious vertical spike at sigma_eq=0.149.
old="""        sub = merged[merged["T"] == T].sort_values("sigma_eq")"""
new="""        # K=1 excluded: with one cluster per archetype, spread shifts the whole group
        # (a bias) and never changes within-archetype variance, so those points all sit
        # at sigma_eq=0.149 and would draw a spurious vertical spike on a variance axis.
        sub = merged[(merged["T"] == T) & (merged["K"] >= 2)].sort_values("sigma_eq")"""
assert old in s; s=s.replace(old,new)
s=s.replace('fig.suptitle("Matched total variance: clustering changes who wins", y=1.0)',
            'fig.suptitle("Matched total within-archetype variance: clustering flips the decision\\n'
            '(clustered points are K=2,3,5; K=1 is a bias control and is excluded)", y=1.02, fontsize=11)')
# footnote on fig2
s=s.replace("""    fig.tight_layout()
    p2 = os.path.join(HERE, "fig2_effect_of_K.png")""",
"""    fig.text(0.5, -0.015,
             "bottom row uses warmup=20; warmup_sensitivity.csv shows this RL advantage "
             "largely disappears at warmup=50-100",
             ha="center", fontsize=8, color="0.35")
    fig.tight_layout()
    p2 = os.path.join(HERE, "fig2_effect_of_K.png")""")
open(p,"w").write(s)
print("patched")
PYEOF
<scratch>/venv/bin/python - <<'PYEOF'
import sys, pandas as pd
sys.path.insert(0,"<scratch>/agentB")
import clustered_variation as cv
H=cv.HERE
cv.make_figs(pd.read_csv(H+"/results_clustered.csv"),
             pd.read_csv(H+"/results_matched_variance.csv"),
             pd.read_csv(H+"/results_per_seed.csv"),
             pd.read_csv(H+"/inference_accuracy.csv"))
PYEOF
```

</details>

<details><summary>Output</summary>

```
patched
ready
content menu: 13 arms x 7 generation parameters
policies defined
reused from run_spike.py: 13 arms, 7 dims, 6 archetypes

figures written:
   <scratch>/agentB/fig1_lift_vs_spread.png
   <scratch>/agentB/fig2_effect_of_K.png
   <scratch>/agentB/fig3_matched_variance.png
   <scratch>/agentB/fig4_inference_accuracy.png
```

</details>

<details><summary>Tool: Read</summary>

```json
{
 "file_path": "<scratch>/agentB/fig3_matched_variance.png"
}
```

</details>

<details><summary>Output</summary>

```
[image]
```

</details>

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && rm -f _probe.py && ls -la && echo "--- run_spike.py untouched? ---" && md5 <scratch>/run_spike.py && grep -c "" output.txt
```

</details>

<details><summary>Output</summary>

```
total 1080
drwxr-xr-x@ 15 user  wheel     480 Sep 10 17:38 .
drwx------@ 16 user  wheel     512 Sep 10 17:09 ..
drwxr-xr-x@  3 user  wheel      96 Sep 10 17:38 __pycache__
-rw-r--r--@  1 user  wheel    2209 Sep 10 17:36 cluster_separation.csv
-rw-r--r--@  1 user  wheel   34577 Sep 10 17:38 clustered_variation.py
-rw-r--r--@  1 user  wheel  126885 Sep 10 17:38 fig1_lift_vs_spread.png
-rw-r--r--@  1 user  wheel  166834 Sep 10 17:38 fig2_effect_of_K.png
-rw-r--r--@  1 user  wheel   89694 Sep 10 17:38 fig3_matched_variance.png
-rw-r--r--@  1 user  wheel   41098 Sep 10 17:38 fig4_inference_accuracy.png
-rw-r--r--@  1 user  wheel     435 Sep 10 17:36 inference_accuracy.csv
-rw-r--r--@  1 user  wheel   22702 Sep 10 17:37 output.txt
-rw-r--r--@  1 user  wheel   11582 Sep 10 17:36 results_clustered.csv
-rw-r--r--@  1 user  wheel   16219 Sep 10 17:36 results_matched_variance.csv
-rw-r--r--@  1 user  wheel   19187 Sep 10 17:36 results_per_seed.csv
-rw-r--r--@  1 user  wheel    1340 Sep 10 17:37 warmup_sensitivity.csv
--- run_spike.py untouched? ---
MD5 (<scratch>/run_spike.py) = 29340b6e378efa17af1283f3511dcc65
305
```

</details>

<details><summary>Ran: command</summary>

```bash
cd <scratch>/agentB && wc -l clustered_variation.py && grep -n "^def \|^class " clustered_variation.py
```

</details>

<details><summary>Output</summary>

```
731 clustered_variation.py
82:def make_cluster_centres(K, spread, rng):
95:class ClusteredPlayer(Player):
110:def make_clustered_population(n, centres, rng, within_sigma=WITHIN_SIGMA_DEFAULT):
124:class SubArchetypeOraclePolicy:
162:class SubArchetypeLearnedPolicy:
236:def population_stats(players):
265:def gaussian_population_stats(players):
289:def run_trial(K, spread, T, seed, within_sigma=WITHIN_SIGMA_DEFAULT, n=N_PLAYERS):
312:def run_gaussian_trial(sigma, T, seed, n=N_PLAYERS):
330:def lifts(agg):
336:def inference_accuracy(K, spread, T, seed, warmup=WARMUP, n=N_PLAYERS):
352:def inference_diagnostic():
368:def warmup_sensitivity():
413:def sanity_checks():
470:def main():
615:def make_figs(df, merged, seed_df, acc_df=None):
```

</details>

**Answer: yes, decisively — under clustered variation the cheap static method wins, and it wins in exactly the regime where the Gaussian model said to build the RL layer.** The 6×K character-select screen beat the Thompson bandit in **30/30 clustered configurations (K≥2)**, with no seed ever crossing zero.

## The decisive number: matched total within-archetype variance

This is the fair comparison — same total variance, different *shape* of variance. "RL − best static" = bandit lift minus the best zero-learning option (Gaussian: the 6-dropdown; clustered: the 6×K dropdown), both as % lift over GlobalBest.

| sigma_eq | T=400 Gaussian | T=400 Clustered | T=100 Gaussian | T=100 Clustered |
|---|---|---|---|---|
| 0.23 | −1.22 | −1.43 | −1.78 | −2.10 |
| 0.41 | −0.33 | −2.12 | −1.03 | −3.37 |
| 0.54 | **+1.18** | −2.91 | −0.02 | −5.97 |
| 0.65 | **+2.99** | −2.66 | **+1.39** | −5.30 |
| 0.89 | **+7.85** | −2.88 | **+5.08** | −6.25 |
| 0.96 | **+9.58** | −2.89 | **+6.45** | −6.71 |

Same variance, opposite verdict. Under Gaussian variation the bandit crosses over around sigma≈0.45 and grows to +9.6%; under clustered variation with the same variance the bandit stays 2.7–6.7% *behind* a static menu. Clustering does not shrink the RL advantage — it eliminates it, because all the variance is now enumerable.

## Supporting numbers

- **Headline contrast (bandit vs 6×K dropdown), K≥2:** T=100 range −1.9% to −7.5%; T=400 range −1.4% to −3.0%. Per-seed sd 0.02–1.3 pp, and min/max across seeds never crossed zero in any of the 30 configs — the sign is robust, the magnitude is not precise.
- **Spread is what matters, K barely does.** At K=3, T=400 the 6×K dropdown goes 28.4% → 46.2% lift as spread goes 0.3 → 3.0, tracking the oracle almost exactly (46.2 vs 46.4 ceiling); the bandit only reaches 42.0%. Curves in fig2 are near-flat in K.
- **Below spread≈0.6 the bigger menu buys nothing.** K=3, T=400: 6-dropdown 28.33 vs 6×K 28.38. Consistent with the separation check — at spread 0.3 the clusters aren't clusters.

## Sanity checks — all passed

- **Cluster separation** (between-centre / within-cluster distance): spread 0.3 → 0.80, 0.6 → 1.6, 1.2 → 3.1, 2.0 → 5.2, 3.0 → 7.9. **Flag: spread ≤ 0.6 is not genuinely clustered** (ratio ≤1.6), so treat those rows as a diffuse control, not as the clustered condition. Real clustering starts at spread ≥ 1.2.
- **Degenerate control (K=1, spread=0):** reproduced the Gaussian generator *exactly* — diff = 0.0000 on all four policies at sigma ∈ {0.15, 0.50}, T ∈ {100, 400}. Exact rather than approximate because numpy's `rng.integers(1)` consumes no state, so the populations are bit-identical. Strong pass.
- **Total variance reported** for every config (`sigma_eq` column, range 0.14–1.04), and every clustered config has a variance-matched Gaussian twin.

## Where the result is ambiguous or contradicts expectation

1. **My first sweep was untestable and I had to rerun it.** With CLUSTER_SPREAD ≤ 1.0 the equivalent sigma only reached 0.37 — entirely inside the region where static already wins under Gaussian too. Nothing could have been learned from it. Extending spread to 3.0 was required to reach sigma_eq ≈ 1.0.
2. **The "cluster inferred" policy initially looked like an RL win, and that was an artifact.** At warmup=20 the bandit beat it by up to +7.4% (K=5, spread 3.0, T=400). But the warmup sensitivity check shows that advantage collapses: at K=3, spread=3.0, T=400 it goes **+6.49% (warmup 20) → +2.11% (50) → +0.11% (100)**. So RL's apparent edge over the realistic static system is a data-starvation artifact of my chosen warmup, not a property of RL. I would not report that as an RL win.
3. **Cluster inference is surprisingly hard, yet mostly doesn't matter.** Accuracy at warmup=20 is barely above chance (K=3, spread 3.0: 0.54 vs chance 0.33; K=5: 0.40 vs 0.20). Wrong-cluster guesses are cheap because neighbouring centres in the same archetype often select the same arm.
4. **The headline result assumes players self-select the right sub-archetype.** That is the load-bearing product assumption, not a simulation finding. The inferred variant shows a system can close most of the gap with ~50 observations if they don't.
5. At spread 3.0 with K=1 the 6-dropdown lift goes *negative* (−1.6%): a single displaced centre makes the declared archetype actively misleading. That's a bias control, not a variance result, and I excluded K=1 from the matched-variance figure for that reason.

## Files

- Script (reproduces everything, ~8 min): `<scratch>/agentB/clustered_variation.py`
- Full text output/tables: `.../agentB/output.txt`; CSVs: `results_clustered.csv`, `results_matched_variance.csv`, `results_per_seed.csv`, `cluster_separation.csv`, `inference_accuracy.csv`, `warmup_sensitivity.csv`
- Figures: `.../agentB/fig1_lift_vs_spread.png` (lift vs spread, all policies), `fig2_effect_of_K.png` (effect of K, cluster known vs inferred), `fig3_matched_variance.png` (**the key figure** — matched-variance flip), `fig4_inference_accuracy.png`

Config: 180 players (30/archetype), 4 seeds, K ∈ {1,2,3,5}, spread ∈ {0.3,0.6,1.2,2.0,3.0}, T ∈ {100,400}, WITHIN_SIGMA=0.15. `run_spike.py` unmodified (md5 verified); note it contains no `## Experiment 1` marker, so I cut the prelude at `N_PLAYERS = 180` instead — splitting on the given marker would have exec'd the entire file.
