/** LynkCCTV's case desk and live journey (CCTV UPDATE, master blueprint section 89; improvements 13 to 16; catalog/cctv.v1.json cases): a
 *  person follows somebody or something from camera to camera, keeps it as one case with its moments, notes and people, and gets a drafted
 *  story whose every sentence opens its own moment. It stands on LiveCameraWatch. It never says who somebody is and never that two
 *  sightings are the same one: a person decides that, each time. */
import { CCTV_RULES } from "./cctv.generated.js";
import type { LiveCameraWatch, CwSeen } from "./camwatchlive.js";
import { cmNo, cmOk } from "./camlive.js";
import type { CmRes } from "./camlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export type CsFactKind = (typeof CCTV_RULES.cases.facts)[number];
export type CsPart = (typeof CCTV_RULES.cases.parts)[number];
export type CsOutcome = (typeof CCTV_RULES.cases.outcomes)[number];
/** One thing in a case, with its time and the camera moment that shows it (null: nothing to see, such as a note). ref: the service's own record. */
export interface CsFact { id: string; kind: CsFactKind; t: number; camera: string | null; seen: string | null; from: string | null; ref: string; text: string; by: string }
/** A sentence of the story: made from one fact; a person says it is right, or writes it anew. */
export interface CsLine { fact: string; t: number; camera: string | null; right: boolean; changed: string; by: string | null }
export interface CsPerson { name: string; part: CsPart; note: string }
export interface CsCase { id: string; site: string; title: string; opened: number; by: string; trail: string[]; no: string[]; facts: CsFact[]; people: CsPerson[]; packs: string[]; story: CsLine[] | null; signed: { by: string; second: string | null; t: number; print: string } | null; closed: { t: number; by: string; outcome: CsOutcome; note: string } | null }
/** A door, a gate or a till that belongs on the same line of time; handed in by the service that owns it. */
export interface CsOther { kind: "sale" | "gate" | "door"; t: number; camera: string; ref: string }

export class LiveCameraCases {
  cases: CsCase[] = [];
  /** What LynkGate, LynkPOS and the doors say happened near a camera (their own records, never copied further). */
  others: CsOther[] = [];
  constructor(public w: LiveCameraWatch) {}

  private open_(id: string, by: string): { c: CsCase; no?: undefined } | { c?: undefined; no: CmRes } {
    const c = this.cases.find((q) => q.id === id), C = this.w.a.c; if (!c) return { no: cmNo("no_case") }; if (c.closed) return { no: cmNo("closed") }; if (!C.may(by, "operate")) return { no: cmNo("not_allowed") }; return { c };
  }
  private seen(id: string): CwSeen | undefined { return this.w.seen.find((s) => s.id === id); }

