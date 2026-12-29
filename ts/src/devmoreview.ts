/** LynkDev's own alarms, answer times, own events, all apps together, earlier versions and handing an app over, drawn inside
 *  ts/src/devview.ts and ts/src/devdesk.ts on the engine of ts/src/devmore.ts. */
import { DEVELOPERS } from "./developers.generated.js";
import type { DkHost, DkRow } from "./devdesk.js";
import type { DevApp } from "./devlive.js";
import { devWindow } from "./devmore.js";
import type { DevMore, DevSwift } from "./devmore.js";
import { noticeHtml } from "./errorbox.js";

type DkSay = (r: { ok: boolean; why?: string }, word: string) => boolean;
export class DkMore {
  private seen = 0;
  constructor(private readonly h: DkHost, private readonly m: () => DevMore, private readonly list: (head: readonly string[], l: readonly DkRow[]) => string) {}
  private code(s: string): string { return `<code dir="ltr" data-names="off">${this.h.esc(s)}</code>`; }
  private person(p: string): string { return `<span data-names="off" dir="ltr">@${this.h.esc(p)}</span>`; }

  // ---- a time of one's own
  /** The chosen time: the last hours, or the start and end typed. A wrong one says why and shows the last week instead. */
  time(): { from: number; to: number; hours: number; own: boolean; bad: boolean } {
    const f = this.h.f, now = this.h.X.now(); if (f["rqhours"] !== "own") { const hours = Number(f["rqhours"] || 168); return { from: now - hours * 3600, to: now, hours, own: false, bad: false }; }
    const w = devWindow(f["rqfrom"] ?? "", f["rqto"] ?? "", now); return w.ok ? { from: w.from, to: w.to, hours: (w.to - w.from) / 3600, own: true, bad: false } : { from: now - 168 * 3600, to: now, hours: 168, own: false, bad: !!(f["rqfrom"] || f["rqto"]) };
  }
  timeFields(): string { const h = this.h, d = h.day(h.X.now()); return h.f["rqhours"] !== "own" ? "" : `${h.field("dkFrom", "rqfrom", "acl_f_from", h.t("of_grid_eg", { x: h.day(h.X.now() - 3 * 86400) }), ' dir="ltr"')}${h.field("dkTo", "rqto", "acl_f_to", h.t("of_grid_eg", { x: `${d} 14:30` }), ' dir="ltr"')}`; }
  timeWrong(): string { return this.time().bad ? noticeHtml(this.h.t, { level: "error", text: this.h.t("dp_why_window"), how: this.h.t("dp_fix") }) : ""; }

  // ---- how fast
  private said(s: DevSwift): string { return this.h.esc(this.h.t("dp_speed_of", { a: this.h.num(s.half), b: this.h.num(s.most) })); }
  speed(a: DevApp): string {
    const h = this.h, w = this.time(), s = this.m().swift(a.id, w.from, w.to); if (!s.ours && !s.server) return "";
    return h.box("dp_speed", `${s.ours ? `<p><strong>LynkAPI</strong>: ${this.said(s.ours)}</p>` : ""}${s.server ? `<p><strong>${h.esc(h.t("dp_your_server"))}</strong>: ${this.said(s.server)}</p>` : ""}${s.slow.length > 1 ? `<h3>${h.esc(h.t("dp_slowest"))}</h3>${this.list(["dp_request", "dp_speed", "bd_unit_count"], s.slow.map((x) => ({ id: `${x.method}${x.scope}`, bad: false, plain: true, top: this.code(`${x.method} ${x.scope}`), under: this.said(x.at), end: `${h.esc(h.t("bd_unit_count"))}: ${h.esc(h.num(x.at.n))}`, open: "" })))}` : ""}`);
  }

