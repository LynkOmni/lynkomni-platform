/** The staff desk of LynkStatus (build section 12; leaders register status: templates), a part of LynkOmni's Control Center, drawn only here on
 *  ts/src/statuslive.ts. People read only prepared wordings: the kind of problem, how bad it is, what it touches, what still works and the step.
 *  Every missing part is named and nothing is sent before it is filled in. Free text is only in the staff note, which never leaves the desk, and in
 *  the four parts of What happened. Rules: catalog/status.v1.json desk. Words sk_ and cc_ (the page's own pack). Acts are std:<what>:<value>.
 *  Times are whole minutes since 1970 (UTC). */
import { STATUS, STATUS_SERVICES } from "./status.generated.js";
import { stWorks } from "./statuslive.js";
import type { LiveStatus, StIncident, StKind, StPlanned, StRes, StState } from "./statuslive.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export type SkPart = "services" | "partner";
export interface SkForm { kind: StKind; state: StState; services: string[]; countries: string[]; partner: string }
export interface SkNote { at: number; who: string; text: string }
type SkBad = Exclude<StState, "normal" | "planned_work">;
const SK_BAD: readonly SkBad[] = ["slow", "partly_down", "down"];
/** The kinds that are about a partner, and the state each kind usually has: both read from the health signals of the register. */
const skSignal = (kind: StKind): { state: string; partner?: boolean } | undefined => Object.values(STATUS.signals.metrics as Readonly<Record<string, { kind: string; state: string; partner?: boolean }>>).find((m) => m.kind === kind);
export const skAboutPartner = (kind: StKind): boolean => skSignal(kind)?.partner === true;
/** A prepared wording for a kind of problem, still to be filled in. */
export const skTemplate = (kind: StKind): SkForm => ({ kind, state: (skSignal(kind)?.state ?? "slow") as StState, services: [], countries: [], partner: "" });
/** What is still missing, in the order of the form. Empty: it can be sent. */
export const skMissing = (f: SkForm): SkPart[] => [...(f.services.length ? [] : ["services" as const]), ...(skAboutPartner(f.kind) && f.partner === "" ? ["partner" as const] : [])];

export class StatusDesk {
  readonly notes = new Map<string, SkNote[]>();
  constructor(readonly live: LiveStatus) {}
  /** Someone reports a problem with a filled-in wording; it waits until a person confirms it. */
  report(who: string, f: SkForm, at: number): StRes { const no = skMissing(f)[0]; return no ? { ok: false, why: no } : this.live.suggest(who, { ...f, partner: skAboutPartner(f.kind) ? f.partner : "", at }); }
  waiting(): StIncident[] { return this.live.incidents.filter((i) => i.step === "suggested").sort((a, b) => a.from - b.from); }
  open(): StIncident[] { return this.live.incidents.filter((i) => i.confirmedBy !== null && i.to === null).sort((a, b) => a.from - b.from); }
  /** The minute the next update is due: so long after the last one as its state allows. */
  nextUpdate(i: StIncident): number { const u = i.updates.at(-1)!; return u.at + (STATUS.desk.update_within as Readonly<Record<string, number>>)[i.spans.at(-1)!.state]!; }
  late(at: number): StIncident[] { return this.open().filter((i) => at > this.nextUpdate(i)); }
  /** A note only staff see. */
  note(who: string, id: string, text: string, at: number): StRes {
    if (!this.live.can(who, "update")) return { ok: false, why: "role" };
    if (!this.live.incidents.some((i) => i.id === id)) return { ok: false, why: "missing" };
    const x = text.trim(); if (x === "") return { ok: false, why: "note" };
    this.notes.set(id, [...(this.notes.get(id) ?? []), { at, who, text: x.slice(0, STATUS.desk.note_max) }]); return { ok: true, id };
  }
}

