/** LynkSentry's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/protection.v1.json
 *  incidents). Alarms from anywhere become one incident; people are told in turn until someone has it; every step is kept with its
 *  time; a person closes it. It works alone on alarms typed or handed in, and brings in no other service. It tells who to call and
 *  never contacts the police by itself. */
import { GUARDING } from "./guarding.generated.js";
import type { GdAlarmName, GdLevel } from "./guardlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SI = GUARDING.incidents;
export type SnKind = "theft" | "tamper" | "crash" | "sos" | "custody" | "other";
export type SnOutcome = (typeof SI.outcomes)[number];
export interface SnRes { ok: boolean; why?: string; id?: string }
export interface SnAlarm { id: string; about: string; alarm: GdAlarmName; level: GdLevel; t: number }
export interface SnStep { t: number; by: string; what: "alarm" | "told" | "has_it" | "still" | "quiet" | "note" | "handed" | "accepted" | "safe" | "closed"; text: string }
export interface SnIncident { id: string; about: string; kind: SnKind; level: GdLevel; opened: number; alarms: SnAlarm[]; has: string | null; /** Asked to take it over; it stays with `has` until they accept. */ to: string | null; /** Last sign of whoever has it. */ held: number; /** Nobody has heard from whoever has it. */ again: boolean; next: number; told_at: number | null; steps: SnStep[]; closed: { t: number; by: string; outcome: SnOutcome } | null; person_safe: boolean }

const snNo = (why: string): SnRes => ({ ok: false, why });
const snRank = (l: GdLevel): number => (GUARDING.levels as readonly string[]).indexOf(l);

