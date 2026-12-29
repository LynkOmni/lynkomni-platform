/** LynkSchool joined with the other services (build section 9B; connections school-inv, school-academy and school-attend; rules in
 *  catalog/school.v1.json links): fees become invoices, LynkAcademy shares one list of learners and gives quiz results back as proposed
 *  marks, and somebody who was in a live class or checked in is marked present. Every other service is a door handed in. What it tells
 *  the cloud holds references only. */
import { SCHOOL } from "./school.generated.js";
import type { LiveAcademy } from "./academylive.js";
import type { LkInvoicer, LkRate } from "./propertylinks.js";
import type { LiveFees } from "./schoolfees.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SLK = SCHOOL.links, slNo = (why: string): ScRes => ({ ok: false, why });
/** LynkAcademy as LynkSchool sees it: the list of people, a result, and who was in a live class. Nothing else is read or written there. */
export interface SkAcademy {
  unit(id: string): void;
  person(p: { id: string; name: string; adult: boolean; unit: string; extra: number; left: string | null }): "new" | "changed" | "same";
  /** A finished paper that no longer waits for anybody: its points out of its points. */
  result(person: string, course: string, lesson: string): { points: number; of: number } | null;
  /** Who was there for most of a live class, once it is over. */
  there(live: string): string[] | null;
}
export function skAcademyFor(A: LiveAcademy, day: () => string): SkAcademy {
  return {
    unit: (id) => { A.addUnit(id); },
    person: (p) => {
      const was = A.people.get(p.id); if (!was) { if (p.left) return "same"; A.addPerson({ id: p.id, name: p.name, role: "learner", adult: p.adult, unit: p.unit, extra: p.extra }); return "new"; }
      if (was.name === p.name && was.unit === p.unit && was.extra === p.extra && was.left === p.left && was.adult === p.adult) return "same"; Object.assign(was, p); return "changed";
    },
    result: (person, course, lesson) => {
      const done = (A.enrol(person, course)?.tries ?? []).filter((t) => t.lesson === lesson && t.sent && !t.void && t.mark && !t.mark.open.length && t.flags.every((f) => f.settled !== null || f.why === "late_answers"));
      const best = done.reduce<(typeof done)[number] | null>((a, t) => (!a || t.mark!.bp > a.mark!.bp ? t : a), null); return best ? { points: best.mark!.earned[0], of: best.mark!.earned[1] } : null;
    },
    there: (live) => { const l = A.lives.find((x) => x.id === live); return l?.over ? A.endLive(live, l.start + l.minutes * 60_000, day()).present : null; },
  };
}

/** What the cloud writes (services/school.py linked). `ref` only keeps the same thing from being written twice; it never goes into an event. */
export type SkTold = { ref: string; event: "FeeInvoiced" | "ClassSynced" | "MarkProposed" | "LessonAttended"; refs: Record<string, string | number> };   // as the contract holds them: counts, a class's own label and fingerprints, never a learner
export class LiveSchoolLinks {
  sent: Record<string, { id: string; amount: number }> = {}; carried: string[] = []; told: SkTold[] = [];
  constructor(readonly s: LiveSchool, readonly f: LiveFees, private d: { inv?: LkInvoicer; readonly academy?: SkAcademy | undefined; extra?: (learner: string) => number } = {}) {}
  private tell(event: SkTold["event"], ref: string, refs: SkTold["refs"]): void { this.told.push({ ref, event, refs }); }

  // ---- fees become invoices ----
  /** The family's name on its invoices: the people the school may write to, or a grown learner. */
  payer(family: string): string { const g = this.s.guardians.filter((x) => x.household === family && x.limit !== "no_contact").map((x) => x.person); return [...new Set(g)].join(", ") || this.s.learner(family)?.name || family; }
  /** Everything not yet in LynkInv goes across: bills, then payments that count. Run twice, nothing happens twice. */
  toInv(by: string, rate: LkRate | null = null): ScRes & { bills: number; pays: number; left: { bill: string; why: string }[] } {
    const out = { ok: true, bills: 0, pays: 0, left: [] as { bill: string; why: string }[] }, inv = this.d.inv, f = this.f;
    if (!inv) return { ...out, ...slNo("not_joined") }; if (!this.s.can(by, SLK.inv.set)) return { ...out, ...slNo("not_allowed") };
    for (const b of f.bills) {
      if (this.sent[b.id] || b.total <= 0) continue;
      const r = inv.bill({ customer: this.payer(b.family), currency: f.currency, text: `${this.s.learner(b.learner)!.name} · ${this.s.term(b.term)?.name ?? ""}`, amount: b.total, ref: b.id, rate }, by);
      if (r.ok) { this.sent[b.id] = { id: r.id!, amount: b.total }; b.invoice = inv.number(r.id!); out.bills++; this.tell("FeeInvoiced", b.id, { amount: b.total, currency: f.currency }); } else out.left.push({ bill: b.id, why: r.why ?? "" });
    }
    for (const p of f.pays) {
      if (p.state !== "confirmed" || this.carried.includes(p.id)) continue; const first = f.bills.find((b) => b.family === p.family && this.sent[b.id]), named = p.put.map((x) => (this.sent[x.bill] ? inv.number(this.sent[x.bill]!.id) : null));
      if (!first || named.some((x) => !x)) continue;
      if (inv.paid({ id: this.sent[first.id]!.id, amount: p.amount, way: SLK.inv.ways[p.way] as "cash" | "card", ref: p.id, invoices: named as string[] }, by).ok) { this.carried.push(p.id); out.pays++; }
    }
    return out;
  }

