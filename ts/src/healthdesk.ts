/** LynkMedix's staff side (build section 12; blueprint 121; rules in catalog/health-desk.v1.json): the papers of health places, insurers
 *  and suppliers, free Plus for public and charity places, the safety file and health safety reports. No patient, illness, medicine or
 *  result is ever here, and nothing here stops care in front of a person. Whole days and whole minutes. Names here start with hz. */
import { HEALTH_DESK } from "./healthdesk.generated.js";
import { ciContact } from "./contactin.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const HZ = HEALTH_DESK, HZ_DAY = 86_400_000;
export type HzRole = keyof typeof HZ.roles;
export type HzKind = (typeof HZ.licence.kinds)[number];
export type HzLook = (typeof HZ.licence.looks)[number];
export type HzBack = (typeof HZ.licence.back)[number];
export type HzHarm = (typeof HZ.reports.harm)[number];
export type HzTrouble = (typeof HZ.reports.kinds)[number];
export type HzStop = (typeof HZ.reports.stop)[number];
export interface HzRes { ok: boolean; why?: string; id?: string }
export interface HzPaper { id: string; org: string; name: string; kind: HzKind; country: string; ref: string; authority: string; to: string; controlled: string | null; state: "sent" | "checked" | "live" | "back" | "stopped"; looks: HzLook[]; source: string; by: string | null; ok: string | null; back: HzBack | null; stop: { by: string; at: number; why: string; second: string | null } | null; told: number[] }
export interface HzFree { id: string; org: string; as: (typeof HZ.free_plus.for)[number]; proof: (typeof HZ.free_plus.proofs)[number]; ref: string; by: string; ok: string | null; to: string | null; ended: boolean; told: number[] }
export interface HzRisk { id: string; what: string; before: [number, number]; after: [number, number]; did: string; test: string; passed: string | null; by: string }
export interface HzSigned { version: string; print: string; by: string; day: string; lines: HzRisk[] }
export interface HzReport { id: string; org: string; kind: HzTrouble; harm: HzHarm; words: string; at: number; due: number; by: string | null; looked: number | null; cause: string; change: string; risk: string | null; asked: string | null; closed: number | null; lesson: string }

const hzNo = (why: string): HzRes => ({ ok: false, why }), hzIn = (l: readonly string[], x: string): boolean => l.includes(x);
const hzMs = (d: string): number => Date.parse(`${d}T00:00:00Z`), hzOk = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(hzMs(d)) && new Date(hzMs(d)).toISOString().slice(0, 10) === d;
export const hzAdd = (d: string, n: number): string => new Date(hzMs(d) + n * HZ_DAY).toISOString().slice(0, 10);
export const hzLeft = (a: string, b: string): number => Math.round((hzMs(b) - hzMs(a)) / HZ_DAY);
/** How a danger stands: how bad times how likely, each from 1 to 5. */
export const hzClass = ([harm, chance]: readonly [number, number]): "high" | "middle" | "low" => (harm * chance >= HZ.file.high ? "high" : harm * chance >= HZ.file.middle ? "middle" : "low");
/** Words of a report that could point to a person: a contact, or a long number such as a patient's. */
export const hzNames = (text: string): boolean => ciContact(text) !== null || /\p{Nd}{6,}/u.test(text);

export class HealthDesk {
  papers: HzPaper[] = []; free: HzFree[] = []; risks: HzRisk[] = []; signed: HzSigned[] = []; reports: HzReport[] = []; off: { part: HzStop; by: string; at: number; report: string | null; asked: string | null }[] = []; private n = 0;
  /** now: minutes. told: a line to the place's own way of hearing; what is a word, never a detail. */
  constructor(readonly staff: Readonly<Record<string, HzRole>>, readonly now: () => number, readonly told: (org: string, what: string, about: string) => void = () => undefined) {}
  today(): string { return new Date(this.now() * 60_000).toISOString().slice(0, 10); }
  may(who: string, what: string): boolean { const r = this.staff[who]; return r !== undefined && hzIn(HZ.roles[r], what); }
  private id(p: string): string { return `${p}${++this.n}`; }

