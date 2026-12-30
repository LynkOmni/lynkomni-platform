/** Attack mode, as those who run the mail set it: who is under it, what changes for them, and who still has no passkey. */
import { esc } from "./app.js"; import { Safes } from "./safes.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import { TARGET_SAYS } from "./aimwords.js";
interface Aims { list: { person: string; by: string; own: boolean; at: number; key: boolean }[]; hint: string[] }
export abstract class Aiming extends Safes {
  private aims: Aims | null = null; private aimed = new Set<string>();
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["target"] && this.may("safety") && !this.run!.only.length ? [...super.lawLines(), ["target", "shield", "am_title", this.t("am_row")]] : super.lawLines(); }
  private aimRead(): void { void this.gets<Aims>("run.target", {}, (x) => { this.aims = x; this.aimed = new Set(x.list.map((t) => t.person)); }); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "target") { this.aims = null; this.aimRead(); } }
  protected override lawAct(a: string, v: string): boolean {
    if (this.view !== "target" || !this.aims) return super.lawAct(a, v); const back = (s: string): boolean => { this.note = null; this.draw(); this.root.querySelector<HTMLElement>(s)?.focus({ preventScroll: true }); return true; };
    if (a === "aim_who") { if (!this.aimed.delete(v)) this.aimed.add(v); return back(`[data-act=aim_who][data-v="${CSS.escape(v)}"]`); } if (a === "aim_hint") { for (const p of this.aims.hint) this.aimed.add(p); return back("[data-act=aim_go]"); }
    if (a === "aim_go") { void this.go(a, "run.target.set", { people: [...this.aimed] }, "", () => { this.note = { level: "success", text: this.t("am_kept") }; this.aimRead(); }); return true; } return super.lawAct(a, v);
  }
  protected override lawBody(): string | null {
    if (this.view !== "target") return super.lawBody(); const t = this.t, x = this.aims; if (!x) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const now = new Map(x.list.map((l) => [l.person, l])), people = this.run!.people.filter((p) => p.state === "on").sort((a, b) => a.name.localeCompare(b.name)), name = (id: string): string => people.find((p) => p.id === id)?.name ?? "", hint = x.hint.filter((p) => !this.aimed.has(p) && name(p));
    const state = (id: string): string => { const l = now.get(id); return !l || !this.aimed.has(id) ? "" : t(l.key ? l.own ? "am_on_own" : "am_on" : "am_no_key"); };
    return `<p class="hint">${t("am_say")}</p><h3>${t("am_what")}</h3><ul class="says4" data-order="fixed" data-why="safety">${TARGET_SAYS.map((w) => `<li>${t(w)}</li>`).join("")}</ul><h3>${t("am_who")}</h3>${hint.length ? `<div class="note">${this.i("info")}<span>${t("am_hint", { x: hint.map((p) => esc(name(p))).slice(0, 5).join(", ") })}</span><button type="button" class="btn" data-act="aim_hint">${t("am_hint_go")}</button></div>` : ""}<div class="picklist" data-order="alpha">${people.map((p) => this.tick("aim_who", this.aimed.has(p.id), `${esc(p.name)}${state(p.id) ? `<small>${state(p.id)}</small>` : ""}`, p.id)).join("")}</div><p class="hint">${t("am_no_key_say")}</p><div class="two">${this.btn("aim_go", t("sx_save"), true)}</div>`;
  }
}
