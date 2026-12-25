/** LynkCheck's flows on a device (CHECK UPDATE, blueprint 117.4; the TypeScript port of core/checkcases.py flow_problem, level, steps_for and
 *  practice, with the plan limits and versions of services/check_cases.py): which steps are asked, in which order, for each country and
 *  at a higher risk. A level only adds steps, it never passes or fails anyone; practice asks nobody and pays nothing. */
import { CHECKS_REG } from "./checks.generated.js";
import type { KdRole, KdSaid } from "./checklive.js";

const KF_REG = CHECKS_REG.cases;
const KF_PLANS = CHECKS_REG.plans as Record<string, { flows: number | null; levels: boolean }>;
export const KF_STEPS = KF_REG.steps.map((s) => s.id as string);
export const KF_LEVELS = KF_REG.levels as readonly string[];
export const KF_TEMPLATES = KF_REG.templates as Record<string, readonly string[]>;
export const KF_QUIET = KF_REG.quiet_days as { least: number; most: number };
const KF_STEP = new Map(KF_REG.steps.map((s) => [s.id as string, s as { sensitive?: boolean; law?: boolean }]));
export const kfLaw = (step: string): boolean => !!KF_STEP.get(step)?.law;
export interface KfFlow { name: string; steps: string[]; more?: Record<string, string[]>; countries?: Record<string, string[]>; keep_months: number; quiet_days?: number; payer: string }
export type KfKept = KfFlow & { id: string; version: number };
export type KfPerson = "clear" | "unclear" | "wrong";
export interface KfTry { level: string; steps: { step: string; result: string }[]; law: string[]; result: string }

/** What is wrong with a flow, or null. */
export function kfProblem(f: Partial<KfFlow>): string | null {
  const lists = [f.steps ?? [], ...Object.values(f.more ?? {}), ...Object.values(f.countries ?? {})];
  if (!String(f.name ?? "").trim()) return "name";
  if (!f.steps?.length || lists.some((l) => l.some((x) => !KF_STEP.has(x)) || new Set(l).size !== l.length)) return "steps";
  if (Object.keys(f.more ?? {}).some((l) => !KF_LEVELS.slice(1).includes(l))) return "level";
  if (Object.keys(f.countries ?? {}).some((c) => !/^\p{Lu}{2}$/u.test(c))) return "country";
  if (!Number.isInteger(f.keep_months) || f.keep_months! < 1) return "keep";
  if (f.quiet_days !== undefined && (!Number.isInteger(f.quiet_days) || f.quiet_days < KF_QUIET.least || f.quiet_days > KF_QUIET.most)) return "quiet";
  return f.payer === "business" || f.payer === "person" ? null : "payer";
}
const kfLevelOf = (signs: readonly string[]): string => { if (signs.some((s) => !(KF_REG.signs as readonly string[]).includes(s))) throw new Error("unknown sign"); return KF_LEVELS[Math.min(new Set(signs).size, 2)]!; };
/** The steps to ask here, each once and in order: the country's own list when there is one, then what the level adds. */
export function kfStepsFor(f: KfFlow, country: string, level = "low"): string[] {
  const own = f.countries?.[country], out = [...(own?.length ? own : f.steps)];
  for (const l of KF_LEVELS.slice(1, KF_LEVELS.indexOf(level) + 1)) out.push(...(f.more?.[l] ?? []));
  return [...new Set(out)];
}
/** What a sample person would meet, with nobody asked and nothing paid. */
export function kfPractice(f: KfFlow, country: string, signs: readonly string[], person: KfPerson): KfTry {
  const bad = kfProblem(f); if (bad) throw new Error(bad);
  const level = kfLevelOf(signs), steps = kfStepsFor(f, country, level).map((step) => ({ step, result: "passed" }));
  if (person !== "clear") steps[0]!.result = person === "unclear" || KF_STEP.get(steps[0]!.step)?.sensitive ? "please_check" : "not_passed";
  const all = steps.map((x) => x.result);
  return { level, steps, law: steps.filter((x) => kfLaw(x.step)).map((x) => x.step), result: all.includes("please_check") ? "please_check" : all.includes("not_passed") ? "not_passed" : "passed" };
}

export class CheckFlows {
  readonly list: KfKept[] = []; private n = 0;
  constructor(private readonly plan: () => string) {}
  get limits(): { flows: number | null; levels: boolean } { return KF_PLANS[this.plan()] ?? KF_PLANS["free"]!; }
  private may = (role: KdRole): boolean => (KF_REG.roles.set as readonly string[]).includes(role);
  get(id: string): KfKept | undefined { return this.list.find((f) => f.id === id); }
  /** Keeps a flow; a change makes its next version, and checks already asked keep the steps they were asked with. */
  save(role: KdRole, f: KfFlow, id = ""): KdSaid {
    if (!this.may(role)) return { ok: false, why: "ki_err_role" };
    const bad = kfProblem(f); if (bad) return { ok: false, why: `kf_err_${bad === "level" || bad === "country" || bad === "payer" ? "steps" : bad}` };
    const old = this.get(id), lim = this.limits; if (id && !old) return { ok: false, why: "kf_err_steps" };
    if (Object.values(f.more ?? {}).some((l) => l.length) && !lim.levels) return { ok: false, why: "kf_err_levels" };
    if (!old && lim.flows !== null && this.list.length >= lim.flows) return { ok: false, why: "kf_err_plan" };
    const kept: KfKept = { ...structuredClone(f), name: f.name.trim(), id: old?.id ?? `f${++this.n}`, version: (old?.version ?? 0) + 1 };
    if (old) this.list[this.list.indexOf(old)] = kept; else this.list.push(kept);
    return { ok: true, id: kept.id, word: "fb_ok_saved" };
  }
  drop(role: KdRole, id: string): KdSaid { if (!this.may(role)) return { ok: false, why: "ki_err_role" }; const i = this.list.findIndex((f) => f.id === id); if (i >= 0) this.list.splice(i, 1); return { ok: true, word: "of_done" }; }
}
