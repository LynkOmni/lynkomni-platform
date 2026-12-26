/** What LynkHR and LynkAttend show a person of their own work (SIX SERVICES UPDATE 69.3, build section 7; account.lynkomni.com/work):
 *  frozen copies read from the real engines (ts/src/workforcelive.ts, ts/src/paylive.ts) at this moment, for that person alone. Never a
 *  colleague's leave, pay or details: only the name of who offers a shift, and who works the same day and could take one. */
import type { LiveWorkforce } from "./workforcelive.js";
import type { LivePay } from "./paylive.js";
import { HR } from "./hr.generated.js";

export interface MwLeave { kind: string; /** null: no yearly number, asked for when needed. */ left: number | null; taken: number; asked: number }
export interface MwRequest { id: string; kind: string; from: string; to: string; half: number; state: string; reason: string }
export interface MwShift { id: string; day: string; start: number; end: number; rest: number }
export interface MwView {
  employer: string; job: string; unit: string; manager: string; week: readonly string[]; holidays: readonly string[]; leave: readonly MwLeave[]; requests: readonly MwRequest[];
  shifts: readonly (MwShift & { offered: string })[]; open: readonly (MwShift & { mine: boolean })[]; offers: readonly (MwShift & { swap: string; from: string })[];
  colleagues: readonly { id: string; name: string }[]; steps: readonly { step: string; done: boolean }[]; courses: readonly { name: string; lapsed: string | null }[];
}
export function mwView(w: LiveWorkforce, pay: LivePay, person: string, employer: string): MwView | null {
  const day = w.today(), at = w.placed(person, day), e = w.person(person), pol = w.policyFor(person, day); if (!at || !e) return null;
  const shift = (s: { id: string; day: string; start: number; end: number; breakMinutes: number }): MwShift => ({ id: s.id, day: s.day, start: s.start, end: s.end, rest: s.breakMinutes }), F = Object.freeze;
  const name = (id: string | null): string => (id ? w.person(id)?.name ?? "" : ""), soon = <T extends { day: string; start: number }>(list: readonly T[]): T[] => list.filter((s) => s.day >= day).sort((a, b) => (a.day === b.day ? a.start - b.start : a.day < b.day ? -1 : 1));
  const offered = (id: string): string => { const x = pay.swaps.find((s) => s.shift === id && (s.state === "asked" || s.state === "accepted")); return x ? name(x.to) : ""; };
  return F({
    employer, job: w.position(at.position)?.title ?? "", unit: w.unit(at.unit)?.name ?? "", manager: name(at.manager), week: F([...(pol?.week ?? [])]), holidays: F([...(pol?.holidays ?? [])]),
    leave: F(Object.entries(pol?.kinds ?? {}).map(([kind, r]) => { const b = w.balance(person, kind, day); return F({ kind, left: r.perYear === null ? null : b.available, taken: b.taken, asked: b.asked }); })),
    requests: F(w.leave.filter((q) => q.person === person && q.to >= day).map((q) => F({ id: q.id, kind: q.kind, from: q.from, to: q.to, half: q.half, state: q.state, reason: q.reason }))),
    shifts: F(soon(pay.shifts.filter((s) => s.person === person)).map((s) => F({ ...shift(s), offered: offered(s.id) }))),
    open: F(soon(pay.openShifts.filter((s) => s.state === "open" || (s.state === "claimed" && s.claimant === person))).map((s) => F({ ...shift(s), mine: s.claimant === person }))),
    offers: F(pay.swaps.filter((x) => x.to === person && x.state === "asked").flatMap((x) => { const s = pay.shifts.find((y) => y.id === x.shift); return s && s.day >= day ? [F({ ...shift(s), swap: x.id, from: name(x.from) })] : []; })),
    colleagues: F([...w.placedOn(day).values()].filter((p) => p.id !== person && p.unit === at.unit && !p.away).map((p) => F({ id: p.id, name: p.name }))),
    steps: F((HR.checklists.joining as readonly { id: string }[]).map((s) => F({ step: s.id, done: e.joining.includes(s.id) }))),
    courses: F(w.gaps(person).filter((g) => g.person === person).map((g) => F({ name: w.courses.find((c) => c.id === g.course)?.name ?? "", lapsed: g.lapsed }))),
  });
}
