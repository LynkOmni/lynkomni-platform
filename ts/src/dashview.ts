/** LynkMotion's Dashcams page (section 7B, leader gap dashcam_video), drawn from ts/src/dashlive.ts only. The host is
 *  ts/src/coachview.ts, which gives the trips, the coach and the page's head. Words: dv_v_ in web/office. */
import { MOTION } from "./motion.generated.js";
import type { LiveCoach } from "./coachlive.js";
import { LiveDash } from "./dashlive.js";
import type { DcClip, DcLook, DcReceiver, DcSide } from "./dashlive.js";
import type { LiveMotion, MoRes } from "./motionlive.js";
import { saveFile } from "./outputs.js";
import { copyFieldHtml } from "./copyfield.js";

export interface DwHost {
  t: (k: string, v?: Record<string, string | number>) => string; motion: () => LiveMotion; coach: () => LiveCoach; who: () => string; boss: () => boolean; now: () => number; offset: () => number;
  top: (page: string) => string; said: (r: MoRes, word?: string) => boolean; empty: () => string; name: (id: string) => string;
}
const dwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const DW_WHY: Record<string, string> = { written_over: "dv_v_w_gone", too_many: "dv_v_w_many", sound: "dv_v_w_sound", length: "dv_v_w_length", not_a_video: "dv_v_w_video", already: "dv_v_w_there", driver_first: "dv_v_first", no_yes: "dv_v_f_yes", dash_time: "dv_v_w_time" };
const DW_STATE: Record<DcClip["state"], string> = { queued: "dv_v_waits", sent: "bu_run_sent", accepted: "bu_run_accepted", confirmed: "bu_run_confirmed", failed: "bu_run_failed" };
const DW_LOOK: Record<DcLook["what"], string> = { looked: "dv_v_l_looked", refused: "dv_v_l_refused", saved: "dv_v_l_saved", shared: "dv_v_l_gave", opened: "dv_v_l_looked", held: "dv_v_l_held", let_go: "dv_v_l_let", deleted: "gl_ok_deleted" };

