/** My work (SIX SERVICES UPDATE 69.14, build section 7; account.lynkomni.com/work): a person's own side of LynkHR and LynkAttend. Time off
 *  left and asking for it, their shifts, open shifts they can take, a colleague's shift offered to them, first steps and training. It
 *  draws only the frozen view the business's engines give (ts/src/workdoor.ts) and works nothing out but how many working days a
 *  request covers; every ask is a request the manager answers, and offline it waits on the device. Words: web/work (wf_, wk_, py_) and
 *  mw_ in the page's own; acts and typing carry the host's prefix. */
import { noticeHtml } from "./errorbox.js";
import { rwDay, rwEsc } from "./myrewards.js";
import type { MwShift, MwView } from "./workdoor.js";
import type { UserState } from "./pos.js";

export interface MwLook { t: (k: string, v?: Record<string, string | number>) => string; lang: () => string; today: () => string; prefix: string; online: () => boolean; chip: (s: UserState) => string; later: (fn: () => void) => void; draw: () => void }
const MW_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], MW_KINDS = ["annual", "sick", "parental", "unpaid", "public_holiday", "study", "compassionate", "time_off_in_lieu"];
interface MwAsk { id: string; kind: string; from: string; to: string; half: number; state: string; reason: string; fresh?: boolean }

/** Half days a request covers: working days of the business's own week that are not its holidays, less a half first day. */
export function mwHalf(v: Pick<MwView, "week" | "holidays">, from: string, to: string, halfFirst = false): number {
  const a = Date.parse(`${from}T00:00:00Z`), b = Date.parse(`${to}T00:00:00Z`); if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b - a > 366 * 864e5) return 0;
  const works = (d: number): boolean => v.week.includes(MW_DAYS[new Date(d).getUTCDay()]!) && !v.holidays.includes(new Date(d).toISOString().slice(0, 10));
  let n = 0; for (let d = a; d <= b; d += 864e5) if (works(d)) n += 2; return n - (halfFirst && works(a) ? 1 : 0);
}

