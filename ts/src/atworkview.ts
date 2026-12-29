/** LynkMotion's Vehicles at work page (section 7B): trailers, how much each vehicle is used, tanks, the walk to the back of a bus and
 *  drivers who pay the owner in, drawn from ts/src/fleetwork.ts only. The host is ts/src/coachview.ts. Words: dv_w_ in web/office. */
import { FW_KINDS, LiveFleetWork } from "./fleetwork.js";
import type { LiveMotion, MoRes } from "./motionlive.js";
import { flMilli } from "./fleetlive.js";
import { noticeHtml } from "./errorbox.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface AwHost {
  t: (k: string, v?: Record<string, string | number>) => string; motion: () => LiveMotion; who: () => string; boss: () => boolean; now: () => number; offset: () => number;
  top: (page: string) => string; said: (r: MoRes, word?: string) => boolean; empty: () => string; drivers: () => string[]; currency: () => string; money: (n: number, cur: string) => string; minor: (text: string, cur: string) => number | null; /** The first moment of this week or the last one there, in UTC seconds. */ week: (which: "now" | "last") => number;
}
const awEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const AW_WHY: Record<string, string> = { coupled: "dv_w_coupled", circle: "dv_w_coupled", code: "dv_w_short", other_code: "dv_w_other", agreed_already: "dv_w_has", no_driver: "gd_why_driver", still_open: "dv_w_open", no_code: "dv_w_short" };
const AW_DAY = 86_400;