  // ---- the app's own events
  events(a: DevApp): string {
    const h = this.h, w = this.time(), about = (h.f["rqabout"] ?? "").trim(), l = this.m().events(a.id, w.from, w.to, about).slice(0, 20), ok = h.X.role(a, h.me) !== "viewer", address = `POST https://api.lynkomni.com${DEVELOPERS.more.own.path}`;
    return h.box("dp_own", `${l.length ? this.list(["sc_col_event", "of_col_record", "dr_f_time"], l.map((e) => ({ id: e.id, bad: false, plain: true, top: `<strong>${this.code(e.name)}</strong>`, under: e.about ? this.code(e.about) : "–", end: h.esc(h.when(e.at)), open: "" }))) : (a.wrote.length ? `<p class="note">${h.esc(h.t("dp_no_match"))}</p>` : "")}
      <p>${this.code(address)}</p><pre class="dp-code" dir="ltr" data-names="off" tabindex="0">{"name": "report.sent", "about": "sample-1"}</pre>${ok ? `<div class="acl-form">${h.field("dkOwnN", "ownname", "sc_col_event", h.t("of_grid_eg", { x: "report.sent" }), ' dir="ltr"')}${h.field("dkOwnA", "ownabout", "of_col_record", h.t("of_grid_eg", { x: "sample-1" }), ' dir="ltr"')}</div><div class="acl-acts">${h.btn("ownadd", "fw_try")}</div>` : ""}`, "dp_own_rule");
  }
  /** What the app wrote about the record of one request. */
  beside(a: DevApp, record: string | null): string { const l = record ? this.m().events(a.id, 0, this.h.X.now(), record) : []; return l.length ? `<h3>${this.h.esc(this.h.t("dp_own"))}</h3><ul class="rows dp-list" data-order="fixed" data-why="time_size">${l.map((e) => `<li>${this.code(e.name)} <span class="of-why">${this.h.esc(this.h.when(e.at))}</span></li>`).join("")}</ul>` : ""; }

  // ---- alarms
  alarmName(a: DevApp, id: string): string { const h = this.h, m = a.alarms.find((x) => x.id === id); return m ? (m.what === "any" || m.what === "notices" ? h.esc(this.what(m.what)) : this.code(m.what)) : h.esc(h.t("dp_alarms")); }
  private what(w: string): string { return `${this.h.t(w === "any" ? "of_page_dev_requests" : "of_page_dev_notices")}: ${this.h.t("bu_p_failed")}`; }
  alarms(a: DevApp): string {
    const h = this.h; if (h.X.role(a, h.me) === "viewer") return ""; h.f["alhours"] ||= "24"; const codes = [...new Set(h.X.requests(a.id, true).map((r) => r.code).filter((c): c is NonNullable<typeof c> => !!c))].sort();
    return h.box("dp_alarms", `${a.alarms.length ? this.list(["of_col_what"], a.alarms.map((m) => ({ id: m.id, bad: false, plain: true, top: this.alarmName(a, m.id), under: h.esc(`${h.t("tl_f_n")}: ${h.num(m.times)} · ${h.t("of_hours", { n: h.num(m.hours) })}`), end: "", open: h.btn(`algone:${m.id}`, "gl_delete_record") }))) : ""}<div class="acl-form">${h.pick("dkAlWhat", "alwhat", "of_col_what", [["any", this.what("any")], ["notices", this.what("notices")], ...codes.map((c) => [c, c] as const)])}${h.field("dkAlN", "altimes", "tl_f_n", h.t("of_grid_eg", { x: h.num(10) }), ' inputmode="numeric"')}${h.pick("dkAlH", "alhours", "gl_col_period", DEVELOPERS.more.alarms.hours.map((n) => [String(n), h.t("of_hours", { n: h.num(n) })] as const), true)}</div><div class="acl-acts">${h.btn("aladd", "ex_add_line")}</div>`, "dp_alarms_rule");
  }

  // ---- all apps together
  needs(here: string, line: (a: DevApp, x: DevApp["alerts"][number]) => string): string {
    const h = this.h, l = this.m().needs(h.me).filter((x) => x.app.id !== here); if (!l.length) return "";
    return h.box("dp_all_need", this.list(["dp_app", "of_col_what", "pa_col_since"], l.map((x) => ({ id: `${x.app.id}${x.alert.id}`, bad: true, top: `<strong data-names="off">${h.esc(x.app.name)}</strong>`, under: line(x.app, x.alert), end: h.esc(h.when(x.alert.at)), open: h.btn(`open:${x.app.id}`, "dp_open") }))));
  }

