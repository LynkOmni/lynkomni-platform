/** Flights on the live page, to try without a server (LynkBooking section 8): the practice cloud. It answers the calls of services/flight_trips.py with the engines of ts/src/flightlive.ts, flightcare.ts
 *  and flightday.ts on the sample suppliers (contract/vectors/flights-play.v1.json holds both to the same answers). Prices, seats, codes and rules come from here and never from the page. Only what a
 *  practice partner answers makes anything paid, ticketed, changed or paid back. */
import { tdCheckIn, tdGroupOffer, tdNames } from "./flightday.js";
import type { TdGroup, TdStatus } from "./flightday.js";
import { tvAskHelp, tvHelpAnswer, tvMaySplit, tvOpen, tvRepair, tvRepaired, tvSplit } from "./flightcare.js";
import type { TvHelp, TvHelpKind, TvOther } from "./flightcare.js";
import { LiveFlights, tvAbroad, tvAdds, tvAges, tvCovers, tvMayFix, tvPassNo, tvPassWhy, tvPrice } from "./flightlive.js";
import type { TvCoverKind, TvCredit, TvDoors, TvLeg, TvOffer, TvOrder, TvPass, TvPick, TvRes, TvValue } from "./flightlive.js";
import type { FcAsk, FcTrip } from "./flightcloud.js";
import { TRAVEL } from "./travel.generated.js";

export type FqAnswer = { ok: boolean; why?: string } & Record<string, unknown>;
/** The practice partners: what suppliers, airlines and a lender say now. */
export interface FqHost {
  now: () => number; today: () => string; key: () => string; seek: (a: FcAsk) => TvOffer[]; seats: NonNullable<TvDoors["seats"]>; fee: (o: TvOffer) => number; status: (l: TvLeg) => TdStatus | null; find: (no: string, day: string) => TvLeg | null; points: (o: TvOffer, number: string) => { left: number; until: number } | null; others: (o: TvOrder, slice: number) => TvOther[];
  code: (text: string, o: TvOffer, total: number) => { off: number; ref: string } | { card: string; left: number; until: number } | null; loans: (total: number, currency: string) => { id: string; lender: string; n: number; each: number; total: number }[]; past: (o: TvOffer) => number[];
  /** The offer as its supplier has it now. */ again: (o: TvOffer) => TvOffer | null; /** Asks a partner; the answer comes back through the methods below. */ ask: (what: "ticket" | "part" | "lend" | "later" | "later_back" | "refund" | "other" | "help" | "split" | "name" | "checkin" | "group", trip: string, x?: Record<string, unknown>) => void;
}
interface FqSide { names: string[]; papers: (TvPass | null)[]; helps: TvHelp[]; boarded: number[]; asked: string | null; swap?: string; mail?: string; told?: string; then?: (ok: boolean) => void; /** It waits for another flight. */ other?: boolean }
type A = Record<string, unknown>;
const fqNo = (why: string): FqAnswer => ({ ok: false, why }), fqText = (x: unknown, n: number): string => String(x ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, n), FQ_DONE = ["done", "back"];

export class PracticeSky {
  readonly F: LiveFlights; readonly side = new Map<string, FqSide>(); groups: TdGroup[] = []; alerts: Record<string, unknown>[] = []; saved: Record<string, unknown>[] = []; private sold = new Map<string, TvOffer>(); private keys = new Map<string, string>(); /** When each followed price was last looked at. */ private looked = new Map<string, number>(); private n = 0;
  constructor(private h: FqHost) { this.F = new LiveFlights({ now: h.now, partner_pay: true, fee: h.fee, seats: h.seats, reprice: (id, off) => { const o = this.offer(id), was = off ? this.F.orders.find((x) => x.offer.id === id && x.offer.off?.ref === off)?.offer.off : undefined; return o && was ? { ...o, off: was } : o; } }); }
  private offer(id: string): TvOffer | null { const was = this.sold.get(id), o = was ? this.h.again(was) : null; return o && o.ends > this.h.now() ? o : null; }
  private own(a: A): TvOrder { const o = this.F.get(String(a["order"])); if (!o) throw new Error("none"); return o; }
  private card(o: TvOrder): FcTrip {
    const s = this.side.get(o.id)!; return { order: { ...o, log: [] }, names: s.names, papers: s.papers.map((p) => (p ? { ...p, no: p.no.slice(-3) } : null)), helps: s.helps, boarded: s.boarded, asked: s.asked, swap: s.swap ?? null, mail: s.mail ?? null, check: null, told: s.told ?? null };
  }
  /** The way with the first change that the traveller has not said yes to, or -1. */
  private open(o: TvOrder): number { return tvOpen(this.F, o)[0]?.slice ?? -1; }
  private is(o: TvOrder, x: object = {}): FqAnswer { return { ok: true, ...this.card(o), ...x }; }
  private res(r: TvRes, o: TvOrder, x: object = {}): FqAnswer { return r.ok ? this.is(o, x) : { ...fqNo(r.why === "changed" || r.why === "price_changed" ? r.why : r.why ?? "none") }; }

