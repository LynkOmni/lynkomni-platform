/** The one report form of LynkOmni (build sections 6 and 12), drawn only here for every screen that shows something from someone else: the thing
 *  reported is attached by its number and never typed again, danger shows the emergency numbers at once, and what is written offline is kept and sent
 *  when the internet is back, never shown as sent before. Words: web/reportform, prefix sfr_. Acts and boxes start with sfr:. Its rules: ts/src/safetylive.ts. */
import { SAFETY_RULES } from "./safety.generated.js";
import { LiveSafety, saDue, saReasons, saUrgent } from "./safetylive.js";
import type { SaReason, SaTarget, SaThing } from "./safetylive.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import { alertNoteHtml } from "./alertcard.js";

export interface SfLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; when: (at: number) => string;
  /** The country's emergency numbers from its pack, the main one first, only when confirmed from an official source; else none. */
  emergency?: { country: string; numbers: readonly string[] } }
export interface SfForm { attached: SaTarget | null; kind: SaThing; ref: string; reason: SaReason | ""; text: string; noName: boolean; bad: "" | "ref" | "reason" | "wait" | "own"; sent: string }
/** What a page keeps for the form: who is signed in ("" for nobody), the moment, and reports waiting for the internet. */
export interface RfState { account: string; now: number; online: boolean; form: SfForm; waiting: SfForm[] }
/** A report made offline: kept, and never shown as sent or numbered before it is. */
const QUEUED = "queued";
export const newSfForm = (attached: SaTarget | null = null): SfForm => ({ attached, kind: attached?.kind ?? "offer", ref: attached?.ref ?? "", reason: "", text: "", noName: false, bad: "", sent: "" });

export const sfBtn = (L: SfLook, act: string, key: string, cls = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
export const sfP = (L: SfLook, text: string, cls = ""): string => `<p${cls ? ` class="${cls}"` : ""}>${L.esc(text)}</p>`;
const sfSelect = (L: SfLook, id: string, dataIn: string, label: string, opts: readonly { value: string; label: string }[], now: string, first = ""): string =>
  `<label class="sfr-field" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="${dataIn}">${first ? `<option value=""${now === "" ? " selected" : ""}>${L.esc(first)}</option>` : ""}${opts.map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;

/** Danger to a person: the local emergency number at once, one tap to call it. LynkOmni never makes the call and is no emergency service. */
export function emergencyHtml(L: SfLook): string {
  const e = L.emergency, calls = e?.numbers.length ? `${sfP(L, L.t("sfr_call_in", { country: e.country }))}<div class="sfr-btns">${e.numbers.map((n, i) => `<a class="sfr-call${i === 0 ? " sfr-primary" : ""}" href="tel:${L.esc(n.replace(/\D/g, ""))}">${L.esc(L.t("sfr_call", { number: n }))}</a>`).join("")}</div>` : "";
  return alertNoteHtml(L.t, { word: "take_care", text: L.t("sfr_danger") }) + calls;
}
/** The one report form. Attached: only what is wrong is asked. Danger shows the emergency line at once. */
export function reportFormHtml(L: SfLook, f: SfForm, o: { now: number; account: string; titled?: boolean }): string {
  if (f.sent === QUEUED) return `<section class="sfr-card">${noticeHtml(L.t, { level: "info", text: L.t("sfr_queued") })}${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}<div class="sfr-btns">${sfBtn(L, "sfr:again", "sfr_again")}</div></section>`;
  if (f.sent) return `<section class="sfr-card">${noticeHtml(L.t, { level: "success", text: L.t("sfr_sent", { id: `\u2066${f.sent}\u2069` }) })}${sfP(L, L.t("sfr_sent_next"))}${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}<div class="sfr-btns">${sfBtn(L, "sfr:again", "sfr_again")}</div></section>`;
  const things = sortedOptions((Object.keys(SAFETY_RULES.things) as SaThing[]).map((k) => ({ value: k as string, label: L.t(`sfr_k_${k}`) })), L.lang).rest;
  const sorted = sortedOptions(saReasons(f.kind).filter((k) => k !== "other" && k !== "danger").map((k) => ({ value: k as string, label: L.t(`sfr_r_${k}`) })), L.lang).rest;
  const reasons = [{ value: "danger", label: L.t("sfr_r_danger") }, ...sorted, { value: "other", label: L.t("sfr_r_other") }];   // danger is always first, something else always last
  const what = f.attached
    ? `<p class="sfr-what"><strong>${L.esc(L.t("sfr_attached", { what: f.attached.label }))}</strong></p>`
    : `${sfSelect(L, "sfThing", "sfr:kind", L.t("sfr_thing"), things, f.kind)}<label class="sfr-field" for="sfRef"><span>${L.esc(L.t("sfr_ref"))}</span><input id="sfRef" data-in="sfr:ref" value="${L.esc(f.ref)}" placeholder="${L.esc(L.t("sfr_ref_hint"))}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${f.bad === "ref" ? noticeHtml(L.t, { level: "error", text: L.t("sfr_ref_missing"), fix: { label: L.t("sfr_ref"), focus: "sfRef" } }) : ""}`;
  return `<section class="sfr-card">${o.titled ? "" : `<h2>${L.esc(L.t("sfr_new"))}</h2>`}${what}
    ${sfSelect(L, "sfReason", "sfr:reason", L.t("sfr_reason"), reasons, f.reason, L.t("sfr_choose"))}
    ${f.bad === "reason" ? noticeHtml(L.t, { level: "error", text: L.t("sfr_reason_missing"), fix: { label: L.t("sfr_reason"), focus: "sfReason" } }) : ""}
    ${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}
    <label class="sfr-field" for="sfText"><span>${L.esc(L.t("sfr_text"))}</span><textarea id="sfText" rows="3" maxlength="${SAFETY_RULES.text_max}" data-in="sfr:text" data-draft="safety:new" placeholder="${L.esc(L.t("sfr_text_hint"))}">${L.esc(f.text)}</textarea></label>
    ${o.account ? `<label class="sfr-tick"><input type="checkbox" data-in="sfr:noname"${f.noName ? " checked" : ""}><span>${L.esc(L.t("sfr_noname"))}</span></label>` : ""}
    ${f.bad === "wait" || f.bad === "own" ? noticeHtml(L.t, { level: "error", text: L.t(`sfr_${f.bad}`), how: L.t(`sfr_${f.bad}_how`) }) : ""}
    ${f.reason ? sfP(L, L.t("sfr_first", { when: L.when(saDue(f.reason, o.now)) })) : ""}${sfP(L, L.t("sfr_private"), "sfr-note")}
    <div class="sfr-btns">${sfBtn(L, "sfr:send", "sfr_send", "sfr-primary")}</div></section>`;
}
const sfSend = (H: LiveSafety, st: RfState, f: SfForm): { ok: boolean; why?: string; id?: string } => H.report({ reporter: f.noName ? "" : st.account, target: f.attached ?? { kind: f.kind, ref: f.ref, label: "", owner: "", lang: "" }, reason: f.reason as SaReason, text: f.text, at: st.now });
/** Back online: what was kept goes now, in order, and the last one shows its number. One that is refused opens again with why. */
export function reportOnline(H: LiveSafety, st: RfState): boolean {
  if (!st.online || st.waiting.length === 0) return false;
  for (const f of st.waiting.splice(0)) { const r = sfSend(H, st, f); st.form = { ...f, sent: r.ok ? r.id! : "", bad: r.ok ? "" : r.why === "wait" || r.why === "own" ? r.why : "ref" }; } return true;
}
/** The form's typing and choices, kept where the page is drawn from. Returns true when the page should be drawn again. */
export function reportInput(st: RfState, box: string, value: string, checked: boolean): boolean {
  const f = st.form;
  if (box === "sfr:ref") f.ref = value; else if (box === "sfr:text") f.text = value; else if (box === "sfr:noname") f.noName = checked;
  else if (box === "sfr:kind") { f.kind = value as SaThing; if (f.reason && !saReasons(f.kind).includes(f.reason)) f.reason = ""; f.bad = ""; return true; }
  else if (box === "sfr:reason") { f.reason = value as SaReason | ""; f.bad = ""; return true; }
  return false;
}
/** One press; true when it was the form's own. */
export function reportAct(H: LiveSafety, st: RfState, act: string): boolean {
  const f = st.form; if (act === "sfr:again") { st.form = newSfForm(); return true; } if (act !== "sfr:send") return false;
  f.bad = ""; if (!f.attached && f.ref.trim() === "") { f.bad = "ref"; return true; } if (f.reason === "") { f.bad = "reason"; return true; }
  if (!st.online) { st.waiting.push({ ...f }); f.sent = QUEUED; return true; }
  const r = sfSend(H, st, f);
  if (r.ok) f.sent = r.id!; else f.bad = r.why === "wait" || r.why === "own" ? r.why : r.why === "reason" ? "reason" : "ref"; return true;
}
/** The form on a page that shows something from someone else: one press opens it with the thing attached, and it keeps itself. sent hears each
 *  report the moment it really goes, never one that still waits for the internet. */
