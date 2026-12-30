/** Flights on the live page (LynkBooking section 8; blueprint 64.12): the page of ts/src/flightview.ts with every step that counts asked of LynkOmni's cloud (services/flight_trips.py). The page names
 *  things (an offer, a seat, a code) and the total it showed; the cloud asks the supplier again and answers with the whole trip, which takes the place of the one here. Nothing is shown as done before
 *  that answer. What a supplier says now (offers, seats, how a flight is doing) is asked once and kept some minutes on this page only. */
import { tdNames } from "./flightday.js";
import type { TdGroup, TdStatus } from "./flightday.js";
import type { TvHelp, TvOther } from "./flightcare.js";
import { tvAbroad, tvPassNo } from "./flightlive.js";
import type { TvCredit, TvLeg, TvOffer, TvOrder, TvPass, TvSeats } from "./flightlive.js";
import type { FlightView, FvAlert, FvCode, FvHost, FvLoan, FvPart, FvPerson, FvWish } from "./flightview.js";

export type FcAsk = ({ from: string; to: string; out: string; back: string } | { parts: readonly FvPart[] }) & FvWish;
export interface FcTrip { order: TvOrder; names: string[]; papers: (TvPass | null)[]; helps: TvHelp[]; boarded: number[]; asked: string | null; swap: string | null; mail: string | null; check: string | null; told: string | null }
export type FcAnswer = { ok: boolean; why?: string } & Record<string, unknown>;
export interface FcHost {
  /** Sends one step to the cloud; rejects when there is no connection. */ tell: (op: string, a: Record<string, unknown>) => Promise<FcAnswer>;
  key: () => string; now: () => number; online: () => boolean; /** Draws the page again; never while somebody types. */ draw: () => void; /** The amount the cloud asks for now. */ paying: (order: string, amount: number) => void; /** Why a step was not done, in a word of the page. */ refused: (why: string) => void;
}
const FC_KEEP_S = 300, FC_BATCH = 40;

export class FlightCloud {
  V!: FlightView; private had = new Map<string, { t: number; v: unknown }>(); private asks: { k: string; ask: FcAsk }[] = []; private away = new Set<string>(); private open = 0; private asked = new Map<string, string>(); private codes: string[] = []; private codes_of = ""; private key = { of: "", is: "" }; private working = false; state: "" | "asking" | "here" = "";
  constructor(private h: FcHost) {}
  /** Something the page shows is still on its way. */
  get busy(): boolean { return this.open > 0 || this.asks.length > 0; }

