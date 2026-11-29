# Components

Everything on the site is built from **three primitives**, four controls, two
atoms and three shared content blocks. If a screen needs something new, extend a
primitive — do not add another component.

```js
UI.button({ label, act, tone, size, type, cls, id })
UI.row({ lead, label, sub, body, trail, icon, act, name, cls, glyph })
UI.panel({ title, kicker, actions, body, cls, id })
```

## The spacing contract

```css
--s1: 4px;  --s2: 8px;  --s3: 12px; --s4: 16px;
--s5: 24px; --s6: 32px; --s7: 48px; --s8: 64px;

--r1: 8px; --r2: 12px; --r3: 16px; --r4: 22px; --r5: 28px; --pill: 999px;

--row-h: 46px; --row-y: 11px; --row-x: 14px; --row-r: 12px; --row-gap: 4px;
```

- Panels: `24px` padding, `22px` radius, `3px` ink border, `6px 6px 0` shadow.
- Blocks inside a screen: `16px` gaps. Items inside a list: `4px` gaps.
- Push-down cadence on the landing and the game: `16px` between top bar,
  scoreboard and board; `48px` between page sections.

## Button

```js
UI.button({ label: "Start the round", act: "start", size: "lg" });
UI.button({ label: "Nope", act: "judge-no", tone: "ghost" });
UI.button({ label: "vote kick", act: "kick", name: "Nel", tone: "plain", size: "xs" });
```

`tone`: `ink` (default) · `ghost` · `sun` · `mint` · `rust` · `plain` · `danger`.
`size`: `xs` · `sm` · `md` · `lg`. Every clickable that is not a row is one of
these, so hover lift, press scale and focus rings are defined once.

## Row — the only stacked line

```js
UI.row({ label: "change room", sub: "move the whole party", act: "change", icon: "↗" });
UI.row({ lead: UI.avatar("Adi"), body: "<b class='nm'></b><small class='pclue'></small>" });
UI.row({ lead: "<i class='rule-num'>1</i>", label: "Write one word", sub: "…" });
```

The same markup renders:

- dropdown options,
- disclosure headers,
- rules steps,
- settings actions,
- player lines on the clue wall,
- round-log entries,
- room facts (`mode` / `difficulty` / `timer`).

It is `display:flex`, `justify-content:space-between`, label left, one glyph
right (`+` folded, `✓` selected, `↗ ← ☾` actions). Buttons hover sun; static
lines do not. Its paddings come only from `--row-*`, so nothing drifts.

## Panel

```js
UI.panel({ title: "round log", body: "<div id='histList'></div>" });
UI.panel({ cls: "ticket", body: formMarkup });
```

One card: ink border, paper fill, `22px` radius, sticker shadow. `UI.stat` is a
panel variant (big serif number over a label) used by the scoreboard.

## Controls

```js
UI.select({ id, inputId, name, options, value });   // no native <select>
UI.slider({ id, inputId, name, min, max, value, steps }); // no input[type=range]
UI.disclosure({ id, title, body, cls, open });      // no <details>
UI.segmented({ kind, options, value });             // intent + pace
```

The select menu is anchored at `top: calc(100% + 6px); left: 0; right: 0`, so it
always hangs from its own button, matches its width and closes on pick, outside
click or Escape. Disclosures animate height and opacity in both directions and
fall back to instant for reduced-motion or hidden tabs.

## Motion and sound

- `--spring: cubic-bezier(0.34, 1.85, 0.5, 1)` is the default easing for
  transforms; hover states lift, lean and scale, `:active` squashes.
- No layout element is rotated. Springiness comes from lift + scale + squash,
  never skew; only the verdict/womp stamps and the phase stamp carry a small
  rotation.
- `.rise` animates `translate`, never `transform`.
- Taps spawn six particles (`tapBurst`), the copy button its own 16.
- Correct verdict: confetti + a four-note fanfare. Wrong verdict: a
  `womp womp` stamp and a four-note descending slide. `Room settings → Sound`
  toggles both (`localStorage.just1.sound`). No audio element, no assets —
  WebAudio oscillators only.

## Gradients

The party layer is CSS only:

- `body` — three large radial washes (sun, sky, mint) over `--paper`.
- `.party-field` — a fixed, slowly drifting confetti dot field at 35% opacity.
- `.panel`, `.disc` — a warm corner radial plus a white→paper linear base.
- `--sun` / `--mint` / `--rust` / `--sky` buttons and stat stubs use 135–145°
  linear gradients; the copy button uses a sun→mint sweep.
- Display italics use gradient text via `background-clip: text`.

Add a new gradient by reusing the palette variables; never hard-code a fifth
accent.

## Atoms and shared content

```js
UI.avatar(name);  UI.tag(text, cls);
UI.rules();       UI.privacy();       UI.credits();
```

`UI.rules()` is the **single** rules block. The landing fold and the in-game
“How to play” fold render the same function, so the wording, numbering and
typography are identical in both places. Add a rule in one file, not two.

## Rules for future work

- No native `<select>`, `<details>`, `<input type=range>`, checkboxes, `prompt`,
  `alert`, `confirm` or modal popups.
- Never animate a popover's `opacity` from 0. Visibility or height only, so an
  open popover can never render blank when a tab throttles rAF.
- Never start an animation at `opacity: 0` for content that must be readable;
  animate scale/rotation only.
- A new list line is a `UI.row`, never a bespoke `<div class="something-row">`.
- A new card is a `UI.panel`.
- A new clickable is a `UI.button`.
- Use the `--s*`, `--r*` and `--row-*` tokens. No one-off pixel gaps.
- The only anchor in the product is the GitHub link in the global footer;
  everything else stays a button.
