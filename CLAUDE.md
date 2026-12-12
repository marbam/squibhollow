# CLAUDE.md

Guidance for Claude Code (and anyone else) working on this repo.

## Project

**Squib Hollow** is the owner's own arena game in the grid-and-bombs genre, inspired by the multiplayer modes of 16-bit console games. It's an original game: its own name, characters (Pip, Morrow, Fennel, Wick), bugs, arenas, art and music. Don't use names, characters, creatures, sprites, level layouts or tunes from existing games. The player is an adult with a keyboard. It runs locally by opening `index.html`, and is also hosted on GitHub Pages at https://marbam.github.io/squibhollow/ (served from `main`, so pushing updates it).

## Running and testing

- **Play:** double-click `index.html`. No server, build step or install.
- **Test:** `npm install` once, then `npm test` (rules and bots in Node, then the page in Chrome with `?seed=1`). Look at `tests/shots/` after visual changes.
- **Balance:** `npm run balance -- <rounds> <level of seat 1> <level of the rest>`. Run it after any change to `bot.js` or the numbers in `data.js`.
- `package.json` is dev tooling only. The game must keep working with no npm install.

## Architecture

Plain scripts (no modules, so `file://` works) on the global `SH` namespace. `SH.game` is exposed for the console and the test.

- `js/util.js`: board size, seeded RNG, safe `localStorage`.
- `js/data.js`: every balance number, characters, bot styles and levels, items, bugs, arenas.
- `js/sim.js`: the whole simulation at 60 ticks a second, with no DOM, so it also runs in Node. It reports through `sim.events`. `SH.trace()` works out where sparks go and is shared with the bots, so new spark rules belong there.
- `js/bot.js`: `forecast()` (what burns when), `explore()` (safe routes through tiles and time), `decide()` (scoring, trap checks, escape checks), `panic()` (no safe route), `SH.think()` (turns the plan into input).
- `js/art.js`: all pictures, drawn with canvas paths. `js/render.js`: the board, effects and HUD.
- `js/sound.js`: Web Audio effects and the music loop.
- `js/game.js`: input, match flow, menus.

## Design decisions

- The owner wants a middle pace: thinking about where to plant and how to avoid other blasts matters more than speed. One player against three bots is the target.
- Bots play by the same rules and inputs as the player, and don't gang up on them.
- Players always stay on the lines between tile centres; `walk()` eases them round corners.
- Bots must keep hunting once the crates are gone. Early versions stood about because walking cost more than hunting was worth.
- After the first play test (2026-12-12) the owner found Bramble too hard and fast, saw the last two bots stalemate, and saw bots swap ends of a burrow for ever. Walking was slowed, fuses lengthened and Bramble eased; the last two bots get bolder (`bold`), the hedge comes early for a duel and closes fully; bots avoid burrows for 5 seconds after using one. `npm run duel` checks all this. The owner then confirmed Bramble feels right, so leave its numbers alone unless asked.
- Pick-ups block sparks (the owner asked for it), even drill sparks.
- Difficulty has to show up in results. Check that one Thorn against three Sprouts wins well over 25%.

## Git

Don't add a `Co-Authored-By` or other Claude attribution lines to commits.
