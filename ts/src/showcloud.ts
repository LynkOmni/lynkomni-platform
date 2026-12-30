/** Events and cinema on the live bookings (section 8; blueprint 64.12.12; services/shows.py).
 *  ShowDesk: an organiser's desk and doors, on the page's own engine (ts/src/showlive.ts), also without internet (ts/src/actdesk.ts).
 *  ShowRide: a customer's page. It keeps what is on and which places are taken, never by whom. Holding, paying, giving back and passing on are only ever the cloud's answer. */
import type { WkPeople } from "./whodesk.js";
import type { BdPhoto } from "./bookphoto.js";
import { MoneyCloud } from "./moneycloud.js";
import type { MnCard } from "./moneycloud.js";
import { FanCloud } from "./fancloud.js";
import { ActDesk, adKey } from "./actdesk.js";
import type { ActOnce, AdHost } from "./actdesk.js";
import type { BdAnswer } from "./bookcloud.js";
import { dkDigest } from "./deskcloud.js";
import type { DkCall } from "./deskcloud.js";
import type { EvSection } from "./eventlive.js";
import { LiveShows, swNo } from "./showlive.js";
import type { ShDoors, ShEvent, ShGive, ShHouse, ShNewPage, ShOrder, ShPass, ShPlan, ShPlanNew, ShRes, ShSnack, ShTicket, ShWant } from "./showlive.js";

/** The money of one order as the cloud knows it. */
export interface ScMoney { id: string; way: "online" | "cash"; paid: number; owed: number; due: number; /** Of what is owed: a gift paid it, and it comes back as a gift. */ gift?: number }

class DeskShows extends LiveShows {
  /** Who stands at this desk now. */ by = "";
  constructor(people: { id: string; role: string }[], now: () => number, doors: ShDoors, readonly once: ActOnce) { super(people, now, doors); }
  private told<T extends { ok: boolean }>(op: string, by: string, a: unknown[], f: () => T): T { return this.once.run(this, op, by, a, f); }
  override next(p: string): string { const i = super.next(p); this.once.made.push(i); return i; }
  override addEvent(x: ShNewPage, by: string): ShRes { return this.told("add_event", by, [x], () => super.addEvent(x, by)); }
  override layout(e: string, l: EvSection[], by: string, plan?: unknown): ReturnType<LiveShows["layout"]> { return this.told("layout", by, [e, l, ...(plan ? [plan] : [])], () => super.layout(e, l, by, plan)); }
  override off(e: string, by: string): ReturnType<LiveShows["off"]> { return this.told("off", by, [e], () => super.off(e, by)); }
  override say(l: readonly string[], x: Parameters<LiveShows["say"]>[1], by: string): ShRes { return this.told("say", by, [[...l], x], () => super.say(l, x, by)); }
  override moveTo(e: string, at: number, by: string): ReturnType<LiveShows["moveTo"]> { return this.told("move", by, [e, at], () => super.moveTo(e, at, by)); }
  override cancel(i: string, who: string): ShRes { return this.told("cancel", who, [i], () => super.cancel(i, who)); }
  /** The codes stay on this desk and on the buyer's paper; the cloud gets only their digests. */
  override sell(e: string, x: string, who: string, a: ShWant, by: string): ReturnType<LiveShows["sell"]> { const { source: _s, ...w } = a, add: Record<string, unknown> = { ...w, customer: who }; return this.told("sell", by, [e, x, add], () => { const r = super.sell(e, x, who, a, by); if (r.ok) add["digests"] = this.orders.get(r.id!)!.tickets.map((k) => this.tickets.get(k)!.digest); return r; }); }
  override scan(d: string, e: string, by: string, way: "in" | "out" = "in", gate = 0): ReturnType<LiveShows["scan"]> { return this.told("scan", by, [d, e, way, gate], () => super.scan(d, e, by, way, gate)); }
  override addPlan(x: ShPlanNew, by: string): ShRes { return this.told("add_plan", by, [x], () => super.addPlan(x, by)); }
  override endPlan(i: string, by: string): ShRes { return this.told("end_plan", by, [i], () => super.endPlan(i, by)); }
  override sellPass(i: string, who: string, a: { key: string; seat?: string }, by: string): ReturnType<LiveShows["sellPass"]> { return this.told("sell_pass", by, [i, { key: a.key, customer: who, ...(a.seat ? { seat: a.seat } : {}) }], () => super.sellPass(i, who, a, by)); }
  override cancelPass(k: string, who: string): ShRes { return this.told("pass_off", who, [k], () => super.cancelPass(k, who)); }
  override addSnack(name: string, price: number, by: string): ShRes { return this.told("add_snack", by, [name, price], () => super.addSnack(name, price, by)); }
  override endSnack(i: string, by: string): ShRes { return this.told("end_snack", by, [i], () => super.endSnack(i, by)); }
  override hand(d: string, by: string): ReturnType<LiveShows["hand"]> { return this.told("hand", by, [d], () => super.hand(d, by)); }
  override gates(n: number, by: string): ShRes { return this.told("gates", by, [n], () => super.gates(n, by)); }
  override gateNet(g: number, on: boolean, by: string): ShRes { return this.told("gate_net", by, [g, on], () => super.gateNet(g, on, by)); }
  override most(n: number, by: string): ShRes { return this.told("most", by, [n], () => super.most(n, by)); }
  override peopleIn(n: number, by: string): ShRes { return this.told("people_in", by, [n], () => super.peopleIn(n, by)); }
}

