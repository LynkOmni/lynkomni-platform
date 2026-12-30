/** Everyone inside, events, door devices, all places and the report (LynkAttend, EVERY OPTION piece 4). The rules are core/attend_inside.py and
 *  ts/src/attendinside.ts; the cloud is people/attend_inside.py. A drill keeps the time and the numbers, never who; nobody is ranked. A later part
 *  (ts/src/later.ts). */
import type { AtLook, AttendDesk } from "./attenddesk.js";
import { ainDrill, ainEarned, ainEventWrong, ainHeard, ainLineOk, ainNames, ainReport, ainRoll, ainSessionWrong, AIR } from "./attendinside.js";
import type { AinBy, AinDrill, AinEvent, AinMark, AinRec, AinSession } from "./attendinside.js";
import { newId } from "./emulator.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, printPage, screenDoc } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { esc } from "./shell.js";
import { vpDayNo, vpPlainName } from "./visitorlive.js";

const AI_DAY = 86_400_000, aiMin = (s: string): number => { const m = /^(\d\d):(\d\d)$/.exec(s); return m ? +m[1]! * 60 + +m[2]! : -1; }, aiTwo = (n: number): string => String(n).padStart(2, "0"), aiClock = (m: number): string => `${aiTwo(Math.floor(m / 60))}:${aiTwo(m % 60)}`;
interface AiPerson { id: string; name: string; code: string }
interface AiEvent extends AinEvent { id: string; need: number; sessions: AinSession[]; people: AiPerson[]; here: Record<string, string[]> }
interface AiRoll { began: number; allSafe: number | null; drill: boolean; marks: Record<string, AinMark>; points: Record<string, string> }
export interface AiHost { look: () => AtLook; locale: () => string; dir: () => "ltr" | "rtl"; tz: () => string; places: () => { id: string; name: string }[]; recs: () => { person: string; place: string; inAt: number; outAt: number | null; gone?: string }[]; now?: () => number; letters?: (n: number) => string }
export class AttendInsidePage {
  roll: AiRoll | null = null; drills: (AinDrill & { at: number })[] = []; points: string[] = []; events: AiEvent[] = [];
  private pf = ""; private bad = ""; private say = ""; private open = ""; private lf = { text: "", urgent: false }; private code = ""; private found: string | null = null; private dn: Record<string, string> = {};
  private ef = { name: "", from: "", to: "", need: "80", no: [] as string[] }; private sf = { name: "", day: "", start: "09:00", end: "12:00", no: [] as string[] }; private people = "";
  private by: AinBy = "person"; private from = ""; private to = ""; private place = "";
  constructor(private d: AttendDesk, private h: AiHost) { d.extInside = { act: (w, v) => this.act(w, v), input: (k, v) => this.input(k, v) }; const t = this.today(); this.from = this.iso(t - 6); this.to = this.iso(t); }
  private now(): number { return (this.h.now ?? Date.now)(); }
  private local(ms: number): { day: number; min: number } { const p: Record<string, string> = {}; for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: this.h.tz(), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms)) p[x.type] = x.value; return { day: Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!) / AI_DAY, min: +p["hour"]! * 60 + +p["minute"]! }; }
  private today(): number { return this.local(this.now()).day; }
  private iso(day: number): string { return new Date(day * AI_DAY).toISOString().slice(0, 10); }
  private day(day: number): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(day * AI_DAY); }
  private clock(ms: number): string { return aiClock(this.local(ms).min); }
  private took(s: number): string { return `${Math.floor(s / 60)}:${aiTwo(s % 60)}`; }
  private may(): boolean { return this.h.look().mayManage; }
  private btn(act: string, key: string, cls = "ghost small", attrs = "", boss = true): string { const { t } = this.h.look(); return `<button type="button" class="${cls}" data-act="at:i:${act}" ${attrs}${boss && !this.may() ? ` disabled data-why="${esc(t("fd_ask_manager"))}"` : ""}>${esc(t(key))}</button>`; }
  private card(item: string, key: string, body: string): string { const l = esc(this.h.look().t(key)); return `<div class="card ph-card" data-item="${item}" role="group" aria-label="${l}"><h2>${l}</h2><div class="ql">${body}</div></div>`; }
  private box(id: string, key: string, val: string, hint: string, type = "text"): string { const l = esc(this.h.look().t(key)); return `<label class="field" for="ai-${id}"><span>${l}</span><input id="ai-${id}" aria-label="${l}" type="${type}" autocomplete="off" data-in="at:i:${id}" placeholder="${esc(hint)}" value="${esc(val)}"></label>`; }
  private long(id: string, key: string, val: string, hint: string, rows: number): string { const l = esc(this.h.look().t(key)); return `<label class="field" for="ai-${id}"><span>${l}</span><textarea id="ai-${id}" aria-label="${l}" rows="${rows}" data-in="at:i:${id}" data-draft="at:i:${id}" placeholder="${esc(hint)}">${esc(val)}</textarea></label>`; }
  private pick(id: string, key: string, val: string, list: readonly (readonly [string, string])[]): string { const l = esc(this.h.look().t(key)); return `<label class="field" for="ai-${id}"><span>${l}</span><select id="ai-${id}" aria-label="${l}" data-in="at:i:${id}">${list.map(([v, w]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`; }
  private err(id: string, text: string, how: string): string { return noticeHtml(this.h.look().t, { level: "error", field: `ai-${id}`, text, how }); }
  private table(heads: readonly string[], rows: readonly (readonly string[])[]): string { return `<div class="of-room"><table class="of-table of-stack"><thead><tr>${heads.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${esc(heads[i]!)}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private outs(which: string): string { return outputsHtml((k) => this.h.look().t(k), esc, `at:i:${which}`, "ghost small"); }

  // ---- everyone inside, at the meeting point
  private inside(): { id: string; name: string; with: number; staff: boolean }[] { return [...this.d.people.filter((p) => p.state === "in").map((p) => ({ id: p.id, name: p.name, with: 0, staff: true })), ...this.d.visitors.filter((v) => v.state === "inside").map((v) => ({ id: v.id, name: v.name, with: v.with ?? 0, staff: false }))]; }
  private stands(): ReturnType<typeof ainRoll> { return ainRoll(this.inside().map((p) => ({ id: p.id, with: p.with, point: this.roll?.points[p.id] ?? "" })), this.roll?.marks ?? {}); }
  fireHtml(): string {
    const { t } = this.h.look(), r = this.roll, s = this.stands(), pts = this.points;
    const open = r ? `${r.drill ? `<p><span class="tag">${esc(t("ppl_ai_drill"))}</span></p>` : ""}<p role="status"><strong>${esc(t("ppl_at_fire_count", { n: s.n }))}</strong> · ${esc(t("ppl_ai_safe"))}: ${s.safe} · ${esc(t("ppl_ai_missing"))}: ${s.missing} · ${esc(t("ppl_ai_unknown"))}: ${s.unknown}</p>${s.n && s.safe === s.n ? `<p role="status"><strong>${esc(t("ppl_ai_all_safe"))}</strong></p>` : ""}${pts.length ? `<p class="sub">${pts.map((p) => `<bdi>${esc(p)}</bdi>: ${s.points[p] ?? 0}`).join(" · ")}</p>` : ""}
        ${this.table([t("ppl_at_name"), t("ppl_at_visitors"), t("of_col_state")], this.inside().map((p) => { const m = r.marks[p.id], w = t(m === "safe" ? "ppl_ai_safe" : m ? "ppl_ai_missing" : "ppl_ai_unknown"); return [`<strong dir="auto">${esc(p.name)}</strong>${p.with ? ` ${esc(t("ppl_vk_with_n", { n: p.with }))}` : ""}`, p.staff ? "" : esc(t("ppl_at_visiting", { name: this.d.person(this.d.visitors.find((v) => v.id === p.id)?.host ?? "")?.name ?? "" })), `<span class="tag${m === "missing" ? " warn" : ""}">${esc(w)}${r.points[p.id] ? ` · <bdi>${esc(r.points[p.id]!)}</bdi>` : ""}</span><div class="ph-row">${(pts.length ? pts : [""]).map((x) => { const on = m === "safe" && (r.points[p.id] ?? "") === x; return `<button type="button" class="ghost small" data-act="at:i:safe:${p.id}~${pts.indexOf(x)}" aria-pressed="${on}">${esc(x || t("ppl_ai_safe"))}</button>`; }).join("")}<button type="button" class="ghost small" data-act="at:i:miss:${p.id}" aria-pressed="${m === "missing"}">${esc(t("ppl_ai_missing"))}</button></div>`]; }))}
        ${this.outs("rollout")}${this.btn("end", r.drill ? "ppl_ai_drill_end" : "close", "primary", "", false)}`
      : `<div class="ph-row"><button type="button" class="primary inline" data-act="at:i:fire">${esc(t("ppl_at_fire_open"))}</button>${this.btn("drill", "ppl_ai_drill_start", "ghost", "", false)}</div><p class="sub">${esc(t("ppl_at_fire_note"))}</p>`;
    return this.card("fire_list", "ppl_at_fire_list", open) + (r ? "" : this.card("drills", "ppl_ai_drills", `${this.drills.length ? this.table([t("ppl_qm_by_day"), t("ppl_ai_took"), t("ppl_people"), t("ppl_ai_safe"), t("ppl_ai_missing")], this.drills.map((x) => [`${esc(this.day(this.local(x.at).day))}, <span dir="ltr">${this.clock(x.at)}</span>`, `<span dir="ltr">${this.took(x.seconds)}</span>`, String(x.n), String(x.safe), String(x.missing)])) : ""}<p class="sub">${esc(t("ppl_ai_drill_note"))}</p>${this.long("points", "ppl_ai_points", this.pf, t("ppl_ai_point_x"), 3)}${this.bad === "points" ? this.err("points", t("ppl_ai_points"), t("ppl_ai_e_points", { n: AIR.points, m: AIR.point_name })) : ""}${this.btn("points", "ppl_sv_save", "ghost", "data-saves")}`));
  }
  /** One line on the door screens: closing times, or what everybody inside must know now. */
  private lineHtml(): string { const { t } = this.h.look(), f = this.lf; return this.card("door_line", "ppl_ai_line", `${this.box("line", "ppl_ai_line", f.text, t("ppl_ai_line_x"))}${this.bad === "line" ? this.err("line", t("ppl_ai_line"), t("ppl_vk_e_long", { n: AIR.line })) : ""}<button type="button" class="ph-toggle" data-act="at:i:urgent" aria-pressed="${f.urgent}"><span>${esc(t("ppl_ai_urgent"))}</span><strong>${esc(t(f.urgent ? "ppl_on" : "ppl_off"))}</strong></button>${this.btn("line", "ppl_sv_save", "primary", "data-saves")}${this.say === "line" ? `<p role="status">${esc(t("ppl_ql_saved"))}</p>` : ""}`); }

  // ---- events and certificates
  eventsHtml(): string {
    const { t } = this.h.look(), f = this.ef, e = this.events.find((x) => x.id === this.open);
    return this.card("event_list", "ppl_at_events", `${this.events.length ? `<ul class="list">${this.events.map((x) => `<li class="ph-detail"><p class="nm" dir="auto">${esc(x.name)}</p><p class="sub">${esc(this.day(x.from))}${x.to === x.from ? "" : ` – ${esc(this.day(x.to))}`} · ${esc(t("ppl_ai_sessions"))}: ${x.sessions.length} · ${esc(t("ppl_people"))}: ${x.people.length}</p><div class="ph-row"><button type="button" class="ghost small" data-act="at:i:open:${x.id}" aria-expanded="${x.id === this.open}">${esc(t("ntf_act_open"))}</button>${this.btn(`edrop:${x.id}`, "ppl_sv_remove")}</div></li>`).join("")}</ul>` : `<p class="sub">${esc(t("ppl_at_no_events"))}</p>`}
        ${this.box("ename", "ppl_ai_event_name", f.name, t("ppl_ai_event_name"))}${f.no.includes("name") ? this.err("ename", t("ppl_ai_event_name"), t("ppl_vk_e_long", { n: AIR.event_name })) : ""}${this.box("efrom", "vp_first", f.from, this.day(this.today()), "date")}${this.box("eto", "vp_last", f.to, this.day(this.today()), "date")}${f.no.includes("days") ? this.err("eto", t("vp_last"), t("vp_e_days", { n: AIR.event_days })) : ""}${this.pick("need", "ppl_ai_need", f.need, [50, 60, 70, 80, 90, 100].map((x) => [String(x), `${x}%`] as const))}${this.btn("eadd", "ppl_at_add_event", "primary", "data-saves")}${this.d.note === "ppl_at_limit" ? noticeHtml(t, { level: "warning", text: t("ppl_at_events"), how: t("ppl_at_event_limit") }) : ""}`)
      + (e ? this.eventHtml(e) : "") + this.card("cert_check", "ppl_ai_check", `${this.box("code", "ppl_at_cert_code", this.code, "ABCDEFGHJK")}<button type="button" class="ghost" data-act="at:i:check">${esc(t("ppl_ai_check"))}</button>${this.found === null ? "" : `<p role="status">${esc(this.found || t("ppl_ai_no_cert"))}</p>`}`);
  }
  private eventHtml(e: AiEvent): string {
    const { t } = this.h.look(), x = this.sf, now = this.local(this.now()), pro = !["free", "plus"].includes(this.d.tier);
    const rows = e.people.map((p) => { const y = ainEarned(e.sessions, e.here[p.id] ?? [], e.need, now.day, now.min); return [`<strong dir="auto">${esc(p.name)}</strong>`, `<div class="ph-row">${e.sessions.map((s) => `<button type="button" class="ghost small" data-act="at:i:here:${p.id}~${s.id}" aria-pressed="${(e.here[p.id] ?? []).includes(s.id)}"><bdi>${esc(s.name)}</bdi></button>`).join("")}</div>`, esc(t("ppl_ai_here_n", { n: y.here, m: y.of })), `<div class="ph-row">${y.yes && pro ? this.btn(`cert:${p.id}`, "ppl_ai_cert_print") : ""}${this.btn(`pdrop:${p.id}`, "ppl_sv_remove")}</div>${p.code ? `<p class="sub">${esc(t("ppl_at_cert_code"))}: <span dir="ltr">${esc(p.code)}</span></p>` : ""}`]; });
    return `<div class="card ph-card" data-item="one_event" role="group" aria-label="${esc(e.name)}"><h2 dir="auto">${esc(e.name)}</h2><div class="ql"><h3>${esc(t("ppl_ai_sessions"))}</h3>${e.sessions.length ? `<ul class="list">${e.sessions.map((s) => `<li class="ph-detail"><p class="nm" dir="auto">${esc(s.name)}</p><p class="sub">${esc(this.day(s.day))}, <span dir="ltr">${aiClock(s.start)} – ${aiClock(s.end)}</span></p><div class="ph-row">${this.btn(`sdrop:${s.id}`, "ppl_sv_remove")}</div></li>`).join("")}</ul>` : ""}
        ${this.box("sname", "ppl_ai_session_name", x.name, t("ppl_ai_session_name"))}${this.box("sday", "ppl_qm_by_day", x.day, this.day(e.from), "date")}${this.box("sstart", "acl_f_from", x.start, "09:00", "time")}${this.box("send", "gl_f_until", x.end, "12:00", "time")}${x.no.length ? this.err("sname", t("ppl_ai_session_name"), t("ppl_ai_e_session")) : ""}${this.btn("sadd", "ppl_ai_session_add", "ghost", "data-saves")}
        <h3>${esc(t("ppl_people"))}</h3>${rows.length ? this.table([t("ppl_at_name"), t("ppl_ai_sessions"), t("ppl_ai_here"), t("ppl_at_certificates")], rows) + this.outs("evout") : ""}${this.long("people", "vp_names", this.people, t("hint_name"), 4)}${this.bad === "people" ? this.err("people", t("vp_names"), t("vp_e_names", { n: AIR.attendees })) : ""}${this.btn("padd", "ppl_ai_people_add", "ghost", "data-saves")}<p class="sub">${esc(t(pro ? "ppl_at_cert_note" : "ppl_at_cert_tier"))}</p></div></div>`;
  }
  /** A certificate as it is printed: the person, the event, the days, how many sessions and the code. */
  certBody(e: AiEvent, p: AiPerson): string { const { t } = this.h.look(), n = ainEarned(e.sessions, e.here[p.id] ?? [], e.need, 0, 0); return `<h1>${esc(t("ppl_at_certificates"))}</h1><h2>${esc(p.name)}</h2><p>${esc(e.name)}</p><p>${esc(this.day(e.from))}${e.to === e.from ? "" : ` – ${esc(this.day(e.to))}`}</p><p>${esc(t("ppl_ai_here_n", { n: n.here, m: n.of }))}</p><p>${esc(this.h.places()[0]?.name ?? "")}</p><p>${esc(t("ppl_at_cert_code"))}: <strong>${esc(p.code)}</strong></p>`; }

  // ---- door devices and all places
  devicesHtml(): string {
    const { t } = this.h.look(), now = this.now() / 1000;
    return this.card("device_names", "ppl_at_door_devices", `<ul class="list">${this.d.devices.map((x) => { const s = ainHeard(x.last === undefined ? null : x.last / 1000, now, x.locked), w = s === "locked" ? t("ppl_at_locked") : s === "never" ? t("ppl_ai_never_heard") : t(s === "quiet" ? "ppl_ai_quiet" : "ppl_ai_heard", { time: `${this.day(this.local(x.last!).day)}, ${this.clock(x.last!)}` }); return `<li class="ph-detail"><p class="nm"><bdi>${esc(x.name)}</bdi> <span class="tag${s === "quiet" || s === "never" ? " warn" : ""}">${esc(w)}</span></p>${this.box(`dn~${x.id}`, "ppl_ai_device_name", this.dn[x.id] ?? x.name, t("ppl_ai_device_name"))}<div class="ph-row">${this.btn(`dname:${x.id}`, "ppl_sv_save", "ghost small", "data-saves")}${x.locked ? this.btn(`unlock:${x.id}`, "ppl_ai_unlock") : this.btn(`lock:${x.id}`, "ppl_at_lock")}</div></li>`; }).join("")}</ul>${this.bad === "device" ? noticeHtml(t, { level: "warning", text: t("ppl_at_door_devices"), how: t("ppl_at_device_limit", { n: this.d.plan().door_devices ?? 0 }) }) : ""}${this.bad === "dname" ? noticeHtml(t, { level: "error", text: t("ppl_ai_device_name"), how: t("ppl_vk_e_long", { n: AIR.device_name }) }) : ""}<p class="sub">${esc(t("ppl_at_only_added"))} ${esc(t("ppl_at_lock_note"))}</p>`) + this.lineHtml();
  }
  private recsNow(): AinRec[] { return this.h.recs().filter((r) => !r.gone).map((r) => ({ person: r.person, place: r.place, day: this.local(r.inAt).day, minutes: r.outAt === null ? null : Math.round((r.outAt - r.inAt) / 60_000) })); }
  placesHtml(): string {
    const { t } = this.h.look(), now = this.now() / 1000, ps = this.h.places(), open = this.h.recs().filter((r) => !r.gone && r.outAt === null);
    const rows = ps.map((p, i) => { const l = i ? [] : this.d.devices.filter((x) => ["quiet", "never"].includes(ainHeard(x.last === undefined ? null : x.last / 1000, now, x.locked))); return [`<strong dir="auto">${esc(p.name)}</strong>${!i && this.roll ? ` <span class="tag warn">${esc(t(this.roll.drill ? "ppl_ai_drill" : "ppl_at_fire_list"))}</span>` : ""}`, String(i ? open.filter((r) => r.place === p.id).length : this.d.people.filter((x) => x.state === "in").length), String(i ? 0 : this.d.visitors.filter((v) => v.state === "inside").reduce((n, v) => n + 1 + (v.with ?? 0), 0)), String(l.length)]; });
    return this.card("all_places", "ppl_ai_places", this.table([t("ppl_qu_place"), t("ppl_people"), t("ppl_at_visitors"), t("ppl_ai_look_at")], rows));
  }
  reportHtml(): string {
    const { t } = this.h.look(), a = vpDayNo(this.from), b = vpDayNo(this.to), ok = a !== null && b !== null && b >= a && b - a < AIR.report_days, ps = this.h.places(), name = (k: string): string => (this.by === "day" ? this.day(Number(k)) : this.by === "place" ? ps.find((p) => p.id === k)?.name ?? "" : this.d.person(k)?.name ?? "");
    const rows = ok ? ainReport(this.recsNow(), this.by, a, b, this.place).map(([k, m, n, w]) => [`<strong dir="auto">${esc(name(k))}</strong>`, `<span dir="ltr">${Math.floor(m / 60)}:${aiTwo(m % 60)}</span>`, String(n), String(w)]) : [];
    if (this.by === "person") rows.sort((x, y) => x[0]!.localeCompare(y[0]!, this.h.locale()));
    return this.card("hours_by", "ppl_ai_report", `<div class="ph-row" role="group">${([["person", "ppl_ai_by_person"], ["day", "ppl_ai_by_day"], ["place", "ppl_sv_by_place"]] as const).map(([k, w]) => `<button type="button" class="ghost small" data-act="at:i:by:${k}" aria-pressed="${this.by === k}">${esc(t(w))}</button>`).join("")}</div>${this.box("rfrom", "vp_first", this.from, this.day(this.today()), "date")}${this.box("rto", "vp_last", this.to, this.day(this.today()), "date")}${ps.length > 1 ? this.pick("rplace", "ppl_qu_place", this.place, [["", t("ntf_all")], ...ps.map((p) => [p.id, p.name] as const)]) : ""}
      ${!ok ? this.err("rto", t("vp_last"), t("ppl_ap_e_leave")) : rows.length ? this.table([this.by === "day" ? t("ppl_qm_by_day") : this.by === "place" ? t("ppl_qu_place") : t("ppl_at_name"), t("ppl_tc_time"), t("ppl_at_check_ins"), t("ppl_people")], rows) + this.outs("repout") : `<p class="sub">${esc(t("ppl_tc_empty"))}</p>`}`);
  }

  private print(title: string, body: string): void { printPage(`<!doctype html><html dir="${this.h.dir()}" lang="${esc(this.h.locale())}"><meta charset="utf-8"><title>${esc(title)}</title><style>body{color:#000;font:18px/1.5 sans-serif;text-align:center;margin:48px}h1{font-size:30px}h2{font-size:26px}</style><body>${body}</body></html>`); }
  private out(which: string, kind: string, title: string): void { if (!(OUTPUT_KINDS as readonly string[]).includes(kind)) return; const { t } = this.h.look(), d = screenDoc(`at:i:${which}`, title, [this.h.places()[0]?.name ?? "", t("of_out_made", { date: this.day(this.today()) })]); if (d) deliverOutput(d, kind as OutputKind); }
  private code10(): string { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; return this.h.letters ? this.h.letters(10) : Array.from(crypto.getRandomValues(new Uint32Array(10)), (x) => a[Math.floor((x / 4294967296) * a.length)]!).join(""); }
  private begin(drill: boolean): void { if (!this.roll) { this.roll = { began: this.now(), allSafe: null, drill, marks: {}, points: {} }; this.d.openFire(); this.d.fire = null; } }
  private mark(id: string, m: AinMark, point: string): void { const r = this.roll; if (!r || !this.inside().some((p) => p.id === id)) return; if (r.marks[id] === m && (r.points[id] ?? "") === point) { delete r.marks[id]; delete r.points[id]; } else { r.marks[id] = m; if (point) r.points[id] = point; else delete r.points[id]; } const s = this.stands(); r.allSafe = s.n && s.safe === s.n ? (r.allSafe ?? this.now()) : null; }
  private act(w: string, v: string): void {
    const { t } = this.h.look(), e = this.events.find((x) => x.id === this.open), [a = "", b = ""] = v.split("~"); this.bad = ""; if (w !== "line") this.say = "";
    switch (w) {
      case "fire": this.begin(false); return; case "drill": this.begin(true); return; case "safe": this.mark(a, "safe", this.points[Number(b)] ?? ""); return; case "miss": this.mark(a, "missing", ""); return;
      case "end": { const r = this.roll; if (!r) return; if (r.drill) this.drills = [{ at: r.began, ...ainDrill(Math.floor(r.began / 1000), r.allSafe === null ? null : Math.floor(r.allSafe / 1000), Math.floor(this.now() / 1000), this.stands()) }, ...this.drills].slice(0, AIR.drills_kept); this.roll = null; return; }
      case "rollout": this.out(w, v, t("ppl_at_fire_list")); return; case "evout": this.out(w, v, e?.name ?? ""); return; case "repout": this.out(w, v, t("ppl_ai_report")); return;
      case "open": this.open = this.open === v ? "" : v; this.sf = { name: "", day: this.iso(this.events.find((x) => x.id === v)?.from ?? this.today()), start: "09:00", end: "12:00", no: [] }; this.people = ""; return;
      case "here": if (e && e.people.some((p) => p.id === a) && e.sessions.some((s) => s.id === b)) { const l = (e.here[a] ??= []); e.here[a] = l.includes(b) ? l.filter((x) => x !== b) : [...l, b]; } return;
      case "by": if ((AIR.report_by as readonly string[]).includes(v)) this.by = v as AinBy; return;
      case "check": { const c = this.code.trim().toUpperCase(), x = c ? this.events.find((y) => y.people.some((p) => p.code === c)) : undefined; this.found = x ? t("ppl_ai_real", { name: x.name, from: this.day(x.from), to: this.day(x.to) }) : ""; return; }
    }
    if (!this.may()) return;
    switch (w) {
      case "points": { const l = this.pf.split("\n").map((x) => x.trim()).filter(Boolean); if (l.length > AIR.points || new Set(l.map((x) => x.toLowerCase())).size !== l.length || l.some((x) => [...x].length > AIR.point_name)) this.bad = "points"; else this.points = l; return; }
      case "urgent": this.lf.urgent = !this.lf.urgent; return;
      case "line": if (!ainLineOk(this.lf.text)) this.bad = "line"; else { this.d.line = this.lf.text.trim() ? { text: this.lf.text.trim(), urgent: this.lf.urgent } : null; this.say = "line"; } return;
      case "eadd": { const f = this.ef, n: AinEvent = { name: f.name, from: vpDayNo(f.from) ?? NaN, to: vpDayNo(f.to) ?? NaN }; f.no = ainEventWrong(n); if (f.no.length) return; if (!this.d.addEvent(n.name.trim())) return; const id = newId(); this.events.unshift({ ...n, name: n.name.trim(), id, need: Number(f.need), sessions: [], people: [], here: {} }); this.ef = { name: "", from: "", to: "", need: "80", no: [] }; this.act("open", id); return; }
      case "edrop": { const i = this.events.findIndex((x) => x.id === v); if (i >= 0) { this.events.splice(i, 1); this.d.events.splice(i, 1); if (this.open === v) this.open = ""; } return; }
      case "sadd": if (e) { const f = this.sf, n = { name: f.name.trim(), day: vpDayNo(f.day) ?? NaN, start: aiMin(f.start), end: aiMin(f.end) }; f.no = ainSessionWrong(n, e); if (e.sessions.length >= AIR.sessions) f.no.push("many"); if (!f.no.length) { e.sessions = [...e.sessions, { id: newId(), ...n }].sort((x, y) => x.day - y.day || x.start - y.start); f.name = ""; } } return;
      case "sdrop": if (e) { e.sessions = e.sessions.filter((s) => s.id !== v); for (const p of e.people) e.here[p.id] = (e.here[p.id] ?? []).filter((s) => s !== v); } return;
      case "padd": if (e) { const [l, bad] = ainNames(this.people), have = new Set(e.people.map((p) => vpPlainName(p.name))), add = l.filter((n) => !have.has(vpPlainName(n))); if (bad.length || e.people.length + add.length > AIR.attendees) { this.bad = "people"; return; } e.people.push(...add.map((name) => ({ id: newId(), name, code: "" }))); this.people = ""; } return;
      case "pdrop": if (e) { e.people = e.people.filter((p) => p.id !== v); delete e.here[v]; } return;
      case "cert": { const p = e?.people.find((x) => x.id === v), n = this.local(this.now()); if (!e || !p || ["free", "plus"].includes(this.d.tier) || !ainEarned(e.sessions, e.here[p.id] ?? [], e.need, n.day, n.min).yes) return; p.code ||= this.code10(); this.print(t("ppl_at_certificates"), this.certBody(e, p)); return; }
      case "dname": { const x = this.d.devices.find((y) => y.id === v), n = (this.dn[v] ?? "").trim(); if (!x || !n) return; if ([...n].length > AIR.device_name) this.bad = "dname"; else x.name = n; return; }
      case "lock": this.d.lockDevice(v); return;
      case "unlock": { const x = this.d.devices.find((y) => y.id === v), most = this.d.plan().door_devices; if (x?.locked) { if (most !== null && this.d.devices.filter((y) => !y.locked).length >= most) this.bad = "device"; else x.locked = false; } return; }
    }
  }
  private input(k: string, v: string): boolean {
    if (k.startsWith("dn~")) { this.dn[k.slice(3)] = v; return true; }
    switch (k) {
      case "points": this.pf = v; return true; case "line": this.lf.text = v; return true; case "code": this.code = v; this.found = null; return true; case "people": this.people = v; return true;
      case "ename": this.ef.name = v; return true; case "efrom": this.ef.from = v; return true; case "eto": this.ef.to = v; return true; case "need": this.ef.need = v; return true;
      case "sname": this.sf.name = v; return true; case "sday": this.sf.day = v; return true; case "sstart": this.sf.start = v; return true; case "send": this.sf.end = v; return true;
      case "rfrom": this.from = v; return true; case "rto": this.to = v; return true; case "rplace": this.place = v; return true; default: return false;
    }
  }
}
