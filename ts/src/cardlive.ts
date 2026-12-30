/** LynkVCard's engine for a business (rules in catalog/card-program.v1.json; Johnny's VCC-01 to VCC-20): cards asked for and approved,
 *  budgets, rules of the business, the budget and the card on every payment, the life of a payment from the hold to the money taken,
 *  receipts, regular payments, signals, disputes, bills paid by card, and the check of the issuer's file. A licensed issuer makes the
 *  cards, holds the money and gives every answer; there is no card number anywhere here, only the last four digits it tells. */
import { CARD_PROGRAM } from "./cardprogram.generated.js";
import { tpHalf } from "./tillprice.js";

export type CdRole = (typeof CARD_PROGRAM.roles)[number]; export type CdWay = (typeof CARD_PROGRAM.ways)[number]; export type CdWindow = (typeof CARD_PROGRAM.windows)[number]; export type CdWhy = (typeof CARD_PROGRAM.reasons)[number]; export type CdKind = (typeof CARD_PROGRAM.kinds)[number];
/** What is not said is not limited. A list that is said and empty lets nothing through. */
export interface CdRules { each?: number; day?: number; week?: number; month?: number; year?: number; life?: number; times?: number; merchants?: readonly string[]; not_merchants?: readonly string[]; mccs?: readonly string[]; not_mccs?: readonly string[]; countries?: readonly string[]; not_countries?: readonly string[]; ways?: readonly CdWay[]; days?: readonly number[]; from_min?: number; to_min?: number }
export interface CdBudget { id: string; name: string; owner: string; month: number; rules: CdRules; extra: Record<string, number> }
export interface CdCard { id: string; last4: string; name: string; holder: string; kind: CdKind; budget: string; currency: string; rules: CdRules; state: "active" | "frozen" | "closed"; until?: number; uses?: number; first_only?: boolean; bill?: { id: string; amount: number }; tokens: { id: string; device: string; on: boolean }[]; from?: string; made: number; stopped: string[] }
export interface CdAsk { id: string; card: string; amount: number; merchant: string; name: string; mcc: string; country: string; way: CdWay; at: number; /** What the shop asked for in its own money. */ told?: { amount: number; currency: string }; /** The issuer's own number for how doubtful this is, 0 to 999. */ score?: number; part_ok?: boolean; token?: string }
export interface CdHold { ask: CdAsk; held: number; took: number; state: "asked" | "held" | "refused" | "done" | "over"; why: CdWhy[]; until: number; stand_in?: boolean }
export interface CdTook { id: string; hold: string; card: string; amount: number; fee: number; at: number; merchant: string; name: string; mcc: string; marks: string[]; receipt?: string; code?: string; bill?: string; told?: { amount: number; currency: string } }
export interface CdReceipt { id: string; amount: number; at: number; name: string; by: string; took?: string; maybe: string[] }
export interface CdRequest { id: string; by: string; holder: string; kind: CdKind; name: string; budget: string; life: number; rules: CdRules; until?: number; uses?: number; bill?: string; why: string; at: number; yes: string[]; state: "asked" | "approved" | "refused" | "made" | "failed"; card?: string }
export interface CdDispute { id: string; took: string; amount: number; reason: keyof typeof CARD_PROGRAM.dispute.reasons; has: Record<string, string>; by: string; at: number; state: (typeof CARD_PROGRAM.dispute.states)[number]; lent: number; last_day: number }
export interface CdPerson { id: string; name: string; role: CdRole }
export interface CdRes { ok: boolean; id?: string; why?: string }
const CD_OK: CdRes = { ok: true }, cdNo = (why: string): CdRes => ({ ok: false, why }), VCD_DAY = 86_400;
const cdAmt = (n: unknown, least = 1): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
/** The start of the day, the week (Monday), the month and the year a moment belongs to, on the business's own clock. */
export function cdSince(at: number, w: CdWindow, offset_min = 0): number {
  if (w === "life") return -Infinity; const l = at + offset_min * 60, d = Math.floor(l / VCD_DAY), back = (x: number): number => x * VCD_DAY - offset_min * 60; if (w === "day") return back(d); if (w === "week") return back(d - ((((d + 3) % 7) + 7) % 7));
  const x = new Date(l * 1000); return Date.UTC(x.getUTCFullYear(), w === "year" ? 0 : x.getUTCMonth(), 1) / 1000 - offset_min * 60;
}
/** What in these rules is against this payment; the sums are looked at by the caller. */
export function cdAgainst(r: CdRules, a: Pick<CdAsk, "amount" | "merchant" | "mcc" | "country" | "way" | "at">, offset_min = 0): CdWhy[] {
  const out: CdWhy[] = [], l = a.at + offset_min * 60, day = ((((Math.floor(l / VCD_DAY) + 3) % 7) + 7) % 7) + 1, min = Math.floor((((l % VCD_DAY) + VCD_DAY) % VCD_DAY) / 60), from = r.from_min ?? 0, to = r.to_min ?? 1440;
  if (r.each !== undefined && a.amount > r.each) out.push("each"); if ((r.merchants && !r.merchants.includes(a.merchant)) || r.not_merchants?.includes(a.merchant)) out.push("merchant"); if ((r.mccs && !r.mccs.includes(a.mcc)) || r.not_mccs?.includes(a.mcc)) out.push("category");
  if ((r.countries && !r.countries.includes(a.country)) || r.not_countries?.includes(a.country)) out.push("country"); if (r.ways ? !r.ways.includes(a.way) : a.way === "cash") out.push("way");   // cash from a machine only where it is said
  if ((r.days && !r.days.includes(day)) || !(from <= to ? min >= from && min < to : min >= from || min < to)) out.push("hours"); return out;
}
const cdHas = (list: readonly string[], x: string): boolean => list.includes(x), vcdPlain = (s: string): string => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export class LiveCards {
  cards: CdCard[] = []; budgets: CdBudget[] = []; holds: CdHold[] = []; took: CdTook[] = []; receipts: CdReceipt[] = []; requests: CdRequest[] = []; disputes: CdDispute[] = []; log: { at: number; by: string; what: string; of: string; why?: string }[] = []; rules: CdRules = {}; money: Record<string, number> = {}; more: { id: string; budget: string; month: string; amount: number; by: string; why: string; state: "asked" | "yes" | "no" }[] = []; private n = 0; lock_receipts = false;
  constructor(readonly shop: { offset_min: number; people: readonly CdPerson[]; approve?: { alone_up_to: number; two_from: number }; dispute_days?: number }, private readonly now: () => number) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private say(by: string, what: string, of: string, why?: string): void { this.log.push({ at: this.now(), by, what, of, ...(why ? { why } : {}) }); }
  private who(id: string): CdPerson | null { return this.shop.people.find((p) => p.id === id) ?? null; }
  private boss(id: string): boolean { return ["manager", "owner"].includes(this.who(id)?.role ?? ""); }
  card(id: string): CdCard | null { return this.cards.find((c) => c.id === id) ?? null; }
  private sum(since: number, of: (c: CdCard) => boolean): number { const S = new Set(this.cards.filter(of).map((c) => c.id)); return this.took.filter((x) => S.has(x.card) && x.at >= since).reduce((a, x) => a + x.amount, 0) + this.holds.filter((h) => h.state === "held" && S.has(h.ask.card) && h.ask.at >= since).reduce((a, h) => a + h.held, 0); }
  private month(at: number): string { return new Date((at + this.shop.offset_min * 60) * 1000).toISOString().slice(0, 7); }
  /** A budget this month: what it holds, what is spent or held, what is left. */
  budget(id: string, at = this.now()): { limit: number; used: number; left: number } | null { const b = this.budgets.find((x) => x.id === id); if (!b) return null; const limit = b.month + (b.extra[this.month(at)] ?? 0), used = this.sum(cdSince(at, "month", this.shop.offset_min), (c) => c.budget === id); return { limit, used, left: limit - used }; }

  // ------------------------------------------------------------------ asking for a card, or for more money
  ask(r: { by: string; holder: string; kind: CdKind; name: string; budget: string; life: number; rules?: CdRules; until?: number; uses?: number; bill?: string; why: string }): CdRes {
    if (!this.who(r.by) || !this.who(r.holder)) return cdNo("person"); if (!r.why.trim() || !r.name.trim()) return cdNo("reason"); if (!cdAmt(r.life)) return cdNo("amount"); if (!this.budgets.some((b) => b.id === r.budget)) return cdNo("budget"); if (r.until !== undefined && r.until <= this.now()) return cdNo("late"); const R = r.rules ?? {};
    if (r.kind === "task") { if (!r.until || r.until > this.now() + CARD_PROGRAM.task.days_most * VCD_DAY) return cdNo("task_end"); if (!cdAmt(r.uses) || r.uses > CARD_PROGRAM.task.uses_most) return cdNo("task_uses"); if (!R.merchants?.length && !R.mccs?.length) return cdNo("task_where"); } if (r.kind === "bill" && !r.bill) return cdNo("bill");
    const x: CdRequest = { id: this.id("r"), ...r, rules: R, at: this.now(), yes: [], state: "asked" }; this.requests.push(x); this.say(r.by, "asked", x.id, r.why); return { ok: true, id: x.id };
  }
  /** One yes for a small card, a second person for a large one, the owner among them; never the asker or the holder. */
  approve(id: string, by: string): CdRes {
    const r = this.requests.find((x) => x.id === id), A = this.shop.approve ?? CARD_PROGRAM.approve; if (r?.state !== "asked") return cdNo("state"); if (!this.boss(by)) return cdNo("role"); if (by === r.by || by === r.holder || r.yes.includes(by)) return cdNo("own"); r.yes.push(by); this.say(by, "approved", id);
    if (r.life <= A.alone_up_to || (r.life < A.two_from && r.yes.some((p) => this.who(p)!.role === "owner")) || (r.yes.length > 1 && r.yes.some((p) => this.who(p)!.role === "owner"))) r.state = "approved"; return CD_OK;
  }
  refuse(id: string, by: string, why: string): CdRes { const r = this.requests.find((x) => x.id === id); if (r?.state !== "asked") return cdNo("state"); if (!this.boss(by)) return cdNo("role"); if (!why.trim()) return cdNo("reason"); r.state = "refused"; this.say(by, "refused", id, why); return CD_OK; }
  /** The issuer's answer makes the card; the same answer twice makes one card. */
  made(id: string, a: { ok: true; card: string; last4: string; currency: string } | { ok: false }): CdRes {
    const r = this.requests.find((x) => x.id === id); if (!r || (r.state !== "approved" && r.state !== "made")) return cdNo("state"); if (r.state === "made") return { ok: true, id: r.card! }; if (!a.ok) { r.state = "failed"; return cdNo("issuer"); } if (!/^\d{4}$/.test(a.last4)) return cdNo("number");
    const c: CdCard = { id: a.card, last4: a.last4, name: r.name, holder: r.holder, kind: r.kind, budget: r.budget, currency: a.currency, rules: { ...r.rules, life: Math.min(r.life, r.rules.life ?? Infinity) }, state: "active", tokens: [], made: this.now(), stopped: [], ...(r.until ? { until: r.until } : {}), ...(r.uses ? { uses: r.uses } : {}), ...(r.kind === "subscription" || r.kind === "supplier" ? { first_only: !r.rules.merchants } : {}), ...(r.bill ? { bill: { id: r.bill, amount: r.life } } : {}) };
    this.cards.push(c); r.state = "made"; r.card = c.id; this.say("issuer", "made", c.id); return { ok: true, id: c.id };
  }
  askMore(budget: string, amount: number, by: string, why: string): CdRes { if (!this.budgets.some((b) => b.id === budget) || !cdAmt(amount)) return cdNo("amount"); if (!why.trim()) return cdNo("reason"); const x = { id: this.id("m"), budget, month: this.month(this.now()), amount, by, why, state: "asked" as const }; this.more.push(x); return { ok: true, id: x.id }; }
  /** For this month only; the next one starts at the budget's own amount again. */
  answerMore(id: string, by: string, yes: boolean): CdRes { const m = this.more.find((x) => x.id === id), b = this.budgets.find((x) => x.id === m?.budget); if (!m || !b || m.state !== "asked") return cdNo("state"); if (!this.boss(by)) return cdNo("role"); if (by === m.by) return cdNo("own"); m.state = yes ? "yes" : "no"; if (yes) b.extra[m.month] = (b.extra[m.month] ?? 0) + m.amount; this.say(by, yes ? "more" : "no_more", b.id, m.why); return CD_OK; }

  // ------------------------------------------------------------------ one payment, decided in the moment
  /** Every rule is looked at and every reason told. A shop that takes a part gets what is left. */
  decide(a: CdAsk): { ok: boolean; amount: number; why: CdWhy[]; ask: boolean } {
    const had = this.holds.find((h) => h.ask.id === a.id); if (had) return { ok: had.state !== "refused" && had.state !== "asked", amount: had.held + had.took, why: had.why, ask: had.state === "asked" };
    const c = this.card(a.card), why = this.look(a), soft: CdWhy[] = ["day", "week", "month", "year", "life", "budget", "money"]; let amount = a.amount;
    if (c && why.length && a.part_ok && why.every((w) => cdHas(soft, w))) { const left = this.room(c, a.at); if (left > 0) { amount = left; why.length = 0; } }
    const risk = why.length ? "" : this.risk(a), st: CdHold["state"] = why.length ? "refused" : risk === "stop" ? "refused" : risk === "ask" ? "asked" : "held"; if (risk === "stop") why.push("risk"); if (risk === "ask") why.push("asked_holder");
    this.holds.push({ ask: a, held: st === "held" ? amount : 0, took: 0, state: st, why, until: a.at + this.days(a.mcc) * VCD_DAY }); if (st === "held" && c) this.after(c, a); return { ok: st === "held", amount: st === "held" ? amount : 0, why, ask: st === "asked" };
  }
  private days(mcc: string): number { return cdHas(CARD_PROGRAM.stay_mccs, mcc) ? CARD_PROGRAM.hold_days.stay : cdHas(CARD_PROGRAM.car_mccs, mcc) ? CARD_PROGRAM.hold_days.car : cdHas(CARD_PROGRAM.fuel_mccs, mcc) ? CARD_PROGRAM.hold_days.fuel : CARD_PROGRAM.hold_days.usual; }
  private after(c: CdCard, a: CdAsk): void { if (c.first_only) { c.first_only = false; c.rules = { ...c.rules, merchants: [a.merchant] }; } }
  private uses(c: CdCard): number { return this.holds.filter((h) => h.ask.card === c.id && h.state !== "refused" && h.state !== "asked" && (h.held || h.took)).length; }
  /** Nothing is decided and nothing written: what stands against a payment now. */
  look(a: CdAsk): CdWhy[] {
    const c = this.card(a.card), out = new Set<CdWhy>(); if (!c || !cdAmt(a.amount)) return ["card_state"]; if (c.state !== "active") out.add("card_state"); if (c.until !== undefined && a.at >= c.until) out.add("ended"); if (c.uses !== undefined && this.uses(c) >= c.uses) out.add("used_up"); if (c.stopped.includes(a.merchant)) out.add("stopped");
    if (a.token && !c.tokens.some((t) => t.id === a.token && t.on)) out.add("card_state"); const b = this.budgets.find((x) => x.id === c.budget), off = this.shop.offset_min; if (this.lock_receipts && this.missing(c.holder, a.at).length) out.add("receipts");
    const L: [CdRules, (x: CdCard) => boolean][] = [[this.rules, () => true], [b?.rules ?? {}, (x) => x.budget === c.budget], [c.rules, (x) => x.id === c.id]];
    for (const [r, of] of L) { for (const w of cdAgainst(r, a, off)) out.add(w); for (const w of CARD_PROGRAM.windows) if (r[w] !== undefined && this.sum(cdSince(a.at, w, off), of) + a.amount > r[w]!) out.add(w); if (r.times !== undefined) { const S = new Set(this.cards.filter(of).map((x) => x.id)), d = cdSince(a.at, "day", off); if (this.holds.filter((h) => S.has(h.ask.card) && h.ask.at >= d && h.held + h.took > 0).length >= r.times) out.add("times"); } }
    const B = this.budget(c.budget, a.at); if (!B || a.amount > B.left) out.add("budget"); if (a.amount > this.free(c.currency)) out.add("money"); return CARD_PROGRAM.reasons.filter((w) => out.has(w));
  }
  /** Money the issuer told us stands behind the cards, less what is held or taken since. */
  free(currency: string): number { return (this.money[currency] ?? 0) - this.sum(-Infinity, (c) => c.currency === currency); }
  private room(c: CdCard, at: number): number {
    const off = this.shop.offset_min, b = this.budgets.find((x) => x.id === c.budget), L: [CdRules, (x: CdCard) => boolean][] = [[this.rules, () => true], [b?.rules ?? {}, (x) => x.budget === c.budget], [c.rules, (x) => x.id === c.id]]; let left = Math.min(this.budget(c.budget, at)?.left ?? 0, this.free(c.currency));
    for (const [r, of] of L) for (const w of CARD_PROGRAM.windows) if (r[w] !== undefined) left = Math.min(left, r[w]! - this.sum(cdSince(at, w, off), of)); return Math.max(0, left);
  }
  /** Signals on top of the rules: the issuer's number, many tiny tries, two shops too far apart. The person is asked first. */
  private risk(a: CdAsk): "" | "ask" | "stop" {
    const R = CARD_PROGRAM.risk; if ((a.score ?? 0) >= R.stop_from) return "stop"; const near = this.holds.filter((h) => h.ask.card === a.card && a.at - h.ask.at <= R.small_minutes * 60 && h.ask.at <= a.at); if (near.filter((h) => h.ask.amount <= R.small_most).length + (a.amount <= R.small_most ? 1 : 0) > R.small_times) return "stop";
    const far = a.way === "shop" && this.holds.some((h) => h.ask.card === a.card && h.ask.way === "shop" && h.held + h.took > 0 && h.ask.country !== a.country && Math.abs(a.at - h.ask.at) < R.far_minutes * 60); return far || (a.score ?? 0) >= R.ask_from ? "ask" : "";
  }
  /** "Was it you?", answered only by the holder, in time. A no freezes the card. The shop asks again after a yes. */
  mine(ask: string, by: string, yes: boolean): CdRes {
    const h = this.holds.find((x) => x.ask.id === ask), c = h && this.card(h.ask.card); if (!h || !c || h.state !== "asked") return cdNo("state"); if (by !== c.holder) return cdNo("role"); if (this.now() - h.ask.at > CARD_PROGRAM.risk.answer_seconds) { h.state = "refused"; return cdNo("late"); }
    if (!yes) { h.state = "refused"; h.why = ["risk"]; this.freeze(c.id, by, "not_mine"); return CD_OK; } const w = this.look({ ...h.ask, at: this.now() }); if (w.length) { h.state = "refused"; h.why = w; return cdNo(w[0]!); } h.state = "held"; h.held = h.ask.amount; h.why = []; this.after(c, h.ask); this.say(by, "was_me", ask); return CD_OK;
  }
  /** The issuer decided alone because nobody answered in time: it is written down as it was, with the rules it would have broken. */
  standIn(a: CdAsk, ok: boolean): CdRes { if (this.holds.some((h) => h.ask.id === a.id)) return CD_OK; const why = this.look(a); this.holds.push({ ask: a, held: ok ? a.amount : 0, took: 0, state: ok ? "held" : "refused", why, until: a.at + this.days(a.mcc) * VCD_DAY, stand_in: true }); return CD_OK; }

  // ------------------------------------------------------------------ after the yes
  /** A hotel asks for a night more: only the new part is looked at, with the same rules. */
  add(ask: string, amount: number, at = this.now()): { ok: boolean; why: CdWhy[] } { const h = this.holds.find((x) => x.ask.id === ask); if (h?.state !== "held" || !cdAmt(amount)) return { ok: false, why: ["card_state"] }; const why = this.look({ ...h.ask, amount, at }).filter((w) => w !== "used_up" && w !== "times"); if (why.length) return { ok: false, why }; h.held += amount; h.until = at + this.days(h.ask.mcc) * VCD_DAY; return { ok: true, why }; }
  /** The shop gives a part or all of the hold back. */
  less(ask: string, amount: number): CdRes { const h = this.holds.find((x) => x.ask.id === ask); if (h?.state !== "held") return cdNo("state"); if (!cdAmt(amount) || amount > h.held) return cdNo("amount"); h.held -= amount; if (!h.held) h.state = "done"; return CD_OK; }
  /** The network took money (or gave it back, below nothing). It is always written down, once; what is more than usual is marked for a person. */
  clear(x: { id: string; ask: string; card: string; amount: number; fee?: number; at: number; merchant: string; name: string; mcc: string; last?: boolean; told?: { amount: number; currency: string } }): CdRes {
    if (this.took.some((y) => y.id === x.id)) return CD_OK; const c = this.card(x.card); if (!c || !Number.isSafeInteger(x.amount) || !x.amount) return cdNo("amount"); const h = this.holds.find((y) => y.ask.id === x.ask && y.ask.card === x.card), marks: string[] = [];
    if (x.amount > 0) { if (!h || h.state === "refused" || h.state === "asked") marks.push("no_hold"); else { const bp = cdHas(CARD_PROGRAM.tip_mccs, x.mcc) ? CARD_PROGRAM.over_bp.tip : cdHas(CARD_PROGRAM.stay_mccs, x.mcc) ? CARD_PROGRAM.over_bp.stay : CARD_PROGRAM.over_bp.usual, over = x.amount - h.held, full = h.held + h.took; if (over > 0 && h.took + x.amount > full + tpHalf(full, bp, 10_000)) marks.push("over"); h.held = x.last === false ? Math.max(0, h.held - x.amount) : 0; h.took += x.amount; if (!h.held) h.state = "done"; } }
    if (this.took.some((y) => y.card === x.card && y.merchant === x.merchant && y.amount === x.amount && x.amount > 0 && Math.abs(y.at - x.at) < VCD_DAY && y.hold !== x.ask)) marks.push("twice");
    this.took.push({ id: x.id, hold: x.ask, card: x.card, amount: x.amount, fee: x.fee ?? 0, at: x.at, merchant: x.merchant, name: x.name, mcc: x.mcc, marks, ...(x.told ? { told: x.told } : {}), ...(c.bill ? { bill: c.bill.id } : {}) });
    if (c.bill && this.sum(-Infinity, (y) => y.id === c.id) >= c.bill.amount && !this.holds.some((y) => y.ask.card === c.id && y.held)) c.state = "closed"; if (c.kind === "task" && c.uses !== undefined && this.uses(c) >= c.uses && !this.holds.some((y) => y.ask.card === c.id && y.held)) c.state = "closed"; return CD_OK;
  }
  /** Holds nobody claimed in time are free again. */
  tick(): string[] { const t = this.now(), L = this.holds.filter((h) => (h.state === "held" && h.until <= t) || (h.state === "asked" && t - h.ask.at > CARD_PROGRAM.risk.answer_seconds)); for (const h of L) { if (h.state === "asked") h.state = "refused"; else { h.held = 0; h.state = h.took ? "done" : "over"; } } return L.map((h) => h.ask.id); }
  /** What waits for a person: more taken than held, nothing held, twice, or decided by the issuer alone against a rule. */
  look_at(): { what: string; id: string }[] { return [...this.took.flatMap((x) => x.marks.map((m) => ({ what: m, id: x.id }))), ...this.holds.filter((h) => h.stand_in && h.state !== "refused" && h.why.length).map((h) => ({ what: "stand_in", id: h.ask.id }))]; }

  // ------------------------------------------------------------------ the card itself
  freeze(id: string, by: string, why = ""): CdRes { const c = this.card(id), p = this.who(by); if (!c || !p) return cdNo("person"); if (c.state !== "active") return cdNo("state"); if (c.holder !== by && p.role === "holder") return cdNo("role"); c.state = "frozen"; this.say(by, "frozen", id, why); return CD_OK; }
  /** Taking a freeze away needs a manager who is not the holder, or the holder when they froze it themself. */
  thaw(id: string, by: string): CdRes { const c = this.card(id), last = [...this.log].reverse().find((x) => x.what === "frozen" && x.of === id); if (c?.state !== "frozen") return cdNo("state"); if (last?.why === "not_mine") return cdNo("replace"); if (!(by === c.holder && last?.by === by) && !(this.boss(by) && by !== c.holder)) return cdNo("role"); c.state = "active"; this.say(by, "thawed", id); return CD_OK; }
  /** Stricter at once by the holder or a manager; looser only by a manager who is not the holder. */
  change(id: string, next: CdRules, by: string): CdRes { const c = this.card(id); if (!c || c.state === "closed") return cdNo("state"); const rules: CdRules = { ...(c.rules.life === undefined ? {} : { life: c.rules.life }), ...next };   // what the card may cost in all stays unless it is said
    const mgr = this.boss(by) && by !== c.holder; if (!mgr && by !== c.holder) return cdNo("role"); if (!mgr && cdLooser(c.rules, rules)) return cdNo("looser"); c.rules = rules; this.say(by, "rules", id); return CD_OK; }
  /** What these rules would have done with this card's payments of the last days. Nothing changes. */
  tryRules(id: string, rules: CdRules, days: number): { seen: number; refused: { ask: string; why: CdWhy[] }[] } {
    const c = this.card(id), from = this.now() - days * VCD_DAY, L = this.holds.filter((h) => h.ask.card === id && h.ask.at >= from && h.held + h.took > 0), run: { at: number; n: number }[] = [], refused: { ask: string; why: CdWhy[] }[] = []; if (!c) return { seen: 0, refused };
    for (const h of L) { const why = new Set(cdAgainst(rules, h.ask, this.shop.offset_min)); for (const w of CARD_PROGRAM.windows) if (rules[w] !== undefined && run.filter((r) => r.at >= cdSince(h.ask.at, w, this.shop.offset_min)).reduce((a, r) => a + r.n, 0) + h.ask.amount > rules[w]!) why.add(w); if (why.size) refused.push({ ask: h.ask.id, why: CARD_PROGRAM.reasons.filter((x) => why.has(x)) }); else run.push({ at: h.ask.at, n: h.ask.amount }); } return { seen: L.length, refused };
  }
  wallet(id: string, token: string, device: string): CdRes { const c = this.card(id); if (c?.state !== "active") return cdNo("state"); if (c.tokens.some((t) => t.id === token)) return CD_OK; c.tokens.push({ id: token, device, on: true }); return CD_OK; }
  /** One lost phone: only its copy of the card stops. */
  walletOff(id: string, token: string, by: string): CdRes { const c = this.card(id), t = c?.tokens.find((x) => x.id === token); if (!c || !t) return cdNo("state"); if (by !== c.holder && !this.boss(by)) return cdNo("role"); t.on = false; this.say(by, "wallet_off", id, t.device); return CD_OK; }
  /** A new card in the place of an old one: rules, what is spent and the regular payments go with it; the shop in question does not. */
  replace(id: string, by: string, issued: { card: string; last4: string }, not: readonly string[] = []): CdRes {
    const c = this.card(id); if (!c || c.state === "closed") return cdNo("state"); if (by !== c.holder && !this.boss(by)) return cdNo("role"); if (!/^\d{4}$/.test(issued.last4) || this.card(issued.card)) return cdNo("number"); const spent = this.sum(-Infinity, (x) => x.id === id), life = c.rules.life;
    this.cards.push({ ...c, id: issued.card, last4: issued.last4, state: "active", tokens: [], from: id, made: this.now(), stopped: [...new Set([...c.stopped, ...not])], rules: { ...c.rules, ...(life === undefined ? {} : { life: Math.max(0, life - spent) }) } }); c.state = "closed"; for (const h of this.holds) if (h.ask.card === id && h.state === "held" && not.includes(h.ask.merchant)) { h.held = 0; h.state = "over"; } this.say(by, "replaced", id, issued.card); return { ok: true, id: issued.card };
  }
  stop(id: string, merchant: string, by: string): CdRes { const c = this.card(id); if (!c) return cdNo("state"); if (by !== c.holder && !this.boss(by)) return cdNo("role"); if (!c.stopped.includes(merchant)) c.stopped.push(merchant); this.say(by, "stopped", id, merchant); return CD_OK; }
  /** What takes money again and again: how often, when next, what it costs a year, whether the price rose, and whether it went quiet. */
  regular(): { card: string; merchant: string; name: string; every: "month" | "year"; last: number; next: number; amount: number; a_year: number; rose: number; missed: boolean }[] {
    const G: Record<string, CdTook[]> = {}, R = CARD_PROGRAM.regular; for (const x of this.took) if (x.amount > 0) (G[`${x.card}|${x.merchant}`] ??= []).push(x); const out = [];
    for (const L of Object.values(G)) { L.sort((a, b) => a.at - b.at); const gaps = L.slice(1).map((x, i) => (x.at - L[i]!.at) / VCD_DAY), within = ([a, b]: readonly number[]): boolean => gaps.length > 0 && gaps.every((g) => g >= a! && g <= b!), every = L.length >= R.times && within(R.month_days) ? "month" as const : L.length >= 2 && within(R.year_days) ? "year" as const : null; if (!every) continue;
      const z = L[L.length - 1]!, d = new Date((z.at + this.shop.offset_min * 60) * 1000), y = d.getUTCFullYear() + (every === "year" ? 1 : 0), m = d.getUTCMonth() + (every === "month" ? 1 : 0), next = Date.UTC(y, m, Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / 1000 - this.shop.offset_min * 60; out.push({ card: z.card, merchant: z.merchant, name: z.name, every, last: z.at, next, amount: z.amount, a_year: z.amount * (every === "month" ? 12 : 1), rose: Math.max(0, z.amount - L[L.length - 2]!.amount), missed: this.now() > next + R.quiet_days * VCD_DAY }); } return out.sort((a, b) => b.a_year - a.a_year);
  }

  // ------------------------------------------------------------------ receipts
  /** A receipt finds its payment when only one fits: the amount (a tip on top is usual at a table), near the day, and the name. Otherwise the person chooses. */
  receipt(r: { id: string; amount: number; at: number; name: string; by: string }): CdRes & { took?: string } {
    if (this.receipts.some((x) => x.id === r.id)) return cdNo("twice"); if (!cdAmt(r.amount)) return cdNo("amount"); const mine = new Set(this.cards.filter((c) => c.holder === r.by).map((c) => c.id)), near = this.took.filter((x) => mine.has(x.card) && x.amount > 0 && !x.receipt && Math.abs(x.at - r.at) <= CARD_PROGRAM.receipt.days_apart * VCD_DAY && (x.amount === r.amount || x.told?.amount === r.amount || (cdHas(CARD_PROGRAM.tip_mccs, x.mcc) && x.amount > r.amount && x.amount <= r.amount + tpHalf(r.amount, CARD_PROGRAM.over_bp.tip, 10_000))));
    const a = vcdPlain(r.name).split(" ").filter((w) => w.length > 2), named = near.filter((x) => { const b = vcdPlain(x.name).split(" "); return a.some((w) => b.includes(w)); }), fit = named.length === 1 ? named[0]! : null, x: CdReceipt = { ...r, maybe: fit ? [] : (named.length ? named : near).map((y) => y.id) }; this.receipts.push(x); if (fit) { x.took = fit.id; fit.receipt = r.id; } return { ok: true, id: r.id, ...(fit ? { took: fit.id } : {}) };
  }
  join(receipt: string, took: string, by: string): CdRes { const r = this.receipts.find((x) => x.id === receipt), x = this.took.find((y) => y.id === took); if (!r || !x || r.took || x.receipt) return cdNo("state"); if (r.by !== by && !this.boss(by) && this.who(by)?.role !== "finance") return cdNo("role"); r.took = took; r.maybe = []; x.receipt = receipt; this.say(by, "joined", took, receipt); return CD_OK; }
  /** Payments of a person that still wait for a receipt after the days the business gives. */
  missing(holder: string, at = this.now()): CdTook[] { const S = new Set(this.cards.filter((c) => c.holder === holder).map((c) => c.id)); return this.took.filter((x) => S.has(x.card) && x.amount >= CARD_PROGRAM.receipt.ask_from && !x.receipt && at - x.at > CARD_PROGRAM.receipt.lock_after_days * VCD_DAY); }

  // ------------------------------------------------------------------ disputes
  dispute(took: string, amount: number, reason: CdDispute["reason"], by: string): CdRes {
    const x = this.took.find((y) => y.id === took), c = x && this.card(x.card), days = this.shop.dispute_days; if (!x || !c || x.amount <= 0) return cdNo("state"); if (days === undefined) return cdNo("issuer"); if (by !== c.holder && !this.boss(by) && this.who(by)?.role !== "finance") return cdNo("role"); const had = this.disputes.filter((d) => d.took === took && d.state !== "lost").reduce((a, d) => a + d.amount, 0), back = this.took.filter((y) => y.hold === x.hold && y.amount < 0).reduce((a, y) => a - y.amount, 0);
    if (!cdAmt(amount) || amount + had + back > x.amount) return cdNo("amount"); const last = x.at + days * VCD_DAY; if (this.now() > last) return cdNo("late"); const d: CdDispute = { id: this.id("d"), took, amount, reason, has: {}, by, at: this.now(), state: "draft", lent: 0, last_day: last }; this.disputes.push(d); return { ok: true, id: d.id };
  }
  proof(id: string, what: string, text: string): CdRes { const d = this.disputes.find((x) => x.id === id); if (d?.state !== "draft") return cdNo("state"); if (!text.trim()) return cdNo("reason"); d.has[what] = text.trim(); return CD_OK; }
  needs(id: string): string[] { const d = this.disputes.find((x) => x.id === id); return d ? (CARD_PROGRAM.dispute.reasons[d.reason] as readonly string[]).filter((k) => !d.has[k]) : []; }
  send(id: string): CdRes { const d = this.disputes.find((x) => x.id === id); if (d?.state !== "draft") return cdNo("state"); if (this.needs(id).length) return cdNo("proof"); if (this.now() > d.last_day) return cdNo("late"); d.state = "sent"; return CD_OK; }
  /** Only the issuer lends the money meanwhile, and only the issuer ends it. */
  issuerSays(id: string, a: { lent: number } | { won: boolean }): CdRes { const d = this.disputes.find((x) => x.id === id); if (d?.state !== "sent") return cdNo("state"); if ("lent" in a) { if (!cdAmt(a.lent, 0) || a.lent > d.amount) return cdNo("amount"); d.lent = a.lent; } else { d.state = a.won ? "won" : "lost"; d.lent = a.won ? d.amount : 0; } return CD_OK; }

  // ------------------------------------------------------------------ the books and the issuer's file
  code(took: string, account: string, by: string): CdRes { const x = this.took.find((y) => y.id === took); if (!x) return cdNo("state"); if (!["finance", "manager", "owner"].includes(this.who(by)?.role ?? "")) return cdNo("role"); if (!account.trim()) return cdNo("reason"); x.code = account; return CD_OK; }
  /** One balanced journal for a day: each account its own line, fees apart, all against the cards' clearing account. Nothing without an account goes in. */
  journal(day: number, clearing: string, fees: string): { lines: { account: string; debit: number; credit: number }[]; without: string[] } {
    const from = cdSince(day, "day", this.shop.offset_min), L = this.took.filter((x) => x.at >= from && x.at < from + VCD_DAY), S: Record<string, number> = {}, without: string[] = []; for (const x of L) { if (!x.code) { without.push(x.id); continue; } S[x.code] = (S[x.code] ?? 0) + x.amount; if (x.fee) S[fees] = (S[fees] ?? 0) + x.fee; }
    const lines = Object.entries(S).filter(([, n]) => n).sort(([a], [b]) => (a < b ? -1 : 1)).map(([account, n]) => ({ account, debit: Math.max(0, n), credit: Math.max(0, -n) })), t = lines.reduce((a, x) => a + x.debit - x.credit, 0); if (t) lines.push({ account: clearing, debit: Math.max(0, -t), credit: Math.max(0, t) }); return { lines, without };
  }
  /** The issuer's file beside what is written here, to the last coin; every difference is named. */
  check(file: readonly { id: string; amount: number; fee: number }[], from: number, to: number): { agrees: boolean; file: number; here: number; not_here: string[]; not_in_file: string[]; differ: { id: string; file: number; here: number }[]; twice: string[] } {
    const H = this.took.filter((x) => x.at >= from && x.at < to), all = (L: readonly { amount: number; fee: number }[]): number => L.reduce((a, x) => a + x.amount + x.fee, 0), ids = file.map((x) => x.id), twice = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))], not_here = [...new Set(ids)].filter((i) => !H.some((h) => h.id === i)), not_in_file = H.filter((h) => !ids.includes(h.id)).map((h) => h.id), differ = file.flatMap((x) => { const h = H.find((y) => y.id === x.id); return h && h.amount + h.fee !== x.amount + x.fee ? [{ id: x.id, file: x.amount + x.fee, here: h.amount + h.fee }] : []; });
    return { agrees: !not_here.length && !not_in_file.length && !differ.length && !twice.length, file: all(file), here: all(H), not_here, not_in_file, differ, twice };
  }
  /** Money back on what was really kept: refunds take their part back. Whole units, rounded down in total once. */
  back(bp: number, from: number, to: number, not: readonly string[] = []): number { const n = this.took.filter((x) => x.at >= from && x.at < to && !not.includes(x.mcc)).reduce((a, x) => a + x.amount, 0); return n > 0 ? Math.floor((n * bp) / 10_000) : 0; }
  /** What a person sees: their own cards; finance, managers and the owner all of them. Never a number. */
  see(by: string): CdCard[] { const p = this.who(by); return !p ? [] : p.role === "holder" ? this.cards.filter((c) => c.holder === by) : this.cards; }
}
/** Is anything in these rules freer than before? */
export function cdLooser(a: CdRules, b: CdRules): boolean {
  for (const k of ["each", ...CARD_PROGRAM.windows, "times"] as const) if (a[k] !== undefined && (b[k] === undefined || b[k]! > a[k]!)) return true;
  for (const k of ["merchants", "mccs", "countries", "ways", "days"] as const) { const x = a[k] as readonly unknown[] | undefined, y = b[k] as readonly unknown[] | undefined; if (x && (!y || y.some((v) => !x.includes(v)))) return true; if (!x && k === "ways" && (y as readonly string[] | undefined)?.includes("cash")) return true; }
  for (const k of ["not_merchants", "not_mccs", "not_countries"] as const) if (a[k]?.some((v) => !b[k]?.includes(v))) return true; const at = (r: CdRules, m: number): boolean => { const f = r.from_min ?? 0, t = r.to_min ?? 1440; return f <= t ? m >= f && m < t : m >= f || m < t; }; for (let m = 0; m < 1440; m++) if (at(b, m) && !at(a, m)) return true; return false;
}
/** A credit card's statement, on the issuer's own terms: the days' balances, interest only when the last one was not paid in full, and the least to pay. */
export function cdStatement(o: { opening: number; paid_in_full: boolean; days: number; moves: readonly { day: number; amount: number }[]; terms: { apr_bp: number; least_bp: number; least: number; year_days: 360 | 365 } }): { closing: number; interest: number; least: number } | null {
  if (!cdAmt(o.days) || o.moves.some((m) => !cdAmt(m.day) || m.day > o.days || !Number.isSafeInteger(m.amount))) return null; let bal = o.opening, sum = 0n; for (let d = 1; d <= o.days; d++) { bal += o.moves.filter((m) => m.day === d).reduce((a, m) => a + m.amount, 0); if (bal > 0) sum += BigInt(bal); }
  const div = 10_000n * BigInt(o.terms.year_days), interest = o.paid_in_full ? 0 : Number((sum * BigInt(o.terms.apr_bp) * 2n + div) / (2n * div)), closing = bal + interest; return { closing, interest, least: closing <= 0 ? 0 : Math.min(closing, Math.max(o.terms.least, tpHalf(closing, o.terms.least_bp, 10_000))) };
}
