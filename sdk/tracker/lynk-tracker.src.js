/* A LynkOmni tracker drawn on your own page, in your own look: an order, a delivery, a repair, a return.
 *
 *   <lynk-tracker src="/my-orders/1042/tracker"></lynk-tracker>
 *   <script src="https://lynkomni.com/developers/tracker/lynk-tracker.en.js" integrity="..." crossorigin="anonymous" defer></script>
 *
 * src is an address on your own server. Your server asks the LynkOmni API with its key and passes on the "tracker" part of the answer;
 * the key never reaches a page. This file asks nobody but you, sets no cookie, keeps nothing and shows only the steps a customer may see.
 * Your page can also hand the answer over itself: document.querySelector("lynk-tracker").tracker = answer.tracker */
(() => {
  "use strict";
  const LANG = "/*@LANG@*/", DIR = "/*@DIR@*/", W = /*@WORDS@*/{}, EVERY_MS = 60000, LONGEST_MS = 900000;
  const say = (k, v = {}) => (W[k] ?? "").replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? "")), el = (tag, part, text) => { const e = document.createElement(tag); if (part) e.setAttribute("part", part); if (text) e.textContent = text; return e; };
  const at = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat(LANG, { dateStyle: "medium", timeStyle: "short" }).format(d); };
  const live = (v) => (v && !v.ended && (v.eta || typeof v.progress === "number") ? v : null);
  const CSS = ":host{display:block;font:inherit;color:inherit;text-align:start}h3{font:inherit;font-weight:700;margin:0 0 .5em}p{margin:0 0 .5em}ol{list-style:none;margin:0;padding:0}li{position:relative;padding-inline-start:2em;padding-block-end:1em}li::before{content:\"\";position:absolute;inset-inline-start:.25em;inset-block-start:.3em;inline-size:.75em;block-size:.75em;box-sizing:border-box;border:2px solid currentColor;border-radius:50%}li[data-done]::before{background:currentColor}li:not(:last-child)::after{content:\"\";position:absolute;inset-inline-start:calc(.625em - 1px);inset-block:1.35em -.1em;border-inline-start:2px solid currentColor;opacity:.35}li[aria-current]{font-weight:700}time{display:block;font-weight:400;font-size:.875em}@media(forced-colors:active){li[data-done]::before{background:CanvasText}}";
  class LynkTracker extends HTMLElement {
    static observedAttributes = ["src"];
    #root = this.attachShadow({ mode: "open" }); #timer = 0; #wait = EVERY_MS; #shown = ""; #ended = false; #see = () => { if (!document.hidden) this.#ask(); };
    connectedCallback() { document.addEventListener("visibilitychange", this.#see); this.#ask(); }
    disconnectedCallback() { document.removeEventListener("visibilitychange", this.#see); clearTimeout(this.#timer); }
    attributeChangedCallback() { this.#ended = false; if (this.isConnected) this.#ask(); }
    set tracker(v) { this.#draw(v); }
    async #ask() {
      clearTimeout(this.#timer); const src = this.getAttribute("src"); if (!src || this.#ended || document.hidden) return;
      try { const r = await fetch(new URL(src, location.href), { headers: { Accept: "application/json" }, credentials: "same-origin" }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(); if (src !== this.getAttribute("src")) return; this.#draw(j.tracker ?? j); this.#wait = EVERY_MS; }
      catch { this.#wait = Math.min(this.#wait * 2, LONGEST_MS); this.dispatchEvent(new CustomEvent("lynk:unreachable", { bubbles: true })); }              // what was shown stays; it asks again later, less often
      if (this.isConnected && !this.#ended) this.#timer = setTimeout(() => this.#ask(), this.#wait);
    }
    #draw(v) {
      if (!v || !Array.isArray(v.steps)) return; const mark = JSON.stringify(v); if (mark === this.#shown) return; const before = this.#shown; this.#shown = mark; this.#ended = v.ended === true;
      const box = el("section", "tracker"), l = live(v) ?? (Array.isArray(v.children) ? v.children.map(live).find(Boolean) : null) ?? null; box.lang = LANG; box.dir = DIR; box.append(el("h3", "title", this.getAttribute("name") || say(`trk_k_${v.kind}`)));
      if (l && l.eta && at(l.eta)) box.append(el("p", l.late ? "time late" : "time", say(l.late ? "trk_late" : "trk_eta", { time: at(l.eta) })));
      if (l && typeof l.progress === "number") box.append(el("p", "progress", say("trk_progress", { pct: Math.round(l.progress * 100) })));
      const list = el("ol", "steps"); for (const s of v.steps) { const word = say(`trk_${s.id}`); if (!word) continue; const li = el("li", s.current ? "step current" : s.done ? "step done" : "step", word); if (s.done) li.dataset.done = ""; if (s.current) li.setAttribute("aria-current", "step"); if (s.done && s.at && at(s.at)) { const w = el("time", "when", at(s.at)); w.dateTime = s.at; li.append(w); } list.append(li); }
      box.append(list); const style = el("style"), nonce = this.nonce || document.querySelector("script[nonce]")?.nonce; if (nonce) style.nonce = nonce;
      try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); this.#root.adoptedStyleSheets = [sheet]; this.#root.replaceChildren(box); } catch { style.textContent = CSS; this.#root.replaceChildren(style, box); }
      if (before) this.dispatchEvent(new CustomEvent("lynk:moved", { bubbles: true, detail: { step: v.step, ended: this.#ended } }));
    }
  }
  if (!customElements.get("lynk-tracker")) customElements.define("lynk-tracker", LynkTracker);
})();