  call(op: string, a: A): FqAnswer { const f = (this as unknown as Record<string, (a: A) => FqAnswer>)[`_${op}`]; if (!f) return fqNo("none"); this.F.tick(); try { return f.call(this, a); } catch { return fqNo("none"); } }

  // ---- looking
  protected _offers(a: A): FqAnswer { return { ok: true, offers: (a["asks"] as FcAsk[]).map((x) => { const l = this.h.seek(x); for (const o of l) this.sold.set(o.id, o); return l; }) }; }
  protected _seat_map(a: A): FqAnswer { const o = a["order"] ? this.own(a).offer : this.offer(String(a["offer"])); return { ok: true, map: o ? this.h.seats(o, a["slice"] as number, a["leg"] as number) : null }; }
  protected _how(a: A): FqAnswer { return { ok: true, status: this.h.status(a["leg"] as TvLeg) }; }
  protected _flight(a: A): FqAnswer { return { ok: true, leg: this.h.find(String(a["no"]), String(a["day"])) }; }
  protected _worth(a: A): FqAnswer { const o = this.offer(String(a["offer"])); return { ok: true, points: o ? this.h.points(o, String(a["number"])) : null }; }
  protected _worth_code(a: A): FqAnswer { const o = this.offer(String(a["offer"])), x = o ? this.h.code(fqText(a["code"], 20), o, a["total"] as number) : null; return x ? { ok: true, code: x } : fqNo("code"); }
  protected _lenders(a: A): FqAnswer { return { ok: true, loans: this.h.loans(a["total"] as number, String(a["currency"])) }; }
  protected _before(a: A): FqAnswer { const o = this.offer(String(a["offer"])); return { ok: true, past: o ? this.h.past(o) : [] }; }
  protected _again(a: A): FqAnswer { const o = this.own(a); return { ok: true, offer: o.state === "ticketed" ? this.offer(o.offer.id) : null }; }
  protected _others(a: A): FqAnswer { const o = this.own(a), i = a["slice"] as number; return { ok: true, others: this.open(o) === i && !this.side.get(o.id)!.asked ? tvRepair(this.F, o, i, this.h.others(o, i)).fits : [] }; }

