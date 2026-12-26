/** The screen that sums up a long document (task AST-25), inside LynkAssist's chat (ts/src/rianview.ts, acts rn:dg:...). The rules are
 *  ts/src/riandigest.ts: every point shows its page and the document's own words under it. No DOM. Words: web/rian. */
import { rgAskModel, rgResult, rgStart, rgStop, rgTake } from "./riandigest.js";
import type { RgJob } from "./riandigest.js";
import type { RfResult } from "./riandocs.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

type RgPick = { model: (p: { system: string; user: string }, stop: () => boolean) => Promise<string>; done: (answered: boolean) => void } | { why: string };
export interface RgHost { t: T; icon: Icon; number: (plain: string) => string; langName: string; lang: string; pickFile: (got: (name: string, file: RfResult) => void) => void; change: () => void; pick: (pages: number) => RgPick }

export class RgView {
  job: RgJob | null = null; name = ""; private paged = false; private shown = 20; private why = "";
  constructor(private readonly h: RgHost) {}
  act(k: string): void {
    this.why = ""; if (k === "stop" && this.job) rgStop(this.job); else if (k === "again") this.leave(); else if (k === "more") this.shown += 20;
    else if (k === "file") this.h.pickFile((name, f) => { if (!f.ok) { this.why = `rn_doc_${f.why}`; this.h.change(); return; } void this.read(name, f); });
  }
  leave(): void { if (this.job) rgStop(this.job); this.job = null; }
  private async read(name: string, f: RfResult & { ok: true }): Promise<void> {
    const h = this.h, pages = f.by_page ?? f.text.match(/[\s\S]{1,3000}(?:\n|$)|[\s\S]{1,3000}/g) ?? [], job = rgStart(pages, h.langName, h.lang); this.paged = !!f.by_page; this.name = name;
    if (!job.ok) { this.why = job.why === "empty" ? "rn_file_empty" : "rn_why_too_long"; h.change(); return; }
    const pick = h.pick(pages.length); if ("why" in pick) { this.why = `rn_why_${pick.why}`; h.change(); return; }
    this.job = job; this.shown = 20; h.change();
    try { for (let p = rgAskModel(job); p && this.job === job; p = rgAskModel(job)) { rgTake(job, await pick.model(p, () => job.state !== "reading")); h.change(); } } catch { rgStop(job); this.why = "rn_why_machine"; }
    pick.done(job.points.length > 0); h.change();
  }
  private btn(act: string, word: string, cls = "", icon = ""): string { return `<button type="button" class="${cls}" data-act="rn:dg:${act}">${icon ? `<span class="ic" aria-hidden="true">${this.h.icon(icon)}</span>` : ""}<span>${esc(word)}</span></button>`; }
  private note(text: string, cls: string, icon: string): string { return `<p class="rn-note ${cls}" role="status"><span class="ic" aria-hidden="true">${this.h.icon(icon)}</span><span>${esc(text)}</span></p>`; }
  html(): string {
    const t = this.h.t, n = (v: number): string => this.h.number(String(v)), j = this.job, why = this.why ? this.note(t(this.why, { n: 0 }), "warn", "ui-warning") : "";
    if (!j) return `<section class="rn-card"><p class="rn-dim">${esc(t("rn_dg_lead"))}</p>${why}<div class="rn-row">${this.btn("file", t("rn_add_file"), "rn-go", "ui-plus")}</div></section>`;
    const r = rgResult(j), where = (p: number): string => t(this.paged ? "rn_dg_page" : "rn_dg_part", { n: n(p) }), busy = j.state === "reading";
    const points = r.points.map((p) => `<li><strong>${esc(where(p.page))}</strong>${p.point ? `<p dir="auto">${esc(p.point)}</p>` : ""}<blockquote dir="auto">${esc(p.quote)}</blockquote></li>`).join("");
    const about = busy ? "" : `${r.points.length ? "" : this.note(t("rn_dg_none"), "warn", "ui-warning")}${r.dropped ? this.note(t("rn_dg_left", { n: n(r.dropped) }), "", "ui-info") : ""}${r.unsaid.length ? `${this.note(t("rn_dg_more", { n: n(r.unsaid.length) }), "warn", "ui-warning")}<ul class="rn-diff rn-dg">${r.unsaid.slice(0, this.shown).map((x) => `<li><strong>${esc(where(x.page))}</strong><blockquote dir="auto">${esc(x.text)}</blockquote></li>`).join("")}</ul>${r.unsaid.length > this.shown ? `<div class="rn-row">${this.btn("more", t("rn_cmp_more"), "rn-plain")}</div>` : ""}` : ""}`;
    return `<section class="rn-card"><h3 dir="auto">${esc(this.name)}</h3><p class="rn-dim">${esc(t("rn_dg_lead"))}</p>${busy ? `<progress max="${r.of}" value="${r.read}" aria-label="${esc(t("rn_writing"))}"></progress>` : ""}${points ? `<ul class="rn-diff rn-dg">${points}</ul>` : ""}${about}${why}<div class="rn-row">${busy ? this.btn("stop", t("rn_stop")) : this.btn("again", t("rn_back"), "rn-plain")}</div></section>`;
  }
}
