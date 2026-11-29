# Testing

## End to end

```sh
python3 tests/test_e2e.py
```

Runs 36 assertions against the public HTTPS URL: page/assets, three joins,
timer/stats, hidden word, clues, auto-compare, duplicate hiding, reveal, guess,
judge, scoring, history, spectator, proportional kick vote, auth and SSE.

## Units

```sh
python3 tests/test_kick.py    # 2→1, 3→2, 4→2, 5→3; self-votes; toggles
python3 tests/test_timer.py   # clue/compare/guess/judge expiry and auto-verdict
```

## Manual browser checks

- Landing: 0 `<select>`, 0 `<details>`, 0 `input[type=range]`, 0 anchors.
- Slider tick/keyboard updates the hidden `#j-diff` and label.
- Mode list opens inline and writes `#j-mode`.
- Landing rules/privacy/credits disclosures animate open and closed; the game
  sidebar has rules only (no policy).
- One row system: `.disc-head`, `.select-opt` and `#roomManage .ui-row` all
  measure `padding: 11px 13px`, `min-height: 44px`, `font-size: 14px`,
  `border-radius: 12px`.
- The mode dropdown is outside every fold, sits `6px` below its button, matches
  its width and hit-tests as the top element when open.
- The room top is a 177×48 sun copy button plus a small manage button; the copy
  click flips the label to `✓ link copied` and emits a burst.
- Play/Spectate hides the name/tuning and shows a SPECTATING tag after joining.
- Kick: one vote shows `kick 1/N`, target stays; threshold removes the target.
- Bottom bar shows on the landing/gate, hides in the room.