  // ---- buying
  protected _start(a: A): FqAnswer {
    const had = this.keys.get(String(a["key"])); if (had) return this.is(this.F.get(had)!); let o = this.offer(String(a["offer"])); const l = a["people"] as Record<string, unknown>[], bags = (a["bags"] ?? 0) as number; if (!o) return fqNo("gone"); if (l.some((p) => !fqText(p["given"], 60) || !fqText(p["family"], 60))) return fqNo("name");
    const ask = { people: l.map((p, i) => ({ ref: `t${this.n + 1}_${i}`, born: String(p["born"]), brings: String(p["brings"] ?? ""), meets: String(p["meets"] ?? "") })), bags }; if (l.some((p) => String(p["born"]) > new Date(this.h.now() * 1000).toISOString().slice(0, 10))) return fqNo("born"); const no = this.F.can(o, ask); if (no) return fqNo(no);
    for (const p of l) { const x = p["pass"] as TvPass | undefined, why = x ? tvPassWhy(x, o) : null; if (why) return fqNo(`p:${why}`); }
    const ages = tvAges(o, ask.people), picks = (a["picks"] ?? []) as TvPick[], yes = (a["covers"] ?? []) as TvCoverKind[], x = tvAdds(o, ages, picks, this.h.seats); if ("why" in x) return fqNo(x.why); const use = [...((a["use"] ?? []) as TvValue[])], cover = tvCovers(o, l.length, yes), sum = (): number => tvPrice(o!, ages, bags, this.h.fee(o!), x.adds, cover).total, own: string[] = [];
    const value = (id: string, kind: TvValue, airline: string, v: { left: number; until: number }): void => { if (this.F.addValue({ id, kind, airline, left: v.left, currency: o!.currency, until: v.until }).ok) own.push(id); }, airline = new Set(o.slices.flatMap((s) => s.legs.map((y) => y.airline))).size === 1 ? o.slices[0]!.legs[0]!.airline : "";
    for (const text of (a["codes"] ?? []) as string[]) { const c = this.h.code(fqText(text, 20), o, sum()); if (!c) return fqNo("code"); if ("off" in c) o = { ...o, off: { ref: c.ref, amount: c.off } }; else value(c.card, "gift", "", c); }
    if (use.includes("points")) for (const p of l) { const ff = fqText(p["ff"], 30), v = ff ? this.h.points(o, ff) : null; if (v) value(`pt${ff}`, "points", airline, v); } if (sum() !== a["total"]) return fqNo("price_changed");
    this.F.offers = [o]; const r = this.F.start(o.id, ask, "me", picks, yes); if (!r.ok) return fqNo(r.why!); this.n++; const t = this.F.get(r.id!)!; this.keys.set(String(a["key"]), t.id);
    this.side.set(t.id, { names: l.map((p) => fqText(`${String(p["given"])} ${String(p["family"])}`, 120)), papers: l.map((p) => { const y = p["pass"] as TvPass | undefined; return y ? { ...y, no: tvPassNo(y.no) } : null; }), helps: [], boarded: [], asked: null, ...(a["swap"] ? { swap: String(a["swap"]) } : {}), ...(a["mail"] ? { mail: String(a["mail"]) } : {}) });
    const kept = this.F.credits; this.F.credits = kept.filter((c) => own.includes(c.id) || use.includes(c.kind)); this.F.useCredit(t.id); this.F.credits = kept; if (t.state === "ticketing") this.h.ask("ticket", t.id); return this.is(t);
  }
  protected _yes(a: A): FqAnswer { const o = this.own(a); return this.F.accept(o.id, a["total"] as number).ok ? this.is(o) : fqNo("none"); }
  protected _pay(a: A): FqAnswer {
    const o = this.own(a); if (["ticketing", "ticketed"].includes(o.state)) return this.is(o); if (o.parts.length) { const p = o.parts[0]!; return !p.ref && ["held", "ready"].includes(o.state) ? this.is(o, { pay: p.amount, key: `${o.id}:me` }) : fqNo("not_now"); }
    if (o.state === "paying") return this.is(o, { pay: o.price.total - this.F.paidIn(o), key: o.id }); const r = this.F.pay(o.id); return r.ok ? this.is(o, { pay: r.ask!, key: o.id }) : { ...fqNo(r.why!), ...this.card(o) };
  }
  protected _share(a: A): FqAnswer { const o = this.own(a), n = a["n"] as number; if (!["held", "ready"].includes(o.state) || o.paid.length || o.parts.length) return fqNo("not_now"); const r = this.F.share(o.id, ["me", ...Array.from({ length: n - 1 }, (_, i) => `f${i + 1}`)]); if (!r.ok) return fqNo(r.why!); for (const p of o.parts.slice(1)) this.h.ask("part", o.id, { who: p.who, amount: p.amount }); return this.is(o); }
  protected _lend(a: A): FqAnswer { const o = this.own(a), l = this.h.loans(o.price.total, o.price.currency).find((x) => x.id === a["plan"]); if (!l || o.paid.length || o.parts.length || l.total !== a["yes"]) return fqNo("not_now"); const r = this.F.lend(o.id, l.lender); if (!r.ok) return { ...fqNo(r.why!), ...this.card(o) }; delete this.side.get(o.id)!.told; this.h.ask("lend", o.id); return this.is(o); }

