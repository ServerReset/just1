/* just one! — Bloo-flavoured, component-updated client. No build step. */
(() => {
  "use strict";

  const BASE = "/just1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const view = $("#view");
  const toastEl = $("#toast");
  const netwarn = $("#netwarn");
  const bottombar = $("#bottombar");

  const PHASES = { wait: "lobby", clue: "clues", eliminate: "compare", guess: "guessing", judge: "judging", end: "round over" };
  const STEPS = [["clue", "clues"], ["eliminate", "compare"], ["guess", "guess"], ["judge", "judge"]];
  const PACE_LABEL = { none: "no limit", relaxed: "relaxed", normal: "normal", fast: "fast" };
  const MODES = {
    one: "just one",
    two: "just two",
    schelling: "schelling",
  };
  const MARQUEE = ["one word", "one guess", "duplicates vanish", "everyone helps", "no teams", "no turns", "just one"];

  const S = {
    meta: null,
    room: null,
    name: null,
    token: null,
    state: null,
    es: null,
    spectating: false,
    theme: localStorage.getItem("just1.theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
    joining: false,
    esErrors: 0,
    streamOpen: false,
    repairing: false,
    lastRepair: 0,
    clockOffset: 0,
    swapTimer: null,
    stampPhase: "",
    verdictKey: "",
    lastTickSec: null,
    scoreVals: { correct: 0, wrong: 0, streak: 0, best: 0 },
    intent: "play",
    shellRoom: null,
    fresh: true,
    actionSig: "",
    wordSig: "",
    histSig: "",
    scoreSig: "",
    lastWord: "",
    rows: new Map(),
    sound: true,
  };

  document.documentElement.dataset.theme = S.theme;

  // ── base helpers ────────────────────────────────────────────────────────
  async function api(path, body) {
    const r = await fetch(BASE + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    let data = {};
    try { data = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
    return data;
  }

  const store = (k, v) => { try { localStorage.setItem("just1." + k, v || ""); } catch (e) { /* private */ } };
  const load = (k) => { try { return localStorage.getItem("just1." + k) || ""; } catch (e) { return ""; } };
  S.sound = load("sound") !== "off";
  try { localStorage.removeItem("just1.emoji"); } catch (e) { /* old key */ }
  const phaseLabel = (s) => PHASES[s.phase] || s.phase;
  const setText = (el, v) => { const t = String(v ?? ""); if (el.textContent !== t) el.textContent = t; };
  const setHidden = (el, v) => { if (el.hidden !== v) el.hidden = v; };
  const modeName = (m) => MODES[m] || m || "just one";

  // small form line shared by the landing, the gate and the game
  const field = ({ label, control, hint = "", hintId = "", cls = "" }) =>
    `<div class="field ${cls}"><span class="field-label">${esc(label)}</span>${control}${hint ? `<small class="field-hint"${hintId ? ` id="${hintId}"` : ""}>${esc(hint)}</small>` : ""}</div>`;


  function toast(text, ms = 2400) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  function setOffline(on, detail) {
    netwarn.hidden = !on;
    document.body.classList.toggle("offline", on);
    if (detail) $(".netwarn-copy span", netwarn).textContent = detail;
  }

  function toggleTheme() {
    S.theme = S.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = S.theme;
    store("theme", S.theme);
    updateThemeGlyphs();
  }

  function updateSoundGlyphs() {
    $$("[data-sound-glyph]").forEach((el) => setText(el, S.sound ? "♪" : "×"));
  }

  function toggleSound() {
    S.sound = !S.sound;
    store("sound", S.sound ? "on" : "off");
    updateSoundGlyphs();
    if (S.sound) fanfare();
    toast(S.sound ? "sound on — womp womps included" : "sound off");
  }

  function hueOf(name) {
    let h = 0;
    for (const ch of name || "?") h = (h * 31 + ch.charCodeAt(0)) || 0;
    return Math.abs(h) % 4;
  }

  const mmss = (sec) => `${Math.floor((sec || 0) / 60)}:${String((sec || 0) % 60).padStart(2, "0")}`;

  const DIFF_FALLBACK = [
    { level: 1, label: "easy", hint: "concrete everyday nouns", count: 340 },
    { level: 2, label: "normal", hint: "nouns plus everyday words", count: 490 },
    { level: 3, label: "broad", hint: "the full standard mix", count: 543 },
    { level: 4, label: "hard", hint: "abstract and less common", count: 428 },
    { level: 5, label: "brutal", hint: "the longest advanced words", count: 187 },
  ];

  function setPace(id) {
    const v = ["none", "relaxed", "normal", "fast"].includes(id) ? id : "normal";
    const input = $("#j-pace");
    if (input) input.value = v;
    $$("[data-pace]").forEach((b) => {
      const on = b.dataset.pace === v;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on);
    });
    const active = document.querySelector(`[data-pace="${v}"]`);
    if (active) bump(active, "pop");
  }

  function setIntent(intent) {
    S.intent = intent === "spectate" ? "spectate" : "play";
    const input = $("#j-intent");
    if (input) input.value = S.intent;
    $$("[data-intent]").forEach((b) => {
      const on = b.dataset.intent === S.intent;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on);
    });
    const form = $("#join-form");
    if (form) form.classList.toggle("is-spectate", S.intent === "spectate");
    const submit = $("#joinSubmit");
    if (submit) submit.textContent = S.intent === "spectate" ? "Spectate the room →" : "Join the room →";
  }

  function updateThemeGlyphs() {
    const glyph = S.theme === "dark" ? "☀" : "☾";
    $$("[data-theme-glyph]").forEach((el) => setText(el, glyph));
  }

  function showBottomBar(on) {
    bottombar.hidden = !on;
    document.body.classList.toggle("has-bottombar", on);
  }

  // ── splash ──────────────────────────────────────────────────────────────
  function renderSplash() {
    showBottomBar(true);
    S.shellRoom = null;
    S.state = null;
    document.title = "just one! · one word, one guess";
    const diffs = S.meta?.difficulties || DIFF_FALLBACK;
    const paces = S.meta?.paces || [
      { id: "none", label: "no limit", clue: 0, guess: 0 },
      { id: "relaxed", label: "relaxed", clue: 240, guess: 120 },
      { id: "normal", label: "normal", clue: 120, guess: 60 },
      { id: "fast", label: "fast", clue: 60, guess: 40 },
    ];
    const modes = S.meta?.modes || [
      { id: "one", label: "just one — hide duplicate clues" },
      { id: "two", label: "just two — keep exactly duplicated clues" },
      { id: "schelling", label: "schelling point — keep the most common clue" },
    ];
    const sliderSteps = diffs.map((d) => ({ value: d.level, label: d.label, hint: d.hint + (d.count ? ` · ${d.count} words` : "") }));
    const paceOptions = paces.map((p) => ({ id: p.id, label: p.label, sub: p.id === "none" ? "untimed" : `${mmss(p.clue)} / ${mmss(p.guess)}` }));
    const modeOptions = modes.map((m) => ({ id: m.id, label: m.label }));
    const defaultPace = S.meta?.defaultPace || "normal";
    const roomControl = `<div class="input-dice"><input id="j-room" name="room" maxlength="32" placeholder="pick a room" required><button class="dice" type="button" data-act="dice" title="Surprise me" aria-label="Random room name">⚄</button></div>`;
    const nameControl = `<input id="j-name" name="name" maxlength="24" value="${esc(load("name"))}" placeholder="your name">`;
    const modeControl = UI.select({ id: "modeSelect", inputId: "j-mode", name: "mode", options: modeOptions, value: "one" });
    const moreBody = field({ label: "custom words", control: `<input id="j-custom" name="custom" placeholder="comma, separated">` });

    const ticket = UI.panel({
      cls: "ticket",
      body: `<form id="join-form" class="join-form" autocomplete="off">
        ${UI.segmented({ kind: "intent", value: "play", options: [{ id: "play", label: "Play" }, { id: "spectate", label: "Spectate" }] })}
        <input type="hidden" id="j-intent" name="intent" value="play">
        <div class="field-row">
          ${field({ label: "room", control: roomControl })}
          ${field({ label: "name", control: nameControl, cls: "play-only" })}
        </div>
        ${UI.slider({ id: "diffSlider", inputId: "j-diff", name: "difficulty", min: 1, max: 5, value: 1, label: "difficulty", steps: sliderSteps, cls: "play-only" })}
        ${field({ label: "timer", cls: "play-only", control: `${UI.segmented({ kind: "pace", options: paceOptions, value: defaultPace })}<input type="hidden" id="j-pace" name="pace" value="${esc(defaultPace)}">` })}
        ${field({ label: "mode", cls: "play-only", control: modeControl })}
        <div class="fold-inline play-only">${UI.disclosure({ id: "moreOptions", title: "more options", cls: "mini", body: moreBody })}</div>
        ${UI.button({ label: "Join the room →", type: "submit", cls: "wide-btn", id: "joinSubmit" })}
      </form>`,
    });

    view.innerHTML = `
      <div class="wrap">
        <section class="poster">
          <div class="poster-copy">
            <span class="kicker rise">cooperative word game</span>
            <h1 class="poster-title rise" style="--d:.05s"><span>JUST</span><em>ONE</em><span class="poster-swap"><span class="swap" id="heroSwap"><span>WORD.</span></span></span></h1>
            <p class="poster-lede rise" style="--d:.1s">One word each. Duplicates vanish. Someone guesses.</p>
            <div class="poster-actions rise" style="--d:.16s">${UI.button({ label: "Start a room →", act: "jump-start", size: "lg" })}</div>
          </div>
          ${UI.panel({
            cls: "demo tilt-r rise",
            body: `<span class="kicker">a round, roughly</span>
              <div class="demo-word">APPLE</div>
              <div class="demo-clues"><span>red</span><span class="gone">fruit</span><span>pie</span><span>newton</span></div>
              <p class="demo-note">“fruit” got written twice. <b>Gone.</b></p>
`,
          })}
        </section>
      </div>
      <div class="marquee" aria-hidden="true">
        <div class="marquee-track">
          ${[...MARQUEE, ...MARQUEE].map((w) => `<span>${esc(w)}</span>`).join("")}
        </div>
      </div>
      <section class="join-band wrap" id="joinBand">
        <div class="join-copy">
          <span class="kicker rise">take a seat</span>
          <h2 class="join-title rise">Pick a room. <em>Go.</em></h2>
        </div>
        ${ticket}
      </section>
      <section class="folds wrap">
        ${UI.disclosure({ id: "rulesPanel", title: "How to play", body: UI.rules() })}
        ${UI.disclosure({ id: "privacyPanel", title: "Privacy, allegedly", body: UI.privacy() })}
        ${UI.disclosure({ id: "creditsPanel", title: "Credits", body: UI.credits() })}
      </section>`;
    setPace(defaultPace);
    setIntent("play");
    updateThemeGlyphs();
    setTimeout(() => $$(".rise", view).forEach((el) => el.classList.add("in")), 30);
    startHeroSwap();
  }

  const HERO_WORDS = ["word.", "guess.", "clue.", "shot."];
  function startHeroSwap() {
    clearInterval(S.swapTimer);
    const el = $("#heroSwap");
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    S.swapTimer = setInterval(() => {
      if (!el.isConnected) { clearInterval(S.swapTimer); return; }
      const cur = el.firstElementChild;
      if (!cur) return;
      cur.classList.add("out");
      setTimeout(() => {
        if (!el.isConnected) return;
        i = (i + 1) % HERO_WORDS.length;
        cur.textContent = HERO_WORDS[i];
        cur.classList.remove("out");
      }, 320);
    }, 2600);
  }

  const ROOM_WORDS = ["waffle", "pickle", "pigeon", "moss", "velvet", "toast", "gizmo", "noodle", "biscuit", "sunbeam", "cloud", "banana", "gherkin", "walnut", "socks"];

  function randomRoom() {
    return `${ROOM_WORDS[Math.floor(Math.random() * ROOM_WORDS.length)]}-${1 + Math.floor(Math.random() * 98)}`;
  }

  // ── gate ────────────────────────────────────────────────────────────────
  function renderGate(prefill = "") {
    clearInterval(S.swapTimer);
    showBottomBar(true);
    S.shellRoom = null;
    S.state = null;
    document.title = `join ${S.room || "a room"} · just one!`;
    view.innerHTML = `
      <div class="wrap">
        ${UI.panel({
          cls: "gate tilt",
          body: `<span class="kicker">room</span>
            <h1 class="gate-title">${esc(S.room || "")}</h1>
            <form id="join-form" class="join-form" autocomplete="off">
              ${UI.segmented({ kind: "intent", value: "play", options: [{ id: "play", label: "Play" }, { id: "spectate", label: "Spectate" }] })}
              <input type="hidden" id="j-intent" name="intent" value="play">
              ${field({ label: "name", cls: "play-only", control: `<input id="j-name" name="name" maxlength="24" value="${esc(prefill)}" placeholder="your name">` })}
                    ${UI.button({ label: "Join the room →", type: "submit", cls: "wide-btn", id: "joinSubmit" })}
              <div class="form-foot">${UI.button({ label: "back home", act: "home", tone: "ghost", size: "sm" })}</div>
            </form>`,
        })}
      </div>`;
    setIntent("play");
    updateThemeGlyphs();
    setTimeout(() => $$(".rise", view).forEach((el) => el.classList.add("in")), 30);
  }

  // ── routing / joining ───────────────────────────────────────────────────
  function roomFromPath() {
    const p = location.pathname;
    if (!p.startsWith(BASE + "/room/")) return null;
    let r = p.slice((BASE + "/room/").length).replace(/\/+$/, "");
    try { r = decodeURIComponent(r); } catch (e) { /* keep */ }
    return r.toLowerCase().replace(/[^a-z0-9_-]/g, "") || null;
  }

  async function boot() {
    try { S.meta = await api("/api/meta"); } catch (e) { S.meta = null; }
    const room = roomFromPath();
    if (room) enterRoom(room); else renderSplash();
  }

  function enterRoom(room) {
    S.room = room;
    if (load("room") === room && load("name") && load("token")) {
      S.name = load("name");
      S.token = load("token");
      joinRoom(S.name, null, true).catch(() => renderGate());
    } else {
      renderGate(new URLSearchParams(location.search).get("name") || load("name") || "");
    }
  }

  async function joinRoom(name, opts = null, silent = false) {
    if (S.joining) return;
    S.joining = true;
    try {
      const data = await api("/api/join", {
        room: S.room,
        name: name || "",
        token: S.token || undefined,
        mode: opts?.mode,
        difficulty: opts?.difficulty,
        custom: opts?.custom,
        pace: opts?.pace,
        timer: opts?.timer,
      });
      S.token = data.token;
      S.name = data.name;
      S.spectating = !data.name;
      S.state = data.state;
      S.fresh = true;
      setOffline(false);
      store("room", S.room);
      store("name", S.name || "");
      store("token", S.token);
      connectStream();
      renderRoom();
    } catch (e) {
      if (!silent) toast(e.message || "could not join");
      renderGate(name || "");
    } finally {
      S.joining = false;
    }
  }

  function connectStream() {
    if (S.es) { try { S.es.close(); } catch (e) { /* noop */ } }
    S.esErrors = 0;
    const q = `room=${encodeURIComponent(S.room)}&token=${encodeURIComponent(S.token)}`;
    const es = new EventSource(`${BASE}/api/stream?${q}`);
    S.es = es;
    S.streamOpen = false;
    es.onopen = () => { S.streamOpen = true; S.esErrors = 0; };
    es.addEventListener("state", (ev) => {
      S.esErrors = 0;
      S.streamOpen = true;
      setOffline(false);
      try { S.state = JSON.parse(ev.data); } catch (e) { return; }
      onState();
    });
    es.addEventListener("kicked", () => {
      setOffline(true, "you were removed from this room. returning home…");
      setTimeout(leaveToHome, 900);
    });
    es.onerror = () => {
      S.esErrors += 1;
      S.streamOpen = false;
      setOffline(true, "the game is frozen — trying to reconnect. don’t close this tab.");
      if (S.esErrors > 3) { try { es.close(); } catch (e) { /* noop */ } }
    };
  }

  async function repair() {
    if (S.repairing || !S.room || !S.token) return;
    S.repairing = true;
    S.lastRepair = Date.now();
    try {
      const data = await api("/api/join", { room: S.room, name: S.name || "", token: S.token });
      S.token = data.token;
      S.name = data.name;
      S.state = data.state;
      setOffline(false);
      connectStream();
      renderRoom();
    } catch (e) {
      /* still down; watchdog retries */
    } finally {
      S.repairing = false;
    }
  }

  setInterval(() => {
    if (!S.room || !S.token || S.joining || S.streamOpen) return;
    if (Date.now() - S.lastRepair < 4000) return;
    repair();
  }, 4000);

  function onState() {
    const s = S.state;
    if (!s) return;
    const key = `${s.roundId}:${s.phase}`;
    const prev = `${S.lastRound}:${S.lastPhase}`;
    S.lastRound = s.roundId;
    S.lastPhase = s.phase;
    renderRoom();
  }

  async function act(type, value) {
    if (!S.token) return;
    try {
      const data = await api("/api/action", { room: S.room, token: S.token, type, value });
      S.state = data.state;
      renderRoom();
    } catch (e) {
      if (e.status === 401) { toast("session expired — rejoining"); joinRoom(S.name || "", null, true); }
      else toast(e.message || "that did not work");
    }
  }

  function teardownRoom() {
    if (S.es) { try { S.es.close(); } catch (e) { /* noop */ } }
    S.es = null;
    S.state = null;
    S.token = null;
    S.streamOpen = false;
    S.shellRoom = null;
    S.rows.clear();
    S.actionSig = S.wordSig = S.histSig = S.scoreSig = "";
    S.lastWord = "";
  }

  async function disconnectRoom() {
    const token = S.token, room = S.room;
    teardownRoom();
    if (token && room) { try { await api("/api/leave", { room, token }); } catch (e) { /* noop */ } }
    store("token", "");
  }

  async function leaveToHome() {
    await disconnectRoom();
    S.room = null;
    S.name = null;
    S.spectating = false;
    history.pushState({}, "", BASE + "/");
    renderSplash();
  }

  function openChangeRoom() {
    const form = $('[data-form="change-room"]');
    if (!form) return;
    form.hidden = false;
    const input = form.querySelector("input");
    if (input) { input.value = S.room || ""; input.focus(); input.select(); }
  }

  async function changeRoom(raw) {
    const room = String(raw || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!room || room === S.room) {
      const form = $('[data-form="change-room"]');
      if (form) form.hidden = true;
      return;
    }
    await disconnectRoom();
    S.room = room;
    history.pushState({}, "", `${BASE}/room/${room}`);
    renderGate(S.name || "");
  }

  // ── room shell: built once, updated in parts ────────────────────────────
  const R = {};

  function buildShell() {
    const stats = [
      UI.stat({ label: "nailed it", value: 0, id: "scoreCorrect", tone: "mint" }),
      UI.stat({ label: "nope", value: 0, id: "scoreWrong", tone: "rust" }),
      UI.stat({ label: "streak", value: 0, id: "scoreStreak", tone: "sun" }),
      UI.stat({ label: "best", value: 0, id: "scoreBest", tone: "sky" }),
    ].join("");

    const stage = UI.panel({
      cls: "stage", id: "stageCard",
      body: `
        <span class="phase-stamp" id="phaseStamp" aria-hidden="true"></span>
        <div class="stage-bar">
          <div class="phasebar" id="phasebar"></div>
          <div class="timer-card" id="timer" hidden>
            <svg class="ring" viewBox="0 0 48 48" aria-hidden="true">
              <circle class="ring-bg" cx="24" cy="24" r="19"></circle>
              <circle class="ring-fill" id="timerFill" cx="24" cy="24" r="19"></circle>
            </svg>
            <span class="timer-text"><b id="timerClock">2:00</b><small id="timerPace">normal</small></span>
          </div>
        </div>
        <div class="spotlight">
          <span class="spot-kicker" id="spotKicker">the table is set</span>
          <div class="word-line" id="wordLine"></div>
          <p class="stage-sub" id="statusSub"></p>
        </div>
        <div class="action-box" id="actionBox">
          <div class="action-msg" id="actionMsg"></div>
          <div class="action-controls" id="actionControls"></div>
          <p class="action-hint" id="actionHint" hidden></p>
        </div>`,
    });

    const info = UI.panel({
      cls: "info-card", id: "infoPanel", title: "the room",
      body: `<div class="row-list tight">
        ${UI.row({ cls: "info-row", body: `<b class="row-label">mode</b>`, trail: `<b class="row-value" id="tblMode"></b>` })}
        ${UI.row({ cls: "info-row", body: `<b class="row-label">difficulty</b>`, trail: `<b class="row-value" id="tblDiff"></b>` })}
        ${UI.row({ cls: "info-row", body: `<b class="row-label">timer</b>`, trail: `<b class="row-value" id="tblPace"></b>` })}
      </div>`,
    });

    const log = UI.panel({ cls: "log-card", id: "logPanel", title: "round log", body: `<div id="histList"></div>` });

    const wall = UI.panel({
      cls: "wall", id: "playersCard", title: "the clue wall",
      actions: `<span class="kicker" id="clueCount"></span><span class="kicker" id="specCount"></span>`,
      body: `<div class="p-list" id="plist"></div>`,
    });

    const manage = UI.disclosure({
      id: "roomManage", title: "Room settings", cls: "rail-fold",
      body: `<div class="row-list">
        ${UI.row({ label: "Change room", sub: "move the whole party somewhere else", act: "change", icon: "↗" })}
        <form class="inline-form" data-form="change-room" hidden>
          <input name="room" maxlength="32" placeholder="new room name" autocomplete="off" spellcheck="false">
          ${UI.button({ label: "Move", type: "submit", size: "sm" })}
        </form>
        ${UI.row({ label: "Leave room", sub: "slip out, keep your name", act: "leave", icon: "←" })}
        ${UI.row({ label: "Theme", sub: "lights on or lights out", act: "theme", icon: "☾", glyph: true })}
        ${UI.row({ label: "Sound", sub: "fanfares and womp womps", act: "sound", icon: "♪", glyph: true, glyphKey: "sound" })}
      </div>`,
    });

    const roomRules = UI.disclosure({ id: "roomRules", title: "How to play", cls: "rail-fold", body: UI.rules() });

    view.innerHTML = `
      <div class="wrap room" id="roomRoot">
        <header class="room-top">
          <button class="mini-logo" type="button" data-act="home">just <em>one</em>!</button>
          <div class="room-chip">
            <span class="live-dot" aria-hidden="true"></span>
            <b id="roomName"></b>
            <span class="chip-rule" aria-hidden="true"></span>
            <span class="round-tag" id="roundTag">round 1</span>
            <span class="round-tag ghost" id="specTag" hidden>spectating</span>
          </div>
          ${UI.button({ label: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg> copy invite link`, act: "copy", cls: "copy-link" })}
        </header>

        <div class="scoreboard">${stats}</div>

        <div class="board">
          <div class="board-main">${stage}${wall}</div>
          <aside class="rail">
            ${info}
            ${log}
            ${manage}
            ${roomRules}
          </aside>
        </div>
      </div>`;

    R.stage = $("#stageCard");
    R.roomName = $("#roomName");
    R.roundTag = $("#roundTag");
    R.specTag = $("#specTag");
    R.phasebar = $("#phasebar");
    R.phaseStamp = $("#phaseStamp");
    R.spotKicker = $("#spotKicker");
    R.wordLine = $("#wordLine");
    R.statusSub = $("#statusSub");
    R.actionBox = $("#actionBox");
    R.actionMsg = $("#actionMsg");
    R.actionControls = $("#actionControls");
    R.actionHint = $("#actionHint");
    R.scoreCorrect = $("#scoreCorrect");
    R.scoreWrong = $("#scoreWrong");
    R.scoreStreak = $("#scoreStreak");
    R.scoreBest = $("#scoreBest");
    R.timer = $("#timer");
    R.timerClock = $("#timerClock");
    R.timerPace = $("#timerPace");
    R.timerFill = $("#timerFill");
    R.plist = $("#plist");
    R.tblMode = $("#tblMode");
    R.tblDiff = $("#tblDiff");
    R.tblPace = $("#tblPace");
    R.histList = $("#histList");
    R.specCount = $("#specCount");
    R.clueCount = $("#clueCount");
    R.timerFill.style.strokeDasharray = `${2 * Math.PI * 19}`;
    updateThemeGlyphs();
    updateSoundGlyphs();
    R.phasebar.innerHTML = STEPS.map(([id, label], i) =>
      `<span class="ph" data-step="${id}"><i>${i + 1}</i><b>${label}</b></span>${i < STEPS.length - 1 ? `<span class="phsep" aria-hidden="true"></span>` : ""}`).join("");
    R.steps = $$(".ph", R.phasebar);
  }

  function renderRoom() {
    clearInterval(S.swapTimer);
    showBottomBar(false);
    const s = S.state;
    if (!s) return;
    if (!R.roomName || S.shellRoom !== s.room || S.fresh) {
      buildShell();
      S.shellRoom = s.room;
      S.fresh = false;
      S.rows.clear();
      S.actionSig = S.wordSig = S.histSig = S.scoreSig = "";
      S.lastWord = "";
      S.stampPhase = "";
      S.verdictKey = "";
      S.lastTickSec = null;
      S.scoreVals = { correct: 0, wrong: 0, streak: 0, best: 0 };
    }
    document.title = `${s.room} · round ${s.roundId + 1} · just one!`;
    updateRoom(s);
  }

  function updateRoom(s) {
    setText(R.roomName, s.room);
    setText(R.roundTag, `round ${s.roundId + 1}`);
    setText(R.spotKicker, s.phase === "wait" ? (s.players.length < 2 ? "waiting for someone" : "everyone’s here")
      : s.phase === "end" ? "round over"
        : s.phase === "judge" ? "verdict time"
          : s.phase === "eliminate" ? "duplicates are vanishing"
            : `${s.activePlayer || "someone"} is guessing`);
    R.stage.dataset.tone = s.phase === "end" ? (s.judgment ? "ok" : "no") : "";
    setHidden(R.specTag, !s.spectating);

    let idx = STEPS.findIndex(([id]) => id === s.phase);
    if (s.phase === "end") idx = 3;
    if (s.phase === "wait") idx = -1;
    R.steps.forEach((el, i) => {
      el.classList.toggle("done", i < idx);
      el.classList.toggle("active", i === idx);
    });

    const wkey = [s.phase, s.amActive, s.spectating, s.word, s.guess, s.judgment].join("|");
    if (wkey !== S.wordSig) {
      const isNewWord = s.word && s.word !== S.lastWord;
      R.wordLine.innerHTML = wordLineHTML(s, isNewWord);
      S.wordSig = wkey;
      if (s.word) S.lastWord = s.word;
    }
    setText(R.statusSub, statusSub(s));
    updateScore(s);

    if (s.phase !== S.stampPhase) {
      S.stampPhase = s.phase;
      R.phaseStamp.textContent = phaseLabel(s).toUpperCase();
      R.phaseStamp.classList.remove("show");
      void R.phaseStamp.offsetWidth;
      R.phaseStamp.classList.add("show");
      clearTimeout(R.phaseStamp._t);
      R.phaseStamp._t = setTimeout(() => R.phaseStamp.classList.remove("show"), 1000);
    }

    const a = actionParts(s);
    const asig = [s.phase, s.amActive, s.spectating, !!(s.myClue && s.myClue.trim()),
      s.guess || "", s.judgment, s.players.length, s.activePlayer].join("|");
    if (asig !== S.actionSig) {
      R.actionBox.className = `action-box tone-${a.tone}`;
      R.actionMsg.innerHTML = a.msg;
      R.actionControls.innerHTML = a.controls;
      R.actionHint.textContent = a.hint || "";
      R.actionHint.hidden = !a.hint;
      bump(R.actionBox);
      S.actionSig = asig;
    } else if (R.actionMsg.innerHTML !== a.msg) {
      R.actionMsg.innerHTML = a.msg;
    }

    if (s.phase === "end" && s.judgment !== null) {
      const vk = `${s.roundId}:${s.judgment}`;
      if (vk !== S.verdictKey) {
        S.verdictKey = vk;
        if (s.judgment) {
          confetti();
          fanfare();
          bump(R.stage, "boing");
        } else {
          bump(R.actionBox, "shake");
          bump(R.stage, "womp");
          womp();
        }
      }
    }

    updatePlayers(s);

    setText(R.tblMode, modeName(s.mode));
    setText(R.tblDiff, s.difficultyLabel || "easy");
    setText(R.tblPace, PACE_LABEL[s.timer?.pace] || s.timer?.pace || "normal");
    setText(R.specCount, s.spectators ? `${s.spectators} watching` : "");
    const writers = s.players.filter((p) => p.name !== s.activePlayer);
    const inCount = writers.filter((p) => (s.clues[p.name] || {}).submitted).length;
    setText(R.clueCount, s.phase === "wait" || !writers.length ? "" : `${inCount}/${writers.length} clues in`);
    S.clockOffset = (s.serverNow || Date.now() / 1000) - Date.now() / 1000;
    updateTimer(s);
    updateHistory(s);
  }

  function updateScore(s) {
    const streak = s.stats?.streak || 0;
    const best = s.stats?.best || 0;
    const ssig = `${s.correct}|${s.wrong}|${streak}|${best}`;
    if (ssig === S.scoreSig) return;
    const prev = S.scoreVals;
    countTo(R.scoreCorrect, prev.correct, s.correct);
    countTo(R.scoreWrong, prev.wrong, s.wrong);
    countTo(R.scoreStreak, prev.streak, streak);
    countTo(R.scoreBest, prev.best, best);
    if (prev.correct !== s.correct) bump(R.scoreCorrect.closest(".stat"));
    if (prev.wrong !== s.wrong) bump(R.scoreWrong.closest(".stat"));
    if (prev.streak !== streak) bump(R.scoreStreak.closest(".stat"));
    if (prev.best !== best) bump(R.scoreBest.closest(".stat"));
    S.scoreVals = { correct: s.correct, wrong: s.wrong, streak, best };
    S.scoreSig = ssig;
  }

  function wordLineHTML(s, isNew) {
    const anim = isNew ? " flip" : "";
    if (s.phase === "wait") return `<span class="word-hello">ready when you are</span>`;
    if (s.amActive) {
      if (s.phase === "end") {
        return `<span class="word-label">the word was</span><span class="word-big${anim}">${esc(s.word || "?")}</span>`;
      }
      return `<span class="word-label">your word</span><span class="mystery">?</span>`;
    }
    const label = s.spectating ? "the word is" : "your clue for";
    return `<span class="word-label">${label}</span><span class="word-big${anim}">${esc(s.word || "?")}</span>`;
  }

  function statusSub(s) {
    if (s.phase === "wait") return s.players.length < 2
      ? "Send the link. Someone will wander in."
      : "Start whenever. No ceremony.";
    if (s.amActive) return {
      clue: "Look away. Act natural.",
      eliminate: "The room is scrubbing duplicates.",
      guess: "No pressure. (Pressure.)",
      judge: "The room is deciding your fate.",
      end: s.judgment ? "Nailed it. Go again?" : "That happened. Go again?",
    }[s.phase];
    return {
      clue: "One word. Keep it to yourself.",
      eliminate: "No talking. Eyes on your own clues.",
      guess: "The room holds its breath.",
      judge: "The room has opinions.",
      end: "That was a round.",
    }[s.phase];
  }

  function actionParts(s) {
    let msg = "", controls = "", hint = "", tone = "sun";
    const active = esc(s.activePlayer || "the guesser");
    const myClue = s.myClue && s.myClue.trim() ? s.myClue : "";

    if (s.phase === "wait") {
      msg = s.spectating ? "The room is empty. For now."
        : s.players.length < 2 ? "You’re first in. Send the link."
          : "Everyone’s here. Start it.";
      if (!s.spectating) controls = UI.button({ label: "Start the round", act: "start", size: "lg" });
      tone = "cream";
    } else if (s.phase === "clue") {
      if (s.amActive) {
        msg = "You’re the guesser. Look away.";
        tone = "sky";
      } else if (s.spectating) {
        msg = `The room is writing clues for <b>${active}</b>.`;
        tone = "sky";
      } else if (myClue) {
        msg = `You wrote <b>${esc(myClue)}</b>. Waiting…`;
        tone = "mint";
      } else {
        msg = "Write your one word.";
        controls = `<form class="inputrow" data-form="action">
          <input id="clue-input" name="value" maxlength="40" placeholder="one word" autocomplete="off" spellcheck="false">
          ${UI.button({ label: "Send it", type: "submit" })}
        </form>`;
        hint = "No translations, no homophones, no made-up words.";
        tone = "sun";
      }
    } else if (s.phase === "eliminate") {
      if (s.amActive) msg = "The room is hiding duplicates.";
      else if (s.spectating) msg = "The room is comparing clues.";
      else {
        msg = "Hide the matching clues.";
        controls = UI.button({ label: `Reveal to ${active}`, act: "show" });
      }
      tone = "mint";
    } else if (s.phase === "guess") {
      if (s.amActive) {
        msg = "Make the guess.";
        controls = `<form class="inputrow" data-form="action">
          <input id="clue-input" name="value" maxlength="40" placeholder="your guess" autocomplete="off" spellcheck="false">
          ${UI.button({ label: "Guess", type: "submit" })}
        </form>`;
        tone = "sky";
      } else {
        msg = `<b>${active}</b> is guessing…`;
        tone = "sky";
      }
    } else if (s.phase === "judge") {
      if (s.amActive) msg = `You guessed <b>${esc(s.guess || "")}</b>. Hold still.`;
      else if (s.spectating) msg = `<b>${active}</b> guessed <b>${esc(s.guess || "")}</b>.`;
      else {
        msg = `<b>${active}</b> guessed <b>${esc(s.guess || "")}</b>. Right?`;
        controls = `${UI.button({ label: "Yep", act: "judge-yes", size: "lg" })}${UI.button({ label: "Nope", act: "judge-no", tone: "ghost", size: "lg" })}`;
      }
      tone = "plum";
    } else if (s.phase === "end") {
      const ok = s.judgment === true;
      msg = `${ok ? `<span class="verdict-stamp ok">RIGHT</span>` : `<span class="womp-stamp">womp womp</span>`}<span class="verdict-copy"><b>${esc(s.guess || "")}</b> was ${ok ? "right!" : "wrong."} The word was <b>${esc(s.word || "?")}</b>.</span>`;
      if (s.amActive && !ok) controls = UI.button({ label: "Guess again", act: "again", tone: "ghost" });
      if (!s.spectating) controls += UI.button({ label: "Next round →", act: "next", size: "lg" });
      tone = ok ? "mint" : "cream";
    }

    if (!controls && s.phase !== "wait" && !s.spectating) {
      controls = UI.button({ label: "Skip round", act: "skip", tone: "ghost", size: "sm" });
    }
    return { msg, controls, hint, tone };
  }

  function makeRow(name) {
    const row = document.createElement("div");
    row.className = "row player";
    row.dataset.name = name;
    row.innerHTML = `<span class="row-lead">${UI.avatar(name)}</span>
      <span class="row-text"><span class="player-name"><b class="nm"></b><span class="tags"></span></span><small class="pclue"></small></span>
      <span class="pctrls"></span>`;
    return row;
  }

  function clueParts(s, p) {
    const c = s.clues[p.name] || {};
    const active = p.name === s.activePlayer;
    let text = "", cls = "", key = "";
    if (active) { text = "guesser"; cls = "placeholder"; }
    else if (s.phase === "wait") { text = "ready"; cls = "placeholder"; }
    else if (s.phase === "clue") { text = c.submitted ? "submitted" : "writing…"; cls = c.submitted ? "" : "placeholder"; }
    else if (!c.submitted) { text = "no clue"; cls = "placeholder"; }
    else if (c.clue == null) { text = "hidden"; cls = "hidden"; }
    else { text = c.clue; cls = c.visible === false ? "hidden" : ""; }
    key = [s.phase, c.submitted, c.visible, c.clue, active].join("|");
    let html;
    if (text === "submitted") html = `<span class="clue-pill pending">submitted</span>`;
    else if (c.clue != null && text === c.clue) html = `<span class="clue-pill">${esc(text)}</span>`;
    else html = esc(text);
    return { html, cls, key };
  }

  function flash(row) {
    row.classList.remove("flash");
    void row.offsetWidth;
    row.classList.add("flash");
    clearTimeout(row._flash);
    row._flash = setTimeout(() => row.classList.remove("flash"), 700);
  }

  function updatePlayers(s) {
    const seen = new Set();
    for (const p of s.players) {
      seen.add(p.name);
      let row = S.rows.get(p.name);
      if (!row) {
        row = makeRow(p.name);
        S.rows.set(p.name, row);
        row.classList.add("enter");
        setTimeout(() => row.classList.remove("enter"), 650);
      }
      const active = p.name === s.activePlayer;
      const me = p.name === s.myName;
      const wasActive = row.dataset.active === "1";
      row.classList.toggle("is-active", active);
      if (active && !wasActive) bump(row, "bounce");
      row.dataset.active = active ? "1" : "0";

      const av = row.querySelector(".avatar");
      setText(av, (p.name || "?").slice(0, 1).toUpperCase());
      const avClass = `avatar c${hueOf(p.name)}${p.connected ? "" : " off"}`;
      if (av.className !== avClass) av.className = avClass;
      setText(row.querySelector(".nm"), p.name + (me ? " (you)" : ""));

      const kickInfo = (s.kickVotes || {})[p.name];
      row.classList.toggle("is-vote-target", !!kickInfo);
      const tags = row.querySelector(".tags");
      const tagSig = `${active}|${p.connected}|${kickInfo ? `${kickInfo.votes}/${kickInfo.needed}` : "0"}`;
      if (tags.dataset.sig !== tagSig) {
        tags.innerHTML = `${active ? UI.tag("guesser", "guesser") : ""}${kickInfo ? UI.tag(`kick ${kickInfo.votes}/${kickInfo.needed}`, "vote") : ""}${p.connected ? "" : UI.tag("offline")}`;
        tags.dataset.sig = tagSig;
      }

      const c = clueParts(s, p);
      const pclue = row.querySelector(".pclue");
      if (row.dataset.clueKey !== c.key) {
        pclue.className = `pclue ${c.cls}`;
        pclue.innerHTML = c.html;
        row.dataset.clueKey = c.key;
        if (!active && s.phase !== "wait") flash(row);
      }

      const canToggle = !s.spectating && !s.amActive && s.phase !== "clue" && s.phase !== "wait" &&
        (s.clues[p.name] || {}).submitted && p.name !== s.activePlayer;
      const hidden = (s.clues[p.name] || {}).visible === false;
      const self = p.name === s.myName;
      const voted = !!(kickInfo && kickInfo.voters.includes(s.myName));
      const kickBtn = (!s.spectating && !self)
        ? (kickInfo
          ? UI.button({ label: `${voted ? "voted" : "vote"} ${kickInfo.votes}/${kickInfo.needed}`, act: "kick", name: p.name, tone: voted ? "danger" : "plain", size: "xs", cls: "kick" })
          : UI.button({ label: "vote kick", act: "kick", name: p.name, tone: "plain", size: "xs", cls: "kick" }))
        : "";
      const ctrlSig = `${canToggle}|${hidden}|${s.spectating}|${self}|${kickInfo ? `${kickInfo.votes}/${kickInfo.needed}/${voted}` : "0"}`;
      const ctrls = row.querySelector(".pctrls");
      if (ctrls.dataset.sig !== ctrlSig) {
        ctrls.innerHTML = `${canToggle ? UI.button({ label: hidden ? "show" : "hide", act: "toggle", name: p.name, tone: hidden ? "sun" : "plain", size: "xs" }) : ""}${kickBtn}`;
        ctrls.dataset.sig = ctrlSig;
      }

    }
    for (const [name, row] of [...S.rows]) {
      if (!seen.has(name)) { row.remove(); S.rows.delete(name); }
    }
    // put rows in order, touching nothing that is already in place
    let prev = null;
    for (const p of s.players) {
      const row = S.rows.get(p.name);
      const expected = prev ? prev.nextSibling : R.plist.firstChild;
      if (row !== expected) R.plist.insertBefore(row, expected || null);
      prev = row;
    }
  }

  function updateTimer(s) {
    const t = s.timer;
    if (!t || !t.on || !t.endsAt) {
      R.timer.hidden = true;
      R.timer.classList.remove("warn", "crit");
      S.lastTickSec = null;
      return;
    }
    R.timer.hidden = false;
    setText(R.timerPace, PACE_LABEL[t.pace] || t.pace || "normal");
    tickTimer();
  }

  function tickTimer() {
    const s = S.state;
    const t = s && s.timer;
    if (!t || !t.on || !t.endsAt) return;
    const left = Math.max(0, t.endsAt - (Date.now() / 1000 + S.clockOffset));
    const m = Math.floor(left / 60);
    const sec = Math.floor(left % 60);
    setText(R.timerClock, `${m}:${String(sec).padStart(2, "0")}`);
    R.timerFill.style.strokeDashoffset = `${2 * Math.PI * 19 * (1 - Math.min(1, left / (t.seconds || 1)))}`;
    R.timer.classList.toggle("warn", left <= Math.min(20, (t.seconds || 120) * 0.3));
    R.timer.classList.toggle("crit", left <= 6);
    const tick = Math.ceil(left);
    if (tick !== S.lastTickSec) {
      S.lastTickSec = tick;
      R.timerClock.classList.remove("tick");
      void R.timerClock.offsetWidth;
      R.timerClock.classList.add("tick");
      clearTimeout(R.timerClock._t);
      R.timerClock._t = setTimeout(() => R.timerClock.classList.remove("tick"), 220);
    }
  }

  function countTo(el, from, to) {
    if (!el) return;
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = to;
      return;
    }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 480);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = to; }, 620);
  }

  function bump(el, cls = "bump") {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(el[`_${cls}`]);
    el[`_${cls}`] = setTimeout(() => el.classList.remove(cls), 650);
  }

  setInterval(tickTimer, 250);

  function updateHistory(s) {
    const hsig = s.history.map((h) => `${h.roundId}:${h.guess}:${h.judgment}`).join("|");
    if (hsig === S.histSig) return;
    S.histSig = hsig;
    if (!s.history.length) {
      R.histList.innerHTML = `<p class="empty">no rounds yet. be the first.</p>`;
      return;
    }
    R.histList.innerHTML = `<div class="row-list tight">${s.history.slice().reverse().slice(0, 6).map((h) => UI.row({
      cls: "histrow",
      lead: `<span class="rnum">R${h.roundId + 1}</span>`,
      body: `<b class="hw">${esc(h.word || "?")}</b><small class="hg">${esc(h.activePlayer || "?")} guessed ${esc(h.guess || "—")}</small>`,
      trail: `<span class="verdict ${h.judgment ? "ok" : "no"}">${h.judgment ? "right" : "wrong"}</span>`,
    })).join("")}</div>`;
  }

  // ── help folds: the same blocks as the landing ───────────────────────────
  function rulesBody() { return UI.rules(); }

  function openHelp(kind) {
    const roomId = kind === "rules" ? "roomRules" : "roomPrivacy";
    const pageId = kind === "rules" ? "rulesPanel" : "privacyPanel";
    const id = document.getElementById(roomId) ? roomId : (document.getElementById(pageId) ? pageId : null);
    if (id) {
      const el = document.getElementById(id);
      if (!el.classList.contains("open")) UI.toggleDisc(el, true);
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    S.room = null;
    S.state = null;
    history.pushState({}, "", BASE + "/");
    renderSplash();
    setTimeout(() => {
      const el = document.getElementById(pageId);
      if (el) UI.toggleDisc(el, true);
    }, 80);
  }

  // ── extras ──────────────────────────────────────────────────────────────
  let audioCtx = null;
  function audio() {
    if (!S.sound) return null;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }

  function note(ctx, freq, at, dur, type = "triangle", gain = 0.07) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.03);
  }

  function fanfare() {
    const ctx = audio();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(ctx, f, t + i * 0.085, 0.3, "triangle", 0.08));
  }

  function womp() {
    const ctx = audio();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 311.13, 261.63, 196].forEach((f, i) => note(ctx, f, t + i * 0.17, 0.34, "sawtooth", 0.05));
  }

  function confetti() {
    const box = document.createElement("div");
    box.className = "confetti";
    const colors = ["var(--sun)", "var(--sky)", "var(--mint)", "var(--rust)", "var(--paper)"];
    for (let i = 0; i < 32; i++) {
      const bit = document.createElement("i");
      bit.style.left = Math.random() * 100 + "vw";
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = (Math.random() * 0.4) + "s";
      bit.style.animationDuration = (1.8 + Math.random() * 1.1) + "s";
      bit.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(bit);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 3400);
  }

  async function copyInvite() {
    const url = location.origin + BASE + "/room/" + encodeURIComponent(S.room || "");
    const me = S.name || "someone";
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "just one!", text: `${me} wants a clue for one word.`, url });
        toast("invite shared");
        return;
      } catch (e) { /* fall through to copy */ }
    }
    const btn = document.querySelector(".copy-link");
    const label = btn ? btn.innerHTML : "";
    try {
      await navigator.clipboard.writeText(url);
      toast("invite link copied — send it to the group");
      if (btn) {
        btn.innerHTML = "✓ link copied";
        btn.classList.add("copied");
        setTimeout(() => { if (btn) { btn.innerHTML = label; btn.classList.remove("copied"); } }, 1600);
      }
      copyBurst(btn);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px";
      document.body.appendChild(ta);
      ta.select();
      let done = false;
      try { done = document.execCommand("copy"); } catch (err) { done = false; }
      ta.remove();
      toast(done ? "invite link copied" : url, done ? 2400 : 9000);
    }
  }

  function tapBurst(x, y, n = 6) {
    const box = document.createElement("div");
    box.className = "copy-burst";
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    const colors = ["var(--sun)", "var(--mint)", "var(--sky)", "var(--rust)"];
    for (let i = 0; i < n; i++) {
      const bit = document.createElement("i");
      const a = Math.random() * Math.PI * 2;
      const d = 18 + Math.random() * 24;
      bit.style.setProperty("--dx", `${Math.cos(a) * d}px`);
      bit.style.setProperty("--dy", `${Math.sin(a) * d}px`);
      bit.style.background = colors[i % colors.length];
      bit.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(bit);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 700);
  }

  function copyBurst(el) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const box = document.createElement("div");
    box.className = "copy-burst";
    box.style.left = `${r.left + r.width / 2}px`;
    box.style.top = `${r.top + r.height / 2}px`;
    const colors = ["var(--sun)", "var(--mint)", "var(--sky)", "var(--rust)"];
    for (let i = 0; i < 16; i++) {
      const bit = document.createElement("i");
      const a = Math.random() * Math.PI * 2;
      const d = 40 + Math.random() * 55;
      bit.style.setProperty("--dx", `${Math.cos(a) * d}px`);
      bit.style.setProperty("--dy", `${Math.sin(a) * d}px`);
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = `${Math.random() * 0.08}s`;
      bit.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(bit);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 900);
  }

  // ── events ──────────────────────────────────────────────────────────────
  view.addEventListener("submit", (ev) => {
    const form = ev.target;
    if (!(form instanceof HTMLFormElement)) return;
    ev.preventDefault();
    const data = new FormData(form);
    if (form.id === "join-form") {
      const roomEl = $("#j-room");
      const room = String(data.get("room") || S.room || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!room) { toast("pick a room first"); roomEl?.focus(); return; }
      const name = String(data.get("name") || "").trim();
      const intent = data.get("intent") || S.intent || "play";
      const diffEl = $("#j-diff");
      const paceEl = $("#j-pace");
      const opts = {
        mode: data.get("mode") ? String(data.get("mode")) : undefined,
        difficulty: diffEl ? Number(diffEl.value) : undefined,
        custom: data.get("custom") ? String(data.get("custom")) : undefined,
        pace: paceEl ? paceEl.value : undefined,
      };
      if (room !== S.room || !S.state) {
        S.room = room;
        if (roomFromPath() !== room) history.pushState({}, "", `${BASE}/room/${room}`);
      }
      if (intent === "spectate") joinRoom("", null);
      else joinRoom(name, opts);
    } else if (form.dataset.form === "change-room") {
      changeRoom(data.get("room"));
    } else if (form.dataset.form === "action") {
      const value = String(data.get("value") || "").trim();
      if (!value) return;
      act(S.state.phase === "guess" ? "guess" : "clue", value);
      const el = $("#clue-input");
      if (el) el.value = "";
    }
  });

  const ACTIONS = {
    rules: () => openHelp("rules"),
    privacy: () => openHelp("privacy"),
    home: leaveToHome,
    "jump-start": () => {
      const band = $("#joinBand");
      if (band) band.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => $("#j-room")?.focus(), 350);
    },
    theme: toggleTheme,
    sound: toggleSound,
    copy: copyInvite,
    leave: leaveToHome,
    change: openChangeRoom,
    start: () => act("soft", "clue"),
    next: () => act("soft", "clue"),
    skip: () => act("phase", "clue"),
    show: () => act("phase", "guess"),
    again: () => act("phase", "guess"),
    "judge-yes": () => act("judge", true),
    "judge-no": () => act("judge", false),
    dice: () => {
      const el = $("#j-room");
      if (!el) return;
      el.value = randomRoom();
      el.classList.remove("pop");
      void el.offsetWidth;
      el.classList.add("pop");
      toast(`room: ${el.value}`);
    },
  };

  function handleAct(ev) {
    const btn = ev.target.closest("[data-act]");
    if (!btn) return;
    const name = btn.dataset.act;
    if (name === "toggle") return act("toggle", btn.dataset.name);
    if (name === "kick") {
      act("kick", btn.dataset.name);
      return;
    }
    const fn = ACTIONS[name];
    if (fn) fn();
  }

  bottombar.addEventListener("click", handleAct);

  view.addEventListener("click", (ev) => {
    const intentBtn = ev.target.closest("[data-intent]");
    if (intentBtn) {
      setIntent(intentBtn.dataset.intent);
      return;
    }
    const pace = ev.target.closest("[data-pace]");
    if (pace) {
      setPace(pace.dataset.pace);
      return;
    }
    handleAct(ev);
  });

  document.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-net-reload]")) return location.reload();
  });

  document.addEventListener("pointerdown", (ev) => {
    const btn = ev.target.closest(".btn");
    if (!btn || btn.classList.contains("copy-link") || btn.disabled) return;
    tapBurst(ev.clientX, ev.clientY);
  }, { passive: true });

  window.addEventListener("popstate", () => {
    const room = roomFromPath();
    if (room && room !== S.room) {
      teardownRoom();
      S.room = room;
      enterRoom(room);
    } else if (!room) {
      teardownRoom();
      S.room = null;
      renderSplash();
    }
  });

  window.addEventListener("offline", () => setOffline(true, "your device is offline — the game is frozen."));
  window.addEventListener("online", () => {
    if (S.streamOpen) setOffline(false);
    setTimeout(repair, 300);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && S.room && !S.streamOpen) repair();
  });

  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.addEventListener("pointermove", (ev) => {
      document.documentElement.style.setProperty("--mx", ev.clientX + "px");
      document.documentElement.style.setProperty("--my", ev.clientY + "px");
    }, { passive: true });
  }

  boot();
})();