export interface SkLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; service: (id: string) => string; person: (id: string) => string; when: (minute: number) => string; country: (code: string) => string; countries: readonly string[] }
export interface SkView { form: SkForm | null; plan: { services: string[]; countries: string[]; start: string; hours: string; why: string } | null; open: string; step: string; state: string; note: string; parts: Record<"cause" | "effect" | "done" | "changes", string>; msg: Notice | null }
const skEmpty = (): SkView["parts"] => ({ cause: "", effect: "", done: "", changes: "" });
export const newSkView = (): SkView => ({ form: null, plan: null, open: "", step: "", state: "", note: "", parts: skEmpty(), msg: null });
const SK_KIND: Readonly<Record<StKind, string>> = { pages_slow: "sk_k_pages", sign_in: "sk_k_sign_in", sync_late: "sk_k_sync", messages_late: "sk_k_messages", payments_waiting: "sk_k_payments", partner_down: "sk_k_partner", search: "sk_k_search", printing: "sk_k_printing" };
const SK_STATE: Readonly<Record<SkBad, string>> = { slow: "sk_s_slow", partly_down: "sk_s_partly", down: "sk_s_down" };
const SK_STEP: Readonly<Record<string, string>> = { investigating: "sk_t_look", identified: "sk_t_cause", monitoring: "sk_t_watch", resolved: "sk_t_over" };
const SK_WORKS: Readonly<Record<string, string>> = { offline: "sk_w_offline", cash: "sk_w_cash", signed_in: "sk_w_signed", queued: "sk_w_queued", bell: "sk_w_bell", other_ways: "sk_w_ways", menus: "sk_w_menus", by_message: "sk_w_message" };
const SK_SLOT: Readonly<Record<string, string>> = { payments: "sk_p_payments", cards: "sk_p_cards", messages: "sk_p_messages", delivery: "sk_p_delivery", exchange: "sk_p_exchange", identity: "sk_p_identity" };
const SK_PART = [["cause", "sk_r_cause", "sk_x_cause"], ["effect", "sk_r_effect", "sk_x_effect"], ["done", "sk_r_done", "sk_x_done"], ["changes", "sk_r_changes", "sk_x_changes"]] as const;
const SK_WORK: Readonly<Record<string, string>> = { soon: "sk_pw_soon", in_progress: "sk_pw_now", running_late: "sk_pw_late", done: "sk_pw_done" };

