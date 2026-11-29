# Components

All primitives live in `client/components.js` and are exposed as `window.UI`.
They render plain HTML with the shared classes in `client/style.css`; the
runtime uses delegated events, so re-rendered screens need no rebinding.

## Buttons and chrome

```js
UI.button({ label: "Start a room →", act: "jump-start", cls: "big" });
UI.button({ label: "copy invite", act: "copy", tone: "ghost", size: "small" });
UI.mini({ label: "rules", act: "rules" });
UI.pill("2+ players");
UI.tag("guesser", "guesser");
UI.avatar("Adi");
```

`data-act` is handled by the app's action table. `UI.mini` is the compact pill
used in player cards and the Manage-room fold.

## Fields

```js
UI.field({ label: "room", control: "<input …>", hint: "Or roll a name.", tag: "div" });
```

`tag: "div"` avoids wrapping buttons in a label. Hints are escaped text.

## Stats and cards

```js
UI.stat({ label: "nailed it", value: 0, id: "scoreCorrect", tone: "good" });
UI.sticker(`<h2 class="panel-title">the room</h2>…`, "info-card", "infoPanel");
```

Tones: `good`, `bad`, `streak`, `best`.

## Segmented choices

```js
UI.segmented({
  kind: "pace",
  value: "normal",
  options: [
    { id: "none", label: "no limit", sub: "untimed" },
    { id: "normal", label: "normal", sub: "2:00 / 1:00" },
  ],
});
```

Renders `data-pace` buttons; the app's `setPace()` owns the selected state and
hidden input. `kind: "intent"` is used by `UI.intent()` for Play/Spectate.

## Row (one look for every list line)

```js
UI.row({ label: "change room", act: "change", icon: "↗" });
UI.row({ label: "theme", act: "theme", icon: "☾", glyph: true });
```

Every stacked line on the site — dropdown options, disclosure headers and the
Manage-room actions — is this one primitive, so they share identical spacing:

```css
--row-h: 44px; --row-y: 11px; --row-x: 13px;
--row-r: 12px; --row-gap: 3px; --row-font: 14px;
```

A row is `display:flex; justify-content:space-between`, so the label sits left
and the right-hand `<i>` carries a glyph: `+` on folded disclosures, `✓` on the
chosen option, an arrow on Manage actions. Hover and the open/selected state
both paint the sun yellow, so the page has exactly one "active line" look.

## Select (no native `<select>`)

```js
UI.select({ id: "modeSelect", inputId: "j-mode", name: "mode", value: "one",
  options: [{ id: "one", label: "just one — hide duplicate clues" }] });
```

The dropdown is a standard anchored menu: `.select-menu` is
`position:absolute; top:calc(100% + 6px); left:0; right:0`, so it always hangs
off the bottom edge of its own button, matches the button width and never sits
inside a collapsed fold. It animates opacity/transform, gets
`visibility:hidden` when closed and closes on outside click or Escape. Options
are `UI.row` lines with a `✓` on the selected one. Choosing writes the hidden
input and dispatches `change`, so existing app listeners keep working.

## Slider (no native `<input type=range>`)

```js
UI.slider({ id: "diffSlider", inputId: "j-diff", name: "difficulty",
  min: 1, max: 5, value: 1, steps: [{ value: 1, label: "easy", hint: "…" }] });
```

Pointer drag, arrow/Home/End keys and tick clicks update `--pn`, the fill,
thumb, bubble, label, hint and hidden input. A pop animation runs on change.

## Disclosure (no native `<details>`)

```js
UI.disclosure({ id: "rulesPanel", title: "Rules, in detail", body: "…" });
UI.toggleDisc("rulesPanel", true);
```

Animates height and opacity in both directions (the close target is applied in
the same frame, so it cannot be skipped by throttling). Falls back to instant
open for reduced-motion or hidden tabs. Headers are `UI.row` lines, so
`.disc.mini` differs only in where it is placed, never in spacing.

## Rules

- No native `<select>`, `<details>`, `<input type=range>` or checkboxes.
- One row system: any new list line uses `UI.row` and the `--row-*` tokens.
- All interactive controls are buttons/roles with keyboard support.
- Components do not know the game; they only emit UI events/values.
