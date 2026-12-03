/*
 * static/guide/guide.js
 * =====================
 * Guided tours and clinical-path buttons of the SMILE DSS (texts and logic:
 * dashboards/utils/guide.py, templates/texts/guide.yaml and <dashboard>.yaml).
 * The page embeds <script type="application/json" id="dss-guide">.
 *
 *   - First use: the onboarding tour starts by itself and continues page by
 *     page (country -> participant -> summary -> dashboard selection). It is
 *     remembered in localStorage ("dss-guide-onboarding": done / skipped).
 *   - [data-guide-start] buttons start the tour of the page.
 *   - A step: {target, tab, title, text, click, placement}. The target is a
 *     CSS selector (first VISIBLE match); a step whose target is missing is
 *     skipped; no target = a centred card. tab: that tab is opened first.
 *     click: the step waits for the user to click the target (it leads to
 *     the next page); no "Next" button.
 *   - Skip is always available; Escape skips too.
 *   - Path buttons: at the end of every tab panel, "Click here to ..." to the
 *     next tab, or, after the last tab, to the next dashboard.
 */
(function () {
  "use strict";
  const node = document.getElementById("dss-guide");
  if (!node) return;
  let G;
  try { G = JSON.parse(node.textContent); } catch (e) { return; }
  const KEY = "dss-guide-onboarding";
  const L = Object.assign({ next: "Next", back: "Back", skip: "Skip tour", finish: "Finish", of: "of",
                            start: "Guided tour" }, G.labels || {});

  function store(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  }
  function find(sel) {
    if (!sel) return null;
    let list;
    try { list = document.querySelectorAll(sel); } catch (e) { return null; }
    for (const el of list) if (visible(el)) return el;
    return null;
  }
  function openTab(key) {
    const b = document.querySelector(`[data-tab="${CSS.escape(key)}"]`);
    if (b && b.getAttribute("aria-selected") !== "true") b.click();
  }

  // ------------------------------------------------------------------ the tour
  let ui = null;
  function build() {
    const veil = document.createElement("div");
    veil.className = "guide-spot";
    const card = document.createElement("div");
    card.className = "guide-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-live", "polite");
    card.innerHTML = `
      <div class="guide-card__top"><span class="guide-card__count"></span>
        <button type="button" class="guide-card__skip" data-g="skip">${L.skip} ✕</button></div>
      <h3 class="guide-card__title"></h3><div class="guide-card__text"></div>
      <div class="guide-card__nav"><button type="button" class="guide-btn guide-btn--ghost" data-g="back">← ${L.back}</button>
        <button type="button" class="guide-btn" data-g="next">${L.next} →</button></div>`;
    document.body.append(veil, card);
    return { veil, card };
  }

  function Tour(steps, opts) {
    this.steps = steps.filter((s) => !s.target || s.tab || document.querySelector(s.target));
    this.opts = opts || {};
    this.i = -1;
  }
  Tour.prototype.start = function () {
    if (!this.steps.length) return;
    if (ui) close();
    ui = build();
    ui.tour = this;
    ui.card.querySelector('[data-g="skip"]').onclick = () => this.end(true);
    ui.card.querySelector('[data-g="back"]').onclick = () => this.go(this.i - 1, -1);
    ui.card.querySelector('[data-g="next"]').onclick = () => this.go(this.i + 1, 1);
    this.go(0, 1);
  };
  Tour.prototype.go = function (i, dir) {
    if (i < 0) return;
    if (i >= this.steps.length) return this.end(false);
    const s = this.steps[i];
    if (s.tab) openTab(s.tab);
    const el = s.target ? find(s.target) : null;
    if (s.target && !el) return this.go(i + dir, dir || 1);          // not on this page now: skip it
    this.i = i;
    if (this.clickTarget) { this.clickTarget.removeEventListener("click", this.onClick, true); this.clickTarget = null; }
    const c = ui.card;
    c.querySelector(".guide-card__title").textContent = s.title || "";
    c.querySelector(".guide-card__text").innerHTML = s.text || "";
    c.querySelector(".guide-card__count").textContent = `${i + 1} ${L.of} ${this.steps.length}`;
    c.querySelector('[data-g="back"]').hidden = i === 0;
    const nextBtn = c.querySelector('[data-g="next"]');
    const last = i === this.steps.length - 1;
    nextBtn.hidden = !!s.click;
    nextBtn.textContent = last ? `${this.opts.finish || L.finish} ✓` : `${L.next} →`;
    c.classList.toggle("is-waiting", !!s.click);
    if (s.click && el) {
      this.clickTarget = el;
      this.onClick = () => { if (ui) close(); };       // the page changes; the tour goes on there
      el.addEventListener("click", this.onClick, true);
    }
    this.el = el;
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    place();
    setTimeout(place, 350);
    setTimeout(place, 800);
    (s.click ? c.querySelector('[data-g="skip"]') : nextBtn).focus({ preventScroll: true });
  };
  Tour.prototype.end = function (skipped) {
    close();
    if (this.opts.onEnd) this.opts.onEnd(skipped);
  };

  function close() {
    if (!ui) return;
    const t = ui.tour;
    if (t && t.clickTarget) t.clickTarget.removeEventListener("click", t.onClick, true);
    ui.veil.remove();
    ui.card.remove();
    ui = null;
  }

  function place() {
    if (!ui) return;
    const { veil, card } = ui;
    const el = ui.tour.el;
    const vw = window.innerWidth, vh = window.innerHeight, pad = 8, gap = 14;
    card.style.visibility = "hidden";
    card.style.left = "0px"; card.style.top = "0px";
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (!el || !visible(el)) {
      veil.classList.add("is-full");
      veil.style.cssText = "";
      card.style.left = `${Math.max(12, (vw - cw) / 2)}px`;
      card.style.top = `${Math.max(12, (vh - ch) / 2)}px`;
      card.style.visibility = "visible";
      return;
    }
    veil.classList.remove("is-full");
    const r = el.getBoundingClientRect();
    const top = Math.max(r.top - pad, 4), left = Math.max(r.left - pad, 4);
    const h = Math.min(r.height + 2 * pad, vh - top - 4), w = Math.min(r.width + 2 * pad, vw - left - 4);
    veil.style.cssText = `top:${top}px;left:${left}px;width:${w}px;height:${h}px`;
    let y, x;
    if (top + h + gap + ch <= vh) y = top + h + gap;                 // below
    else if (top - gap - ch >= 0) y = top - gap - ch;               // above
    else y = Math.max(12, vh - ch - 12);                            // over it, at the bottom of the screen
    x = Math.min(Math.max(12, left), vw - cw - 12);
    if (top + h + gap + ch > vh && top - gap - ch < 0 && r.left + r.width + gap + cw <= vw) {   // beside
      x = r.left + r.width + gap; y = Math.min(Math.max(12, top), vh - ch - 12);
    }
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    card.style.visibility = "visible";
  }
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ui) ui.tour.end(true); });

  // ------------------------------------------------------------------ starting
  function runPageTour() {
    const steps = G.tour || [];
    new Tour(steps, { finish: L.finish }).start();
  }
  function runOnboarding() {
    const steps = G.onboarding || [];
    if (!steps.length) return;
    const isLastPage = G.page === "ui";
    new Tour(steps, {
      finish: isLastPage ? L.finish : L.next,
      onEnd: (skipped) => { if (skipped || isLastPage) store(KEY, skipped ? "skipped" : "done"); },
    }).start();
  }
  window.dssGuide = { start: runPageTour, onboarding: () => { store(KEY, null); runOnboarding(); } };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-guide-start]");
    if (!b) return;
    e.preventDefault();
    if (b.dataset.guideStart === "onboarding") window.dssGuide.onboarding();
    else runPageTour();
  });

  // ------------------------------------------------------------------ clinical path button (green "Click here")
  // ONE green button, in the top toolbar next to "Back to main dashboard" (templates: [data-path-slot]). It is the
  // thread through the dashboard: on each tab it points to the next tab, and on the last tab to the next dashboard.
  // It follows the tab the user is on. Without a slot (an old template) it falls back to one button per tab panel.
  function makeCta(text, onClick, href) {
    const a = document.createElement(href ? "a" : "button");
    a.className = "path-next__btn";
    if (href) { a.href = href; } else { a.type = "button"; a.onclick = onClick; }
    a.innerHTML = `<span>${text}</span><span class="path-next__arrow" aria-hidden="true">\u2192</span>`;
    return a;
  }
  function pathButtons() {
    const P = G.path;
    if (!P) return;
    const slot = document.querySelector("[data-path-slot]");
    const bar = document.querySelector("[data-tabs]");
    const tabs = bar ? [...bar.querySelectorAll("[data-tab]")].map((b) => b.dataset.tab) : [];
    const panels = tabs.map((k) => document.querySelector(`[data-tab-panel="${CSS.escape(k)}"]`));
    const hasTabs = tabs.length && panels.every((p) => p);

    if (slot) {                                              // the single toolbar button (the new place)
      const render = () => {
        slot.textContent = "";
        if (!hasTabs) { slot.append(makeCta(P.after.text, null, P.after.url)); return; }
        let i = panels.findIndex((p) => !p.hasAttribute("hidden"));
        if (i < 0) i = 0;
        const nextKey = tabs[i + 1];
        slot.append(nextKey
          ? makeCta(P.tabs[nextKey] || P.default, () => { openTab(nextKey); render();
              bar.scrollIntoView({ block: "start", behavior: "smooth" }); })
          : makeCta(P.after.text, null, P.after.url));
      };
      render();
      if (hasTabs && bar) bar.addEventListener("click", (e) => {
        if (e.target.closest("[data-tab]")) setTimeout(render, 0);   // follow a tab the user clicks
      });
      return;
    }
    // fallback: no slot -> one button at the end of each tab panel (old behaviour)
    function wrapped(text, onClick, href) { const w = document.createElement("div"); w.className = "path-next";
      w.append(makeCta(text, onClick, href)); return w; }
    if (!hasTabs) { const c = document.querySelector(".container"); if (c) c.append(wrapped(P.after.text, null, P.after.url)); return; }
    tabs.forEach((k, i) => {
      const nextKey = tabs[i + 1];
      panels[i].append(nextKey
        ? wrapped(P.tabs[nextKey] || P.default, () => { openTab(nextKey); bar.scrollIntoView({ block: "start", behavior: "smooth" }); })
        : wrapped(P.after.text, null, P.after.url));
    });
  }

  function init() {
    pathButtons();
    const btn = document.querySelector("[data-guide-start]");
    if (btn && G.tour && G.tour.length && !read("dss-guide-seen-" + G.page) && G.page !== "ui") {
      btn.classList.add("is-new");                           // a gentle pulse until this page's tour is opened
    }
    if (btn) btn.addEventListener("click", () => { store("dss-guide-seen-" + G.page, "1"); btn.classList.remove("is-new"); });
    const state = read(KEY);
    if (!state && G.onboarding && G.onboarding.length) { setTimeout(runOnboarding, 400); return; }
    // The per-dashboard tour is the most informative one, so the FIRST of the six dashboards the user opens starts
    // its tour by itself (once, remembered in localStorage). Later dashboards only pulse the "Guided tour" button.
    const DASH = "dss-guide-dash-auto";
    if (btn && G.tour && G.tour.length && G.page !== "ui" && !read(DASH)) {
      store(DASH, "1");
      store("dss-guide-seen-" + G.page, "1");
      if (btn.classList) btn.classList.remove("is-new");
      setTimeout(runPageTour, 500);
    }
  }
  if (document.readyState === "complete") init();
  else window.addEventListener("load", init);
})();
