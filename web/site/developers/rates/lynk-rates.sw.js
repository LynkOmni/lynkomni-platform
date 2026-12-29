/* Exchange rates drawn on your own page, in your own look, from LynkExchange.
 *
 *   <lynk-rates src="/rates"></lynk-rates>
 *   <script src="https://lynkomni.com/developers/rates/lynk-rates.en.js" integrity="..." crossorigin="anonymous" defer></script>
 *
 * src is an address on your own server. Your server asks the LynkOmni API with its key and passes the answer on; the key never reaches
 * a page. This file asks nobody but you, sets no cookie and keeps nothing. A rate that is too old is never shown, and no price is
 * worked out here: a price with everything in it comes only from your server's own question to the API.
 * Your page can also hand the answer over itself: document.querySelector("lynk-rates").rates = answer.records */
(() => {
  "use strict";
  const LANG = "sw", DIR = "ltr", W = {"xb_changed":"Imebadilishwa saa {time}.","xc_old":"Kiwango hiki ni cha zamani.","xc_t_rates":"Viwango vya kubadilisha","xc_w_mid":"Kwa kiwango cha kati cha soko"}, FRESH_S = 3600, EVERY_MS = 300000, LONGEST_MS = 1800000;
  const el = (tag, part, text) => { const e = document.createElement(tag); if (part) e.setAttribute("part", part); if (text) e.textContent = text; return e; };
  const whole = (v) => Number.isSafeInteger(v) && v > 0, code = (v) => typeof v === "string" && /^[A-Z]{3}$/.test(v);
  const places = (cur) => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits;
  const amount = (n, digits, cur) => new Intl.NumberFormat(LANG, { style: "currency", currency: cur, currencyDisplay: "code", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  /* What 1, 100 or 1,000 whole units are worth, cut down: four figures after the point below 10, otherwise two. */
  const worth = (r, per, digits) => (BigInt(r.rate_top) * BigInt(per) * 10n ** BigInt(places(r.from_currency) + digits)) / (BigInt(r.rate_bottom) * 10n ** BigInt(places(r.to_currency)));
  const line = (r) => { const per = [1, 100, 1000].find((k) => worth(r, k, 0) >= 1n) ?? 1000, digits = worth(r, per, 0) < 10n ? 4 : 2; return [amount(per, 0, r.from_currency), amount(Number(worth(r, per, digits)) / 10 ** digits, digits, r.to_currency)]; };
  const CSS = ":host{display:block;font:inherit;color:inherit;text-align:start}h3{font:inherit;font-weight:700;margin:0 0 .5em}p{margin:.5em 0 0}table{inline-size:100%;border-collapse:collapse}th,td{font-weight:400;padding:.5em 0;border-block-end:1px solid color-mix(in srgb,currentColor 25%,transparent);text-align:start}td{text-align:end;font-variant-numeric:tabular-nums}bdi{white-space:nowrap}";
  class LynkRates extends HTMLElement {
    static observedAttributes = ["src"];
    #root = this.attachShadow({ mode: "open" }); #timer = 0; #late = 0; #wait = EVERY_MS; #have = null; #see = () => { if (!document.hidden) { this.#draw(); this.#ask(); } };
    connectedCallback() { document.addEventListener("visibilitychange", this.#see); this.#ask(); }
    disconnectedCallback() { document.removeEventListener("visibilitychange", this.#see); clearTimeout(this.#timer); clearTimeout(this.#late); }
    attributeChangedCallback() { if (this.isConnected) this.#ask(); }
    set rates(v) { this.#have = v; this.#draw(); }
    async #ask() {
      clearTimeout(this.#timer); const src = this.getAttribute("src"); if (!src || document.hidden) return;
      try { const r = await fetch(new URL(src, location.href), { headers: { Accept: "application/json" }, credentials: "same-origin" }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(); if (src !== this.getAttribute("src")) return; this.#have = j.records ?? j; this.#draw(); this.#wait = EVERY_MS; }
      catch { this.#wait = Math.min(this.#wait * 2, LONGEST_MS); this.dispatchEvent(new CustomEvent("lynk:unreachable", { bubbles: true })); }              // what was shown stays until it is too old
      if (this.isConnected) this.#timer = setTimeout(() => this.#ask(), this.#wait);
    }
    #draw() {
      clearTimeout(this.#late); if (!Array.isArray(this.#have)) return; const now = Date.now() / 1000, rows = this.#have.filter((r) => r && code(r.from_currency) && code(r.to_currency) && whole(r.rate_top) && whole(r.rate_bottom) && whole(r.at) && now - r.at <= FRESH_S);
      const box = el("section", "rates"); box.lang = LANG; box.dir = DIR; box.append(el("h3", "title", this.getAttribute("name") || W.xc_t_rates));
      if (rows.length) {
        const table = el("table", "table"), body = el("tbody"); for (const r of rows) { const tr = el("tr", "row"), [one, is] = line(r), th = el("th", "from"), td = el("td", "to"); th.scope = "row"; th.append(el("bdi", "", one)); td.append(el("bdi", "", is)); tr.append(th, td); body.append(tr); }
        const oldest = Math.min(...rows.map((r) => r.at)); table.append(body); box.append(table, el("p", "note", W.xc_w_mid), el("p", "time", W.xb_changed.replace("{time}", new Intl.DateTimeFormat(LANG, { timeStyle: "short" }).format(new Date(oldest * 1000)))));
        this.#late = setTimeout(() => this.#draw(), Math.max(1000, (oldest + FRESH_S - now) * 1000 + 1000));                                                    // the moment the oldest one is too old, it goes
      } else box.append(el("p", "old", W.xc_old));
      const style = el("style"), nonce = this.nonce || document.querySelector("script[nonce]")?.nonce; if (nonce) style.nonce = nonce;
      try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); this.#root.adoptedStyleSheets = [sheet]; this.#root.replaceChildren(box); } catch { style.textContent = CSS; this.#root.replaceChildren(style, box); }
    }
  }
  if (!customElements.get("lynk-rates")) customElements.define("lynk-rates", LynkRates);
})();