  // ---- what a supplier says now
  private kept<T>(k: string): T | undefined { const x = this.had.get(k); if (x && this.h.now() - x.t < FC_KEEP_S) return x.v as T; return undefined; }
  private keep(k: string, v: unknown): void { if (this.had.size > 600) this.had.clear(); this.had.set(k, { t: this.h.now(), v }); }
  private look<T>(op: string, a: Record<string, unknown>, of: string, none: T): T {
    const k = `${op}|${JSON.stringify(a)}`, x = this.kept<T>(k); if (x !== undefined) return x; if (!this.h.online()) return none; this.keep(k, none); this.open++; void this.h.tell(op, a).then((r) => this.keep(k, r.ok ? r[of] ?? none : none), () => { this.had.delete(k); }).then(() => { this.open--; if (!this.busy) this.h.draw(); }); return none;
  }
  private offers(ask: FcAsk): TvOffer[] {
    const k = `offers|${JSON.stringify(ask)}`, x = this.kept<TvOffer[]>(k); if (x) return x; if (!this.h.online() || this.asks.some((y) => y.k === k) || this.away.has(k)) return []; this.away.add(k); this.asks.push({ k, ask }); if (this.asks.length === 1) setTimeout(() => void this.send(), 0); return [];
  }
  private async send(): Promise<void> {
    const l = this.asks.splice(0); this.open++; try { for (let i = 0; i < l.length; i += FC_BATCH) { const part = l.slice(i, i + FC_BATCH), r = await this.h.tell("offers", { asks: part.map((x) => x.ask) }); part.forEach((x, j) => this.keep(x.k, r.ok ? (r["offers"] as TvOffer[][])[j] ?? [] : [])); } } catch { for (const x of l) if (!this.had.has(x.k)) this.had.set(x.k, { t: this.h.now() - FC_KEEP_S + 5, v: [] }); /* no connection: asked again in a few seconds */ }
    for (const x of l) this.away.delete(x.k); this.open--; this.V.again(); this.h.draw();
  }
  /** The doors of the page that a supplier, an airline or a lender answers. */
  doors(): Pick<FvHost, "offers" | "many" | "status" | "loans" | "past" | "others" | "again" | "by_number"> & { seats: (o: TvOffer, slice: number, leg: number) => TvSeats | null } {
    const id = (o: { id: string }): Record<string, unknown> => ({ order: o.id });
    return { offers: (from, to, out, back, w) => this.offers({ from, to, out, back, ...w }), many: (parts, w) => this.offers({ parts: parts.map((p) => ({ ...p })), ...w }), status: (l) => this.look<TdStatus | null>("how", { leg: l }, "status", null), loans: (total, currency) => this.look<FvLoan[]>("lenders", { total, currency }, "loans", []),
      past: (o) => this.look<number[]>("before", { offer: o.id }, "past", []), others: (o, slice) => this.look<TvOther[]>("others", { ...id(o), slice, n: o.changes.length }, "others", []), again: (o) => this.look<TvOffer | null>("again", id(o), "offer", null), by_number: (no, day) => this.look<TvLeg | null>("flight", { no, day }, "leg", null),
      seats: (o, slice, leg) => { const mine = this.V.F.orders.find((x) => x.offer.id === o.id && x.state === "ticketed"); return this.look<TvSeats | null>("seat_map", { ...(mine ? { order: mine.id } : { offer: o.id }), slice, leg }, "map", null); } };
  }

  // ---- the trips as the cloud has them
  private one(x: FcTrip): void {
    const V = this.V, o = x.order, i = V.F.orders.findIndex((y) => y.id === o.id); if (i < 0) V.F.orders.push(o); else V.F.orders[i] = o; V.names.set(o.id, x.names); V.passes.set(o.id, x.papers); V.helps.set(o.id, x.helps); for (const s of x.boarded) V.boarded.add(`${o.id}|${s}`); if (x.swap) V.swaps.set(o.id, x.swap); if (x.mail) V.mails.set(o.id, x.mail);
    if (x.asked) this.asked.set(o.id, x.asked); else this.asked.delete(o.id); if (x.told && V.S.order === o.id && o.state !== "paying") V.S.told = x.told;
  }
  private all(r: FcAnswer): void {
    const V = this.V; if (r["trips"]) { const l = r["trips"] as FcTrip[]; V.F.orders = V.F.orders.filter((o) => l.some((x) => x.order.id === o.id)); l.forEach((x) => this.one(x)); V.F.orders.sort((a, b) => a.made - b.made); } if (r["order"]) this.one(r as unknown as FcTrip);
    if (r["groups"]) V.groups.list = r["groups"] as TdGroup[]; if (r["alerts"]) V.alerts = r["alerts"] as FvAlert[]; if (r["credits"]) V.F.credits = r["credits"] as TvCredit[];
    if (r["saved"]) V.saved = (r["saved"] as Record<string, string>[]).map((p): FvPerson => { const [y = "", m = "", d = ""] = p["born"]!.split("-"); return { given: p["given"]!, family: p["family"]!, y, m: m && String(Number(m)), d: d && String(Number(d)), sex: p["sex"] as FvPerson["sex"], nat: p["nat"]!, pass: "", pfrom: "", py: "", pm: "", pd: "", plater: false, ff: p["ff"]!, save: false }; });
  }
  /** Which trip waits for an airline's word, as the open page shows it. */
  sync(): void { const S = this.V.S, w = this.asked.get(S.order); S.asked = w ? { order: S.order, other: w } : null; if (!this.state && this.h.online()) void this.seek(); }
  async seek(): Promise<void> { if (this.state === "asking") return; const was = this.state; this.state = "asking"; try { this.all(await this.h.tell("mine", {})); this.state = "here"; } catch { this.state = was; return; } this.h.draw(); }

