/** The gate post (LynkGuard's engine, section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/protection.v1.json
 *  gate). A pass says which of the owner's vehicles may leave, with whom, when and with which seal; the person at the gate checks it
 *  and decides. LynkOmni never opens or closes a barrier by itself. Works offline and alone: theft mode, the watch and alarms are
 *  LynkGuard's and LynkSentry's, handed in as doors. LynkGate reads these passes in section 9 and never builds its own. */
import { GUARDING } from "./guarding.generated.js";
import type { GdAlarmName, GdLevel } from "./guardlive.js";

const GP = GUARDING.gate;
export type GpProblem = (typeof GP.problems)[number];
export interface GpRes { ok: boolean; why?: string; id?: string; problems?: GpProblem[] }
export interface GpPass { id: string; unit: string; driver: string; seal: string | null; from: number; until: number; by: string; used: number | null; cancelled: boolean }
export interface GpEntry { id: string; unit: string; t: number; what: "out" | "in" | "held" | "unchecked"; by: string; pass: string | null; problems: GpProblem[]; allowed_by: string | null; reason: string }
export interface GpSeen { driver: string; seal: string }
export interface GpAlarm { id: string; about: string; alarm: GdAlarmName; level: GdLevel; t: number }

const gpNo = (why: string): GpRes => ({ ok: false, why });
/** AB-4471, ab 4471 and AB4471 are the same seal. */
const gpSeal = (s: string): string => s.toUpperCase().replace(/[\s\-./]/g, "");

