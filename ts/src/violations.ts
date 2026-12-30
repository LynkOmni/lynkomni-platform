/** WARNING's rules (owner, locked 2026-12-30; catalog/violations.v1.json), on top of LynkSafety: which step fits a violation, what still counts,
 *  how long to put it right, appeals, the lesson and a new start. The port of core/violations.py; contract/vectors/violations.v1.json proves they
 *  agree (`python3 tools/violations_vectors.py` after a change). It only proposes: a person decides. Times are whole minutes since 1970 (UTC). */
import { VIOLATION_RULES } from "./violations.generated.js";

const VR = VIOLATION_RULES;
export type VoId = keyof typeof VR.violations;
export type VoService = (typeof VR.services)[number];
export type VoStep = keyof typeof VR.steps;
export type VoSeverity = keyof typeof VR.severities;
export type VoAction = keyof typeof VR.actions;
export type VoState = "on" | "fixed" | "learned" | "overturned";
export type VoStanding = "good" | "attention" | "limited" | "suspended";
export interface VoMark { id: string; violation: VoId; service: VoService; step: VoStep; days: number; at: number; state: VoState; group: string }
export interface VoAsk { violation: VoId; service: VoService; at: number; joined: number; marks: readonly VoMark[]; published?: number | null; group?: string; because?: string }
export interface VoProposal { step: VoStep | null; days: number; fix_by: number | null; why: string }

const VO_DAY = 1440;
export const VO_STEPS = Object.keys(VR.steps) as VoStep[];
export const voRank = (s: VoStep): number => VO_STEPS.indexOf(s);
interface StepRule { counts: boolean; keep_days: number; people: number; blocks: boolean; days?: readonly number[] }
interface SeverityRule { start: VoStep; highest: VoStep; fix_days: number; others_count: boolean; lenient: boolean; old_counts: boolean }
interface VoRule { severity: VoSeverity; reason: string; on: "all" | readonly string[]; fix: string; actions: readonly VoAction[] }
export const voStep = (s: VoStep): StepRule => VR.steps[s];
export const voRule = (v: VoId): VoRule => VR.violations[v];
const voSeverity = (v: VoId): SeverityRule => VR.severities[voRule(v).severity];
export function voApplies(v: VoId, service: VoService): boolean { const d = v in VR.violations ? voRule(v) : null; return !!d && (VR.services as readonly string[]).includes(service) && (d.on === "all" || d.on.includes(service)); }
/** What can go wrong in a service, in the register's order. */
export const voForService = (service: VoService): VoId[] => (Object.keys(VR.violations) as VoId[]).filter((v) => voApplies(v, service));
export const voKeepsUntil = (m: VoMark): number => m.at + voStep(m.step).keep_days * VO_DAY;
/** Does this step still raise the next one? Never a reminder, one put right in time, taken away or overturned. */
export const voCounts = (m: VoMark, at: number): boolean => voStep(m.step).counts && m.state === "on" && m.at <= at && at < voKeepsUntil(m);
const voLimits = (marks: readonly VoMark[], service: VoService, at: number): number => marks.filter((m) => m.step === "limit" && m.service === service && voCounts(m, at)).length;

function kindStart(v: VoId, at: number, joined: number, marks: readonly VoMark[]): boolean {
  const k = VR.kind_start;
  if (marks.some((m) => m.violation === v && m.step === "reminder" && m.at > at - VR.steps.reminder.keep_days * VO_DAY)) return false;
  if (at - joined < k.new_days * VO_DAY) return true;
  return at - joined >= k.clean_days * VO_DAY && !marks.some((m) => voStep(m.step).counts && m.state !== "overturned" && m.at > at - k.clean_days * VO_DAY);
}