  // ---- steps
  private async go(op: string, a: Record<string, unknown>): Promise<FcAnswer | null> {
    if (this.working) return null; this.working = true; let r: FcAnswer; try { r = await this.h.tell(op, a); } catch { this.working = false; this.h.refused("net"); return null; } this.working = false; this.all(r); if (r.ok) return r; const w = r.why ?? "none"; this.V.S.told = w; if (!["price_changed", "seat_taken", "gone", "code", "names", "name"].includes(w) && !w.startsWith("p:")) this.h.refused(w); return null;
  }
  private pays(r: FcAnswer | null): void { if (r?.["pay"]) this.h.paying((r["order"] as TvOrder).id, r["pay"] as number); }
  private born(p: FvPerson): string { return `${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`; }
  private pass(p: FvPerson): TvPass { return { no: tvPassNo(p.pass), from: p.pfrom, until: p.py && p.pm && p.pd ? `${p.py}-${p.pm.padStart(2, "0")}-${p.pd.padStart(2, "0")}` : "" }; }
  /** Takes a step of the page that counts. False: the page does it alone. */
  act(k: string, v: string): boolean {
    const V = this.V, S = V.S, o = V.F.get(S.order), run = (f: () => Promise<void>): true => { if (this.h.online()) void f().then(() => this.h.draw()); return true; }, step = (op: string, a: Record<string, unknown>, then?: () => void): true => run(async () => { if (o && (await this.go(op, { order: o.id, ...a }))) then?.(); });
    if (["book", "hold", "sharego", "lend"].includes(k)) return run(() => this.book(k, v));
    if (k === "codeuse") { const x = V.offer(), text = S.code.trim(); if (!x || !text) return true; return run(async () => { S.told = ""; const total = V.sum()!.total, r = await this.go("worth_code", { offer: x.id, code: text, total }); if (!r) return; const c = r["code"] as FvCode; if (this.codes_of !== x.id) this.codes = []; this.codes_of = x.id; this.codes = [...("off" in c ? [] : this.codes), text]; S.code = ""; if ("off" in c) V.F.promo(x.id, { ref: c.ref, amount: c.off }); else { V.F.addValue({ id: c.card, kind: "gift", airline: "", left: c.left, currency: x.currency, until: c.until }); if (!S.use.includes("gift")) S.use.push("gift"); } }); }
    if (k === "review" && !S.later) { const x = V.offer(); if (x) for (const p of S.who) if (p.ff.trim()) run(async () => { const n = p.ff.trim(), r = await this.h.tell("worth", { offer: x.id, airline: x.slices[0]!.legs[0]!.airline, number: n }), w = r["points"] as { left: number; until: number } | null; if (w) V.F.addValue({ id: `pt${n}`, kind: "points", airline: x.slices[0]!.legs[0]!.airline, left: w.left, currency: x.currency, until: w.until }); }); return false; }
    if (k === "make") { for (const p of S.who) if (p.save && p.given.trim() && p.family.trim() && p.y) void this.h.tell("save", { given: p.given, family: p.family, born: this.born(p), sex: p.sex, nat: p.nat, ff: p.ff }).then((r) => this.all(r), () => undefined); return false; }
    if (k === "ask") { const x = V.F.get(S.later); if (!x) return true; return run(async () => { const a = S.at === "date" ? await this.go("move", { order: x.id, offer: S.offer, route: !!S.dest }) : await this.go("more", { order: x.id, picks: V.picks() }); if (!a) return; const l = (a["order"] as TvOrder).later!; S.later = ""; V.to_order(x.id); this.pays(await this.go("later_pay", { order: x.id, ask: l.ask })); }); }
    if (k === "laterpay") return run(async () => { if (o?.later) this.pays(await this.go("later_pay", { order: o.id, ask: o.later.ask })); });
    if (k === "pay" || k === "paypart") return run(async () => { if (o) this.pays(await this.go("pay", { order: o.id })); });
    if (k === "yes") return step("yes", { total: Number(v) }); if (k === "keepnew") return step("keep", {}); if (k === "cancel") return step("cancel", { back: Number(v) }, () => { S.cancelling = false; }); if (k === "credit") return step("keep_credit", { amount: Number(v) }, () => { S.cancelling = false; void this.seek(); });
    if (k === "other") return step("other", { id: v.slice(v.indexOf(":") + 1) }); if (k === "help" && o) { const who = S.tick[0] ?? o.people[0]!; return step("help", { who, kind: v }, () => { S.care = ""; S.tick = []; }); } if (k === "split") return step("split", { who: [...S.tick] }, () => { S.care = ""; S.tick = []; });
    if (k === "fixask" && o && S.fix) { const f = S.fix; return step("name", { who: o.people[f.i], given: f.given, family: f.family }, () => { S.fix = null; }); } if (k === "passkeep" && o && S.papers) return step("passport", { who: o.people[S.pi], ...this.pass(S.papers) }, () => { S.papers = null; });
    if (k === "checkin" && o && !(tvAbroad(o.offer) && o.people.some((_, i) => !V.passes.get(o.id)?.[i]))) return step("check_in", {});
    if (k === "groupask") { S.tried = true; if (!S.from || !S.to || S.to === "*" || S.from === S.to) return true; return run(async () => { if (await this.go("group", { from: S.from, to: S.to, out: S.out, back: S.back, n: S.group })) S.tried = false; }); }
    if (k === "groupyes") { const [id, n] = v.split(":"); return run(async () => { await this.go("group_yes", { id, total: Number(n) }); }); }
    if (k === "groupnames") { const g = V.groups.list.find((x) => x.id === v), { names, bad } = tdNames(S.gnames[v] ?? ""); if (!g) return true; if (bad || names.length !== g.n) { S.told = "names"; return true; } return run(async () => { const r = await this.go("group_names", { id: v, names }); if (!r) return; delete S.gnames[v]; const id = (r["order"] as TvOrder).id; g.state = "named"; g.order = id; V.to_order(id); this.pays(await this.go("pay", { order: id })); }); }
    if (k === "follow") { const [n, currency] = v.split(":"); return run(async () => { await this.go("follow", { from: S.from, to: S.to, out: S.out, back: S.back, under: Number(n), currency }); }); } if (k === "unfollow") return run(async () => { await this.go("unfollow", { id: v }); });
    return false;
  }
  private async book(k: string, plan: string): Promise<void> {
    const V = this.V, S = V.S, o = V.offer(); if (!o) return; S.told = ""; const total = V.sum()!.total, abroad = tvAbroad(o), people = S.who.map((p) => ({ given: p.given.trim(), family: p.family.trim(), born: this.born(p), sex: p.sex, nat: p.nat, ff: p.ff.trim(), brings: "later", meets: "later", ...(abroad && !p.plater ? { pass: this.pass(p) } : {}) }));
    const codes = this.codes_of === o.id ? this.codes : [], a = { offer: o.id, people, bags: S.bags, picks: V.picks(), covers: V.covers(), codes, use: [...S.use], total, contact: `${S.cmail} ${S.ctel}`.trim(), ...(S.home && S.mail ? { mail: S.mail } : {}), ...(S.swap ? { swap: S.swap } : {}) }, of = JSON.stringify(a); if (this.key.of !== of) this.key = { of, is: this.h.key() };
    const loan = k === "lend" ? this.doors().loans(total, o.currency).find((x) => x.id === plan) : undefined, r = await this.go("start", { ...a, key: this.key.is }); if (!r) { if (S.told === "price_changed" || S.told === "gone") this.had.clear(); return; } this.key = { of: "", is: "" }; this.codes = []; S.swap = ""; S.use = []; const x = r["order"] as TvOrder; V.to_order(x.id);
    if (k === "lend") { if (loan) await this.go("lend", { order: x.id, plan: loan.id, yes: loan.total }); } else if (k === "sharego") await this.go("share", { order: x.id, n: S.share }); else if (k === "book" && x.state !== "ticketing") this.pays(await this.go("pay", { order: x.id }));
  }
}