  // ---- papers ----
  /** A place sends its licence. A new one takes the place of an earlier one only once it is approved. */
  send(d: { org: string; name: string; kind: HzKind; country: string; ref: string; authority: string; to: string; controlled?: string | null }): HzRes {
    if (!d.name.trim() || !d.ref.trim() || !d.authority.trim() || !hzIn(HZ.licence.kinds, d.kind) || !/^[A-Z]{2}$/.test(d.country)) return hzNo("fields"); const c = d.controlled ?? null; if (!hzOk(d.to) || (c !== null && !hzOk(c))) return hzNo("day"); if (d.to < this.today()) return hzNo("ended"); if (c !== null && !hzIn(HZ.licence.controlled_for, d.kind)) return hzNo("controlled");
    if (this.papers.some((p) => p.org === d.org && p.kind === d.kind && (p.state === "sent" || p.state === "checked"))) return hzNo("twice"); const id = this.id("p"); this.papers.push({ id, org: d.org, name: d.name.trim(), kind: d.kind, country: d.country, ref: d.ref.trim(), authority: d.authority.trim(), to: d.to, controlled: c, state: "sent", looks: [], source: "", by: null, ok: null, back: null, stop: null, told: [] }); return { ok: true, id };
  }
  paper(id: string): HzPaper | undefined { return this.papers.find((p) => p.id === id); }
  /** One person compares it with the authority's own list and writes down which list. */
  check(who: string, id: string, looks: readonly HzLook[], source: string): HzRes { const p = this.paper(id); if (!this.may(who, "check")) return hzNo("role"); if (!p || p.state !== "sent") return hzNo("known"); if (HZ.licence.looks.some((l) => !looks.includes(l))) return hzNo("looks"); if (!source.trim()) return hzNo("source"); p.looks = [...HZ.licence.looks]; p.source = source.trim(); p.by = who; p.state = "checked"; return { ok: true, id }; }
  approve(who: string, id: string): HzRes {
    const p = this.paper(id); if (!this.may(who, "approve")) return hzNo("role"); if (!p || p.state !== "checked") return hzNo("known"); if (p.by === who) return hzNo("second"); if (p.to < this.today()) return hzNo("ended"); this.papers = this.papers.filter((x) => !(x !== p && x.org === p.org && x.kind === p.kind && x.state === "live")); p.ok = who; p.state = "live"; this.told(p.org, "licence_ok", p.kind); return { ok: true, id };
  }
  sendBack(who: string, id: string, why: HzBack): HzRes { const p = this.paper(id); if (!this.may(who, "check")) return hzNo("role"); if (!p || (p.state !== "sent" && p.state !== "checked")) return hzNo("known"); if (!hzIn(HZ.licence.back, why)) return hzNo("reason"); p.state = "back"; p.back = why; p.by = who; this.told(p.org, "licence_back", why); return { ok: true, id }; }
  /** An authority withdrew it: one person stops it at once, a second looks within the days. */
  stop(who: string, id: string, why: string): HzRes { const p = this.paper(id); if (!this.may(who, "stop")) return hzNo("role"); if (!p || p.state !== "live") return hzNo("known"); if (!why.trim()) return hzNo("reason"); p.state = "stopped"; p.stop = { by: who, at: this.now(), why: why.trim(), second: null }; this.told(p.org, "licence_stopped", p.kind); return { ok: true, id }; }
  second(who: string, id: string, stays: boolean): HzRes { const p = this.paper(id); if (!this.may(who, "approve")) return hzNo("role"); if (!p || p.state !== "stopped" || !p.stop || p.stop.second) return hzNo("known"); if (p.stop.by === who) return hzNo("second"); if (stays) p.stop.second = who; else { p.state = "live"; p.stop = null; this.told(p.org, "licence_ok", p.kind); } return { ok: true, id }; }
  /** The door LynkMedix asks before anything new with a place, an insurer or a supplier. */
  licensed(org: string, kind: HzKind, controlled = false): boolean { const t = this.today(), p = this.papers.find((x) => x.org === org && x.kind === kind && x.state === "live"); return !!p && p.to >= t && (!controlled || (p.controlled !== null && p.controlled >= t)); }
  /** What waits: a stop to look at first, then papers by how long they last. */
  queue(): HzPaper[] { const r = (p: HzPaper): number => (p.state === "stopped" ? 0 : p.state === "checked" ? 1 : 2); return this.papers.filter((p) => p.state === "sent" || p.state === "checked" || (p.state === "stopped" && !p.stop!.second)).sort((a, b) => r(a) - r(b) || (a.to < b.to ? -1 : a.to > b.to ? 1 : a.id.length - b.id.length || (a.id < b.id ? -1 : 1))); }

