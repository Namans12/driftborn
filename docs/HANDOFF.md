# Where things stand

Last updated: 2026-12-25. Update this file when you finish a piece of work.

## The goal

Find out whether it is worth having a game learn from each player. The current step is a small demo for **internal
testing**, not a release. It ends on a "thanks, more coming soon" screen.

## Done

- **Research:** 8 simulation experiments in the notebook. Learning pays off mainly when players change over time.
- **Demo, playable from start to finish:** Knight or Healer, 24 encounters over three laps, a unique relic, an ending,
  and a results page with export and import.
- **Welcome page** at the root address, with the game at `play.html`. It offers to continue a half-finished walk.
- **Variety:** 36 scenes, three ways to play each of fight, restore and explore, and 18 real conversations.
- **RL:** the best of seven designs that competed on simulated players. See
  [Choosing the RL](superpowers/specs/2026-12-24-playable-rl-demo-design.md#choosing-the-rl) for results and costs.
- **Checks:** 174 tests and all four bot checks passed on 2026-12-25.

## What we know from real play

One informal playtest, before the 36 scenes and the current RL:

- Encounters felt a little repetitive. That is why the scenes, styles and boredom-aware RL were added.
- The title matched how they played.
- Whether the relic feels meaningful varies by person.

No exported session has been looked at yet, so **every RL number so far comes from simulated players**.

## Next

1. **Play one full session** with the current version, then use **Export all** on the results page. Sessions stay in the
   browser they were played in, so export and import them to move them to another device.
2. **Check that session for:**
   - Does it still feel repetitive?
   - "Are the normal times right?" on the results page. The times in `TYPICAL_SECONDS` in
     `game/src/play/clearing.ts` are estimates from scripted play.
   - Do encounters answered "yes" score clearly higher than "no"? If not, fix the engagement score before the RL.
   - Does time spent go with liking? The RL starts out 60% sure that it does not (`kinds` in `SETTINGS`).
3. **Collect at least 15 Natural sessions** before drawing conclusions. The results page says "too early to tell" until
   then.
4. **Then decide what to build:** trading and shared collectibles (needs a server), more characters, or more content.
   Ask the owner. [DECISIONS.md](DECISIONS.md) has what is settled and what is open.

## Known weak spots

- The RL does slightly worse than the fixed menu for players who act just like their character.
- It cannot learn a taste for one particular encounter or pairing, only for traits.
- Nobody has played all 24 encounters by hand since the last big change. Scripts have played every scene to the end, and
  parts were checked in a browser.
- Relics are only unique within one browser. Unique across all players needs a server.
- Desktop only, no sound.

## Which documents to trust

| Document | Status |
|---|---|
| [Demo design](superpowers/specs/2026-12-24-playable-rl-demo-design.md) | Current. Describes the demo as built |
| [DECISIONS.md](DECISIONS.md) | Current, for the full game |
| [GAME_DESIGN.md](../GAME_DESIGN.md) | The original vision. Much of it is not built |
| [Build plans](superpowers/plans) | Finished. History only, and out of date on the RL |
| [Transcript](transcript/README.md) | History of the early discussion |

The competing RL designs are not in the repo, only their results and the previous RL (`game/bots/previous.ts`).
