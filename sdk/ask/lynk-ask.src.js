/* LynkSurvey on your own website: a small card asks some of your visitors once if they have a moment, and Yes opens your survey.
 *
 *   <script src="https://lynkomni.com/developers/ask/lynk-ask.js" integrity="..." crossorigin="anonymous" defer
 *     data-survey="https://shop.lynkomni.com/yourshop/surveys/..." data-ask="May we ask you one question?" data-yes="Yes" data-no="No"
 *     data-share="20" data-after="30"></script>
 *
 * It covers nothing: it waits while somebody types or a box is open, never shows on a page with a password or a card field, and
 * No is as large as Yes. It sets no cookie, sends nothing and knows nobody. It keeps one thing, on the visitor's own device: the day
 * until which it does not ask again. */
(() => {
  "use strict";
  const HOST = "shop.lynkomni.com", KEY = "lynk-ask", DAY = 86400000, me = document.currentScript; if (!me) return;
  const say = (k) => (me.dataset[k] || "").trim(), whole = (k, normal, least, most) => { const n = Number.parseInt(say(k), 10); return Number.isFinite(n) ? Math.min(most, Math.max(least, n)) : normal; };
  const share = whole("share", /*@SHARE@*/), after = whole("after", /*@AFTER@*/), rest = whole("rest", /*@REST@*/);
  let url = null, card = null, came = null;
  try { url = new URL(say("survey")); } catch { /* said below */ }
  if (!url || url.protocol !== "https:" || url.host !== HOST || url.username || !say("ask") || !say("yes") || !say("no")) { console.warn("lynk-ask needs data-survey (your survey's address at shop.lynkomni.com), data-ask, data-yes and data-no"); return; }
  const until = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } }, quiet = (days) => { try { localStorage.setItem(KEY, String(Date.now() + days * DAY)); } catch { /* then it may ask again */ } };
  const secret = () => !!document.querySelector('input[type="password"], input[autocomplete^="cc-"], input[autocomplete="one-time-code"], [data-lynk-quiet]');
  const busy = () => { const a = document.activeElement; return document.hidden || !!document.querySelector('dialog[open], [aria-modal="true"]') || !!a && (a.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName)); };
  const away = (answer) => { if (!card) return; const had = card.contains(document.activeElement); card.remove(); card = null; quiet(rest); if (had && came && came.isConnected) came.focus({ preventScroll: true }); document.dispatchEvent(new CustomEvent("lynk:asked", { detail: { answer } })); };
  const put = (tag, style, text) => { const x = document.createElement(tag); Object.assign(x.style, style); if (text) x.textContent = text; return x; };      // no style sheet and no markup from words, so a strict page policy holds
  const show = () => {
    if (card || secret()) return false;
    came = document.activeElement; const side = { font: "inherit", minHeight: "44px", flex: "1 1 7em", padding: "8px 12px", borderRadius: "10px", border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer", textAlign: "center", textDecoration: "none", boxSizing: "border-box" };
    card = put("section", { position: "fixed", insetInlineEnd: "16px", bottom: "16px", zIndex: "2147483000", width: "min(340px, calc(100vw - 32px))", boxSizing: "border-box", padding: "16px", borderRadius: "14px", border: "1px solid GrayText", background: "Canvas", color: "CanvasText", font: "inherit" }); card.setAttribute("aria-label", say("ask"));
    const p = put("p", { margin: "0 0 12px" }, say("ask")), row = put("div", { display: "flex", flexWrap: "wrap", gap: "8px" }), yes = put("a", side, say("yes")), no = put("button", side, say("no"));
    p.setAttribute("role", "status"); yes.href = url.href; yes.target = "_blank"; yes.rel = "noopener"; yes.setAttribute("data-lynk", ""); no.type = "button"; yes.addEventListener("click", () => setTimeout(() => away("yes"), 0)); no.addEventListener("click", () => away("no")); card.addEventListener("keydown", (e) => { if (e.key === "Escape") away("no"); });
    row.append(yes, no); card.append(p, row); document.body.append(card); return true;
  };
  const calm = () => { if (!busy()) show(); else setTimeout(calm, 2000); };
  if (say("when") === "call") { window.LynkAsk = { ask: () => Date.now() >= until() && !busy() && show() }; return; }          // your own code says when, and the same rules hold
  if (Date.now() < until()) return;
  if (Math.random() * 100 >= share) { quiet(1); return; }                                                                     // not drawn today: the share is of visitors, not of pages
  setTimeout(calm, after * 1000);
})();