  // ---- free Plus ----
  ask(who: string, d: { org: string; as: HzFree["as"]; proof: HzFree["proof"]; ref: string }): HzRes {
    if (!this.may(who, "check")) return hzNo("role"); const F = HZ.free_plus; if (!hzIn(F.for, d.as) || !hzIn(F.proofs, d.proof) || !d.ref.trim()) return hzNo("fields"); if (!F.kinds.some((k) => this.licensed(d.org, k))) return hzNo("licence"); if (this.free.some((f) => f.org === d.org && !f.ended && (!f.ok || hzLeft(this.today(), f.to!) > F.tell_days[0]))) return hzNo("twice"); const id = this.id("f"); this.free.push({ id, org: d.org, as: d.as, proof: d.proof, ref: d.ref.trim(), by: who, ok: null, to: null, ended: false, told: [] }); return { ok: true, id };
  }
  give(who: string, id: string, yes: boolean): HzRes { const f = this.free.find((x) => x.id === id); if (!this.may(who, "free")) return hzNo("role"); if (!f || f.ok || f.ended) return hzNo("known"); if (f.by === who) return hzNo("second"); if (!yes) { f.ended = true; this.told(f.org, "free_no", ""); return { ok: true, id }; } for (const x of this.free) if (x !== f && x.org === f.org && x.ok) x.ended = true; f.ok = who; f.to = hzAdd(this.today(), HZ.free_plus.days); this.told(f.org, "free_yes", ""); return { ok: true, id }; }
  /** The plan LynkMedix Care counts for a place: Plus at no charge while it lasts, otherwise the plan the place pays itself. */
  tier(org: string, paid: "free" | "plus" | "pro" | "max"): "free" | "plus" | "pro" | "max" { const f = this.free.some((x) => x.org === org && x.ok && !x.ended && x.to! >= this.today()); return f && paid === "free" ? HZ.free_plus.tier : paid; }

