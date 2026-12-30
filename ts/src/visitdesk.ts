/** Visitors on the business's side (LynkAttend, EVERY OPTION piece 3): invitations with a pass, groups, kinds of visitor with their own questions and
 *  paper, the entrance's own settings, the list with search, corrections and deleting, and parcels at the desk. The rules are core/visitors.py and
 *  ts/src/visitorlive.ts; the cloud is people/visitors.py. No photo, no copy of an ID document, no recording. A later part (ts/src/later.ts). */
import type { AtLook, AttendDesk, Visitor } from "./attenddesk.js";
import { newId } from "./emulator.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, printPage, saveFile, screenDoc } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { qrSvg } from "./qr.js";
import { esc } from "./shell.js";
import { vpBadge, vpDayNo, vpKindName, vpNextDay, vpPassText, vpPlainName, vpState, vpWhen } from "./visitorlive.js";
import type { LiveVisits, VpAnswers, VpKind, VpSet, VpVisit } from "./visitorlive.js";
import { VISITORS } from "./visitors.generated.js";

const VD_K = VISITORS.kinds, vdLen = (x: string): number => [...x].length;
/** Everything wrong with a kind of visitor: its name, too many questions, and the number of each question that cannot stay as it is. */
export function vdKindProblems(k: VpKind): string[] {
  const out: string[] = [], given = (VD_K.given as readonly string[]).includes(k.id); if (!given && (!k.name.trim() || vdLen(k.name.trim()) > VD_K.name_max)) out.push("name"); if (k.questions.length > VD_K.questions_max) out.push("questions");
  k.questions.forEach((q, i) => { const n = vdLen(q.text.trim()); if (n < 1 || n > VD_K.question_max || !(VD_K.types as readonly string[]).includes(q.type) || !(q.type === "yes_no" ? ["", "yes", "no"] : [""]).includes(q.alert)) out.push(`q${i}`); }); return out;
}
export function vdSetProblems(s: Omit<VpSet, "badge_on">, people: readonly string[]): string[] {
  const out: string[] = [], names = s.kinds.filter((k) => !(VD_K.given as readonly string[]).includes(k.id)).map((k) => vpPlainName(k.name));
  if (s.walk_in && !people.includes(s.fallback)) out.push("fallback"); if (vdLen(s.welcome) > VISITORS.words_max) out.push("welcome"); if (vdLen(s.bye) > VISITORS.words_max) out.push("bye");
  if (!s.badge.includes(VISITORS.badge.always) || s.badge.some((x) => !(VISITORS.badge.parts as readonly string[]).includes(x))) out.push("badge");
  if (s.kinds.length > VD_K.max || new Set(names).size !== names.length || s.kinds.some((k) => vdKindProblems(k).length)) out.push("kinds"); return out;
}
/** A line of the list against a search: every word stands in the name, the day and the state are the same or not asked for. */
export const vdMatch = (row: { name: string; day: string; state: string }, words: string, day: string, state: string): boolean => { const n = vpPlainName(row.name); return vpPlainName(words).split(" ").filter(Boolean).every((w) => n.includes(w)) && (!day || day === row.day) && (!state || state === row.state); };
export interface VdChange { name?: string; host?: string; out?: number | null; why: string }
export function vdFixProblems(row: { name: string; host: string; in: number; out: number | null }, c: VdChange, now: number): string[] {
  const out: string[] = [], not = (v: unknown, was: unknown): boolean => v !== undefined && v !== null && v !== was; if (!not(c.name, row.name) && !not(c.host, row.host) && !not(c.out, row.out)) out.push("same");
  if (c.name !== undefined && (!c.name.trim() || vdLen(c.name.trim()) > VISITORS.name_max)) out.push("name"); if (c.out !== undefined && c.out !== null && !(row.in <= c.out && c.out <= now)) out.push("out");
  if (!c.why.trim() || vdLen(c.why.trim()) > VISITORS.reason_max) out.push("why"); return out;
}
/** A minute of a day on the clock of a place, in seconds; right on the days the clock changes too. */
export function vdAt(day: string, minute: number, tz: string): number {
  const want = vpDayNo(day)! * 86400 + minute * 60, f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); let s = want;
  for (let i = 0; i < 2; i++) { const p: Record<string, string> = {}; for (const x of f.formatToParts(s * 1000)) p[x.type] = x.value; s += want - (Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!, +p["hour"]!, +p["minute"]!) / 1000); } return s;
}
/** Each coming day of the visit with its start and end in seconds: what a calendar file says. */
export function vdHours(v: { from: string; until: string; start: number; end: number; every?: number }, tz: string): [string, number, number][] {
  const out: [string, number, number][] = []; for (let d = vpNextDay(v, v.from); d; d = vpNextDay(v, new Date((vpDayNo(d)! + 1) * 86_400_000).toISOString().slice(0, 10))) out.push([d, vdAt(d, v.start, tz), vdAt(d, v.end, tz)]); return out;
}
/** The same file as core/calendar_file.py: every day of the visit at its own hour. */
export function vdCalendar(rows: readonly (readonly [string, string, number, number])[], made: number): string {
  const z = (s: number): string => new Date(s * 1000).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z", txt = (v: string): string => v.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n");
  const fold = (l: string): string => { const out: string[] = []; let now = "", n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(now); now = ""; n = 0; } now += c; n += b; } return [...out, now].join("\r\n "); };
  return [...["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//Calendar file 1//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:LynkOmni", ...rows.flatMap(([id, title, a, b], i) => ["BEGIN:VEVENT", `UID:${txt(`${id}-${i}`)}@lynkomni.com`, `DTSTAMP:${z(made)}`, `DTSTART:${z(a)}`, `DTEND:${z(b)}`, `SUMMARY:${txt(title)}`, "END:VEVENT"]), "END:VCALENDAR"].map(fold), ""].join("\r\n");
}

