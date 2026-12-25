/** LynkAssist beside the people who check (CHECK UPDATE, blueprint 117; the TypeScript port of core/checkcases.py explain and draft_flow):
 *  what a reviewer is told about an open check, and a drafted flow. Never a yes or a no, a score or a guess about a person; a draft is kept
 *  only when somebody saves it. Words live in web/check (prefix kh_). */
import { CHECKS_REG } from "./checks.generated.js";

const KH_REG = CHECKS_REG.cases, KH = CHECKS_REG.helper;
const KH_LOOK = KH.look as Record<string, string>;
const KH_NEED = KH.needs as Record<string, { steps: readonly string[]; high: readonly string[] }>;
/** In the order the reference adds them. */
export const KH_NEEDS: readonly string[] = ["money", "children", "drives", "homes"].filter((n) => n in KH_NEED);
export const khNeedsFor = (template: string): boolean => (KH.needs_for as readonly string[]).includes(template);
const KH_STEP = new Map(KH_REG.steps.map((s) => [s.id as string, s as { sensitive?: boolean; law?: boolean }]));
export interface KhTold { clear: string[]; open: { step: string; why: string; look: string }[]; signs: string[]; level: string; disputed: boolean; people: number; left: number }
export interface KhDraft { steps: string[]; more?: { high: string[] }; why: Record<string, string>; law: string[] }

export function khExplain(steps: readonly (readonly [string, string])[], signs: readonly string[], disputed = false, have = 0): KhTold {
  if (steps.some(([x]) => !KH_STEP.has(x)) || signs.some((s) => !(KH_REG.signs as readonly string[]).includes(s))) throw new Error("unknown step or sign");
  const careful = (x: string): boolean => !!KH_STEP.get(x)?.sensitive;
  const why = (x: string, r: string): string => (r === "waiting" ? "waiting" : r === "not_passed" ? "said_no" : careful(x) ? "sensitive" : "unclear");
  const people = steps.some(([x, r]) => careful(x) && (r === "please_check" || disputed)) ? KH_REG.review.sensitive_people : 1;
  return { clear: steps.filter(([, r]) => r === "passed").map(([x]) => x), open: steps.filter(([, r]) => r !== "passed").map(([x, r]) => ({ step: x, why: why(x, r), look: KH_LOOK[x]! })),
    signs: (KH_REG.signs as readonly string[]).filter((s) => signs.includes(s)), level: KH_REG.levels[Math.min(new Set(signs).size, 2)]!, disputed, people, left: Math.max(people - have, 0) };
}
export function khDraft(template: string, needs: readonly string[] = [], levels = false): KhDraft {
  const base = (KH_REG.templates as Record<string, readonly string[]>)[template];
  if (!base || needs.some((n) => !(n in KH_NEED)) || (needs.length && !khNeedsFor(template))) throw new Error("unknown choice");
  const steps = [...base], high: string[] = [], why: Record<string, string> = {};
  for (const n of KH_NEEDS.filter((x) => needs.includes(x))) {
    for (const x of KH_NEED[n]!.steps) if (!steps.includes(x)) { steps.push(x); why[x] = n; }
    if (levels) for (const x of KH_NEED[n]!.high) if (!steps.includes(x) && !high.includes(x)) { high.push(x); why[x] = n; }
  }
  return { steps, ...(high.length ? { more: { high } } : {}), why, law: [...steps, ...high].filter((x) => KH_STEP.get(x)?.law) };
}
const khEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The explanation as the reviewer reads it: always labelled, always ending with the people who decide. */
export function khToldHtml(t: (k: string, v?: Record<string, string | number>) => string, icon: (id: string) => string, x: KhTold): string {
  const line = (a: string, b = ""): string => `<li>${khEsc(a)}${b ? ` <span class="note">${khEsc(b)}</span>` : ""}</li>`, step = (s: string): string => t(`mc_s_${s}`);
  const lines = [x.disputed ? line(t("kh_dispute")) : "", ...x.open.map((o) => line(t(`kh_${o.why}`, { step: step(o.step) }), o.why === "waiting" ? "" : t(`kh_look_${o.look}`))),
    ...x.signs.map((s) => line(`${t(`kd_sg_${s}`)}:`, t(`kh_sg_${s}`))), x.clear.length ? line(t("kh_clear", { steps: x.clear.map(step).join(" · ") })) : "", x.left ? line(t("kh_left", { n: x.left })) : ""];
  return `<div class="kh-told" role="status"><p class="of-sample">${icon("ui-info")}<span>${khEsc(t("kh_label"))}</span></p><ul>${lines.join("")}</ul></div>`;
}
