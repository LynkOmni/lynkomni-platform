/** LynkExchange on a person's own phone (build section 10; EXCHANGE UPDATE, master blueprint section 65): one full price from the best
 *  signed partner, who receives it, rates with alerts, my payments with their honest state, and my own protection. The real rules are
 *  ts/src/xclive.ts and xcratelive.ts; the screens are ts/src/xcphone.ts. LynkOmni never holds the money: the buttons beside the phone
 *  play the licensed partner, whose answer alone moves a payment on. Nothing is sent offline. Sample partners, rates and people only. */
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, plain, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { wireOutLinks } from "../../../ts/src/outlink.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { codeFieldHtml, wireCodes } from "../../../ts/src/codefield.js";
import { stepUpHtml, stepUpOpen, waysAct, waysInput, waysStart, waysTyped, type WaysLook } from "../../../ts/src/waysview.js";
import { SAMPLE_USD_RATES } from "../../../ts/src/fxsample.generated.js";
import { LiveExchange } from "../../../ts/src/xclive.js";
import type { XcPartner } from "../../../ts/src/xclive.js";
import { XK_LESSONS } from "../../../ts/src/xccoinlive.js";
import { LiveRates } from "../../../ts/src/xcratelive.js";
import { xcTyped } from "../../../ts/src/exchange.js";
import type { XcRate } from "../../../ts/src/exchange.js";
import { xvAct, xvFresh, xvHtml, xvPlace, xvRisk, xvQuote } from "../../../ts/src/xcphone.js";
import type { XvLook, XvTab } from "../../../ts/src/xcphone.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- sending money is a crucial action: the shared step-up card asks, never a box of this page
let WY_SEED = 20261225;
const wySample = (k: number): number => { WY_SEED = (WY_SEED * 1103515245 + 12345) % 2147483648; return Math.floor((WY_SEED / 2147483648) * k); };
const WY = waysStart(Math.floor(Date.now() / 1000), wySample);
const wyLook = (): WaysLook => ({ lang: S.lang, t, icon: (id) => icon(id), when: () => "", num: (n) => num(String(n)), btn: { primary: "primary", secondary: "ghost" }, phoneField: () => "", emailField: () => "", codeField: (id, label) => codeFieldHtml({ t, lang: S.lang }, { id, label, value: "" }) });