const skBtn = (L: SkLook, act: string, word: string, cls = "btn ghost", more = ""): string => `<button type="button" class="${cls}" data-act="std:${L.esc(act)}"${more}>${L.esc(L.t(word))}</button>`;
const skPick = (L: SkLook, id: string, word: string, k: string, now: string, xs: readonly { id: string; label: string }[], fixed = ""): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><select id="${id}" data-in="std:${k}"${fixed ? ` data-order="fixed" data-why="${fixed}"` : ""}>${xs.map((x) => `<option value="${L.esc(x.id)}"${x.id === now ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>`;
/** Choose one more, and take one off: for services and for countries. */
const skMany = (L: SkLook, id: string, word: string, k: "service" | "country", chosen: readonly string[], all: readonly string[], name: (x: string) => string, first: string): string =>
  `<div class="sk-many">${skPick(L, id, word, k, "", [{ id: "", label: L.t(first) }, ...menuOrder(all.filter((x) => !chosen.includes(x)).map((x) => ({ id: x, label: name(x) })), L.lang)])}${chosen.length ? `<div class="cc-acts">${chosen.map((x) => `<button type="button" class="btn ghost" data-act="std:off_${k}:${L.esc(x)}" aria-label="${L.esc(`${L.t("sk_take_off")}: ${name(x)}`)}">${L.esc(name(x))} ×</button>`).join("")}</div>` : ""}</div>`;
const skWhere = (L: SkLook, xs: readonly string[]): string => (xs.length ? xs.map(L.country).join(", ") : L.t("sk_everywhere"));

/** Exactly what people will read, part by part. */
function skReads(L: SkLook, f: SkForm, step: string): string {
  const { t, esc } = L, row = (w: string, v: string): string => `<li><span>${esc(t(w))}</span><strong>${v}</strong></li>`;
  return `<div class="sk-reads"><p class="cc-meta"><strong>${esc(t(SK_KIND[f.kind]))}</strong><span class="cc-chip">${esc(t(step === "resolved" ? "sk_s_normal" : SK_STATE[f.state as SkBad]))}</span><span>${esc(t(SK_STEP[step]!))}</span></p><ul class="cc-rows">
    ${f.services.length ? row("sk_affects", esc(f.services.map(L.service).join(", "))) : ""}${row("sk_where", esc(skWhere(L, f.countries)))}${f.partner && skAboutPartner(f.kind) ? row("sk_partner", esc(t(SK_SLOT[f.partner]!))) : ""}${row("sk_works", esc(stWorks(f.kind, f.partner).map((w) => t(SK_WORKS[w]!)).join(", ")))}</ul></div>`;
}
function skForm(L: SkLook, f: SkForm): string {
  const { t, esc } = L;
  return `<section class="cc-block"><h2>${esc(t("sk_say"))}</h2><div class="cc-form">${skPick(L, "skKind", "sk_kind", "kind", f.kind, menuOrder(STATUS.kinds.map((id) => ({ id, label: t(SK_KIND[id]) })), L.lang))}${skPick(L, "skState", "sk_state", "state", f.state, SK_BAD.map((id) => ({ id, label: t(SK_STATE[id]) })), "steps")}
    ${skAboutPartner(f.kind) ? skPick(L, "skPartner", "sk_partner", "partner", f.partner, [{ id: "", label: t("sk_pick") }, ...menuOrder(STATUS.partner_names.slots.map((id) => ({ id, label: t(SK_SLOT[id]!) })), L.lang)]) : ""}</div>
    ${skMany(L, "skService", "sk_affects", "service", f.services, STATUS_SERVICES.map((s) => s.id), L.service, "sk_pick")}${skMany(L, "skCountry", "sk_where", "country", f.countries, L.countries, L.country, f.countries.length ? "sk_pick" : "sk_everywhere")}
    <h3>${esc(t("sk_reads"))}</h3>${skReads(L, f, "investigating")}<div class="cc-acts">${skBtn(L, "report", "cc_save", "btn", " data-saves")}${skBtn(L, "stop", "close")}</div></section>`;
}
function skPlan(L: SkLook, p: NonNullable<SkView["plan"]>): string {
  const { t, esc } = L;
  return `<section class="cc-block"><h2>${esc(t("sk_plan"))}</h2>${skMany(L, "skService", "sk_affects", "service", p.services, STATUS_SERVICES.map((s) => s.id), L.service, "sk_pick")}${skMany(L, "skCountry", "sk_where", "country", p.countries, L.countries, L.country, p.countries.length ? "sk_pick" : "sk_everywhere")}
    <div class="cc-form"><label class="field" for="skStart"><span>${esc(t("sk_start"))}</span><input type="datetime-local" id="skStart" data-in="std:start" value="${esc(p.start)}" placeholder="2027-01-15 02:00"></label>${skPick(L, "skHours", "sk_hours", "hours", p.hours, Array.from({ length: STATUS.desk.max_hours }, (_, n) => ({ id: `${n + 1}`, label: new Intl.NumberFormat(L.lang).format(n + 1) })), "time_size")}
    <label class="field" for="skWhy"><span>${esc(t("sk_urgent"))}</span><input id="skWhy" data-in="std:why" value="${esc(p.why)}" placeholder="${esc(t("sk_urgent_hint"))}" autocomplete="off"></label></div>
    <div class="cc-acts">${skBtn(L, "plan_save", "cc_save", "btn", " data-saves")}${skBtn(L, "stop", "close")}</div></section>`;
}
const skOf = (i: StIncident): SkForm => ({ kind: i.kind, state: i.spans.at(-1)!.state, services: i.services, countries: i.countries, partner: i.partner });
function skIncident(D: StatusDesk, L: SkLook, st: SkView, i: StIncident, at: number, may: boolean): string {
  const { t, esc } = L, wait = i.step === "suggested", over = i.step === "resolved", late = !wait && !over && at > D.nextUpdate(i), next = (STATUS.moves as Readonly<Record<string, readonly string[]>>)[i.step] ?? [], notes = D.notes.get(i.id) ?? [], on = st.open === i.id;
  const what = wait ? "" : over ? `${SK_PART.map(([k, w, x]) => `<label class="field" for="sk_${k}"><span>${esc(t(w))}</span><textarea id="sk_${k}" class="hd-text" rows="2" data-in="std:part_${k}" data-draft placeholder="${esc(t(x))}">${esc(st.parts[k])}</textarea></label>`).join("")}<div class="cc-acts">${skBtn(L, "review", "hd_publish", "btn", " data-saves")}</div>`
    : `<div class="cc-form">${skPick(L, "skStep", "sk_next", "step", st.step || next[0]!, next.map((id) => ({ id, label: t(SK_STEP[id]!) })), "steps")}${skPick(L, "skNow", "sk_state", "now", st.state || i.spans.at(-1)!.state, SK_BAD.map((id) => ({ id, label: t(SK_STATE[id]) })), "steps")}</div><h3>${esc(t("sk_reads"))}</h3>${skReads(L, { ...skOf(i), state: (st.state || i.spans.at(-1)!.state) as StState }, st.step || next[0]!)}<div class="cc-acts">${skBtn(L, "update", "hd_publish", "btn")}</div>
      <label class="field" for="skNote"><span>${esc(t("sk_note"))}</span><input id="skNote" data-in="std:note" value="${esc(st.note)}" placeholder="${esc(t("sk_note_hint"))}" autocomplete="off" maxlength="${STATUS.desk.note_max}"></label><div class="cc-acts">${skBtn(L, "note", "cc_save")}</div>`;
  return `<section class="cc-block">${skReads(L, skOf(i), wait ? "investigating" : i.step)}<p>${esc(t("sk_started", { time: L.when(i.from) }))}</p>${late ? noticeHtml(t, { level: "warning", text: t("sk_late", { time: L.when(i.updates.at(-1)!.at) }), how: t("sk_late_how") }) : ""}
    ${notes.length ? `<ul class="cc-log" data-order="fixed" data-why="time_size">${notes.map((n) => `<li data-names="off">${esc(L.person(n.who))} · ${esc(L.when(n.at))}<br>${esc(n.text)}</li>`).join("")}</ul>` : ""}
    ${!may ? "" : wait ? `<div class="cc-acts">${skBtn(L, `yes:${i.id}`, "sk_confirm", "btn")}${skBtn(L, `no:${i.id}`, "sk_dismiss")}</div>` : on ? what : `<div class="cc-acts">${skBtn(L, `open:${i.id}`, over ? "sk_write" : "sk_update", "btn")}</div>`}</section>`;
}
function skWork(D: StatusDesk, L: SkLook, p: StPlanned, at: number, may: boolean): string {
  const { t, esc } = L, s = D.live.plannedState(p, at);
  return `<section class="cc-block"><p class="cc-meta"><strong>${esc(p.services.map(L.service).join(", "))}</strong><span class="cc-chip">${esc(t(SK_WORK[s]!))}</span></p><p>${esc(t("sk_window", { from: L.when(p.from), to: L.when(p.to) }))} · ${esc(skWhere(L, p.countries))}</p>${p.urgent ? `<p>${esc(p.urgent)}</p>` : ""}${may && s !== "done" ? `<div class="cc-acts">${skBtn(L, `${s === "soon" ? "begin" : "finish"}:${p.id}`, s === "soon" ? "sk_begin" : "sk_finish")}</div>` : ""}</section>`;
}
export function statusDeskHtml(D: StatusDesk, L: SkLook, st: SkView, me: string, at: number): string {
  const { t, esc } = L, S = D.live, up = S.can(me, "update"), due = S.reviewDue(at).map((x) => S.incidents.find((i) => i.id === x.id)!), none = (w = "cc_none"): string => `<p class="cc-empty">${esc(t(w))}</p>`;
  const part = (word: string, xs: string[], empty = "cc_none"): string => `<h2 class="hd-h">${esc(t(word))}</h2>${xs.length ? `<div class="cc-list-gap">${xs.join("")}</div>` : none(empty)}`, plans = S.planned.filter((p) => S.plannedState(p, at) !== "done");
  return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}${st.form ? skForm(L, st.form) : st.plan ? skPlan(L, st.plan) : `${up ? `<div class="cc-acts">${skBtn(L, "new", "sk_say", "btn")}${skBtn(L, "plan", "sk_plan")}</div>` : ""}
    ${D.waiting().length ? part("sk_waits", D.waiting().map((i) => skIncident(D, L, st, i, at, S.can(me, "confirm")))) : ""}${part("sk_now", D.open().map((i) => skIncident(D, L, st, i, at, up)), "sk_none_now")}
    ${due.length ? part("sk_write", due.map((i) => skIncident(D, L, st, i, at, S.can(me, "review")))) : ""}${part("sk_planned", plans.map((p) => skWork(D, L, p, at, S.can(me, "plan"))))}`}<p class="cc-small">${esc(t("sk_rule"))}</p>`;
}
export function statusDeskInput(st: SkView, k: string, v: string): "chosen" | "typed" | "" {
  if (!k.startsWith("std:")) return ""; const w = k.slice(4), f = st.form, on = f ?? st.plan;
  if (w === "service" || w === "country") { const xs = w === "service" ? on?.services : on?.countries; if (xs && v !== "" && !xs.includes(v)) xs.push(v); return "chosen"; }
  if (w === "kind" && f) { const n = skTemplate(v as StKind); st.form = { ...n, services: f.services, countries: f.countries, partner: skAboutPartner(n.kind) ? f.partner : "" }; return "chosen"; }
  if (w === "state" && f) { f.state = v as StState; return "chosen"; } if (w === "partner" && f) { f.partner = v; return "chosen"; }
  if (w === "step") { st.step = v; return "chosen"; } if (w === "now") { st.state = v; return "chosen"; } if (w === "hours" && st.plan) { st.plan.hours = v; return "chosen"; }
  if ((w === "start" || w === "why") && st.plan) { st.plan[w] = v; return "typed"; } if (w === "note") { st.note = v; return "typed"; }
  if (w.startsWith("part_")) { st.parts[w.slice(5) as keyof SkView["parts"]] = v; return "typed"; } return "";
}
/** One press; true when it was the desk's. told is asked after each step that was kept, so the people who follow it hear by a free way. */
export function statusDeskAct(D: StatusDesk, st: SkView, L: SkLook, me: string, online: boolean, at: number, act: string, told: (what: string, id: string) => void): boolean {
  const m = /^std:([a-z_]+)(?::(.*))?$/s.exec(act); if (!m) return false; const { t } = L, S = D.live, w = m[1]!, id = m[2] ?? ""; st.msg = null;
  const fresh = (): void => { st.step = ""; st.state = ""; st.note = ""; st.parts = skEmpty(); }, on = st.form ?? st.plan;
  if (w === "new") { st.form = skTemplate("pages_slow"); st.plan = null; return true; }
  if (w === "plan") { st.plan = { services: [], countries: [], start: "", hours: "1", why: "" }; st.form = null; return true; }
  if (w === "stop") { st.form = null; st.plan = null; return true; }
  if (w === "off_service" && on) { on.services = on.services.filter((x) => x !== id); return true; } if (w === "off_country" && on) { on.countries = on.countries.filter((x) => x !== id); return true; }
  if (w === "open") { st.open = id; fresh(); return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  let r: StRes;
  if (w === "report" && st.form) r = D.report(me, st.form, at);
  else if (w === "plan_save" && st.plan) { const p = st.plan, ms = Date.parse(p.start), from = Number.isNaN(ms) ? 0 : Math.floor(ms / 60_000); r = p.start === "" || Number.isNaN(ms) ? { ok: false, why: p.services.length ? "time" : "services" } : S.plan(me, { services: p.services, countries: p.countries, from, to: from + Number(p.hours) * 60, urgent: p.why }, at); }
  else if (w === "yes") r = S.confirm(me, id, at); else if (w === "no") r = S.dismiss(me, id, at);
  else if (w === "update") { const i = S.incidents.find((x) => x.id === st.open); r = i ? S.update(me, i.id, (st.step || (STATUS.moves as Readonly<Record<string, readonly string[]>>)[i.step]![0]!) as (typeof STATUS.steps)[number], at, (st.state || undefined) as StState | undefined) : { ok: false, why: "missing" }; }
  else if (w === "note") r = D.note(me, st.open, st.note, at); else if (w === "review") r = S.review(me, st.open, st.parts, at);
  else if (w === "begin") r = S.begin(me, id, at); else if (w === "finish") r = S.finish(me, id, at); else return false;
  if (r.ok) { if (w === "report" || w === "plan_save") { st.form = null; st.plan = null; } if (w === "note") st.note = ""; else { if (w === "update") st.open = ""; fresh(); } st.msg = { level: "success", text: t("cc_ok") }; if (w !== "note" && w !== "report" && w !== "no") told(w, r.id ?? id); return true; }
  const why = r.why ?? "", field = (word: string, label: string, focus: string): Notice => ({ level: "error", text: t(word), fix: { label: t(label), focus } });
  st.msg = why === "services" ? field("sk_e_service", "sk_affects", "skService") : why === "partner" ? field("sk_e_partner", "sk_partner", "skPartner") : why === "time" ? field("sk_e_time", "sk_start", "skStart") : why === "notice" ? field("sk_e_notice", "sk_urgent", "skWhy") : why === "note" ? field("cc_need_note", "sk_note", "skNote")
    : why === "parts" ? (() => { const p = SK_PART.find(([k]) => st.parts[k].trim() === "")!; return field("sk_e_parts", p[1], `sk_${p[0]}`); })() : { level: "info", text: t("crv_known") };
  return true;
}