export class MyWork {
  private f: Record<string, string> = {}; private asks: MwAsk[]; private note: { ok: boolean; text: string } | null = null; private offering = "";
  private taken = new Set<string>(); private given = new Map<string, string>(); private answered = new Set<string>(); private n = 0;
  constructor(private readonly c: MwLook, readonly v: MwView) { this.asks = v.requests.map((x) => ({ ...x })); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"><span>${rwEsc(this.t(word))}</span></button>`; }
  private day(d: string): string { return rwDay(this.c.lang(), d); }
  private num(half: number): string { return new Intl.NumberFormat(this.c.lang(), { maximumFractionDigits: 1 }).format(half / 2); }
  private time(min: number): string { return new Intl.DateTimeFormat(this.c.lang(), { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(min * 60000)); }
  private when(s: MwShift): string { const wd = new Intl.DateTimeFormat(this.c.lang(), { weekday: "long", timeZone: "UTC" }).format(new Date(`${s.day}T12:00:00Z`)); return `<span><strong>${rwEsc(wd)}, ${rwEsc(this.day(s.day))}</strong><span class="note"><bdi>${rwEsc(this.time(s.start))} – ${rwEsc(this.time(s.end))}</bdi>${s.rest ? ` · ${rwEsc(this.t("py_break_of", { n: s.rest }))}` : ""}</span></span>`; }
  /** What is left of a kind once this page's own waiting asks are counted. */
  private left(kind: string): number | null { const l = this.v.leave.find((x) => x.kind === kind); return !l || l.left === null ? null : l.left - this.asks.filter((a) => a.fresh && a.kind === kind && a.state === "asked").reduce((s, a) => s + a.half, 0) + this.asks.filter((a) => !a.fresh && a.kind === kind && a.state === "cancelled").reduce((s, a) => s + a.half, 0); }

  html(): string {
    const v = this.v, told = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("fd_type_again") }) : "";
    const kinds = v.leave.filter((l) => MW_KINDS.includes(l.kind)), kind = this.f["kind"] ?? kinds[0]?.kind ?? "", from = this.f["from"] ?? "", to = this.f["to"] || from, half = from ? mwHalf(v, from, to, this.f["half"] === "1") : 0;
    const box = (key: string, word: string): string => `<label class="field" for="mw-${key}"><span>${rwEsc(this.t(word))}</span><input id="mw-${key}" type="text" data-date="day" data-in="${rwEsc(this.c.prefix + key)}" min="${rwEsc(this.c.today())}" value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(this.c.today())}"></label>`;
    const list = (rows: string, why: string): string => `<ul class="rw-list dv-list" role="list" data-order="fixed" data-why="${why}">${rows}</ul>`;
    const state = (a: MwAsk): string => `${a.state === "asked" ? this.c.chip(a.fresh && !this.c.online() ? "queued" : "sent") : ""}<span class="note">${rwEsc(this.t(`wf_lv_${a.state}`))}</span>`;
    const reqs = this.asks.map((a) => `<li><span><strong>${rwEsc(this.t(`wk_leave_${a.kind}`))}</strong><span class="note">${rwEsc(this.day(a.from))}${a.to === a.from ? "" : ` – ${rwEsc(this.day(a.to))}`} · ${rwEsc(this.t("mw_days", { n: this.num(a.half) }))}</span></span><span class="rw-line">${state(a)}</span>${(a.state === "asked" || a.state === "approved") && a.from > this.c.today() ? this.btn(`cancel:${a.id}`, "py_withdraw", "link") : ""}${a.reason ? `<span class="rw-sure" dir="auto">${rwEsc(a.reason)}</span>` : ""}</li>`).join("");
    const off = `<section class="card rw-card"><h2>${rwEsc(this.t("mw_time_off"))}</h2>${told}${list(kinds.map((l) => `<li><span>${rwEsc(this.t(`wk_leave_${l.kind}`))}</span><strong>${rwEsc(this.left(l.kind) === null ? this.t("mw_when_needed") : this.t("mw_left", { n: this.num(this.left(l.kind)!) }))}</strong></li>`).join(""), "anchors")}
      <div class="xp-form"><label class="field" for="mw-kind"><span>${rwEsc(this.t("wf_f_kind"))}</span><select id="mw-kind" data-in="${rwEsc(this.c.prefix)}kind">${kinds.map((l) => `<option value="${rwEsc(l.kind)}"${l.kind === kind ? " selected" : ""}>${rwEsc(this.t(`wk_leave_${l.kind}`))}</option>`).join("")}</select></label><div class="rw-two">${box("from", "wf_f_from")}${box("to", "wf_f_to")}</div>
      <label class="switch"><input type="checkbox" data-act="${rwEsc(this.c.prefix)}half"${this.f["half"] === "1" ? " checked" : ""}><span>${rwEsc(this.t("mw_half_first"))}</span></label>${half ? `<p role="status">${rwEsc(this.t("mw_uses", { n: this.num(half) }))}</p>` : ""}<div class="actions">${this.btn("ask", "wf_ask_leave", "primary")}</div></div>${reqs ? list(reqs, "time_size") : ""}</section>`;
    const shifts = v.shifts.map((s) => { const who = this.given.get(s.id) ?? s.offered; return `<li>${this.when(s)}${who ? `<span class="note">${rwEsc(this.t("mw_offered_to", { name: who }))}</span>` : this.offering === s.id ? `<span class="xp-form rw-sure"><label class="field" for="mw-who"><span>${rwEsc(this.t("py_f_to"))}</span><select id="mw-who" data-in="${rwEsc(this.c.prefix)}who">${v.colleagues.map((p) => `<option value="${rwEsc(p.id)}"${p.id === this.f["who"] ? " selected" : ""}>${rwEsc(p.name)}</option>`).join("")}</select></label><span class="actions">${this.btn(`offer:${s.id}`, "py_offer_shift", "primary")}${this.btn("shut", "cancel")}</span></span>` : v.colleagues.length ? this.btn(`give:${s.id}`, "py_offer_shift", "link") : ""}</li>`; }).join("");
    const offers = v.offers.filter((o) => !this.answered.has(o.swap)).map((o) => `<li>${this.when(o)}<span class="rw-sure">${rwEsc(this.t("mw_asks", { name: o.from }))}</span><span class="actions">${this.btn(`yes:${o.swap}`, "wk_accept", "primary")}${this.btn(`no:${o.swap}`, "wk_decline")}</span></li>`).join("");
    const open = v.open.map((s) => `<li>${this.when(s)}${s.mine || this.taken.has(s.id) ? `<span class="rw-line">${this.c.chip(this.c.online() ? "sent" : "queued")}</span>` : this.btn(`take:${s.id}`, "mw_take")}</li>`).join("");
    const todo = v.steps.filter((s) => !s.done).map((s) => `<li><span>${rwEsc(this.t(`wk_step_${s.step}`))}</span></li>`).join("") + v.courses.map((c) => `<li><span dir="auto">${rwEsc(c.name)}</span><span class="note">${rwEsc(this.t("wk_step_training"))}${c.lapsed ? ` · ${rwEsc(this.day(c.lapsed))}` : ""}</span></li>`).join("");
    const card = (word: string, body: string, note = ""): string => (body ? `<section class="card rw-card"><h2>${rwEsc(this.t(word))}</h2>${note ? `<p class="note">${rwEsc(this.t(note))}</p>` : ""}${list(body, "time_size")}</section>` : "");
    return `<div class="rw mw"><p class="mw-job"><strong dir="auto">${rwEsc(v.employer)}</strong> · <span dir="auto">${rwEsc(v.job)}</span>${v.manager ? ` · ${rwEsc(this.t("mw_manager", { name: v.manager }))}` : ""}</p><div class="rw-cards">${off}${card("mw_offered", offers)}${card("mw_my_shifts", shifts || `<li><span>${rwEsc(this.t("mw_no_shifts"))}</span></li>`)}${card("py_open_shifts", open)}${card("mw_to_do", todo)}</div></div>`;
  }
  private bad(word: string, v?: Record<string, string | number>): void { this.note = { ok: false, text: this.t(word, v) }; }
  private sent(word: string): void { this.note = { ok: true, text: this.t(this.c.online() ? word : "state_offline_body") }; }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", x = ""] = a.slice(this.c.prefix.length).split(/:(.*)/s), v = this.v; this.note = null;
    if (k === "half") this.f["half"] = this.f["half"] === "1" ? "" : "1";
    if (k === "give") { this.offering = x; this.f["who"] = v.colleagues[0]?.id ?? ""; } if (k === "shut") this.offering = "";
    if (k === "offer") { const who = v.colleagues.find((p) => p.id === this.f["who"]); if (who) { this.given.set(x, who.name); this.offering = ""; this.sent("py_ok_offered"); } }
    if (k === "take") { this.taken.add(x); this.sent("py_ok_claimed"); }
    if (k === "yes" || k === "no") { this.answered.add(x); if (k === "yes") this.sent("py_ok_claimed"); }
    if (k === "cancel") { const q = this.asks.find((y) => y.id === x); if (q) q.state = "cancelled"; }
    if (k === "ask") {
      const kind = this.f["kind"] ?? v.leave[0]?.kind ?? "", from = this.f["from"] ?? "", to = this.f["to"] || from, left = this.left(kind), half = mwHalf(v, from, to, this.f["half"] === "1");
      if (!from || to < from || from < this.c.today()) this.bad("wf_why_day");
      else if (from.slice(0, 4) !== to.slice(0, 4)) this.bad("wf_why_year");
      else if (this.asks.some((q) => (q.state === "asked" || q.state === "approved") && q.from <= to && from <= q.to)) this.bad("mw_why_overlap");
      else if (!half) this.bad("wf_why_no_days");
      else if (left !== null && half > left) this.bad("mw_why_left", { n: this.num(left) });
      else { this.asks.unshift({ id: `new-${++this.n}`, kind, from, to, half, state: "asked", reason: "", fresh: true }); this.f = {}; this.sent("mw_asked"); }
    }
    return true;
  }
  /** True when the page is drawn again after this box (a date or a choice changes how many days a request uses). */
  input(name: string, value: string): boolean { if (!name.startsWith(this.c.prefix)) return false; this.f[name.slice(this.c.prefix.length)] = value; return true; }
}
/** The sample's days moved by whole weeks, so its first week is the one after today. */
export function mwAhead(s: { today: string; view: MwView }, today: string): MwView {
  const ms = (d: string): number => Date.parse(`${d}T00:00:00Z`), by = Math.ceil((ms(today) - ms(s.today)) / (7 * 864e5)) * 7 * 864e5;
  return JSON.parse(JSON.stringify(s.view), (_k, x: unknown) => (typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) ? new Date(ms(x) + by).toISOString().slice(0, 10) : x)) as MwView;
}