export interface VdParcel { id: string; person: string; from: string; at: number; given: { to: string; at: number } | null }
export interface VdHost { look: () => AtLook; locale: () => string; tz: () => string; place: () => string; dir: () => "ltr" | "rtl"; boss: () => boolean; me: () => string; now?: () => number }
type VdForm = { name: string; host: string; out: string; why: string; no: string[]; sure: boolean };
const VD_MIN = (s: string): number => { const m = /^(\d\d):(\d\d)$/.exec(s); return m ? +m[1]! * 60 + +m[2]! : -1; }, vdTwo = (n: number): string => String(n).padStart(2, "0");
const VD_STATE = { waiting: "vp_waiting", expected: "vp_is_expected", inside: "ppl_at_vstate_inside", over: "ppl_at_vstate_left", no_show: "ppl_missed", refused: "ppl_at_vstate_refused", cancelled: "vp_cancelled" } as const;

export class VisitDesk {
  parcels: VdParcel[] = [];
  private f = VisitDesk.blank(); private note: string[] = []; private open = ""; private fix: VdForm = VisitDesk.noFix(); private words = ""; private day = ""; private state = "";
  private kind = ""; private kf: { k: VpKind; title: string; text: string; no: string[] } | null = null; private sf: (VpSet & { no: string[]; said: boolean }) | null = null;
  private pf = { title: "", text: "", no: false }; private nf = { name: "", reason: "", no: false }; private pc = { person: "", from: "", no: "", give: "", to: "" };
  constructor(private d: AttendDesk, private s: LiveVisits, private h: VdHost) { d.extVisits = { act: (w, v) => this.act(w, v), input: (k, v) => this.input(k, v) }; if (s.paper) this.pf = { title: s.paper.title, text: s.paper.text, no: false }; }
  private static blank(): { open: boolean; more: boolean; names: string; host: string; from: string; until: string; start: string; end: string; paper: boolean; every: number; group: string; kind: string; hosts: string[]; tell: string[]; answers: VpAnswers } { return { open: false, more: false, names: "", host: "", from: "", until: "", start: "09:00", end: "17:00", paper: false, every: 0, group: "", kind: "guest", hosts: [], tell: [], answers: {} }; }
  private static noFix(): VdForm { return { name: "", host: "", out: "", why: "", no: [], sure: false }; }
  private now(): number { return (this.h.now ?? Date.now)(); }
  private clock(ms: number): string { return new Intl.DateTimeFormat("en-GB", { timeZone: this.h.tz(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms); }
  private dayOf(ms: number): string { return new Intl.DateTimeFormat("en-CA", { timeZone: this.h.tz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(ms); }
  private say(d: string): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(Date.parse(d)); }
  private look(): Parameters<typeof vpWhen>[1] { const { t, icon } = this.h.look(); return { t, icon, boss: this.h.boss(), day: (d) => this.say(d), time: (m) => new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(m * 60_000) }; }
  private who(id: string): string { return this.d.person(id)?.name ?? ""; }
  private btn(act: string, key: string, cls = "ghost small", attrs = ""): string { return `<button type="button" class="${cls}" data-act="at:v:${act}" ${attrs}>${esc(this.h.look().t(key))}</button>`; }
  private tog(act: string, key: string, on: boolean): string { const { t } = this.h.look(); return `<button type="button" class="ph-toggle" data-act="at:v:${act}" aria-pressed="${on}"><span>${esc(t(key))}</span><strong>${esc(t(on ? "ppl_on" : "ppl_off"))}</strong></button>`; }
  private card(item: string, key: string, body: string): string { const l = esc(this.h.look().t(key)); return `<div class="card ph-card vp-card" data-item="${item}" role="group" aria-label="${l}"><h2>${l}</h2>${body}</div>`; }
  private fld(id: string, key: string, input: (a: string) => string, words = ""): string { const l = esc(words || this.h.look().t(key)); return `<label class="fld" for="vd-${id}"><span dir="auto">${l}</span>${input(`id="vd-${id}" data-in="at:v:${id}"`)}</label>`; }
  private text(id: string, key: string, val: string, hint: string, type = "text", words = ""): string { const l = esc(words || this.h.look().t(key)); return this.fld(id, key, (a) => `<input ${a} aria-label="${l}" type="${type}" autocomplete="off" placeholder="${esc(hint)}" value="${esc(val)}">`, words); }
  private long(id: string, key: string, val: string, hint: string, rows: number): string { const l = esc(this.h.look().t(key)); return this.fld(id, key, (a) => `<textarea ${a} aria-label="${l}" rows="${rows}" data-draft="at:v:${id}" placeholder="${esc(hint)}">${esc(val)}</textarea>`); }
  private pick(id: string, key: string, val: string, list: readonly [string, string][], none = ""): string { const l = esc(this.h.look().t(key)); return this.fld(id, key, (a) => `<select ${a} aria-label="${l}">${none ? `<option value="">${esc(none)}</option>` : ""}${list.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`); }
  private staff(): [string, string][] { return this.d.people.map((p) => [p.id, p.name]); }
  private ticks(act: string, key: string, on: readonly string[]): string { const { t } = this.h.look(); return `<div class="fld" role="group" aria-label="${esc(t(key))}"><span>${esc(t(key))}</span><div class="vp-kinds">${this.staff().map(([id, n]) => `<button type="button" class="ghost small" data-act="at:v:${act}:${id}" aria-pressed="${on.includes(id)}">${esc(n)}</button>`).join("")}</div></div>`; }
  private bad(field: string, text: string, how: string): string { return noticeHtml(this.h.look().t, { level: "error", field: `vd-${field}`, text, how }); }

  /** Who left or was not let in is no longer inside on the list of visits either. */
  private sync(): void { for (const v of this.d.visitors) if (v.state === "left" || v.state === "refused") this.s.left(v.id); }
  html(): string { this.sync(); const boss = this.h.boss(); return this.expected() + this.list() + this.parcelsHtml() + (boss ? this.kindsHtml() + this.doorHtml() + this.paperHtml() + this.namesHtml() : ""); }

  // ---- before the day
  private expected(): string {
    const { t } = this.h.look(), s = this.s, today = s.today(), f = this.f, boss = this.h.boss(), n = (w: string): boolean => this.note.includes(w);
    const rows = s.visits.filter((v) => !v.walk && !["over", "cancelled"].includes(vpState(v, today))).map((v) => {
      const st = vpState(v, today), c = s.shown.find((x) => x.id === v.id), also = [...v.hosts, ...v.tell].map((x) => this.who(x)).filter(Boolean), kind = v.kind === "guest" ? "" : vpKindName(s.kindOf(v), t);
      return `<li class="vp-item"><p><strong dir="auto">${esc(v.name)}</strong> <span class="tag">${esc(t(VD_STATE[st]))}</span>${kind ? ` <span class="tag">${esc(kind)}</span>` : ""}${v.group ? ` <span class="tag" dir="auto">${esc(v.group)}</span>` : ""}</p><p class="sub">${esc(t("ppl_at_visiting", { name: [this.who(v.host), ...v.hosts.map((x) => this.who(x))].join(", ") }))} · ${esc(vpWhen(v, this.look()))}${v.every ? ` · ${esc(t("ppl_vk_weekly"))}` : ""}</p>${also.length ? `<p class="sub">${esc(t("ppl_vk_tell"))}: ${esc(also.join(", "))}</p>` : ""}
      ${c ? `<div class="vp-code" role="status"><p>${esc(t("vp_code", { name: v.name, code: c.code }))}</p><div class="vp-qr" data-names="off">${qrSvg(vpPassText(c.code), t("ppl_vk_pass"), esc)}</div><div class="vp-acts">${this.btn(`pass:${v.id}`, "ppl_vk_pass_print")}${this.btn(`cal:${v.id}`, "ppl_vk_calendar")}</div></div>` : ""}
      <div class="vp-acts">${st === "waiting" && boss ? this.btn(`yes:${v.id}`, "vp_approve") + this.btn(`no:${v.id}`, "ppl_at_refuse") : ""}${st === "expected" ? this.btn(`code:${v.id}`, "vp_new_code") : ""}${st === "waiting" || st === "expected" ? this.btn(`cancel:${v.id}`, "vp_cancel") : ""}</div></li>`; }).join("");
    const kind = s.set.kinds.find((k) => k.id === f.kind) ?? null, paper = s.paperOf({ kind: f.kind });
    const more = f.more ? `${this.text("group", "ppl_vk_group", f.group, t("ppl_vk_group"))}${n("group") ? this.bad("group", t("ppl_vk_group"), t("ppl_vk_e_long", { n: VISITORS.group_max })) : ""}${this.tog("every", "ppl_vk_weekly", f.every > 0)}${this.ticks("host", "ppl_vk_also", f.hosts)}${this.ticks("tell", "ppl_vk_tell", f.tell)}${n("hosts") ? this.bad("host", t("ppl_vk_also"), t("ppl_vk_e_hosts", { n: VISITORS.hosts_max })) : ""}
        ${kind?.questions.length ? `<p class="sub">${esc(t("ppl_vk_fill"))}</p>${kind.questions.map((q) => (q.type === "yes_no" ? this.fld(`a:${q.id}`, "", (a) => `<select ${a} aria-label="${esc(q.text)}"><option value=""></option>${(["yes", "no"] as const).map((x) => `<option value="${x}"${f.answers[q.id] === x ? " selected" : ""}>${esc(t(x === "yes" ? "ppl_sv_yes" : "ppl_sv_no"))}</option>`).join("")}</select>`, q.text) : this.text(`a:${q.id}`, "", f.answers[q.id] ?? "", t("ppl_vk_answer"), "text", q.text))).join("")}` : ""}` : "";
    const form = f.open ? `<div class="vp-form">${this.long("names", "vp_names", f.names, t("hint_name"), 3)}${n("names") ? this.bad("names", t("vp_names"), t("vp_e_names", { n: VISITORS.names_at_once })) : ""}
        ${this.pick("vhost", "ppl_at_host", f.host, this.staff(), t("ppl_at_host"))}${n("host") ? this.bad("vhost", t("ppl_at_host"), t("vp_e_host")) : ""}${s.set.kinds.length > 1 ? this.pick("vkind", "ppl_vk_kind", f.kind, s.set.kinds.map((k) => [k.id, vpKindName(k, t)])) : ""}
        ${this.text("from", "vp_first", f.from, this.say(today), "date")}${this.text("until", "vp_last", f.until, this.say(today), "date")}${n("days") ? this.bad("until", t("vp_last"), t("vp_e_days", { n: VISITORS.longest_days })) : ""}<div class="vp-two">${this.text("start", "vp_from", f.start, "09:00", "time")}${this.text("end", "vp_to", f.end, "17:00", "time")}</div>${n("times") ? this.bad("end", t("vp_to"), t("vp_e_times")) : ""}
        ${paper ? this.tog("paper", "vp_need", f.paper) : ""}${more}${this.btn("save", "vp_invite", "primary", "data-saves")}<div class="vp-acts">${this.btn("more", "ppl_ql_more", "ghost", `aria-expanded="${f.more}"`)}${this.btn("shut", "vp_cancel", "ghost")}</div></div>` : `<button type="button" class="ghost" data-act="at:v:new">+ ${esc(t("vp_invite"))}</button>`;
    return this.card("visits_expected", "vp_expected", `${rows ? `<ul class="vp-list">${rows}</ul>` : `<p class="sub">${esc(t("ppl_at_no_visitors"))}</p>`}${form}`);
  }

  // ---- the list
  private rows(): Visitor[] { return this.d.visitors.filter((v) => vdMatch({ name: v.name, day: this.dayOf(v.at ?? this.now()), state: v.state }, this.words, this.day, this.state)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)); }
  /** Still signed in although the hours of their visit, or their day, are over. */
  private late(): Visitor[] { const now = this.now(), today = this.dayOf(now), m = VD_MIN(this.clock(now)); return this.d.visitors.filter((v) => { if (v.state !== "inside" || !v.at) return false; const x = v.visit ? this.s.visits.find((y) => y.id === v.visit) : undefined; return this.dayOf(v.at) < today || (x !== undefined && m > x.end); }); }
  private list(): string {
    const { t } = this.h.look(), l = this.rows(), late = this.late(), one = this.d.visitors.find((v) => v.id === this.open), name = (v: Visitor): string => (v.gone ? t("ppl_vk_gone") : v.name), st = ["inside", "waiting_for_manager", "left", "refused"] as const;
    const body = l.map((v) => `<tr><td data-label="${esc(t("ppl_at_name"))}"><bdi>${esc(name(v))}</bdi>${v.with ? ` ${esc(t("ppl_vk_with_n", { n: v.with }))}` : ""} <button type="button" class="ghost small" data-act="at:v:open:${v.id}" aria-expanded="${v.id === this.open}" aria-label="${esc(`${t("ntf_act_open")}: ${name(v)}`)}">${esc(t("ntf_act_open"))}</button></td><td data-label="${esc(t("ppl_at_host"))}">${esc(this.who(v.host))}</td><td data-label="${esc(t("ppl_qm_by_day"))}">${esc(this.say(this.dayOf(v.at ?? this.now())))}</td><td data-label="${esc(t("ppl_tc_inout"))}" dir="ltr">${v.at ? this.clock(v.at) : ""}${v.out ? ` – ${this.clock(v.out)}` : ""}</td><td data-label="${esc(t("of_col_state"))}">${esc(t(`ppl_at_vstate_${v.state}`))}</td></tr>`).join("");
    const heads = ["ppl_at_name", "ppl_at_host", "ppl_qm_by_day", "ppl_tc_inout", "of_col_state"];
    return this.card("visitor_list", "ppl_at_visitors", `${late.length ? `<div class="vp-code" role="status"><p>${esc(t("ppl_vk_late", { n: late.length }))}</p><div class="vp-acts">${this.btn("outall", "ppl_vk_out_all")}</div></div>` : ""}
      <div class="vp-two">${this.text("find", "ppl_vk_find", this.words, t("hint_name"))}${this.pick("fstate", "of_col_state", this.state, st.map((x) => [x, t(`ppl_at_vstate_${x}`)]), t("ntf_all"))}</div>${this.text("fday", "ppl_qm_by_day", this.day, this.say(this.s.today()), "date")}
      ${l.length ? `<div class="of-room"><table class="of-table of-stack"><thead><tr>${heads.map((x) => `<th>${esc(t(x))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>${outputsHtml((k) => t(k), esc, "at:v:out", "ghost small")}` : `<p class="sub">${esc(t(this.words || this.day || this.state ? "ppl_tc_none" : "ppl_at_no_visitors"))}</p>`}${one ? this.oneHtml(one, name(one)) : ""}`);
  }
  private oneHtml(v: Visitor, name: string): string {
    const { t } = this.h.look(), boss = this.h.boss(), x = v.visit ? this.s.visits.find((y) => y.id === v.visit) : undefined, k = x ? this.s.kindOf(x) : null, f = this.fix, may = boss && !v.gone;
    return `<div class="vp-item" data-item="one_visitor"><p><strong dir="auto">${esc(name)}</strong> <span class="tag">${esc(t(`ppl_at_vstate_${v.state}`))}</span></p>${boss && k && v.answers ? k.questions.filter((q) => v.answers![q.id]).map((q) => `<p class="sub"><span dir="auto">${esc(q.text)}</span> <strong dir="auto">${esc(q.type === "yes_no" ? t(v.answers![q.id] === "yes" ? "ppl_sv_yes" : "ppl_sv_no") : v.answers![q.id]!)}</strong></p>`).join("") : ""}
      ${(v.was ?? []).map((w) => `<p class="sub"><s dir="auto">${esc([w.name, this.who(w.host), w.out ? this.clock(w.out) : ""].filter(Boolean).join(" · "))}</s> ${esc(t("vp_reason"))}: <span dir="auto">${esc(w.why)}</span></p>`).join("")}
      <div class="vp-acts">${v.state === "inside" ? `<button type="button" class="ghost small" data-act="at:vout:${v.id}">${esc(t("ppl_at_sign_out"))}</button>` : ""}${v.gone || v.state === "refused" ? "" : this.btn(`badge:${v.id}`, "ppl_vk_badge_print")}</div>
      ${may ? `<h3>${esc(t("ppl_vk_fix"))}</h3>${this.text("xname", "ppl_at_name", f.name, t("hint_name"))}${f.no.includes("name") ? this.bad("xname", t("ppl_at_name"), t("ppl_at_name_needed")) : ""}${this.pick("xhost", "ppl_at_host", f.host, this.staff())}${v.out ? this.text("xout", "ppl_at_vstate_left", f.out, "17:00", "time") : ""}${f.no.includes("out") ? this.bad("xout", t("ppl_at_vstate_left"), t("ppl_tc_e_order")) : ""}${this.text("xwhy", "vp_reason", f.why, t("vp_reason"))}${f.no.includes("why") || f.no.includes("same") ? this.bad("xwhy", t("vp_reason"), t("ppl_vk_e_fix")) : ""}<div class="vp-acts">${this.btn("fix", "ppl_vk_fix", "primary small", "data-saves")}</div>` : ""}
      ${may && v.state !== "inside" && v.state !== "waiting_for_manager" ? (f.sure ? `<p role="status">${esc(t("ppl_vk_del_sure"))}</p><div class="vp-acts">${this.btn("del", "ppl_vk_del", "danger small")}${this.btn("keep", "vp_cancel")}</div>` : `<div class="vp-acts">${this.btn("sure", "ppl_vk_del")}</div>`) : ""}</div>`;
  }
  private readonly at = (v: Visitor, clock: string): number => vdAt(this.dayOf(v.at ?? this.now()), VD_MIN(clock), this.h.tz()) * 1000;
  private correct(): void {
    const v = this.d.visitors.find((x) => x.id === this.open), f = this.fix; if (!v || !this.h.boss() || v.gone) return; const was = { name: v.name, host: v.host, in: v.at ?? 0, out: v.out ?? null };
    const c: VdChange = { name: f.name, host: f.host, why: f.why, ...(v.out && f.out !== this.clock(v.out) ? { out: VD_MIN(f.out) < 0 ? -1 : Math.max(this.at(v, f.out), 0) } : {}) }; if (c.out && c.out > 0 && c.out < was.in && this.clock(was.in) === f.out) c.out = was.in;
    f.no = vdFixProblems(was, c, this.now()); if (f.no.length) return; (v.was ??= []).push({ name: was.name, host: was.host, out: was.out, why: f.why.trim(), at: this.now() }); v.name = f.name.trim(); v.host = f.host; if (c.out) v.out = c.out; this.start(v.id);
  }
  /** Deleted because the visitor asked: only that somebody came stays, never who. */
  private forget(): void {
    const v = this.d.visitors.find((x) => x.id === this.open); if (!v || !this.h.boss() || !this.fix.sure || v.state === "inside" || v.state === "waiting_for_manager") return; Object.assign(v, { name: "", gone: true, was: [], group: "", answers: {} });
    this.sync(); const x = this.s.visits.find((y) => y.id === v.visit); if (x && !x.log.some((l) => l.out === null)) this.s.visits = this.s.visits.filter((y) => y !== x); this.start("");
  }
  private start(id: string): void { this.open = id; const v = this.d.visitors.find((x) => x.id === id); this.fix = v ? { name: v.name, host: v.host, out: v.out ? this.clock(v.out) : "", why: "", no: [], sure: false } : VisitDesk.noFix(); }

  // ---- parcels
  private parcelsHtml(): string {
    const { t } = this.h.look(), p = this.pc, wait = this.parcels.filter((x) => !x.given), done = this.parcels.filter((x) => x.given).slice(-5).reverse();
    const line = (x: VdParcel, extra: string): string => `<li class="vp-item"><p><strong>${esc(this.who(x.person))}</strong>${x.from ? ` · <span dir="auto">${esc(t("ppl_vk_parcel_from"))}: ${esc(x.from)}</span>` : ""}</p><p class="sub">${esc(this.say(this.dayOf(x.at)))}, <span dir="ltr">${this.clock(x.at)}</span></p>${extra}</li>`;
    return this.card("parcels", "ppl_vk_parcels", `${wait.length + done.length ? `<ul class="vp-list">${wait.map((x) => line(x, p.give === x.id ? `${this.text("pto", "ppl_vk_given_to", p.to, t("hint_name"))}${p.no === "to" ? this.bad("pto", t("ppl_vk_given_to"), t("ppl_at_name_needed")) : ""}<div class="vp-acts">${this.btn(`pgiven:${x.id}`, "ppl_vk_give", "primary small", "data-saves")}</div>` : `<div class="vp-acts">${this.btn(`pgive:${x.id}`, "ppl_vk_give")}</div>`)).join("")}${done.map((x) => line(x, `<p class="sub">${esc(t("ppl_vk_given_to"))}: <span dir="auto">${esc(x.given!.to)}</span>, <span dir="ltr">${this.clock(x.given!.at)}</span></p>`)).join("")}</ul>` : `<p class="sub">${esc(t("ppl_vk_no_parcel"))}</p>`}
      ${this.pick("pfor", "ppl_vk_parcel_for", p.person, this.staff(), t("ppl_vk_parcel_for"))}${p.no === "person" ? this.bad("pfor", t("ppl_vk_parcel_for"), t("ppl_vk_e_person")) : ""}${this.text("pfrom", "ppl_vk_parcel_from", p.from, t("ppl_vk_parcel_from"))}${p.no === "from" ? this.bad("pfrom", t("ppl_vk_parcel_from"), t("ppl_vk_e_long", { n: VISITORS.parcel.from_max })) : ""}<div class="vp-acts">${this.btn("padd", "ppl_vk_parcel_add", "primary", "data-saves")}</div>`);
  }

  // ---- kinds of visitor, the entrance, the paper and the names to check: managers only
  private kindsHtml(): string {
    const { t } = this.h.look(), s = this.s, f = this.kf, given = (id: string): boolean => (VD_K.given as readonly string[]).includes(id);
    const edit = f ? `<div class="vp-form">${given(f.k.id) ? "" : this.text("kname", "ppl_at_name", f.k.name, t("ppl_vk_kind"))}${f.no.includes("name") || f.no.includes("twice") ? this.bad("kname", t("ppl_at_name"), t("ppl_ap_e_group")) : ""}${this.tog("kboss", "ppl_vk_always", f.k.manager)}
        ${f.k.questions.map((q, i) => `<div class="vp-item">${this.text(`qt:${i}`, "fb_col_question", q.text, t("fb_col_question"))}${f.no.includes(`q${i}`) ? this.bad(`qt:${i}`, t("fb_col_question"), t("ppl_vk_e_long", { n: VD_K.question_max })) : ""}${this.tog(`qyn:${i}`, "ppl_sv_type_yes_no", q.type === "yes_no")}${q.type === "yes_no" ? this.pick(`qa:${i}`, "ppl_vk_alert", q.alert, [["yes", t("ppl_sv_yes")], ["no", t("ppl_sv_no")]], t("dp_never")) : ""}${this.tog(`qm:${i}`, "ppl_vk_must", q.must)}<div class="vp-acts">${this.btn(`qdrop:${i}`, "ppl_sv_remove")}</div></div>`).join("")}
        ${f.k.questions.length < VD_K.questions_max ? this.btn("qadd", "ppl_vk_q_add", "ghost") : ""}<p class="sub">${esc(t("ppl_vk_ask_little"))}</p><h3>${esc(t("ppl_vk_own_paper"))}</h3>${this.text("ktitle", "vp_f_title", f.title, t("vp_paper"))}${this.long("ktext", "vp_f_text", f.text, t("vp_k_agree"), 4)}${f.no.includes("paper") ? this.bad("ktext", t("vp_f_text"), t("ppl_vk_e_paper")) : ""}
        <div class="vp-acts">${this.btn("ksave", "ppl_sv_save", "primary", "data-saves")}${this.btn("kshut", "vp_cancel", "ghost")}${given(f.k.id) || !s.set.kinds.some((k) => k.id === f.k.id) ? "" : this.btn("kdrop", "ppl_sv_remove", "ghost")}</div></div>` : `<div class="vp-acts">${s.set.kinds.length < VD_K.max ? this.btn("knew", "ppl_vk_kind_add", "ghost") : ""}</div>`;
    return this.card("visit_kinds", "ppl_vk_kinds", `<ul class="vp-list">${s.set.kinds.map((k) => `<li class="vp-item"><button type="button" class="ghost small" data-act="at:v:kind:${k.id}" aria-expanded="${this.kind === k.id}"><bdi>${esc(vpKindName(k, t))}</bdi></button>${k.questions.length || k.manager || s.papers[k.id] ? `<p class="sub">${[k.manager ? t("ppl_vk_always") : "", ...k.questions.map((q) => q.text), s.papers[k.id]?.title ?? ""].filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ")}</p>` : ""}</li>`).join("")}</ul>${edit}`);
  }
  private door(): VpSet & { no: string[]; said: boolean } { return (this.sf ??= { ...this.s.set, badge: [...this.s.set.badge], no: [], said: false }); }
  private doorHtml(): string {
    const { t } = this.h.look(), f = this.door(), PART: Record<string, string> = { name: "ppl_at_name", group: "ppl_vk_group", kind: "ppl_vk_kind", host: "ppl_at_host", day: "ppl_qm_by_day", with: "ppl_vk_with", place: "ppl_qu_place" };
    return this.card("visit_door", "ppl_vk_door", `${this.tog("walkin", "ppl_vk_walk_in", f.walk_in)}${f.walk_in ? `${this.pick("fallback", "ppl_vk_fallback", f.fallback, this.staff(), t("ppl_vk_fallback"))}${f.no.includes("fallback") ? this.bad("fallback", t("ppl_vk_fallback"), t("ppl_vk_e_person")) : ""}<p class="sub">${esc(t("ppl_vk_walk_note"))}</p>` : ""}
      ${this.text("welcome", "ppl_vk_welcome", f.welcome, t("ppl_vk_welcome"))}${this.text("bye", "ppl_vk_bye_words", f.bye, t("ppl_vk_bye"))}${f.no.includes("welcome") || f.no.includes("bye") ? this.bad(f.no.includes("welcome") ? "welcome" : "bye", t(f.no.includes("welcome") ? "ppl_vk_welcome" : "ppl_vk_bye_words"), t("ppl_vk_e_long", { n: VISITORS.words_max })) : ""}
      ${this.tog("badgeon", "ppl_vk_badge_on", f.badge_on)}${f.badge_on ? `<div class="vp-kinds" role="group" aria-label="${esc(t("ppl_vk_badge_on"))}">${VISITORS.badge.parts.filter((x) => x !== VISITORS.badge.always).map((x) => `<button type="button" class="ghost small" data-act="at:v:part:${x}" aria-pressed="${f.badge.includes(x)}">${esc(t(PART[x]!))}</button>`).join("")}</div>` : ""}
      <div class="vp-acts">${this.btn("dsave", "ppl_sv_save", "primary", "data-saves")}</div>${f.said ? `<p role="status">${esc(t("ppl_ql_saved"))}</p>` : ""}`);
  }
  private paperHtml(): string { const { t } = this.h.look(), P = this.pf; return this.card("visits_paper", "vp_paper", `${this.text("ptitle", "vp_f_title", P.title, t("vp_paper"))}${this.long("ptext", "vp_f_text", P.text, t("vp_k_agree"), 5)}${P.no ? this.bad("ptext", t("vp_f_text"), t("ppl_vk_e_paper")) : ""}<div class="vp-acts">${this.btn("psave", "ppl_sv_save", "primary", "data-saves")}</div>`); }
  private namesHtml(): string {
    const { t } = this.h.look(), N = this.nf;
    return this.card("visits_check", "vp_list", `<p class="sub">${esc(t("vp_list_help"))}</p>${this.s.list.length ? `<ul class="vp-list">${this.s.list.map((x) => `<li class="vp-item"><p><strong dir="auto">${esc(x.name)}</strong></p><p class="sub" dir="auto">${esc(x.reason)}</p><div class="vp-acts">${this.btn(`forget:${x.id}`, "ppl_sv_remove")}</div></li>`).join("")}</ul>` : ""}${this.text("nname", "ppl_at_name", N.name, t("hint_name"))}${this.text("nreason", "vp_reason", N.reason, t("vp_reason"))}${N.no ? this.bad("nname", t("ppl_at_name"), t("ppl_vk_e_name_reason")) : ""}<div class="vp-acts">${this.btn("nadd", "vp_add", "ghost", "data-saves")}</div>`);
  }

  // ---- paper that leaves the printer
  private page(title: string, body: string): void { const { t } = this.h.look(); void t; printPage(`<!doctype html><html dir="${this.h.dir()}" lang="${esc(this.h.locale())}"><meta charset="utf-8"><title>${esc(title)}</title><style>.qr-bg{fill:#fff}body{color:#000;font:16px/1.4 sans-serif;text-align:center;margin:24px}h1{font-size:28px;margin:8px 0}svg{inline-size:220px;block-size:220px}p{margin:6px 0}</style><body>${body}</body></html>`); }
  passBody(v: VpVisit, code: string): string { const { t } = this.h.look(); return `<h1>${esc(v.name)}</h1>${v.group ? `<p>${esc(v.group)}</p>` : ""}<p>${esc(this.h.place())}</p><p>${esc(vpWhen(v, this.look()))}${v.every ? ` · ${esc(t("ppl_vk_weekly"))}` : ""}</p><p>${esc(t("ppl_at_visiting", { name: this.who(v.host) }))}</p>${qrSvg(vpPassText(code), t("ppl_vk_pass"), esc)}<p><strong>${esc(code)}</strong></p><p>${esc(t("ppl_vk_pass_hint"))}</p>`; }
  badgeBody(v: Visitor): string {
    const x = this.s.visits.find((y) => y.id === v.visit), like = { name: v.name, group: v.group ?? "", kind: x?.kind ?? "guest" } as VpVisit;
    return vpBadge(like, this.s, { with: v.with ?? 0, place: this.h.place(), day: this.say(this.dayOf(v.at ?? this.now())), host: this.who(v.host) }, this.h.look().t).map((l, i) => (i ? `<p>${esc(l)}</p>` : `<h1>${esc(l)}</h1>`)).join("");
  }
  calendar(v: VpVisit): string { return vdCalendar(vdHours(v, this.h.tz()).map(([, a, b]) => [v.id, `${v.name} · ${this.h.place()}`, a, b] as const), Math.floor(this.now() / 1000)); }

  private act(w: string, v: string): void {
    const s = this.s, f = this.f, boss = this.h.boss(), me = { id: this.h.me(), boss }, flip = (l: string[], x: string): string[] => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]), { t } = this.h.look();
    switch (w) {
      case "new": this.f = { ...VisitDesk.blank(), open: true, from: s.today(), until: s.today(), paper: s.paperOf({ kind: "guest" }) !== null }; this.note = []; return;
      case "shut": this.f = VisitDesk.blank(); this.note = []; return;
      case "more": f.more = !f.more; return; case "every": f.every = f.every ? 0 : 7; return; case "paper": f.paper = !f.paper; return; case "host": f.hosts = flip(f.hosts, v); return; case "tell": f.tell = flip(f.tell, v); return;
      case "save": this.note = s.invite({ names: f.names.split("\n"), host: f.host, from: f.from, until: f.until, start: VD_MIN(f.start), end: VD_MIN(f.end), paper: f.paper, every: f.every, group: f.group.trim(), hosts: f.hosts, tell: f.tell, kind: f.kind, answers: f.answers }, me); if (!this.note.length) this.f = VisitDesk.blank(); else if (this.note.some((x) => x === "group" || x === "hosts")) f.more = true; return;
      case "code": s.again(v); return; case "cancel": s.cancel(v); return;
      case "pass": { const c = s.shown.find((x) => x.id === v); if (c) this.page(t("ppl_vk_pass"), this.passBody(s.get(v), c.code)); return; }
      case "cal": saveFile("visit.ics", new Blob([this.calendar(s.get(v))], { type: "text/calendar;charset=utf-8" })); return;
      case "open": this.start(this.open === v ? "" : v); return;
      case "outall": for (const x of this.late()) this.d.visitorOut(x.id); return;
      case "badge": { const x = this.d.visitors.find((y) => y.id === v); if (x && !x.gone) this.page(t("ppl_vk_badge_print"), this.badgeBody(x)); return; }
      case "out": if ((OUTPUT_KINDS as readonly string[]).includes(v)) { const doc = screenDoc("at:v:out", t("ppl_at_visitors"), [this.h.place(), t("of_out_made", { date: this.say(s.today()) })]); if (doc) deliverOutput(doc, v as OutputKind); } return;
      case "padd": { const p = this.pc; p.no = !this.d.person(p.person) ? "person" : vdLen(p.from.trim()) > VISITORS.parcel.from_max ? "from" : ""; if (!p.no) { this.parcels.push({ id: newId(), person: p.person, from: p.from.trim(), at: this.now(), given: null }); this.pc = { person: "", from: "", no: "", give: "", to: "" }; } return; }
      case "pgive": this.pc.give = v; this.pc.no = ""; this.pc.to = this.who(this.parcels.find((x) => x.id === v)?.person ?? ""); return;
      case "pgiven": { const x = this.parcels.find((y) => y.id === v), to = this.pc.to.trim(); if (!to || vdLen(to) > VISITORS.name_max) this.pc.no = "to"; else if (x && !x.given) { x.given = { to, at: this.now() }; this.pc.give = ""; this.pc.no = ""; } return; }
    }
    if (!boss) return;
    const k = this.kf, d = this.door(), q = k?.k.questions[Number(v)]; d.said = false;
    switch (w) {
      case "yes": case "no": s.decide(v, w === "yes", me.id); return;
      case "fix": this.correct(); return; case "sure": this.fix.sure = true; return; case "keep": this.fix.sure = false; return; case "del": this.forget(); return;
      case "kind": { const x = s.set.kinds.find((y) => y.id === v); this.kind = this.kind === v || !x ? "" : v; this.kf = this.kind ? { k: structuredClone(x!), title: s.papers[v]?.title ?? "", text: s.papers[v]?.text ?? "", no: [] } : null; return; }
      case "knew": this.kind = ""; this.kf = { k: { id: newId(), name: "", manager: false, questions: [] }, title: "", text: "", no: [] }; return;
      case "kshut": this.kf = null; this.kind = ""; return;
      case "kboss": if (k) k.k.manager = !k.k.manager; return; case "qadd": k?.k.questions.push({ id: newId(), text: "", type: "text", must: true, alert: "" }); return; case "qdrop": k?.k.questions.splice(Number(v), 1); return;
      case "qyn": if (q) { q.type = q.type === "yes_no" ? "text" : "yes_no"; q.alert = ""; } return; case "qm": if (q) q.must = !q.must; return;
      case "ksave": if (k) this.saveKind(k); return;
      case "kdrop": if (k) { s.set.kinds = s.set.kinds.filter((x) => x.id !== k.k.id); delete s.papers[k.k.id]; this.sf = null; this.kf = null; this.kind = ""; if (f.kind === k.k.id) f.kind = "guest"; } return;
      case "walkin": d.walk_in = !d.walk_in; return; case "badgeon": d.badge_on = !d.badge_on; return; case "part": d.badge = flip(d.badge, v); return;
      case "dsave": { const { no, said, ...set } = d; void no; void said; set.kinds = s.set.kinds; d.no = vdSetProblems(set, this.d.people.map((p) => p.id)); if (!d.no.length) { s.set = { ...set, badge: [...set.badge], welcome: set.welcome.trim(), bye: set.bye.trim() }; d.said = true; } return; }
      case "psave": this.pf.no = !s.setPaper(this.pf.title, this.pf.text); return;
      case "nadd": this.nf.no = !s.checkName(this.nf.name, this.nf.reason); if (!this.nf.no) this.nf = { name: "", reason: "", no: false }; return; case "forget": s.list = s.list.filter((n) => n.id !== v); return;
    }
  }
  private saveKind(k: { k: VpKind; title: string; text: string; no: string[] }): void {
    const s = this.s, rest = s.set.kinds.filter((x) => x.id !== k.k.id), own = k.title.trim() || k.text.trim(); k.no = vdKindProblems(k.k); if (k.k.name.trim() && rest.some((x) => vpPlainName(vpKindName(x, this.h.look().t)) === vpPlainName(k.k.name))) k.no.push("twice");
    if (own && (!k.title.trim() || !k.text.trim() || vdLen(k.title.trim()) > VISITORS.paper.title_max || vdLen(k.text.trim()) > VISITORS.paper.text_max)) k.no.push("paper"); if (k.no.length) return;
    const next = { ...k.k, name: k.k.name.trim(), questions: k.k.questions.map((q) => ({ ...q, text: q.text.trim() })) }; s.set.kinds = s.set.kinds.some((x) => x.id === next.id) ? s.set.kinds.map((x) => (x.id === next.id ? next : x)) : [...s.set.kinds, next];
    if (own) s.setPaper(k.title, k.text, next.id); else delete s.papers[next.id]; this.kf = null; this.kind = "";
  }
  private input(key: string, val: string): boolean {
    const f = this.f, x = this.fix, d = this.door(), k = this.kf, i = key.indexOf(":"), name = i < 0 ? key : key.slice(0, i), rest = i < 0 ? "" : key.slice(i + 1), q = k?.k.questions[Number(rest)];
    switch (name) {
      case "names": case "from": case "until": case "start": case "end": case "group": f[name] = val; return true;
      case "vhost": f.host = val; f.hosts = f.hosts.filter((h) => h !== val); return true; case "vkind": f.kind = val; f.answers = {}; f.paper = this.s.paperOf({ kind: val }) !== null; return true; case "a": f.answers[rest] = val; return true;
      case "find": this.words = val; return true; case "fstate": this.state = val; return true; case "fday": this.day = val; return true;
      case "xname": x.name = val; return true; case "xhost": x.host = val; return true; case "xout": x.out = val; return true; case "xwhy": x.why = val; return true;
      case "pfor": this.pc.person = val; return true; case "pfrom": this.pc.from = val; return true; case "pto": this.pc.to = val; return true;
      case "kname": if (k) k.k.name = val; return true; case "ktitle": if (k) k.title = val; return true; case "ktext": if (k) k.text = val; return true; case "qt": if (q) q.text = val; return true; case "qa": if (q) q.alert = val; return true;
      case "fallback": d.fallback = val; return true; case "welcome": d.welcome = val; return true; case "bye": d.bye = val; return true;
      case "ptitle": this.pf.title = val; return true; case "ptext": this.pf.text = val; return true; case "nname": this.nf.name = val; return true; case "nreason": this.nf.reason = val; return true;
      default: return false;
    }
  }
  /** Sandbox: visitors of the days before, so the list has something to search. */
  sample(): void { const p = this.d.people, day = 86_400_000, at = (n: number, h: string): number => vdAt(this.dayOf(this.now() - n * day), VD_MIN(h), this.h.tz()) * 1000; [["Kofi Boateng", 1, "09:10", "10:05"], ["Aline Uwera", 2, "14:00", "15:30"], ["Tom Okello", 6, "11:20", "11:50"]].forEach(([n, d, a, b], i) => { const x = p[(i + 1) % p.length]; if (x) this.d.visitors.push({ id: newId(), name: String(n), host: x.id, doc: "official", state: "left", allowedBy: null, guardian: false, at: at(Number(d), String(a)), out: at(Number(d), String(b)) }); }); }
}