export class LiveSentry {
  incidents: SnIncident[] = [];
  notices: SnAlarm[] = [];
  /** Who is told, in turn. An empty list means the owners. */
  chain: string[] = [];
  /** What still holds an incident open, for example a step of its response plan (sentryplans.ts). */
  holds: (i: SnIncident) => string | null = () => null;
  /** Who is on duty now (safetysay.ts); they are called before the usual order. */
  first: () => string[] = () => [];
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], public now: () => number, public tell: (to: string, incident: SnIncident) => void = () => undefined) {}

  private may(who: string): boolean { return (SI.manage as readonly string[]).includes(this.people.find((p) => p.id === who)?.role ?? ""); }
  private line(): string[] { const c = this.chain.filter((x) => this.people.some((p) => p.id === x)), usual = c.length ? c : this.people.filter((p) => p.role === "owner").map((p) => p.id); return [...new Set([...this.first().filter((x) => this.people.some((p) => p.id === x)), ...usual])]; }
  incident(id: string): SnIncident | undefined { return this.incidents.find((i) => i.id === id); }
  private step(i: SnIncident, by: string, what: SnStep["what"], text = "", t = this.now()): void { i.steps.push({ t, by, what, text }); }

  /** Takes an alarm in. The same alarm twice changes nothing; a notice opens nothing. */
  raise(a: SnAlarm): SnRes {
    const had = this.incidents.find((i) => i.alarms.some((x) => x.id === a.id));
    if (had) return { ok: true, id: had.id };
    if (a.level === "notice") { if (!this.notices.some((x) => x.id === a.id)) this.notices.push({ ...a }); return { ok: true }; }
    const def = GUARDING.alarms[a.alarm], open = this.incidents.find((i) => !i.closed && i.about === a.about && Math.abs(a.t - i.alarms.at(-1)!.t) <= SI.join_s);
    if (open) {
      const louder = snRank(a.level) > snRank(open.level);
      open.alarms.push({ ...a });
      this.step(open, "system", "alarm", a.alarm);
      if (louder) { open.level = a.level; open.kind = def.incident ?? open.kind; }
      else if (open.kind === "other" && def.incident) open.kind = def.incident;
      if (a.alarm === "sos") { open.kind = "sos"; open.level = "urgent"; this.everyone(open); }
      else if (louder && !open.has) { open.next = 0; open.told_at = null; this.tick(); }                 // it got worse: start again at once
      return { ok: true, id: open.id };
    }
    const i: SnIncident = { id: `i${++this.n}`, about: a.about, kind: def.incident ?? "other", level: a.level, opened: this.now(), alarms: [{ ...a }], has: null, to: null, held: 0, again: false, next: 0, told_at: null, steps: [], closed: null, person_safe: false };
    this.incidents.push(i);
    this.step(i, "system", "alarm", a.alarm);
    if (a.alarm === "sos") this.everyone(i); else this.tick();
    return { ok: true, id: i.id };
  }

  private everyone(i: SnIncident): void {
    for (const p of this.line()) { this.step(i, "system", "told", p); this.tell(p, i); }
    i.told_at = this.now();
  }

  /** Nobody has it any more: the calls start again from the first person. */
  release(i: SnIncident): void { i.has = null; i.to = null; i.again = false; i.next = 0; i.told_at = null; }
  /** A sign from whoever has it: a note, a step of the plan or "I'm still on it". */
  sign(id: string, by: string): void { const i = this.incident(id); if (i && i.has === by) { i.held = this.now(); i.again = false; } }

  /** Tells the next person when nobody has it yet: every two minutes when urgent, every ten for a warning; an SOS repeats to all.
   *  Whoever has it and stays quiet is called again, and after twice that time it is open for everyone again. Who was asked to take it
   *  over is called again until they accept. */
  tick(): number {
    let told = 0;
    for (const i of this.incidents) {
      if (i.closed) continue;
      const urgent = i.level === "urgent", wait = urgent ? SI.step_s : SI.warning_step_s, quiet = urgent ? SI.quiet_s : SI.warning_quiet_s;
      if (i.has && this.now() - i.held >= 2 * quiet) { this.step(i, "system", "quiet", i.has); this.release(i); }
      if (i.has) {
        const first = !i.again && this.now() - i.held >= quiet;
        if (first) { i.again = true; this.step(i, "system", "quiet", i.has); }
        const call = [...(i.again ? [i.has] : []), ...(i.to ? [i.to] : [])];
        if (!call.length || (!first && i.told_at !== null && this.now() - i.told_at < wait)) continue;
        for (const p of call) { this.step(i, "system", "told", p); this.tell(p, i); told++; }
        i.told_at = this.now(); continue;
      }
      if (i.told_at !== null && this.now() - i.told_at < wait) continue;
      if (i.kind === "sos") { this.everyone(i); told += this.line().length; continue; }
      const line = this.line();
      if (!line.length) continue;
      const p = line[i.next % line.length]!;
      i.next++; i.told_at = this.now();
      this.step(i, "system", "told", p);
      this.tell(p, i);
      told++;
    }
    return told;
  }

  hasIt(id: string, by: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed) return snNo("no_incident");
    if (!this.may(by) && !this.line().includes(by)) return snNo("not_allowed");
    if (i.has === by) { if (i.again) this.step(i, by, "still"); this.sign(id, by); return { ok: true }; }
    if (i.has) return snNo("someone_has_it");
    i.has = by; i.to = null; i.again = false; i.held = this.now();
    this.step(i, by, "has_it");
    return { ok: true };
  }

  /** At the end of a shift: a named person is asked to take it over, with what they need to know, never nobody. It stays with the
   *  first person until the other accepts. */
  handOver(id: string, by: string, to: string, text: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed) return snNo("no_incident");
    if (i.has !== by) return snNo("not_yours");
    if (to === by || (!this.may(to) && !this.line().includes(to))) return snNo("no_person");
    if (!text.trim()) return snNo("note_missing");
    i.to = to; i.told_at = this.now(); this.sign(id, by);
    this.step(i, by, "handed", `${to}: ${text.trim()}`);
    this.tell(to, i);
    return { ok: true };
  }
  /** The person who was asked says yes: only now is it theirs. */
  accept(id: string, by: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed) return snNo("no_incident");
    if (i.to !== by) return snNo("not_yours");
    i.has = by; i.to = null; i.again = false; i.held = this.now();
    this.step(i, by, "accepted");
    return { ok: true };
  }

  note(id: string, by: string, text: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed) return snNo("no_incident");
    if (!this.may(by) && i.has !== by) return snNo("not_allowed");
    if (!text.trim()) return snNo("note_missing");
    this.step(i, by, "note", text.trim()); this.sign(id, by);
    return { ok: true };
  }

  /** The person who asked for help says they are safe. It is written down; a person still closes the incident. */
  safe(id: string, who: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed || i.kind !== "sos") return snNo("no_incident");
    if (i.about !== who) return snNo("not_allowed");
    i.person_safe = true;
    this.step(i, who, "safe");
    return { ok: true };
  }

  /** Someone nobody had heard from was heard again. It is written down; a person still closes the incident, and a call for help stays one. */
  heard(id: string, who: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed || i.kind === "sos") return snNo("no_incident");
    if (i.about !== who) return snNo("not_allowed");
    this.step(i, who, "safe");
    return { ok: true };
  }

  close(id: string, by: string, outcome: SnOutcome, text: string): SnRes {
    const i = this.incident(id);
    if (!i || i.closed) return snNo("no_incident");
    if (!this.may(by) && i.has !== by) return snNo("not_allowed");
    if (!(SI.outcomes as readonly string[]).includes(outcome)) return snNo("outcome");
    if (!text.trim()) return snNo("reason_missing");
    if (i.kind === "sos" && !i.person_safe && !["owner", "manager"].includes(this.people.find((p) => p.id === by)?.role ?? "")) return snNo("person_not_safe");
    const held = this.holds(i);
    if (held) return snNo(held);
    i.closed = { t: this.now(), by, outcome }; i.to = null; i.again = false;
    this.step(i, by, "closed", text.trim());
    return { ok: true };
  }

  /** The figures of the review afterwards: seconds until the first person was told, until someone had it, and until it closed. */
  review(id: string): { told_s: number | null; had_s: number | null; closed_s: number | null; people_told: number; alarms: number } | null {
    const i = this.incident(id);
    if (!i) return null;
    const at = (w: SnStep["what"]): number | null => { const s = i.steps.find((x) => x.what === w); return s ? s.t - i.opened : null; };
    return { told_s: at("told"), had_s: at("has_it"), closed_s: at("closed"), people_told: new Set(i.steps.filter((s) => s.what === "told").map((s) => s.text)).size, alarms: i.alarms.length };
  }

  /** The report the owner may send on: the record as it is, with a fingerprint that shows any later change. */
  report(id: string, by: string): { incident: SnIncident; fingerprint: string } | null {
    const i = this.incident(id);
    if (!i || !this.may(by)) return null;
    const text = JSON.stringify(i);
    return { incident: JSON.parse(text) as SnIncident, fingerprint: shaHex(sha256(shaUtf8(text))) };
  }
}