export class LiveGatePost {
  passes: GpPass[] = [];
  log: GpEntry[] = [];
  outside = new Set<string>();
  /** LynkGuard's side: is this one in theft mode, and what to do when it leaves rightly or comes back. */
  stolen: (unit: string) => boolean = () => false;
  onOut: (unit: string, by: string) => void = () => undefined;
  onIn: (unit: string, by: string) => void = () => undefined;
  onAlarm: (a: GpAlarm) => void = () => undefined;
  private said = new Set<string>();
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], public units: readonly string[], public now: () => number) {}

  private may(who: string, roles: readonly string[]): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }

  // ---- what the owner or a manager gives
  give(x: { unit: string; driver: string; from: number; until: number; seal?: string; by: string }): GpRes {
    if (!this.may(x.by, GP.plan)) return gpNo("not_allowed");
    if (!this.units.includes(x.unit)) return gpNo("no_unit");
    if (!this.people.some((p) => p.id === x.driver)) return gpNo("no_person");
    const s = x.until - x.from;
    if (!Number.isSafeInteger(x.from) || !Number.isSafeInteger(x.until) || s < GP.pass_s[0] || s > GP.pass_s[1] || x.until <= this.now()) return gpNo("time");
    const seal = x.seal === undefined ? null : gpSeal(x.seal);
    if (seal === "") return gpNo("seal");
    if (this.passes.some((p) => p.unit === x.unit && !p.cancelled && p.used === null && p.from < x.until && x.from < p.until)) return gpNo("has_a_pass");
    const id = `gp${++this.n}`;
    this.passes.push({ id, unit: x.unit, driver: x.driver, seal, from: x.from, until: x.until, by: x.by, used: null, cancelled: false });
    return { ok: true, id };
  }
  cancel(pass: string, by: string): GpRes {
    const p = this.passes.find((x) => x.id === pass);
    if (!p || p.used !== null) return gpNo("no_pass");
    if (!this.may(by, GP.plan)) return gpNo("not_allowed");
    p.cancelled = true;
    return { ok: true };
  }
  /** The pass that counts now: one in its time first, else the next to come, else the last one that ended. */
  passOf(unit: string): GpPass | null {
    const t = this.now(), open = this.passes.filter((p) => p.unit === unit && !p.cancelled && p.used === null).sort((a, b) => a.from - b.from);
    return open.find((p) => t >= p.from - GP.early_s && t <= p.until) ?? open.find((p) => p.from > t) ?? open.at(-1) ?? null;
  }

  // ---- at the gate
  check(unit: string, seen: GpSeen): GpProblem[] {
    const p = this.passOf(unit), t = this.now(), out: GpProblem[] = [];
    if (this.stolen(unit)) out.push("theft_mode");
    if (!p) return [...out, "no_pass"];
    if (t < p.from - GP.early_s) out.push("too_early");
    if (t > p.until) out.push("too_late");
    if (seen.driver !== p.driver) out.push("other_driver");
    if (p.seal !== null && gpSeal(seen.seal) !== p.seal) out.push("seal_differs");
    return out;
  }
  private say(alarm: GdAlarmName, unit: string, once: string): void {
    const key = `${alarm}|${unit}|${once}`;
    if (this.said.has(key)) return;
    this.said.add(key);
    this.onAlarm({ id: `ga${++this.n}`, about: unit, alarm, level: GUARDING.alarms[alarm].level, t: this.now() });
  }
  private write(e: Omit<GpEntry, "id" | "t">): string { const id = `ge${++this.n}`; this.log.push({ id, t: this.now(), ...e }); return id; }
  private here(unit: string, by: string): GpRes | null {
    if (!this.may(by, GP.post)) return gpNo("not_allowed");
    if (!this.units.includes(unit)) return gpNo("no_unit");
    return this.outside.has(unit) ? gpNo("already_out") : null;
  }
  private broken(unit: string, problems: readonly GpProblem[]): void { if (problems.includes("seal_differs")) this.say("seal_broken", unit, this.passOf(unit)?.id ?? ""); }

  /** Lets it out. When something differs, only with an owner or a manager who is not the person at the gate, and a reason. */
  letOut(unit: string, by: string, seen: GpSeen, second: { by: string; reason: string } | null = null): GpRes {
    const no = this.here(unit, by);
    if (no) return no;
    const problems = this.check(unit, seen);
    if (problems.length) {
      this.broken(unit, problems);
      if (problems.some((x) => (GP.never as readonly string[]).includes(x))) return { ok: false, why: "never", problems };
      if (!second) return { ok: false, why: "problems", problems };
      if (second.by === by || !this.may(second.by, GP.allow)) return { ok: false, why: "second_person", problems };
      if (!second.reason.trim()) return { ok: false, why: "reason_missing", problems };
    }
    const p = this.passOf(unit), counts = p && !problems.includes("too_early") && !problems.includes("too_late") ? p : null;
    if (counts) counts.used = this.now();
    this.outside.add(unit);
    const id = this.write({ unit, what: "out", by, pass: counts?.id ?? null, problems, allowed_by: problems.length ? second!.by : null, reason: problems.length ? second!.reason.trim() : "" });
    this.onOut(unit, by);
    return { ok: true, id };
  }
  /** Keeps it at the gate; the record says why. */
  hold(unit: string, by: string, seen: GpSeen, reason = ""): GpRes {
    const no = this.here(unit, by);
    if (no) return no;
    const problems = this.check(unit, seen);
    if (!problems.length && !reason.trim()) return gpNo("reason_missing");
    this.broken(unit, problems);
    return { ok: true, id: this.write({ unit, what: "held", by, pass: this.passOf(unit)?.id ?? null, problems, allowed_by: null, reason: reason.trim() }) };
  }
  heldSince(unit: string): number | null { const e = this.log.filter((x) => x.unit === unit).at(-1); return e?.what === "held" ? e.t : null; }
  back(unit: string, by: string): GpRes {
    if (!this.may(by, GP.post)) return gpNo("not_allowed");
    if (!this.outside.has(unit)) return gpNo("not_out");
    this.outside.delete(unit);
    const id = this.write({ unit, what: "in", by, pass: null, problems: [], allowed_by: null, reason: "" });
    this.onIn(unit, by);
    return { ok: true, id };
  }
  /** It drove past without stopping: written down, and an alarm at once. The watch stays on. */
  unchecked(unit: string, by: string): GpRes {
    const no = this.here(unit, by);
    if (no) return no;
    this.outside.add(unit);
    const id = this.write({ unit, what: "unchecked", by, pass: null, problems: [], allowed_by: null, reason: "" });
    this.say("moved_without_owner", unit, id);
    return { ok: true, id };
  }
}
