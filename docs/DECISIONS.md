# Design decisions

What has been settled for the game so far, what is only proposed, and what is still open. The world and persona
design is in [GAME_DESIGN.md](../GAME_DESIGN.md). The discussion behind each choice is in the
[transcript](transcript/README.md).

## Decided

| Topic | Decision | Ruled out |
|---|---|---|
| World | 2D, 4-directional movement, archetypes that drift with behaviour | Text-only story game |
| Collectibles | Proof-of-event relics, cosmetic skins, living companions | Equipment that changes stats |
| Earning them | Some items only come from real effort or progress | |
| Rarity | How few players triggered the event, designed effort tiers, seasons that close | Random loot-box rolls |
| Ownership | Server ledger, no real money | Blockchain, in-game currency |
| Trading | 1v1 barter at any time, plus seasonal trade shows where bids are bundles of items | Automatic multi-way matching, reputation as a bid unit |
| Families | Grouped by archetype, biome and season | Generative lineage trees |

## Proposed, not yet confirmed

- **Season grid.** Each season is a finite archetype × biome grid (for example 6 × 3 = 18 slots) that closes when the
  season ends. Filling it alone should be close to impossible, which gives people a reason to trade.
- **Live rarity.** Show a count such as "47 of 12,300 players have done this" instead of a fixed rarity label.
- **Uniqueness.** Seed each item from its event history plus a one-time random value, then run the similarity check
  described in GAME_DESIGN.md. The persona vector should only flavour the art: Experiment 6 shows it is too coarse
  to guarantee uniqueness.
- **Want-lists** as a way to see who is looking for what, with no automatic matching.

## What the simulations suggest for the design

- If players drift, the persona model needs a forgetting factor. Without one it cannot change its mind.
- To learn a preference, the game has to ship content that varies along it.
- Healer and Builder get nearly the same content in the simulation. Merge them or push them apart.
- Drift-speed rules between archetypes should come from many seeds or real telemetry, not a single run.

## Open

- How many real players drift, and how fast?
- How different are two players who pick the same archetype, and do they form clusters?
- What gets built after the demo? See [HANDOFF.md](HANDOFF.md).
- How is telemetry consent handled (GDPR/CCPA)?
