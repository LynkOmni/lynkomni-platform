/** The Business app's place for LynkMarket orders on sample data: the desk (ts/src/marketdesk.ts) with a sandbox that answers as the
 *  cloud would, on the same rules (services/market.py). A page's later part: the first screen never waits for it. */
import { MARKET } from "./market.generated.js";
import type { MpdPage } from "./marketpagedesk.js";
import { tokens } from "./tokens.js";
import { abdMay, type AbdDesk } from "./marketabroaddesk.js";
import { mpoOrders } from "./marketpayouts.js";
import { mkCoach, mkMayMove, mkStanding } from "./market.js";
import type { MkCoachFacts, MkStep } from "./market.js";
import { parseAmount } from "./enterprise.js";
import { MarketDesk } from "./marketdesk.js";
import { MKR, mrWeighed } from "./marketrules.js";
import type { OdItem, OdOffer } from "./marketofferdesk.js";
import type { MoLine } from "./marketoffers.js";
import type { CwItem } from "./marketchoicedesk.js";
import { mitChanged } from "./marketitems.js";
import type { MidItem } from "./marketitemsdesk.js";
import type { MsAsk, MsDesk, MsLook, MsOrder } from "./marketdesk.js";

export interface DdGoods { name: string; price: number }
/** What the page gives: typed amounts are read here, as whole minor units, so the first screen does not carry the reader. */
export type DdLook = Omit<MsLook, "parse">;
const ddLook = (o: DdLook): MsLook => ({ ...o, parse: (x) => parseAmount(x, o.decimals) });
const DD_CODE = "123456";                                       // the sample code the page names as a sample

