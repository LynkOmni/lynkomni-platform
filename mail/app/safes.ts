/** Doubtful files, as those who run the mail set them: whether the originals stay on the server, and who may still take one. */
import { esc } from "./app.js"; import { Fencing } from "./fencing.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { SafeRule } from "../src/safebook.js"; import type { Doubt } from "../src/unsafe.js";
const SAYS: Doubt[] = ["program", "name", "macro", "script", "starts", "object", "remote", "page", "disc", "kind"];
export abstract class Safes extends Fencing {
  private sr: SafeRule | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["safe"] && this.may("safety") && !this.run!.only.length ? [...super.lawLines(), ["safe", "doc", "sa_title", this.t("sa_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "safe") { this.sr = null; void this.gets<SafeRule>("run.safe", {}, (x) => { this.sr = x; }); } }
  protected override lawAct(a: string, v: string): boolean {
    const r = this.sr; if (this.view !== "safe" || !r) return super.lawAct(a, v); const again = (s: string): boolean => { this.note = null; this.draw(); this.root.querySelector<HTMLElement>(s)?.focus({ preventScroll: true }); return true; };
    if (a === "safe_keep") { r.keep = !r.keep; return again("[data-act=safe_keep]"); } if (a === "safe_who") { r.who = r.who.includes(v) ? r.who.filter((x) => x !== v) : [...r.who, v]; return again(`[data-act=safe_who][data-v="${CSS.escape(v)}"]`); }
    if (a === "safe_go") { void this.go(a, "run.safe.set", { rule: r }, "", () => { this.note = { level: "success", text: this.t("sa_kept") }; }); return true; } return super.lawAct(a, v);
  }
  protected override lawBody(): string | null {
    if (this.view !== "safe") return super.lawBody(); const t = this.t, r = this.sr; if (!r) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const people = this.run!.people.filter((x) => x.state === "on").sort((x, y) => x.name.localeCompare(y.name));
    return `<p class="hint">${t("sa_say")}</p>${this.tick("safe_keep", r.keep, t("sa_keep"))}<p class="hint">${t("sa_keep_say")}</p>${r.keep ? `<h3>${t("sa_who")}</h3><p class="hint">${t("sa_who_say")}</p><div class="twokinds" data-order="alpha">${people.map((x) => this.tick("safe_who", r.who.includes(x.id), esc(x.name), x.id)).join("")}</div>` : ""}<h3>${t("sa_what")}</h3><ul class="says4" data-order="fixed" data-why="safety">${SAYS.map((d) => `<li>${t(`un_${d}`)}</li>`).join("")}</ul><div class="two">${this.btn("safe_go", t("sx_save"), true)}</div>`;
  }
}
