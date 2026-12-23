# Adaptive Persona-Driven Game — Design Notes

## Concept

A game where each player gets a world that feels **unique to them**, built on a
shared boilerplate structure. Personalization is driven by (a) a starting
character archetype the player chooses, and (b) an RL/bandit-driven adaptive
system that generates and tunes content based on how the player actually
plays. Archetypes are **starting lenses that drift** based on behavior, not
fixed roles.

Base concept from early design discussion:
- Movement: 4-directional (Stardew Valley–inspired) rather than jump-based.
- Environment feel: inspired by Monster Bash (MS-DOS platformer).
- Core idea: RL model + player-adaptive system + a reward function unique to
  each player based on how they personally want to experience the game.
  Flagged as an area with weak existing research — needs exploration.

## Research findings (existing landscape)

Academic work exists on RL-driven content generation, but nothing combines
persistent per-player persona modeling + structural AND aesthetic adaptation
on a shared boilerplate. Relevant prior work:

- **PCGRL** — RL agents trained as level designers (content generation as a
  sequential decision problem).
- **EDRL / EDPCGRL** (Experience-Driven PCG via RL) — closest cousin to this
  idea; user studies show generators only partially match individual player
  preference — an open, unsolved problem, not a solved one. Suggested future
  work: richer behavioral data, better persona modeling.
- **OPARL** (Online Player-Adaptive PCG via RL) — feature controller reads
  player data → sends control signal → generator personalizes content in
  real time. Architecturally close to this concept, applied narrowly
  (music-driven level generation).
- **PCGRLLM** — uses LLMs to write reward functions for PCGRL agents instead
  of hand-crafted reward shaping.
- Commercial precedent is shallower: Resident Evil 4 (hidden difficulty
  value from performance metrics), Left 4 Dead's AI Director (pacing via
  inferred tension), Shadow of Mordor's Nemesis System (personalized
  narrative memory, patented). None does per-player structural + aesthetic
  environment generation.

**Conclusion:** the persona-modeling + hybrid generation approach is a real
gap, not yet shipped — but also exactly where the hard, still-open research
problems live (persona accuracy, cold start, reward definition).

## Proposed architecture (avoids pure per-user RL, which is impractical)

1. **Offline-trained RL/PCG core** — trained once against a *distribution* of
   persona reward functions (not live per player). Learns "how to build
   content that scores well for persona X."
2. **Per-player persona inference at runtime** — starts from the player's
   chosen starting archetype (solves cold start cleanly), then updates via
   lightweight signals (choices at forks, engagement/lingering, combat vs.
   avoidance, backtracking).
3. **Boilerplate + persona-conditioned generation** — fixed critical path /
   difficulty floor-ceiling; RL/PCG layer conditions on persona vector for
   spacing, density, branching, pacing.
4. **Aesthetic layer, decoupled from RL** — palette, tileset, particle
   density, music intensity chosen by rules/bandit keyed to the same persona
   vector. Much cheaper than having RL learn "make it look good."

### Contextual bandits (the practical "active learning" layer)

Full RL needs long horizons and many episodes — impractical live, per user.
A **contextual bandit** is the shippable version of "the game learns from you
in real time": given context (persona vector, progress), pick between a small
set of pre-generated options (e.g., path A vs. path B), observe an immediate
reward (did they pick it / engage / linger), update the policy. Two-altitude
split:
- RL (offline) designs the *menu* of possible content.
- Bandit (online, per player) personalizes *which* option wins for this
  player.

Explicit feedback loop (e.g., occasional "did you like this area?" prompts)
is a **confirmed decision** for the initial phase — used to bootstrap/
calibrate the implicit signals and help cold start.

### Uniqueness-checking mechanism (from early design discussion)

When a new object/style/path is generated: store generated objects as
embeddings + short text descriptions in a vector DB (RAG-style). Before
finalizing a new asset for a player, run a similarity search against existing
generated ones. If too close, either regenerate with a nudged persona/style
parameter, or keep it but vary surface features (color, name, minor props).
Target a similarity *band*, not zero similarity — some shared "look and feel"
across players is fine/desirable; only near-duplicates should be avoided.
Also useful for diegetic identity markers (player titles/reputation phrases
generated from play history, checked for uniqueness the same way).

## What varies vs. what stays fixed

- **Cheap/early to parametrize:** house appearances, NPC names/colors,
  collectible skins, path layout within a fixed critical route, ambient
  decoration density, color palette/time-of-day mood.
- **Later/expensive:** enemy behavior trees, quest/narrative branching,
  whole biome-level structural generation, dynamically composed music.

Design philosophy (from early discussion): don't force every player into a
wildly different scenario/theme. Aim for worlds that feel personally unique
even with shared underlying structure — let differentiation emerge from
training/generation rather than being a hard rule. Start smaller: objects,
houses, and paths first, not entire environments.

## Character archetypes — starting lenses that drift

Player picks a starting character at game start (2–3 options). Each
archetype owns a **verb**, which defines what kind of content the world
generates around them — not just reskinned themes, but a different
*generation system* per lens (event types differ, not just visuals).

