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

## Select (no native `<select>`)

```js
UI.select({ id: "modeSelect", inputId: "j-mode", name: "mode", value: "one",
  options: [{ id: "one", label: "just one — hide duplicate clues" }] });
```

The button toggles an inline, animated menu. Choosing writes the hidden input
and dispatches `change`, so existing app listeners keep working.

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

Animates height and opacity; falls back to instant open for reduced-motion or
hidden tabs. `.disc.mini` is the sidebar variant.

## Rules

- No native `<select>`, `<details>`, `<input type=range>` or checkboxes.
- All interactive controls are buttons/roles with keyboard support.
- Components do not know the game; they only emit UI events/values.