export class ReportHost {
  readonly st: RfState = { account: "", now: 0, online: true, form: newSfForm(), waiting: [] };
  private readonly H: LiveSafety; private open = false; private wired = false; private told = 0;
  constructor(private readonly o: { look: () => SfLook; account: () => string; online: () => boolean; mint: () => string; redraw: () => void; sent: (r: { id: string; target: SaTarget; reason: SaReason }) => void }) { this.H = new LiveSafety([], o.mint, (code) => `LO${code}-`); }
  start(target: SaTarget): void { if (this.open && this.st.form.attached?.ref === target.ref) { this.open = false; return; } this.open = true; this.st.form = newSfForm(target); }
  close(): void { this.open = false; }
  isOpen(ref: string): boolean { return this.open && this.st.form.attached?.ref === ref; }
  private now(): void { this.st.now = Math.floor(Date.now() / 60_000); this.st.online = this.o.online(); this.st.account = this.o.account(); }
  private tell(): void { for (; this.told < this.H.reports.length; this.told++) { const r = this.H.reports[this.told]!, c = this.H.find(r.case)!; this.o.sent({ id: r.id, target: c.target, reason: c.reason }); } }
  /** What stands on the page now, or nothing. Draw it in the page's own place for it. */
  html(titled = true): string { this.wire(); this.now(); if (reportOnline(this.H, this.st)) this.tell(); return this.open ? `<div class="sfr-host">${reportFormHtml(this.o.look(), this.st.form, { now: this.st.now, account: this.st.account, titled })}</div>` : ""; }
  act(a: string): boolean {
    if (!a.startsWith("sfr:")) return false; this.now(); const at = this.st.form.attached; if (!reportAct(this.H, this.st, a)) return true;
    if (a === "sfr:again" && at) this.st.form = newSfForm(at); this.tell(); return true;
  }
  private wire(): void {
    if (this.wired || typeof document === "undefined") return; this.wired = true;
    const kept = (e: Event): void => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (this.open && k.startsWith("sfr:") && reportInput(this.st, k, i.value, i.checked)) this.o.redraw(); };
    document.addEventListener("input", (e) => { if ((e.target as HTMLElement).matches?.("textarea")) kept(e); }); document.addEventListener("change", (e) => { if ((e.target as HTMLElement).matches?.("select, input[type=checkbox]")) kept(e); });
  }
}
