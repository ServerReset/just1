# just one!

A self-hosted, dependency-free web clone of **Just One**, the cooperative word
game. Live at **[lordreset.duckdns.org/just1](https://lordreset.duckdns.org/just1/)**.
Source: **[github.com/ServerReset/just1](https://github.com/ServerReset/just1)**.

> **Thank you, cjquines.** The game and the original web app are
> [cjquines](https://cjquines.com/)'s. This is a from-scratch rewrite with a
> shared component layer, no native form controls, a server-authoritative clock
> and proportional kick votes. Original: [cjquines/just-one](https://github.com/cjquines/just-one) (MIT).

## What it is

One player guesses; everyone else writes a single-word clue. Any clue written
twice is hidden. The guesser sees only the survivors, guesses, and the room
judges.

## Features

- Rooms with live state over Server-Sent Events. No accounts, cookies, database
  or tracking.
- Difficulty scale (concrete nouns → brutal), three clue modes, custom words.
- Round timer: **no limit**, relaxed, normal, fast; auto-advance and auto-judge
  when a clock runs out.
- Score, streak, best streak, round log.
- Play or **spectate** from one join form.
- **Proportional kicks**: a majority of the other connected players must vote
  (2→1, 3→2, 4→2, 5→3); votes toggle and clear on disconnect.
- A big, sun-yellow **copy invite link** button at the top of the room; it
  swaps to `✓ link copied` and throws an ink-edged confetti burst.
- One **Manage room** fold: change, leave, theme (the stage keeps its own skip).
- Shared UI components with no native `<select>`, `<details>`,
  `<input type=range>` or checkboxes. Dropdown options, disclosure headers and
  Manage actions are all one 44px `UI.row` line with 11/13 padding and a 12px
  radius, and every dropdown is anchored 6px under its own button.
- Everything animated: phase stamps, word flips, count-ups, slider, disclosures,
  timer ring, confetti, verdict shakes.

## Run

Python 3.10+ is enough — no npm, no build step, no database.

```sh
python3 server/server.py        # http://127.0.0.1:4211/just1/
```

Environment:

| Variable | Default | Meaning |
|---|---|---|
| `JUST1_PORT` | `4211` | HTTP port |
| `JUST1_PREFIX` | `/just1` | URL prefix the server accepts |

## Structure

```
client/      index.html, app.js, components.js, style.css, favicon
server/      server.py (HTTP + SSE + game), brain.py (word lists)
tests/       test_e2e.py, test_kick.py, test_timer.py
docs/        ARCHITECTURE, COMPONENTS, API, DEPLOY, TESTING
```

## Test

```sh
python3 tests/test_e2e.py     # 36 assertions over the public URL
python3 tests/test_kick.py    # proportional kick thresholds
python3 tests/test_timer.py   # clock auto-advance / auto-judge
```

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md). Short version: serve `/just1/` through
nginx to `127.0.0.1:4211`, run under s6 (or any supervisor), and back up the
project folder.

## License and thanks

MIT — see [LICENSE](LICENSE). The original game design and web app are
cjquines's; see [THANKS.md](THANKS.md). This project is not affiliated with the
publisher of the Just One board game.
