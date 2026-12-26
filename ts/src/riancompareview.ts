/** The screen that compares two documents (owner, 25 December 2026; improvement 29), inside LynkAssist's chat (ts/src/rianview.ts, acts
 *  rn:cmp:..., boxes rn:cmpa and rn:cmpb). The rules are ts/src/riancompare.ts; both texts stay on the device. No DOM. Words: web/rian. */
import { rqCompare } from "./riancompare.js";
import type { RqResult, RqRow } from "./riancompare.js";
import type { RfResult } from "./riandocs.js";
import type { RgHost } from "./riandigestview.js";
import { rxeAsk, rxeMay, rxeStart, rxeStop, rxeTake } from "./rianexplain.js";
import type { RxeJob } from "./rianexplain.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

export interface RvHost { t: T; icon: Icon; number: (plain: string) => string; pickFile: (got: (name: string, file: RfResult) => void) => void; change: () => void; lang: string; langName: string; /** The model that says the changes again in plain words, chosen and counted like any other question. */ pick: RgHost["pick"] }
const RV_STEP = 50;
const RQ_PAGES_MAX = 500;

export class RvCompare {
  a = ""; b = ""; got: RqResult | null = null; private only = false; private shown = RV_STEP; private why = ""; private plain: RxeJob | null = null;
  constructor(private readonly h: RvHost) {}
  act(k: string): void {
    this.why = ""; if (k === "again" || k === "go") this.leave(); if (k === "explain") { void this.explain(); return; } if (k === "stop") { if (this.plain) rxeStop(this.plain); return; }
    if (k === "go") { if (!this.a.trim() || !this.b.trim()) this.why = "rn_why_empty"; else { this.got = rqCompare(this.a, this.b); this.only = false; this.shown = RV_STEP; if (!this.got.ok) { this.got = null; this.why = "rn_cmp_long"; } } }
    else if (k === "again") this.got = null; else if (k === "only") this.only = !this.only; else if (k === "more") this.shown += RV_STEP;
    else if (k === "filea" || k === "fileb") this.h.pickFile((_name, f) => { if (!f.ok) this.why = `rn_doc_${f.why}`; else { const text = f.text.replace(/ \| /g, "  "); if (k === "filea") this.a = text; else this.b = text;   // a table line reads the same from Word and from a PDF
      if (f.left_out) this.why = "rn_doc_part"; } this.h.change(); });
  }
  leave(): void { if (this.plain) rxeStop(this.plain); this.plain = null; }
  private async explain(): Promise<void> {
    const h = this.h, g = this.got; if (!g?.ok || this.plain?.state === "asking" || !rxeMay(h.lang)) return; const pick = h.pick(1); if ("why" in pick) { this.why = `rn_why_${pick.why}`; h.change(); return; }
    const job = this.plain = rxeStart(g.rows, h.langName, h.lang); h.change();
    try { for (let p = rxeAsk(job); p; p = rxeAsk(job)) { rxeTake(job, await pick.model(p, () => job.state !== "asking")); h.change(); } } catch { rxeStop(job); this.why = "rn_why_machine"; }
    pick.done(Object.keys(job.said).length > 0); h.change();
  }
  input(name: string, value: string): void { if (name === "cmpa") this.a = value; else if (name === "cmpb") this.b = value; }

