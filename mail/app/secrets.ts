/** Secrecy marks, as the person who runs the mail sets them: what a new email starts with, and what each mark allows. */
import { esc } from "./app.js"; import { Leaking } from "./leaking.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import { MARK_ICON, markWord, means } from "./classed.js"; import type { MarkOut, MarkRules, Secrecy } from "../src/secrecy.js";
const ALL: Secrecy[] = ["public", "internal", "secret"], OUT: MarkOut[] = ["yes", "ask", "check", "stop"];
export abstract class Secrets extends Leaking {
  private set4: MarkRules | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["secrecy"] && this.may("law") && !this.run!.only.length ? [...super.lawLines(), ["secrecy", "hidden", "ft_marks", this.t("ft_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "secrecy") { this.set4 = null; void this.gets<MarkRules>("run.secrecy", {}, (x) => { this.set4 = structuredClone(x); }); } }
  private redo(s: string): void { this.note = null; this.draw(); this.root.querySelector<HTMLElement>(s)?.focus({ preventScroll: true }); }
  protected override lawAct(a: string, v: string): boolean {
    const r = this.set4; if (!r || this.view !== "secrecy") return super.lawAct(a, v); switch (a) {
      case "secrecy_on": r.on = !r.on; this.redo("[data-act=secrecy_on]"); return true; case "secrecy_low": r.lower = !r.lower; this.redo("[data-act=secrecy_low]"); return true;
      case "secrecy_lock": case "secrecy_pass": { const m = r.rules[v as Secrecy], f = a === "secrecy_lock" ? "lock" : "pass"; m[f] = !m[f]; this.redo(`[data-act=${a}][data-v="${v}"]`); return true; }
      case "secrecy_who": r.who = r.who.includes(v) ? r.who.filter((x) => x !== v) : [...r.who, v]; this.redo(`[data-act=secrecy_who][data-v="${CSS.escape(v)}"]`); return true;
      case "secrecy_go": void this.go(a, "run.secrecy.set", { rules: r }, "", () => { this.note = { level: "success", text: this.t(r.on ? "ft_kept" : "ft_kept_off") }; }); return true; default: return super.lawAct(a, v);
    }
  }
  protected override lawChosen(name: string, v: string): boolean { if (!name.startsWith("secrecy:")) return super.lawChosen(name, v); const m = name.slice(8); if (m === "start") this.set4!.start = v as Secrecy | ""; else this.set4!.rules[m as Secrecy].out = v as MarkOut; this.redo(`[data-pick="${name}"]`); return true; }
  protected override lawBody(): string | null {
    if (this.view !== "secrecy") return super.lawBody(); const t = this.t, r = this.set4; if (!r) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`;
    const people = this.run!.people.filter((x) => x.state === "on").sort((x, y) => x.name.localeCompare(y.name)), looks = ALL.some((m) => r.rules[m].out === "check");
    return `<p class="hint">${t("ft_say")}</p>${this.tick("secrecy_on", r.on, t("ft_on"))}${this.pick("secrecy:start", t("ft_start"), [["", t("ft_start_none")], ...ALL.map((m): [string, string] => [m, t(markWord(m))])], r.start, true)}${this.tick("secrecy_low", r.lower, t("ft_lower"))}
<h3>${t("ft_rules")}</h3><div class="markset" data-order="fixed" data-why="steps">${ALL.map((m) => `<section class="markone ${m}" aria-label="${t(markWord(m))}"><h4>${this.i(MARK_ICON[m])}${t(markWord(m))}</h4><p class="hint">${means(r.rules[m], t)}</p>${this.pick(`secrecy:${m}`, t("ft_out_q"), OUT.map((o): [string, string] => [o, t(`ft_o_${o}` as Word)]), r.rules[m].out, true)}${r.rules[m].out === "stop" ? "" : this.tick("secrecy_lock", r.rules[m].lock, t("ft_lock"), m)}${this.tick("secrecy_pass", r.rules[m].pass, t("ft_pass"), m)}</section>`).join("")}</div>
${looks ? `<h3>${t("rz_who")}</h3><p class="hint">${t("rz_who_say")}</p>${people.map((x) => this.tick("secrecy_who", r.who.includes(x.id), esc(x.name), x.id)).join("")}` : ""}<div class="note">${this.i("info")}<span>${t("ft_limit")}</span></div><div class="two">${this.btn("secrecy_go", t("sx_save"), true)}</div>`;
  }
}
