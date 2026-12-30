/** LynkGate's working engine (GATE UPDATE, master blueprint section 90; rules in catalog/gate.v1.json, read through
 *  ts/src/gate.generated.ts; prices and codes in ts/src/gate.ts). Sites, lanes, allowed vehicles and people, visitor passes, parking,
 *  tolls, zones, money, emergencies, lanes that turn round, disputes and the matching of every opening. It works alone and without the
 *  internet. A plate, a tag or a phone number is only ever kept as a one-way code. The barrier itself stays with the site's hardware:
 *  this engine answers open, pay, check or stop, and the barrier's own safety sensor always wins. Times are UTC seconds. */
import { GATE_RULES } from "./gate.generated.js";
import { gtLocal, gtSort, gtInHours, gtParkingPrice, gtParkingProblem, gtPassRead, gtPassShort, gtPassToken, gtPlateCode, gtPlateNear, gtSplit, gtTollPrice, gtTooFast, gtZoneDue } from "./gate.js";
import type { GtAxles, GtHours, GtParking, GtToll } from "./gate.js";

export type GtType = keyof typeof GATE_RULES.types;
export type GtTier = (typeof GATE_RULES.tiers)[number];
export type GtSiteKind = keyof typeof GATE_RULES.sites;
export type GtFlag = (typeof GATE_RULES.flags)[number];
export type GtPassKind = (typeof GATE_RULES.pass_kinds)[number];
export type GtWay = (typeof GATE_RULES.pay.ways)[number];
export type GtAccountKind = (typeof GATE_RULES.account_kinds)[number];
export type GtUrgent = (typeof GATE_RULES.emergency.kinds)[number];
type GtTurnStep = (typeof GATE_RULES.reversible.steps)[number];
export interface GtRes { ok: boolean; why?: string; id?: string }
export interface GtPayParts { change?: number }
export interface GtSite { id: string; name: string; kind: GtSiteKind; currency: string; parking?: GtParking; toll?: GtToll; exit_s?: number; spaces?: number; hours?: GtHours[]; /** Prices that start on a day to come, and prices for some days: a car pays what was shown when it came in. */ prices?: { from: number; parking: GtParking }[]; special?: { id: string; name: string; days: number[]; from: number | null; until: number | null; parking: GtParking }[]; /** The longest a pass of each kind lasts here, in days; never longer than the register. */ pass_days?: Record<string, number>; /** The site's own words on its signs. */ say?: string; /** How many vehicles each person may add by themselves; 0 is none. */ own_cars?: number; zone?: GtHours[]; /** Toll prices that start on a day to come. */ tolls?: { from: number; toll: GtToll }[]; passback?: boolean; missing_metres?: number; max_grams?: number; second?: boolean; offline_passages?: number }
export interface GtLane { id: string; site: string; name: string; dir: "in" | "out"; turns: boolean; types: GtType[]; people: boolean; at_m: number; shut: { from: number; until: number; note: string } | null; urgent: { kind: GtUrgent; t: number } | null; turn: { step: GtTurnStep; to: "in" | "out"; by: string; t: number; second: string | null } | null }
export interface GtAccount { id: string; name: string; kind: GtAccountKind; site: string | null; plates: string[]; tags: string[]; balance: number; low: number; discount_bp: number; cls: string | null; hours: GtHours[] | null; per_day: number | null; until: number | null; exempt_why: string | null; unsent: number; closed: boolean; /** The last two signs of each plate or tag, so that a manager knows which is which; the whole is never kept. */ marks?: Record<string, string>; group?: string | null; /** A hired or borrowed car: until when its plate counts. */ ends?: Record<string, number> }
export interface GtPass { id: string; kind: GtPassKind; site: string; name: string; from: number; until: number; entries: number | null; plate: string | null; host: string; cancelled: boolean; used: number[]; /** Comes back every week in these hours. */ weekly?: GtHours; /** A key for family or a friend, for some days. */ family?: boolean }
export interface GtStay { id: string; site: string; came: number; lane: string; plate: string | null; account: string | null; given: number; given_by: string[]; paid: number; paid_t: number | null; left: number | null; cls: string }
export interface GtPay { id: string; for: string; way: GtWay; amount: number; change: number; t: number; by: string; state: "waiting" | "paid" | "failed" }
export interface GtSeen { cls?: string; plate?: string; sure?: number; tag?: string; qr?: string; ticket?: string; lost?: boolean; grams?: number; goods?: boolean; used_bp?: number; emission?: string; trailer?: boolean; camera?: { cls: string; sure: number }; sensor?: GtAxles }
export interface GtAnswer { answer: (typeof GATE_RULES.answers)[number]; flags: GtFlag[]; why: string | null; price: number; due: number; how: (typeof GATE_RULES.opened)[number] | null; who: string | null; metres: number | null; marked: boolean }
export interface GtPassed { id: string; lane: string; site: string; dir: "in" | "out"; t: number; how: (typeof GATE_RULES.opened)[number]; who: string | null; flags: GtFlag[]; price: number; paid: number; by: string | null; second: string | null; reason: string; cls: string; metres: number | null; went: number | null; again: number }
export interface GtDispute { id: string; passed: string; by: string; t: number; text: string; state: (typeof GATE_RULES.dispute.states)[number]; decided: string | null; reason: string; back: number }
interface GtHere extends GtAnswer { seen: GtSeen; plate: string | null; tag: string | null; stay: string | null; paid: number; pay: string | null; t: number }

const gtOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const gtNo = (why: string): GtRes => ({ ok: false, why });
const DAY_S = 86_400;
export const gtMark = (s: string): string => s.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "").slice(-2);