/** The words of the sample shirt, in the reader's language. */
export interface DdWords { contents: string; keep: string; head: string; how: string; shirt: string; blue: string; white: string; ask: string; gift: string; note: string; firm: string }
/** Sample orders, problems, returns, reviews and figures made from the shop's own sample goods, now. */
export function ddSample(goods: readonly DdGoods[], currency: string, now: number, said: string, w: DdWords, home = ""): MsDesk {
  const g = (i: number): DdGoods => goods[i % goods.length]!, min = 60, hour = 3600, day = 86400, answer = MARKET.orders.answer_minutes * min, ask = MARKET.problems.answer_hours * hour;
  const o = (id: string, code: string, step: MkStep, way: string, cash: boolean, ago: number, lines: [number, number][], more: Partial<MsOrder> = {}): MsOrder => {
    const ls = lines.map(([i, qty]) => ({ name: g(i).name, qty, price: g(i).price }));
    return { id, code, step, way, cash, total: ls.reduce((a, l) => a + l.price * l.qty, 0), currency, at: now - ago, answerBy: step === "placed" ? now - ago + answer : null, why: null, refund: "none", lines: ls, ...more };
  };
  const orders = [o("o1", "LOORD-7215-3380-1149", "placed", "delivery", true, 12 * min, [[0, 2], [3, 1]]), o("o2", "LOORD-4408-9172-6059", "placed", "pickup", false, 25 * min, [[4, 3]]),
    o("o3", "LOORD-1937-5526-8813", "accepted", "delivery", false, 70 * min, [[5, 1], [6, 4]], { readyBy: now - 10 * min }), o("o4", "LOORD-6602-1849-3378", "on_the_way", "delivery", true, 2 * hour, [[2, 2]]),
    o("o5", "LOORD-3051-7794-2268", "failed", "delivery", false, 5 * hour, [[10, 2]], { why: "buyer_away", refund: "due" }), o("o7", "LOORD-5517-4302-8864", "accepted", "pickup", true, 40 * min, [[0, 2]], { readyBy: now + 20 * min, rules: { weigh: [{ id: "w1", name: g(0).name, asked: 2000 }] } }), o("o8", "LOORD-2093-6648-1171", "placed", "pickup", false, 5 * min, [[8, 1]], { rules: { pharmacy: true, pharmacist: false } }),
    o("o9", "LOORD-8840-1956-3300", "ready", "delivery", true, 65 * min, [[7, 1]], { rules: { hotBy: now - 60 } }), o("o10", "LOORD-6126-7703-4409", "ready", "pickup", true, 30 * min, [[9, 1]], { rules: { idCheck: true } }), o("o6", "LOORD-9483-0617-5522", "received", "pickup", true, 2 * day, [[1, 2]])];
  const item = (i: number, seen: number | null, seenChange: number | null, n: number, ordersChange: number | null, reviews: number, stars: number | null, was: number | null = null, more: Partial<MkCoachFacts> = {}): MsDesk["items"][number] =>
    ({ name: g(i).name, seen, seenChange, orders: n, ordersChange, perHundred: seen === null ? null : Math.floor((2000 * n + seen) / (2 * seen)), money: n * g(i).price, currency, reviews, stars, price: g(i).price, priceWas: was, coach: mkCoach({ category: "pantry", in_stock: true, text: said.repeat(4), pictures: 3, ways: ["pickup", "delivery"], unit: true, seen, orders: n, ...more }) });
  const cost = g(5).price * 4, shirt: CwItem = { id: "c1", title: w.shirt, kinds: ["size", "colour"], chart: { measures: ["chest", "length"], rows: { S: [960, 680], M: [1020, 700], L: [1080, 720] } }, rows: ["S", "M", "L"].flatMap((size, i) => [w.blue, w.white].map((colour, j) => ({ id: `c1${i}${j}`, pick: { size, colour }, price: cost + (i === 2 ? Math.round(cost / 10) : 0), stock: i === 1 && j === 1 ? 0 : 4 + i + j, code: "" }))) };
  const items: OdItem[] = goods.slice(0, 8).map((x, i) => ({ id: `g${i}`, name: x.name, category: "pantry", price: x.price, listed: now - 90 * day, prices: [], ...(i === 0 ? { goes: ["g1", "g2"] } : {}), ...(i === 6 ? { day: Math.floor(now / day) + 12, ahead: 7 } : {}), ...(i === 4 ? { steps: [{ from: 10, price: x.price - Math.ceil(x.price / 10) }] } : {}) })), run = (of: Partial<OdOffer> & Pick<OdOffer, "id" | "kind">): OdOffer => ({ from: now - 4 * day, to: now + 3 * day, state: "on", orders: 0, given: 0, ...of });
  const sold = orders.map((x) => x.lines.map((l): MoLine => [items.find((y) => y.name === l.name) ?? { id: l.name, category: "pantry", price: l.price }, l.qty * 1000]));
  const offers: OdOffer[] = [run({ id: "f1", kind: "percent", bp: 2000, skus: ["g0"], orders: 6, given: 6 * Math.round(g(0).price / 5) }), run({ id: "f2", kind: "spend", least: g(5).price * 5, off: g(5).price, code: "WELCOME", once: true, orders: 2, given: 2 * g(5).price }), run({ id: "f3", kind: "n_pay", n: 3, pay: 2, skus: ["g3"], from: now - 20 * day, to: now - 6 * day, state: "over", orders: 9, given: 9 * g(3).price })];
  const today = Math.floor(now / day), first = orders[0]!; first.wish = { slot: [today + 1, 600, 660], gift: { words: w.gift, wrap: true }, note: w.note, reward: g(1).name, firm: { name: w.firm, number: "P051234567X" } };
  const face = (back: string, front: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${back}"/><path d="M36 44h48l8 56a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" fill="${front}"/><path d="M40 44c0-20 40-20 40 0" fill="none" stroke="${front}" stroke-width="6"/></svg>`)}`, L = tokens.light;
  const page = (): MpdPage => ({ details: { contents: w.contents, keep: w.keep }, parts: [{ head: w.head, text: w.how, picture: "s2" }], pictures: [{ id: "s1", src: face(L["accent-essential"], L["brand-primary"]), print: "" }, { id: "s2", src: face(L["accent-booking"], L["brand-ink"]), print: "" }], test: null });
  const shelf: MidItem[] = goods.slice(0, 8).map((x, i) => ({ id: `g${i}`, name: x.name, text: i < 5 ? said : "", category: "pantry", price: x.price, live: i !== 7, on_hand_milli: i === 6 ? null : i === 3 ? 0 : (i + 4) * 1000, unit: i === 0 ? { qty_milli: 1000, per: "kg" } : null, ways: null, code: null, ...(i < 2 ? { page: { ...page(), ...(i ? { test: { v: { what: "name", name: `${x.name} +` }, a: { seen: 412, orders: 21 }, b: { seen: 405, orders: 46 } } } : {}) } } : {}) })), spare = goods[8] ?? goods[0]!;
  const doing = mkStanding(Array.from({ length: 42 }, (_, i) => ({ step: i % 14 === 3 ? "refused" : "received", late: i % 9 === 1, problem: i === 20 })));
  // SANDBOX: the payment partner's own report and its fee; real figures come only from the partner
  const dayOf = (ago: number): string => new Date((now - ago * day) * 1000).toISOString().slice(0, 10), past: Record<string, string> = { h1: "LOORD-1174-8036-4498", h2: "LOORD-5530-2918-7745", h3: "LOORD-8126-4470-9931" };
  const line = (ref: string, i: number, qty: number, payout: string): { ref: string; amount: number; provider_fee: number; lynkomni_part: number; payout: string } => { const amount = g(i).price * qty; return { ref, amount, provider_fee: Math.round(amount * 0.015), lynkomni_part: Math.round(amount * 0.08), payout }; };
  const lines = [line("h1", 11, 1, "y1"), line("h2", 5, 4, "y1"), line("h3", 5, 1, "y2")], net = (y: string): number => lines.filter((l) => l.payout === y).reduce((a, l) => a + l.amount - l.provider_fee - l.lynkomni_part, 0);
  const paid = { currency, past, all: mpoOrders([{ id: "y1", expected_on: dayOf(8), day: dayOf(8), amount: net("y1"), currency, state: "arrived" }, { id: "y2", expected_on: dayOf(-1), day: dayOf(-1), amount: net("y2") + g(2).price, currency, state: "expected" }], lines, [...Object.keys(past).map((k) => ({ ref: k, order: k, paid: lines.find((l) => l.ref === k)!.amount })), ...orders.filter((x) => !x.cash && x.refund === "none").map((x) => ({ ref: x.id, order: x.id, paid: x.total }))]) };
  const travel = [...shelf.filter((x) => abdMay(x.category)).map((x) => ({ id: x.id, name: x.name, category: x.category })), { id: shirt.id, name: w.shirt, category: "fashion" }];
  const abroad: AbdDesk = { home, currency, ready: true, rows: (["FR", "US", "JP"].filter((c) => c !== home).slice(0, 2)).map((to, i) => ({ to, fee: g(5).price * (2 + i), more: g(5).price, days: [6 + 2 * i, 12 + 2 * i] })), items: travel, facts: { [shirt.id]: { what: w.shirt, origin: /^[A-Z]{2}$/.test(home) ? home : "FR", grams: 250, code: "6105.10" } } };
  return { standing: doing, paid, abroad, goods: { currency, items: shelf, stock: [{ code: "4006381333931", name: spare.name, price: spare.price }] }, orders, times: { currency, wrap: Math.max(1, Math.round(g(0).price / 5)), away: null, times: { hours: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [String(d), [[540, 1080]]])), slot: 60, ahead: 7, lead: 60 } }, questions: [{ id: "q1", item: w.shirt, text: w.ask, answer: null, others: 1 }, { id: "q2", item: g(0).name, text: w.ask, answer: said, others: 0 }], offers: { currency, items, offers, orders: sold }, choices: { currency, items: [shirt] },
    problems: [{ id: "p1", order: "LOORD-8126-4470-9931", kind: "damaged", want: "refund", text: said, items: [g(5).name], most: g(5).price, currency, step: "open", answerBy: now - 3 * hour + ask }, { id: "p2", order: "LOORD-2749-6085-1138", kind: "missing_items", want: "replace", text: "", items: [g(6).name], most: 2 * g(6).price, currency, step: "offered", answerBy: null }],
    returns: [{ id: "r1", order: "LOORD-5530-2918-7745", item: `${w.shirt} (M, ${w.blue})`, to: `${w.shirt} (L, ${w.blue})`, step: "asked", shopPays: false }, { id: "r2", order: "LOORD-1174-8036-4498", item: g(11).name, step: "accepted", shopPays: true }],
    reviews: [{ id: "v1", item: g(0).name, stars: 5, text: "", answer: null, pictures: 1 }, { id: "v2", item: g(5).name, stars: 2, text: said, answer: null, pictures: 0 }],
    owed: [], items: [item(0, 180, 20, 27, 8, 14, 46, null, { pictures: 1 }), item(3, 64, -20, 8, 0, 6, 42, g(3).price + Math.round(g(3).price / 10), { problems: { damaged: 3 }, ways: ["pickup"] }), item(9, null, null, 1, null, 0, null, null, { in_stock: false, pictures: 0, text: "" })],
    words: [{ word: g(0).name.toLowerCase(), visits: 41 }, { word: g(3).name.toLowerCase(), visits: 17 }], addWords: ["XL"],
    brands: { questions: [{ id: "bq1", name: `K1vora ${g(1).name}`, brand: "Kivora", reason: "look_alike", text: "", step: "asked", hidden: true, answerBy: now + 60 * hour, againBy: null }, { id: "bq2", name: g(3).name, brand: "Ndoma Peak", reason: "copied_picture", text: "", step: "removed", hidden: true, answerBy: null, againBy: now + 9 * day }],
      notes: [{ item: `Zelt ${g(4).name}`, brand: "Zelt", do: "keep_proof" }], brands: [{ id: "bb1", name: "Oku", kind: "trademark", until: "2031-05-31", state: "confirmed" }], reports: [{ id: "bp1", name: "0ku", reason: "name_misused", step: "asked" }], pausedUntil: null } };
}

