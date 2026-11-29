/* just one! — shared UI components. No native selects, details, ranges or checkboxes. */
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  const UI = { esc };

  UI.button = ({ label, act, tone = "", size = "", type = "button", cls = "", name = "", id = "" }) =>
    `<button class="btn ${tone} ${size} ${cls}" type="${type}"${id ? ` id="${id}"` : ""}${act ? ` data-act="${esc(act)}"` : ""}${name ? ` data-name="${esc(name)}"` : ""}>${label}</button>`;

  UI.mini = ({ label, act, name = "", cls = "", id = "" }) =>
    `<button class="mini ${cls}" type="button"${id ? ` id="${id}"` : ""} data-act="${esc(act)}"${name ? ` data-name="${esc(name)}"` : ""}>${label}</button>`;

  UI.field = ({ label, control, hint = "", cls = "", tag = "label" }) =>
    `<${tag} class="field ${cls}"><span>${esc(label)}</span>${control}${hint ? `<small class="field-hint">${esc(hint)}</small>` : ""}</${tag}>`;

  UI.stat = ({ label, value = 0, id, tone = "good" }) =>
    `<div class="sticker stat stat-${tone}"><span>${esc(label)}</span><b id="${id}">${value}</b></div>`;

  UI.pill = (text, cls = "") => `<span class="pill ${cls}">${text}</span>`;

  UI.row = ({ label, act, icon = "", name = "", cls = "", glyph = false }) =>
    `<button class="ui-row ${cls}" type="button" data-act="${esc(act)}"${name ? ` data-name="${esc(name)}"` : ""}><span>${esc(label)}</span>${icon ? `<i${glyph ? " data-theme-glyph" : ""}>${esc(icon)}</i>` : ""}</button>`;

  UI.tag = (text, cls = "") => `<span class="tag ${cls}">${esc(text)}</span>`;

  UI.intent = (value = "play") => `<div class="intent" role="tablist" aria-label="Play or spectate">
    <button type="button" class="intent-btn ${value === "play" ? "on" : ""}" data-intent="play" role="tab" aria-selected="${value === "play"}">Play</button>
    <button type="button" class="intent-btn ${value === "spectate" ? "on" : ""}" data-intent="spectate" role="tab" aria-selected="${value === "spectate"}">Spectate</button>
  </div>
  <input type="hidden" id="j-intent" name="intent" value="${value}">`;

  UI.avatar = (name) => {
    let hue = 0;
    for (const ch of name || "?") hue = (hue * 31 + ch.charCodeAt(0)) || 0;
    return `<span class="avatar c${Math.abs(hue) % 4}">${esc((name || "?").slice(0, 1).toUpperCase())}</span>`;
  };

  UI.segmented = ({ kind, options, value }) => `
    <div class="seg" role="radiogroup" aria-label="${esc(kind)}">
      ${options.map((o) => `<button class="seg-btn ${o.id === value ? "on" : ""}" type="button" data-${esc(kind)}="${esc(o.id)}" role="radio" aria-checked="${o.id === value}"><b>${esc(o.label)}</b>${o.sub ? `<i>${esc(o.sub)}</i>` : ""}</button>`).join("")}
    </div>`;

  UI.select = ({ id, inputId, name, options, value }) => {
    const cur = options.find((o) => o.id === value) || options[0];
    return `<div class="select" data-select id="${id}">
      <button type="button" class="select-btn" data-select-btn aria-expanded="false"><span data-select-label>${esc(cur.label)}</span><i>▾</i></button>
      <div class="select-menu" data-select-menu role="listbox">
        ${options.map((o) => `<button type="button" class="ui-row select-opt ${o.id === cur.id ? "on" : ""}" data-select-opt data-value="${esc(o.id)}" role="option" aria-selected="${o.id === cur.id}"><span>${esc(o.label)}</span><i>${o.id === cur.id ? "✓" : ""}</i></button>`).join("")}
      </div>
      <input type="hidden" id="${inputId}" name="${name}" value="${esc(cur.id)}">
    </div>`;
  };

  UI.slider = ({ id, inputId, name, min = 1, max = 5, value = 1, label = "difficulty", steps = [], cls = "" }) => {
    const cur = steps.find((s) => s.value === value) || steps[0];
    const p = (value - min) / (max - min);
    return `<div class="slider-field ${cls}" data-slider id="${id}" data-min="${min}" data-max="${max}">
      <div class="field-head"><span class="field-label">${esc(label)}</span><b class="diff-value" data-slider-label>${esc(cur.label)}</b></div>
      <div class="slider-track" data-slider-track style="--pn:${p}" tabindex="0" role="slider" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" aria-label="${esc(label)}">
        <span class="slider-fill" data-slider-fill></span>
        <span class="slider-thumb" data-slider-thumb><span class="slider-bubble" data-slider-bubble>${esc(cur.label)}</span></span>
      </div>
      <div class="slider-ticks">
        ${steps.map((s) => `<button type="button" class="${s.value === value ? "on" : ""}" data-slider-step="${s.value}" data-label="${esc(s.label)}" data-hint="${esc(s.hint || "")}">${esc(s.label)}</button>`).join("")}
      </div>
      <p class="slider-hint" data-slider-hint>${esc(cur.hint || "")}</p>
      <input type="hidden" id="${inputId}" name="${name}" value="${value}">
    </div>`;
  };

  UI.disclosure = ({ id, title, body, cls = "", open = false }) => `
    <div class="disc fold ${cls} ${open ? "open" : ""}" data-disc id="${id}">
      <button type="button" class="disc-head ui-row" data-disc-head aria-expanded="${open}"><span>${title}</span><i>+</i></button>
      <div class="disc-body"><div class="disc-inner">${body}</div></div>
    </div>`;

  UI.sticker = (content, cls = "", id = "") => `<section class="sticker ${cls}"${id ? ` id="${id}"` : ""}>${content}</section>`;

  // ── slider runtime ──────────────────────────────────────────────────────
  function sliderState(el) {
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const input = el.querySelector("input[type=hidden]");
    return { min, max, input, value: Number(input.value) };
  }

  function setSlider(el, value, fire = true) {
    if (!el) return;
    const { min, max, input } = sliderState(el);
    const v = clamp(Math.round(value), min, max);
    const p = (v - min) / (max - min);
    el.querySelector("[data-slider-track]").style.setProperty("--pn", p);
    el.querySelector("[data-slider-track]").setAttribute("aria-valuenow", v);
    const step = el.querySelector(`[data-slider-step="${v}"]`);
    const label = step ? step.dataset.label : String(v);
    const hint = step ? step.dataset.hint : "";
    const lab = el.querySelector("[data-slider-label]");
    const bub = el.querySelector("[data-slider-bubble]");
    const h = el.querySelector("[data-slider-hint]");
    if (lab) lab.textContent = label;
    if (bub) {
      bub.textContent = label;
      bub.classList.remove("pop");
      void bub.offsetWidth;
      bub.classList.add("pop");
    }
    if (h && h.textContent !== hint) {
      h.textContent = hint;
      h.classList.remove("swap");
      void h.offsetWidth;
      h.classList.add("swap");
    }
    el.querySelectorAll("[data-slider-step]").forEach((b) => b.classList.toggle("on", Number(b.dataset.sliderStep) === v));
    input.value = v;
    if (fire) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function sliderFromPointer(track, clientX) {
    const el = track.closest("[data-slider]");
    const { min, max } = sliderState(el);
    const r = track.getBoundingClientRect();
    const p = clamp((clientX - r.left) / r.width, 0, 1);
    setSlider(el, min + p * (max - min));
  }

  let dragging = null;
  document.addEventListener("pointerdown", (ev) => {
    const track = ev.target.closest("[data-slider-track]");
    if (!track) return;
    dragging = track;
    try { track.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
    sliderFromPointer(track, ev.clientX);
    ev.preventDefault();
  });
  document.addEventListener("pointermove", (ev) => { if (dragging) sliderFromPointer(dragging, ev.clientX); });
  document.addEventListener("pointerup", () => { dragging = null; });
  document.addEventListener("pointercancel", () => { dragging = null; });

  document.addEventListener("keydown", (ev) => {
    const track = ev.target.closest("[data-slider-track]");
    if (!track) return;
    const el = track.closest("[data-slider]");
    const { min, max, value } = sliderState(el);
    let next = value;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") next = value + 1;
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") next = value - 1;
    else if (ev.key === "Home") next = min;
    else if (ev.key === "End") next = max;
    else return;
    ev.preventDefault();
    setSlider(el, next);
  });

  // ── select runtime ──────────────────────────────────────────────────────
  function closeSelect(el) {
    el.classList.remove("open");
    const btn = el.querySelector("[data-select-btn]");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function chooseSelect(el, value, fire = true) {
    const opt = el.querySelector(`[data-select-opt][data-value="${CSS.escape(value)}"]`);
    if (!opt) return;
    el.querySelectorAll("[data-select-opt]").forEach((o) => {
      const on = o === opt;
      o.classList.toggle("on", on);
      o.setAttribute("aria-selected", on);
      const icon = o.querySelector("i");
      if (icon) icon.textContent = on ? "✓" : "";
    });
    const lab = el.querySelector("[data-select-label]");
    if (lab) lab.textContent = (opt.querySelector("span") || opt).textContent;
    const input = el.querySelector("input[type=hidden]");
    input.value = value;
    if (fire) input.dispatchEvent(new Event("change", { bubbles: true }));
    closeSelect(el);
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-select-btn]");
    if (btn) {
      const el = btn.closest("[data-select]");
      const open = !el.classList.contains("open");
      document.querySelectorAll("[data-select].open").forEach(closeSelect);
      el.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open);
      return;
    }
    const opt = ev.target.closest("[data-select-opt]");
    if (opt) {
      chooseSelect(opt.closest("[data-select]"), opt.dataset.value);
      return;
    }
    const step = ev.target.closest("[data-slider-step]");
    if (step) {
      setSlider(step.closest("[data-slider]"), Number(step.dataset.sliderStep));
      return;
    }
    const head = ev.target.closest("[data-disc-head]");
    if (head) {
      toggleDisc(head.closest("[data-disc]"));
      return;
    }
    if (!ev.target.closest("[data-select]")) document.querySelectorAll("[data-select].open").forEach(closeSelect);
  });

  // ── disclosure runtime ──────────────────────────────────────────────────
  function toggleDisc(el, open) {
    if (!el) return;
    const body = el.querySelector(".disc-body");
    const head = el.querySelector("[data-disc-head]");
    const next = open === undefined ? !el.classList.contains("open") : open;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || document.hidden) {
      el.classList.toggle("open", next);
      body.style.height = "";
      body.style.opacity = "";
      head.setAttribute("aria-expanded", next);
      return;
    }
    clearTimeout(el._anim);
    const h = body.scrollHeight;
    if (next) {
      el.classList.add("open");
      body.style.height = "0px";
      body.style.opacity = "0";
      void body.offsetHeight;
      body.style.height = h + "px";
      body.style.opacity = "1";
      el._anim = setTimeout(() => { body.style.height = ""; body.style.opacity = ""; }, 380);
    } else {
      body.style.height = h + "px";
      body.style.opacity = "1";
      void body.offsetHeight;
      el.classList.remove("open");
      body.style.height = "0px";
      body.style.opacity = "0";
      el._anim = setTimeout(() => { body.style.height = ""; body.style.opacity = ""; }, 380);
    }
    head.setAttribute("aria-expanded", next);
  }

  UI.setSlider = (id, value) => setSlider(document.getElementById(id), value);
  UI.setSelect = (id, value) => chooseSelect(document.getElementById(id), value);
  UI.toggleDisc = (idOrEl, open) => toggleDisc(typeof idOrEl === "string" ? document.getElementById(idOrEl) : idOrEl, open);

  window.UI = UI;
})();
