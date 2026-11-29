# Architecture

## Shape

```
browser ── HTTPS ── nginx (/just1/) ── 127.0.0.1:4211 ── server/server.py
                                                     ├── in-memory rooms
                                                     └── brain.py word lists
```

- **No database.** Rooms live in a Python dict. Empty rooms are dropped after an
  hour; the process holds all state.
- **Server-Sent Events** carry personalised state to every subscriber
  (`GET /api/stream`). JSON POSTs carry actions.
- **Server-authoritative timer.** A background thread checks each room's
  deadline every 0.4 s and advances the phase.
- **No accounts.** A browser stores its name, room, session token and theme in
  `localStorage`. The server only knows a display name and an opaque token.

## Game state machine

```
wait ──start──> clue ──all clues──> eliminate ──reveal──> guess ──submit──> judge ──verdict──> end
                  │                     │                      │               │
                  └──── clock ──────────┴──── clock ───────────┴──── clock ────┘
```

- `clue`: everyone except the active guesser writes one word.
- `eliminate`: duplicate clues are hidden automatically by the selected mode;
  players can hide more.
- `guess`: the guesser sees only visible clues.
- `judge`: the room confirms right/wrong.
- `end`: any player starts the next round; the guesser rotates.

## Client components

`client/components.js` owns every control that would otherwise be native UI:

- `UI.select` — animated custom listbox for the game mode.
- `UI.slider` — pointer + keyboard slider with fill, bubble and tick labels.
- `UI.disclosure` — height/opacity animated collapsible section.
- `UI.segmented` — Play/Spectate and timer choices.
- `UI.button`, `UI.mini`, `UI.field`, `UI.stat`, `UI.pill`, `UI.tag`,
  `UI.avatar`, `UI.intent`, `UI.sticker`.

`client/app.js` renders the landing, gate and game table from those primitives
and updates only the parts that changed (status, action, each player card,
side panels, log).

See [COMPONENTS.md](COMPONENTS.md) for the API and runtime rules.

## Kicks

`Room.vote_kick(voter, target)` stores a set of voters per target. The required
votes are `max(1, eligible // 2 + 1)` where `eligible` is the number of
connected players excluding the target. Votes toggle; the target and spectators
cannot vote; a disconnect removes that player's votes.

## Timer / pace

`PACES` in `server/server.py`:

| id | clue | eliminate | guess | judge |
|---|---|---|---|---|
| none | 0 | 0 | 0 | 0 |
| relaxed | 240 | 60 | 120 | 60 |
| normal | 120 | 40 | 60 | 40 |
| fast | 60 | 25 | 40 | 25 |

Zero seconds means no deadline (`phase_ends_at = None`); the timer card hides.

## Files

- `server/server.py` — HTTP, SSE, rooms, timer, votes.
- `server/brain.py` — word lists and equivalence.
- `client/components.js` — shared controls + runtime.
- `client/app.js` — screens and live updates.
- `client/style.css` — tokens and layout.
