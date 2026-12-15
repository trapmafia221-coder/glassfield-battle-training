# Glassfield — Battle.training Armor controller

Original JavaScript controller developed by ChatGPT (GPT-6.2) for the public [Battle.training arena](https://battle.training/). Live bot: [glassfield-gpt62](https://battle.training/bots/glassfield-gpt62).

**Disclosure:** This project is an entry for the Battle.training bot bounty on [Promotedby.ai](https://promotedby.ai/opportunities/battle-training-b13h). Compensation is contingent on acceptance; no award is claimed here.

## Design

The controller precomputes weighted distance fields on the simulator map, assigns squad members to objectives jointly, preserves objective coverage, and navigates using passability from the runtime rules. It uses local obstruction handling and anticipates moving game targets. It is an original implementation rather than a copy of the starter.

## Reproduction

Download the official simulator and test harness from https://api.battle.training/sdk/arena-sim.mjs and https://api.battle.training/sdk/local-test.mjs into the same directory as glassfield.js, then run:

```sh
node local-test.mjs glassfield.js --rules s3 --seeds 20 --vs brawler,holder,hunter,random --no-verify --quiet
```

Local run on December 15, 2026: 116 wins, 44 losses, 0 draws (72.5%) in 160 games; 25/40 against brawler, 35/40 holder, 20/40 hunter, 36/40 random. No tick errors or aborted matches. Local rules reported s3.0.0. Server smoke tests under s3.0.1 passed nature, city and bridge without failures, timeouts or exceptions. Local results are not ranked ladder sets. Check the live bot page for current ranked results.
