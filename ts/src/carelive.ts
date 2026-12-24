/** LynkStock's engineering changes and maintenance (enterprise step 11, Johnny's STK-02; MFG-003 and EAM-001; rules in
 *  catalog/supply.v1.json changes and care). A change prepares a new revision of a released bill of materials, shows what it touches,
 *  is approved by someone else and comes into force on its day. Equipment has plans by days and meter, and work orders with spares,
 *  labour and downtime whose cost goes to the books once and is linked to LynkAcc's asset. */
import { SUPPLY } from "./supply.generated.js";
import { mulDiv } from "./books.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveMaking, MkBom, MkComp, MkStep } from "./makinglive.js";

const SN_CH = SUPPLY.changes, SN_CR = SUPPLY.care;
export interface CrRes { ok: boolean; why?: string; id?: string; value?: number }
export type ChState = (typeof SN_CH.states)[number];
export interface ChImpact { orders: string[]; dropped: { sku: string; qty: number; value: number }[]; before: number | null; after: number | null }
export interface EngChange { no: string; product: string; from: string; bom: string; reason: (typeof SN_CH.reasons)[number]; note: string; day: string; by: string; state: ChState; impact: ChImpact | null; decidedBy: string; why: string }
const crDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

export class LiveChanges {
  changes: EngChange[] = []; /** The days each revision was in force. */ inForce: { bom: string; product: string; from: string; to: string }[] = []; private n = 0;
  constructor(public making: LiveMaking, public today: () => string) {}
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.making.people.find((p) => p.id === who)?.role ?? ""); }
  change = (no: string): EngChange | undefined => this.changes.find((c) => c.no === no);
  prepare(o: { product: string; comps: MkComp[]; steps: MkStep[]; reason: EngChange["reason"]; note: string; day: string }, by: string): CrRes {
    const now = this.making.bomOf(o.product); if (!this.may(by, SN_CH.prepare)) return { ok: false, why: "fa_why_role" };
    if (!now) return { ok: false, why: "mk_why_no_cost" }; if (!(SN_CH.reasons as readonly string[]).includes(o.reason) || !o.note.trim()) return { ok: false, why: "ct_why_reason" };
    if (!crDay(o.day) || o.day < this.today()) return { ok: false, why: "fa_why_date" };
    if (this.changes.some((c) => c.product === o.product && ["draft", "in_review", "approved"].includes(c.state))) return { ok: false, why: "sn_why_change_open" };
    const r = this.making.addBom({ product: o.product, lot: now.lot, comps: o.comps, steps: o.steps, overheadBp: now.overheadBp, checks: now.checks }, by); if (!r.ok) return r;
    const no = `ECO-${1000 + ++this.n}`; this.changes.push({ no, product: o.product, from: now.id, bom: r.id!, reason: o.reason, note: o.note.trim(), day: o.day, by, state: "draft", impact: null, decidedBy: "", why: "" }); return { ok: true, id: no };
  }
  /** What the change touches today: open orders that keep the old revision, stock of the parts it drops, and one unit's cost either way. */
  look(c: EngChange): ChImpact {
    const M = this.making, a = M.bom(c.from)!, b = M.bom(c.bom)!, gone = a.comps.filter((x) => !b.comps.some((y) => y.sku === x.sku)).map((x) => x.sku);
    return { orders: M.orders.filter((o) => o.product === c.product && ["planned", "released"].includes(o.state)).map((o) => o.no), dropped: gone.map((sku) => { const l = M.stock.stockList().filter((s) => s.sku === sku); return { sku, qty: l.reduce((n, s) => n + s.onHand, 0), value: l.reduce((n, s) => n + s.value, 0) }; }), before: this.unit(a), after: this.unit(b) };
  }
  private unit(b: MkBom): number | null {
    let sum = 0, mat = 0; for (const c of b.comps) { const rate = this.making.standard(c.sku)?.unit ?? this.making.prices.find((p) => p.sku === c.sku)?.price; if (rate === undefined) return null; mat += mulDiv(mulDiv(c.qty, 10000 + c.lossBp, 10000), rate, 1000); }
    for (const s of b.steps) sum += mulDiv(s.setup + s.run, this.making.centre(s.centre)?.rate ?? 0, 1000); return mulDiv(sum + mat + mulDiv(mat, b.overheadBp, 10000), 1000, b.lot);
  }
  submit(no: string, by: string): CrRes { const c = this.change(no); if (!c || c.state !== "draft") return { ok: false, why: "acl_why_state" }; if (!this.may(by, SN_CH.prepare)) return { ok: false, why: "fa_why_role" }; c.impact = this.look(c); c.state = "in_review"; return { ok: true, id: no }; }
  decide(no: string, yes: boolean, who: string, why = ""): CrRes {
    const c = this.change(no); if (!c || c.state !== "in_review") return { ok: false, why: "acl_why_state" }; if (who === c.by) return { ok: false, why: "acl_why_own" };
    if (!this.may(who, SN_CH.approve)) return { ok: false, why: "so_why_role" }; if (!yes && !why.trim()) return { ok: false, why: "ct_why_reason" };
    if (yes && JSON.stringify(this.look(c)) !== JSON.stringify(c.impact)) { c.impact = this.look(c); return { ok: false, why: "sn_why_moved" }; }   // what it touches has changed: read it again first
    c.decidedBy = who; c.why = why.trim(); c.state = yes ? "approved" : "rejected"; if (!yes) this.making.bom(c.bom)!.state = "replaced"; this.tick(); return { ok: true, id: no };
  }
  /** Approved changes whose day has come take over; each revision keeps its days. */
  tick(): string[] {
    const done: string[] = [];
    for (const c of this.changes.filter((x) => x.state === "approved" && x.day <= this.today())) {
      const r = this.making.releaseBom(c.bom, c.decidedBy); if (!r.ok) continue; c.state = "in_force"; done.push(c.no);
      const old = this.inForce.find((x) => x.product === c.product && !x.to); if (old) old.to = c.day; else this.inForce.push({ bom: c.from, product: c.product, from: "", to: c.day }); this.inForce.push({ bom: c.bom, product: c.product, from: c.day, to: "" });
    }
    return done;
  }
  /** The revision in force on a day, a change approved for that day included. */
  bomOn(product: string, day: string): MkBom | undefined {
    const next = this.changes.find((c) => c.product === product && c.state === "approved" && c.day <= day); if (next) return this.making.bom(next.bom);
    const was = this.inForce.find((x) => x.product === product && x.from <= day && (!x.to || day < x.to)); return was ? this.making.bom(was.bom) : this.making.bomOf(product);
  }
  /** One level of materials for a quantity started on a day (for the plan). */
  parts = (product: string, qty: number, day: string): { sku: string; qty: number }[] | null => { const b = this.bomOn(product, day); return b ? b.comps.map((c) => ({ sku: c.sku, qty: mulDiv(mulDiv(c.qty, 10000 + c.lossBp, 10000), qty, b.lot) })) : null; };
}