export class ShowDesk extends ActDesk<never> {
  /** Who each booking is for, as the customer wrote it. */ whos = new Map<string, WkPeople>(); readonly S: LiveShows; readonly money = new Map<string, ScMoney>(); currency = ""; private D: DeskShows;
  constructor(business: string, people: { id: string; role: string }[], code: () => string, call: DkCall, h: AdHost) { super(call, h); this.D = new DeskShows(people, h.now, { code, digest: dkDigest(business) }, this.once); this.S = this.D; this.begin(this.D); }
  who(by: string): void { this.D.by = by; }
  /** Cash that is owed is given back at the desk. */
  cashBack(id: string): ShRes { const x = this.money.get(id); if (!x || x.way !== "cash" || x.owed <= 0) return swNo("state"); const key = this.D.next("b"); return this.once.run(this.D, "cash_back", this.D.by, [id, x.owed, key], () => { this.money.set(id, { ...x, paid: x.paid - x.owed, owed: 0 }); return { ok: true }; }); }
  protected take(x: Record<string, unknown>): void { this.money.clear(); this.currency = x["currency"] as string; this.whos = new Map(Object.entries((x["whos"] ?? {}) as Record<string, WkPeople>)); const orders = (x["orders"] as (ShOrder & { acct: ScMoney })[]).map(({ acct, ...o }) => { this.money.set(o.id, acct); return o; }); const passes = ((x["passes"] ?? []) as (ShPass & { acct: ScMoney })[]).map(({ acct, ...p }) => { this.money.set(p.id, acct); return p; }); this.S.load({ events: x["events"] as ShEvent[], orders, plans: (x["plans"] ?? []) as ShPlan[], passes, tickets: x["tickets"] as ShTicket[], gives: x["gives"] as ShGive[], house: x["house"] as ShHouse }); }
}