export class AtWorkView {
  W!: LiveFleetWork; f: Record<string, string> = {};
  constructor(private h: AwHost) { this.fresh(); }
  fresh(): void { this.f = {}; this.W = new LiveFleetWork(this.h.motion(), (c) => shaHex(sha256(shaUtf8(`bus|${c}`)))); }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private day(s: number): string { return new Date((s + this.h.offset()) * 1000).toISOString().slice(0, 10); }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:aw:${awEsc(act)}">${awEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, eg: string): string { return `<label class="of-field" for="aw${key}"><span>${awEsc(this.t(label))}</span><input id="aw${key}" data-in="of:dv:aw:f:${key}" autocomplete="off" value="${awEsc(this.f[key] ?? "")}" placeholder="${awEsc(this.t("of_grid_eg", { x: `\u2068${eg}\u2069` }))}"></label>`; }
  private pick(key: string, opts: readonly [string, string][]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  private select(key: string, label: string, opts: readonly [string, string][]): string { const v = this.pick(key, opts); return `<label class="of-field" for="aw${key}"><span>${awEsc(this.t(label))}</span><select id="aw${key}" data-in="of:dv:aw:f:${key}">${opts.map(([a, b]) => `<option value="${awEsc(a)}"${a === v ? " selected" : ""}>${awEsc(b)}</option>`).join("")}</select></label>`; }
  private section(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${awEsc(this.t(title))}</h2>${rule ? `<p class="note">${awEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private name(id: string): string { return this.h.motion().unit(id)?.name ?? ""; }
  private row(name: string, note: string, side: string): string { return `<li><span><div><strong><bdi>${awEsc(name)}</bdi></strong><br><span class="note">${note}</span></div></span><span class="acl-acts">${side}</span></li>`; }
  private list(rows: string[]): string { return rows.length ? `<ul class="rows">${rows.join("")}</ul>` : `<p class="note">${awEsc(this.t("sd_none"))}</p>`; }
  private units(): readonly [string, string][] { return this.h.motion().units.map((u) => [u.id, u.name] as [string, string]); }

  draw(page: string): string {
    const top = this.h.top(page); if (!this.h.motion().units.length) return top + this.h.empty();
    this.W.tick(); const boss = this.h.boss();
    return `${top}${this.buses()}${boss ? this.use() : ""}${this.hours()}${this.trailers()}${this.tanks()}${this.payIns()}`;
  }

  /** The hours of one driver in a week, from the trips: a driver sees their own. */
  private hours(): string {
    const boss = this.h.boss(), D = this.h.drivers().map((d) => [d, d] as [string, string]), who = boss ? this.pick("hdriver", D) : this.h.who(); if (!who) return "";
    const w = this.W.workDays(who, this.h.week(this.f["hweek"] === "now" ? "now" : "last"), this.h.offset(), this.h.who()); if (!w) return "";
    const at = (s: number): string => new Date((s + this.h.offset()) * 1000).toISOString().slice(11, 16), hm = (m: number): string => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
    const rows = w.days.map((d) => this.row(d.day, `<bdi dir="ltr">${at(d.from)} → ${at(d.to)}</bdi> · ${awEsc(this.t("dv_driving"))}: <bdi>${hm(d.drive)}</bdi>`, `<strong><bdi>${hm(d.work)}</bdi></strong>`)), all = w.days.reduce((s, d) => s + d.work, 0);
    const pick = `<div class="acl-form">${boss ? this.select("hdriver", "gd_driver", D) : ""}${this.select("hweek", "bu_col_week", [["last", this.t("dv_last_week")], ["now", this.t("dv_this_week")]])}</div>`;
    return this.section("dv_w_hours", `${pick}${this.list(rows)}${rows.length ? `<p><strong>${awEsc(this.t("acl_col_total"))}: <bdi>${hm(all)}</bdi></strong></p>` : ""}${w.unsaid ? `<p class="note">${awEsc(this.t("dv_w_unsaid", { n: w.unsaid }))}</p>` : ""}`, "dv_w_hours_rule");
  }
  private buses(): string {
    const W = this.W, open = W.rounds.filter((r) => r.closed === null), boss = this.h.boss(), opts = this.units();
    const late = open.filter((r) => r.told).map((r) => noticeHtml(this.t, { level: "error", text: `\u2068${this.name(r.unit)}\u2069: ${this.t("dv_w_open")}`, how: this.t("dv_w_call") })).join("");
    const rows = open.map((r) => `${this.row(this.name(r.unit), awEsc(this.t("dv_w_open")), "")}<li><span class="acl-form">${this.field(`back${r.id}`, "dv_w_code", "K7P-24M")}<span class="acl-acts">${this.btn(`read:${r.id}`, "dv_w_checked", "primary")}</span></span></li>`);
    const start = `<div class="acl-form">${this.select("bus", "ex_f_vehicle", opts)}</div><div class="acl-acts">${this.btn("end", "dv_w_end")}</div>`;
    const set = boss ? `<div class="acl-form">${this.field("code", "dv_w_code", "K7P-24M")}</div><div class="acl-acts">${this.btn("set", "dv_w_set")}</div>` : "";
    return this.section("dv_w_buses", `${late}${rows.length ? `<ul class="rows">${rows.join("")}</ul>` : ""}${start}${set}`, "dv_w_bus_rule");
  }
  private use(): string {
    const now = this.h.now(), u = this.W.use(this.day(now - 28 * AW_DAY), this.day(now - AW_DAY), this.h.who()) ?? [];
    return this.section("dv_w_use", this.list(u.map((x) => this.row(this.name(x.unit), `${awEsc(this.t("dv_w_used", { n: x.used, all: x.days }))} · <bdi>${awEsc(this.t("dv_n_km", { n: Math.round(x.metres / 1000) }))}</bdi>`, x.hint ? awEsc(this.t("dv_w_hardly")) : ""))));
  }
  private trailers(): string {
    const W = this.W, on = W.pulls.filter((p) => p.to === null), opts = this.units(), from = this.h.now() - 28 * AW_DAY;
    const rows = on.map((p) => this.row(this.name(p.trailer), `${awEsc(this.t("dv_w_pulled", { name: `\u2068${this.name(p.truck)}\u2069` }))} · <bdi>${awEsc(this.t("dv_n_km", { n: Math.round(W.pulled(p.trailer, from, this.h.now()).metres / 1000) }))}</bdi>`, this.btn(`off:${p.trailer}`, "dv_w_uncouple", "link")));
    const free = opts.filter(([id]) => !on.some((p) => p.trailer === id));
    const add = opts.length < 2 || !free.length ? "" : `<div class="acl-form">${this.select("trailer", "gd_ty_trailer", free)}${this.select("truck", "ex_f_vehicle", opts.filter(([id]) => id !== this.pick("trailer", free)))}</div><div class="acl-acts">${this.btn("couple", "dv_w_couple")}</div>`;
    return this.section("dv_w_trailers", `${this.list(rows)}${add}`);
  }
  private tanks(): string {
    const W = this.W, opts = this.h.motion().units.filter((u) => u.energy === "liquid").map((u) => [u.id, u.name] as [string, string]); if (!opts.length) return "";
    const seen = opts.flatMap(([id, name]) => { const all = W.levels.filter((x) => x.unit === id), last = all.at(-1); if (!last) return []; const odd = all.filter((x) => x.check && this.h.now() - x.t < 7 * AW_DAY).at(-1); return [this.row(name, `<bdi>${awEsc(this.t("dv_n_l", { n: Math.round(last.ml / 1000) }))}</bdi> · <bdi>${awEsc(this.day(last.t))}</bdi>`, odd ? awEsc(`${this.t("ln_please_check")}: ${this.t(FW_KINDS[odd.check!])}`) : "")]; });
    return this.section("dv_w_tanks", `${this.list(seen)}<div class="acl-form">${this.select("tunit", "ex_f_vehicle", opts)}${this.field("litres", "dv_w_litres", "38")}</div><div class="acl-acts">${this.btn("level", "acl_save")}</div>`, "dv_w_look");
  }
  private payIns(): string {
    const W = this.W, boss = this.h.boss(), who = this.h.who(), mine = W.payIns.filter((p) => p.ended === null && (boss || p.driver === who)); if (!boss && !mine.length) return "";
    const rows = mine.map((p) => {
      const s = W.payState(p.id, who, this.day(this.h.now()))!, m = (n: number): string => `<bdi>${awEsc(this.h.money(n, p.currency))}</bdi>`;
      const note = [`${awEsc(this.t("of_state_paid"))}: ${m(s.paid)}`, s.late ? `${awEsc(this.t("of_case_late"))}: ${m(s.late)}` : s.ahead ? `${awEsc(this.t("prp_paid_ahead"))}: ${m(s.ahead)}` : "", s.left ? `${awEsc(this.t("dv_w_left"))}: ${m(s.left)}` : ""].filter(Boolean).map((x) => `<span>${x}</span>`).join(" · ");
      const act = !boss || s.own ? "" : `<li><span class="acl-form">${this.field(`cash${p.id}`, "dv_w_took", "10")}<span class="acl-acts">${this.btn(`cash:${p.id}`, "acl_save", "primary")}</span></span></li><li><span class="acl-form">${this.field(`day${p.id}`, "of_col_date", this.day(this.h.now()))}${this.field(`why${p.id}`, "acl_f_reason", this.t("ct_hint_reason"))}<span class="acl-acts">${this.btn(`free:${p.id}`, "dv_w_off")}</span></span></li>`;
      return `${this.row(`${p.driver} · ${this.name(p.unit)}`, note, s.own ? awEsc(this.t("dv_w_own")) : "")}${act}`;
    });
    const D = this.h.drivers().map((d) => [d, d] as [string, string]), free = this.units().filter(([id]) => !W.payIns.some((p) => p.unit === id && p.ended === null));
    const add = !boss || !D.length || !free.length ? "" : `<div class="acl-form">${this.select("pdriver", "gd_driver", D)}${this.select("punit", "ex_f_vehicle", free)}${this.field("aday", "dv_w_aday", "10")}${this.field("total", "dv_w_total", "2000")}</div><div class="acl-acts">${this.btn("agree", "dv_w_agree")}</div>`;
    return this.section("dv_w_payin", `${this.list(rows)}${add}`, "dv_w_payin_rule");
  }

  act(p: string[]): boolean {
    const W = this.W, k = p[0]!, v = p[1] ?? "", f = this.f, by = this.h.who(), cur = this.h.currency(), clear = (...x: string[]): void => { for (const q of x) delete f[q]; }, amount = (q: string): number => this.h.minor((f[q] ?? "").trim(), cur) ?? 0;
    if (k === "couple") { const free = this.units().filter(([id]) => W.puller(id) === null), tr = this.pick("trailer", free); this.h.said(W.couple(this.pick("truck", this.units().filter(([id]) => id !== tr)), tr, by)); }
    else if (k === "off") this.h.said(W.uncouple(v, by));
    else if (k === "level") { const l = flMilli((f["litres"] ?? "").trim()), u = this.pick("tunit", this.h.motion().units.filter((x) => x.energy === "liquid").map((x) => [x.id, x.name])), x = l === null ? null : W.level(u, l); if (this.h.said(x ? { ok: true } : { ok: false, why: "litres" })) clear("litres"); }
    else if (k === "set") { if (this.h.said(W.setCode(this.pick("bus", this.units()), f["code"] ?? "", by))) clear("code"); }
    else if (k === "end") this.h.said(W.endRound(this.pick("bus", this.units()), by), "dv_w_open");
    else if (k === "read") { if (this.h.said(W.readBack(v, f[`back${v}`] ?? ""))) clear(`back${v}`); }
    else if (k === "agree") { const free = this.units().filter(([id]) => !W.payIns.some((x) => x.unit === id && x.ended === null)), total = (f["total"] ?? "").trim(); if (this.h.said(W.agreePayIn({ unit: this.pick("punit", free), driver: this.pick("pdriver", this.h.drivers().map((d) => [d, d])), amount: amount("aday"), currency: cur, from: this.day(this.h.now()), weekdays: [0, 1, 2, 3, 4, 5, 6], total: total ? amount("total") : null }, by))) clear("aday", "total"); }
    else if (k === "cash") { if (this.h.said(W.payIn(v, amount(`cash${v}`), "cash", by))) clear(`cash${v}`); }
    else if (k === "free") { if (this.h.said(W.dayOff(v, (f[`day${v}`] ?? "").trim(), f[`why${v}`] ?? "", by))) clear(`day${v}`, `why${v}`); }
    else return false;
    return true;
  }
  input(k: string, value: string): boolean { if (!k.startsWith("f:")) return false; this.f[k.slice(2)] = value; return k === "f:trailer" || k === "f:hdriver" || k === "f:hweek"; }

  /** A coupled trailer, a tank that fell in the night, a bus whose seats wait, and a taxi that is paid in. */
  sample(day0: number, set: (t: number) => void, trailer: string): void {
    const M = this.h.motion(), U = M.units, W = this.W, by = "grace", cur = this.h.currency(), one = Math.max(1, this.h.minor("10", cur) ?? 10);
    set(day0 - 9 * AW_DAY + 6 * 3600); const tr = M.addUnit({ name: trailer, kind: "vehicle", by }).id; if (tr) W.couple(U[0]!.id, tr, by);
    for (const [d, h, l] of [[1, 18, 47], [0, 7, 31]] as const) { set(day0 - d * AW_DAY + h * 3600); W.level(U[2]!.id, l * 1000); }
    set(day0 + 9 * 3600); W.setCode(U[1]!.id, "K7P-24M", by); W.endRound(U[1]!.id, this.h.drivers()[1] ?? by);
    const p = W.agreePayIn({ unit: U[3]!.id, driver: this.h.drivers()[0] ?? "", amount: one, currency: cur, from: this.day(day0 - 13 * AW_DAY), weekdays: [0, 1, 2, 3, 4, 5, 6], total: one * 200 }, by).id; if (p) W.payIn(p, one * 12, "cash", by);
  }
}
