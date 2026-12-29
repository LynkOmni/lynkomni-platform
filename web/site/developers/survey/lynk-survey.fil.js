/* Asks visitors of your own website for their opinion with a LynkOmni survey: a small quiet card, at the moment you choose.
 *
 *   <lynk-survey at="corner.shop/LOSRV-7K2M-9P4X-Q1A8" name="Corner shop" questions="3" minutes="1" when="seconds:30" share="25" days="90"></lynk-survey>
 *   <script src="https://lynkomni.com/developers/survey/lynk-survey.en.js" integrity="..." crossorigin="anonymous" defer></script>
 *
 * It asks nobody anything: no request leaves the page, no cookie, no counting. It keeps one line on the visitor's device, on your website only: until
 * when not to ask again. The survey opens in a new tab only when the visitor presses Start. Never on a page where people pay or sign in (put
 * data-lynk-quiet on such a page's <body>), never while they type, never over the page, and No is as large as Yes. */
(() => {
  "use strict";
  const LANG = "fil", DIR = "ltr", W = {"ppl_sv_consent_line":"Nagtatanong ang {org} ng {n} tanong. Mga {m} minuto.","ppl_sv_why_asked":"Tinutulungan ng iyong mga sagot ang organisasyon na humusay. Walang personal na itinatanong nang wala kang pahintulot.","ppl_sv_start":"Simulan","ppl_sv_dont_ask":"Huwag mo na akong tanungin","ppl_sv_questions":"Mga tanong","pm_not_now":"Hindi muna"}, REST = 30, KEY = "lynk-survey", DAY = 86400000, NEVER = 8640000000000;
  const say = (k, v = {}) => (W[k] ?? "").replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? "")), num = (v, least, most, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== null && v !== "" ? Math.min(most, Math.max(least, n)) : or; };
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return null; } }, keep = (id, until) => { try { const all = kept() ?? {}; all[id] = until; localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* asked again next time */ } };
  const quiet = () => document.body.hasAttribute("data-lynk-quiet") || /(^|[/.-])(pay|payment|checkout|cart|basket|login|signin|sign-in|password)([/.-]|$)/i.test(location.pathname), typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  const CSS = ":host{position:fixed;inset-block-end:16px;inset-inline-end:16px;z-index:2147483000;max-inline-size:min(22em,calc(100vw - 32px));font:inherit}section{box-sizing:border-box;padding:16px;border:1px solid currentColor;border-radius:var(--lynk-radius,12px);background:var(--lynk-bg,Canvas);color:var(--lynk-text,CanvasText);box-shadow:0 4px 24px rgb(0 0 0/.18)}p{margin:0 0 .75em}.ask{font-weight:700}.why{font-size:.9em}div{display:flex;flex-wrap:wrap;gap:8px}button{flex:1 1 8em;min-block-size:44px;padding:8px 12px;border:1px solid currentColor;border-radius:var(--lynk-radius,12px);background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer}button:focus-visible{outline:3px solid currentColor;outline-offset:2px}.never{flex-basis:100%;border-color:transparent;font-weight:400;text-decoration:underline}";
  class LynkSurvey extends HTMLElement {
    #root = this.attachShadow({ mode: "open" }); #stop = []; #open = false;
    connectedCallback() {
      const m = /^([a-z0-9](?:[a-z0-9._]{1,28})[a-z0-9_])\/(LOSRV(?:-[0-9A-Z]{4}){3})$/i.exec(this.getAttribute("at") ?? ""); this.#root.replaceChildren(); if (!m) { console.warn('<lynk-survey> needs at="your.handle/LOSRV-…"'); return; }
      const id = m[2].toUpperCase(), to = `https://shop.lynkomni.com/${m[1].toLowerCase()}/surveys/${id}`, days = num(this.getAttribute("days"), REST, 730, 90), all = kept(); if (all === null || quiet() || (all[id] ?? 0) > Date.now()) return;
      if (Math.random() * 100 >= num(this.getAttribute("share"), 1, 100, 100)) { keep(id, Date.now() + DAY); return; }                       // not in the part that is asked: left in peace for a day
      const go = () => { if (this.#open || !this.isConnected || document.hidden || typing()) return false; this.#end(); this.#draw(id, to, days); return true; }, [kind, n] = (this.getAttribute("when") ?? "").split(":");
      const on = (t, e, f) => { t.addEventListener(e, f, { passive: true }); this.#stop.push(() => t.removeEventListener(e, f)); };
      if (kind === "scrolled") { const far = num(n, 10, 100, 60); on(window, "scroll", () => { const d = document.documentElement; if ((scrollY + innerHeight) * 100 >= d.scrollHeight * far) go(); }); }
      else if (kind === "leaving") on(document, "mouseout", (e) => { if (!e.relatedTarget && e.clientY <= 0) go(); });
      else if (kind === "event") on(document, "lynk:ask", go);
      else { let left = num(n, 5, 600, 30); const t = setInterval(() => { if (!document.hidden && --left <= 0 && go()) clearInterval(t); }, 1000); this.#stop.push(() => clearInterval(t)); }
    }
    disconnectedCallback() { this.#end(); }
    #end() { for (const f of this.#stop.splice(0)) f(); }
    #draw(id, to, days) {
      this.#open = true; const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }, box = el("section"), row = el("div");
      box.lang = LANG; box.dir = DIR; box.setAttribute("role", "region"); box.setAttribute("aria-label", say("ppl_sv_questions"));
      const shut = (until, what) => { keep(id, until); this.#open = false; this.#root.replaceChildren(); this.dispatchEvent(new CustomEvent("lynk:survey", { bubbles: true, detail: what })); };
      const b = (word, cls, f) => { const x = el("button", cls, say(word)); x.type = "button"; x.addEventListener("click", f); return x; };
      row.append(b("ppl_sv_start", "yes", () => { window.open(to, "_blank", "noopener,noreferrer"); shut(Date.now() + days * DAY, "started"); }), b("pm_not_now", "no", () => shut(Date.now() + days * DAY, "not_now")), b("ppl_sv_dont_ask", "never", () => shut(NEVER, "never")));
      box.append(el("p", "ask", say("ppl_sv_consent_line", { org: this.getAttribute("name") || location.hostname, n: num(this.getAttribute("questions"), 1, 99, 3), m: num(this.getAttribute("minutes"), 1, 60, 1) })), el("p", "why", say("ppl_sv_why_asked")), row);
      box.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(Date.now() + days * DAY, "not_now"); });
      const nonce = this.nonce || document.querySelector("script[nonce]")?.nonce, style = el("style"); if (nonce) style.nonce = nonce;
      try { const s = new CSSStyleSheet(); s.replaceSync(CSS); this.#root.adoptedStyleSheets = [s]; this.#root.replaceChildren(box); } catch { style.textContent = CSS; this.#root.replaceChildren(style, box); }
    }
  }
  if (!customElements.get("lynk-survey")) customElements.define("lynk-survey", LynkSurvey);
})();