  // ---- something more, another date, cancelling and a change by the airline
  protected _more(a: A): FqAnswer { const o = this.own(a); return this.res(this.F.more(o.id, a["picks"] as TvPick[]), o); }
  protected _move(a: A): FqAnswer { const o = this.own(a), x = this.offer(String(a["offer"])); return x ? this.res(this.F.move(o.id, x, a["route"] === true), o) : fqNo("gone"); }
  protected _later_pay(a: A): FqAnswer { const o = this.own(a), l = o.later; if (!l || !["asks", "paying"].includes(l.state)) return fqNo("not_now"); if (l.ask !== a["ask"]) return fqNo("changed"); if (l.state === "asks") this.F.laterPay(o.id, l.ask); if (!l.ask) this.h.ask("later", o.id); return this.is(o, l.ask ? { pay: l.ask, key: `${o.id}:later` } : {}); }
  protected _later_drop(a: A): FqAnswer { const o = this.own(a); if (!o.later || !["asks", "paying"].includes(o.later.state)) return fqNo("not_now"); o.later = null; return this.is(o); }
  protected _cost(a: A): FqAnswer { const o = this.own(a); return { ok: true, cost: this.F.cancelling(o.id), credit: this.F.creditOf(o.id) }; }
  protected _cancel(a: A): FqAnswer { const o = this.own(a), r = this.F.cancel(o.id, a["back"] as number); if (!r.ok) return r.why === "changed" ? { ...fqNo("changed"), ...this.card(o) } : fqNo(r.why!); if (o.owed) this.h.ask("refund", o.id); return this.is(o); }
  protected _keep_credit(a: A): FqAnswer { const o = this.own(a); return this.res(this.F.keepCredit(o.id, a["amount"] as number), o); }
  protected _keep(a: A): FqAnswer { const o = this.own(a); const s = this.side.get(o.id)!; return !(s.asked && s.other) && this.F.keep(o.id).ok ? this.is(o) : fqNo("not_now"); }
  protected _other(a: A): FqAnswer {
    const o = this.own(a), i = this.open(o), x = i < 0 ? undefined : tvRepair(this.F, o, i, this.h.others(o, i)).fits.find((y) => y.id === a["id"]); if (!x || this.side.get(o.id)!.asked) return fqNo("gone");
    return this.waits(o, x.id, "other", (ok) => { if (ok) tvRepaired(this.F, o, i, x, this.h.now()); });
  }

  // ---- what each airline answers
  private waits(o: TvOrder, word: string, what: Parameters<FqHost["ask"]>[0], then: (ok: boolean) => void): FqAnswer { const s = this.side.get(o.id)!; if (o.state !== "ticketed" || s.asked) return fqNo("not_now"); s.asked = word; s.then = then; if (what === "other") s.other = true; else delete s.other; this.h.ask(what, o.id); return this.is(o); }
  protected _help(a: A): FqAnswer { const o = this.own(a), s = this.side.get(o.id)!, who = String(a["who"]), kind = a["kind"] as TvHelpKind; if (!o.people.includes(who)) return fqNo("none"); if (o.state !== "ticketed" || !TRAVEL.help.kinds.includes(kind)) return fqNo("not_now"); if (!s.helps.some((h) => h.who === who && h.kind === kind)) { s.helps = [...s.helps, ...tvAskHelp(o, who, kind)]; this.h.ask("help", o.id, { who, kind }); } return this.is(o); }
  protected _split(a: A): FqAnswer {
    const o = this.own(a), s = this.side.get(o.id)!, go = a["who"] as string[], why = s.helps.length ? "not_now" : tvMaySplit(o, go); if (why) return fqNo(why);
    return this.waits(o, "split", "split", (ok) => {
      const was = o.people.map((p, i) => [p, s.names[i]!, s.papers[i]!] as const), r = ok ? tvSplit(this.F, o.id, go, 0, this.h.now()) : null; if (!r?.ok) return; const n = this.F.get(r.id!)!, of = (x: TvOrder): Pick<FqSide, "names" | "papers"> => { const l = x.people.map((p) => was.find((y) => y[0] === p)!); return { names: l.map((y) => y[1]), papers: l.map((y) => y[2]) }; };
      this.side.set(n.id, { ...of(n), helps: [], boarded: [...s.boarded], asked: null }); Object.assign(s, of(o));
    });
  }
  protected _name(a: A): FqAnswer { const o = this.own(a), s = this.side.get(o.id)!, i = o.people.indexOf(String(a["who"])), now = fqText(`${String(a["given"])} ${String(a["family"])}`, 120); if (i < 0) return fqNo("none"); return tvMayFix(s.names[i]!, now) ? this.waits(o, "name", "name", (ok) => { if (ok) s.names = s.names.map((x, j) => (j === i ? now : x)); }) : fqNo("name"); }
  protected _passport(a: A): FqAnswer { const o = this.own(a), i = o.people.indexOf(String(a["who"])), p = { no: String(a["no"]), from: String(a["from"]), until: String(a["until"]) }, why = tvPassWhy(p, o.offer), s = this.side.get(o.id)!; if (i < 0) return fqNo("none"); if (why || o.state !== "ticketed") return fqNo(why ? `p:${why}` : "not_now"); s.papers = s.papers.map((x, j) => (j === i ? { ...p, no: tvPassNo(p.no) } : x)); return this.is(o); }
  protected _check_in(a: A): FqAnswer { const o = this.own(a), s = this.side.get(o.id)!, c = tdCheckIn(this.F, o, this.h.now()); if (c?.state !== "open" || s.boarded.includes(c.slice)) return fqNo("not_now"); if (tvAbroad(o.offer) && s.papers.some((p) => !p)) return fqNo("p:no"); return this.waits(o, "checkin", "checkin", (ok) => { if (ok) s.boarded = [...s.boarded, c.slice]; }); }

