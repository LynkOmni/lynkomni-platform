/** LynkAssist in LynkMotion, LynkTrace, LynkGuard and LynkSentry (section 7B; the actions and their "never" lines are in
 *  catalog/assist.v1.json). Each skill only reads its own service's engine and gives back facts, each with the record it came from; the
 *  screen puts them into words. Nothing here changes a record: a draft is put in the box for the person to check and keep.
 *  Never here: where a person is, a word about a driver, "safe", theft mode, a safe stop, closing an incident or calling the police. */
import type { LiveAir } from "./airlive.js";
import type { GdAlarmName, LiveGuard } from "./guardlive.js";
import type { LiveMotion } from "./motionlive.js";
import type { LiveSea } from "./sealive.js";
import type { LiveSentry, SnIncident } from "./sentrylive.js";
import type { LiveTrace, TrArrival, TrNext, TrProblem } from "./tracelive.js";
import { GUARDING } from "./guarding.generated.js";

export interface MaFact { what: "unsafe" | "service_due" | "service_soon" | "paper"; about: string; /** The paper or service it is about. */ detail: string; /** Days left; below nothing is days over. */ days: number | null; source: string }
const MA_SOON = 30, MA_ORDER = { unsafe: 0, service_due: 1, paper: 2, service_soon: 3 } as const;
const maDays = (ends: string, today: string): number => Math.round((Date.parse(ends) - Date.parse(today)) / 86_400_000);
const maSort = (f: MaFact[]): MaFact[] => f.sort((a, b) => Number((a.days ?? 0) >= 0 && a.what === "paper") - Number((b.days ?? 0) >= 0 && b.what === "paper") || MA_ORDER[a.what] - MA_ORDER[b.what] || (a.days ?? 0) - (b.days ?? 0) || (a.source < b.source ? -1 : 1));
interface MaPaper { person?: string; of?: string; kind: string; ends: string; id?: string }
/** Papers that have ended or end within a month; one already renewed is left out. */
function maPapers(list: readonly MaPaper[], today: string, about: (x: MaPaper) => string | null): MaFact[] {
  const who = (x: MaPaper): string => x.of ?? x.person ?? "";
  return list.filter((d) => maDays(d.ends, today) <= MA_SOON && !list.some((n) => who(n) === who(d) && n.kind === d.kind && n.ends > d.ends))
    .flatMap((d) => { const a = about(d); return a === null ? [] : [{ what: "paper" as const, about: a, detail: d.kind, days: maDays(d.ends, today), source: d.id ?? `${who(d)}/${d.kind}` }]; });
}
/** What needs somebody in the fleet, worst first. Only vehicles and things: a driver's own licence is left to the driver and the manager's page. */
export function maLand(M: LiveMotion, today: string): MaFact[] {
  const name = (id: string): string => M.unit(id)?.name ?? "";
  const faults = M.checks.flatMap((c) => c.faults.filter((x) => x.fault === "unsafe" && !x.cleared_by).map((x) => ({ what: "unsafe" as const, about: name(c.unit), detail: x.note, days: null, source: c.id })));
  const service = M.due().filter((d) => d.state !== "ok").map((d) => ({ what: d.state === "due" ? "service_due" as const : "service_soon" as const, about: name(d.unit), detail: d.name, days: null, source: d.plan }));
  return maSort([...faults, ...service, ...maPapers(M.docs, today, (d) => name(d.of!) || null)]);
}
export function maSea(S: LiveSea, today: string): MaFact[] { return maSort(maPapers(S.certificates, today, (d) => d.person!)); }
export function maAir(A: LiveAir, today: string): MaFact[] {
  const name = (id: string): string => A.craft(id)?.name ?? "";
  const grounded = A.defects.filter((d) => d.grounding && !d.released_by).map((d) => ({ what: "unsafe" as const, about: name(d.craft), detail: d.text, days: null, source: d.id }));
  const due = A.crafts.flatMap((c) => A.due(c.id).filter((d) => d.state !== "ok").map((d) => ({ what: d.state === "due" ? "service_due" as const : "service_soon" as const, about: c.name, detail: d.name, days: null, source: d.id })));
  return maSort([...grounded, ...due, ...maPapers(A.certificates, today, (d) => d.person!)]);
}

export type MaWhy = "left_late" | "running_late" | "usual_slower";
/** Why a shipment is late or stuck, and the steps that fit. Null: it is delivered, or nothing speaks for a delay. */
export function maTrace(T: LiveTrace, shipment: string): { why: MaWhy[]; problem: TrProblem | null; missing: number[]; next: readonly TrNext[]; from: TrArrival["from"] } | null {
  const v = T.receiverView(shipment), a = T.arrival(shipment), s = T.get(shipment);
  if (!v || !a || !s || v.step === "delivered") return null;
  const why = a.reasons.filter((r): r is MaWhy => r === "left_late" || r === "running_late" || r === "usual_slower"), p = s.issues.find((i) => i.ended === null) ?? null;
  const missing = T.pieces(shipment).filter((x) => x.missing).map((x) => x.piece);
  return why.length || p || missing.length ? { why, problem: p?.problem ?? null, missing, next: p && p.next === null ? v.choices : [], from: a.from } : null;
}

export type MaStep = "look" | "last_place" | "was_you" | "mark_stolen" | "police_is_yours";
/** What an alarm asks of the owner, in order. A silent tracker is looked for first; nothing is ever called a theft here. */
export function maGuard(G: LiveGuard, unit: string): { alarm: GdAlarmName; source: string; steps: MaStep[] } | null {
  const a = G.alarms.filter((x) => x.unit === unit && !x.ended).at(-1), i = G.item(unit);
  if (!a || !i) return null;
  return { alarm: a.alarm, source: a.id, steps: i.theft ? ["police_is_yours"] : [a.alarm === "gone_silent" ? "last_place" : "look", "was_you", "mark_stolen"] };
}

/** The facts of a hand-over note: what it is, every kind of alarm once, how many, who has it and the last note written by a person. */
export function maHandOver(S: LiveSentry, id: string): { kind: SnIncident["kind"]; alarms: GdAlarmName[]; count: number; has: string | null; last: string; opened: number } | null {
  const i = S.incident(id);
  if (!i || i.closed) return null;
  return { kind: i.kind, alarms: [...new Set(i.alarms.map((a) => a.alarm))], count: i.alarms.length, has: i.has, last: i.steps.filter((s) => s.what === "note").at(-1)?.text ?? "", opened: i.opened };
}
/** What the figures of a closed incident say: someone took it at once, or the wait to look at. Never who. */
export function maReview(S: LiveSentry, id: string): { quick: boolean; told_s: number; had_s: number | null; closed_s: number } | null {
  const r = S.review(id), i = S.incident(id);
  if (!r || !i?.closed || r.told_s === null || r.closed_s === null) return null;
  return { quick: r.had_s !== null && r.had_s <= GUARDING.incidents.step_s, told_s: r.told_s, had_s: r.had_s, closed_s: r.closed_s };
}