  // ---- earlier versions
  versions(a: DevApp): string {
    const h = this.h, m = this.m(); m.remember(a.id, h.me); const l = [...a.past].reverse(), own = h.X.role(a, h.me) === "owner"; if (l.length < 2) return "";
    const say = (v: string): string => (v === "yes" || v === "no" ? h.esc(h.t(`fb_${v}`)) : h.esc(v)), open = l.find((p) => p.n === this.seen && p !== l[0]), d = open ? m.differs(a.id, open.n) : [];
    return h.box("pp_earlier", `${this.list(["gl_col_version", "gl_col_person", "dr_f_time"], l.slice(0, 10).map((p, i) => ({ id: `v${p.n}`, bad: false, plain: i > 0, top: `<strong>${h.esc(h.t("gl_version_n", { n: h.num(p.n) }))}</strong>${i === 0 ? ` ${h.esc(h.t("fc_col_now"))}` : ""}`, under: this.person(p.by), end: h.esc(h.when(p.at)), open: i === 0 || open?.n === p.n ? "" : h.btn(`pastopen:${p.n}`, "dp_open") })))}${open ? `<div class="ddk-one"><h3>${h.esc(h.t("gl_version_n", { n: h.num(open.n) }))}</h3>${d.length ? h.table(["of_col_what", "fc_col_now", "gl_col_version"], d.map((x) => [x.what === "name" ? h.esc(h.t("crl_f_name")) : x.what === "scope" ? h.scope(x.about) : this.code(x.about), say(x.now), say(x.then)])) : `<p>${h.esc(h.t("dp_same_now"))}</p>`}<div class="acl-acts">${own && d.length ? h.btn(`pastback:${open.n}`, "gw_put_back", "primary") : ""}${h.btn("pastclose", "gr_close")}</div></div>` : ""}`, "dp_put_back_rule");
  }

  // ---- handed to someone else
  offered(): string { const h = this.h; return this.m().offered(h.me).map((a) => `<section class="of-form" role="group"><h2 data-names="off">${h.esc(a.name)}</h2><p>${h.t("dp_hand_in", { who: "\u0001" }).split("@\u0001").map((x) => h.esc(x)).join(this.person(a.passing!.by))}</p><p class="note">${h.esc(h.t("dp_hand_rule", { n: h.num(DEVELOPERS.more.hand_over.days) }))}</p><div class="acl-acts">${h.btn(`handyes:${a.id}`, "cc_accept", "primary")}${h.btn(`handno:${a.id}`, "fb_no")}</div></section>`).join(""); }
  hand(a: DevApp): string {
    const h = this.h, p = this.m().passing(a);
    return `<h3>${h.esc(h.t("dp_hand"))}</h3><p>${h.esc(h.t("dp_hand_rule", { n: h.num(DEVELOPERS.more.hand_over.days) }))}</p>${p ? `<p>${h.esc(h.t("pt_ls_offered"))}: ${this.person(p.to)} · ${h.esc(h.t("pp_s_until", { date: h.day(p.until) }))}</p><div class="acl-acts">${h.btn(`handno:${a.id}`, "dp_take_back")}</div>` : `<div class="acl-form">${h.field("dkHand", "handto", "dp_username", h.t("of_grid_eg", { x: "kofi.dev" }), ' dir="ltr" autocapitalize="off"')}</div><div class="acl-acts">${h.btn("handgo", "cc_transfer")}</div>`}`;
  }
  /** Offers the app, or takes one over, after the proof. */
  proved(what: string, a: DevApp, say: DkSay): void { const h = this.h; if (what === "handgo") { if (say(this.m().offer(a.id, h.me, (h.f["handto"] ?? "").trim().replace(/^@/, "").toLowerCase(), true), "hb_offer_sent")) h.f["handto"] = ""; } else if (what.startsWith("handyes:")) say(this.m().accept(what.slice(8), h.me, true), "pa_ok_accepted"); }

  act(a: DevApp, k: string, v: string, say: DkSay, prove: (what: string) => void): boolean | null {
    const h = this.h, m = this.m();
    switch (k) {
      case "aladd": if (say(m.setAlarm(a.id, h.me, h.f["alwhat"] || "any", /^\d{1,7}$/.test((h.f["altimes"] ?? "").trim()) ? Number(h.f["altimes"]) : NaN, Number(h.f["alhours"] || 24)), "dp_saved")) h.f["altimes"] = ""; return true;
      case "algone": say(m.dropAlarm(a.id, h.me, v), "gl_ok_deleted"); return true;
      case "ownadd": if (say(m.wrote(a, "test", "", h.f["ownname"] ?? "", h.f["ownabout"] ?? ""), "dp_saved")) h.f["ownname"] = h.f["ownabout"] = ""; return true;
      case "pastopen": this.seen = Number(v); return true;
      case "pastclose": this.seen = 0; return true;
      case "pastback": if (say(m.putBack(a.id, h.me, Number(v)), "dp_saved")) this.seen = 0; return true;
      case "handgo": { const r = m.offer(a.id, h.me, (h.f["handto"] ?? "").trim().replace(/^@/, "").toLowerCase()); if (!r.ok && r.why === "prove") prove("handgo"); else say(r, "hb_offer_sent"); return true; }
      case "handyes": prove(`handyes:${v}`); return true;
      case "handno": say(m.endOffer(v, h.me), "dp_saved"); return true;
      default: return null;
    }
  }
}
