/** The pay page (SERVICES UPDATE, blueprint 67.9 and 67.10; section 7): what a person sees when they open a pay link, with no
 *  account (pay.lynkomni.com/link), then the Fix my payment page (/fix) and the download page (/download). The rules are
 *  ts/src/checkout.ts (the port of core/checkout.py), the pages ts/src/checkoutview.ts, and the payment step is the one shared
 *  pay focus frame (ts/src/personframe.ts payHtml). A payment counts only on the provider's answer, which the cloud writes; the
 *  sandbox provider here answers after a moment. A link's code travels after the # of its address and is never shown or logged. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { CHECKOUT } from "../../../ts/src/checkout.generated.js";
import { CK_DAY, ckDownloadState, ckEqualShares, ckFixOpen, ckParseAmount, ckReceiptKind, ckState } from "../../../ts/src/checkout.js";
import type { CkKind } from "../../../ts/src/checkout.js";
import type { CkChoices } from "../../../ts/src/checkoutview.js";
import { ckAmountOf, ckDownloadHtml, ckFixHtml, ckLinkHtml, ckProblem } from "../../../ts/src/checkoutview.js";
import type { CkLinkView, CkLook } from "../../../ts/src/checkoutview.js";
import { clAfterHtml } from "../../../ts/src/checkoutlinkview.js";
import type { ClView } from "../../../ts/src/checkoutlinkview.js";
import { clButton, clFirst, clHandPrice, clFull, clKept, clPage } from "../../../ts/src/checkoutlink.js";
import type { ClGood, ClSetup } from "../../../ts/src/checkoutlink.js";
import { countryNamer, wireFields } from "../../../ts/src/fields.js";
import type { FieldCtx } from "../../../ts/src/fields.js";
import { emailCheck, emailFieldHtml } from "../../../ts/src/emailfield.js";
import { EMAIL_DOMAINS } from "../../../ts/src/phone.generated.js";
import { wireOutLinks } from "../../../ts/src/outlink.js";
import { spPaperHtml } from "../../../ts/src/shortpayview.js";
import type { SpView } from "../../../ts/src/shortpayview.js";
import { readShort, shortAddress } from "../../../ts/src/shortpay.js";
import { SHORT_PAY } from "../../../ts/src/shortpay.generated.js";
import { format, luhnDigit } from "../../../ts/src/idformat.js";
import { caCode, caCodeProblem, caOffers, caPlanOk, caQuote, caQuoteOpen, caSavedUse, caSplit, caSummary, caWays } from "../../../ts/src/cart.js";
import type { CaPromo, CaSummary } from "../../../ts/src/cart.js";
import { caBasketHtml, caKeepHtml, caPlanHtml, caYouHtml } from "../../../ts/src/cartview.js";
import { sampleOther, sampleQuote } from "../../../ts/src/samplefx.js";
import { focusHeadHtml, payHtml } from "../../../ts/src/personframe.js";
import type { PayStep } from "../../../ts/src/personscan.js";
import { payMove } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { LiveRecovery, rcDay, rcMoveDay, rcParts } from "../../../ts/src/recoverylive.js";
import { RECOVERY } from "../../../ts/src/recovery.generated.js";
import { hintFor } from "../../../ts/src/hints.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build & { taxBp: Record<string, number> };
const SAMPLES = ["pay_link", "part_paid", "basket", "basket_code", "basket_refused", "basket_cards", "basket_total_first", "basket_you", "plan", "plan_waiting", "plan_on", "plan_stopped", "plan_two", "plan_free", "plan_free_on", "plan_free_over", "plan_once", "plan_have", "collect", "donation", "digital", "sale", "sale_errors", "sale_short", "sale_new_terms", "sale_full", "sale_own", "shared", "range", "range_low", "thanks", "paid", "ended", "stopped", "fix", "fix_parts", "fix_day", "fix_pause", "fix_stop", "fix_chosen", "fix_no_retry", "fix_ended", "download", "download_used", "pay_review", "pay_waiting", "pay_done", "pay_failed", "paper_invoice", "paper_part", "paper_paid", "paper_receipt", "paper_voided", "paper_quote", "paper_standing", "paper_none", "paper_wait"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { sample: Sample; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", sample: "pay_link", ticks: 0 };
/** One sample link, as the cloud would hold it; the page only ever shows what open() gives (never who made it or who paid). */
const L = { kind: "pay_link" as CkKind, total: 12000 as number | null, paid: 0, stopped: false, endsIn: 30, minePaid: false, membersPaid: 1, amount: null as number | null, typed: "", tried: false, receipt: false,
  view: "link" as "link" | "pay" | "you", step: "review" as PayStep, way: "", payId: "", tries: 1, fixUsed: false, used: 0, delivered: false, at: 0, notified: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const LINK = newId();
const money = (minor: number): string => C.money(minor);
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Sample amounts are written in the currency's own smallest unit, so a currency with no decimals shows no decimals. */
const unit = (major: number): number => major * 10 ** decimals();
const look = (): CkLook => ({ t, esc, icon, chip, money, btn: { primary: "primary", secondary: "secondary" }, amountHint: hintFor("amount", t, W.htmlLang()) });
const ITEMS = [{ name: "p_rice", price: 3, qty: 2000 }, { name: "p_oil", price: 5, qty: 1000 }, { name: "p_soap", price: 1, qty: 1500 }];
const MEMBERS = ["a", "b", "c"];
const what = (): string => t("pn_sample", { what: L.kind === "donation" ? t("pp_fund") : L.kind === "digital" ? t("pp_book") : L.kind === "collect" ? t("pp_gift") : L.kind === "basket" || L.kind === "sale" ? t("products") : t("p_chicken") });
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
const address = (): string => inPaper() ? (P.at ? `${SHORT_PAY.host}${P.at}` : SHORT_PAY.host) : `pay.lynkomni.com${S.sample.startsWith("fix") ? CHECKOUT.fix.path : S.sample.startsWith("download") ? CHECKOUT.digital.download_path : CHECKOUT.link.path}`;

/** What the QR code of a printed paper opens: the sample papers this page knows, as the cloud would answer (services/short_pay.py). */
const paperId = (code: string, n: string): string => format(code, n + luhnDigit(n));
const PAPERS: Record<string, { id: string; kind: SpView["kind"]; st: string; paid: number }> = { paper_invoice: { id: paperId("INV", "20261226001"), kind: "i", st: "to_pay", paid: 0 }, paper_part: { id: paperId("INV", "20261226002"), kind: "i", st: "part_paid", paid: 45 }, paper_paid: { id: paperId("INV", "20261226003"), kind: "i", st: "paid", paid: 120 },
  paper_receipt: { id: paperId("RCP", "20261226004"), kind: "r", st: "real", paid: 0 }, paper_voided: { id: paperId("RCP", "20261226005"), kind: "r", st: "voided", paid: 0 }, paper_quote: { id: paperId("QUO", "20261226006"), kind: "q", st: "open", paid: 0 }, paper_standing: { id: paperId("SUB", "20261226007"), kind: "s", st: "active", paid: 0 } };
const P = { at: "", typed: "", wrong: 0, open: "" };
/** What the seller of a sample link set, and what the buyer typed: the cloud works it out again (services/checkout_links.py). */
const LS = { setup: null as ClSetup | null, picked: {} as Record<string, number>, answers: {} as ClView["answers"], times: 0, short: "", newTerms: false, thanks: false, closed: "", receive: "", code: { typed: "", on: "", refused: "" }, reminded: false, remindBad: false };
const inOther = (n: number): Record<string, number> => ({ [otherMoney()]: n * 10 ** digits(otherMoney()) });
const saleGoods = (): ClGood[] => [{ ref: "box", name: t("pp_box"), price: unit(18), least: 0, most: 6, prices: inOther(17) }, { ref: "tea", name: t("p_bread"), price: unit(4), least: 0, most: 12, prices: inOther(4) }];
const saleSetup = (): ClSetup => ({ goods: saleGoods(), receive: [{ name: t("ck_c_delivery"), kind: "delivery", fee: unit(3), first: 2, last: 4 }, { name: t("ck_c_pickup"), kind: "pickup", fee: 0, first: 1, last: 1 }], asks: { name: "must", email: "may", phone: "must", address: "must", company: "may" }, questions: [{ text: t("ck_l_eg_card"), kind: "text" }, { text: t("ck_l_eg_when"), kind: "choice", must: true, choices: [t("ck_l_eg_morning"), t("ck_l_eg_evening")] }], agree: true, after: t("ck_l_eg_after"), page: "https://mamas-kitchen.example/thanks" });
let FCTX: { key: string; ctx: FieldCtx } | null = null;
function fields(): FieldCtx {
  const packs = DATA.packs as unknown as FieldCtx["packs"], key = S.lang; if (FCTX?.key !== key) FCTX = { key, ctx: { t, lang: W.htmlLang(), packs, packOrder: DATA.packOrder, countryName: countryNamer(W.htmlLang(), packs, t("sample_country")),
    onPhone: (_id, v) => { Object.assign(LS.answers, { phone: v.valid ? v.international : v.digits, phone_ok: v.valid, phoneCountry: v.country, phoneDigits: v.digits }); }, onEmail: (_id, v) => { LS.answers.email = v.text; } } }; return FCTX.ctx;
}
const linkSet = (): ClView | null => { const f = fields(), here = C.pack().code; return !LS.setup ? null : { setup: LS.setup, button: clButton(L.kind, LS.setup), policies: LS.setup.agree ? { terms: t("ck_l_eg_terms"), returns: t("ck_l_eg_returns"), reach: "hello@mamas-kitchen.example" } : {}, closed: LS.closed, countries: [here, ...DATA.packOrder.filter((c) => c !== here).slice(0, 2)].map((code) => ({ code, name: f.countryName(code) })),
  picked: LS.picked, answers: { country: here, ...LS.answers }, tried: L.tried, num: (n) => new Intl.NumberFormat(W.htmlLang()).format(n), fields: f, newTerms: LS.newTerms, short: LS.short, reminded: LS.reminded, remindBad: LS.remindBad, day: (n) => C.date(Date.now() + n * CK_DAY * 1000), ...(LS.setup.goods ? { receive: LS.receive, code: { ...LS.code, promo: LS.code.on ? code10 : null } } : {}) }; };
const inPaper = (): boolean => S.sample.startsWith("paper_");
function paperView(): SpView {
  const p = PAPERS[P.open], base = { shop: t("sample_shop"), online: S.online, typed: P.typed, soonHtml: linkView().comingSoonHtml, payReady: ready(), amount: unit(120), kind: p?.kind ?? "i", st: p?.st ?? "" };
  if (!p) return { ...base, state: P.wrong >= SHORT_PAY.wrong_tries ? "wait" : "not_found", wait: SHORT_PAY.wait_minutes };
  const due = unit(120) - L.paid; return { ...base, state: "open", st: p.kind === "i" && due === 0 ? "paid" : p.st, day: C.date(p.kind === "i" ? Date.now() + 14 * CK_DAY * 1000 : Date.now()), ...(p.kind === "i" ? { number: "A-204", due } : {}), ...(p.kind === "s" ? { every: 30 } : {}) };
}
/** The number typed from the paper goes through the real reading rules; a wrong one, five times, waits. */
function openPaper(): void {
  const raw = P.typed.trim().toUpperCase(), got = readShort(raw.includes("/") ? raw : shortAddress(raw)), key = got ? Object.keys(PAPERS).find((k) => PAPERS[k]!.id === got.id) : undefined;
  if (key) { load(key as Sample); return; } P.wrong += 1;
}

/** The basket as the cloud would hold it: what is in it, what the seller offers beside it, the code, the gift cards and the ways. */
const SHOP_COLOUR = "#B45309", CARD = "7F3A-90C2-41DE", OFFERED = [{ ref: "bread", name: "p_bread", price: 2 }, { ref: "rice", name: "p_rice", price: 3 }];
const B = { added: [] as string[], code: "", typed: "", refused: "", tries: 0, cards: [] as string[], cardTyped: "", cardBad: false, own: false, quote: null as { amount: number; until: number } | null, quoteOf: 0, ended: false, proved: false, asked: false, keep: false,
  saved: { most_paid: 0, last_used: 0 }, used: [] as string[], agreed: false, tried: false, way: "delivery", layout: "a" as "a" | "b", tip: 0, tipTyped: "", tipBad: false, paid: false, plan: "offer" as "offer" | "waiting" | "on" | "stopped" | "free" | "free_over" | "have", every: "", first: false };
const code10: CaPromo = { off_bp: 1000 };
const basketLines = () => [...ITEMS.map((i) => ({ ref: i.name, name: i.name, price: unit(i.price), qty: i.qty })), ...OFFERED.filter((o) => B.added.includes(o.ref)).map((o) => ({ ref: o.ref, name: o.name, price: unit(o.price), qty: 1000 }))];
const basketSum = (): CaSummary => caSummary(basketLines().map((l) => ({ price: l.price, qty: l.qty, tax_bp: DATA.taxBp[C.pack().code] ?? 0 })), true, B.code ? code10 : null, B.way === "pickup" ? 0 : unit(2), B.tip)!;
const basketSplit = (): { parts: { id: string; amount: number }[]; rest: number } => caSplit(basketSum().total, B.cards.map((id) => ({ id, held: unit(8) })))!;
const otherMoney = (): string => sampleOther(C.pack().currency);
const digits = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
/** The buyer's currency from the one sample table; where it has no rate the page simply does not offer it. */
function freshQuote(rest: number): { amount: number; until: number } | null {
  const q = sampleQuote(C.pack().currency, otherMoney(), 10 ** 8), now = Math.floor(Date.now() / 1000); return q ? caQuote(rest, { num: q * 10 ** digits(otherMoney()), den: 10 ** (8 + decimals()), at: now }, now) : null;
}
const inBasket = (): boolean => S.sample.startsWith("basket");
function basketBody(): string {
  const s = basketSum(), sp = basketSplit(), now = Math.floor(Date.now() / 1000), names = basketLines(); if (!B.quote || B.quote.until <= now) B.quote = freshQuote(sp.rest || 1);
  const offers = caOffers(OFFERED.map((o) => o.ref), names.map((l) => l.ref === "p_rice" ? "rice" : l.ref), "basket");
  return `${B.ended ? noticeHtml(t, { level: "warning", text: t("ck_c_rate_ended"), how: t("ck_c_rate_how") }) : ""}${caBasketHtml({ shop: t("sample_shop"), sum: s, rest: sp.rest, items: names.map((l, i) => ({ ref: l.ref, name: t(l.name), qty: new Intl.NumberFormat(W.htmlLang(), { maximumFractionDigits: 3 }).format(l.qty / 1000), amount: s.lines[i]!.goods, added: B.added.includes(l.ref) })),
    offers: offers.map((r) => { const o = OFFERED.find((x) => x.ref === r)!; return { ref: r, name: t(o.name), amount: unit(o.price) }; }), cards: sp.parts.map((p) => ({ id: p.id, last: p.id.slice(-4), amount: p.amount })),
    code: { typed: B.typed, on: B.code || null, refused: B.refused || null }, card: { typed: B.cardTyped, refused: B.cardBad }, own: B.quote && ready() ? { currency: otherMoney(), amount: C.money(B.quote.amount, otherMoney()), source: t("ad_sample"), time: C.clock(B.quote.until * 1000), on: B.own } : null,
    online: S.online, colour: SHOP_COLOUR, dark: S.dark, hint: "SAVE10", layout: B.layout, ways: [{ id: "pickup", fee: 0 }, { id: "delivery", fee: unit(2) }], way: B.way, tip: { typed: B.tipTyped, bad: B.tipBad, hint: hintFor("amount", t, W.htmlLang()) } }, look())}`;
}
const PLAN_ONCE = (): { name: string; amount: number }[] => [{ name: t("p_rice"), amount: unit(30) }, { name: t("p_bread"), amount: unit(8) }];
function planBody(): string {
  const X = S.sample, first = C.date(Date.now() + 14 * CK_DAY * 1000), noWay = X.startsWith("plan_free");
  const mail = !noWay ? "" : emailFieldHtml(fields(), { id: "ckEmail", label: t("ck_l_email"), text: LS.answers.email ?? "", submitted: B.tried, dataIn: "ck:l:email" });
  return caPlanHtml({ shop: t("sample_shop"), what: t("pn_sample", { what: t("pp_box") }), amount: unit(15), most: unit(18), every: "month", trial: 14, first, agreed: B.agreed, tried: B.tried, state: B.plan, online: S.online, colour: SHOP_COLOUR, dark: S.dark, chosen: B.every,
    ...(X === "plan_two" ? { other: { every: "year", amount: unit(150), most: unit(150) } } : {}), ...(noWay ? { noWay: { emailHtml: mail, ok: planMail() } } : {}), ...(X === "plan_once" ? { once: { rows: PLAN_ONCE(), total: unit(38) } } : {}),
    soonHtml: ready() ? "" : linkView().comingSoonHtml }, look());
}
const planMail = (): boolean => emailCheck(EMAIL_DOMAINS, LS.answers.email ?? "").state === "ok";
/** The provider holds the buyer's instruction, or not; free days that still run go on when it does not. */
function planWaits(): void {
  const from = B.plan; B.plan = "waiting"; LOG.emit("CartPlanMoved", { plan: LINK, state: "waiting" }, "server");
  window.setTimeout(() => { if (B.plan !== "waiting") return; B.plan = S.fail ? (from === "free" ? "free" : "offer") : "on"; LOG.emit("CartPlanMoved", { plan: LINK, state: S.fail ? (from === "free" ? "free" : "stopped") : "on" }, "server"); draw(); }, 1200);
}
/** The ways to pay on the pay step: the buyer's own saved way first, then this country's, the last used first. */
function payWays(): { id: string; label: string; icon: string }[] {
  const all = ways(); if (!inBasket()) return all; const order = caWays(all.map((w) => w.id), all.map((w) => w.id), B.used), w = all.find((x) => x.icon === "ui-pay-card") ?? all[0];
  return [...(B.asked && w ? [{ id: "saved", label: t("ck_c_ending", { way: w.label, last: "4242" }), icon: w.icon }] : []), ...order.map((id) => all.find((x) => x.id === id)!)];
}
function basketAct(v: string, x: string): void {
  if (!S.online && v !== "drop") return;
  if (v === "add") B.added = [...B.added, x]; if (v === "drop") B.added = B.added.filter((r) => r !== x);
  if (v === "code") { const c = caCode(B.typed), why = B.tries >= CHECKOUT.cart.codes.wrong_tries ? "too_many_tries" : c === "OLD10" ? caCodeProblem({ off_bp: 1000, ends_at: 1 }, 1, 0, false, 2) : caCodeProblem(c === "SAVE10" ? code10 : null, basketSum().goods, 0, false, 0); B.refused = why ?? ""; if (why) B.tries += 1; else { B.code = c!; B.typed = ""; } }
  if (v === "nocode") B.code = "";
  if (v === "tip") { const n = B.tipTyped.trim() ? ckParseAmount(B.tipTyped, decimals()) : null; B.tipBad = !n; if (n) { B.tip = n; B.tipTyped = ""; } } if (v === "notip") B.tip = 0;
  if (v === "card") { const ok = B.cardTyped.replace(/[^0-9a-z]/gi, "").toUpperCase() === CARD.replace(/-/g, "") && !B.cards.length; B.cardBad = !ok; if (ok) { B.cards = [CARD]; B.cardTyped = ""; } }
  if (v === "nocard") B.cards = B.cards.filter((c) => c !== x);
  if (v === "you") { B.proved = true; L.view = "pay"; L.step = "review"; send(); }
  if (v === "free") { B.tried = true; if (planMail()) { B.plan = "free"; B.tried = false; LOG.emit("CartPlanMoved", { plan: LINK, state: "free" }, "server"); } else document.getElementById("ckEmail")?.focus(); }
  if (v === "start") {
    B.tried = true; const choose = S.sample === "plan_two" && !B.every;
    if (B.agreed && !choose && caPlanOk("month", 14, unit(15), unit(18)) === null) { if (S.sample === "plan_once" && !B.first) { L.total = unit(38); L.paid = 0; L.amount = unit(38); L.view = "pay"; L.step = "review"; send(); } else planWaits(); }
  }
  if (v === "stop") { B.plan = "stopped"; LOG.emit("CartPlanMoved", { plan: LINK, state: "stopped" }, "server"); }
  if (["add", "drop", "code", "nocode", "card", "nocard", "tip", "notip"].includes(v)) { B.quote = null; B.ended = false; }
}

/** Fix my payment, the customer's own choices: the failed renewal is a real case in LynkRecover's rules, so what is refused there is refused here. */
let R = new LiveRecovery(), RCASE = "";
const F = { open: "" as CkChoices["open"], n: 2, gap: 14, day: 0, pause: 30, done: null as CkChoices["done"] };
const rDate = (day: string): string => C.date(Date.parse(`${day}T12:00:00Z`));
function fixDays(): { day: number; label: string }[] {   // the days the shop still waits for, each one day of the month
  const now = Math.floor(Date.now() / 1000), c = R.cases.get(RCASE)!, n = Math.min(27, Math.floor((c.opened - now) / CK_DAY) + c.policy.window_days - 1), out: { day: number; label: string }[] = [];
  for (let i = 1; i <= n; i++) { const d = rcDay(now + i * CK_DAY), m = Number(d.slice(8)); if (rcMoveDay(rcDay(now), m) === d) out.push({ day: m, label: rDate(d) }); } return out;
}
function choices(): CkChoices {
  const c = R.cases.get(RCASE)!, q = RECOVERY.choices, days = fixDays(); if (!days.some((d) => d.day === F.day)) F.day = days[0]?.day ?? 0;
  const plan = c.plan ?? rcParts(c.amount, F.n, rcDay(Math.floor(Date.now() / 1000)), F.gap) ?? [];
  return { open: F.open, parts: q.parts, n: F.n, gaps: q.parts_gap_days, gap: F.gap, plan: plan.map((p) => ({ day: rDate(p.day), amount: p.amount })), days, day: F.day, pauses: q.pause_days, pause: F.pause, canPause: c.kind === "renewal" && !c.pause, done: F.done };
}
function choose(v: string, x: string): void {
  if (!S.online) return; const now = Math.floor(Date.now() / 1000), c = R.cases.get(RCASE)!;
  if (v === "open") F.open = F.open === x ? "" : x as CkChoices["open"]; if (v === "n") F.n = Number(x); if (v === "gap") F.gap = Number(x); if (v === "pause") F.pause = Number(x);
  if (v === "again") { F.done = null; F.open = ""; c.plan = null; }
  if (v === "choose" && F.open && R.choose(RCASE, c.customer, F.open, now, F.open === "parts" ? { n: F.n, gap: F.gap } : F.open === "day" ? { day: F.day } : F.open === "pause" ? { days: F.pause } : {}) === null) {
    F.done = { what: F.open, day: F.open === "day" ? rDate(rcMoveDay(rcDay(now), F.day)!) : F.open === "pause" ? C.date(c.pausedUntil! * 1000) : "" }; LOG.emit("RecoveryMoved", { case_id: LINK, state: c.state }, "server");
  }
}

function load(sample: Sample): void {
  S.sample = sample;
  Object.assign(L, { kind: "pay_link", total: unit(120), paid: 0, stopped: false, endsIn: 30, minePaid: false, membersPaid: 1, amount: null, typed: "", tried: false, receipt: false, view: "link", step: "review", way: "", payId: "", tries: 1, fixUsed: false, used: 0, delivered: false, at: 0 });
  const now = Math.floor(Date.now() / 1000); R = new LiveRecovery(); R.agree("me", "card", "sandbox"); RCASE = R.failed("me", "renewal", unit(120), C.pack().currency, "insufficient_funds", now, { way: "card", provider: "sandbox" });
  Object.assign(F, { open: sample === "fix_parts" ? "parts" : sample === "fix_day" ? "day" : sample === "fix_pause" ? "pause" : sample === "fix_stop" ? "stop" : "", n: 2, gap: 14, day: 0, pause: 30, done: null });
  if (sample === "fix_chosen") { F.open = "parts"; choose("choose", ""); }
  if (sample === "part_paid") L.paid = unit(45);
Object.assign(B, { added: [], code: "", typed: "", refused: "", tries: 0, cards: [], cardTyped: "", cardBad: false, own: false, quote: null, ended: false, proved: false, asked: false, keep: false, saved: { most_paid: 0, last_used: 0 }, used: [], agreed: false, tried: false, way: "delivery", layout: "a" as "a" | "b", tip: 0, tipTyped: "", tipBad: false, paid: false, plan: "offer", every: "", first: false }); if (sample.startsWith("basket")) L.total = basketSum().total;
  if (sample.startsWith("basket")) L.kind = "basket";
  if (sample === "basket_total_first") { B.layout = "b"; B.tip = unit(1); B.way = "pickup"; }
  if (sample === "basket_code") { B.code = "SAVE10"; B.added = ["bread"]; }
  if (sample === "basket_refused") { B.typed = "OLD10"; B.refused = "ended"; B.cardTyped = "0000"; B.cardBad = true; }
  if (sample === "basket_cards") B.cards = [CARD];
  if (sample === "basket_you") { B.asked = true; L.view = "you"; }
  if (sample.startsWith("plan_")) B.plan = ({ plan_on: "on", plan_waiting: "waiting", plan_stopped: "stopped", plan_free_on: "free", plan_free_over: "free_over", plan_have: "have" } as Record<string, typeof B.plan>)[sample] ?? "offer";
  if (sample === "collect") { L.kind = "collect"; L.total = unit(100); L.paid = ckEqualShares(unit(100), MEMBERS)!["b"]!; }
  if (sample === "donation") { L.kind = "donation"; L.total = null; L.paid = unit(1350); }
  if (sample === "digital" || sample.startsWith("download")) { L.kind = "digital"; L.total = unit(12); }
  if (inPaper()) { const p = PAPERS[sample]; P.open = p ? sample : ""; P.at = p ? new URL(shortAddress(p.id)!).pathname : ""; P.wrong = sample === "paper_wait" ? SHORT_PAY.wrong_tries : 1; P.typed = p ? "" : format("INV", "202612260000"); L.paid = unit(p?.paid ?? 0); }
  Object.assign(LS, { setup: null, picked: {}, answers: {}, times: 0, short: "", newTerms: false, thanks: false, closed: "", receive: "", code: { typed: "", on: "", refused: "" }, reminded: false, remindBad: false });
  if (sample.startsWith("sale")) {
    L.kind = "sale"; L.total = null; LS.setup = saleSetup(); LS.picked = clFirst(LS.setup.goods!);
    LS.code.on = sample === "sale" ? "SAVE10" : ""; if (sample !== "sale") { LS.picked = { box: 2, tea: 1 }; if (sample !== "sale_errors") LS.receive = t("ck_c_delivery"); }
    if (sample === "sale_errors") { L.tried = true; LS.picked = clFirst(LS.setup.goods!); LS.code.typed = "OLD10"; LS.code.refused = "ended"; LS.answers = { email: "ama@", answers: ["4111 1111 1111 1111", ""] }; }
    if (sample === "sale_short") LS.short = t("pp_box");
    if (sample === "sale_new_terms") LS.newTerms = true;
    if (sample === "sale_full") { LS.setup = { ...LS.setup, times: 40 }; LS.times = 40; LS.closed = t("ck_l_eg_closed"); }
  }
  if (sample === "sale_own") { LS.receive = t("ck_c_pickup"); B.own = true; }
  if (sample === "shared") { L.kind = "collect"; L.total = unit(100); L.paid = ckEqualShares(unit(100), MEMBERS)!["b"]!; LS.setup = { asks: { email: "may" } }; }
  if (sample.startsWith("range")) { L.kind = "donation"; L.total = null; L.paid = unit(1350); LS.setup = { least: unit(5), most: unit(500), asks: { email: "may" } }; L.typed = "5"; L.amount = unit(5); if (sample === "range_low") { L.typed = "2"; L.amount = unit(2); L.tried = true; } }
  if (sample === "thanks") { LS.setup = { after: t("ck_l_eg_after"), page: "https://mamas-kitchen.example/thanks" }; LS.thanks = true; L.paid = L.total ?? 0; }
  if (sample === "paid") L.paid = L.total ?? 0;
  if (sample === "ended") L.endsIn = 0;
  if (sample === "stopped") L.stopped = true;
  if (sample === "fix_no_retry") L.tries = 3;
  if (sample === "download_used") L.used = CHECKOUT.digital.most_downloads;
  if (sample.startsWith("pay_") && sample !== "pay_link") {   // the pay step's own screens, so every check walks them
    L.view = "pay"; L.step = sample === "pay_review" ? "review" : sample === "pay_waiting" ? "waiting" : sample === "pay_done" ? "done" : "failed";
    if (sample === "pay_done") L.at = Date.now();
  }
}
function linkView(): CkLinkView {
  if (inBasket()) { L.total = basketSum().total; L.paid = B.paid ? L.total : 0; }
  const now = Date.now() / 1000, many = CHECKOUT.kinds[L.kind].payers === "many";
  const state = ckState(L.kind, many ? null : L.total, L.paid, now + L.endsIn * CK_DAY - (L.endsIn ? 0 : 1), L.stopped, now, clFull(LS.setup?.times, LS.times, 0)), set = linkSet();
  const shares = L.kind === "collect" ? ckEqualShares(L.total!, MEMBERS)! : null;
  const base: CkLinkView = { kind: L.kind, state, shop: t("sample_shop"), what: what(), total: L.total, paid: L.paid, due: L.total === null ? null : many ? L.total : L.total - L.paid, payReady: ready(), online: S.online,
    ...(L.kind === "basket" ? { items: basketLines().map((l, i) => ({ name: t(l.name), qty: String(l.qty / 1000), amount: basketSum().lines[i]!.goods })) } : {}),
    ...(shares ? { share: { mine: shares["a"]!, minePaid: L.minePaid, members: MEMBERS.length, membersPaid: L.membersPaid + (L.minePaid ? 1 : 0) } } : {}),
    ...(L.kind === "donation" ? { suggested: [unit(5), unit(10), unit(25)], goal: unit(5000), receipt: L.receipt, receiptKind: ckReceiptKind(C.pack() as { checkout?: { donor_receipts?: string } }) } : {}),
    ...(set ? { link: set } : {}), amount: L.amount, typed: L.typed, tried: L.tried, comingSoonHtml: L.notified ? noticeHtml(t, { level: "success", text: t("ck_soon_done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } }) };
  const own = linkOwn(base); return own ? { ...base, own: { currency: otherMoney(), amount: C.money(own.amount, otherMoney()), on: B.own, rate: own.hand ? null : { source: t("ad_sample"), time: C.clock(B.quote!.until * 1000) } } } : base;
}
/** The buyer's own currency on a link: the shop's price set by hand first, else the dated rate, held for a short time. */
function linkOwn(v: CkLinkView): { amount: number; hand: boolean } | null {
  const a = ckAmountOf(v), cur = otherMoney(), k = v.kind; if (!a || (v.due !== null && a > v.due) || inBasket() || !(k === "pay_link" || k === "sale") || !v.payReady) return null;
  const hand = clHandPrice(k, LS.setup ?? {}, cur, v.total, v.paid, a, LS.picked, LS.code.on ? code10 : null, (LS.setup?.receive ?? []).find((r) => r.name === LS.receive) ?? null); if (hand !== null) return { amount: hand, hand: true };
  const now = Math.floor(Date.now() / 1000); if (B.quoteOf !== a || !B.quote || (B.quote.until <= now && !B.own)) { B.quote = freshQuote(a); B.quoteOf = a; } return B.quote ? { amount: B.quote.amount, hand: false } : null;
}
/** Asks the provider (the sandbox here): the request waits, and only the provider's answer makes it paid or failed. */
function send(): void {
  const v = linkView(), amount = inBasket() ? basketSplit().rest : ckAmountOf(v), now = Math.floor(Date.now() / 1000), way = L.way || payWays()[0]?.id || "";
  if (L.step !== "review" || !S.online || amount === null) return;
  if (inBasket() && B.own && !caQuoteOpen(B.quote, now)) { B.quote = null; B.ended = true; L.view = "link"; return; }
  if (!inBasket() && B.own && v.own?.rate && !caQuoteOpen(B.quote, now)) { B.quote = null; B.ended = true; L.view = "link"; return; }
  if (inBasket() && way === "saved" && !B.proved && caSavedUse(B.saved, amount, now) === "step_up") { L.view = "you"; return; }
  L.step = payMove("review", "waiting"); L.payId = newId(); const id = L.payId;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, link: LINK, amount, currency: C.pack().currency }, "server");
  window.setTimeout(() => {
    if (L.payId !== id || L.step !== "waiting") return;
    const ok = !S.fail; L.step = payMove("waiting", ok ? "done" : "failed"); L.at = Date.now();
    LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: ok ? "confirmed" : "failed", source: "provider_callback" }, "server");
    if (ok && inBasket()) { B.paid = true; if (B.cards.length) LOG.emit("VoucherRedeemed", { redemption_id: newId(), voucher_id: newId(), amount: basketSum().total - amount, currency: C.pack().currency }, "server"); LOG.emit("CartPaid", { link: LINK, total: basketSum().total, currency: C.pack().currency, by_cards: basketSum().total - amount }, "server"); if (way !== "saved") B.used = [...B.used, way]; if (B.keep) B.asked = true; if (way === "saved") B.saved = { most_paid: Math.max(B.saved.most_paid, amount), last_used: now }; }
    if (ok && S.sample === "plan_once") B.first = true;
    if (ok && LS.setup) { LS.times += 1; LS.thanks = !!(LS.setup.after || LS.setup.page); if (clKept(LS.setup, LS.answers)["email"] && L.kind !== "donation") LOG.emit("PayReceiptSent", { payment_id: id, link: LINK }, "server"); }
    if (ok) { if (L.kind === "collect") L.minePaid = true; L.paid += amount; if (L.kind === "digital") { L.delivered = true; LOG.emit("DigitalGoodsDelivered", { payment_id: id, link: LINK, grant: newId() }, "server"); }
      if (L.kind === "donation" && L.receipt) LOG.emit("DonorReceiptSent", { payment_id: id, link: LINK, receipt_kind: ckReceiptKind(C.pack() as { checkout?: { donor_receipts?: string } }) }, "server"); }
    else { L.tries += 1; LOG.emit("PaymentFailed", { payment_id: id, link: LINK, reason: "declined" }, "server"); }
    draw();
  }, 1200);
}
function body(): string {
  const o = look();
  if (S.sample.startsWith("fix") && L.view === "link") {
    const made = Date.now() / 1000 - (S.sample === "fix_ended" ? CHECKOUT.fix.hours * 3600 : 600);
    return ckFixHtml({ state: L.fixUsed ? "used" : ckFixOpen(made, L.tries, "insufficient_funds", Date.now() / 1000), reason: "insufficient_funds", shop: t("sample_shop"), amount: L.total ?? 0, triesLeft: Math.max(0, CHECKOUT.fix.most_tries - L.tries), online: S.online, choices: choices() }, o);
  }
  if (S.sample.startsWith("download") && L.view === "link")
    return ckDownloadHtml({ state: ckDownloadState(Date.now() / 1000 - 3600, L.used, Date.now() / 1000), shop: t("sample_shop"), files: 2, left: CHECKOUT.digital.most_downloads - L.used, online: S.online }, o);
  if (L.view === "link" && inPaper()) return spPaperHtml(paperView(), o);
  if (L.view === "you") return caYouHtml(o);
  if (L.view === "link" && inBasket() && ready() && !B.paid) return basketBody();
  if (L.view === "link" && S.sample.startsWith("plan")) return planBody();
  if (L.view === "pay") {
    const v = linkView(), after0 = L.step === "done" && LS.setup?.after ? `<p class="ck-what" data-names="off">${esc(LS.setup.after)}</p>` : "", w = payWays(), own = inBasket() ? (B.own && B.quote ? C.money(B.quote.amount, otherMoney()) : "") : B.own && v.own ? v.own.amount : "";
    const after = L.step === "done" && L.kind === "digital" && L.delivered ? `<div class="ck-acts"><button type="button" class="primary" data-act="ck:files">${esc(t("ck_open_files"))}</button></div>` : "";
    const head = L.step === "review" ? focusHeadHtml({ t, icon, lang: W.htmlLang() }, { chip: "", act: "pay:close", cancel: true }) : "";   // the pay focus frame: only Cancel above the payment
    return head + payHtml({ t, icon, lang: W.htmlLang() }, { step: L.step, name: t("sample_shop"), handle: "mamas.kitchen", what: what(), amount: own || money(inBasket() ? basketSplit().rest : ckAmountOf(v) ?? 0), ways: w, ...(inBasket() && (L.way || w[0]?.id) !== "saved" ? { extra: caKeepHtml(o, B.keep) } : {}), way: L.way || w[0]?.id || "", online: S.online,
      ...(L.at ? { when: C.clock(L.at) } : {}) }) + after0 + after;
  }
  if (LS.thanks && LS.setup) return `<section class="ck-card">${noticeHtml(t, { level: "success", text: t("ck_st_paid") })}</section>${clAfterHtml(LS.setup.after, LS.setup.page && clPage(LS.setup.page) ? LS.setup.page : undefined, t("sample_shop"), o)}`;
  return `${B.ended && !inBasket() ? noticeHtml(t, { level: "warning", text: t("ck_c_rate_ended"), how: t("ck_c_rate_how") }) : ""}${ckLinkHtml(linkView(), o)}`;
}
function page(): string {
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(address())}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    <div class="pwait" data-wait-area data-shape="form">${body()}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = address();
  wireNotices(el); if (LS.setup) { wireFields(el, fields()); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" }); }
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
}
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "notify") L.notified = true;
  if (k === "ck") {
    if (v === "pick") { L.amount = Number(x); L.typed = ""; L.tried = false; }
    if (v === "c") basketAct(x, a.split(":").slice(3).join(":"));
    if (v === "continue" && inBasket()) { L.way = ""; L.view = "pay"; L.step = "review"; if (!basketSplit().rest) { L.step = payMove("review", "waiting"); L.step = payMove("waiting", "done"); B.paid = true; L.at = Date.now(); LOG.emit("CartPaid", { link: LINK, total: basketSum().total, currency: C.pack().currency, by_cards: basketSum().total }, "server"); } }
    else if (v === "continue") { L.tried = true; if (ckProblem(linkView()) === null) { L.view = "pay"; L.step = "review"; } }
    if (v === "l" && x === "n" && LS.setup) { const [, , , ref = "", by = ""] = a.split(":"), g = LS.setup.goods?.find((y) => y.ref === ref); if (g && S.online) { LS.picked = { ...LS.picked, [ref]: Math.min(g.most, Math.max(g.least, (LS.picked[ref] ?? 0) + Number(by))) }; LS.short = ""; } }
    if (v === "l" && x === "nocode") LS.code.on = "";
    if (v === "l" && x === "usecode" && S.online) { const c = caCode(LS.code.typed), why = c === "OLD10" ? caCodeProblem({ off_bp: 1000, ends_at: 1 }, 1, 0, false, 2) : caCodeProblem(c === "SAVE10" ? code10 : null, 1, 0, false, 0); LS.code.refused = why ?? ""; if (!why) { LS.code.on = c!; LS.code.typed = ""; } }
    if (v === "l" && x === "remind" && S.online) { if (emailCheck(EMAIL_DOMAINS, LS.answers.email ?? "").state === "ok") LS.reminded = true; else { LS.remindBad = true; window.setTimeout(() => document.getElementById("ckEmail")?.focus(), 60); } }
    if (v === "ch") choose(x, a.split(":")[3] ?? "");
    if (v === "paper" && S.online && P.wrong < SHORT_PAY.wrong_tries) openPaper();
    if (v === "paypaper" && S.online) { L.view = "pay"; L.step = "review"; }
    if (v === "other" && S.online) { L.view = "pay"; L.step = "review"; }
    if (v === "part" && S.online) { L.amount = R.cases.get(RCASE)!.plan![0]!.amount; L.view = "pay"; L.step = "review"; }
    if (v === "retry" && S.online) { L.fixUsed = true; L.view = "pay"; L.step = "review"; send(); }
    if (v === "open" && S.online && L.used < CHECKOUT.digital.most_downloads) { L.used += 1; LOG.emit("DownloadOpened", { file: Number(x) + 1 }, "server"); }
    if (v === "files") { S.sample = "download"; L.view = "link"; L.used = 0; }
  }
  if (k === "pay") {
    if (v === "send") send();
    if (v === "again") L.step = payMove("failed", "review");
    if (v === "close") { if (B.first && B.plan === "offer") planWaits(); if (LS.setup && !LS.thanks && L.step === "done") { LS.answers = {}; LS.picked = clFirst(LS.setup.goods ?? []); } L.view = "link"; L.step = "review"; L.amount = null; L.typed = ""; L.tried = false; }
  }
  if (k === "toggle" && v === "payway") L.way = x;
  if (k === "toggle" && v === "ck") { if (x === "receipt") L.receipt = !L.receipt; if (x === "receive") LS.receive = LS.setup?.receive?.[Number(a.split(":")[3])]?.name ?? ""; if (x === "terms") { LS.answers.agreed = !LS.answers.agreed; LS.newTerms = false; } if (x === "own") { B.own = !B.own; B.ended = false; } if (x === "way") { B.way = a.split(":")[3] === "pickup" ? "pickup" : "delivery"; B.quote = null; } if (x === "agree") { B.agreed = !B.agreed; B.tried = false; } if (x === "keep") B.keep = !B.keep; if (x === "every") { B.every = a.split(":")[3] ?? ""; B.agreed = false; B.tried = false; } }
  draw();
}
/** What the buyer types on a link stays while the page is drawn again; nothing is sent before they go on. */
function typedLink(el: HTMLInputElement): void {
  const k = el.dataset["in"]!.slice(5), q = /^q:(\d)$/.exec(k); if (q) { const all = [...(LS.answers.answers ?? [])]; for (let i = 0; i <= Number(q[1]); i++) all[i] ??= ""; all[Number(q[1])] = el.value; LS.answers.answers = all; return; }
  if (k === "code") { LS.code.typed = el.value; return; }
  if (k === "email" || k === "name" || k === "company" || k === "tax" || k === "address" || k === "country") { LS.answers[k] = el.value; if (k === "email") LS.remindBad = false; }
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  load("pay_link"); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["in"] === "ck:day") { F.day = Number(el.value); return; } if (el.dataset["in"]?.startsWith("ck:l:")) typedLink(el); if (el.dataset["act"]?.startsWith("toggle:")) act(el.dataset["act"]); });
  $("#screen").addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset["in"] === "ck:c:code") B.typed = el.value; if (el.dataset["in"] === "ck:c:card") B.cardTyped = el.value; if (el.dataset["in"] === "ck:c:tip") B.tipTyped = el.value;
    if (el.dataset["in"]?.startsWith("ck:l:")) typedLink(el);
    if (el.dataset["in"] === "ck:paper") P.typed = el.value;
    if (el.dataset["in"] === "ck:amount") { L.typed = el.value; L.amount = el.value.trim() ? ckParseAmount(el.value, decimals()) ?? 0 : null; }   // typing never redraws: nothing typed is lost
  });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) { panel(); load(S.sample); } draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