  // ---- ten people or more, prices followed, travellers kept
  protected _group(a: A): FqAnswer { const n = a["n"] as number, G = TRAVEL.groups; if (!Number.isSafeInteger(n) || n < G.from || n > G.most || !a["from"] || !a["to"] || a["from"] === a["to"]) return fqNo("people"); if (this.groups.length >= 10) return fqNo("too_many"); const id = `g${this.h.key()}`; this.groups.push({ from: String(a["from"]), to: String(a["to"]), out: String(a["out"] ?? ""), back: String(a["back"] ?? ""), n, id, state: "asked", offer: null, order: "", each: 0, total: 0, currency: "", until: 0, names_by: 0 }); this.h.ask("group", id); return this._mine(); }
  protected _group_yes(a: A): FqAnswer { const g = this.groups.find((x) => x.id === a["id"]); if (g?.state !== "offered" || g.total !== a["total"]) return fqNo("not_now"); if (this.h.now() >= g.until) { g.state = "ended"; return fqNo("over"); } g.state = "kept"; return this._mine(); }
  protected _group_names(a: A): FqAnswer {
    const g = this.groups.find((x) => x.id === a["id"]), l = a["names"] as string[], { names, bad } = tdNames(l.join("\n")); if (g?.state !== "kept" || !g.offer) return fqNo("not_now"); if (bad || names.length !== g.n || l.length !== g.n) return fqNo("names"); if (this.h.now() >= g.names_by) { g.state = "ended"; return fqNo("over"); }
    const r = this.F.groupOrder(g.offer, names.map((_, i) => `${g.id}p${i + 1}`), "me", g.names_by); if (!r.ok) return fqNo(r.why!); g.state = "named"; g.order = r.id!; this.side.set(r.id!, { names, papers: names.map(() => null), helps: [], boarded: [], asked: null }); return this.is(this.F.get(r.id!)!);
  }
  protected _follow(a: A): FqAnswer { const under = a["under"] as number, id = `fa${this.h.key()}`; if (this.alerts.length >= 20) return fqNo("too_many"); if (!Number.isSafeInteger(under) || under <= 0) return fqNo("none"); this.looked.set(id, this.h.now()); this.alerts.push({ id, what: "", from: a["from"], to: a["to"], out: a["out"], back: a["back"] ?? "", currency: a["currency"], under, told: null }); return this._mine(); }
  protected _unfollow(a: A): FqAnswer { this.alerts = this.alerts.filter((x) => x["id"] !== a["id"]); return this._mine(); }
  protected _save(a: A): FqAnswer { const x = Object.fromEntries(["given", "family", "born", "sex", "nat", "ff"].map((k) => [k, fqText(a[k], 60)])), l = this.saved.filter((y) => y["given"] !== x["given"] || y["family"] !== x["family"]); if (l.length === this.saved.length && l.length >= 20) return fqNo("too_many"); this.saved = [...l, { id: this.h.key(), ...x }]; return this._mine(); }
  protected _unsave(a: A): FqAnswer { this.saved = this.saved.filter((x) => x["id"] !== a["id"]); return this._mine(); }
  protected _mine(): FqAnswer { const t = this.h.now(); return { ok: true, trips: this.F.orders.map((o) => this.card(o)), groups: this.groups, alerts: this.alerts, credits: this.F.credits.filter((c: TvCredit) => c.left > 0 && c.until > t), saved: this.saved }; }