/** The step LynkOmni proposes. step null: nothing is held against anyone, and why says it. */
export function voPropose(x: VoAsk): VoProposal {
  const none = (why: string, fix_by: number | null = null): VoProposal => ({ step: null, days: 0, fix_by, why });
  if (!voApplies(x.violation, x.service)) return none("not_here");
  if ((VR.never_counts as readonly string[]).includes(x.because ?? "")) return none(x.because!);
  const s = voSeverity(x.violation), name = voRule(x.violation).severity, { at, marks } = x;
  const fix_by = s.fix_days && voRule(x.violation).fix !== "none" ? at + s.fix_days * VO_DAY : null;
  if (x.group && marks.some((m) => m.group === x.group && m.violation === x.violation && m.service === x.service && m.state !== "overturned")) return none("same_mistake", fix_by);
  if (x.published !== undefined && x.published !== null && !s.old_counts && at - x.published > VR.old_days * VO_DAY) return none("old", fix_by);
  const severe = (m: VoMark): boolean => voRule(m.violation).severity === "severe";
  const here = marks.filter((m) => voCounts(m, at) && (m.service === x.service || severe(m)));
  const same = here.filter((m) => m.violation === x.violation && m.service === x.service), others = s.others_count ? here.filter((m) => !same.includes(m)) : [];
  const start = voRank(s.start); let got = start, why = "first";
  const late = marks.some((m) => m.violation === x.violation && m.service === x.service && m.step === "reminder" && m.state === "on" && m.at + s.fix_days * VO_DAY < at && at < voKeepsUntil(m));
  if (late && start === voRank("reminder")) { got = voRank("warning"); why = "not_put_right"; }
  const before = same.length ? same : others.length >= VR.others_rise || others.some(severe) ? others : [], lengths = VR.steps.limit.days, had = voLimits(marks, x.service, at);
  if (before.length) {
    const top = Math.max(...before.map((m) => voRank(m.step))), up = top === voRank("limit") && had < lengths.length ? top : top + 1;
    if (up > got || (up === got && top >= start)) { got = up; why = same.length ? "again" : "others"; }
  }
  if (got === voRank("warning") && why === "first" && s.lenient && kindStart(x.violation, at, x.joined, marks)) { got = voRank("reminder"); why = "kind_start"; }
  got = Math.min(got, voRank(s.highest)); const step = VO_STEPS[got]!;
  const days = step === "limit" ? lengths[Math.min(had, lengths.length - 1)]! : step === "suspended" ? VR.steps.suspended.days[0] : 0;
  return { step, days, fix_by, why: name === "severe" && why === "first" ? "severe" : why };
}

/** The person who decides may always go lower; higher only a lead with a reason. "" is yes. */
export const voMayChoose = (proposed: VoStep | null, chosen: VoStep | null, lead: boolean, reason: string): "" | "lead" | "reason" =>
  chosen === null || (proposed !== null && voRank(chosen) <= voRank(proposed)) ? "" : !lead ? "lead" : reason.trim() ? "" : "reason";
export const voHighest = (v: VoId): VoStep => voSeverity(v).highest;
/** Does the step stop something now? */
export const voInForce = (m: VoMark, at: number, lifted = false): boolean => voStep(m.step).blocks && m.state !== "overturned" && !lifted && at >= m.at && (m.days === 0 || at < m.at + m.days * VO_DAY);
/** The new day to put it right by, or null when it may not be asked for. */
export function voMoreTime(v: VoId, asked: number, fix_by: number | null): number | null { const s = voSeverity(v); return fix_by === null || asked >= VR.more_time.times || s.old_counts ? null : fix_by + s.fix_days * VO_DAY; }
/** learned: when this person last took a warning for the same violation away with a lesson. */
export const voLessonOk = (m: VoMark, at: number, learned: number | null): boolean => (VR.lesson.steps as readonly string[]).includes(m.step) && voCounts(m, at) && (learned === null || at - learned >= VR.lesson.every_days * VO_DAY);
/** Stage 1 counts from the decision, stage 2 from the refusal of the first. */
export const voMayAppeal = (stage: number, start: number, at: number): boolean => (stage === 1 || stage === 2) && start <= at && at <= start + (stage === 1 ? VR.appeal.first_days : VR.appeal.second_days) * VO_DAY;
export const voAnswerBy = (step: VoStep, asked: number): number => asked + (voStep(step).blocks ? VR.appeal.hours_blocked : VR.appeal.hours) * 60;
/** LynkOmni missed its own time: the step is lifted until the answer, except for severe danger. */
export const voLifted = (v: VoId, step: VoStep, asked: number | null, answered: boolean, at: number): boolean =>
  VR.appeal.lift_when_late && !answered && asked !== null && voStep(step).blocks && !(VR.appeal.never_lift as readonly string[]).includes(voRule(v).severity) && at > voAnswerBy(step, asked);
/** The first moment a new start may be asked for, or null when never. */
export function voNewStartFrom(v: VoId, closed: number, refused: number | null): number | null {
  const n = VR.new_start; if ((n.never as readonly string[]).includes(voRule(v).severity)) return null;
  const first = closed + n.after_days * VO_DAY; return refused === null ? first : Math.max(first, refused + n.again_days * VO_DAY);
}
/** One word for Account standing. */
export function voStanding(marks: readonly VoMark[], at: number): VoStanding {
  const on = marks.filter((m) => m.state === "on"), now = on.filter((m) => voInForce(m, at));
  return now.some((m) => m.step === "suspended" || m.step === "closed") ? "suspended" : now.some((m) => m.step === "limit") ? "limited" : on.some((m) => voCounts(m, at)) ? "attention" : "good";
}