// ---- the real engine with sample partners, on LynkOmni's one table of sample rates
const DAY = 86_400, ME = "me";
let SHIFT = 0, MOVE = 0;                                                                         // MOVE: how far the sample market moved, in basis points
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const decimals = (cur: string): number => (/^\d$/.test(cur) ? Number(cur) : new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2);
const locale = (): string => (S.lang.startsWith("xx") ? "en" : S.lang);
/** A plain number written the reader's way; the digits after the point stay as they are. */
const num = (n: string): string => { const [i = "0", d = ""] = n.split("."); try { return new Intl.NumberFormat(locale(), { minimumFractionDigits: d.length, maximumFractionDigits: d.length }).format((d ? `${i}.${d}` : i) as unknown as number); } catch { return n; } };
const from = (): string => { const c = C.pack().currency; return SAMPLE_USD_RATES[c] ? c : Object.entries(SAMPLE_USD_RATES).find(([, r]) => r === "1")![0]; };
/** What one minor unit of a is worth in minor units of b, exactly, from the sample table. */
function mid(a: string, b: string): XcRate { const p = (c: string): [bigint, bigint] => { const [i = "0", d = ""] = SAMPLE_USD_RATES[c]!.split("."); return [BigInt(i + d), 10n ** BigInt(d.length)]; }, x = p(a), y = p(b); let n = y[0] * x[1] * 10n ** BigInt(decimals(b)) * BigInt(10_000 + MOVE), d = x[0] * y[1] * 10n ** BigInt(decimals(a)) * 10_000n, g = n, h = d; while (h) [g, h] = [h, g % h]; n /= g; d /= g; return [Number(n), Number(d)]; }
const dollars = (n: number): number => { const r = mid(Object.entries(SAMPLE_USD_RATES).find(([, k]) => k === "1")![0], from()); return Math.max(1, Math.round((n * 100 * r[0]) / r[1])); };
let X: LiveExchange, F = xvFresh(""), TOS: { cur: string; country: string }[] = [], PAIRS: string[] = [];
function partner(id: string, name: string, bps: number, fees: readonly [number, number, number]): XcPartner {
  return { id, signed: !S.realUser, page: { name, licence: `S-${id}`, regulator: t("xc_sample"), until: now() + 900 * DAY, protects: "" }, quote: (a, b) => { const m = mid(a, b); return { rate: [m[0] * (10_000 - bps), m[1] * 10_000], mid: m, seconds: 60 }; },
    ways: () => [{ way: "bank", fee: dollars(fees[0]), arrives_s: DAY, promised: false }, { way: "mobile_money", fee: dollars(fees[1]), arrives_s: 600, promised: true }, { way: "counter", fee: dollars(fees[2]), arrives_s: 7_200, promised: false }], needs: () => ({ least: dollars(1), most: dollars(5_000), papers: [] }) };
}
/** Two coins with invented prices, labelled Sample: a top in spring, a deep fall in summer. */
function coins(): void { for (const [coin, top] of [["BTC", 90_000], ["ETH", 3_200]] as const) for (const [back, part] of [[200, 100], [120, 46], [1, 71], [0, 68]] as const) X.rates.coins.put({ coin, micro: top * 10_000 * part, t: now() - back * DAY, source: "Sample" }); if (from() !== "USD") X.rates.put({ pair: `USD-${from()}`, rate: mid("USD", from()), t: now(), source: "Sample" }); }
function market(): void { for (const p of PAIRS) { const [a, b] = p.split("-") as [string, string]; X.rates.put({ pair: p, rate: mid(a, b), t: now(), source: "Sample" }); } for (const s of X.rates.sellers) for (const o of Object.values(s.sells)) o.t = now(); }
function seed(): void {
  SHIFT = 0; MOVE = 0; const f = from(), home = (c: string): string => DATA.packOrder.find((k) => DATA.packs[k]!.currency === c && !DATA.packs[k]!.sample) ?? DATA.packOrder[0]!; TOS = Object.keys(SAMPLE_USD_RATES).filter((c) => c !== f && DATA.packOrder.some((k) => DATA.packs[k]!.currency === c)).sort().slice(0, 5).map((cur) => ({ cur, country: home(cur) })); PAIRS = TOS.map((c) => `${f}-${c.cur}`);
  X = new LiveExchange([{ id: ME, role: "owner", name: "Ama Mensah" }], "sample", now, "Free", f, new LiveRates(now), [partner("204", "Baobab Transfers", 40, [1, 0.5, 3]), partner("317", "Harbour Exchange", 25, [2, 1.5, 4])]); WY.step = null; F = xvFresh(TOS[0]!.cur);
  SHIFT = -9 * DAY; for (const c of TOS) { X.addPayee({ name: "Ama Mensah", own: true, country: c.country, currency: c.cur, details: `own ${c.cur}` }, ME); if (TOS.indexOf(c) < 2) X.addPayee({ name: "Kofi Boateng", country: c.country, currency: c.cur, details: `kofi ${c.cur}` }, ME); } SHIFT = 0;
  for (const [id, name, bps, fee, counter] of [["s1", "Old Market Change", 60, 0, true], ["s2", "River Bureau", 90, 0.3, false]] as const) X.rates.sellers.push({ id, name, country: "", home: f, licence: `S-${id}`, regulator: "", until: now() + 90 * DAY, counter, sells: Object.fromEntries(TOS.map((c) => { const m = mid(f, c.cur); return [`${f}-${c.cur}`, { rate: [m[0] * (10_000 - bps), m[1] * 10_000] as const, fee: fee ? dollars(fee) : 0, least: 1, most: 10 ** 12, t: now() }]; })) });
  market(); coins();
}
const readMoney = (text: string, cur: string): number | null => xcTyped(text, decimals(cur));
/** "2 days" in the language's own plural form; a browser without that language uses the pack's own word. */
const daysText = (n: number): string => { try { const f = new Intl.NumberFormat(locale(), { style: "unit", unit: "day", unitDisplay: "long" }), l = f.resolvedOptions().locale; if (!S.lang.startsWith("xx") && l.split("-")[0] === S.lang.split("-")[0]) return f.format(n); } catch { /* the pack's word below */ } return t("xc_days", { n: num(String(n)) }); };
const look = (): XvLook => ({ t, esc, icon: (id) => icon(id), money: (n, cur) => C.money(n, cur), clock: (s) => C.clock(s * 1000), date: (s) => C.date(s * 1000), num, days: daysText, online: S.online, me: ME, from: from(), tos: TOS, decimals, parse: readMoney, adult: true, land: C.pack().code, pct: (bp) => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10_000), source: (name) => (name === "Sample" ? t("xc_sample") : name), curName: (cur) => { try { return `${new Intl.DisplayNames([locale()], { type: "currency" }).of(cur) ?? cur} (${cur})`; } catch { return cur; } } });

