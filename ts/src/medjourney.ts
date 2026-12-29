/** LynkMedix with the other services (MED; rules in catalog/health.v1.json journeys, listening and assist): the twelve journeys, drafting by
 *  listening, a plan read aloud, and what LynkAssist may answer for each role. The other services come in only as doors handed in; a door that
 *  is off or fails becomes a named person's task, and nothing is done twice. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedR, MedRole } from "./medcare.js";
import { medDraft, medPrivate } from "./medreach.js";
import type { MedFact } from "./medreach.js";

const mjNo = (why: string): { ok: false; why: string } => ({ ok: false, why });

// ---- the twelve journeys
export type MedJourneyName = keyof typeof HEALTH_REG.journeys;
export interface MedStepRule { step: string; with: string | null; person: MedRole; yes: boolean; partner: boolean }
export type MedPack = Record<string, string | number>;
/** "done" at once, "wait" until the other side answers, or "failed", which is handed to a person. */
export type MedDoor = (key: string, step: string, pack: MedPack) => "done" | "wait" | "failed";
export type MedStepState = "done" | "by_hand" | "waits_yes" | "waits_answer" | "task";
export interface MedRun { id: string; journey: MedJourneyName; pack: MedPack; steps: { key: string; step: string; state: MedStepState; by: string | null; note: string | null }[] }

export class LiveJourneys {
  readonly runs = new Map<string, MedRun>();
  /** `own` does LynkMedix's own steps; a service with no door is off. */
  constructor(private readonly own: MedDoor, private readonly doors: ReadonlyMap<string, MedDoor>, private readonly role: (person: string) => MedRole | null) {}
  static rules(j: MedJourneyName): readonly MedStepRule[] { return HEALTH_REG.journeys[j] as readonly MedStepRule[]; }
  /** Only the listed facts cross to another service, so a name, an illness, a medicine or a result has no way out. */
  static mayCross(pack: Record<string, unknown>): string[] { return [...new Set([...Object.entries(pack).filter(([k, v]) => !(HEALTH_REG.journey_may_carry as readonly string[]).includes(k) || (typeof v !== "string" && !Number.isSafeInteger(v))).map(([k]) => k), ...medPrivate(pack)])]; }
  start(journey: MedJourneyName, id: string, pack: MedPack): MedR<{ again: boolean }> {
    if (LiveJourneys.mayCross(pack).length) return mjNo("private");
    const old = this.runs.get(id); if (old) return old.journey === journey ? { ok: true, again: true } : mjNo("id_taken");
    this.runs.set(id, { id, journey, pack: { ...pack }, steps: [] }); this.go(id); return { ok: true, again: false };
  }
  /** Goes on as far as it can. Called again after a break it repeats nothing. */
  go(id: string): void {
    const r = this.runs.get(id); if (!r) return; const rules = LiveJourneys.rules(r.journey);
    while (r.steps.length < rules.length) {
      const last = r.steps.at(-1); if (last && last.state !== "done" && last.state !== "by_hand") return;
      const s = rules[r.steps.length]!, key = `${id}/${s.step}`; r.steps.push({ key, step: s.step, state: s.yes ? "waits_yes" : "task", by: null, note: null });
      if (s.yes) return; this.run(r);
    }
  }
  private run(r: MedRun): void {
    const x = r.steps.at(-1)!, s = LiveJourneys.rules(r.journey)[r.steps.length - 1]!, door = s.with === null ? this.own : this.doors.get(s.with);
    let a: "done" | "wait" | "failed" = "failed"; try { if (door) a = door(x.key, s.step, { ...r.pack }); } catch { a = "failed"; }
    // Where money or a partner is involved, "done" comes only from the partner's own answer.
    x.state = a === "failed" ? "task" : a === "wait" || s.partner ? "waits_answer" : "done";
  }
  private at(id: string, step: string, state: MedStepState): { r: MedRun; x: MedRun["steps"][number]; s: MedStepRule } | null { const r = this.runs.get(id), x = r?.steps.at(-1); if (!r || !x || x.step !== step || x.state !== state) return null; return { r, x, s: LiveJourneys.rules(r.journey)[r.steps.length - 1]! }; }
  /** The named person says yes, then the step is done. */
  yes(by: string, id: string, step: string): MedR { const f = this.at(id, step, "waits_yes"); if (!f) return mjNo("not_waiting"); if (this.role(by) !== f.s.person) return mjNo("role"); f.x.by = by; this.run(f.r); this.go(id); return { ok: true }; }
  /** The other side's answer. A second one changes nothing. */
  answer(id: string, step: string, ok: boolean): MedR { const f = this.at(id, step, "waits_answer"); if (!f) return mjNo("not_waiting"); f.x.state = ok ? "done" : "task"; this.go(id); return { ok: true }; }
  /** A person did by hand what a service could not. A payment by hand needs the paper it stands on. */
  byHand(by: string, id: string, step: string, note: string): MedR { const f = this.at(id, step, "task"); if (!f) return mjNo("not_waiting"); if (this.role(by) !== f.s.person) return mjNo("role"); if (!note.trim()) return mjNo("note"); f.x.state = "by_hand"; f.x.by = by; f.x.note = note; this.go(id); return { ok: true }; }
  tasks(role?: MedRole): { run: string; step: string; person: MedRole }[] { return [...this.runs.values()].flatMap((r) => { const x = r.steps.at(-1); if (x?.state !== "task") return []; const person = LiveJourneys.rules(r.journey)[r.steps.length - 1]!.person; return !role || role === person ? [{ run: r.id, step: x.step, person }] : []; }); }
  finished(id: string): boolean { const r = this.runs.get(id); return !!r && r.steps.length === LiveJourneys.rules(r.journey).length && ["done", "by_hand"].includes(r.steps.at(-1)!.state); }
}

