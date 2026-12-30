/* Counts the orders on your own website that began with one of your ads. Nothing else.
 *
 *   <script src="https://lynkomni.com/developers/orders/lynk-orders.js" integrity="..." crossorigin="anonymous" data-site="your code" defer></script>
 *   lynkOrders.yes()                                          when your visitor has said yes to it, in your own question
 *   lynkOrders.no()                                           when they say no, or change their mind: what was kept is taken away
 *   lynkOrders.order({ id: "1001", value: 4500, currency: "XAF" })     on the page after a paid order; value in the smallest units
 *   lynkOrders.did("sign_up", "7001")                         what else may count as a result: sign_up, basket, form or call; the number is yours
 *   lynkOrders.code()                                         the ad's code, for your own server; "" without a yes or without an ad
 *
 * Before a yes this file keeps nothing and sends nothing. After it, it keeps one thing in this browser, on your website only: the code of
 * the ad and the day, for 30 days. It sends the order's number, its value, its currency and the ad's code; for
 * anything else only what it was, its number and the ad's code. Never who your visitor
 * is, which pages they saw or which device they use. It sets no cookie and gives nobody a number to follow. */
(() => {
  "use strict";
  const DAYS = Number("30"), TO = "https://api.lynkomni.com/ads/orders", KEEP = "lynk.orders.v1", site = document.currentScript?.dataset.site || "", today = () => Math.floor(Date.now() / 864e5), CODE = /^[0-9a-f-]{36}\.[a-z0-9_]{2,24}(\.\d{1,2})?$/;
  let agreed = false, code = "";
  const read = () => { try { const x = JSON.parse(localStorage.getItem(KEEP) || "null"); return x && x.yes === true ? x : null; } catch { return null; } };
  const keep = (x) => { try { if (x) localStorage.setItem(KEEP, JSON.stringify(x)); else localStorage.removeItem(KEEP); } catch { /* this browser keeps nothing: only this page counts */ } };
  const here = () => { const c = new URLSearchParams(location.search).get("ad") || ""; return CODE.test(c) ? c : ""; };
  const take = () => {
    const was = read(), old = was && was.code && today() - was.day < DAYS ? was : null, now = here();
    code = now || (old ? old.code : ""); keep({ yes: true, ...(code ? { code, day: now ? today() : old.day } : {}), sent: was?.sent ?? [] });
  };
  if (read()) { agreed = true; take(); }
  const say = (what, id, more) => {
    const n = String(id ?? "").trim(); if (!agreed || !site || !n || n.length > 80) return false;
    const x = read(), sent = x?.sent ?? [], one = what === "order" ? n : `${what}:${n}`; if (sent.includes(one)) return false;      // the page was opened again: the same one is not sent twice
    const body = JSON.stringify({ site, id: n, ad: code, yes: true, ...more });
    if (!navigator.sendBeacon?.(TO, body)) fetch(TO, { method: "POST", body, keepalive: true, credentials: "omit", mode: "no-cors" }).catch(() => {});
    if (x) keep({ ...x, sent: [...sent, one].slice(-5) }); return true;
  };
  window.lynkOrders = Object.freeze({
    yes() { agreed = true; take(); },
    no() { agreed = false; code = ""; keep(null); },
    code: () => (agreed ? code : ""),
    order: ({ id, value, currency } = {}) => say("order", id, Number.isSafeInteger(value) && value >= 0 && /^[A-Z]{3}$/.test(currency ?? "") ? { value, currency } : {}),
    did: (what, id) => ["sign_up", "basket", "form", "call"].includes(what) && say(what, id, { what }),
  });
  document.dispatchEvent(new Event("lynk-orders"));
})();
