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

### Components and spacing

- Landing and game: 0 `<select>`, 0 `<details>`, 0 `input[type=range]`,
  0 checkboxes, 0 anchors, 0 `prompt`/`alert`/`confirm`.
- Row contract: `.disc-head`, `.select-opt`, `.rule`, `.player`, `.histrow` and
  `.info-row` all inherit `--row-h: 46px`, `--row-y/x: 11px 14px`,
  `--row-r: 12px`, `--row-gap: 4px`.
- Panel contract: every `.panel` is `padding: 24px`, `radius: 22px`,
  `border: 3px`, `box-shadow: 6px 6px 0`.
- Vertical rhythm on the play screen: `16px` between top bar, scoreboard and
  board; `16px` between stage and clue wall.
- `document.documentElement.scrollWidth === clientWidth` at 1180px and 390px.

### Popovers (regression)

- Every disclosure opens to a non-zero height and stays open after the 380 ms
  animation (`#rulesPanel 380`, `#privacyPanel 173`, `#creditsPanel 44`,
  `#moreOptions 73`, `#roomManage 203`, `#roomRules 587` measured).
- The mode menu is `visibility: visible`, `opacity: 1` and has non-zero height
  the moment it opens; it closes on outside click.
- No popover depends on an opacity transition, so a throttled tab cannot show
  an open-but-blank panel.

### Motion and sound

- Panels report a non-zero rotation (`ticket -0.7°`, `demo 1°`, `kicker -1.6°`);
  stats alternate `-2.4/+1.8/-1.4/+2.2°`; `.copy-link` sits at `1.4°`.
- `--spring` is `cubic-bezier(0.34, 1.85, 0.5, 1)`; `.btn` transitions
  transform and bounces on hover/press.
- A correct verdict adds `.verdict-stamp.ok`, 32 confetti pieces and stage tone
  `ok`; a wrong verdict renders `.womp-stamp` with the text `womp womp`.
- `Room settings → Sound` flips `[data-sound-glyph]` between `♪` and `×` and
  persists `just1.sound`.
- Pointerdown on any `.btn` spawns six `.copy-burst i` particles.
- Privacy: `.policy-big` starts ~22px below the fold's inner top.

### Controls

- Slider tick/keyboard updates the hidden `#j-diff` and label.
- Mode list opens `6px` under its button, matches its width and writes
  `#j-mode`; the selected option carries `✓`.
- Disclosure heads are rows; body animates open and closed.
- Theme row swaps `☾`/`☀` and repaints the page.
- Gradient layer present: body `background-image`, `.panel`, `.stat`, `.stage`,
  `.word-big` and `.copy-link` all report a gradient; `.party-field` animates.

### Landing

- Rules / Privacy / Credits folds render; the rules fold is the same
  `UI.rules()` block used inside the game.
- Play/Spectate hides the name and tuning fields and shows a SPECTATING tag.

### Play screen

- Header holds the logo, live room chip and the sun **copy invite link** button;
  there is no second “manage” button.
- Copy flips to `✓ link copied`, emits the burst and shows a toast.
- Scoreboard has four stubs; the stage has the phase rail, timer ring,
  spotlight and action box; the clue wall lists one `.row` per player.
- The rail holds room facts, round log, **Room settings** and **How to play**.
- Room settings opens three rows; **Change room** reveals an inline input
  (focused, prefilled) and never a native prompt.
- End of round: `RIGHT`/`WRONG` verdict stamp, mint/rust stage tint, confetti on
  a correct guess, history row, `Next round →`.
- Kick: one vote shows `kick 1/N`, target stays; threshold removes the target.
- Bottom bar shows on the landing/gate, hides in the room.