  // ---- the answers of the practice partners
  paid(id: string, amount: number, ref: string, who = "me"): boolean {
    const o = this.F.get(id); if (!o || !ref) return false; if (o.paid.some((p) => p.ref === ref) || o.later?.ref === ref) return true; const later = o.later?.state === "paying"; if (!later && !o.parts.length && amount !== o.price.total - this.F.paidIn(o)) return false; const part = o.parts.find((p) => p.who === who && !p.ref); if (!later && o.parts.length && part?.amount !== amount) return false;
    this.F.paid(id, amount, ref, o.parts.length ? { who } : {}); if (later) this.h.ask(o.later!.state === "sent" ? "later" : "later_back", id); else if (o.state === "ticketing") this.h.ask("ticket", id); else if (o.owed) this.h.ask("refund", id); return true;
  }
  not_paid(id: string): boolean { return this.F.notPaid(id).ok; }
  lent(id: string, ok: boolean, ref: string): boolean { const o = this.F.get(id), name = o?.lender; if (!o || !name || o.state !== "paying") return false; if (ok) return this.paid(id, o.price.total, ref); this.side.get(id)!.told = `lender:${name}`; return this.F.lent(id, false, ref).ok; }
  ticketed(id: string, reference: string, numbers: readonly string[] | null): boolean { const o = this.F.get(id); if (!o) return false; if (numbers) return this.F.ticketed(id, reference, o.people.map((who, i) => ({ who, number: numbers[i]! }))).ok; const r = this.F.noTicket(id, "no_ticket").ok; if (r) this.h.ask("refund", id); return r; }
  later_answer(id: string, ok: boolean): boolean { const date = this.F.get(id)?.later?.kind === "date", r = this.F.laterAnswer(id, ok).ok, s = this.side.get(id); if (r && ok && date && s?.other) { s.asked = null; delete s.then; delete s.other; } if (r && !ok && this.F.get(id)!.later!.state === "owed") this.h.ask("later_back", id); return r; }
  help_answer(id: string, who: string, kind: string, slice: number, leg: number, ok: boolean): void { const s = this.side.get(id)!, own = s.helps.filter((x) => x.who === who && x.kind === kind); s.helps = [...s.helps.filter((x) => !own.includes(x)), ...tvHelpAnswer(own, slice, leg, ok)]; }
  answered(id: string, ok: boolean): void { const s = this.side.get(id), then = s?.then; if (!s || !then) return; s.asked = null; delete s.then; then(ok); }
  group_answer(id: string, a: { each: number; until: number; names_by: number; offer: TvOffer } | null): boolean { const g = this.groups.find((x) => x.id === id); if (g?.state !== "asked") return false; if (!a) { g.state = "ended"; return true; } if (!Number.isSafeInteger(a.each) || a.each <= 0) return false; Object.assign(g, { each: a.each, until: a.until, names_by: a.names_by, currency: a.offer.currency, offer: tdGroupOffer(a.offer, a.each), total: a.each * g.n, state: "offered" }); return true; }
  /** A followed price is looked at, and told once. */
  look(): void {
    const t = this.h.now(); for (const x of [...this.alerts]) {
      const id = String(x["id"]); if (x["told"] !== null || t - (this.looked.get(id) ?? 0) < 3600) continue; if (String(x["out"]) < this.h.today()) { this.alerts.splice(this.alerts.indexOf(x), 1); continue; } this.looked.set(id, t); const l = this.h.seek({ from: String(x["from"]), to: String(x["to"]), out: String(x["out"]), back: String(x["back"]), cabin: "economy", special: "" }).filter((o) => o.currency === x["currency"]).map((o) => tvPrice(o, [o.slices.map(() => "adult" as const)], 0, this.h.fee(o)).total), low = Math.min(...l); if (l.length && low <= (x["under"] as number)) x["told"] = low;
    }
  }
  late(id: string): boolean { const l = this.F.get(id)?.later; return !!l && !FQ_DONE.includes(l.state); }
}