export class LiveGate {
  sites: GtSite[] = [];
  lanes: GtLane[] = [];
  accounts: GtAccount[] = [];
  passes: GtPass[] = [];
  stays: GtStay[] = [];
  pays: GtPay[] = [];
  passed: GtPassed[] = [];
  disputes: GtDispute[] = [];
  /** What the signs of a site say: who is responsible, why, and how to reach them. */
  notices: Record<string, { who: string; why: string; contact: string }> = {};
  /** Codes to look at. A match is Please check; it stops a vehicle only where the site's owner said so. */
  watch: { code: string; note: string; stop: boolean; by: string }[] = [];
  drawers: { id: string; who: string; site: string; opened: number; float: number; counted: number | null; closed: number | null }[] = [];
  /** What the site did: who, what and when. No plate, name or phone number is ever in it. */
  log: { t: number; what: (typeof GATE_RULES.log)[number]; by: string | null; ref: string }[] = [];
  /** Cash given back out of somebody's own drawer. */
  handed: { by: string; t: number; amount: number }[] = [];
  /** What a person at a lane changed after the camera and the sensor had looked, so the reader's mistakes can be counted. */
  sorted: { t: number; lane: string; from: string | null; to: string; by: string }[] = [];
  online = true;
  private here = new Map<string, GtHere>();
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], private key: string, public now: () => number, public plan: GtTier = "Max", public offset = 0) {}

  private may(who: string, what: keyof typeof GATE_RULES.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }
  private id(p: string): string { return `${p}${++this.n}`; }
  private note(what: (typeof GATE_RULES.log)[number], by: string | null, ref: string): void { this.log.push({ t: this.now(), what, by, ref }); }
  site(id: string): GtSite | undefined { return this.sites.find((s) => s.id === id); }
  lane(id: string): GtLane | undefined { return this.lanes.find((l) => l.id === id); }
  account(id: string): GtAccount | undefined { return this.accounts.find((a) => a.id === id); }
  /** The one-way code of a plate or a tag at this organisation. */
  codeOf(s: string): string | null { return this.code(s); }
  private code(s: string | undefined): string | null { return s ? gtPlateCode(this.key, s) : null; }
  /** Does this plan have this kind of gate? */
  has(type: GtType): boolean { return GATE_RULES.tiers.indexOf(this.plan) >= GATE_RULES.tiers.indexOf(GATE_RULES.types[type].tier as GtTier); }

  // ---- setting up
  addSite(x: Omit<GtSite, "id">, by: string): GtRes {
    if (!this.may(by, "manage")) return gtNo("not_allowed");
    if (!x.name.trim()) return gtNo("name_missing");
    if (x.kind === "parking") { if (!x.parking) return gtNo("price_missing"); const p = gtParkingProblem(x.parking); if (p) return gtNo(p === "price" ? "price_not_right" : p === "steps" ? "price_steps" : "price_day_max"); }
    if ((x.kind === "toll" || x.kind === "road" || x.kind === "zone") && !x.toll) return gtNo("price_missing");
    if (x.kind === "zone" && !x.zone?.length) return gtNo("hours_missing");
    const need: GtType[] = [];
    if (x.kind === "road") need.push("distance"); if (x.kind === "zone") need.push("congestion");
    if (x.toll?.weight) need.push("weight"); if (x.toll?.times || x.toll?.space) need.push("dynamic"); if (x.toll?.emission) need.push("emission");
    if (need.some((t) => !this.has(t))) return gtNo("higher_plan");
    if (x.toll && [...(x.toll.times ?? []), ...(x.toll.space ?? [])].some((f) => !gtOk(f.bp) || f.bp > GATE_RULES.toll.max_factor_bp)) return gtNo("price_factor");
    const id = this.id("gs"); this.sites.push({ ...x, id }); return { ok: true, id };
  }
  addLane(x: { site: string; name: string; dir: "in" | "out"; types: readonly GtType[]; turns?: boolean; people?: boolean; at_m?: number }, by: string): GtRes {
    if (!this.may(by, "manage")) return gtNo("not_allowed");
    if (!this.site(x.site)) return gtNo("no_site");
    if (!x.types.length || new Set(x.types).size !== x.types.length) return gtNo("types");
    if (x.types.some((t) => !this.has(t)) || (x.turns && !this.has("reversible")) || (x.types.filter((t) => ["tag", "plate", "qr", "contactless", "manual"].includes(t)).length > 1 && !this.has("hybrid") && x.types.some((t) => !["qr", "manual", "barrier"].includes(t)))) return gtNo("higher_plan");
    const max = x.people ? GATE_RULES.people_gates[this.plan] : null;
    if (max !== null && this.lanes.filter((l) => l.people).length >= max) return gtNo("higher_plan");
    if (x.at_m !== undefined && !gtOk(x.at_m)) return gtNo("not_whole");
    const id = this.id("gl"); this.lanes.push({ id, site: x.site, name: x.name, dir: x.dir, turns: !!x.turns, types: [...x.types], people: !!x.people, at_m: x.at_m ?? 0, shut: null, urgent: null, turn: null }); return { ok: true, id };
  }

  setNotice(site: string, x: { who: string; why: string; contact: string }, by: string): GtRes { if (!this.may(by, "manage")) return gtNo("not_allowed"); if (!this.site(site)) return gtNo("no_site"); if (!x.who.trim() || !x.contact.trim()) return gtNo("name_missing"); if (!x.why.trim()) return gtNo("reason_missing"); this.notices[site] = { who: x.who.trim(), why: x.why.trim(), contact: x.contact.trim() }; return { ok: true, id: site }; }

  // ---- who may come in
  addAccount(x: { name: string; kind: GtAccountKind; site?: string; plates?: readonly string[]; tags?: readonly string[]; low?: number; discount_bp?: number; cls?: string; hours?: GtHours[]; per_day?: number; until?: number; exempt_why?: string }, by: string): GtRes {
    if (!this.may(by, "manage")) return gtNo("not_allowed");
    if ((x.kind === "prepaid" && !this.has("prepaid")) || (x.kind === "postpaid" && !this.has("postpaid")) || ((x.hours || x.per_day !== undefined) && !this.has("fleet"))) return gtNo("higher_plan");
    if (x.kind === "exempt" && !x.exempt_why?.trim()) return gtNo("reason_missing");
    if (!gtOk(x.low ?? 0) || !gtOk(x.discount_bp ?? 0) || (x.discount_bp ?? 0) > 10_000) return gtNo("not_whole");
    const plates = (x.plates ?? []).map((p) => this.code(p)), tags = (x.tags ?? []).map((p) => this.code(p));
    if ([...plates, ...tags].some((c) => !c)) return gtNo("plate");
    if (this.accounts.some((a) => !a.closed && (a.site === null || !x.site || a.site === x.site) && (plates.some((c) => a.plates.includes(c!)) || tags.some((c) => a.tags.includes(c!))))) return gtNo("already_there");
    const id = this.id("ga");
    this.accounts.push({ id, name: x.name, kind: x.kind, site: x.site ?? null, plates: plates as string[], tags: tags as string[], balance: 0, low: x.low ?? 0, discount_bp: x.discount_bp ?? 0, cls: x.cls ?? null, hours: x.hours ?? null, per_day: x.per_day ?? null, until: x.until ?? null, exempt_why: x.exempt_why ?? null, unsent: 0, closed: false, marks: Object.fromEntries([...(x.plates ?? []), ...(x.tags ?? [])].map((p) => [this.code(p)!, gtMark(p)])), group: null });
    return { ok: true, id };
  }
  /** The account ends: its vehicles are no longer let in. What was written down stays. */
  closeAccount(id: string, by: string): GtRes { const a = this.account(id); if (!a || a.closed) return gtNo("no_account"); if (!this.may(by, "manage")) return gtNo("not_allowed"); a.closed = true; return { ok: true, id }; }
  /** Whether this month's plan has room for one more pass. */
  passRoom(): boolean { const cap = GATE_RULES.visitor_passes_month[this.plan], month = (t: number): string => new Date((t + this.offset) * 1000).toISOString().slice(0, 7); return cap === null || this.log.filter((l) => l.what === "issued" && month(l.t) === month(this.now())).length < cap; }
  /** A pass for a visitor, a delivery, a taxi or a member of staff. Its QR is checked at the gate without the internet. */
  invite(x: { kind: GtPassKind; site: string; name: string; from: number; until: number; entries?: number | null; plate?: string; weekly?: GtHours; family?: boolean }, host: string): GtRes & { qr?: string } {
    if (!this.people.some((p) => p.id === host)) return gtNo("not_allowed");
    if (!this.site(x.site)) return gtNo("no_site");
    if (!x.name.trim()) return gtNo("name_missing");
    if (!gtOk(x.from) || !gtOk(x.until) || x.until <= x.from || x.until <= this.now()) return gtNo("times");
    const most = (GATE_RULES.pass.max_days as Record<string, number>)[x.kind], own = this.site(x.site)!.pass_days?.[x.kind], days = x.weekly || x.family ? this.longest(x.site, x.weekly ? "weekly" : "family") : own === undefined ? most : most === undefined ? own : Math.min(own, most); if ((x.weekly || x.family) && !days) return gtNo("not_here"); if (days && x.until - x.from > days * DAY_S) return gtNo("too_long");
    if (["season", "fleet", "exempt", "resident", "staff"].includes(x.kind) && !this.may(host, "manage")) return gtNo("not_allowed");
    if (!this.passRoom()) return gtNo("month_full");
    const plate = x.plate ? this.code(x.plate) : null; if (x.plate && !plate) return gtNo("plate");
    const id = this.id("gp"); this.passes.push({ id, kind: x.kind, site: x.site, name: x.name.trim(), from: x.from, until: x.until, entries: x.entries === undefined ? 1 : x.entries, plate, host, cancelled: false, used: [], ...(x.weekly ? { weekly: x.weekly } : {}), ...(x.family ? { family: true } : {}) });
    this.note("issued", host, id); return { ok: true, id, qr: gtPassToken(this.key, id, x.from, x.until) };
  }
  /** The longest a pass of this kind lasts at a site, in days; 0 is not at all. */
  longest(site: string, kind: "visitor" | "weekly" | "family"): number { const R = GATE_RULES.pass, most = kind === "weekly" ? R.weekly_days : kind === "family" ? R.family_days : R.max_days.visitor; return Math.min(most, this.site(site)?.pass_days?.[kind] ?? most); }
  /** A pass as eight digits, for a visitor or a host with a basic phone: typed at the gate, checked like the QR. */
  shortCode(id: string): string | null { const p = this.passes.find((q) => q.id === id); return p ? gtPassShort(this.key, p.id, p.from, p.until) : null; }
  /** The pass as its QR again, for the person it belongs to. */
  passQr(id: string): string | null { const p = this.passes.find((q) => q.id === id); return p ? gtPassToken(this.key, p.id, p.from, p.until) : null; }
  cancelPass(id: string, by: string): GtRes {
    const p = this.passes.find((q) => q.id === id); if (!p) return gtNo("no_pass");
    if (p.host !== by && !this.may(by, "manage")) return gtNo("not_allowed");
    if (p.cancelled) return gtNo("already"); p.cancelled = true; this.note("cancelled", by, id); return { ok: true, id };
  }
  lookOut(x: { plate: string; note: string; stop?: boolean }, by: string): GtRes {
    if (!this.may(by, "decide")) return gtNo("not_allowed");
    const code = this.code(x.plate); if (!code) return gtNo("plate"); if (!x.note.trim()) return gtNo("reason_missing");
    if (this.watch.some((w) => w.code === code)) return gtNo("already_there");
    this.watch.push({ code, note: x.note.trim(), stop: !!x.stop, by }); return { ok: true };
  }

  // ---- what is inside
  /** Is this account or pass inside the site now? Read from its last passage there. */
  inside(who: string, site: string): boolean { const p = this.passed.filter((q) => q.who === who && q.site === site).at(-1); return p?.dir === "in"; }
  count(site: string): number { return this.passed.filter((p) => p.site === site && p.how !== "emergency").reduce((n, p) => n + (p.dir === "in" ? 1 : -1) * (1 + p.again), 0); }
  spacesLeft(site: string): number | null { const s = this.site(site); return s?.spaces === undefined ? null : Math.max(0, s.spaces - this.count(site)); }
  /** What the sign over a lane says. */
  sign(lane: string): "closed" | "go" | "full" | "pay" | "welcome" | "wait" {
    const l = this.lane(lane)!, h = this.here.get(lane);
    if (l.urgent) return "go"; if (!this.isOpen(lane)) return "closed"; if (this.held(lane)) return "go";
    if (h) return h.answer === "open" ? "go" : h.answer === "pay" ? "pay" : h.why === "full" ? "full" : "wait";
    return l.dir === "in" && this.spacesLeft(l.site) === 0 ? "full" : "welcome";
  }

  /** What the vehicle at a lane still has to pay, for the sign above it. */
  waitingAt(lane: string): number { return this.here.get(lane)?.due ?? 0; }

  // ---- a vehicle or a person at the lane
  isOpen(lane: string): boolean { const l = this.lane(lane); if (!l || l.turn) return false; const t = this.now(); return !(l.shut && t >= l.shut.from && t < l.shut.until); }
  /** Lanes that stay open for some time, once or every week, each with who said so and why. */
  holds: { id: string; lane: string; from: number; until: number | null; weekly: GtHours | null; note: string; by: string }[] = [];
  held(lane: string): boolean { const t = this.now(); return this.holds.some((h) => h.lane === lane && t >= h.from && (h.until === null || t < h.until) && (!h.weekly || gtInHours(h.weekly, t, this.offset))); }
  /** The parking price a car was shown when it came in: that of a special day, else the newest that had started. */
  parkingAt(site: string, came: number): GtParking {
    const s = this.site(site)!, day = gtLocal(came, this.offset)[0], x = s.special?.find((q) => (q.from === null || came >= q.from) && (q.until === null || came < q.until) && (!q.days.length || q.days.includes(day)));
    return x?.parking ?? s.prices?.filter((p) => p.from <= came).sort((a, b) => b.from - a.from)[0]?.parking ?? s.parking!;
  }
  /** The toll that counts at this moment. */
  tollAt(site: string, t: number): GtToll | undefined { const s = this.site(site); return s?.tolls?.filter((p) => p.from <= t).sort((a, b) => b.from - a.from)[0]?.toll ?? s?.toll; }
  /** What a group of people may do here (ts/src/gatesetlive.ts), when a site uses groups: why this account may not use this lane now, or null. */
  rights: ((account: string, lane: string) => string | null) | null = null;
  private findAccount(site: string, code: string, by: "plates" | "tags"): GtAccount | undefined { return this.accounts.find((a) => !a.closed && (a.site === null || a.site === site) && a[by].includes(code) && !(a.ends?.[code] !== undefined && a.ends[code]! <= this.now())); }
  arrive(lane: string, seen: GtSeen): GtAnswer | GtRes {
    const l = this.lane(lane); if (!l) return gtNo("no_lane");
    if (!this.isOpen(lane)) return gtNo("lane_closed");
    if (seen.grams !== undefined && !gtOk(seen.grams)) return gtNo("not_whole");
    const s = this.site(l.site)!, t = this.now(), can = (x: GtType): boolean => l.types.includes(x), flags: GtFlag[] = [], flag = (f: GtFlag): void => { if (!flags.includes(f)) flags.push(f); };
    const plate = can("plate") ? this.code(seen.plate) : null, tag = can("tag") ? this.code(seen.tag) : null;
    let who: string | null = null, how: GtAnswer["how"] = null, why: string | null = null, stay: GtStay | undefined, acc: GtAccount | undefined, pass: GtPass | undefined;
    const sure = (seen.sure ?? 100) >= GATE_RULES.plate.confident;
    // The lane's own order decides which way is tried first.
    for (const ty of l.types) {
      if (who) break;
      if (ty === "tag" && tag) { acc = this.findAccount(s.id, tag, "tags"); if (acc) { who = acc.id; how = "account"; } }
      if (ty === "plate" && plate) {
        acc = this.findAccount(s.id, plate, "plates"); pass = acc ? undefined : this.passes.find((p) => p.plate === plate && p.site === s.id && !this.passWhy(p, t, l.dir));
        if (acc) { who = acc.id; how = "account"; } else if (pass) { who = pass.id; how = "pass"; }
        else if (l.dir === "out" && (stay = this.stays.find((q) => q.plate === plate && q.left === null && q.site === s.id))) { who = stay.id; how = "ticket"; }
        else { const near = gtPlateNear(this.key, seen.plate!); if (this.accounts.some((a) => !a.closed && (a.site === null || a.site === s.id) && a.plates.some((c) => near.includes(c))) || this.passes.some((p) => p.site === s.id && p.plate && near.includes(p.plate) && !this.passWhy(p, t, l.dir))) flag("plate_unsure"); }
      }
      if (ty === "qr" && seen.qr) {
        const typed = /^\d{8}$/.test(seen.qr), same = typed ? this.passes.filter((q) => q.site === s.id && this.shortCode(q.id) === seen.qr) : [], live = same.find((q) => !this.passWhy(q, t, l.dir)) ?? same[0];
        const r = typed ? live ?? null : gtPassRead(this.key, seen.qr), p = r && this.passes.find((q) => q.id === r.id && q.from === r.from && q.until === r.until);
        if (!r || !p || p.site !== s.id) why = "pass_unknown"; else { const w = this.passWhy(p, t, l.dir); if (w) why = w; else { pass = p; who = p.id; how = "pass"; } if (w === "pass_used" && s.passback !== false) flag("passback"); }
      }
      if ((ty === "qr" || ty === "manual") && seen.ticket && !who) { stay = this.stays.find((q) => q.id === seen.ticket && q.site === s.id); if (!stay) why = "ticket_unknown"; else if (stay.left !== null) { why = "ticket_used"; stay = undefined; } else { who = stay.id; how = "ticket"; } }
    }
    if (plate && !sure && !(tag && acc)) flag("plate_unsure");
    if (acc && tag && acc.tags.includes(tag) && plate && acc.plates.length && !acc.plates.includes(plate)) flag("tag_plate_differ");
    if (acc && tag) { const last = this.passed.filter((p) => p.who === acc!.id && p.how === "account").at(-1), m = last && this.lane(last.lane)!; if (m && m.id !== l.id && m.site !== l.site && this.apart && gtTooFast(this.apart(m.site, l.site), t - last!.t)) flag("cloned_tag"); }
    if (who && how !== "ticket" && s.passback !== false && (s.kind === "private" || s.kind === "parking") && (l.dir === "in") === this.inside(who, s.id)) flag("passback");
    const w = plate && this.watch.find((x) => x.code === plate); if (w) flag("watch_list");
    const heavy = s.max_grams !== undefined && (seen.grams ?? 0) > s.max_grams; if (heavy) flag("overweight");
    if (seen.goods) flag("dangerous_goods");
    // The hours of the account and of the site.
    if (acc) { const day = Math.floor((t + this.offset) / DAY_S);
      if (acc.until !== null && t >= acc.until) why = "ended"; else if (acc.hours && !acc.hours.some((h) => gtInHours(h, t, this.offset))) why = "outside_hours";
      else if (acc.per_day !== null && l.dir === "in" && this.passed.filter((p) => p.who === acc!.id && p.dir === "in" && Math.floor((p.t + this.offset) / DAY_S) === day).length >= acc.per_day) why = "day_limit"; else why = this.rights?.(acc.id, lane) ?? why;
      if (why) { acc = undefined; who = null; how = null; } }
    if (acc && l.dir === "out" && this.leaving?.(acc.id)) why = "guard_says_wait";
    // The price.
    const looked = !seen.cls && (seen.camera || seen.sensor) ? gtSort(seen.camera ?? null, seen.sensor ?? null) : null, unsure = looked?.why && !acc?.cls ? looked.why : null;
    const cls = seen.cls ?? looked?.cls ?? acc?.cls ?? "car", trailer = seen.trailer ?? looked?.trailer ?? false; let price = 0, due = 0, metres: number | null = null, marked = false;
    if (s.kind === "parking" && l.dir === "out" && !(acc && acc.kind !== "prepaid") && !pass) {
      if (stay) { const o = this.owed(stay.id); price = o.price; due = o.due; } else if (acc?.kind === "prepaid") { stay = this.stays.find((q) => q.account === acc!.id && q.left === null); if (stay) { price = this.owed(stay.id).price; due = price; } }
      else if (seen.lost) { price = due = this.parkingAt(s.id, t).day_max; why = null; }
    } else if (s.kind === "toll" || (s.kind === "road" && l.dir === "out") || (s.kind === "zone" && l.dir === "in")) {
      if (s.kind === "road") { const from = who && this.passed.filter((p) => p.who === who && p.site === s.id).at(-1) || (plate && this.passed.filter((p) => p.who === `v${plate}` && p.site === s.id).at(-1)); if (from && from.dir === "in") metres = Math.abs(l.at_m - this.lane(from.lane)!.at_m); else if (s.missing_metres !== undefined) { metres = s.missing_metres; marked = true; } else why = "no_way_in"; }
      const v = who ?? (plate ? `v${plate}` : null), again = s.kind === "zone" && !gtZoneDue(s.zone!, v ? this.passed.filter((p) => p.who === v && p.site === s.id && p.price > 0).map((p) => p.t) : [], t, this.offset);
      if (!again && why !== "no_way_in" && unsure && acc?.kind !== "exempt") why = unsure;                       // a person says what it is: nobody is charged on a guess
      else if (!again && why !== "no_way_in" && Object.hasOwn(this.tollAt(s.id, t)!.classes, cls)) { const x = gtTollPrice({ ...this.tollAt(s.id, t)!, offset_s: this.offset }, { cls, t, metres: metres ?? 0, grams: seen.grams ?? 0, used_bp: seen.used_bp ?? this.usedBp(s.id), emission: seen.emission ?? "unknown", discount_bp: acc?.discount_bp ?? 0, exempt: acc?.kind === "exempt", trailer }); price = due = x.price; }
      else if (!again && why !== "no_way_in") why = "class_unknown";
    }
    if (!who && plate && (s.kind === "toll" || s.kind === "road" || s.kind === "zone")) who = `v${plate}`;
    if (acc?.kind === "exempt") { how = "exempt"; due = 0; }
    if (acc?.kind === "postpaid") due = 0;
    if (acc?.kind === "prepaid" && due) { const lim = s.offline_passages ?? GATE_RULES.offline.prepaid_limit_passages; if (!this.online && acc.unsent >= lim) why = "offline_limit"; else if (acc.balance >= due) due = 0; else why = "balance_low"; }
    // The answer: stop, look, pay or open.
    const priced = s.kind === "toll" || s.kind === "zone" || (s.kind === "road" && l.dir === "in");
    let answer: GtAnswer["answer"] = "open";
    if (w && w.stop) { answer = "stop"; why = "watch_list"; }
    else if (flags.length) answer = "check";
    else if (due > 0) { answer = "pay"; if (!this.takes(l).length) { answer = "check"; why ??= "no_way_to_pay"; } }
    else if (why && why !== "balance_low") answer = "check";
    else if (!who && s.kind === "private") { answer = "stop"; why = "not_known"; }
    else if (!who && s.kind === "parking") {
      if (l.dir === "out") { answer = "check"; why = "no_ticket"; }
      else if (s.hours && !s.hours.some((h) => gtInHours(h, t, this.offset))) { answer = "stop"; why = "closed_now"; }
      else if (this.spacesLeft(s.id) === 0) { answer = "stop"; why = "full"; }
      else how = "ticket";
    } else if (priced && !how) how = price > 0 ? "paid" : "ticket";
    if (answer !== "open" && this.held(lane)) { answer = "open"; how = "held"; due = 0; }                           // the barrier stands open: nobody is asked for anything, and what was seen stays written down
    const h: GtHere = { answer, flags, why, price, due, how, who, metres, marked, seen: { ...seen, ...(unsure ? {} : { cls, trailer }) }, plate, tag, stay: stay?.id ?? null, paid: 0, pay: null, t };
    this.here.set(lane, h); this.note("arrived", null, lane); if (flags.length) this.note("flagged", null, `${lane}:${flags.join("+")}`);
    return this.show(h);
  }
  /** The person at the lane says what kind of vehicle it is; the price is worked again before anything is paid. */
  setKind(lane: string, cls: string, trailer: boolean, by: string): GtAnswer | GtRes {
    const h = this.here.get(lane); if (!h) return gtNo("nobody"); if (!this.may(by, "booth") && !this.may(by, "remote")) return gtNo("not_allowed"); if (!(GATE_RULES.classes as readonly string[]).includes(cls)) return gtNo("class_unknown"); if (h.paid || h.pay) return gtNo("paid_already");
    this.sorted.push({ t: this.now(), lane, from: h.seen.cls ?? null, to: cls, by }); this.note("class_set", by, lane); return this.arrive(lane, { ...h.seen, cls, trailer });
  }
  private show(h: GtHere): GtAnswer { return { answer: h.answer, flags: [...h.flags], why: h.why, price: h.price, due: h.due, how: h.how, who: h.who, metres: h.metres, marked: h.marked }; }
  /** Straight-line metres between two sites, given by whoever knows them (LynkGate keeps no map of its own). */
  apart: ((a: string, b: string) => number) | null = null;
  /** LynkGuard's gate post, when it is there: why this vehicle should not leave yet, or null. LynkGate never keeps its own copy. */
  leaving: ((account: string) => string | null) | null = null;
  private usedBp(site: string): number { const s = this.site(site)!; return s.spaces ? Math.min(10_000, Math.floor(this.count(site) * 10_000 / s.spaces)) : 0; }
  private passWhy(p: GtPass, t: number, dir: "in" | "out"): string | null {
    if (p.cancelled) return "pass_cancelled";
    if (dir === "out") return this.inside(p.id, p.site) ? null : "pass_used";            // someone inside may always leave
    if (t < p.from - GATE_RULES.pass.early_s) return "pass_early"; if (t >= p.until) return "pass_ended"; if (p.weekly && !gtInHours(p.weekly, t, this.offset)) return "outside_hours";
    return p.entries !== null && p.used.length >= p.entries ? "pass_used" : null;
  }
  /** The ways to pay at a lane now. Cash is always one where a person or a machine takes money. */
  takes(l: GtLane): GtWay[] { const c = l.types.includes("manual"), out: GtWay[] = c ? ["cash"] : []; if (this.online) { if (l.types.includes("contactless")) out.push("contactless"); if (c || l.types.includes("contactless") || l.types.includes("qr")) out.push("mobile_money", "wallet"); } return out; }

  // ---- money
  /** What a stay costs now, what is paid, and what is still due. After paying there is time to reach the exit. */
  owed(stay: string): { price: number; paid: number; due: number } {
    const q = this.stays.find((x) => x.id === stay)!, s = this.site(q.site)!, t = q.left ?? this.now(), p = this.parkingAt(q.site, q.came), price = gtParkingPrice(p, q.came, t, q.given);
    const free = q.paid_t !== null && t <= q.paid_t + (s.exit_s ?? 0); const then = free ? gtParkingPrice(p, q.came, q.paid_t!, q.given) : price;
    return { price: then, paid: q.paid, due: Math.max(0, then - q.paid) };
  }
  /** A shop gives a customer some free time. Each shop once for a ticket. */
  give(stay: string, shop: string, seconds: number): GtRes {
    const q = this.stays.find((x) => x.id === stay); if (!q) return gtNo("ticket_unknown"); if (q.left !== null) return gtNo("ticket_used");
    if (!gtOk(seconds) || !seconds) return gtNo("not_whole"); if (q.given_by.includes(shop)) return gtNo("already");
    q.given += seconds; q.given_by.push(shop); return { ok: true, id: stay };
  }
  /** The shop takes it back while the car is still there and nothing was paid yet. */
  ungive(stay: string, shop: string, seconds: number): GtRes { const q = this.stays.find((x) => x.id === stay); if (!q || q.left !== null) return gtNo("ticket_used"); if (!q.given_by.includes(shop)) return gtNo("not_there"); if (q.paid) return gtNo("paid_already"); q.given = Math.max(0, q.given - seconds); q.given_by = q.given_by.filter((s) => s !== shop); return { ok: true, id: stay }; }
  openDrawer(site: string, who: string, float: number): GtRes {
    if (!this.may(who, "booth")) return gtNo("not_allowed"); if (!this.site(site)) return gtNo("no_site"); if (!gtOk(float)) return gtNo("not_whole");
    if (this.drawers.some((d) => d.who === who && d.closed === null)) return gtNo("already");
    const id = this.id("gd"); this.drawers.push({ id, who, site, opened: this.now(), float, counted: null, closed: null }); return { ok: true, id };
  }
  expected(drawer: string): number { const d = this.drawers.find((x) => x.id === drawer)!; return d.float + this.pays.filter((p) => p.way === "cash" && p.by === d.who && p.state === "paid" && p.t >= d.opened && (d.closed === null || p.t <= d.closed)).reduce((n, p) => n + p.amount, 0) - this.handed.filter((h) => h.by === d.who && h.t >= d.opened && (d.closed === null || h.t <= d.closed)).reduce((n, h) => n + h.amount, 0); }
  /** Cash given back: only from the drawer of the person who hands it over, and never more than is in it. */
  cashBack(amount: number, by: string): GtRes { const d = this.drawers.find((x) => x.who === by && x.closed === null); if (!d) return gtNo("no_drawer"); if (!gtOk(amount) || !amount) return gtNo("not_whole"); if (this.expected(d.id) < amount) return gtNo("not_enough"); this.handed.push({ by, t: this.now(), amount }); this.note("cash_back", by, d.id); return { ok: true, id: d.id }; }
  closeDrawer(drawer: string, counted: number, by: string): GtRes & { off?: number } {
    const d = this.drawers.find((x) => x.id === drawer); if (!d) return gtNo("no_drawer"); if (d.closed !== null) return gtNo("already");
    if (d.who !== by && !this.may(by, "manage")) return gtNo("not_allowed"); if (!gtOk(counted)) return gtNo("not_whole");
    d.counted = counted; d.closed = this.now(); this.note("cash_counted", by, drawer); return { ok: true, id: drawer, off: counted - this.expected(drawer) };
  }
  private take(ref: string, way: GtWay, amount: number, given: number, by: string): GtRes & { change?: number } {
    if (way === "cash") { if (!this.drawers.some((d) => d.who === by && d.closed === null)) return gtNo("no_drawer"); if (!gtOk(given) || given < amount) return gtNo("not_enough"); }
    else if (!this.online) return gtNo("needs_internet");
    const p: GtPay = { id: this.id("gm"), for: ref, way, amount, change: way === "cash" ? given - amount : 0, t: this.now(), by, state: way === "cash" ? "paid" : "waiting" };
    this.pays.push(p); if (p.state === "paid") this.note("paid", by, p.id); return { ok: true, id: p.id, change: p.change };
  }
  /** Pay at the lane. Cash counts at once; every other way waits for its provider. */
  payHere(lane: string, way: GtWay, by: string, given = 0): GtRes & { change?: number } {
    const h = this.here.get(lane), l = this.lane(lane); if (!h || !l) return gtNo("nobody");
    if (h.due <= 0) return gtNo("nothing_due"); if (!this.takes(l).includes(way)) return gtNo(this.online ? "way" : "needs_internet");
    if (h.pay && this.pays.find((p) => p.id === h.pay)!.state === "waiting") return gtNo("already");
    if (way === "cash" && !this.may(by, "booth")) return gtNo("not_allowed");
    const r = this.take(h.stay ?? lane, way, h.due, given, by); if (r.ok) { h.pay = r.id!; if (way === "cash") this.settleHere(lane, this.pays.at(-1)!); } return r;
  }
  /** Pay a parking ticket before walking to the car, at a kiosk or on a phone. */
  payStay(stay: string, way: GtWay, by: string, given = 0): GtRes & { change?: number } {
    const q = this.stays.find((x) => x.id === stay); if (!q || q.left !== null) return gtNo("ticket_unknown");
    const due = this.owed(stay).due; if (!due) return gtNo("nothing_due"); if (this.pays.some((p) => p.for === stay && p.state === "waiting")) return gtNo("already");
    const r = this.take(stay, way, due, given, by); if (r.ok && way === "cash") this.paidStay(stay, due); return r;
  }
  private paidStay(stay: string, amount: number): void { const q = this.stays.find((x) => x.id === stay)!; q.paid += amount; q.paid_t = this.now(); }
  private settleHere(lane: string, p: GtPay): void { const h = this.here.get(lane); if (!h || h.pay !== p.id) return; h.paid = p.amount; h.due = 0; if (h.stay) this.paidStay(h.stay, p.amount); if (!h.flags.length) { h.answer = "open"; h.why = null; } h.how = h.stay ? "ticket" : "paid"; }
  /** The provider's own answer, once. The same answer again changes nothing. */
  answered(pay: string, ok: boolean): GtRes {
    const p = this.pays.find((x) => x.id === pay); if (!p) return gtNo("no_payment"); if (p.state !== "waiting") return { ok: true, id: pay };
    p.state = ok ? "paid" : "failed"; if (!ok) return { ok: true, id: pay }; this.note("paid", null, pay);
    if (p.for.startsWith("ga")) { this.account(p.for)!.balance += p.amount; return { ok: true, id: pay }; }
    const lane = [...this.here].find(([, h]) => h.pay === pay)?.[0]; if (lane) this.settleHere(lane, p); else if (p.for.startsWith("gt")) this.paidStay(p.for, p.amount); return { ok: true, id: pay };
  }
  /** Pay a road charge billed by plate (ts/src/gateflowlive.ts LiveFreeFlow) at a kiosk or a booth: the bills it pays are named, and
   *  they are marked paid only once this payment is. One part of a plan is named "plan.part". */
  payBills(bills: readonly string[], amount: number, way: GtWay, by: string, given = 0): GtRes & { change?: number } {
    const ref = bills.join("+"); if (!bills.length || !(bills.every((b) => b.startsWith("gfb")) || (bills.length === 1 && /^gfp\d+\.\d+$/.test(ref))) || !gtOk(amount) || !amount) return gtNo("nothing_due");
    if (this.pays.some((p) => p.state !== "failed" && p.for.split("+").some((b) => bills.includes(b)))) return gtNo("already");
    return this.take(ref, way, amount, given, by);
  }
  /** Pay for something sold at the operator's desk (ts/src/gatedesklive.ts). */
  payFor(sale: string, way: GtWay, amount: number, by: string, given = 0): GtRes & { change?: number } { if (!sale.startsWith("gks") || !gtOk(amount) || !amount) return gtNo("nothing_due"); return this.take(sale, way, amount, given, by); }
  topUp(account: string, way: GtWay, amount: number, by: string, given = amount): GtRes & { change?: number } {
    const a = this.account(account); if (!a || a.kind !== "prepaid") return gtNo("no_account"); if (!gtOk(amount) || !amount) return gtNo("not_whole");
    const r = this.take(account, way, amount, given, by); if (r.ok && way === "cash") a.balance += amount; return r;
  }
  /** Accounts whose balance fell below what they asked to be warned at. */
  low(): string[] { return this.accounts.filter((a) => a.kind === "prepaid" && !a.closed && a.balance < a.low).map((a) => a.id); }

  // ---- opening
  /** Opens for a vehicle the answer lets through. When the answer is not open, a person says why, and is written down. */
  open(lane: string, by: string | null = null, reason = "", second: string | null = null): GtRes & { ticket?: string } {
    const l = this.lane(lane), h = this.here.get(lane); if (!l) return gtNo("no_lane"); if (!this.isOpen(lane)) return gtNo("lane_closed"); if (!h) return gtNo("nobody");
    let how = h.how;
    if (h.answer !== "open") {
      if (!by || !this.may(by, "booth")) return gtNo("not_allowed"); if (reason.trim().length < GATE_RULES.remote.reasons_min) return gtNo("reason_missing");
      if (h.answer === "stop" && !this.may(by, "decide")) return gtNo("needs_manager");
      if (this.site(l.site)!.second && (!second || second === by || !this.may(second, "remote"))) return gtNo("needs_second");
      if (h.due > 0 || !how) how = "person";
    }
    const dup = this.stays.some((q) => q.plate !== null && q.plate === h.plate && q.left === null && q.site === l.site);
    let stay: string | undefined; const s = this.site(l.site)!, acc = h.who?.startsWith("ga") ? this.account(h.who) : undefined;
    if (s.kind === "parking" && l.dir === "in" && !(h.who?.startsWith("gp")) && !(acc && acc.kind !== "prepaid")) { stay = this.id("gt"); this.stays.push({ id: stay, site: s.id, came: this.now(), lane, plate: dup ? null : h.plate, account: acc?.id ?? null, given: 0, given_by: [], paid: 0, paid_t: null, left: null, cls: h.seen.cls! }); }
    if (l.dir === "out") { const q = h.stay ? this.stays.find((x) => x.id === h.stay) : acc && this.stays.find((x) => x.account === acc.id && x.left === null && x.site === s.id); if (q) q.left = this.now(); }
    const pass = h.who?.startsWith("gp") ? this.passes.find((p) => p.id === h.who) : undefined; if (pass && l.dir === "in") pass.used.push(this.now());
    let paid = h.paid; if (acc?.kind === "prepaid" && h.price > 0 && h.due === 0 && !h.paid) { acc.balance -= h.price; paid = h.price; if (!this.online) acc.unsent++; }
    const id = this.id("gv"); this.passed.push({ id, lane, site: s.id, dir: l.dir, t: this.now(), how: how!, who: h.who ?? stay ?? null, flags: h.flags, price: h.price, paid, by, second, reason: reason.trim(), cls: h.seen.cls!, metres: h.metres, went: null, again: 0 });
    this.here.delete(lane); this.note("opened", by, id); return stay ? { ok: true, id, ticket: stay } : { ok: true, id };
  }
  /** Nobody comes through: the driver turned back. */
  turnBack(lane: string, by: string): GtRes { const h = this.here.get(lane); if (!h) return gtNo("nobody"); if (h.paid) return gtNo("paid_already"); if (h.pay && this.pays.find((p) => p.id === h.pay)!.state === "waiting") return gtNo("payment_waiting"); this.here.delete(lane); this.note("refused", by, lane); return { ok: true }; }
  /** Opened from the control room or an allowed phone, always with a reason, and with a second person where the site asks for one. */
  remote(lane: string, by: string, reason: string, second: string | null = null): GtRes {
    const l = this.lane(lane); if (!l) return gtNo("no_lane"); if (!this.may(by, "remote")) return gtNo("not_allowed"); if (!this.online) return gtNo("needs_internet"); if (!this.isOpen(lane)) return gtNo("lane_closed");
    if (reason.trim().length < GATE_RULES.remote.reasons_min) return gtNo("reason_missing");
    if (this.site(l.site)!.second && (!second || second === by || !this.may(second, "remote"))) return gtNo("needs_second");
    const h = this.here.get(lane), id = this.id("gv"); this.passed.push({ id, lane, site: l.site, dir: l.dir, t: this.now(), how: "remote", who: h?.who ?? null, flags: h?.flags ?? [], price: h?.price ?? 0, paid: h?.paid ?? 0, by, second, reason: reason.trim(), cls: h?.seen.cls ?? "car", metres: h?.metres ?? null, went: null, again: 0 });
    this.here.delete(lane); this.note("remote", by, id); return { ok: true, id };
  }
  /** Open my gate, from the phone of someone who may always come in: only their own site, in their hours, while the lane is open. */
  openOwn(account: string, lane: string): GtRes {
    const a = this.account(account), l = this.lane(lane), t = this.now(); if (!l) return gtNo("no_lane"); if (!a || a.closed || a.kind !== "allowed" || a.site !== l.site) return gtNo("not_yours");
    if (!this.online) return gtNo("needs_internet"); if (!this.isOpen(lane)) return gtNo("lane_closed"); if (this.site(l.site)!.kind !== "private") return gtNo("not_yours");
    if (a.until !== null && t >= a.until) return gtNo("ended"); if (a.hours && !a.hours.some((h) => gtInHours(h, t, this.offset))) return gtNo("outside_hours");
    const h = this.here.get(lane); if (h && h.who !== account) return gtNo("someone_there");                      // never opens for somebody else who is waiting there
    const id = this.id("gv"); this.passed.push({ id, lane, site: l.site, dir: l.dir, t, how: "account", who: account, flags: [], price: 0, paid: 0, by: null, second: null, reason: "", cls: h?.seen.cls ?? a.cls ?? "car", metres: null, went: null, again: 0 });
    this.here.delete(lane); this.note("opened", null, id); return { ok: true, id };
  }
  /** What the sensor past the barrier counted. More than one vehicle on one opening is flagged; nothing at all is shown as not used. */
  through(id: string, vehicles: number): GtRes {
    const p = this.passed.find((x) => x.id === id); if (!p) return gtNo("no_passage"); if (!gtOk(vehicles)) return gtNo("not_whole"); if (p.went !== null) return gtNo("already");
    p.went = vehicles; if (vehicles > 1) { p.again = vehicles - 1; if (!p.flags.includes("tailgate")) p.flags = [...p.flags, "tailgate"]; this.note("flagged", null, `${id}:tailgate`); }
    if (vehicles === 0) p.again = -1; this.note("passed", null, id); return { ok: true, id };
  }

  // ---- emergencies
  /** No PIN, no price, any lane, any state. Every use is written down. */
  urgent(lanes: readonly string[] | "all", kind: GtUrgent, by: string | null = null): string[] {
    const done: string[] = []; for (const l of this.lanes) { if (lanes !== "all" && !lanes.includes(l.id)) continue; l.turn = null; l.urgent = { kind, t: this.now() }; done.push(l.id); this.note("emergency", by, `${l.id}:${kind}`); } return done;
  }
  endUrgent(lane: string, by: string): GtRes { const l = this.lane(lane); if (!l?.urgent) return gtNo("nothing"); if (!this.may(by, "decide")) return gtNo("needs_manager"); l.urgent = null; this.note("emergency_ended", by, lane); return { ok: true }; }

  /** Sealed codes for the day when every device and the internet have failed. They are shown once; only fingerprints are kept. */
  glass: { digest: string; used: number | null }[] = [];
  told: { t: number; what: "glass_used"; ref: string }[] = [];
  makeGlass(count: number, by: string, random: (below: number) => number): GtRes & { codes?: string[] } {
    if (this.people.find((p) => p.id === by)?.role !== "owner") return gtNo("needs_owner"); if (!gtOk(count) || !count || count > GATE_RULES.glass.codes_max) return gtNo("too_many");
    const L = GATE_RULES.glass.letters, codes = Array.from({ length: count }, () => Array.from({ length: GATE_RULES.glass.length }, () => L[random(L.length)]).join(""));
    this.glass = codes.map((c) => ({ digest: this.code(`GLASS${c}`)!, used: null })); return { ok: true, codes };
  }
  useGlass(code: string, lane: string, reason: string): GtRes {
    const l = this.lane(lane); if (!l) return gtNo("no_lane"); if (reason.trim().length < GATE_RULES.remote.reasons_min) return gtNo("reason_missing");
    const d = this.code(`GLASS${code}`), g = this.glass.find((x) => x.digest === d); if (!g) return gtNo("code"); if (g.used !== null) return gtNo("already");
    g.used = this.now(); const id = this.id("gv"); this.passed.push({ id, lane, site: l.site, dir: l.dir, t: this.now(), how: "person", who: null, flags: [], price: 0, paid: 0, by: null, second: null, reason: reason.trim(), cls: "car", metres: null, went: null, again: 0 });
    this.told.push({ t: this.now(), what: "glass_used", ref: lane }); this.note("glass_used", null, lane); return { ok: true, id };
  }

  // ---- closing and turning a lane
  shut(lane: string, from: number, until: number, note: string, by: string): GtRes {
    const l = this.lane(lane); if (!l) return gtNo("no_lane"); if (!this.may(by, "remote")) return gtNo("not_allowed"); if (!gtOk(from) || !gtOk(until) || until <= from) return gtNo("times"); if (!note.trim()) return gtNo("reason_missing");
    l.shut = { from, until, note: note.trim() }; this.note("lane_closed", by, lane); return { ok: true };
  }
  /** Opens a closed lane before its time. A lane that is being turned stays closed. */
  openAgain(lane: string, by: string): GtRes { const l = this.lane(lane); if (!l) return gtNo("no_lane"); if (!this.may(by, "remote")) return gtNo("not_allowed"); if (!l.shut) return gtNo("nothing"); l.shut = null; this.note("lane_opened", by, lane); return { ok: true }; }
  /** Another open lane of the same site in the same direction, for the sign at a closed one. */
  other(lane: string): string | null { const l = this.lane(lane)!; return this.lanes.find((x) => x.id !== lane && x.site === l.site && x.dir === l.dir && x.people === l.people && this.isOpen(x.id))?.id ?? null; }
  /** Step 1: the lane closes. From here it stays closed until every step is done. */
  turnLane(lane: string, by: string): GtRes {
    const l = this.lane(lane); if (!l) return gtNo("no_lane"); if (!l.turns) return gtNo("does_not_turn"); if (!this.may(by, "remote")) return gtNo("not_allowed"); if (l.turn) return gtNo("already"); if (l.urgent) return gtNo("emergency"); if (this.here.has(lane)) return gtNo("somebody");
    if (this.passed.some((p) => p.lane === lane && p.went === null && p.how !== "emergency")) return gtNo("still_passing");
    l.turn = { step: "closed", to: l.dir === "in" ? "out" : "in", by, t: this.now(), second: null }; this.note("lane_closed", by, lane); return { ok: true };
  }
  /** Step 2: the camera and the sensors must both say empty. One of them is never enough. */
  turnEmpty(lane: string, camera: boolean, sensors: boolean): GtRes { const x = this.lane(lane)?.turn; if (!x || x.step !== "closed") return gtNo("order"); if (!camera || !sensors) return gtNo("not_empty"); x.step = "empty"; x.t = this.now(); return { ok: true }; }
  /** Step 3: a second person confirms, soon after the lane was seen empty. */
  turnConfirm(lane: string, by: string): GtRes {
    const x = this.lane(lane)?.turn; if (!x || x.step !== "empty") return gtNo("order"); if (!this.may(by, "remote")) return gtNo("not_allowed"); if (by === x.by) return gtNo("needs_second");
    if (this.now() - x.t > GATE_RULES.reversible.confirm_s) { x.step = "closed"; return gtNo("look_again"); } x.step = "confirmed"; x.second = by; return { ok: true };
  }
  /** Steps 4 and 5: the lights change, and only then the lane opens the other way. If the lights fail, it stays closed. */
  turnDone(lane: string, lights: boolean): GtRes { const l = this.lane(lane), x = l?.turn; if (!l || !x || x.step !== "confirmed") return gtNo("order"); if (!lights) return gtNo("lights"); l.dir = x.to; l.turn = null; this.note("lane_turned", x.second, lane); return { ok: true }; }

  /** Gives the turning up before the lights have changed: the lane opens again the way it was. */
  turnStop(lane: string, by: string): GtRes { const l = this.lane(lane); if (!l?.turn) return gtNo("nothing"); if (!this.may(by, "remote")) return gtNo("not_allowed"); l.turn = null; this.note("lane_opened", by, lane); return { ok: true }; }

  // ---- disputes and checking the income
  dispute(passed: string, by: string, text: string): GtRes {
    const p = this.passed.find((x) => x.id === passed); if (!p) return gtNo("no_passage"); if (!text.trim()) return gtNo("reason_missing"); if (!p.price) return gtNo("nothing_due");
    if (this.disputes.some((d) => d.passed === passed)) return gtNo("already"); if (this.now() - p.t > GATE_RULES.dispute.days * DAY_S) return gtNo("too_late");
    const id = this.id("gx"); this.disputes.push({ id, passed, by, t: this.now(), text: text.trim(), state: "open", decided: null, reason: "", back: 0 }); this.note("disputed", null, id); return { ok: true, id };
  }
  /** The operator decides, never the person who opened the gate that time. What is given back goes to the balance or by the provider. */
  settle(id: string, right: boolean, reason: string, by: string): GtRes {
    const d = this.disputes.find((x) => x.id === id); if (!d) return gtNo("no_dispute"); if (d.state !== "open") return gtNo("already"); if (!this.may(by, "decide")) return gtNo("needs_manager"); if (!reason.trim()) return gtNo("reason_missing");
    const p = this.passed.find((x) => x.id === d.passed)!; if (p.by === by) return gtNo("needs_second");
    d.state = right ? "upheld" : "refused"; d.decided = by; d.reason = reason.trim(); if (right) { d.back = p.paid; const a = p.who?.startsWith("ga") ? this.account(p.who) : undefined; if (a?.kind === "prepaid") a.balance += p.paid; } this.note("settled", by, id); return { ok: true, id };
  }
  /** Every opening against a pass, an account or a payment. What nothing explains is listed for the manager with who opened and why. */
  income(site: string, from: number, until: number, by: string): GtRes & { openings?: number; by_how?: Record<string, number>; charged?: number; taken?: number; to_bill?: number; given_back?: number; unmatched?: GtPassed[] } {
    if (!this.may(by, "money")) return gtNo("not_allowed");
    const rows = this.passed.filter((p) => p.site === site && p.t >= from && p.t < until), by_how: Record<string, number> = {}; for (const p of rows) by_how[p.how] = (by_how[p.how] ?? 0) + 1;
    const post = (p: GtPassed): boolean => !!p.who?.startsWith("ga") && this.account(p.who)?.kind === "postpaid", ref = new Set([...this.stays.filter((q) => q.site === site).map((q) => q.id)]);
    const early = this.pays.filter((p) => p.state === "paid" && ref.has(p.for) && (this.paidAt(p.id) ?? p.t) >= from && (this.paidAt(p.id) ?? p.t) < until).reduce((n, p) => n + p.amount, 0);
    return { ok: true, openings: rows.length, by_how, charged: rows.reduce((n, p) => n + p.price, 0), to_bill: rows.filter((p) => post(p) && p.how === "account").reduce((n, p) => n + p.price, 0),
      taken: early + rows.filter((p) => p.how !== "ticket" || !ref.has(p.who ?? "")).reduce((n, p) => n + p.paid, 0), given_back: this.disputes.filter((d) => d.back && rows.some((p) => p.id === d.passed)).reduce((n, d) => n + d.back, 0),
      unmatched: rows.filter((p) => p.how === "person" || p.how === "remote") };
  }
  /** When a payment counted: cash at once, anything else on the day its provider said so. */
  paidAt(pay: string): number | null { return this.log.find((l) => l.what === "paid" && l.ref === pay)?.t ?? null; }
  /** What settled wrong charges gave back in a time, by the day it was decided. */
  settledBack(site: string, from: number, until: number): number { return this.log.filter((l) => l.what === "settled" && l.t >= from && l.t < until).reduce((n, l) => { const d = this.disputes.find((x) => x.id === l.ref)!; return this.passed.find((p) => p.id === d.passed)!.site === site ? n + d.back : n; }, 0); }
  /** The month's bill of an account that pays later: one line a passage, adding up to the total. */
  bill(account: string, from: number, until: number): { lines: { id: string; t: number; lane: string; price: number }[]; total: number } {
    const lines = this.passed.filter((p) => p.who === account && p.how === "account" && p.price > 0 && p.t >= from && p.t < until && !this.disputes.some((d) => d.passed === p.id && d.state === "upheld")).map((p) => ({ id: p.id, t: p.t, lane: p.lane, price: p.price }));
    return { lines, total: lines.reduce((n, l) => n + l.price, 0) };
  }
  /** Income shared between the landlord, the operator and anyone else, adding up exactly. */
  share(total: number, parts: readonly { who: string; bp: number }[]): { who: string; amount: number }[] { const a = gtSplit(total, parts.map((p) => p.bp)); return parts.map((p, i) => ({ who: p.who, amount: a[i]! })); }
  /** The internet is back: the accounts' balances are checked and the offline count starts again. */
  sent(): number { if (!this.online) return 0; const n = this.accounts.reduce((k, a) => k + a.unsent, 0); for (const a of this.accounts) a.unsent = 0; return n; }
}