// ---- equipment and maintenance (EAM-001) -------------------------------------------------------------------------------------------------
export type CareKind = (typeof SN_CR.kinds)[number];
export interface Equipment { code: string; name: string; asset: string; place: string; meter: string; reading: number; readDay: string; downSince: string }
export interface CarePlan { id: string; equipment: string; name: string; kind: CareKind; days: number; units: number; lastDay: string; lastRead: number; spares: { sku: string; qty: number }[]; steps: string[] }
export interface WorkOrder { no: string; equipment: string; plan: string; kind: CareKind; priority: (typeof SN_CR.priorities)[number]; what: string; by: string; day: string; state: (typeof SN_CR.states)[number]; decidedBy: string; spares: { n: number; sku: string; qty: number; cost: number; by: string }[]; labour: { n: number; who: string; minutes: number; rate: number; amount: number }[]; down: number; doneBy: string; found: string; closedBy: string; cost: number }
/** LynkAcc's books and asset register, handed in. */
export interface CareDoors { post(o: { kind: "spares" | "labour"; date: string; ref: string; amount: number; by: string }): { ok: boolean; why?: string | null }; link?(o: { asset: string; date: string; kind: CareKind; ref: string; cost: number; next: string; note: string }, by: string): CrRes; asset?(code: string): boolean }
const crMin = (t: string): number | null => (/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(t) && crDay(t.slice(0, 10)) ? Date.parse(`${t}:00Z`) / 6e4 : null);

