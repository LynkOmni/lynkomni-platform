/** LynkOmni's own side of LynkRian's server, the port of core/rian_desk.py: the most it may cost in a month, which only the owner sets, and the
 *  quality desk's safety switches as ts/src/rianchoice.ts reads them. Whole cents. Staff only. */
import { RIAN_CHOICE } from "./rianchoice.generated.js";
/** Zap is never off. */
export const RY_MODELS = ["flex", "volt", "crux"] as const;
export type RyState = "none" | "fine" | "near" | "reached";
export class RyCeiling {
  limit: number | null = null; readonly spent: Record<string, number> = {}; readonly log: { who: string; at: string; from: number | null; to: number }[] = [];
  /** "" when done, otherwise "role" or "amount". 0 is a limit too: nothing for free chats. */
  set(who: string, role: string, cents: number, at: string): "" | "role" | "amount" {
    if (role !== "owner") return "role"; if (!Number.isInteger(cents) || cents < 0 || cents > 1e11) return "amount";
    this.log.push({ who, at, from: this.limit, to: cents }); this.limit = cents; return "";
  }
  /** What the server cost, as its own meter tells it. */
  spend(month: string, cents: number): void { if (!Number.isInteger(cents) || cents < 0) throw new Error("not whole cents"); this.spent[month] = (this.spent[month] ?? 0) + cents; }
  now(month: string): { limit: number | null; used: number } { return { limit: this.limit, used: this.spent[month] ?? 0 }; }
  state(month: string): RyState { const used = this.spent[month] ?? 0; return this.limit === null ? "none" : used >= this.limit ? "reached" : used * 10_000 >= this.limit * RIAN_CHOICE.meter.notice_bp ? "near" : "fine"; }
}
/** The desk's switches as the choice between the models reads them. A LynkOmni service's own switch does not touch open chat. */
export function ryOff(targets: readonly string[]): string[] {
  return targets.flatMap((t) => { const at = t.indexOf(":"), kind = at < 0 ? t : t.slice(0, at), which = at < 0 ? "" : t.slice(at + 1); return t === "all" || kind === "country" || kind === "model" && (RY_MODELS as readonly string[]).includes(which) ? [t] : kind === "language" ? [`lang:${which}`] : []; }).sort();
}