export class DeskDemo {
  readonly desk: MarketDesk; private back: { x: MidItem; now: object; was: object }[] = []; private tries: number = MARKET.orders.code.most_tries; private n = 0;
  constructor(goods: readonly DdGoods[], currency: string, private now: number, said: string, w: DdWords, private readonly redraw: () => void, home = "") { this.desk = new MarketDesk(ddSample(goods, currency, now, said, w, home)); const I = this.desk.I; I.draw = redraw; I.pics = (id, pictures) => { const x = this.desk.d.goods.items.find((y) => y.id === id); if (x?.page) x.page.pictures = pictures; }; }
  get waiting(): number { return MarketDesk.waiting(this.desk.d, this.now); }
  /** What waits is counted by the page's own clock. */
  left(o: DdLook): string { return this.desk.I.left(ddLook(o)); }
  payouts(o: DdLook): string { return this.desk.payouts(ddLook(o)); }
  html(o: DdLook): string { const l = ddLook(o); this.now = l.now; return this.desk.html(l); }
  input(field: string, value: string): boolean { return this.desk.input(field, value); }
  /** A chosen file of items, read on the device. */
  /** A chosen picture of the open item: every rule is checked on the device first. */
  picture(f: File): void { this.desk.I.picture(f); }
  items(text: string, name: string, look: DdLook): void { this.desk.I.file(text, name, ddLook(look)); }
  file(id: string, name: string): void { this.desk.B.take(id, name); }
  act(act: string, look: DdLook): void { const o = ddLook(look), a = this.desk.act(act, o); if (a) this.answer(a, o); }
  /** Money owed back for part of an order: cash goes by hand, anything else through the payment partner. */
  private owe(order: string, amount: number, currency: string, cash: boolean): void { if (amount > 0) this.desk.d.owed.push({ id: `b${++this.n}`, order, amount, currency, byHand: cash, state: "due" }); }
  /** The sandbox's answer, as the cloud gives it (services/market.py). */
  answer(a: MsAsk, o: MsLook): void {
    const d = this.desk.d, b = d.brands, B = this.desk.B;
    if (a.what === "brand_answer" || a.what === "brand_again") { b.questions.find((q) => q.id === a.id)!.step = a.what === "brand_again" ? "again" : "answered"; return; }
    if (a.what === "brand_withdraw") { b.reports.find((r) => r.id === a.id)!.step = "withdrawn"; return; }
    if (a.what === "brand_add") { b.brands.push({ id: `br${++this.n}`, name: a.record.name.trim(), kind: a.record.kind, until: a.record.day, state: "waiting" }); B.told = { level: "success", text: o.t("mkb_checking") }; return; }
    if (a.what === "brand_report") { b.reports.unshift({ id: `rp${++this.n}`, name: a.address.split("/").pop()!.replace(/-LOLST-.*/i, "").replace(/-/g, " "), reason: a.reason, step: "asked" }); B.told = { level: "success", text: o.t("mkb_after", { n: o.num(72) }) }; return; }
    if (a.what === "abroad" || a.what === "abroad_facts") { if (a.what === "abroad") d.abroad.rows = a.rows; else d.abroad.facts = a.facts; this.desk.A.kept(); return; }
    if (a.what === "times" || a.what === "away" || a.what === "wrap") { if (a.what === "times") d.times.times = a.times; else if (a.what === "away") d.times.away = a.away; else d.times.wrap = a.wrap; this.desk.T.kept(this.desk.day(o)); return; }
    if (a.what === "items") {                                            // alcohol and pharmacy items wait for the country's law and the shop's licence
      const not = a.rows.flatMap((x, i) => ("rules" in (MARKET.categories as Record<string, object>)[x.category!]! ? [i] : []));
      a.rows.forEach((x, i) => { if (not.includes(i)) return; const L = d.goods.items, at = L.findIndex((y) => y.id === x.listing), y: MidItem = { id: x.listing ?? `n${++this.n}`, name: x.name!, text: x.text ?? "", category: x.category!, price: x.price!, live: at < 0 || L[at]!.live, on_hand_milli: x.on_hand_milli ?? null, unit: x.unit ?? null, ways: x.ways ? [...x.ways] : null, code: x.code ?? null, ...(L[at]?.page ? { page: L[at]!.page! } : {}) }; if (at < 0) L.push(y); else L[at] = y; });
      this.desk.I.kept(o, a.one, not); return;
    }
    if (a.what === "page" || a.what === "page_words" || a.what === "page_pics" || a.what === "page_try" || a.what === "page_keep") {
      const x = d.goods.items.find((y) => y.id === a.id), p = x?.page; if (!x || !p) return;
      if (a.what === "page") { p.details = a.details; p.parts = a.parts; } else if (a.what === "page_words") x.text = a.text; else if (a.what === "page_pics") p.pictures = a.pictures;
      else if (a.what === "page_try") p.test = { v: a.v, a: { seen: 0, orders: 0 }, b: { seen: 0, orders: 0 } };
      else { const v = p.test?.v; if (a.use === "b" && v?.name) x.name = v.name; if (a.use === "b" && v?.picture) p.pictures = [...p.pictures.filter((y) => y.id === v.picture), ...p.pictures.filter((y) => y.id !== v.picture)]; p.test = null; }
      this.desk.I.page(x.id, a.what === "page_pics" ? null : "mkd_o_saved"); return;
    }
    if (a.what === "items_change") { const rows = d.goods.items.flatMap((x) => { const now = a.ids.includes(x.id) ? mitChanged(x, a.change) : null; return now ? [{ x, now, was: Object.fromEntries(Object.keys(now).map((k) => [k, x[k as keyof MidItem]])) }] : []; }); for (const r of rows) Object.assign(r.x, r.now); this.back = rows; this.desk.I.changed(o, rows.length); return; }
    if (a.what === "items_undo") { const rows = this.back.filter((r) => Object.entries(r.now).every(([k, v]) => r.x[k as keyof MidItem] === v)); for (const r of rows) Object.assign(r.x, r.was); this.back = []; this.desk.I.undone(o, rows.length); return; }
    if (a.what === "question") { d.questions.find((q) => q.id === a.id)!.answer = a.text; return; }
    if (a.what === "offer") { const L = d.offers.offers, ok = !a.offer.code || !L.some((x) => x.code === a.offer.code && x.state !== "over"); if (ok) L.unshift({ ...a.offer, id: `f${++this.n + 3}`, state: "on", orders: 0, given: 0 }); this.desk.F.done(o, ok); return; }
    if (a.what === "offer_end") { const x = d.offers.offers.find((y) => y.id === a.id); if (x) { x.state = "over"; x.to = o.now; } return; }
    if (a.what === "day") { d.offers.items = d.offers.items.map((x) => (x.id === a.id ? { ...x, day: a.day, ...(a.day === null ? { ahead: 0 } : {}) } : x)); this.desk.F.done(o, true); return; }
    if (a.what === "goes") { d.offers.items = d.offers.items.map((x) => (x.id === a.id ? { ...x, goes: a.ids } : x)); this.desk.F.done(o, true); return; }
    if (a.what === "steps") { d.offers.items = d.offers.items.map((x) => (x.id === a.id ? { ...x, steps: a.steps } : x)); this.desk.F.done(o, true); return; }
    if (a.what === "choices") { const L = d.choices.items, i = L.findIndex((x) => x.id === a.item.id), item = { ...a.item, id: i < 0 ? `c${++this.n + 1}` : a.item.id, rows: a.item.rows.map((r) => ({ ...r, id: r.id || `cr${++this.n}` })) }; if (i < 0) L.push(item); else L[i] = item; this.desk.O.kept(o); return; }
    if (a.what === "order") {
      const x = d.orders.find((y) => y.id === a.id)!;
      if (a.to === "hand_over") {
        if (this.tries < 1 || a.code !== DD_CODE) { this.tries = Math.max(0, this.tries - 1); this.desk.told = this.tries ? { level: "error", text: o.t("mkd_code_wrong", { n: o.num(this.tries) }), field: "msCode", how: o.t("fd_type_again") } : { level: "error", text: o.t("mkd_code_locked"), field: "msCode", how: o.t("mkd_code_new") }; return; }
        this.tries = MARKET.orders.code.most_tries;
      }
      const to: MkStep = a.to === "hand_over" || a.to === "done_online" ? "received" : a.to;
      if (mkMayMove(x.step, to, to === "received" ? "cloud" : "shop")) return;
      x.step = to; x.answerBy = null; if (a.minutes) { d.readyIn = a.minutes; x.readyBy = o.now + a.minutes * 60; } if (a.reason) x.why = a.reason; if ((to === "refused" || to === "failed") && !x.cash) x.refund = "due"; return;
    }
    if (a.what === "time") { d.orders.find((y) => y.id === a.id)!.readyBy = o.now + a.minutes * 60; return; }
    if (a.what === "made") { d.orders.find((y) => y.id === a.id)!.rules!.hotBy = o.now + MKR.hot.minutes * 60; return; }
    if (a.what === "weigh") {                                             // less comes off what the buyer pays; more is the shop's gift
      const x = d.orders.find((y) => y.id === a.id)!, w = x.rules!.weigh!.find((y) => y.id === a.line)!, r = mrWeighed({ price: x.lines.find((l) => l.name === w.name)!.price, qty_milli: w.asked }, a.milli);
      if ("why" in r) this.desk.R.tooLight(a.line); else { w.real = a.milli; x.total -= r.back; } return;
    }
    if (a.what === "problem") { const p = d.problems.find((y) => y.id === a.id)!, full = (a.outcome === "refund" && a.amount === p.most && p.want === "refund") || (a.outcome === "replace" && p.want === "replace"); p.answerBy = null; p.step = full ? "settled" : "offered"; if (full && a.outcome === "refund") this.owe(p.order, a.amount, p.currency, true); return; }
    if (a.what === "return") { const r = d.returns.find((y) => y.id === a.id)!, i = d.items.find((y) => y.name === r.item) ?? d.items[0]!; r.step = a.to; if (a.to === "back") this.owe(r.order, i.price, i.currency, false); return; }
    if (a.what === "review") { d.reviews.find((y) => y.id === a.id)!.answer = a.text; return; }
    // money through the payment partner: asked now, returned only when the partner says so
    const done = a.what === "refund" ? d.orders.find((y) => y.id === a.id)! : null, back = a.what === "back" ? d.owed.find((y) => y.id === a.id)! : null;
    if (done) done.refund = "asked"; if (back) back.state = "asked";
    setTimeout(() => { if (done) done.refund = "returned"; if (back) d.owed.splice(d.owed.indexOf(back), 1); this.redraw(); }, 1500);
  }
}
