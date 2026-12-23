# Is the archetype drift-adjacency matrix stable across random seeds?
import os
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "results")
os.makedirs(OUT, exist_ok=True)
import matplotlib; matplotlib.use("Agg")
import numpy as np, pandas as pd, itertools
exec(open(os.path.join(HERE, "spike_core.py")).read())
IND_SIGMA = 1.0

def js(p,q):
    m=0.5*(p+q)
    kl=lambda x,y:(lambda mk: float(np.sum(x[mk]*np.log2(x[mk]/y[mk]))))(x>0)
    return 0.5*kl(p,m)+0.5*kl(q,m)

SEEDS=list(range(8))
mats=[]
for s in SEEDS:
    pop=make_population(180, np.random.default_rng(500+s))
    P=ThompsonPersonaPolicy(np.random.default_rng(600+s), use_prior=True)
    r=run(P,pop,400,np.random.default_rng(700+s))
    lo=r["choices"].shape[1]//2
    d={}
    for a in ARCH_NAMES:
        c=np.bincount(r["choices"][r["arch"]==a,lo:].ravel(),minlength=N_ARMS).astype(float)
        d[a]=c/c.sum()
    mats.append({(a,b):js(d[a],d[b]) for a,b in itertools.combinations(ARCH_NAMES,2)})

pairs=list(mats[0].keys())
rows=[]
for p in pairs:
    v=np.array([m[p] for m in mats])
    rows.append({"pair":f"{p[0]}-{p[1]}","mean":v.mean(),"std":v.std(),
                 "min":v.min(),"max":v.max(),"range":v.max()-v.min()})
df=pd.DataFrame(rows).sort_values("mean")
pd.set_option("display.width",200)
print(f"Jensen-Shannon divergence across {len(SEEDS)} seeds (IND_SIGMA=1.0)\n")
print(df.round(3).to_string(index=False))

# Is the rank order stable across seeds?
def rank(x):
    o=np.argsort(np.argsort(x)); return o
R=np.array([rank([m[p] for p in pairs]) for m in mats])
cors=[]
for i in range(len(SEEDS)):
    for j in range(i+1,len(SEEDS)):
        cors.append(np.corrcoef(R[i],R[j])[0,1])
print(f"\nrank-order agreement between seed pairs (Spearman):")
print(f"  mean {np.mean(cors):.3f}   min {np.min(cors):.3f}   max {np.max(cors):.3f}")
print(f"\nmean std across pairs: {df['std'].mean():.3f}  |  mean range: {df['range'].mean():.3f}")
