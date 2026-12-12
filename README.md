# Squib Hollow

A grid-and-fireworks arena game in plain HTML and JavaScript. Four hedgerow neighbours settle things on firework night: you against three computer players, last one standing wins the round.

## Play

**Play online at [marbam.github.io/squibhollow](https://marbam.github.io/squibhollow/).**

Or double-click `index.html` to play locally. No server, build step or install.

| Control | Action |
| --- | --- |
| Arrows / WASD | Move |
| Space | Plant a squib |
| Shift / X / E | Use your bug's skill |
| Enter | Start, next round, or speed up once you're out |
| P / Esc | Pause |
| M / N | Sound / music |

A gamepad works too: stick or d-pad, A to plant, B or X for the skill, Start to pause.

## How it works

- **Squibs** go off after 2.75 seconds. Sparks run in four directions, stop at the first crate or pick-up (burning it), and set off any squib they touch.
- **Crates** hide spare squibs, longer sparks, quick feet, boots (kick squibs), drill powder (sparks go through crates), whistles, and the soggy sock (ten seconds of bad luck, passed on by touch).
- **Bugs.** A whistle calls one to ride. It takes one hit for you, and each has a skill: the cricket leaps, the stag beetle shoves crates and squibs, the snail leaves slime that slows rivals, and the newt is briefly fireproof.
- **Arenas.** The Allotment is plain. The Millrace has a stream that carries squibs. The Warren has linked burrows. The Glasshouse has glass that turns sparks round corners. On Weathervane Hill sparks go further downwind.
- **The hedge** starts closing in after two minutes, or 25 seconds after only two players are left. It closes completely, so a round can't stall. If the last players end up sharing the final tile, whoever got there first wins.

## The rivals

They are ordinary algorithms with no learning and no hidden information about you. Each one forecasts which tiles will burn and when (chain reactions included), searches for routes through space and time that avoid the fire, and only plants if it can still get away. Sprout, Bramble and Thorn differ in how fast they notice and decide, how far they plan, and how well they spot traps. Each character also has its own style: Morrow digs, Fennel hunts, Wick waits.

## Tests

```
npm install
npm test
npm run balance -- 30 2 0
npm run duel -- 20 1
```

`npm test` checks the rules and bots, then drives the real page in headless Chrome (needs Chrome at the default path). Screenshots go to `tests/shots/`. `npm run balance` plays bot-only rounds: rounds per arena, level of the first seat, level of the rest (0 Sprout, 1 Bramble, 2 Thorn). `npm run duel` reports how the last two bots finish rounds, and how often they use burrows.
