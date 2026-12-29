/** The gate control room's live alerts (GATE UPDATE 90; LIVE ALERTS): what the lanes themselves say, and who answers it. The numbers are
 *  catalog/gate.v1.json watch, the kinds catalog/alerts.v1.json, and who is called and who may write a step only ts/src/alerts.ts.
 *  A signal never closes an alert, one lane has one open alert of each kind, and nothing here opens or closes a gate. */
import { alertCalling, alertLevel, alertMay, alertState, type AlertDo, type AlertState, type AlertStep, type AlertWord } from "./alerts.js";
import { GATE_RULES } from "./gate.generated.js";
import type { GtFlag, LiveGate } from "./gatelive.js";

export type GwKind = keyof typeof GATE_RULES.watch.kinds;
export type GwSays = "opened" | "closed" | "fault" | "fixed" | "ok";
/** `open` false: it did not open; true: it did not close again. */
export interface GwAlert { id: string; kind: GwKind; lane: string; t: number; steps: AlertStep[]; signs: GtFlag[]; passage: string | null; open: boolean; works: number | null }
export interface GwLane { opens: number; faults: number; heard: number | null; open_from: number | null; told: number | null; serviced: number }

export const gwWord = (k: GwKind): AlertWord => GATE_RULES.watch.kinds[k].word;

export class LiveGateWatch {
  alerts: GwAlert[] = [];
  lanes = new Map<string, GwLane>();
  private seen = new Set<string>();
  private n = 0;
  /** `line`: who is called, in this order: the people on duty in the control room, then the manager and the owner. */
  constructor(public g: LiveGate, public line: () => readonly string[]) {}
  private at(lane: string): GwLane { let x = this.lanes.get(lane); if (!x) { x = { opens: 0, faults: 0, heard: null, open_from: null, told: null, serviced: 0 }; this.lanes.set(lane, x); } return x; }

  private raise(kind: GwKind, lane: string, more: Partial<Pick<GwAlert, "signs" | "passage" | "open">> = {}): GwAlert {
    const t = this.g.now(), had = this.alerts.find((a) => a.kind === kind && a.lane === lane && this.state(a.id)!.state !== "done"), step = { t, by: "", what: "raised" as const };
    if (had) { had.steps.push(step); had.signs = [...new Set([...had.signs, ...(more.signs ?? [])])]; had.passage = more.passage ?? had.passage; had.works = null; return had; }
    const a: GwAlert = { id: `gw${++this.n}`, kind, lane, t, steps: [step], signs: [...(more.signs ?? [])], passage: more.passage ?? null, open: more.open ?? false, works: null }; this.alerts.push(a); return a;
  }

  // ---- what the lanes say
  /** The booth, a ticket or the control room opened the lane: its barrier has a few seconds to say so. */
  asked(lane: string): void { const x = this.at(lane); if (x.open_from === null) x.told = this.g.now(); }
  /** The barrier's own words. One that moves although nobody opened it was forced, unless the lane is open for an emergency. */
  says(lane: string, what: GwSays): void {
    const x = this.at(lane), t = this.g.now(), L = this.g.lane(lane); if (!L) return;
    x.heard = t;
    if (what === "opened") { if (x.told === null && !L.urgent && x.open_from === null && !this.g.passed.some((p) => p.lane === lane && t - p.t <= GATE_RULES.watch.open_s)) this.raise("forced", lane); x.opens++; x.open_from ??= t; x.told = null; }
    else if (what === "closed") { x.open_from = null; }
    else if (what === "fault") { x.faults++; this.raise("stuck", lane, { open: x.open_from !== null }); }
    if (what !== "fault") for (const a of this.alerts) if (a.lane === lane && a.works === null && ((a.kind === "stuck" && (a.open ? what === "closed" : what === "opened")) || a.kind === "quiet" || (a.kind === "stuck" && what === "fixed"))) a.works = t;
  }
  /** A driver pressed Help at the lane or the kiosk. */
  help(lane: string): string { return this.raise("help", lane).id; }

  /** Looks once: new signs at the lanes, gates that did not move in time, and lanes that went quiet. */
  look(): void {
    const t = this.g.now(), W = GATE_RULES.watch;
    for (const p of this.g.passed) { if (!p.flags.length || this.seen.has(p.id)) continue; this.seen.add(p.id); if (p.how !== "person" && p.how !== "remote") this.raise("look", p.lane, { signs: p.flags, passage: p.id }); }   // a person who opened it already looked
    for (const L of this.g.lanes) {
      const x = this.lanes.get(L.id); if (!x) continue;
      if (x.told !== null && t - x.told >= W.open_s) { x.told = null; x.faults++; this.raise("stuck", L.id); }
      const busy = L.urgent !== null || this.g.passed.some((p) => p.lane === L.id && p.went === null && p.how !== "emergency");      // held open on purpose, or somebody is still going through
      if (x.open_from !== null && busy) x.open_from = t;
      else if (x.open_from !== null && t - x.open_from >= W.close_s) { x.open_from = t; if (!this.alerts.some((a) => a.kind === "stuck" && a.lane === L.id && a.open && this.state(a.id)!.state !== "done")) { x.faults++; this.raise("stuck", L.id, { open: true }); } }
      if (x.heard !== null && t - x.heard >= W.quiet_s && !this.alerts.some((a) => a.kind === "quiet" && a.lane === L.id && a.works === null && this.state(a.id)!.state !== "done")) this.raise("quiet", L.id);
    }
  }

  // ---- answering
  state(id: string): AlertState | null {
    const a = this.alerts.find((x) => x.id === id); if (!a) return null;
    return alertState(alertCalling(alertLevel(gwWord(a.kind)) === "urgent" ? "urgent" : "due"), a.steps, this.line(), this.g.now());
  }
  /** One step of a person, or why it may not be written. */
  step(id: string, what: AlertDo, by: string, o: { text?: string; to?: string } = {}): string {
    const a = this.alerts.find((x) => x.id === id), st = this.state(id), role = this.g.people.find((p) => p.id === by)?.role; if (!a || !st) return "unknown"; if (!role) return "not_yours";
    const why = what === "pass" && !this.g.people.some((p) => p.id === o.to) ? "no_person" : alertMay(what, st, by, { ...o, manages: role === "owner" || role === "manager" }); if (why) return why;
    a.steps.push({ t: this.g.now(), by, what, ...(o.to ? { to: o.to } : {}), ...(o.text ? { text: o.text.trim() } : {}) }); return "";
  }
  open(): GwAlert[] { return this.alerts.filter((a) => this.state(a.id)!.state !== "done"); }

  // ---- how the gates are doing
  /** Openings since the last service, faults, and whether a service is due. */
  health(lane: string): { opens: number; faults: number; due: boolean } { const x = this.at(lane), n = x.opens - x.serviced; return { opens: n, faults: x.faults, due: n >= GATE_RULES.watch.service_opens }; }
  serviced(lane: string, by: string): boolean { const r = this.g.people.find((p) => p.id === by)?.role; if (r !== "owner" && r !== "manager") return false; const x = this.at(lane); x.serviced = x.opens; x.faults = 0; return true; }
  /** Finished alerts older than the keeping time go; the passages keep their own time. */
  forget(): number { const from = this.g.now() - GATE_RULES.watch.keep_days * 86_400, old = this.alerts.filter((a) => { const s = this.state(a.id)!; return s.done !== null && s.done.t < from; }); this.alerts = this.alerts.filter((a) => !old.includes(a)); return old.length; }
}