export class LiveCare {
  equipment: Equipment[] = []; plans: CarePlan[] = []; orders: WorkOrder[] = []; stops: { equipment: string; from: string; to: string; minutes: number; order: string }[] = []; private n: Record<string, number> = {};
  constructor(public people: readonly { id: string; role: string }[], public stock: LiveStock, public doors: CareDoors | null, public today: () => string) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.role(who)); }
  private no(s: string): string { this.n[s] = (this.n[s] ?? 1000) + 1; return `${s}-${this.n[s]}`; }
  eq = (code: string): Equipment | undefined => this.equipment.find((e) => e.code === code); order = (no: string): WorkOrder | undefined => this.orders.find((o) => o.no === no);
  add(o: { code: string; name: string; asset?: string; place: string; meter?: string; reading?: number }, by: string): CrRes {
    if (!this.may(by, SN_CR.approve)) return { ok: false, why: "so_why_role" }; if (!/^[A-Z0-9-]{2,12}$/.test(o.code)) return { ok: false, why: "wh_why_code" }; if (this.eq(o.code)) return { ok: false, why: "wh_why_twice" };
    if (!o.name.trim()) return { ok: false, why: "crl_why_name" }; if (o.asset && this.doors?.asset && !this.doors.asset(o.asset)) return { ok: false, why: "fa_why_state" };
    this.equipment.push({ code: o.code, name: o.name.trim(), asset: o.asset ?? "", place: o.place.trim(), meter: (o.meter ?? "").trim(), reading: o.reading ?? 0, readDay: this.today(), downSince: "" }); return { ok: true, id: o.code };
  }
  read(code: string, reading: number, by: string): CrRes { const e = this.eq(code); if (!e || !e.meter) return { ok: false, why: "sn_why_meter" }; if (!this.may(by, SN_CR.work)) return { ok: false, why: "fa_why_role" }; if (!Number.isInteger(reading) || reading < e.reading) return { ok: false, why: "sn_why_meter" }; e.reading = reading; e.readDay = this.today(); return { ok: true, value: reading }; }
  addPlan(o: { equipment: string; name: string; kind: CareKind; days?: number; units?: number; lastDay: string; lastRead?: number; spares?: { sku: string; qty: number }[]; steps?: string[] }, by: string): CrRes {
    const e = this.eq(o.equipment), days = o.days ?? 0, units = o.units ?? 0, sp = o.spares ?? []; if (!this.may(by, SN_CR.approve)) return { ok: false, why: "so_why_role" }; if (!e || !o.name.trim()) return { ok: false, why: "crl_why_name" };
    if (!(SN_CR.kinds as readonly string[]).includes(o.kind)) return { ok: false, why: "fa_why_kind" }; if (![days, units].every((x) => Number.isInteger(x) && x >= 0) || !(days + units) || (units && !e.meter) || !crDay(o.lastDay)) return { ok: false, why: "sn_why_every" };
    if (sp.some((s) => !this.stock.item(s.sku) || !Number.isInteger(s.qty) || s.qty <= 0)) return { ok: false, why: "st_why_sku" };
    const id = this.no("PLN"); this.plans.push({ id, equipment: o.equipment, name: o.name.trim(), kind: o.kind, days, units, lastDay: o.lastDay, lastRead: o.lastRead ?? 0, spares: sp, steps: o.steps ?? [] }); return { ok: true, id };
  }
  private nextDay = (p: CarePlan): string => (p.days ? new Date(Date.parse(`${p.lastDay}T00:00:00Z`) + p.days * 864e5).toISOString().slice(0, 10) : "");
  /** Plans due by a day, by the calendar or the meter, whichever comes first, with no work order open for them. */
  due(day = this.today()): { plan: CarePlan; day: string; over: number; by: "days" | "meter" }[] {
    return this.plans.filter((p) => !this.orders.some((o) => o.plan === p.id && ["asked", "approved", "done"].includes(o.state))).flatMap((p): { plan: CarePlan; day: string; over: number; by: "days" | "meter" }[] => { const e = this.eq(p.equipment)!, d = this.nextDay(p), over = p.units ? e.reading - p.lastRead - p.units : -1; return over >= 0 ? [{ plan: p, day: d, over, by: "meter" as const }] : d && d <= day ? [{ plan: p, day: d, over: 0, by: "days" as const }] : []; });
  }
  ask(o: { equipment: string; what: string; kind: CareKind; priority?: WorkOrder["priority"]; plan?: string }, by: string): CrRes {
    if (!this.may(by, SN_CR.work)) return { ok: false, why: "fa_why_role" }; if (!this.eq(o.equipment) || !o.what.trim()) return { ok: false, why: "crl_why_name" }; if (!(SN_CR.kinds as readonly string[]).includes(o.kind)) return { ok: false, why: "fa_why_kind" };
    if (o.plan && this.orders.some((x) => x.plan === o.plan && ["asked", "approved", "done"].includes(x.state))) return { ok: false, why: "acl_why_twice" };
    const no = this.no("WO"); this.orders.push({ no, equipment: o.equipment, plan: o.plan ?? "", kind: o.kind, priority: o.priority ?? "normal", what: o.what.trim(), by, day: this.today(), state: "asked", decidedBy: "", spares: [], labour: [], down: 0, doneBy: "", found: "", closedBy: "", cost: 0 }); return { ok: true, id: no };
  }
  /** A work order for every plan that is due. */
  askDue(by: string): CrRes { let n = 0; for (const d of this.due()) if (this.ask({ equipment: d.plan.equipment, what: d.plan.name, kind: d.plan.kind, plan: d.plan.id }, by).ok) n++; return { ok: true, value: n }; }
  decide(no: string, yes: boolean, who: string, why = ""): CrRes { const o = this.order(no); if (!o || o.state !== "asked") return { ok: false, why: "acl_why_state" }; if (who === o.by) return { ok: false, why: "acl_why_own" }; if (!this.may(who, SN_CR.approve)) return { ok: false, why: "so_why_role" }; if (!yes && !why.trim()) return { ok: false, why: "ct_why_reason" }; o.state = yes ? "approved" : "rejected"; o.decidedBy = who; if (why.trim()) o.found = why.trim(); return { ok: true, id: no }; }
  private open(no: string, by: string): WorkOrder | string { const o = this.order(no); return !o || o.state !== "approved" ? "acl_why_state" : !this.may(by, SN_CR.work) ? "fa_why_role" : o; }
  /** Spares leave stock at their cost, never more than is free. */
  spare(no: string, o: { sku: string; qty: number; wh: string; lot?: string }, by: string): CrRes {
    const w = this.open(no, by); if (typeof w === "string") return { ok: false, why: w }; const n = w.spares.length + 1, ref = `${no}/S${n}`, r = this.stock.toProduction({ ...o, ref, day: this.today(), kind: "maintenance" }); if (!r.ok) return { ok: false, why: r.why ?? "st_why_qty" };
    const cost = r.cost ?? 0; w.spares.push({ n, sku: o.sku, qty: o.qty, cost, by }); w.cost += cost; const p = cost ? this.doors?.post({ kind: "spares", date: this.today(), ref, amount: cost, by }) : null; return p && !p.ok ? { ok: false, why: p.why ?? "acl_why_state" } : { ok: true, value: cost };
  }
  labour(no: string, o: { who: string; minutes: number; rate: number }, by: string): CrRes {
    const w = this.open(no, by); if (typeof w === "string") return { ok: false, why: w }; if (!this.role(o.who) || !Number.isInteger(o.minutes) || o.minutes <= 0 || o.minutes > 1440 || !Number.isInteger(o.rate) || o.rate <= 0) return { ok: false, why: "sn_why_time" };
    const n = w.labour.length + 1, amount = mulDiv(o.minutes, o.rate, 60); w.labour.push({ n, ...o, amount }); w.cost += amount; const p = this.doors?.post({ kind: "labour", date: this.today(), ref: `${no}/L${n}`, amount, by }); return p && !p.ok ? { ok: false, why: p.why ?? "acl_why_state" } : { ok: true, value: amount };
  }
  stopped(code: string, at: string, by: string): CrRes { const e = this.eq(code); if (!e || e.downSince) return { ok: false, why: "acl_why_state" }; if (!this.may(by, SN_CR.work)) return { ok: false, why: "fa_why_role" }; if (crMin(at) === null) return { ok: false, why: "fa_why_date" }; e.downSince = at; return { ok: true }; }
  runs(code: string, at: string, order: string, by: string): CrRes {
    const e = this.eq(code), a = e ? crMin(e.downSince) : null, b = crMin(at), w = this.order(order); if (!e || a === null) return { ok: false, why: "acl_why_state" }; if (!this.may(by, SN_CR.work)) return { ok: false, why: "fa_why_role" }; if (b === null || b <= a) return { ok: false, why: "fa_why_date" };
    this.stops.push({ equipment: code, from: e.downSince, to: at, minutes: b - a, order }); e.downSince = ""; if (w) w.down += b - a; return { ok: true, value: b - a };
  }
  finish(no: string, found: string, by: string): CrRes { const w = this.open(no, by); if (typeof w === "string") return { ok: false, why: w }; if (!found.trim()) return { ok: false, why: "sn_why_found" }; if (this.eq(w.equipment)!.downSince) return { ok: false, why: "sn_why_down" }; w.state = "done"; w.doneBy = by; w.found = found.trim(); return { ok: true, id: no }; }
  /** Someone who did none of the work closes it: the plan starts again and the whole cost is linked to the asset. */
  close(no: string, who: string): CrRes {
    const w = this.order(no); if (!w || w.state !== "done") return { ok: false, why: "acl_why_state" }; if (who === w.doneBy || w.labour.some((l) => l.who === who)) return { ok: false, why: "acl_why_own" }; if (!this.may(who, SN_CR.approve)) return { ok: false, why: "so_why_role" };
    const e = this.eq(w.equipment)!, p = this.plans.find((x) => x.id === w.plan); if (p) { p.lastDay = this.today(); p.lastRead = e.reading; }
    if (e.asset && this.doors?.link) { const r = this.doors.link({ asset: e.asset, date: this.today(), kind: w.kind, ref: no, cost: w.cost, next: p ? this.nextDay(p) : "", note: w.found }, who); if (!r.ok) return r; }
    w.state = "closed"; w.closedBy = who; return { ok: true, id: no, value: w.cost };
  }
  /** One machine's record between two days: stops, minutes down, repairs, cost, and hours it ran between stops. */
  record(code: string, from: string, to: string): { stops: number; down: number; repairs: number; cost: number; between: number | null } {
    const s = this.stops.filter((x) => x.equipment === code && x.from.slice(0, 10) >= from && x.from.slice(0, 10) <= to), w = this.orders.filter((o) => o.equipment === code && o.day >= from && o.day <= to && o.state === "closed"), down = s.reduce((n, x) => n + x.minutes, 0), all = ((Date.parse(to) - Date.parse(from)) / 864e5 + 1) * 1440;
    return { stops: s.length, down, repairs: w.filter((o) => o.kind === "repair").length, cost: w.reduce((n, o) => n + o.cost, 0), between: s.length ? Math.round((all - down) / s.length / 60) : null };
  }
}
