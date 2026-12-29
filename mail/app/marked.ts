/** The mark of a checked business, for whoever runs a company's mail: which of its domains has the mark, until when, and how to get it. */
import { esc } from "./app.js"; import { Placing } from "./placing.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { MarkAnswer, MarkState } from "../src/checked.js";
interface Page { may: boolean; rows: ({ domain: string } & MarkAnswer)[]; link: string }
const SAYS: Record<MarkState, Word> = { none: "kb_none", first: "kb_first", good: "kb_good", over: "kb_over", taken: "x_checked_taken" };
export abstract class Marked extends Placing {
  private ck: Page | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["checked"] && this.may("ways") && !this.run!.only.length ? [...super.lawLines(), ["checked", "badge", "kb_title", this.t("kb_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "checked") { this.ck = null; void this.gets<Page>("run.checked", {}, (x) => { this.ck = x; }); } }
  protected override lawAct(a: string, v: string): boolean {
    if (a !== "checked_put" || !this.ck) return super.lawAct(a, v); const off = v.startsWith("-"), domain = off ? v.slice(1) : v;
    void this.go(a, "run.checked.put", { domain, on: !off }, "", (x: MarkAnswer) => { this.ck = { ...this.ck!, rows: this.ck!.rows.map((r) => r.domain === domain ? { domain, ...x } : r) }; this.note = { level: "success", text: this.t(off ? "kb_did_off" : "kb_did_on", { x: `\u2068${domain}\u2069` }) }; }); return true;
  }
  protected override lawDrop(kind: string, id: string): boolean { if (kind !== "checked") return super.lawDrop(kind, id); this.lawAct("checked_put", `-${id}`); return true; }
  protected override lawBody(): string | null {
    const t = this.t, c = this.ck; if (this.view !== "checked") return super.lawBody(); if (!c) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const day = (n: number): string => new Date(n).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" });
    const name = c.rows.find((r) => r.name)?.name ?? "", first = c.rows.some((r) => r.state === "first" || r.state === "over"), seen = name ? `<div class="grounds" role="img" aria-label="${esc(t("kb_shows", { x: name }))}"><div class="ground light"><span class="mk">${this.i("inbox")}</span><span class="who2"><b>${esc(name)} <span class="ckd">${this.i("badge")}</span></b><small>${t("zi_mail")}</small></span></div></div>` : "";
    const row = (r: Page["rows"][number]): string => `<li>${this.i(r.state === "good" ? "badge" : r.state === "over" ? "warning" : "globe")}<span class="goto"><b><bdi dir="ltr">${esc(r.domain)}</bdi></b><small>${t(SAYS[r.state], { d: day(r.until), x: `<bdi dir="ltr">${esc(r.domain)}</bdi>` })}</small></span>${r.state === "none" && c.may ? `<button type="button" class="btn" data-act="checked_put" data-v="${esc(r.domain)}">${t("kb_get")}</button>` : r.state === "good" || r.state === "over" ? this.bin("checked", r.domain, r.domain, "kb_off") : ""}</li>`;
    return `<p class="hint">${t("kb_say")}</p>${c.may ? "" : `<div class="note">${this.i("lock")}<span>${t("kb_plan")}</span></div>`}${seen}${first ? `<h3>${t("kb_how")}</h3><p class="hint">${t("kb_how_say")}</p>${c.link ? `<div class="two"><a class="btn main" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${this.i("badge")}<span>${t("kb_go")}</span></a></div>` : ""}` : ""}<h3>${t("kb_domains")}</h3>${c.rows.length ? `<ul class="lines">${c.rows.map(row).join("")}</ul>` : this.none("tg_no_domain")}<h3>${t("kb_safe")}</h3><ul class="says4" data-order="fixed" data-why="safety"><li>${t("kb_s1")}</li><li>${t("kb_s2")}</li><li>${t("kb_s3")}</li></ul>`;
  }
}
