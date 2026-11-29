# API

Base prefix: `/just1`. All responses are JSON unless noted.

## `POST /api/join`

```json
{ "room": "manan", "name": "Adi", "token": "optional", "mode": "one",
  "difficulty": 1, "custom": "", "pace": "normal" }
```

Empty `name` (or omitted) joins as a spectator. Returns:

```json
{ "token": "…", "name": "Adi", "state": { … } }
```

## `POST /api/action`

```json
{ "room": "manan", "token": "…", "type": "clue", "value": "fruit" }
```

Types: `clue`, `guess`, `judge` (bool), `toggle` (player name), `phase`
(`clue`/`guess`), `soft` (`clue`), `kick` (target name = vote).

## `POST /api/leave`

```json
{ "room": "manan", "token": "…" }
```

## `GET /api/state?room=&token=`

Personalised snapshot. 401 for unknown tokens.

## `GET /api/stream?room=&token=`

Server-Sent Events: `event: state` with the snapshot on every change, plus
keepalives. `event: kicked` closes a removed session.

## State fields

`room, phase, roundId, activePlayer, amActive, spectating, myName, word` (hidden
from the active guesser), `guess, judgment, correct, wrong, mode, difficulty,
difficultyLabel, players, spectators, myClue, clues, history, timer, stats,
kickVotes, serverNow`.

- `timer`: `{on, endsAt, seconds, pace}`.
- `stats`: `{rounds, streak, best}`.
- `kickVotes`: `{ target: { votes, needed, voters[] } }`.
- `clues`: `{ player: { clue, visible, submitted } }` — text is withheld from
  the active guesser and during the clue phase.

## `GET /api/meta`

Modes, difficulties, paces (including `none`/no limit), default pace.

## `GET /api/health`

`{ "ok": true, "rooms": n }`.