  private btn(act: string, word: string, cls = "", icon = "", more = ""): string { return `<button type="button" class="${cls}" data-act="rn:cmp:${act}"${more}>${icon ? `<span class="ic" aria-hidden="true">${this.h.icon(icon)}</span>` : ""}<span>${esc(word)}</span></button>`; }
  private note(text: string, cls: string, icon: string): string { return `<p class="rn-note ${cls}" role="status"><span class="ic" aria-hidden="true">${this.h.icon(icon)}</span><span>${esc(text)}</span></p>`; }
  private box(id: "a" | "b", word: string, value: string): string { const t = this.h.t; return `<div class="rn-field"><label for="rn-cmp${id}">${esc(t(word))}</label><textarea id="rn-cmp${id}" data-in="rn:cmp${id}" rows="5" autocomplete="off" placeholder="${esc(t("rn_crux_docs_hint"))}" data-draft="rn-cmp${id}">${esc(value)}</textarea><div class="rn-row">${this.btn(`file${id}`, t("rn_add_file"), "rn-plain", "ui-plus")}</div></div>`; }
  /** A changed sentence once, with what went and what came: marks and words, never colour alone. */
  private rowHtml(r: RqRow, at: number): string {
    const t = this.h.t, said = this.plain?.said[String(at)], text = r.kind === "changed" ? r.parts!.map(([k, x], i) => `${i && !(k >= 0 && r.parts![i - 1]![0] >= 0 && /^[.,;:!?)\]]/.test(x)) ? " " : ""}${k === 0 ? esc(x) : k < 0 ? `<del>${esc(x)}</del>` : `<ins>${esc(x)}</ins>`}`).join("") : r.kind === "removed" ? `<del>${esc(r.was!)}</del>` : r.kind === "added" ? `<ins>${esc(r.now!)}</ins>` : esc(r.was!);
    return `<li><strong>${esc(t(`rn_cmp_${r.kind}`))}${r.figure ? ` · ${esc(t("rn_cmp_figure"))}` : ""}</strong><p dir="auto">${text}</p>${said ? `<div class="rn-plainly" dir="auto">${said.was ? `<p>${esc(t("rn_cmp_ex_before", { text: said.was }))}</p>` : ""}${said.now ? `<p>${esc(t("rn_cmp_ex_now", { text: said.now }))}</p>` : ""}</div>` : ""}</li>`;
  }
  private explainHtml(same: boolean): string {
    const t = this.h.t, p = this.plain; if (same || !rxeMay(this.h.lang)) return ""; const why = this.why ? this.note(t(this.why), "warn", "ui-warning") : "";
    if (!p) return `${why}<div class="rn-row">${this.btn("explain", t("rn_cmp_ex"))}</div>`; if (p.state === "asking") return `<progress max="${p.rows.length}" value="${p.at}" aria-label="${esc(t("rn_writing"))}"></progress><div class="rn-row">${this.btn("stop", t("rn_stop"))}</div>`;
    return why + (Object.keys(p.said).length ? this.note(t("rn_cmp_ex_by"), "", "ui-info") : this.note(t("rn_cmp_ex_none"), "warn", "ui-warning"));
  }
  html(): string {
    const t = this.h.t, n = (v: number): string => this.h.number(String(v)), g = this.got;
    if (!g?.ok) return `<p class="rn-dim">${esc(t("rn_cmp_lead"))}</p><section class="rn-card">${this.box("a", "rn_cmp_a", this.a)}${this.box("b", "rn_cmp_b", this.b)}${this.why ? this.note(t(this.why, { n: RQ_PAGES_MAX }), "warn", "ui-warning") : ""}<div class="rn-row">${this.btn("go", t("rn_cmp_go"), "rn-go")}</div></section>`;
    const figures = g.rows.filter((r) => r.figure), rows = this.only ? figures : g.rows;
    return `<section class="rn-card"><h3>${esc(t("rn_cmp_count", { n: n(g.rows.length) }))}</h3>${g.same ? this.note(t("rn_cmp_same"), "good", "ui-check") : `${figures.length && figures.length < g.rows.length ? `<div class="rn-chips">${this.btn("only", t("rn_cmp_figures", { n: n(figures.length) }), "rn-chip", "", ` aria-pressed="${this.only}"`)}</div>` : ""}<ul class="rn-diff">${rows.slice(0, this.shown).map((r) => this.rowHtml(r, g.rows.indexOf(r))).join("")}</ul>${rows.length > this.shown ? this.btn("more", t("rn_cmp_more"), "rn-plain") : ""}`}${this.explainHtml(g.same)}<div class="rn-row">${this.btn("again", t("rn_back"), "rn-plain")}</div></section>`;
  }
}