  // ---- one list with LynkAcademy ----
  /** The same classes and learners there as here. Who left is marked so there and keeps what they learned. */
  sync(by: string): ScRes & { classes: number; added: number; changed: number } {
    const out = { ok: true, classes: 0, added: 0, changed: 0 }, A = this.d.academy; if (!A) return { ...out, ...slNo("not_joined") }; if (!this.s.can(by, SLK.academy.set)) return { ...out, ...slNo("not_allowed") };
    for (const c of this.s.classes) A.unit(c.id); const touched = new Set<string>();
    for (const l of this.s.learners) {
      const cls = l.cls ?? ""; if (l.state === "applied") continue;
      const r = A.person({ id: l.id, name: l.name, adult: l.adult, unit: cls, extra: Math.ceil((this.d.extra?.(l.id) ?? 0) / 100), left: l.left?.day ?? null }); if (r === "new") out.added++; if (r === "changed") out.changed++; if (r !== "same" && cls) touched.add(cls);
    }
    out.classes = touched.size; for (const c of touched) this.tell("ClassSynced", `${c}|${this.s.today()}|${out.added}|${out.changed}|${this.s.roll(c).length}`, { class: this.s.cls(c)!.name, learners: this.s.roll(c).length }); return out;
  }
  /** The results of a LynkAcademy quiz or exam for a piece of work, as proposed marks. Nothing is scaled, nobody is guessed. */
  results(by: string, work: string, course: string, lesson: string): ScRes & { proposed: number; none: string[] } {
    const out = { ok: true, proposed: 0, none: [] as string[] }, A = this.d.academy, w = this.s.works.find((x) => x.id === work); if (!A) return { ...out, ...slNo("not_joined") };
    if (!w || !this.s.cls(w.cls)?.subjects.some((x) => x.subject === w.subject && x.teacher === by)) return { ...out, ...slNo("not_allowed") };
    const got = this.s.roll(w.cls).map((l) => ({ l: l.id, r: A.result(l.id, course, lesson) })); if (got.some((x) => x.r && x.r.of !== w.max)) return { ...out, ...slNo("max_differs") };
    for (const { l, r } of got) { if (!r) { out.none.push(l); continue; } const had = this.s.markOf(work, l); if (had?.state === "proposed" && had.points === r.points) continue; if (this.s.propose("lynkacademy", work, l, r.points).ok) { out.proposed++; this.tell("MarkProposed", `${work}|${l}|${r.points}`, { class: this.s.cls(w.cls)!.name, proposal: shaHex(sha256(shaUtf8(`${work}|${l}|${r.points}`))) }); } }
    return out;
  }

  // ---- who was there ----
  /** Those who were in a live class, or checked in through LynkAttend, are marked present. Anyone else is left for the teacher. */
  attended(by: string, cls: string, day: string, part: number, there: readonly string[], source: (typeof SLK.register.sources)[number]): ScRes & { marked: number; left: string[] } {
    const out = { ok: true, marked: 0, left: [] as string[] }, here = new Set(there); if (!(SLK.register.sources as readonly string[]).includes(source)) return { ...out, ...slNo("not_allowed") };
    for (const l of this.s.open(cls, day, part)) { if (!here.has(l)) { out.left.push(l); continue; } const r = this.s.tick(by, cls, day, l, "present", "", part); if (!r.ok) return { ...out, ...slNo(r.why ?? "") }; out.marked++; }
    if (out.marked) { const m = Object.values(this.s.session(cls, day, part)?.ticks ?? {}).map((x) => x.at(-1)?.mark); this.tell("LessonAttended", `${cls}|${day}|${part}|${m.length}`, { class: this.s.cls(cls)!.name, present: m.filter((x) => x === "present" || x === "late").length, absent: m.filter((x) => x === "absent").length }); }
    return out;
  }
  liveClass(by: string, cls: string, day: string, part: number, live: string): ReturnType<LiveSchoolLinks["attended"]> { const t = this.d.academy?.there(live); return t ? this.attended(by, cls, day, part, t, "lynkacademy") : { ...slNo(this.d.academy ? "not_open" : "not_joined"), marked: 0, left: [] }; }
}
/** What a school can choose from in LynkAcademy: its finished papers and its live classes that are over, each with a label. */
export interface SkSource { door: SkAcademy; papers(): { course: string; lesson: string; label: string }[]; lives(): { id: string; label: string }[] }
export function skSourceFor(A: LiveAcademy, day: () => string, say: (x: string) => string): SkSource {
  return { door: skAcademyFor(A, day), papers: () => A.courses.flatMap((c) => (c.versions.at(-1)?.lessons ?? []).filter((l) => l.kind === "quiz" || l.kind === "exam").map((l) => ({ course: c.id, lesson: l.id, label: `${say(c.title)} · ${say(l.title)}` }))),
    lives: () => A.lives.filter((l) => l.over).map((l) => ({ id: l.id, label: `${say(A.course(l.course)?.title ?? "")} · ${new Date(l.start).toISOString().slice(0, 10)}` })) };
}