Archetypes are **not fixed roles** — sustained behavior contrary to the
starting archetype should drift the world (and possibly the character's
visual identity/title) toward a different archetype over time. This turns
behavioral drift into a richer personalization signal than simple choice
tracking.

### Archetype roster (initial ideas)

- **Knight** — verb: *protect*. World generates visible threats, NPCs in
  danger, action-forward pacing.
- **Healer** — verb: *restore*. World generates stateful hazards/afflictions
  (poison patches, cursed zones) rather than combat; escalation via spread/
  decay rather than approaching danger.
- **Trickster/Merchant** — verb: *trade/manipulate*. World generates social/
  economic micro-systems — negotiations, deals with delayed consequences,
  reputation-driven pricing.
- **Rebel** — verb: *disrupt/subvert*. World generates authority/surveillance
  structures to sneak past or sabotage (checkpoints, patrols, propaganda).
- **Scholar/Wanderer** — verb: *uncover*. World generates hidden lore,
  puzzle-locked areas, environmental storytelling density.
- **Builder/Caretaker** — verb: *cultivate*. World generates decaying/
  neglected areas that respond to player investment over time (closest link
  to Stardew inspiration).

Suggested first vertical slice: **Knight and Healer** — contrasting event
types (combat/threat vs. state-restoration) stress-test whether the system
truly differentiates generation, not just palette-swaps.

Open question: should drift be allowed toward *any* archetype, or only along
certain adjacency lines (e.g., Knight↔Rebel share the action-forward verb and
might drift quickly; Healer↔Trickster might be "opposite" and drift slowly)?

## First 10 minutes — sketches by archetype

Shared boilerplate rhythm across all archetypes: **spawn → establishing
signal → fork choice → first-verb event → density-appropriate settlement →
mid-point escalation tied to that verb → drift-check.** Same map/critical
path; different event types and framing slotted into each beat.

### Knight
- 0:00 spawn: smoke on horizon, distant cry (visible threat from spawn).
- 0:30 fork: toward smoke (direct) vs. through village (indirect) — first
  bandit decision point (aggressive vs. cautious tendency).
- 1:30 first protect-event: optional NPC-in-danger encounter, easy winnable
  fight; outcome flags the NPC's fate for later memory/drift.
- 3:00 density: low-medium lore, more visible physical threats/obstacles
  along the path.
- 5:00 settlement: sparse/functional interior (blacksmith/barracks), NPC
  reacts to earlier choice.
- 7:00 escalation: distant patrol telegraphed, testing rush-vs-explore.
- 9:00–10:00: intervened + rushed both times → reinforce Knight; avoided
  conflict + explored fully → first drift signal toward Rebel/Scholar.

### Healer
- 0:00 spawn: discolored/wilted patch near spawn, quieter/diagnostic tone.
- 0:30 fork: toward affliction source vs. toward village (milder symptoms
  visible).
- 1:30 first restore-event: environmental puzzle (poisoned well/sick animal)
  — no enemy, a state to reverse.
- 3:00 density: high — lore notes about the blight's cause, affected NPC
  dialogue fragments (uniqueness-checker relevant here, shared blight
  template but distinct per-player lore snippets).
- 5:00 settlement: warm/cluttered interior (apothecary), NPC recovery status
  reflects earlier choice.
- 7:00 escalation: blight visibly spreads if player is slow/avoidant (decay
  pressure vs. Knight's approaching-danger pressure).
- 9:00–10:00: engaged fully with both events → reinforce Healer; rushed past
  to "make progress" → drift toward pragmatic archetypes (Knight/Trickster).

### Trickster/Merchant
- 0:00 spawn: bustling market/crossroads, low-stakes transactional tone.
- 0:30 fork: a deal offered (shortcut/discount/info for a favor) — ambiguous
  fairness; delayed-reward bandit decision point.
- 1:30 first manipulate-event: NPC negotiation (accept/haggle/walk away),
  haggling has upside/downside risk.
- 3:00 density: economic-flavored lore (ledgers, price boards, gossip about
  debts).
- 5:00 settlement: shop/backroom interior, hidden compartment rewards
  snooping, NPC remembers haggling history.
- 7:00 escalation: the 0:30 deal comes due — consequence (debt collector) or
  payoff (real shortcut/discount network), ~10 min after the original choice.
- 9:00–10:00: aggressive haggling + ambiguous deal taken → reinforce
  Trickster; fair prices + declined shady offer → drift toward Knight
  (fairness) or Healer (trust), depending on *how* it was declined.

## Open questions / next steps

- Concrete generation parameters: what does a persona vector + bandit "arms"
  actually contain for the Knight first-10-minutes slice? (proposed next
  deep-dive)
- Decide drift adjacency rules between archetypes.
- Reward definition for the RL/bandit layers: engagement proxies vs.
  explicit choice-as-reward vs. periodic explicit feedback (confirmed to
  keep feedback loop in initial phase).
- IP/patent scan once specific mechanics solidify (Nemesis System precedent).
- Privacy/consent design for behavioral telemetry (GDPR/CCPA) — build in
  from the start.
- Team/timeline scoping still open — affects how much of the phased
  architecture to attempt before a first playable slice.