  /** A case begins with a title and, when there is one, the first sighting or alarm. */
  start(x: { site: string; title: string; seen?: string; alarm?: string }, by: string): CmRes {
    const C = this.w.a.c; if (!C.site(x.site)) return cmNo("no_site"); if (!C.may(by, "operate")) return cmNo("not_allowed"); if (!x.title.trim()) return cmNo("name_missing");
    const s = x.seen ? this.seen(x.seen) : undefined, a = x.alarm ? this.w.a.alarms.find((q) => q.id === x.alarm) : undefined; if ((x.seen && !s) || (x.alarm && !a)) return cmNo("not_found"); if (s && !C.can(by, s.camera, "recorded")) return cmNo("not_allowed");
    const c: CsCase = { id: C.id("cq"), site: x.site, title: x.title.trim(), opened: C.now(), by, trail: [], no: [], facts: [], people: [], packs: [], story: null, signed: null, closed: null }; this.cases.push(c); C.note("case_opened", by, c.id);
    if (a) this.put(c, { kind: "alarm", t: a.t, camera: a.camera, seen: null, from: null, ref: a.id, text: "" }, by); if (s) this.walk(c, s, by); return { ok: true, id: c.id };
  }
  private put(c: CsCase, f: Omit<CsFact, "id" | "by">, by: string): void { if (f.ref && c.facts.some((q) => q.kind === f.kind && q.ref === f.ref)) return; c.facts.push({ ...f, id: this.w.a.c.id("cf"), by }); c.facts.sort((p, q) => p.t - q.t || (p.id < q.id ? -1 : 1)); c.story = null; c.signed = null; }
  private walk(c: CsCase, s: CwSeen, by: string): void {
    const at = [...c.trail, s.id].map((id) => this.seen(id)!).sort((p, q) => p.from - q.from); c.trail = at.map((q) => q.id); c.facts = c.facts.filter((f) => f.kind !== "seen" && f.kind !== "went");
    at.forEach((q, i) => this.put(c, { kind: i ? "went" : "seen", t: q.from, camera: q.camera, seen: q.id, from: i ? at[i - 1]!.camera : null, ref: q.id, text: "" }, by));
  }
  /** Where it could have gone, or come from: sightings on the cameras next to both ends of the trail that nobody has answered yet. New ones
   *  join by themselves while it is going on. */
  offers(id: string, by: string): { id: string; same_plate: boolean; before: boolean }[] {
    const c = this.cases.find((q) => q.id === id), C = this.w.a.c; if (!c || c.closed || !c.trail.length) return [];
    const first = this.seen(c.trail[0]!)!, last = this.seen(c.trail.at(-1)!)!, free = (x: string): boolean => !c.trail.includes(x) && !c.no.includes(x);
    const back = this.w.seen.filter((s) => free(s.id) && s.to <= first.from && C.can(by, s.camera, "recorded") && this.w.next(s.id, by).some((n) => n.id === first.id));
    return [...this.w.next(last.id, by).filter((n) => free(n.id)).map((n) => ({ ...n, before: false })), ...back.map((s) => ({ id: s.id, same_plate: !!s.plate && s.plate === first.plate, before: true }))].slice(0, CCTV_RULES.follow.most);
  }
  /** A person looked: the same one, or another. */
  answer(id: string, seen: string, yes: boolean, by: string): CmRes {
    const { c, no } = this.open_(id, by); if (!c) return no; const s = this.seen(seen); if (!s || !this.offers(id, by).some((o) => o.id === seen)) return cmNo("not_found"); if (yes) this.walk(c, s, by); else c.no.push(seen); return { ok: true, id };
  }
  /** Taken back: from this sighting on, the trail was somebody else. */
  back(id: string, seen: string, by: string): CmRes {
    const { c, no } = this.open_(id, by); if (!c) return no; const i = c.trail.indexOf(seen); if (i < 0) return cmNo("not_found"); const keep = c.trail.slice(0, i).map((x) => this.seen(x)!); c.no.push(seen); c.trail = []; c.facts = c.facts.filter((f) => f.kind !== "seen" && f.kind !== "went"); c.story = null; c.signed = null; for (const s of keep) this.walk(c, s, by); return { ok: true, id };
  }
  /** Sales, gates and doors on the trail's own cameras while it was there: offered, and added only when a person says so. */
  around(id: string): CsOther[] {
    const c = this.cases.find((q) => q.id === id), P = CCTV_RULES.cases.moment_pad_s; if (!c) return [];
    return this.others.filter((o) => !c.facts.some((f) => f.kind === o.kind && f.ref === o.ref) && c.trail.some((x) => { const s = this.seen(x)!; return s.camera === o.camera && o.t >= s.from - P && o.t <= s.to + P; })).sort((p, q) => p.t - q.t);
  }
  add(id: string, o: { kind: "sale" | "gate" | "door"; ref: string }, by: string): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; const x = this.around(id).find((q) => q.kind === o.kind && q.ref === o.ref); if (!x) return cmNo("not_found"); this.put(c, { kind: x.kind, t: x.t, camera: x.camera, seen: null, from: null, ref: x.ref, text: "" }, by); return { ok: true, id }; }
  note(id: string, text: string, by: string, t?: number): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; if (!text.trim()) return cmNo("reason_missing"); const at = t ?? this.w.a.c.now(); if (!cmOk(at) || at > this.w.a.c.now()) return cmNo("times"); this.put(c, { kind: "note", t: at, camera: null, seen: null, from: null, ref: "", text: text.trim() }, by); return { ok: true, id }; }
  person(id: string, p: CsPerson, by: string): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; if (!p.name.trim()) return cmNo("name_missing"); c.people.push({ ...p, name: p.name.trim() }); return { ok: true, id }; }
  /** Every moment of the case kept from being deleted, and packed with its fingerprints. */
  keep(id: string, by: string, second: string | null = null): CmRes {
    const { c, no } = this.open_(id, by), C = this.w.a.c, P = CCTV_RULES.cases.moment_pad_s; if (!c) return no; const L = c.facts.filter((f) => f.camera); if (!L.length) return cmNo("nothing_recorded");
    const x = { cameras: [...new Set(L.map((f) => f.camera!))], start: Math.min(...L.map((f) => f.t)) - P, end: Math.min(C.now(), Math.max(...L.map((f) => { const s = f.seen ? this.seen(f.seen) : null; return s ? s.to : f.t; })) + P), reason: c.title }; const k = C.lock({ ...x, days: CCTV_RULES.cases.moment_days }, by); if (!k.ok) return k; const p = C.pack(x, by, second); if (p.ok) c.packs.push(p.id!); return p;
  }

  // ---- the story
  /** One sentence for each fact, in order. It is a draft: nothing in it counts before a person has checked it against its moment. */
  draft(id: string, by: string): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; if (!c.facts.length) return cmNo("nothing"); c.story = c.facts.map((f) => ({ fact: f.id, t: f.t, camera: f.camera, right: false, changed: "", by: null })); c.signed = null; return { ok: true, id }; }
  /** The person watched the moment: the sentence is right, or this is what really happened. */
  check(id: string, fact: string, right: boolean, words: string, by: string): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; const l = c.story?.find((q) => q.fact === fact); if (!l) return cmNo("not_found"); if (!right && !words.trim()) return cmNo("reason_missing"); l.right = true; l.changed = right ? "" : words.trim(); l.by = by; c.signed = null; return { ok: true, id }; }
  leaveOut(id: string, fact: string, by: string): CmRes { const { c, no } = this.open_(id, by); if (!c) return no; if (!c.story?.some((q) => q.fact === fact)) return cmNo("not_found"); c.story = c.story.filter((q) => q.fact !== fact); c.signed = null; return { ok: true, id }; }
  private print(c: CsCase): string { return shaHex(sha256(shaUtf8(JSON.stringify([c.id, c.title, c.story, c.facts, c.people, c.packs])))); }
  sign(id: string, by: string, second: string | null = null): CmRes {
    const { c, no } = this.open_(id, by), C = this.w.a.c; if (!c) return no; if (!C.may(by, "decide")) return cmNo("needs_manager"); if (!c.story?.length) return cmNo("nothing"); if (c.story.some((l) => !l.right)) return cmNo("not_checked");
    if (C.site(c.site)!.two && (!second || second === by || !C.may(second, "operate"))) return cmNo("needs_second"); c.signed = { by, second, t: C.now(), print: this.print(c) }; C.note("case_signed", by, id); return { ok: true, id };
  }
  /** Is the story still the one that was signed? */
  genuine(id: string): boolean { const c = this.cases.find((q) => q.id === id); return !!c?.signed && c.signed.print === this.print(c); }
  close(id: string, outcome: CsOutcome, note: string, by: string): CmRes { const { c, no } = this.open_(id, by), C = this.w.a.c; if (!c) return no; if (!C.may(by, "decide")) return cmNo("needs_manager"); if (!note.trim()) return cmNo("reason_missing"); c.closed = { t: C.now(), by, outcome, note: note.trim() }; C.note("case_closed", by, id); return { ok: true, id }; }
}
