/** Encryption, as the person who runs the mail sees it: what protects an email on its way and in storage, who still takes mail over an open line, and whom we write to only over a locked one. */
import { esc } from "./app.js"; import { Autos } from "./autos.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js";
type Must = "none" | "some" | "all"; export interface SealPage { rule: { must: Must; to: string[] }; open: { domain: string; at: number }[]; can: boolean; vault: boolean }
export abstract class Sealing extends Autos {
  private seal: SealPage | null = null; private must: Must = "none";
  protected override lawLines(): [string, string, Word, string][] { return this.may("safety") && !this.run!.only.length ? [...super.lawLines(), ["seal", "lock", "ec_title", this.t("ec_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "seal") { this.seal = null; void this.gets<SealPage>("run.lines", {}, (x) => { this.seal = x; this.must = x.rule.must; this.v = { ec_to: x.rule.to.join(", ") }; }); } }
  private sealTo(): string[] { return [...new Set((this.v["ec_to"] ?? "").split(/[\s,;]+/).map((x) => x.replace(/^.*@/, "").toLowerCase()).filter(Boolean))]; }
  private sealKeep(a: string, must: Must, to: string[]): void { void this.go(a, "run.lines.set", { must, to }, must === "some" ? "ec_to" : "", () => { this.seal!.rule = { must, to }; this.must = must; this.v = { ec_to: to.join(", ") }; this.note = { level: "success", text: this.t("tl_kept") }; }); }
  protected override lawAct(a: string, v: string): boolean {
    if (a === "seal_go") { const to = this.sealTo(); if (this.must === "some" && !to.length) { this.need("ec_to", "x_line_nobody"); return true; } this.sealKeep(a, this.must, to); return true; }
    if (a === "seal_hold") { this.sealKeep(a, "some", [...new Set([...this.seal!.rule.to, v])]); return true; } return super.lawAct(a, v);
  }
  protected override lawChosen(name: string, v: string): boolean { if (name !== "seal:") return super.lawChosen(name, v); this.must = v as Must; this.note = null; this.draw(); this.root.querySelector<HTMLElement>("[data-pick='seal:']")?.focus(); return true; }
  protected override lawBody(): string | null {
    if (this.view !== "seal") return super.lawBody(); const t = this.t, p = this.seal; if (!p) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`;
    const part = (icon: string, a: Word, b: Word, off = false): string => `<li class="${off ? "wait" : ""}">${this.i(icon)}<span><b>${t(a)}</b><small>${t(b)}</small></span></li>`, held = (d: string): boolean => p.rule.must === "all" || p.rule.must === "some" && p.rule.to.some((x) => x === d || d.endsWith(`.${x}`)), day = (at: number): string => new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
    return `<p class="hint">${t("ec_say")}</p><ul class="seals" data-order="fixed" data-why="most_used">${part("send", "ec_way", "ec_way_say")}${part("archive", "ec_kept", p.vault ? "ec_kept_own" : "ec_kept_host", !p.vault)}${part("lock", "ec_shut", "ec_shut_say")}</ul>
<h3>${t("ec_only")}</h3>${p.can ? `${this.pick("seal:", t("ec_whom"), [["none", t("ec_none")], ["some", t("ec_some")], ["all", t("ec_all")]], this.must, true)}${this.must === "some" ? this.line("ec_to", t("ec_to"), "bank.example, lawyer.example", 'autocapitalize="off" spellcheck="false" inputmode="url"') : ""}<p class="hint">${t(this.must === "none" ? "ec_none_say" : "ec_back")}</p><div class="two">${this.btn("seal_go", t("sx_save"), true)}</div>` : `<div class="note">${this.i("info")}<span>${t("ec_cannot")}</span></div>`}
<h3>${t("ec_open_list")}</h3>${p.open.length ? `<p class="hint">${t("ec_open_say")}</p><ul class="seals opens" data-order="fixed" data-why="time_size">${p.open.map((x) => `<li>${this.i("unlock")}<span><b dir="ltr">${esc(x.domain)}</b><small>${t(held(x.domain) ? "ec_held" : "ec_last", { x: day(x.at) })}</small></span>${p.can && !held(x.domain) ? `<button type="button" class="btn" data-act="seal_hold" data-v="${esc(x.domain)}">${t("ec_hold")}</button>` : ""}</li>`).join("")}</ul>` : `<p class="hint">${t("ec_open_none")}</p>`}`;
  }
}
