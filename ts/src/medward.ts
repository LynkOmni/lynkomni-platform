/** The ward (MED, section 121.12, task MED-13 on the screen): beds that are free, taken, to clean or closed; the medicine round with the
 *  wristband read before every dose; signs that are due; danger that calls until somebody goes, and stays until it is done; a shift that ends only when the next
 *  nurse has taken over; and leaving with everything ready. Rules in catalog/health.v1.json "ward"; the times are the clinical lead's own and
 *  handed in. It writes through LiveMed, and a planned medicine is an ordinary prescription, so the pharmacy sees it and stops it the same way. */
import { alertMay, alertState } from "./alerts.js";
import type { AlertDo, AlertState, AlertStep } from "./alerts.js";
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedColour, MedOp, MedR, MedRx } from "./medcare.js";

const WD = HEALTH_REG.ward, wdNo = (why: string): { ok: false; why: string } => ({ ok: false, why }), WDAY = 1440;
export type MedFlag = (typeof WD.flags)[number];
export type MedMissedWhy = (typeof WD.missed_whys)[number];
export type MedLeaveStep = (typeof WD.leave_steps)[number];
export type MedBedState = (typeof WD.bed_states)[number];
/** Handed in by the clinical lead: how early and how late a dose may be, and the start of the day a time belongs to. */
export interface MedWardRule { early: number; late: number; midnight: (at: number) => number }
export interface MedBed { bed: string; room: string; state: MedBedState; p: string | null; why: string | null }
export interface MedPlan { id: string; rx: MedRx; dose: string; times: number[]; from: number; days: number; gap: number }
export interface MedDose { plan: MedPlan; p: string; bed: string; due: number; state: "soon" | "now" | "late" | "given" | "missed"; at: number | null; by: string | null; why: string | null }
export interface MedHand { id: string; p: string; from: string; to: string; note: string; at: number }

export class LiveWard {
  constructor(readonly M: LiveMed, private readonly all: readonly { id: string; room: string }[], private readonly rule: MedWardRule) {}

  // ---- beds
  beds(): MedBed[] {
    const m = new Map(this.all.map((b) => [b.id, { bed: b.id, room: b.room, state: "free" as MedBedState, p: null as string | null, why: null as string | null }])), at = new Map<string, string>();
    for (const o of this.M.log.all()) {
      const p = this.M.id(o.p);
      if (o.kind === "admitted" || o.kind === "moved" || o.kind === "discharged") { const old = at.get(p), b = old === undefined ? undefined : m.get(old); if (b) { b.p = null; b.state = "to_clean"; } at.delete(p); }
      if (o.kind === "admitted" || o.kind === "moved") { const b = m.get(String(o.d.bed)); if (b) { b.p = p; b.state = "taken"; at.set(p, b.bed); } }
      const b = m.get(String(o.d.bed)); if (!b || b.p) continue;
      if (o.kind === "bed_clean" && b.state === "to_clean") b.state = "free";
      if (o.kind === "bed_closed") { b.state = "closed"; b.why = String(o.d.why); }
      if (o.kind === "bed_open" && b.state === "closed") { b.state = "to_clean"; b.why = null; }
    }
    return [...m.values()];
  }
  private bed(id: string): MedBed | undefined { return this.beds().find((b) => b.bed === id); }
  bedOf(p: string): string | null { return this.beds().find((b) => b.p === this.M.id(p))?.bed ?? null; }
  private free(id: string): MedR { const b = this.bed(id); return !b ? wdNo("unknown") : b.state === "free" ? { ok: true } : wdNo(b.state === "taken" ? "bed_taken" : b.state); }
  /** Whoever brings a patient in is the one responsible until somebody takes over. */
  admit(by: string, p: string, bed: string): MedR { const f = this.free(bed); return f.ok ? this.M.admit(by, p, bed) : f; }
  move(by: string, p: string, bed: string): MedR { const f = this.free(bed); return f.ok ? this.M.move(by, p, bed) : f; }
  cleaned(by: string, bed: string): MedR { if (!this.M.can(by, "clean")) return wdNo("role"); if (this.bed(bed)?.state !== "to_clean") return wdNo("unknown"); this.M.put(by, "", "bed_clean", { bed }); return { ok: true }; }
  close(by: string, bed: string, why: string): MedR { const b = this.bed(bed); if (!this.M.can(by, "bed")) return wdNo("role"); if (!b || b.state === "closed") return wdNo("unknown"); if (b.p) return wdNo("bed_taken"); if (!why.trim()) return wdNo("reason"); this.M.put(by, "", "bed_closed", { bed, why: why.trim() }); return { ok: true }; }
  /** A closed bed opens as one to clean, never straight as free. */
  reopen(by: string, bed: string): MedR { if (!this.M.can(by, "bed")) return wdNo("role"); if (this.bed(bed)?.state !== "closed") return wdNo("unknown"); this.M.put(by, "", "bed_open", { bed }); return { ok: true }; }
  private stay(p: string): MedOp | undefined { return this.bedOf(p) === null ? undefined : this.M.of(p, "admitted").at(-1); }
  /** The number on the wristband belongs to this stay only. It says nothing about who it is. */
  band(p: string): string | null { const s = this.stay(p); return s ? `W-${s.id.replace(":", "-").toUpperCase()}` : null; }