  // ---- the safety file ----
  line(who: string, d: { id?: string; what: string; before: [number, number]; after: [number, number]; did: string; test: string }): HzRes {
    if (!this.may(who, "file")) return hzNo("role"); if (!d.what.trim() || !d.did.trim() || !d.test.trim()) return hzNo("fields"); const ok = (x: readonly number[]): boolean => x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 1 && n <= 5); if (!ok(d.before) || !ok(d.after) || d.after[0] > d.before[0] || d.after[1] > d.before[1]) return hzNo("marks");
    const x: HzRisk = { id: d.id ?? this.id("h"), what: d.what.trim(), before: [...d.before], after: [...d.after], did: d.did.trim(), test: d.test.trim(), passed: null, by: who }; if (d.id !== undefined && !this.risks.some((r) => r.id === d.id)) return hzNo("known"); this.risks = d.id === undefined ? [...this.risks, x] : this.risks.map((r) => (r.id === d.id ? x : r)); return { ok: true, id: x.id };
  }
  /** Written by the test run itself, for one version. */
  passed(id: string, version: string): void { const r = this.risks.find((x) => x.id === id); if (r) r.passed = version; }
  /** Everything that still keeps a version away from real places. */
  missing(version: string): { what: "high" | "test" | "report" | "empty" | "off"; id: string }[] {
    const out: { what: "high" | "test" | "report" | "empty" | "off"; id: string }[] = this.risks.flatMap((r) => [...(hzClass(r.after) === "high" ? [{ what: "high" as const, id: r.id }] : []), ...(r.passed === version ? [] : [{ what: "test" as const, id: r.id }])]); if (!this.risks.length) out.push({ what: "empty", id: "" });
    return [...out, ...this.reports.filter((x) => x.closed === null && hzIn(HZ.reports.danger, x.harm)).map((x) => ({ what: "report" as const, id: x.id }))];
  }
  print(version: string): string { return shaHex(sha256(shaUtf8(JSON.stringify([version, this.risks.map((r) => [r.id, r.what, r.before, r.after, r.did, r.test])])))); }
  /** The officer signs the text they saw (its print). Who wrote or changed a line never signs. */
  sign(who: string, version: string, print: string): HzRes { if (!this.may(who, "sign")) return hzNo("role"); if (!version.trim() || this.signed.some((s) => s.version === version)) return hzNo("known"); if (print !== this.print(version)) return hzNo("changed"); if (this.missing(version).length) return hzNo("missing"); if (this.risks.some((r) => r.by === who)) return hzNo("second"); this.signed.push({ version, print, by: who, day: this.today(), lines: structuredClone(this.risks) }); return { ok: true, id: version }; }
  mayGoOut(version: string): boolean { return this.signed.some((s) => s.version === version) && !this.reports.some((r) => r.closed === null && hzIn(HZ.reports.danger, r.harm)); }

  // ---- safety reports ----
  report(d: { org: string; kind: HzTrouble; harm: HzHarm; words: string }): HzRes { if (!hzIn(HZ.reports.kinds, d.kind) || !hzIn(HZ.reports.harm, d.harm) || !d.words.trim()) return hzNo("fields"); if (hzNames(d.words)) return hzNo("names"); const at = this.now(), id = this.id("r"); this.reports.push({ id, org: d.org, kind: d.kind, harm: d.harm, words: d.words.trim(), at, due: at + HZ.reports.due_minutes[d.harm], by: null, looked: null, cause: "", change: "", risk: null, asked: null, closed: null, lesson: "" }); return { ok: true, id }; }
  /** Harm first, then what is due first. */
  open(): HzReport[] { const r = (x: HzReport): number => (hzIn(HZ.reports.danger, x.harm) ? 0 : 1); return this.reports.filter((x) => x.closed === null).sort((a, b) => r(a) - r(b) || a.due - b.due || a.id.length - b.id.length || (a.id < b.id ? -1 : 1)); }
  take(who: string, id: string): HzRes { const x = this.reports.find((r) => r.id === id); if (!this.may(who, "report")) return hzNo("role"); if (!x || x.closed !== null || x.by) return hzNo("known"); x.by = who; x.looked = this.now(); this.told(x.org, "report_looked", x.id); return { ok: true, id }; }
  /** One person switches a part off everywhere at once; the record, the emergency card and offline work have no switch. */
  switchOff(who: string, part: HzStop, report: string | null): HzRes { if (!this.may(who, "stop")) return hzNo("role"); if (!hzIn(HZ.reports.stop, part)) return hzNo("never"); if (this.off.some((o) => o.part === part)) return hzNo("known"); this.off.push({ part, by: who, at: this.now(), report, asked: null }); return { ok: true, id: part }; }
  /** On again only by two people: one asks, another agrees, and never while its report is open. */
  switchOn(who: string, part: HzStop): HzRes { const o = this.off.find((x) => x.part === part); if (!this.may(who, "close")) return hzNo("role"); if (!o) return hzNo("known"); if (o.report && this.reports.some((r) => r.id === o.report && r.closed === null)) return hzNo("open"); if (!o.asked) { o.asked = who; return { ok: true, id: "asked" }; } if (o.asked === who) return hzNo("second"); this.off = this.off.filter((x) => x !== o); return { ok: true, id: part }; }
  works(part: HzStop): boolean { return !this.off.some((o) => o.part === part); }
  /** What caused it and what changes, with its line in the safety file; then a second person closes it. */
  answer(who: string, id: string, d: { cause: string; change: string; risk: string; lesson: string }): HzRes { const x = this.reports.find((r) => r.id === id); if (!this.may(who, "report")) return hzNo("role"); if (!x || x.closed !== null || x.by !== who) return hzNo("known"); if (!d.cause.trim() || !d.change.trim() || !d.lesson.trim()) return hzNo("fields"); if (hzNames(d.cause + "\n" + d.change + "\n" + d.lesson)) return hzNo("names"); if (!this.risks.some((r) => r.id === d.risk)) return hzNo("line"); Object.assign(x, { cause: d.cause.trim(), change: d.change.trim(), risk: d.risk, lesson: d.lesson.trim(), asked: who }); return { ok: true, id }; }
  close(who: string, id: string, yes: boolean): HzRes { const x = this.reports.find((r) => r.id === id); if (!this.may(who, "close")) return hzNo("role"); if (!x || x.closed !== null || !x.asked) return hzNo("known"); if (x.asked === who) return hzNo("second"); if (!yes) { x.asked = null; return { ok: true, id }; } x.closed = this.now(); this.told(x.org, "report_done", x.id); return { ok: true, id }; }
  /** What every place may read: the lesson and the kind, never where or who. */
  lessons(): { kind: HzTrouble; lesson: string; day: string }[] { return this.reports.filter((x) => x.closed !== null).map((x) => ({ kind: x.kind, lesson: x.lesson, day: new Date(x.closed! * 60_000).toISOString().slice(0, 10) })).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.lesson < b.lesson ? -1 : 1)); }

  /** Once a day: tells places before a paper or free Plus ends, each line once, and ends what is over. */
  tick(): { told: number; ended: number } {
    const t = this.today(); let told = 0, ended = 0; const due = (left: number, days: readonly number[], done: number[]): number | null => { const d = days.filter((x) => left <= x).at(-1); return d !== undefined && left >= 0 && !done.includes(d) ? d : null; };
    for (const p of this.papers) if (p.state === "live") { const d = due(hzLeft(t, p.to), HZ.licence.tell_days, p.told); if (d !== null) { p.told.push(d); told++; this.told(p.org, "licence_ends", p.to); } }
    for (const f of this.free) if (f.ok && !f.ended) { const left = hzLeft(t, f.to!), d = due(left, HZ.free_plus.tell_days, f.told); if (d !== null) { f.told.push(d); told++; this.told(f.org, "free_ends", f.to!); } if (left < 0) { f.ended = true; ended++; this.told(f.org, "free_over", ""); } } return { told, ended };
  }
}
