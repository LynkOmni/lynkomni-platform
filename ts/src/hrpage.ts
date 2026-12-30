/** The parts every page of LynkHR's people, reviews and pay is made of (ts/src/hrpeopleview.ts, ts/src/hrgrowthview.ts): the heading with
 *  the person working, fields, tables and sections, all on the working records of ts/src/workforceview.ts. */
import type { WorkforceView } from "./workforceview.js";
import type { LivePay } from "./paylive.js";
import type { WfRes } from "./workforcelive.js";
import type { AdLeadPhone } from "./adleadview.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface HrPageCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; wf: WorkforceView; pay: () => LivePay; phone?: () => AdLeadPhone | undefined; country?: () => string; /** things a person still has (ts/src/hrdesklive.ts) */ out?: (person: string) => number; legal?: (viewer: string, person: string) => string }
export const hrEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Minutes of a day as a clock time, and hours off in a request's own words. */
export const hrClock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const hrTimes = (q: { start?: number; minutes?: number }): string => q.minutes ? `${hrClock(q.start!)}–${hrClock(q.start! + q.minutes)}` : "";
export abstract class HrPage {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; open = ""; private noteAt = ""; private as = "";
  protected abstract readonly ns: string;
  constructor(protected c: HrPageCtx) {}
  protected t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  protected get who(): string { return this.c.wf.who; }
  protected get E(): WorkforceView["E"] { return this.c.wf.E; }
  protected name(id: string): string { return id === "owner" ? this.t("wf_u_owner") : id === "hr" ? this.t("wf_u_hr") : id === "hr-de" ? this.t("wf_u_hr_de") : this.E.person(id)?.name ?? id; }
  protected fresh(page: string): void {
    // another person at the same screen starts clean: nothing typed, opened or told to the one before stays
    if (this.as && this.as !== this.who) { this.f = {}; this.open = ""; this.note = null; } this.as = this.who;
    if (this.note && this.noteAt && this.noteAt !== page) this.note = null; this.noteAt = this.note ? page : "";
  }
  /** A message of a part drawn on this page by another view. */
  take(note: { ok: boolean; text: string } | null): void { this.note = note; this.noteAt = ""; }
  // ---- parts -----------------------------------------------------------------------------------------------------------------
  protected top(page: string, rule: string): string {
    this.fresh(page);
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const today = this.c.today, opts = [...this.E.users.map((u) => u.id), ...this.E.staff.filter((e) => e.joined > today && this.E.placed(e.id, e.joined)).slice(0, 4).map((e) => e.id), ...this.E.staff.filter((e) => this.E.placed(e.id)).slice(0, 12).map((e) => e.id)];
    return `<h1>${hrEsc(this.t(`wk_page_${page}`))}</h1>${this.c.wf.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${hrEsc(this.t("wf_sample_on"))}</span></p>` : ""}
      <div class="acl-form"><label class="of-field" for="${this.ns}Who"><span>${hrEsc(this.t("wf_working_as"))}</span><select id="${this.ns}Who" data-in="wk:wf:who">${opts.map((id) => `<option value="${hrEsc(id)}"${id === this.who ? " selected" : ""}>${hrEsc(this.name(id))}</option>`).join("")}</select></label></div>${n}<p class="note">${hrEsc(this.t(rule))}</p>`;
  }
  protected btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:${this.ns}:${hrEsc(act)}">${hrEsc(this.t(word, v))}</button>`; }
  protected field(id: string, key: string, label: string, hint: string, o: { mode?: string; type?: string; secret?: boolean; quiet?: boolean } = {}): string {
    return `<label class="of-field" for="${id}"><span>${hrEsc(this.t(label))}</span><input id="${id}" data-in="wk:${this.ns}:f:${key}"${o.type ? ` type="${o.type}"` : ` inputmode="${o.mode ?? "text"}"`} autocomplete="off"${o.secret || o.quiet ? " data-sensitive" : ""} value="${hrEsc(this.f[key] ?? "")}"${o.secret ? "" : ` placeholder="${hrEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"`}></label>`;
  }
  /** Longer typing. What nobody may find again on a shared device (a concern) is quiet: it is never kept as a draft. */
  protected area(id: string, key: string, label: string, hint: string, quiet = false): string { return this.areaOf(id, key, this.t(label), hint, quiet); }
  /** The same box under words somebody wrote themselves (a survey's own question). */
  protected areaOf(id: string, key: string, words: string, hint: string, quiet = false): string { return `<label class="of-field" for="${id}"><span>${hrEsc(words)}</span><textarea id="${id}" class="of-note" rows="3" maxlength="2000"${quiet ? " data-sensitive" : ` data-draft="${id}"`} data-in="wk:${this.ns}:f:${key}" placeholder="${hrEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${hrEsc(this.f[key] ?? "")}</textarea></label>`; }
  protected val(key: string, opts: readonly [string, string][]): string { const v = this.f[key]; return v !== undefined && opts.some(([a]) => a === v) ? v : opts[0]?.[0] ?? ""; }
  protected select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.val(key, opts); return `<label class="of-field" for="${id}"><span>${hrEsc(this.t(label))}</span><select id="${id}" data-in="wk:${this.ns}:f:${key}">${opts.map(([a, b]) => `<option value="${hrEsc(a)}"${a === v ? " selected" : ""}>${hrEsc(b)}</option>`).join("")}</select></label>`;
  }
  protected table(head: string[], rows: string[][]): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${hrEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${hrEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  protected section(title: string, body: string, rule?: string, v?: Record<string, string | number>): string { return `<section class="of-form"><h2>${hrEsc(this.t(title, v))}</h2>${rule ? `<p class="note">${hrEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  protected none(word = "wf_none"): string { return `<p class="note">${hrEsc(this.t(word))}</p>`; }
  protected acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  protected bar(list: string[]): string { return `<div class="acl-acts">${list.join("")}</div>`; }
  protected why(word: string): string { return `<span class="of-why">${hrEsc(this.t(word))}</span>`; }
  protected said(r: WfRes, word = "wf_ok_saved"): boolean { this.noteAt = ""; this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(r.why ?? "wf_why_state", { n: r.value ?? 0 }) }; return r.ok; }
  protected day(v: string): string { return `<span dir="ltr">${hrEsc(v)}</span>`; }
}