export class DashView {
  D!: LiveDash; f: Record<string, string> = {}; open = ""; private files = new Map<string, Uint8Array>(); private once: { id: string; code: string } | null = null;
  constructor(private h: DwHost) { this.fresh(); }
  /** New trips behind the page: the sample, or a start from nothing. */
  fresh(): void { this.files.clear(); this.open = ""; this.f = {}; this.D = new LiveDash(this.h.motion(), this.h.coach(), { store: (c, data) => { this.files.set(c.id, data); return true; }, drop: (id) => { this.files.delete(id); }, code: () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(MOTION.dashcam.code_bytes)), (b) => b.toString(16).padStart(2, "0")).join("") }); this.once = null; }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private when(s: number): string { return new Date((s + this.h.offset()) * 1000).toISOString().slice(0, 16).replace("T", " "); }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:dw:${dwEsc(act)}">${dwEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, eg: string): string { return `<label class="of-field" for="dw${key}"><span>${dwEsc(this.t(label))}</span><input id="dw${key}" data-in="of:dv:dw:f:${key}" autocomplete="off" value="${dwEsc(this.f[key] ?? "")}" placeholder="${dwEsc(this.t("of_grid_eg", { x: `\u2068${eg}\u2069` }))}"></label>`; }
  private select(key: string, label: string, opts: readonly [string, string][]): string { const v = this.pick(key, opts); return `<label class="of-field" for="dw${key}"><span>${dwEsc(this.t(label))}</span><select id="dw${key}" data-in="of:dv:dw:f:${key}">${opts.map(([a, b]) => `<option value="${dwEsc(a)}"${a === v ? " selected" : ""}>${dwEsc(b)}</option>`).join("")}</select></label>`; }
  private pick(key: string, opts: readonly [string, string][]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  private section(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${dwEsc(this.t(title))}</h2>${rule ? `<p class="note">${dwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private unit(id: string): string { return `<bdi>${dwEsc(this.h.motion().unit(id)?.name ?? "")}</bdi>`; }
  private mine(): readonly [string, string][] { const who = this.h.who(), M = this.h.motion(); return M.units.filter((u) => this.h.boss() || M.trips.some((x) => x.unit === u.id && x.driver === who)).map((u) => [u.id, u.name] as [string, string]); }
  private sides(): readonly [string, string][] { return MOTION.dashcam.sides.map((s) => [s, this.t(`dv_v_${s}`)] as [string, string]); }

  draw(page: string): string {
    const D = this.D, h = this.h, boss = h.boss(), who = h.who(), top = h.top(page); D.fromEvents(); D.tick();
    if (!h.motion().units.length) return top + h.empty();
    const bad = D.health(), on = D.cameras.filter((c) => c.off === null), all = D.covered(0, h.now() + 1);
    const cams = !boss ? "" : `${on.length ? `<ul class="rows">${on.map((c) => { const b = bad.find((x) => x.camera === c.id); return `<li><span><div><strong>${this.unit(c.unit)}</strong><br><span class="note">${dwEsc(this.t(`dv_v_${c.side}`))}</span></div></span><span class="acl-acts"><span>${dwEsc(this.t(this.off(c) ? "dp_off" : b ? `dv_v_${b.what}` : "dv_v_works"))}</span>${this.btn(`off:${c.id}`, "ex_remove", "link")}</span></li>`; }).join("")}</ul><p class="note">${dwEsc(this.t("dv_v_on_trips", { n: all.with, all: all.trips }))}</p>` : `<p class="note">${dwEsc(this.t("sd_none"))}</p>`}
      <div class="acl-form">${this.select("unit", "ex_f_vehicle", this.mine())}${this.select("side", "dv_v_side", this.sides())}</div><div class="acl-acts">${this.btn("add", "dv_v_add")}</div>`;
    const said = D.yes.some((y) => y.driver === who && y.to === null), yes = boss ? "" : this.section("dv_v_inside", `<div class="acl-acts">${this.btn(said ? "no" : "yes", said ? "dv_v_no" : "dv_v_yes", said ? "secondary" : "primary")}</div>`, "dv_v_inside_rule");
    const ask = boss || !this.mine().length ? "" : this.section("dv_v_ask", `<div class="acl-form">${this.select("aunit", "ex_f_vehicle", this.mine())}${this.field("aday", "of_col_date", this.when(h.now() - 86_400).slice(0, 10))}${this.field("atime", "dr_f_time", "10:15")}</div><div class="acl-acts">${this.btn("ask", "dv_v_ask")}</div>`, "dv_v_ask_rule");
    const l = D.list(who), clips = l.length ? `<ul class="rows">${l.slice(0, 40).map((c) => this.row(c)).join("")}</ul>` : `<p class="note">${dwEsc(this.t("sd_none"))}</p>`;
    return `${top}${yes}${this.section("dv_v_clips", clips)}${ask}${cams ? this.section("of_page_dv_video", cams) : ""}`;
  }
  /** The camera inside is off while whoever drove last has not said yes. */
  private off(c: { side: DcSide; unit: string }): boolean { const last = this.h.motion().trips.filter((x) => x.unit === c.unit).sort((a, b) => a.end - b.end).at(-1)?.driver; return c.side === "cab" && !this.D.yes.some((y) => y.driver === last && y.to === null); }
  private why(c: DcClip): string { const e = c.event ? this.h.coach().seen.find((x) => x.id === c.event) : undefined; return this.t(c.why === "crash" ? "dv_v_crash" : c.why === "driver" ? "dv_v_asked" : e ? `dv_e_${e.kind}` : "dv_v_clips"); }
  private row(c: DcClip): string {
    const D = this.D, who = this.h.who(), m = D.may(c.id, who), shown = this.open === c.id && m === "yes";
    const note = c.state === "failed" ? `${this.t(DW_STATE.failed)} · ${this.t(DW_WHY[c.fail] ?? "sd_why_state")}` : c.state !== "confirmed" ? this.t(DW_STATE[c.state]) : c.hold ? this.t("dv_v_held", { reason: `\u2068${c.hold.reason}\u2069` }) : this.t("dv_v_until", { date: `\u2068${this.when(c.t + MOTION.dashcam.keep_days * 86_400).slice(0, 10)}\u2069` });
    const act = c.state === "queued" ? `<label class="of-field" for="dwF${dwEsc(c.id)}"><span>${dwEsc(this.t("dv_v_card"))}</span><input id="dwF${dwEsc(c.id)}" type="file" data-file="of:dw:${dwEsc(c.id)}" accept=".mp4,.webm"></label>` : m === "yes" && !shown ? this.btn(`look:${c.id}`, "dv_v_open") : m === "driver_first" ? `<p class="note">${dwEsc(this.t("dv_v_first"))}</p>` : "";
    return `<li><span><div><strong>${dwEsc(this.why(c))}</strong> · ${this.unit(c.unit)}<br><span class="note"><bdi>${dwEsc(this.when(c.from))}</bdi> · <bdi>${dwEsc(this.h.name(c.driver))}</bdi> · ${dwEsc(this.t(`dv_v_${c.side}`))}</span><br><span class="note">${dwEsc(note)}</span></div></span></li>${act ? `<li><span class="acl-acts">${act}</span></li>` : ""}${shown ? `<li class="dw-one"><div>${this.one(c)}</div></li>` : ""}`;
  }
  private one(c: DcClip): string {
    const D = this.D, boss = this.h.boss(), log = D.looks.filter((x) => x.clip === c.id).slice(-8);
    const video = this.files.has(c.id) ? this.btn(`save:${c.id}`, "dv_v_save") : `<p class="note">${dwEsc(this.t("dv_v_sample"))}</p>`;
    const keep = !boss ? "" : c.hold ? (c.hold.by === this.h.who() ? "" : `<div class="acl-acts">${this.btn(`let:${c.id}`, "dv_v_let")}</div>`) : `<div class="acl-form">${this.field("why", "acl_f_reason", this.t("ct_hint_reason"))}</div><div class="acl-acts">${this.btn(`hold:${c.id}`, "dv_v_keep")}</div>`;
    return `<div class="acl-acts">${video}</div>${keep}${boss ? this.give(c) : ""}<h3>${dwEsc(this.t("bd_log"))}</h3><ul class="rows">${log.map((x) => `<li><span><bdi>${dwEsc(x.who === "lynkmotion" ? "LynkMotion" : this.h.name(x.who))}</bdi> · ${dwEsc(this.t(DW_LOOK[x.what]))}</span><span class="note"><bdi>${dwEsc(this.when(x.t))}</bdi></span></li>`).join("")}</ul>`;
  }
  /** Given to the police or a lawyer who asked in writing: one person asks, another says yes, and the link shows once. An insurer waits until
   *  faces and number plates can be blurred (dashlive.ts refuses it before that). */
  private give(c: DcClip): string {
    const D = this.D, who = this.h.who(), now = this.h.now(), l = D.shares.filter((x) => x.clips.includes(c.id));
    const rows = l.map((x) => { const over = x.stopped || (x.ok !== null && (now >= x.ends || x.wrong >= MOTION.dashcam.wrong_codes)), link = this.once?.id === x.id ? `https://shop.lynkomni.com${MOTION.dashcam.share_path}#${x.id}.${this.once.code}` : "";
      return `<li><span><div><strong>${dwEsc(this.t(x.to === "police" ? "dv_v_police" : "cd_f_lawyer"))}</strong> · <bdi>${dwEsc(x.reason)}</bdi><br><span class="note">${dwEsc(over ? this.t("dv_v_ended") : x.ok ? this.t("dv_v_ends", { date: `\u2068${this.when(x.ends).slice(0, 10)}\u2069` }) : this.t("gl_reopen_waiting"))}</span></div></span>${over ? "" : `<span class="acl-acts">${x.ok || x.by === who ? "" : this.btn(`agree:${x.id}`, "dv_v_give_yes", "primary")}${this.btn(`end:${x.id}`, x.ok ? "dv_v_stop" : "of_cancel", "link")}</span>`}</li>${link && !over ? `<li><div><span class="note">${dwEsc(this.t("dv_v_link"))}</span>${copyFieldHtml(this.t, { name: this.t("dv_v_link"), value: link, long: true })}</div></li>` : ""}`; }).join("");
    const open = l.some((x) => !x.stopped && (!x.ok || (now < x.ends && x.wrong < MOTION.dashcam.wrong_codes)));
    return `<h3>${dwEsc(this.t("dv_v_give"))}</h3><p class="note">${dwEsc(this.t("dv_v_give_rule"))}</p>${rows ? `<ul class="rows">${rows}</ul>` : ""}${open ? "" : `<div class="acl-form">${this.select("to", "dv_v_to", this.outside())}${this.field("paper", "dv_v_paper", this.t("dv_v_paper_eg"))}</div><div class="acl-acts">${this.btn(`give:${c.id}`, "dv_v_give_ask")}</div>`}`;
  }
  private outside(): readonly [string, string][] { return MOTION.dashcam.clear_for.map((x) => [x, this.t(x === "police" ? "dv_v_police" : "cd_f_lawyer")] as [string, string]); }
  act(p: string[]): boolean {
    const [k = "", v = ""] = p, D = this.D, f = this.f, who = this.h.who();
    if (k === "add") this.h.said(D.addCamera(this.pick("unit", this.mine()), this.pick("side", this.sides()) as DcSide, who));
    else if (k === "off") this.h.said(D.removeCamera(v, who));
    else if (k === "yes" || k === "no") this.h.said(D.sayYes(who, k === "yes", who));
    else if (k === "ask") {
      const m = /^(\d{1,2}):([0-5]\d)$/.exec((f["atime"] ?? "").trim()), day = Date.parse(`${(f["aday"] ?? "").trim() || this.when(this.h.now() - 86_400).slice(0, 10)}T00:00:00Z`) / 1000, at = m && Number.isSafeInteger(day) ? day - this.h.offset() + Number(m[1]) * 3600 + Number(m[2]) * 60 : NaN;
      const r = Number.isNaN(at) ? { ok: false, why: "dash_time" } : D.askOwn(this.pick("aunit", this.mine()), at, who); if (this.h.said(r.why === "not_yours" ? { ok: false, why: "dash_time" } : r)) f["atime"] = "";
    }
    else if (k === "look") { this.once = null; if (this.h.said(D.look(v, who))) this.open = v; }
    else if (k === "hold") { if (this.h.said(D.hold(v, who, f["why"] ?? ""))) f["why"] = ""; }
    else if (k === "give") { if (this.h.said(D.askShare([v], this.pick("to", this.outside()) as DcReceiver, f["paper"] ?? "", true, who))) f["paper"] = ""; }
    else if (k === "agree") { const r = D.approveShare(v, who); if (this.h.said(r)) this.once = { id: v, code: r.code! }; }
    else if (k === "end") { if (this.h.said(D.stopShare(v, who)) && this.once?.id === v) this.once = null; }
    else if (k === "let") this.h.said(D.letGo(v, who));
    else if (k === "save") { const c = D.clip(v), data = this.files.get(v); if (c && data && this.h.said(D.saved(v, who))) saveFile(`dashcam-${this.when(c.from).replace(/\D+/g, "-")}.${data[0] === 0x1a ? "webm" : "mp4"}`, data[0] === 0x1a ? "video/webm" : "video/mp4", data); }
    else return false;
    return true;
  }
  input(key: string, value: string): boolean { if (key.startsWith("f:")) this.f[key.slice(2)] = value; return false; }
  /** A file from the camera's own memory card: read here, and checked like one the camera sent. */
  file(id: string, data: Uint8Array): void { const D = this.D; D.sent(id, "wifi"); const r = D.came(id, data); this.h.said(r); if (!r.ok) D.again(id); }
  /** The labelled sample: two dashcams, a yes, and clips of last week and yesterday, without any video. */
  sample(units: readonly string[], drove: number): void {
    const D = this.D, now = this.h.now(); this.open = "";
    for (const u of units.slice(0, 2)) D.addCamera(u, "road", "grace"); D.addCamera(units[0]!, "cab", "grace");
    for (const c of D.cameras) { c.since = 0; if (c.side === "road") { D.beat(c.id, c.unit === units[1], drove + 3600); if (c.unit === units[0]) D.beat(c.id, false, now - 7200); } }
    const mk = (driver: string, unit: string, t: number, why: DcClip["why"], made: number): string => { const cam = D.cameras.find((c) => c.unit === unit)!, id = `sample${D.clips.length + 1}`; D.clips.push({ id, camera: cam.id, unit, driver, side: "road", from: t - 10, to: t + 10, why, event: null, by: driver, t: made, state: "confirmed", fail: "", bytes: 5_000_000, mobile: false, sent: made, sha: "", hold: null, gone: null }); return id; };
    const a = mk("Paul", units[0]!, drove + 5_400, "driver", drove + 20_000); D.look(a, "Paul"); mk("Chantal", units[1]!, drove - 3 * 86_400, "driver", now - 3_600); D.askOwn(units[0]!, drove + 9_000, "Paul");
  }
}