/** What a customer's page knows of one house: how many of each phase are gone and which seats, never by whom. */
export class FarShows extends LiveShows {
  far(l: readonly (ShEvent & { sold: Record<string, number[]>; taken: string[] })[]): void { this.events = new Map(l.map(({ sold: _s, taken: _t, ...e }) => [e.id, e])); this.phases.clear(); this.at.clear(); for (const e of l) { for (const [s, n] of Object.entries(e.sold)) this.phases.set(`${e.id}|${s}`, n); for (const q of e.taken) this.at.set(`${e.id}|${q}`, "·"); } }
}
export interface ScTicket { id: string; section: string; seat: string; price: number; state: ShTicket["state"]; group?: ShTicket["group"] }
/** What an organiser sells for many visits; `place` is the free place of a season, null when none is left. */
export type ScPlan = ShPlan & { place: string | null };
export interface ScPass extends ScMoney, MnCard, Pick<ShPass, "plan" | "name" | "kind" | "until" | "state" | "price" | "total" | "visits" | "most" | "events" | "seat" | "section" | "ends" | "lost" | "made"> { left: number; back_until: number | null }
export interface ScOrder extends ScMoney, MnCard { /** The pass it was taken from. */ pass?: string | null; season?: boolean; /** Friends who pay their own places. */ with?: { id: string; seat: string; price: number; state: ShOrder["state"]; taken: boolean }[]; snacks?: ShSnack[]; handed?: boolean; until: number; state: ShOrder["state"]; total: number; ask: ShOrder["ask"]; made: number; event: Pick<ShEvent, "id" | "name" | "kind" | "at" | "minutes" | "stopped">; back_until: number | null; tickets: ScTicket[]; gives: { id: string; tickets: string[]; price: number; taker: boolean }[] }
export interface ScLink { name: string; zone: string; currency: string; event: Pick<ShEvent, "id" | "name" | "kind" | "at" | "minutes" | "adult">; price: number; tickets: { section: string; seat: string }[]; own: boolean; /** A friend's place is held only until then. */ until?: number }
/** Where this person stands in the line of an event: before the opening place is 0; `until` is the end of their turn. */
export interface ScStand { event: string; place: number; until: number | null }
export interface ScShop { photos?: Record<string, BdPhoto[]>; business: string; name: string; handle: string; event: boolean; cinema: boolean; zone: string; currency: string; E: FarShows; plans: ScPlan[]; /** This house also hires out its hall, as a space on LynkBooking. */ hall: boolean }
type ScCall = (business: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
export class ShowRide {
  busy = false; state: "" | "asking" | "here" | "lost" = ""; readonly shops = new Map<string, ScShop>(); readonly orders = new Map<string, ScOrder & { shop: string }>(); readonly passes = new Map<string, ScPass & { shop: string }>(); /** The codes of this phone, new each time they are asked for. */ readonly codes = new Map<string, string>(); /** Links to pass on, by their name; only this phone has the code. */ readonly links = new Map<string, string>(); /** This person's places in lines, by business and event. */ readonly lines = new Map<string, ScStand>(); private read_at = new Map<string, number>(); private again = false; private keys = new Map<string, string>();
  constructor(private call: ScCall, private h: { now: () => number; after: () => void; refused: (why: string) => void; key?: () => string }) {}
  private async ask(m: string, op: string, a: Record<string, unknown> = {}, quiet = false): Promise<BdAnswer | null> { try { const r = await this.call(m, op, a); if (r.ok) return r; if (!quiet) this.h.refused(r.why ?? ""); return null; } catch { if (!quiet) this.h.refused("offline"); return null; } }
  async reportPhoto(id: string, reason: string): Promise<boolean> { const r = await this.ask("", "photo_report", { id, reason }); this.h.after(); return !!r; }
  private at(id: string): (MnCard & { shop: string }) | undefined { return this.orders.get(id) ?? this.passes.get(id); }
  /** The cover, a lender and gifts beside places or a pass; a gift is asked about at its house. */
  readonly money: MoneyCloud = new MoneyCloud({ tell: (id, op, a) => this.ask(this.at(id)?.shop ?? id, op, a), go: (id, op, a) => this.step(this.at(id)?.shop ?? "", op, a), card: (id) => this.at(id), stale: () => undefined });
  /** Those on stage whom the person follows. */ readonly fans = new FanCloud((op, a) => this.ask("", op, a), () => this.h.after());
  /** Every organiser with what is on. What was found before stays while nobody answers. */
  async seek(): Promise<void> {
    if (this.state === "asking") return; const had = this.state === "here"; this.state = "asking"; this.h.after(); const r = await this.ask("", "shelf", {}, true); if (r) { const l = r["rows"] as Pick<ScShop, "business" | "name" | "handle" | "event" | "cinema" | "hall">[]; for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map((x) => this.read(x))); }
    this.state = r || had ? "here" : "lost"; if (!r && had) this.h.refused("offline"); this.h.after();
  }
  private async read(x: { business: string } & Partial<ScShop>): Promise<boolean> {
    const m = x.business, [a, b] = await Promise.all([this.ask(m, "look", {}, true), this.ask(m, "mine", {}, true)]); if (!a || !b) return false; const had = this.shops.get(m), E = had?.E ?? new FarShows([], this.h.now, { code: () => "", digest: (s) => s }); E.house.snacks = (a["snacks"] ?? []) as NonNullable<ShHouse["snacks"]>; E.far(a["events"] as Parameters<FarShows["far"]>[0]); for (const [i, o] of this.orders) if (o.shop === m) this.orders.delete(i); for (const k of this.lines.keys()) if (k.startsWith(`${m}|`)) this.lines.delete(k); for (const x of (b["lines"] ?? []) as ScStand[]) this.lines.set(`${m}|${x.event}`, x); this.read_at.set(m, this.h.now()); for (const o of b["orders"] as ScOrder[]) this.orders.set(o.id, { ...o, shop: m }); for (const [i, p] of this.passes) if (p.shop === m) this.passes.delete(i); for (const p of (b["passes"] ?? []) as ScPass[]) this.passes.set(p.id, { ...p, shop: m });
    this.shops.set(m, { business: m, name: x.name ?? had?.name ?? "", handle: x.handle ?? had?.handle ?? "", event: x.event ?? had?.event ?? true, cinema: x.cinema ?? had?.cinema ?? true, zone: a["zone"] as string, currency: a["currency"] as string, E, plans: (a["plans"] ?? []) as ScPlan[], hall: x.hall ?? had?.hall ?? false, photos: (a["photos"] ?? {}) as Record<string, BdPhoto[]> }); return true;
  }
  /** While somebody waits in a line the page asks again by itself, never more often than every 15 seconds. */
  watch(m: string): void { if (!this.again) { const id = setTimeout(() => { this.again = false; this.h.after(); }, 16000) as unknown as { unref?: () => void }; id.unref?.(); this.again = true; } if (this.busy || this.h.now() - (this.read_at.get(m) ?? 0) < 15) return; this.read_at.set(m, this.h.now()); void this.open(m); }
  async line(m: string, op: "join" | "leave", event: string): Promise<boolean> { return !!(await this.step(m, op, { event })); }
  async open(m: string): Promise<boolean> { const ok = await this.read({ business: m }); this.h.after(); return ok; }
  private async step(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { if (this.busy || !m) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); await this.read({ business: m }); this.busy = false; this.h.after(); return r; }
  private async once(m: string, op: string, a: Record<string, unknown>): Promise<{ order: string; amount: number } | null> { const k = JSON.stringify([m, op, a]), key = this.keys.get(k) ?? (this.h.key ?? adKey)(); this.keys.set(k, key); const r = await this.step(m, op, { ...a, key }); if (r) this.keys.delete(k); return r ? { order: r["order"] as string, amount: r["amount"] as number } : null; }
  /** Places at the price of this moment; the same press sent twice keeps them once. */
  async hold(m: string, a: { event: string; section: string; n?: number; kids?: number; seniors?: number; seats?: string[]; adult?: boolean; needs_chair?: boolean; pass?: string; snacks?: Record<string, number> }): Promise<{ order: string; amount: number } | null> { return this.once(m, "hold", a); }
  /** A pass, or a place for a whole season. Whose it is, only the payment decides. */
  async buyPass(m: string, a: { plan: string; seat?: string; adult?: boolean; needs_chair?: boolean }): Promise<{ order: string; amount: number } | null> { return this.once(m, "buy_pass", a); }
  async passBack(pass: string): Promise<boolean> { return !!(await this.step(this.passes.get(pass)?.shop ?? "", "pass_back", { order: pass })); }
  async pay(order: string): Promise<{ code: string | null; amount: number } | null> { const r = await this.step((this.orders.get(order) ?? this.passes.get(order))?.shop ?? "", "pay", { order }); return r ? { code: (r["pay"] as string | undefined) ?? null, amount: Number(r["amount"] ?? 0) } : null; }
  async act(order: string, op: "cancel" | "let_go" | "choose" | "ungive", a: Record<string, unknown> = {}): Promise<BdAnswer | null> { return this.step((this.orders.get(order) ?? this.passes.get(order))?.shop ?? "", op, { order, ...a }); }
  /** The codes for this phone. The ones shown before stop. */
  async show(order: string): Promise<boolean> { const o = this.orders.get(order); if (!o || o.state !== "booked") return false; const r = await this.ask(o.shop, "codes", { order }, true); for (const [t, c] of Object.entries((r?.["codes"] ?? {}) as Record<string, string>)) this.codes.set(t, c); this.h.after(); return !!r; }
  async give(order: string, tickets: string[], price: number): Promise<string | null> { const r = await this.step(this.orders.get(order)?.shop ?? "", "give", { order, tickets, price }); if (!r) return null; this.links.set(r["give"] as string, r["code"] as string); return r["code"] as string; }
  /** Everybody pays their own place: a link for each friend. */
  async split(order: string): Promise<boolean> { const r = await this.step(this.orders.get(order)?.shop ?? "", "split", { order }); for (const [i, c] of Object.entries((r?.["codes"] ?? {}) as Record<string, string>)) this.links.set(i, c); return !!r; }
  /** Somebody opened a link: what it is and what it costs, before the yes. */
  async link(m: string, code: string): Promise<ScLink | null> { return (await this.ask(m, "link", { code })) as unknown as ScLink | null; }
  async take(m: string, code: string, adult: boolean): Promise<{ order: string; amount: number } | null> { return this.once(m, "take", { code, adult }); }
}