const DM = new DeviceMode(DEVICES, "smartphone");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => null, back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
const WAIT = new PageWait();
const last = () => X.orders.at(-1);
function draw(): void {
  const el = $("#screen"), top = el.scrollTop; DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); X.online = S.online; for (const p of X.partners) p.signed = !S.realUser; for (const s of X.rates.sellers) s.country = TOS.find((c) => c.cur === F.to)?.country ?? "";
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned); applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  el.innerHTML = `<p class="qp-addr" dir="ltr">lynkomni.com/exchange</p>${WY.step ? `<div class="xv-body" data-wait-area data-shape="record">${stepUpHtml(wyLook(), WY)}</div>` : xvHtml(X, F, look())}`; el.scrollTop = top; wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" }); wireCodes(el, { t, lang: S.lang });
  const o = last(), tl = $("#till"), b = (a: string, k: string, on: boolean): string => `<button type="button" data-act="site:${a}"${on ? "" : " disabled"}>${esc(t(k))}</button>`; applyRoot(tl, W);
  tl.innerHTML = `<h3>${esc(t("xc_play"))}</h3><div class="tbtns">${b("paid", "xc_b_paid", o?.state === "placed")}${b("check", "xc_checking", o?.state === "paid")}${b("arrive", "xc_arrived", o?.state === "paid" || o?.state === "checking")}${b("not", "xc_b_not", o?.state === "placed" || o?.state === "paid" || o?.state === "checking")}${b("back", "xc_refunded", o?.state === "refund_due")}${b("day", "xc_b_day", true)}${b("move", "xc_b_rate", true)}</div>`;
  pageWaiting(WAIT, S, el, t, draw);
}
function act(a: string): void {
  const o = last();
  if (a.startsWith("wy:")) { WY.now = Math.floor(Date.now() / 1000); WY.online = S.online; const r = waysAct(WY, a, wySample); if (r.go === "exchange" && S.online) { WY.step = null; place(); } }
  else if (a.startsWith("xc:")) { if (xvAct(a, X, F, look()) === "go") { if (F.practice) place(); else stepUpOpen(WY, "exchange_money", "go:exchange"); $("#screen").scrollTop = 0; } }
  else if (a === "site:paid" && o) { if (X.paid(o.id, `P-${o.id}`)) LOG.emit("ExchangeOrderPaid", { order_id: o.id }, "server"); }
  else if (a === "site:check" && o) X.checking(o.id);
  else if (a === "site:arrive" && o) { if (X.settled(o.id, o.to_amount, `R-${o.id}`)) LOG.emit("ExchangeSettled", { order_id: o.id }, "server"); }
  else if (a === "site:not" && o) { if (X.notDelivered(o.id, "closed")) LOG.emit("ExchangeOrderFailed", { order_id: o.id }, "server"); }
  else if (a === "site:back" && o) { if (X.refunded(o.id, o.amount, `B-${o.id}`).ok) LOG.emit("ExchangeRefunded", { order_id: o.id }, "server"); }
  else if (a === "site:day") { SHIFT += DAY; market(); }
  else if (a === "site:move") { MOVE += 1_000; SHIFT += 60; market(); }
  draw();
  if (/^xc:(price|way)/.test(a) && F.quote) document.getElementById("xvPrice")?.scrollIntoView({ block: "nearest" }); if (/^xc:(tab|save)/.test(a)) $("#screen").scrollTop = 0;
}
function place(): void { const id = xvPlace(X, F, look()); if (id) LOG.emit("ExchangeOrderPlaced", { order_id: id, practice: F.practice }, "server"); }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "real", "dark", "lang", "turn"], S, W, C) + deviceChoiceHtml(DM, t) + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["start", "price", "why", "about_partner", "add_person", "waiting_time", "must_arrive", "bad_amount", "over", "step_up", "on_the_way", "arrived", "link", "proof", "late", "not_delivered", "refunded", "same_again", "rates", "alert", "alert_hit", "old_rate", "shop", "lesson", "crypto", "crypto_ok", "protection", "paused", "over_limit", "practice", "coming_soon", "empty", "offline"], (k) => {
    S.online = true; S.realUser = false; seed(); const go = (tab: XvTab): void => act(`xc:tab:${tab}`), amount = (n: number): string => (dollars(n) / 10 ** decimals(from())).toFixed(decimals(from())), price = (n = 100): void => { F.amount = amount(n); act("xc:price"); }, kofi = (): string => X.payees.find((p) => !p.own && p.currency === F.to)!.id, pay = (n = 100): void => { price(n); act(`xc:pick:${kofi()}`); place(); draw(); };
    if (["price", "why", "about_partner", "add_person", "waiting_time", "over", "step_up"].includes(k)) price(); if (k === "why") act("xc:why"); if (k === "about_partner") act("xc:about"); if (k === "add_person" || k === "waiting_time") act("xc:add"); if (k === "waiting_time") { F.name = "Esi Owusu"; F.account = "0123 4567 8901"; act("xc:save"); }
    if (k === "must_arrive") { act("xc:side:want"); F.amount = "250"; act("xc:price"); } if (k === "bad_amount") { F.amount = "0"; act("xc:price"); } if (k === "over") SHIFT += 61; if (k === "step_up") { act(`xc:pick:${kofi()}`); act("xc:go"); }
    if (["on_the_way", "arrived", "link", "proof", "late", "not_delivered", "refunded", "same_again"].includes(k)) { pay(); act("site:paid"); } if (["arrived", "proof", "same_again"].includes(k)) act("site:arrive"); if (k === "link") act(`xc:link:${last()!.id}`); if (k === "proof") act(`xc:proof:${last()!.id}`);
    if (k === "late") { SHIFT += 3_600; market(); } if (k === "not_delivered" || k === "refunded") act("site:not"); if (k === "refunded") act("site:back"); if (k === "same_again") { go("send"); price(); act(`xc:pick:${kofi()}`); }
    if (["rates", "alert", "alert_hit", "old_rate", "shop", "lesson", "crypto", "crypto_ok"].includes(k)) go("rates"); if (k === "lesson") act("xc:says:1:1"); if (k.startsWith("crypto")) for (const l of XK_LESSONS) X.rates.coins.answer(ME, l.id, l.right); if (k === "alert" || k === "alert_hit") { const r = X.rates.rate(from(), F.to)!; X.rates.alert(ME, `${from()}-${F.to}`, [r.rate[0] * 105, r.rate[1] * 100]); } if (k === "alert_hit") act("site:move"); if (k === "old_rate") SHIFT += 7_200; if (k === "shop") act("xc:shop:s1"); if (k.startsWith("crypto")) { const land = C.pack().code; X.rates.cryptoYes = [land]; for (const [id, name, site] of [["c1", "Sample Coin House", "https://coins.example.com/"], ["c2", "Sample Digital Exchange", "https://digital.example.com/"]] as const) X.rates.crypto.push({ id, name, country: land, licence: `C-${id}`, until: now() + 90 * DAY, fee_text: "0.2%", checked: now() - 3 * DAY, site }); } if (k === "crypto_ok") { act("xc:coin:c1"); xvRisk(X, F, look(), true); }
    if (k === "protection" || k === "paused") go("safe"); if (k === "protection") { F.word = "Blue heron"; act("xc:word"); } if (k === "paused") act("xc:pause:7");
    if (k === "over_limit") { X.setRules({ each: dollars(50) }, ME); price(); act(`xc:pick:${kofi()}`); place(); } if (k === "practice") { S.realUser = true; X.partners.forEach((p) => { p.signed = false; }); act("xc:practice"); price(); } if (k === "coming_soon") { S.realUser = true; panel(); } if (k === "empty") go("orders"); if (k === "offline") { price(); S.online = false; }
    $("#screen").scrollTop = 0; draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["in"] ?? "", k = /^xc:(amount|name|account|target|word|each|day)$/.exec(f)?.[1] as "amount" | "name" | "account" | "target" | "word" | "each" | "day" | undefined; if (k) F[k] = plain(el.value).slice(0, 80); if (f.startsWith("wy:")) { waysInput(WY, f, el.value, el.checked); waysTyped(document, WY, f, t); } });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement, f = el.dataset["in"]; if (f === "xc:to" && TOS.some((c) => c.cur === el.value)) { Object.assign(F, { to: el.value, quote: "", payee: "", msg: "", good: "" }); draw(); } if (f === "xc:risk") { xvRisk(X, F, look(), el.checked); draw(); } if (f === "xc:trusted") { X.setRules({ trusted_only: el.checked }, ME); draw(); } });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return; const was = S.country; if (panelChange(el, S, DATA)) panel(); if (S.country !== was) seed(); draw(); });
  let live = false;
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const q = xvQuote(X, F), el = document.getElementById("xvLeft"), on = !!q && now() < q.until; if (el && q && on) el.textContent = t("xc_holds", { n: num(String(q.until - now())) }); if (live && !on && q && !WY.step) draw(); live = on; }, 500);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 380);
  $("#panel").addEventListener("change", () => fitToWidth($("#rig"), S.turn === "sideways" ? 700 : Number($("#rig").dataset["width"]) || 380));
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
