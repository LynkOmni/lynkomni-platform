/** The timecards of LynkAttend (EVERY OPTION, piece 1): a person's times from a day to a day, the place's own rounding and meal rule, changes with a
 *  reason beside the old line, the two answers "this is right", and print, PDF, Word, Excel and CSV. The rules are core/attend_rules.py and
 *  ts/src/attendrules.ts; the cloud is people/timecards.py. Nothing here says that somebody was late or absent. A later part (ts/src/later.ts). */
import type { AtLook, AttendDesk, Rec } from "./attenddesk.js";
import { ATCR, atcAnswerNo, atcCard, atcFixNo, atcMark, atcRuleWrong, atcSpan, atcState } from "./attendrules.js";
import type { AtcCard, AtcRec, AtcRule, AtcSpan, AtcState } from "./attendrules.js";
import { newId } from "./emulator.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, screenDoc } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { esc } from "./shell.js";

const TC_DAY = 86_400_000, tcTwo = (n: number): string => String(n).padStart(2, "0");
export const tcClock = (m: number): string => `${tcTwo(Math.floor(m / 60) % 24)}:${tcTwo(m % 60)}`;
/** Minutes from midnight of a typed time, or null. */
export const tcMinutes = (s: string): number | null => { const m = /^(\d{1,2}):(\d\d)$/.exec(s.trim()); return m && +m[1]! < 24 && +m[2]! < 60 ? +m[1]! * 60 + +m[2]! : null; };
/** The word always stands in the tag; the colour only helps. */
const TC_COLOUR: Record<AtcState, string> = { waiting: "", person: " tc-half", manager: " tc-half", both: " tc-full", changed: " warn" };
interface TcAnswer { mark: string; counted: number; at: number }
interface TcForm { rec: string; day: string; from: string; to: string; why: string; no: string }
export interface TcHost { look: () => AtLook; locale: () => string; tz: () => string; now?: () => number }
export class TimecardPage {
  private span: AtcSpan = "last_week"; private open = ""; private find = ""; private group = ""; private form: TcForm | null = null; private crossing = ""; private why = "double"; private said = ""; private no = "";
  rule: AtcRule = {}; private set = { step: "1", meal: false, after: "360", minutes: "30", bad: [] as string[] };
  private whole: Record<string, number[]> = {}; private answers = new Map<string, { person: TcAnswer | null; manager: TcAnswer | null }>();
  /** SANDBOX: times of the past weeks, labelled Sample; a check-in at this door stands beside them. */
  private past: Rec[] = [];
  constructor(private d: AttendDesk, private h: TcHost) { d.extCards = { act: (w, v) => this.act(w, v), input: (k, v) => this.input(k, v) }; }
  private now(): number { return (this.h.now ?? Date.now)(); }
  /** A moment on the place's own clock: its day number and minute. */
  private local(ms: number): { day: number; min: number } {
    const p: Record<string, string> = {}; for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: this.h.tz(), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms)) p[x.type] = x.value;
    return { day: Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!) / TC_DAY, min: +p["hour"]! * 60 + +p["minute"]! };
  }
  private at(day: number, min: number): number { const want = day * TC_DAY + min * 60_000; let ms = want; for (let i = 0; i < 2; i++) { const l = this.local(ms); ms += want - (l.day * TC_DAY + l.min * 60_000); } return ms; }
  private today(): number { return this.local(this.now()).day; }
  /** Every stay there is, at this door and of the weeks before, for the reports. */
  stays(): (Rec & { place: string })[] { const at = this.d.placeId; return this.all().map((x) => ({ ...x, place: at })); }
  private all(): Rec[] {
    if (!this.past.length) { const t = this.today(); for (let day = t - 45; day < t; day++) if ((day + 3) % 7 < 5) this.d.people.forEach((p, i) => { if ((day + i * 3) % 11 === 0) return; const a = 475 + ((day * 7 + i * 13) % 14), b = 1015 + ((day * 5 + i * 11) % 23); this.past.push({ id: newId(), person: p.id, inAt: this.at(day, a), outAt: day === atcSpan("last_week", t)[1] - 2 && i === 1 ? null : this.at(day, b), means: "idcn", backup: null, checker: null, flags: [], old: [] }); }); }
    return [...this.d.recs, ...this.past];
  }
  private rec(id: string): Rec | undefined { return this.all().find((r) => r.id === id); }
  private rows(person: string, [a, z]: [number, number]): AtcRec[] {
    return this.all().filter((r) => r.person === person).map((r) => { const l = this.local(r.inAt); return { id: r.id, day: l.day, in: l.min, out: r.outAt === null ? null : l.min + Math.floor((r.outAt - r.inAt) / 60_000), ...(r.gone ? { gone: true } : {}) }; }).filter((r) => r.day >= a && r.day <= z).sort((x, y) => x.day - y.day || x.in - y.in);
  }
  card(person: string): AtcCard & { recs: AtcRec[]; mark: string; state: AtcState; diff: number | null; days2: number[]; key: string } {
    const s = atcSpan(this.span, this.today()), key = `${person} ${s.join()}`, days2 = (this.whole[person] ?? []).filter((x) => x >= s[0] && x <= s[1]), recs = this.rows(person, s), c = atcCard(recs, this.rule, days2), mark = atcMark(recs, this.rule, days2), a = this.answers.get(key), old = [a?.person, a?.manager].find((x) => x && x.mark !== mark);
    return { ...c, recs, mark, key, days2, state: atcState(mark, a?.person ?? null, a?.manager ?? null), diff: old ? c.counted - old.counted : null };
  }
  private answer(person: string, manager: boolean): string | null {
    const c = this.card(person), no = atcAnswerNo(manager ? this.d.me : person, person, manager, c.open, atcSpan(this.span, this.today())[1], this.today()); if (no) return no;
    this.answers.set(c.key, { person: null, manager: null, ...this.answers.get(c.key), [manager ? "manager" : "person"]: { mark: c.mark, counted: c.counted, at: this.now() } }); return null;
  }
  private save(): void {
    const f = this.form!, day = /^\d{4}-\d\d-\d\d$/.test(f.day) ? Date.parse(f.day) / TC_DAY : NaN, a = tcMinutes(f.from), z = tcMinutes(f.to); if (!Number.isInteger(day) || a === null || (z === null && f.to.trim())) { f.no = "time"; return; }
    const end = z !== null && z <= a && z + 1440 - a <= ATCR.night_minutes ? z + 1440 : z, inAt = this.at(day, a), outAt = end === null ? null : this.at(day, a) + (end - a) * 60_000, m = (x: number): number => Math.floor(x / 60_000);
    f.no = atcFixNo(m(inAt), outAt === null ? null : m(outAt), this.all().filter((r) => r.person === this.open && r.id !== f.rec && !r.gone).map((r): [number, number | null] => [m(r.inAt), r.outAt === null ? null : m(r.outAt)]), m(this.now()), f.why) ?? ""; if (f.no) return;
    let r = f.rec ? this.rec(f.rec) : undefined; if (r) { r.old.push({ inAt: r.inAt, outAt: r.outAt, reason: f.why }); r.inAt = inAt; r.outAt = outAt; delete r.gone; } else { r = { id: newId(), person: this.open, inAt, outAt, means: "hand", backup: null, checker: null, flags: ["by_hand"], old: [{ outAt: null, reason: f.why }] }; this.past.push(r); }
    this.told(r, f.why); this.form = null;
  }
  /** The person's place at the door follows a changed time, and the change is told. */
  private told(r: Rec, why: string): void { const p = this.d.person(r.person); if (p && p.rec === r.id && (r.gone || r.outAt !== null)) p.state = r.gone ? "not_yet" : "out"; this.d.corrected(r.id, r.person, why); }
  private act(w: string, v: string): void {
    const L = this.h.look(); this.said = ""; this.no = "";
    if (w === "span") { this.span = v as AtcSpan; this.form = null; return; } if (w === "open") { this.open = this.open === v ? "" : v; this.form = null; this.crossing = ""; return; }
    if (w === "out") { const doc = this.doc(L); if (doc && (OUTPUT_KINDS as readonly string[]).includes(v)) deliverOutput(doc, v as OutputKind); return; }
    if (w === "person") { this.no = this.answer(this.open, false) ?? ""; return; } if (!L.mayManage) return;
    if (w === "yes") this.no = this.answer(this.open, true) ?? "";
    else if (w === "back") { if (this.crossing !== "back") { this.crossing = "back"; this.why = "agreed"; this.form = null; } else { const a = this.answers.get(this.card(this.open).key); if (a) a.manager = null; this.crossing = ""; this.d.tookBack(this.open); } }
    else if (w === "all") { const l = this.shown().map((p) => this.answer(p.id, true)); this.said = L.t("ppl_tc_yes_said", { n: l.filter((x) => x === null).length, m: l.filter((x) => x !== null).length }); }
    else if (w === "add") this.form = { rec: "", day: new Date(atcSpan(this.span, this.today())[0] * TC_DAY).toISOString().slice(0, 10), from: "", to: "", why: "missed_check_in", no: "" };
    else if (w === "change") { const r = this.rec(v)!, l = this.local(r.inAt); this.crossing = ""; this.form = { rec: v, day: new Date(l.day * TC_DAY).toISOString().slice(0, 10), from: tcClock(l.min), to: r.outAt === null ? "" : tcClock(this.local(r.outAt).min), why: r.outAt === null ? "missed_check_out" : "wrong_time", no: "" }; }
    else if (w === "save" && this.form) this.save(); else if (w === "close") { this.form = null; this.crossing = ""; }
    else if (w === "cross") { if (this.crossing !== v) { this.crossing = v; this.why = "double"; this.form = null; } else { const r = this.rec(v)!; r.old.push({ inAt: r.inAt, outAt: r.outAt, reason: this.why }); r.gone = this.why; r.outAt ??= r.inAt; this.crossing = ""; this.told(r, this.why); } }
    else if (w === "meal") { const l = this.whole[this.open] ?? [], n = Number(v); this.whole[this.open] = l.includes(n) ? l.filter((x) => x !== n) : [...l, n]; }
    else if (w === "mealon") this.set.meal = !this.set.meal;
    else if (w === "rule") { const s = this.set, r: AtcRule = { ...(s.step === "1" ? {} : { step: Number(s.step) }), ...(s.meal ? { meal: { after: Number(s.after), minutes: Number(s.minutes) } } : {}) }; s.bad = atcRuleWrong(r); if (!s.bad.length) { this.rule = r; this.said = L.t("wf_ok_saved"); } }
  }
  private input(k: string, v: string): boolean {
    const f = this.form; if (k === "find") { this.find = v; return true; } if (k === "group") { this.group = v; return true; } if (k === "why") { this.why = v; return false; } if (k === "step" || k === "after" || k === "minutes") { this.set[k] = v; return false; }
    if (f && (k === "day" || k === "from" || k === "to" || k === "reason")) f[k === "reason" ? "why" : k] = v; return false;
  }
  private shown(): AttendDesk["people"] { const q = this.find.trim().toLocaleLowerCase(); return this.d.people.filter((p) => (!this.group || this.d.groupOf[p.id] === this.group) && (!q || p.name.toLocaleLowerCase().includes(q))); }
  private day(n: number, long = false): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", ...(long ? { dateStyle: "medium" } : { weekday: "short", day: "numeric", month: "short" }) }).format(n * TC_DAY); }
  private hm(L: AtLook, m: number): string { return L.t("ppl_at_h_m", { h: Math.floor(m / 60), m: m % 60 }); }
  private whyName(L: AtLook, w: string): string { return L.t(w === "device_clock_wrong" ? "ppl_flag_device_clock_wrong" : w === "other" ? "ppl_at_hand_other" : `ppl_tc_why_${w}`); }
  private doc(L: AtLook): ReturnType<typeof screenDoc> {
    const s = atcSpan(this.span, this.today()), p = this.d.person(this.open), doc = screenDoc("at:c:out", p ? `${L.t("ppl_tc_title")}: ${p.name}` : L.t("ppl_tc_title"), [`${this.day(s[0], true)} – ${this.day(s[1], true)}`, L.t("of_out_made", { date: this.day(this.today(), true) })]); if (!doc || !p) return doc;
    return { ...doc, sections: [...doc.sections, { heading: L.t("ppl_tc_title"), lines: [`${L.t("ppl_tc_sig_person")}: ______________________________`, `${L.t("ppl_tc_sig_manager")}: ______________________________`] }] };
  }
  private select(L: AtLook, id: string, key: string, label: string, opts: [string, string][], now: string): string { return `<label class="field" for="${id}"><span>${esc(label)}</span><select id="${id}" data-in="at:c:${key}">${opts.map(([v, x]) => `<option value="${esc(v)}" ${v === now ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`; }
  private formHtml(L: AtLook): string {
    const f = this.form!, box = (id: string, k: "day" | "from" | "to", label: string, type: string, eg: string): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" type="${type}" data-in="at:c:${k}" value="${esc(f[k])}" placeholder="${eg}" dir="ltr"></label>`;
    return `<div class="ql" data-item="card_form"><p class="nm">${esc(L.t(f.rec ? "change" : "ppl_tc_add"))}</p>${box("tcD", "day", L.t("ppl_sv_type_date"), "date", "2026-12-24")}<div class="ph-row">${box("tcF", "from", L.t("ppl_check_in"), "time", "08:00")}${box("tcT", "to", L.t("ppl_at_check_out"), "time", "17:00")}</div>
      ${this.select(L, "tcW", "reason", L.t("acl_f_reason"), ATCR.why.filter((w) => w !== "double").map((w) => [w, this.whyName(L, w)]), f.why)}${f.no ? noticeHtml(L.t, { level: "error", text: L.t(`ppl_tc_e_${f.no}`, { n: ATCR.longest_minutes / 60 }), field: f.no === "time" || f.no === "order" ? "tcT" : "tcF", how: L.t("fd_type_again") }) : ""}
      <div class="ph-row"><button type="button" class="primary small" data-act="at:c:save" data-saves>${esc(L.t("ppl_sv_save"))}</button><button type="button" class="ghost small" data-act="at:c:close">${esc(L.t("of_cancel"))}</button></div></div>`;
  }
  private one(L: AtLook, id: string): string {
    const p = this.d.person(id); if (!p) return ""; const c = this.card(id), off = L.mayManage ? "" : ` disabled data-why="${esc(L.t("fd_ask_manager"))}"`, t = L.t, step = (this.rule.step ?? 1) > 1, meal = this.rule.meal !== undefined, heads = ["ppl_qm_by_day", "ppl_tc_inout", "ppl_tc_exact", ...(step ? ["ppl_tc_round"] : []), ...(meal ? ["ppl_tc_meal"] : [])];
    const line = (r: AtcRec): string => { const x = this.rec(r.id)!, was = x.old.map((o) => (o.inAt === undefined ? this.whyName(L, o.reason) : `${t("cs_col_before")}: ${tcClock(this.local(o.inAt).min)} – ${o.outAt === null ? "…" : tcClock(this.local(o.outAt).min)}, ${this.whyName(L, o.reason)}`)), time = `<span dir="ltr">${tcClock(r.in)} – ${r.out === null ? "…" : tcClock(r.out)}</span>`;
      return `<div class="tc-line">${r.gone ? `<s>${time}</s> <span class="tag">${esc(t("ppl_tc_crossed"))}</span>` : `${time}${r.out === null ? ` <span class="tag warn">${esc(t("ppl_at_no_check_out"))}</span>` : ""}`}${was.map((w) => `<br><span class="sub">${esc(w)}</span>`).join("")}<div class="ph-row"><button type="button" class="ghost small" data-act="at:c:change:${r.id}"${off}>${esc(t("change"))}</button>${r.gone ? "" : `<button type="button" class="ghost small" data-act="at:c:cross:${r.id}"${off}>${esc(t("ppl_tc_cross"))}</button>`}</div>
        ${this.crossing === r.id ? `<div class="ql">${this.select(L, "tcX", "why", t("acl_f_reason"), ATCR.why.map((w) => [w, this.whyName(L, w)]), this.why)}<div class="ph-row"><button type="button" class="primary small" data-act="at:c:cross:${r.id}">${esc(t("ppl_tc_cross"))}</button><button type="button" class="ghost small" data-act="at:c:close">${esc(t("of_cancel"))}</button></div></div>` : ""}</div>`; };
    const days = [...new Set(c.recs.map((r) => r.day))], cell = (h: string, x: string): string => `<td data-label="${esc(t(h))}">${x}</td>`;
    const body = days.map((n) => { const d = c.days.find((x) => x.day === n) ?? { day: n, exact: 0, step: 0, meal: 0, open: 0 }, given = c.days2.includes(n);
      return `<tr>${[esc(this.day(n)), c.recs.filter((r) => r.day === n).map(line).join(""), esc(this.hm(L, d.exact)), ...(step ? [esc(this.hm(L, d.step))] : []), ...(meal ? [`${d.meal ? `−${esc(this.hm(L, d.meal))}` : "0"}${d.meal || given ? `<div class="ph-row"><button type="button" class="ghost small" data-act="at:c:meal:${n}"${off}>${esc(t(given ? "ppl_tc_again" : "ppl_tc_give"))}</button></div>` : ""}`] : [])].map((x, i) => cell(heads[i]!, x)).join("")}</tr>`; }).join("");
    const said = this.answers.get(c.key), no = this.no ? noticeHtml(t, { level: "error", text: t(`ppl_tc_no_${this.no}`), how: t(this.no === "open" ? "ppl_at_fix_time" : "fd_check_retry") }) : "";
    return `<div class="ql" data-item="one_card"><p class="nm">${esc(p.name)} <span class="tag${TC_COLOUR[c.state]}">${esc(t(`ppl_tc_st_${c.state}`))}</span></p>${([["person", said?.person], ["manager", said?.manager]] as const).map(([w, x]) => (x ? `<p class="sub">${esc(t(`ppl_tc_st_${w}`))} · ${esc(this.day(this.local(x.at).day))}, <span dir="ltr">${tcClock(this.local(x.at).min)}</span></p>` : "")).join("")}${days.length ? `<div class="of-room"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${esc(t(h))}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>` : `<p class="sub">${esc(t("ppl_tc_empty"))}</p>`}
      <p><strong>${esc(t("ppl_tc_time"))}: ${esc(this.hm(L, c.counted))}</strong>${c.diff ? ` · ${esc(t("ppl_tc_diff", { time: `${c.diff < 0 ? "−" : "+"}${this.hm(L, Math.abs(c.diff))}` }))}` : ""}</p>${no}
      <div class="ph-row"><button type="button" class="ghost small" data-act="at:c:add"${off}>${esc(t("ppl_tc_add"))}</button>${said?.manager ? `<button type="button" class="ghost small" data-act="at:c:back"${off}>${esc(t("ppl_tc_back"))}</button>` : ""}${said?.manager?.mark === c.mark ? "" : `<button type="button" class="primary small" data-act="at:c:yes"${off}>${esc(t("ppl_tc_yes"))}</button>`}<button type="button" class="ghost small" data-act="at:c:person">${esc(t("ppl_tc_sandbox_person"))}</button></div>${this.crossing === "back" ? `<div class="ql">${this.select(L, "tcB", "why", t("acl_f_reason"), (["agreed", "wrong_time", "other"] as const).map((x) => [x, this.whyName(L, x)]), this.why)}<div class="ph-row"><button type="button" class="primary small" data-act="at:c:back"${off}>${esc(t("ppl_tc_back"))}</button><button type="button" class="ghost small" data-act="at:c:close">${esc(t("of_cancel"))}</button></div></div>` : ""}${this.form ? this.formHtml(L) : ""}</div>`;
  }
  html(): string {
    const L = this.h.look(), t = L.t, off = L.mayManage ? "" : ` disabled data-why="${esc(t("fd_ask_manager"))}"`, s = atcSpan(this.span, this.today()), l = this.shown(), name: Record<string, string> = { week: "dv_this_week", last_week: "ppl_tc_last_week", two_weeks: "ppl_tc_two_weeks", month: "ppl_qm_span_month", last_month: "dv_last_month" };
    const heads = ["ppl_people", "ppl_tc_time", "of_col_state"], rows = l.map((p) => { const c = this.card(p.id); return `<tr>${[`${esc(p.name)}<div class="ph-row"><button type="button" class="ghost small" data-act="at:c:open:${p.id}" aria-expanded="${this.open === p.id}">${esc(t(this.open === p.id ? "close" : "ntf_act_open"))}</button></div>`, esc(this.hm(L, c.counted)), `<span class="tag${TC_COLOUR[c.state]}">${esc(t(`ppl_tc_st_${c.state}`))}</span>${c.open ? ` <span class="tag warn">${esc(t("ppl_at_no_check_out"))}</span>` : ""}`].map((x, i) => `<td data-label="${esc(t(heads[i]!))}">${x}</td>`).join("")}</tr>`; }).join("");
    const S = this.set, num = (id: string, k: "after" | "minutes", label: string): string => `<label class="field" for="${id}"><span>${esc(t(label))}</span><input id="${id}" data-in="at:c:${k}" inputmode="numeric" value="${esc(S[k])}" placeholder="${k === "after" ? 360 : 30}" dir="ltr"${off}></label>`, one = this.open && l.some((p) => p.id === this.open) ? this.one(L, this.open) : "";
    const card = (item: string, title: string, body: string): string => `<div class="card ph-card" data-item="${item}" role="group" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}</div>`;
    return card("hours_report", t("ppl_tc_title"), `<div class="ph-row" role="group">${ATCR.spans.map((x) => `<button type="button" class="ghost small" data-act="at:c:span:${x}" aria-pressed="${x === this.span}">${esc(t(name[x]!))}</button>`).join("")}</div><p class="sub">${esc(this.day(s[0], true))} – ${esc(this.day(s[1], true))} <span class="tag">${esc(t("ppl_qm_sample"))}</span></p>
      <label class="field" for="tcFind"><span>${esc(t("ppl_tc_find"))}</span><input id="tcFind" type="search" data-recents="at:cards" data-in="at:c:find" value="${esc(this.find)}" placeholder="${esc(t("hint_name"))}" autocomplete="off"></label>${this.d.groups.length ? this.select(L, "tcG", "group", t("of_group"), [["", t("ppl_ap_all_groups")], ...this.d.groups.map((g): [string, string] => [g, g])], this.group) : ""}
      ${one || (l.length ? `<div class="of-room"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${esc(t(h))}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="sub">${esc(t("ppl_tc_none"))}</p>`)}${one ? `<button type="button" class="ghost inline" data-act="at:c:open:${this.open}">${esc(t("ppl_tc_everybody"))}</button>` : `<button type="button" class="primary inline" data-act="at:c:all"${off}>${esc(t("ppl_tc_yes_all"))}</button>`}
      ${this.said ? `<p class="info" role="status">${esc(this.said)}</p>` : ""}${outputsHtml((k) => t(k), esc, "at:c:out", "ghost small")}<p class="sub">${esc(t("ppl_tc_rule"))}</p>`)
      + card("card_rule", t("ppl_tc_how"), `<div class="ql">${this.select(L, "tcStep", "step", t("ppl_tc_step"), ATCR.steps.map((x) => [String(x), x === 1 ? t("ppl_tc_step1") : t("sk_minutes", { n: x })]), S.step)}<button type="button" class="ph-toggle" data-act="at:c:mealon" aria-pressed="${S.meal}"${off}><span>${esc(t("ppl_tc_meal_on"))}</span><strong>${esc(t(S.meal ? "ppl_on" : "ppl_off"))}</strong></button>
        ${S.meal ? `<div class="ph-row">${num("tcA", "after", "ppl_tc_meal_after")}${num("tcM", "minutes", "ppl_tc_meal_min")}</div>` : ""}${S.bad.length ? noticeHtml(t, { level: "error", text: t("ppl_tc_e_meal", { a: ATCR.meal_after[0], b: ATCR.meal_after[1], c: ATCR.meal_minutes[0], d: ATCR.meal_minutes[1] }), field: "tcA", how: t("fd_type_again") }) : ""}<button type="button" class="primary inline" data-act="at:c:rule"${off}>${esc(t("ppl_sv_save"))}</button></div>`);
  }
}