// ---- drafting a visit note by listening
/** One sentence. Two listeners write down the same sound: text is the first one's, other the second one's where the two do not agree. */
export interface MedLine { id: string; lang: string; who: "person" | "clinician"; fact?: { say: string; value: string }; text?: string; other?: string; fixed?: boolean; kept?: boolean }
export interface MedListenRun { p: string; by: string; from: number; lines: MedLine[]; state: "on" | "stopped" | "gone"; signed: { facts: MedFact[]; by: string } | null }
/** Whether two sentences say the same, whatever their capitals, accents on quotes and full stops. */
export function medSame(a: string, b: string): boolean { const k = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return k(a) === k(b); }
/** The words in a sentence a mistake would hurt most (a number, a no, a side): the screen marks them. The lists are per language (catalog/speech.v1.json). */
export function medWatch(text: string, words: readonly string[]): { word: string; watch: boolean }[] { const w = new Set(words.map((x) => x.toLowerCase())); return text.split(/([\p{L}\p{N}]+)/u).filter(Boolean).map((x) => ({ word: x, watch: /\p{N}/u.test(x) || w.has(x.toLowerCase()) })); }
/** The speech engine turns sound into sentences; this keeps them only until the note is signed. Nothing goes into the note by itself: the
 *  clinician keeps whole sentences, one by one, and a sentence the two listeners heard differently only after saying which one is right. */
export class LiveListening {
  readonly runs = new Map<string, MedListenRun>();
  constructor(private readonly med: LiveMed, private readonly now: () => number) {}
  start(id: string, by: string, p: string, said_yes: boolean): MedR { if (!this.med.can(by, "note")) return mjNo("role"); if (!this.med.allows("listening")) return mjNo("not_here_yet"); if (!said_yes) return mjNo("needs_a_yes"); if (this.runs.has(id)) return mjNo("id_taken"); this.runs.set(id, { p, by, from: this.now(), lines: [], state: "on", signed: null }); return { ok: true }; }
  hear(id: string, l: MedLine): MedR { const r = this.runs.get(id); if (!r || r.state !== "on") return mjNo("not_listening"); if (l.other !== undefined && l.text !== undefined && medSame(l.text, l.other)) delete l.other; r.lines.push(l); return { ok: true }; }
  /** When the person says stop, what was heard goes at once; when the visit ends it waits for the signature. */
  stop(id: string, person_asked = false): MedR { const r = this.runs.get(id); if (!r || r.state !== "on") return mjNo("not_listening"); if (person_asked) this.drop(r); else r.state = "stopped"; return { ok: true }; }
  /** The clinician throws away everything that was heard. */
  forget(id: string, by: string): MedR { const r = this.runs.get(id); if (!r || r.state === "gone") return mjNo("not_listening"); if (by !== r.by) return mjNo("role"); this.drop(r); return { ok: true }; }
  /** The clinician says which of the two is right, or writes it themselves. */
  settle(id: string, by: string, line: string, right: "first" | "second" | { text: string }): MedR { const r = this.runs.get(id), l = r?.lines.find((x) => x.id === line); if (!r || !l || l.text === undefined) return mjNo("unknown"); if (by !== r.by) return mjNo("role"); if (typeof right === "object") { if (!right.text.trim()) return mjNo("empty"); l.text = right.text.trim(); l.fixed = true; } else if (right === "second") { if (l.other === undefined) return mjNo("unknown"); l.text = l.other; } delete l.other; return { ok: true }; }
  keep(id: string, by: string, line: string, on = true): MedR { const r = this.runs.get(id), l = r?.lines.find((x) => x.id === line); if (!r || !l || l.text === undefined) return mjNo("unknown"); if (by !== r.by) return mjNo("role"); if (on && l.other !== undefined) return mjNo("which_one"); l.kept = on; return { ok: true }; }
  /** The note from the sentences that were kept, word for word, in the order they were said. */
  signKept(id: string, by: string, own = ""): MedR<{ note: string }> { const r = this.runs.get(id); if (!r) return mjNo("not_ready"); return this.sign(id, by, r.lines.filter((l) => l.kept).map((l) => ({ say: l.who, value: l.text!, source: l.id })), own); }
  draft(id: string, facts: readonly MedFact[]): MedR<ReturnType<typeof medDraft>> { const r = this.runs.get(id); if (!r || r.state === "gone") return mjNo("not_listening"); if (!this.med.allows("assistant_draft")) return mjNo("not_here_yet"); return { ok: true, ...medDraft(facts, this.heard(r)) }; }
  /** Only the clinician of the visit signs, only facts that match what was heard; what they add themselves is their own words. */
  sign(id: string, by: string, facts: readonly MedFact[], own = ""): MedR<{ note: string }> {
    const r = this.runs.get(id); if (!r || r.state !== "stopped") return mjNo("not_ready"); if (by !== r.by) return mjNo("role");
    if (medDraft(facts, this.heard(r)).out.length) return mjNo("source");
    const text = [...facts.map((f) => `${f.say}: ${f.value} [${f.source}]`), own.trim()].filter(Boolean).join("\n"); if (!text) return mjNo("empty");
    const n = this.med.note(by, r.p, text); if (!n.ok) return n; r.signed = { facts: facts.map((f) => ({ ...f })), by }; this.drop(r); return { ok: true, note: n.id };
  }
  /** What nobody signed is deleted too. */
  tick(): number { let n = 0; for (const r of this.runs.values()) if (r.state !== "gone" && this.now() - r.from >= HEALTH_REG.listening.hours * 60) { this.drop(r); n++; } return n; }
  private heard(r: MedListenRun): Record<string, string> { return Object.fromEntries(r.lines.filter((l) => l.fact || (l.text !== undefined && l.other === undefined)).map((l) => [l.id, l.fact?.value ?? l.text!])); }
  private drop(r: MedListenRun): void { r.lines = []; r.state = "gone"; }
}