  // ---- what everybody must know at the bed
  flags(p: string): MedFlag[] { const s = this.stay(p); if (!s) return []; const on = new Set<string>(); for (const o of this.M.of(p, "ward_flag")) if (o.at >= s.at) { if (o.d.on === true) on.add(String(o.d.flag)); else on.delete(String(o.d.flag)); } return WD.flags.filter((f) => on.has(f)); }
  flag(by: string, p: string, flag: string, on: boolean): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.stay(p) || !(WD.flags as readonly string[]).includes(flag)) return wdNo("unknown"); if (this.flags(p).includes(flag as MedFlag) !== on) this.M.put(by, p, "ward_flag", { flag, on }); return { ok: true }; }

  // ---- the medicine round
  /** A doctor plans it: what, how much, at which times of the day, for how many days, and how long must lie between two doses. */
  plan(by: string, p: string, x: { item: string; dose: string; units: number; times: readonly number[]; days: number; gap: number }, reason?: string): MedR<{ id: string }> | { ok: false; why: "warning"; warnings: string[] } {
    if (!this.M.can(by, "prescribe")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed");
    const times = [...new Set(x.times)].sort((a, b) => a - b); if (!times.length || times.some((t) => !Number.isSafeInteger(t) || t < 0 || t >= WDAY)) return wdNo("times"); if (!x.dose.trim()) return wdNo("dose"); if (![x.units, x.days].every((n) => Number.isSafeInteger(n) && n > 0) || !Number.isSafeInteger(x.gap) || x.gap < 0) return wdNo("whole_number");
    const r = this.M.prescribe(by, p, x.item, x.units * times.length * x.days, reason, x.dose, x.days); if (!r.ok) return "warnings" in r ? { ok: false, why: "warning", warnings: r.warnings } : r;
    return { ok: true, id: this.M.put(by, p, "ward_plan", { rx: r.id, dose: x.dose.trim(), times, days: x.days, gap: x.gap }).id };
  }
  plans(p?: string): MedPlan[] { const rx = new Map(this.M.rx(p).map((r) => [r.id, r])); return (p === undefined ? this.M.kinds("ward_plan") : this.M.of(p, "ward_plan")).map((o) => ({ id: o.id, rx: rx.get(String(o.d.rx))!, dose: String(o.d.dose), times: o.d.times as number[], from: o.at, days: Number(o.d.days), gap: Number(o.d.gap) })).filter((x) => x.rx); }
  stopPlan(by: string, id: string, why: string): MedR { const x = this.plans().find((y) => y.id === id); if (!this.M.can(by, "answer")) return wdNo("role"); if (!x || x.rx.stopped) return wdNo("unknown"); if (!why.trim()) return wdNo("reason"); this.M.put(by, x.rx.p, "rx_answer", { rx: x.rx.id, go: false, why: why.trim(), warned: [] }); return { ok: true }; }
  /** Every dose of the patients in a bed between two moments. One nobody has answered for stays, however old, until somebody says why. */
  doses(from: number, to: number, only?: string): MedDose[] {
    const now = this.M.clock(), out: MedDose[] = [];
    for (const { bed, p } of this.beds()) {
      if (!p || (only !== undefined && p !== this.M.id(only))) continue; const s = this.stay(p)!, given = new Map(this.M.of(p, "dose").map((o) => [`${String(o.d.item)}@${String(o.d.due)}`, o]));
      for (const plan of this.plans(p)) {
        if (plan.from < s.at) continue; const first = this.rule.midnight(plan.from);
        for (let d = 0, left = plan.days * plan.times.length; left > 0 && d <= plan.days; d++) for (const t of plan.times) {
          const due = this.rule.midnight(first + d * WDAY + 720) + t; if (due < plan.from || left < 1) continue; left--;
          const o = given.get(`${plan.rx.item}@${due}`); if (plan.rx.stopped && !o) continue;
          const state = o ? (o.d.missed === null ? "given" as const : "missed" as const) : now < due - this.rule.early ? "soon" as const : now <= due + this.rule.late ? "now" as const : "late" as const;
          if ((due < from && state !== "late") || due > to) continue;
          out.push({ plan, p, bed, due, state, at: o?.at ?? null, by: o?.by ?? null, why: (o?.d.missed as string | null | undefined) ?? null });
        }
      }
    }
    return out.sort((a, b) => a.due - b.due || (a.bed < b.bed ? -1 : 1));
  }
  /** What is to be given now: late first, then by the clock. */
  round(): MedDose[] { const now = this.M.clock(); return this.doses(now - this.rule.late, now + this.rule.early).filter((x) => x.state === "late" || x.state === "now").sort((a, b) => Number(b.state === "late") - Number(a.state === "late") || a.due - b.due); }
  /** The wristband first; then the clock, the last dose, what is new about the patient, no food, and the second person. Nothing is given on a guess. */
  give(by: string, plan: string, due: number, o: { band?: string; second?: string; food_ok?: boolean; missed?: string }): MedR {
    const x = this.plans().find((y) => y.id === plan); if (!this.M.can(by, "give")) return wdNo("role"); if (!x || !this.stay(x.rx.p)) return wdNo("unknown");
    const p = x.rx.p, slot = this.doses(due, due, p).find((d) => d.plan.id === plan && d.due === due); if (!slot) return wdNo("unknown"); if (slot.state === "given" || slot.state === "missed") return wdNo("already_given");
    if (o.missed !== undefined) return (WD.missed_whys as readonly string[]).includes(o.missed) ? this.M.give(by, p, x.rx.item, due, { missed: o.missed }) : wdNo("reason");
    if ((o.band ?? "").trim().toUpperCase() !== this.band(p)) return wdNo("wrong_band"); if (slot.state === "soon") return wdNo("too_early");
    const last = this.M.of(p, "dose").filter((e) => e.d.item === x.rx.item && e.d.missed === null).at(-1); if (last && this.M.clock() - last.at < x.gap) return wdNo("too_soon");
    if (x.rx.asked) return wdNo("asked"); if (this.M.news(x.rx).length) return wdNo("warning"); if (this.flags(p).includes("no_food") && !o.food_ok) return wdNo("no_food");
    return this.M.give(by, p, x.rx.item, due, o.second === undefined ? {} : { second: o.second });
  }

  // ---- signs, and danger that calls
  watch(by: string, p: string, every: number): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed"); if (!Number.isSafeInteger(every) || every < 5 || every > WDAY) return wdNo("whole_number"); this.M.put(by, p, "ward_watch", { every }); return { ok: true }; }
  /** When the next signs are due; counted from the last ones, or from when the watch was asked for. */
  signsDue(p: string): { due: number; late: boolean; every: number } | null { const s = this.stay(p), w = this.M.of(p, "ward_watch").filter((o) => s && o.at >= s.at).at(-1); if (!s || !w) return null; const every = Number(w.d.every), last = this.M.of(p, "signs").filter((o) => o.at >= s.at).at(-1), due = last ? last.at + every : w.at; return { due, late: this.M.clock() > due, every }; }
  /** Patients whose red or orange signs nobody has finished with, by the shared rules of LIVE ALERTS (ts/src/alerts.ts): looking never
   *  closes it, nor do calmer signs; taking it stops the calls, silence starts them again, and it is done only with what was done. */
  danger(ladder: readonly string[]): { p: string; bed: string; colour: MedColour; st: AlertState }[] {
    const c = HEALTH_REG.chase, rule = { step: c.again_minutes, each: c.move_up_after_calls, round: false, quiet: c.quiet_minutes }, out: { p: string; bed: string; colour: MedColour; st: AlertState }[] = [];
    for (const { bed, p } of this.beds()) {
      if (!p) continue;
      const from = this.stay(p)!.at; let steps: AlertStep[] = [], colour: MedColour = "red";
      for (const o of this.M.of(p)) {
        if (o.at < from) continue;
        if (o.kind === "signs" && (o.d.colour === "red" || o.d.colour === "orange")) { steps.push({ t: o.at, by: o.by, what: "raised" }); colour = o.d.colour; }
        else if (steps.length && o.kind === "ward_looked") steps.push({ t: o.at, by: o.by, what: "seen" });
        else if (steps.length && o.kind === "ward_answered") { if (o.d.what === "done") steps = []; else steps.push({ t: o.at, by: o.by, what: o.d.what as AlertDo, ...(o.d.to ? { to: String(o.d.to) } : {}) }); }
      }
      if (steps.length) out.push({ p, bed, colour, st: alertState(rule, steps, ladder, this.M.clock()) });
    }
    return out.sort((a, b) => Number(b.colour === "red") - Number(a.colour === "red") || b.st.waited - a.st.waited);
  }
  /** I'm going, I need help, pass, accept, a note, or done: written down like everything else. */
  answer(by: string, p: string, what: AlertDo, o: { to?: string; text?: string } = {}): MedR {
    if (!this.M.can(by, "ward")) return wdNo("role");
    const x = this.danger([]).find((y) => y.p === p); if (!x) return wdNo("unknown");
    if (what === "pass" && !this.M.can(o.to ?? "", "ward")) return wdNo("no_person");
    const why = alertMay(what, x.st, by, o); if (why) return wdNo(why);
    this.M.put(by, p, what === "seen" ? "ward_looked" : "ward_answered", { what, ...(o.to ? { to: o.to } : {}), ...(o.text?.trim() ? { text: o.text.trim() } : {}) });
    return { ok: true };
  }
  /** Who must be called now. */
  calls(ladder: readonly string[]): { p: string; bed: string; colour: MedColour; call: string; waited: number }[] {
    return this.danger(ladder).filter((x) => x.st.state === "open").map((x) => ({ p: x.p, bed: x.bed, colour: x.colour, call: x.st.call[0]!, waited: x.st.waited }));
  }
  looked(by: string, p: string): MedR { const s = this.M.of(p, "signs").at(-1); if (!this.M.can(by, "ward")) return wdNo("role"); if (!s || !this.stay(p)) return wdNo("unknown"); this.M.put(by, p, "ward_looked", { signs: s.id }); return { ok: true }; }

  // ---- care, food and fluids
  /** Care that comes back every so many minutes, such as turning in bed; it stays due until somebody says it was done. */
  care(by: string, p: string, what: string, every: number): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed"); if (!what.trim()) return wdNo("reason"); if (!Number.isSafeInteger(every) || every < 5 || every > WDAY) return wdNo("whole_number"); this.M.put(by, p, "ward_care", { what: what.trim(), every }); return { ok: true }; }
  cares(p: string): { id: string; what: string; every: number; due: number; late: boolean }[] {
    const s = this.stay(p); if (!s) return []; const end = new Set(this.M.of(p, "ward_care_end").map((o) => o.d.care));
    return this.M.of(p, "ward_care").filter((o) => o.at >= s.at && !end.has(o.id)).map((o) => { const every = Number(o.d.every), last = this.M.of(p, "ward_care_done").filter((d) => d.d.care === o.id).at(-1), due = (last ?? o).at + every; return { id: o.id, what: String(o.d.what), every, due, late: this.M.clock() > due }; }).sort((a, b) => a.due - b.due);
  }
  careDone(by: string, p: string, care: string): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.cares(p).some((c) => c.id === care)) return wdNo("unknown"); this.M.put(by, p, "ward_care_done", { care }); return { ok: true }; }
  careEnd(by: string, p: string, care: string): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.cares(p).some((c) => c.id === care)) return wdNo("unknown"); this.M.put(by, p, "ward_care_end", { care }); return { ok: true }; }
  food(p: string): string { const s = this.stay(p); return s ? String(this.M.of(p, "ward_food").filter((o) => o.at >= s.at).at(-1)?.d.food ?? "") : ""; }
  setFood(by: string, p: string, food: string): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed"); this.M.put(by, p, "ward_food", { food: food.trim() }); return { ok: true }; }
  /** Whole millilitres in or out. */
  fluid(by: string, p: string, way: "in" | "out", ml: number): MedR { if (!this.M.can(by, "ward")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed"); if (!Number.isSafeInteger(ml) || ml < 1 || ml > WD.fluid_most_ml) return wdNo("whole_number"); this.M.put(by, p, "ward_fluid", { way, ml }); return { ok: true }; }
  /** The last 24 hours of this stay. */
  fluids(p: string): { in: number; out: number } { const s = this.stay(p), sum = { in: 0, out: 0 }; if (s) for (const o of this.M.of(p, "ward_fluid")) if (o.at >= s.at && o.at > this.M.clock() - WDAY) sum[o.d.way === "in" ? "in" : "out"] += Number(o.d.ml); return sum; }

  // ---- the shift: somebody is always responsible, and it changes only when the next one says so
  nurse(p: string): string | null { const s = this.stay(p); return s ? this.M.of(p, "ward_taken").filter((o) => o.at >= s.at).at(-1)?.by ?? s.by : null; }
  mine(by: string): string[] { return this.beds().filter((b) => b.p && this.nurse(b.p) === by).map((b) => b.p!); }
  offer(by: string, p: string, to: string, note = ""): MedR { if (this.nurse(p) !== by) return wdNo("not_yours"); if (to === by || !this.M.can(to, "ward")) return wdNo("role"); this.M.put(by, p, "ward_offer", { to, note: note.trim() }); return { ok: true }; }
  /** Offers still open; a newer one for the same patient takes the place of the older. */
  offers(to?: string): MedHand[] { const out: MedHand[] = []; for (const { p } of this.beds()) { if (!p) continue; const s = this.stay(p)!, o = this.M.of(p, "ward_offer").filter((x) => x.at >= s.at).at(-1); if (!o || this.M.of(p, "ward_taken").some((x) => x.d.offer === o.id) || this.nurse(p) !== o.by) continue; if (to === undefined || o.d.to === to) out.push({ id: o.id, p, from: o.by, to: String(o.d.to), note: String(o.d.note), at: o.at }); } return out; }
  takeOver(by: string, offer: string): MedR { const o = this.offers(by).find((x) => x.id === offer); if (!o) return wdNo("unknown"); this.M.put(by, o.p, "ward_taken", { offer }); return { ok: true }; }
  /** What the next nurse must know, read from the record at that moment and never written from memory. */
  facts(p: string): { bed: string; allergies: string[]; flags: MedFlag[]; late: number; next: MedDose | null; colour: MedColour | null; signs: { due: number; late: boolean } | null; tests: number; unseen: number; care: string[]; food: string } | null {
    const bed = this.bedOf(p); if (bed === null) return null; const now = this.M.clock(), d = this.doses(now - this.rule.late, now + WDAY, p), o = this.M.orders(p);
    return { bed, allergies: this.M.allergies(p), flags: this.flags(p), late: d.filter((x) => x.state === "late").length, next: d.find((x) => x.state === "soon" || x.state === "now") ?? null, colour: (this.M.of(p, "signs").at(-1)?.d.colour as MedColour | null | undefined) ?? null, signs: this.signsDue(p), tests: o.filter((x) => x.released === null).length, unseen: o.filter((x) => x.released !== null && !x.confirmed).length, care: this.cares(p).filter((c) => c.late).map((c) => c.what), food: this.food(p) };
  }

  // ---- leaving
  mayLeave(by: string, p: string): MedR { if (!this.M.can(by, "prescribe")) return wdNo("role"); if (!this.stay(p)) return wdNo("no_bed"); if (!this.leaving(p)) this.M.put(by, p, "ward_may_leave", {}); return { ok: true }; }
  /** Null until a doctor said the person may go; then what is ready and what is still missing. */
  leaving(p: string): { by: string; done: MedLeaveStep[]; missing: MedLeaveStep[] } | null { const s = this.stay(p), l = s && this.M.of(p, "ward_may_leave").filter((o) => o.at >= s.at).at(-1); if (!s || !l) return null; const d = new Set(this.M.of(p, "ward_leave_step").filter((o) => o.at >= l.at).map((o) => String(o.d.step))); return { by: l.by, done: WD.leave_steps.filter((x) => d.has(x)), missing: WD.leave_steps.filter((x) => !d.has(x)) }; }
  leaveStep(by: string, p: string, step: string): MedR { const l = this.leaving(p); if (!this.M.can(by, "ward")) return wdNo("role"); if (!l || !(WD.leave_steps as readonly string[]).includes(step)) return wdNo("unknown"); if (l.missing.includes(step as MedLeaveStep)) this.M.put(by, p, "ward_leave_step", { step }); return { ok: true }; }
  /** Gone, and the bed is one to clean. A result nobody has seen, or a missing step, holds it back; a person who leaves anyway goes with a reason. */
  gone(by: string, p: string, anyway?: string): MedR { const l = this.leaving(p), f = this.facts(p); if (!this.M.can(by, "bed")) return wdNo("role"); if (!f) return wdNo("no_bed"); if (!anyway?.trim()) { if (!l) return wdNo("doctor_first"); if (l.missing.length) return wdNo("missing"); if (f.unseen) return wdNo("unseen_result"); } if (anyway?.trim()) this.M.put(by, p, "ward_left_anyway", { why: anyway.trim(), missing: l?.missing ?? [...WD.leave_steps] }); return this.M.discharge(by, p); }
}