// ---- a plan by voice, for a phone with buttons only
export interface MedPlanLine { id: string; times: readonly number[] }
/** The spoken plan goes on only when the person has pressed back the right number of times a day for each medicine; two wrong tries call a person. */
export class LiveVoicePlan {
  private i = 0; private wrong = 0; readonly taken = new Map<string, "taken" | "missed">(); state: "asking" | "understood" | "call_a_person" = "asking";
  constructor(readonly plan: readonly MedPlanLine[]) { if (!plan.length) this.state = "understood"; }
  asks(): MedPlanLine | null { return this.state === "asking" ? this.plan[this.i]! : null; }
  press(times_a_day: number): boolean { const l = this.asks(); if (!l) return false; if (times_a_day === l.times.length) { this.wrong = 0; if (++this.i === this.plan.length) this.state = "understood"; return true; } if (++this.wrong === 2) this.state = "call_a_person"; return false; }
  /** What is due in these minutes of the day, never before the plan is understood. */
  due(day: number, from: number, to: number): string[] { return this.state !== "understood" ? [] : this.plan.flatMap((l) => l.times.filter((t) => t >= from && t < to).map((t) => `${l.id}/${day}/${t}`)).filter((k) => !this.taken.has(k)); }
  said(key: string, yes: boolean): boolean { const [id, day, t] = key.split("/"), l = this.plan.find((x) => x.id === id); if (this.state !== "understood" || !day || !l?.times.includes(Number(t)) || this.taken.get(key) === "taken") return false; this.taken.set(key, yes ? "taken" : "missed"); return true; }
  /** A dose is never doubled to catch up; the missed ones are told to the care team. */
  missed(): string[] { return [...this.taken].filter(([, v]) => v === "missed").map(([k]) => k); }
}

// ---- LynkAssist across services
export type MedAsked = { part: "allergies" | "medicines" | "tests" | "notes" | "vaccines" | "money" | "visit"; p: string } | { part: keyof typeof HEALTH_REG.assist.may_read } | { do: string };
export interface MedReply { answer: unknown; from: string | null; left_out: boolean; why: "role" | "never" | "off" | null; ignored: number }
/** It answers as the person asking and no further. What a document says is only ever read out, never obeyed. */
export function medAsk(med: LiveMed, by: string, q: MedAsked, o: { services?: Partial<Record<keyof typeof HEALTH_REG.assist.may_read, () => unknown>>; documents?: readonly { text: string; asks?: readonly string[] }[] } = {}): MedReply {
  const ignored = (o.documents ?? []).reduce((n, d) => n + (d.asks?.length ?? 0), 0), out = (why: MedReply["why"]): MedReply => ({ answer: null, from: null, left_out: true, why, ignored });
  if ("do" in q) return out((HEALTH_REG.assist.never as readonly string[]).includes(q.do) ? "never" : "role");
  const role = med.roleOf(by); if (!role) return out("role");
  if ("p" in q) {
    if (!(HEALTH_REG.roles[role] as readonly string[]).includes(q.part)) return out("role");
    const v = med.view(by, q.p); return v.ok ? { answer: v.parts[q.part], from: `record/${q.part}`, left_out: v.hidden > 0 && q.part === "notes", why: null, ignored } : out("role");
  }
  if (!(HEALTH_REG.assist.may_read[q.part] as readonly string[]).includes(role)) return out("role");
  const s = o.services?.[q.part]; return s ? { answer: s(), from: q.part, left_out: false, why: null, ignored } : out("off");
}
