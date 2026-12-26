/** LynkTrace's Loading doors page (build section 8; leader gap yard), drawn from ts/src/traceyard.ts only. The host is
 *  ts/src/traceview.ts, which gives its own parts, so every LynkTrace page looks and answers the same. Words: tc_y_ in web/office. */
import { SHIPPING } from "./shipping.generated.js";
import { alertNoteHtml } from "./alertcard.js";
import type { LiveTrace, TrRes } from "./tracelive.js";
import type { TpHost } from "./tracepack.js";
import { LiveYard } from "./traceyard.js";
import type { YdLoad, YdVisit } from "./traceyard.js";

export const TY_WHY: Record<string, string> = { y_name: "crl_why_name", y_load: "tc_y_w_load", y_hours: "tc_y_w_hours", y_minutes: "tc_y_w_minutes", y_reason: "tc_y_w_reason", y_times: "tc_y_w_past", y_taken: "tc_y_w_taken", y_too_long: "tc_y_w_hours", y_shut: "tc_y_w_hours", y_state: "sd_why_state", y_pallets: "tc_y_w_pallets", y_ref_missing: "tc_why_ref", y_already_there: "tc_why_ref", y_carrier: "crl_why_name", y_moves: "tc_y_w_moves", y_no_door: "tc_y_w_hours", y_shut_reason: "ct_why_reason", y_no_spot: "crl_why_name" };
const TY_LOAD: Record<YdLoad, string> = { general: "tc_y_general", cold: "tc_y_cold", heavy: "tc_y_heavy", dangerous: "tc_y_dangerous", bulk: "tc_y_bulk" };
const TY_STATE: Record<YdVisit["state"], string> = { booked: "bo_s_confirmed", waiting: "sd_col_waiting", at_dock: "tc_y_at", done: "tc_y_done", left: "tc_y_left", missed: "tc_y_missed", cancelled: "bo_s_cancelled" };
const TY_NEXT = { time: "tc_y_time_now", fits: "tc_y_fits", early: "tc_y_early" } as const;
const TY_DAYS: Record<string, number[]> = { d5: [1, 2, 3, 4, 5], d6: [1, 2, 3, 4, 5, 6], d7: [0, 1, 2, 3, 4, 5, 6] };
const tyInt = (s: string | undefined): number => (/^\d{1,4}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);
/** "08:30" as minutes of the day. */
const tyMin = (s: string | undefined): number => { const m = /^(\d{1,2}):(\d{2})$/.exec((s ?? "").trim()); return m && Number(m[1]) <= 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export class TraceYardPage {
  readonly Y: LiveYard;
  constructor(private h: TpHost, L: LiveTrace, off: () => number) { this.Y = new LiveYard(L, off); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private said(r: TrRes, word?: string): boolean { return this.h.said(r.ok || r.why === "not_allowed" ? r : { ...r, why: `y_${r.why}` }, word); }
  private today(): string { return this.h.when(this.h.now()).slice(0, 10); }
  private day(): number { return this.h.day(this.h.f["yday"] || this.today()) ?? this.h.day(this.today())!; }
  private clock(a: number): string { return this.h.when(a).slice(11, 16); }
  private who(v: YdVisit, under = ""): string { return `<strong><bdi>${this.h.esc(v.ref)}</bdi></strong><br><span class="note"><bdi>${this.h.esc(v.carrier)}</bdi>${under ? ` · ${this.h.esc(under)}` : ""}</span>`; }
  private load(): YdLoad { return ((SHIPPING.yard.loads as readonly string[]).includes(this.h.f["yload"] ?? "") ? this.h.f["yload"] : "general") as YdLoad; }
  private times(id: string, key: string, load: YdLoad, pallets: number, but = ""): string { const l = this.Y.free(this.day(), load, pallets, but).slice(0, 80); return l.length ? this.h.select(id, key, "tc_y_free", l.map((x) => [`${x.door}|${x.from}`, `${this.Y.door(x.door)!.name} · ${this.clock(x.from)} – ${this.clock(x.to)}`])) : `<p class="note">${this.h.esc(this.t("tc_y_nofree"))}</p>`; }
  private spot(v: YdVisit): string { return this.Y.spots.find((s) => s.visit === v.id)?.name ?? ""; }
  page(): string {
    const h = this.h, Y = this.Y, top = h.top("tc_yard"), who = h.who(), plan = Y.can(who, "plan"); Y.tick();
    const cold = Y.coldWaits().map((id) => alertNoteHtml((k, x) => this.t(k, x), { word: "please_check", text: this.t("tc_y_cold_wait", { ref: `\u2068${Y.get(id)!.ref}\u2069` }), how: this.t("tc_y_cold_how") })).join("");
    const doors = Y.doors.map((d) => {
      const at = Y.at(d.id), n = Y.next(d.id), v = n ? Y.get(n.visit)! : null;
      return [`<strong><bdi>${h.esc(d.name)}</bdi></strong><br><span class="note">${h.esc(d.loads.map((l) => this.t(TY_LOAD[l])).join(", "))}</span>`, at ? this.who(at, this.t(TY_STATE[at.state])) : "–", v ? this.who(v, this.t(TY_NEXT[n!.why])) : "–",
        at ? `${at.state === "at_dock" ? h.btn(`y:finish:${at.id}`, "tc_y_finish", "link") : ""}${h.btn(`y:leave:${at.id}`, "tc_y_leave", "link")}` : v ? h.btn(`y:dock:${v.id}|${d.id}`, "tc_y_call") : ""];
    });
    const wait = Y.visits.filter((v) => v.state === "waiting").sort((a, b) => a.came! - b.came!), spots = Y.spots.filter((s) => !s.visit);
    const yard = wait.length ? `${h.table(["acl_col_reference", "tc_y_load", "tc_y_waited", "tc_y_spot", "of_col_action"], wait.map((v) => [this.who(v), h.esc(`${this.t(TY_LOAD[v.load])} · ${v.pallets}`), String(Math.floor(Y.waited(v) / 60)), this.spot(v) ? `<bdi>${h.esc(this.spot(v))}</bdi>` : "–", spots.length ? h.btn(`y:park:${v.id}`, "tc_y_park", "link") : ""]), [2])}<div class="acl-form">${spots.length ? h.select("tyS", "yspot", "tc_y_spot", spots.map((s) => [s.id, s.name])) : ""}${h.select("tyV", "ypv", "acl_col_reference", wait.map((v) => [v.id, `${v.ref} · ${v.carrier}`]))}${h.select("tyD", "ypd", "tc_y_door", Y.doors.map((d) => [d.id, d.name]))}${h.field("tyR", "ypr", "tc_y_pass", this.t("of_hint_reason"))}</div><div class="acl-acts">${h.btn("y:pass", "tc_y_call")}</div>` : h.none();
    const day = this.day(), list = Y.visits.filter((v) => v.from !== null && v.from >= day && v.from < day + 86_400 && v.state !== "cancelled").sort((a, b) => a.from! - b.from! || (a.id < b.id ? -1 : 1)), hit = Y.hit();
    const plans = `<div class="acl-form">${h.field("tyDay", "yday", "of_col_date", this.today())}</div>${list.length ? h.table(["dr_f_time", "tc_y_door", "acl_col_reference", "of_col_state", "of_col_action"], list.map((v) => [h.esc(`${this.clock(v.from!)} – ${this.clock(v.to!)}`), `<bdi>${h.esc(Y.door(v.door!)!.name)}</bdi>`, this.who(v, `${this.t(TY_LOAD[v.load])} · ${v.pallets}`), `${h.esc(this.t(TY_STATE[v.state]))}${hit.includes(v.id) ? `<br><strong>${h.esc(this.t("tc_y_hit"))}</strong>` : ""}`,
      ["booked", "missed"].includes(v.state) ? `${h.btn(`y:come:${v.id}`, "tc_y_arrive", "link")}${plan ? h.btn(`y:off:${v.id}`, "of_cancel", "link") : ""}` : ""])) : h.none()}`;
    const load = this.load(), pal = tyInt(h.f["ypal"] || "10"), open = Y.visits.filter((v) => ["booked", "missed", "waiting"].includes(v.state)), mv = open.find((v) => v.id === h.f["ymv"]) ?? open[0];
    const book = !Y.doors.length ? "" : h.section(this.t("tc_y_book"), `<div class="acl-form">${h.field("tyRef", "yref", "acl_col_reference", "CM-1040")}${h.field("tyC", "ycar", "tc_carrier", "RoadCo")}${h.select("tyW", "yway", "tc_y_way", [["in", this.t("tc_y_in")], ["out", this.t("tc_y_out")]])}${h.select("tyL", "yload", "tc_y_load", SHIPPING.yard.loads.map((l) => [l, this.t(TY_LOAD[l])]))}${h.field("tyP", "ypal", "tc_y_pallets", "10", ' inputmode="numeric"')}${this.times("tyT", "yt", load, pal)}</div><div class="acl-acts">${h.btn("y:book", "tc_y_book", "primary")}${h.btn("y:walk", "tc_y_here")}</div>`);
    const move = plan && mv ? h.section(this.t("tc_y_move"), `<div class="acl-form">${h.select("tyM", "ymv", "acl_col_reference", open.map((v) => [v.id, `${v.ref} · ${v.carrier}`]))}${this.times("tyN", "ymt", mv.load, mv.pallets, mv.id)}</div><div class="acl-acts">${h.btn("y:move", "wh_move")}</div>`) : "";
    const cars = Y.carriers(who) ?? [], figures = cars.length ? h.section(this.t("tc_carrier"), h.table(["tc_carrier", "of_fig_visits", "sc_col_on_time", "tc_y_ground", "tc_y_over"], cars.map((c) => [`<strong><bdi>${h.esc(c.carrier)}</bdi></strong>`, String(c.visits), `${Math.floor(c.on_time_bp / 100)}%`, String(Math.round(c.ground_s / 60)), String(c.over)]), [1, 2, 3, 4])) : "";
    return `${top}${cold}${Y.doors.length ? h.table(["tc_y_door", "tc_y_now", "tc_y_next", "of_col_action"], doors) : h.none()}${Y.doors.length ? h.section(this.t("tc_y_wait"), yard) + h.section(this.t("tc_y_plan"), plans) : ""}${book}${move}${figures}${this.setup()}`;
  }
  private setup(): string {
    const h = this.h, Y = this.Y, who = h.who(), make = Y.can(who, "set_up"), loads: [string, string][] = SHIPPING.yard.loads.map((l) => [l, this.t(TY_LOAD[l])]);
    const shut = Y.doors.length && Y.can(who, "plan") ? h.section(this.t("tc_y_shut"), `<div class="acl-form">${h.select("tyX", "yxd", "tc_y_door", Y.doors.map((d) => [d.id, d.name]))}${h.field("tyXf", "yxf", "wh_f_from", "13:00")}${h.field("tyXt", "yxt", "wh_f_to", "14:00")}${h.field("tyXw", "yxw", "of_credit_reason", this.t("of_hint_reason"))}</div><div class="acl-acts">${h.btn("y:shut", "tc_y_shut")}</div>`) : "";
    return !make ? shut : `${shut}${h.section(this.t("tc_y_add"), `<div class="acl-form">${h.field("tyAn", "yan", "crl_f_name", `${this.t("tc_y_door")} 4`)}${h.select("tyAl", "yal", "tc_y_load", loads)}${h.select("tyAm", "yam", "sch_n_also", [["", "–"], ...loads])}${h.field("tyAo", "yao", "bo_opens", "08:00")}${h.field("tyAc", "yac", "bo_closes", "17:00")}${h.select("tyAd", "yad", "tc_y_days", [["d5", this.t("tc_y_d5")], ["d6", this.t("tc_y_d6")], ["d7", this.t("tc_y_d7")]])}${h.field("tyAb", "yab", "tc_y_base", "15", ' inputmode="numeric"')}${h.field("tyAe", "yae", "tc_y_each", "2", ' inputmode="numeric"')}${h.field("tyAg", "yag", "tc_y_gap", "10", ' inputmode="numeric"')}</div><div class="acl-acts">${h.btn("y:door", "acl_save")}</div><div class="acl-form">${h.field("tyAs", "yas", "tc_y_spot", "P4")}</div><div class="acl-acts">${h.btn("y:spot", "acl_save")}</div>`)}`;
  }
  act(rest: string): void {
    const [k = "", v = ""] = rest.split(":"), h = this.h, f = h.f, Y = this.Y, who = h.who(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    const chosen = (key: string, load: YdLoad, pal: number, but = ""): [string, number] => { const l = Y.free(this.day(), load, pal, but).map((x) => `${x.door}|${x.from}`), [d = "", from = ""] = (l.includes(f[key] ?? "") ? f[key]! : l[0] ?? "").split("|"); return [d, Number(from)]; };
    const x = { ref: f["yref"] ?? "", way: f["yway"] === "out" ? "out" as const : "in" as const, load: this.load(), pallets: tyInt(f["ypal"]), carrier: (f["ycar"] ?? "").trim() };
    if (k === "book" || k === "walk") { const [door, from] = k === "book" ? chosen("yt", x.load, x.pallets) : ["", 0], r = !(x.pallets >= 1 && x.pallets <= 200) ? { ok: false, why: "pallets" } : k === "walk" ? Y.walkIn(who, x) : !door ? { ok: false, why: "taken" } : Y.book(who, { ...x, door, from }); if (this.said(r)) clear("yref", "ypal", "yt"); }
    else if (k === "dock") { const [id = "", d = ""] = v.split("|"); this.said(Y.dock(who, id, d)); }
    else if (k === "pass") { const w = Y.visits.filter((y) => y.state === "waiting").sort((a, b) => a.came! - b.came!); if (this.said(Y.dock(who, w.find((y) => y.id === f["ypv"])?.id ?? w[0]?.id ?? "", Y.door(f["ypd"] ?? "")?.id ?? Y.doors[0]?.id ?? "", f["ypr"] ?? ""))) clear("ypr", "ypv"); }
    else if (k === "park") this.said(Y.park(who, v, Y.spots.find((s) => s.id === f["yspot"] && !s.visit)?.id ?? Y.spots.find((s) => !s.visit)?.id ?? ""));
    else if (k === "come") this.said(Y.arrive(who, v)); else if (k === "finish") this.said(Y.finish(who, v)); else if (k === "leave") this.said(Y.leave(who, v)); else if (k === "off") this.said(Y.cancel(who, v));
    else if (k === "move") { const open = Y.visits.filter((y) => ["booked", "missed", "waiting"].includes(y.state)), m = open.find((y) => y.id === f["ymv"]) ?? open[0]; if (!m) return; const [door, from] = chosen("ymt", m.load, m.pallets, m.id); if (this.said(door ? Y.move(who, m.id, door, from) : { ok: false, why: "taken" })) clear("ymt"); }
    else if (k === "shut") { const a = tyMin(f["yxf"]), b = tyMin(f["yxt"]), r = Number.isNaN(a + b) || b <= a ? { ok: false, why: "hours" } : Y.shut(who, Y.door(f["yxd"] ?? "")?.id ?? Y.doors[0]?.id ?? "", this.day() + a * 60, this.day() + b * 60, f["yxw"] ?? ""); if (this.said(r.why === "reason" ? { ok: false, why: "shut_reason" } : r)) clear("yxf", "yxt", "yxw"); }
    else if (k === "door") { const n = (key: string, or: string): number => tyInt(f[key] || or), from = tyMin(f["yao"] || "08:00"), to = tyMin(f["yac"] || "17:00"), also = f["yam"] ?? "", main = (f["yal"] || "general") as YdLoad; if (this.said(Y.addDoor(who, { name: f["yan"] ?? "", loads: [...new Set([main, ...(also ? [also as YdLoad] : [])])], from, to, days: TY_DAYS[f["yad"] ?? "d5"] ?? TY_DAYS["d5"]!, base: n("yab", "15"), each: n("yae", "2"), gap: n("yag", "10") }))) clear("yan"); }
    else if (k === "spot") { if (this.said(Y.addSpot(who, f["yas"] ?? ""))) clear("yas"); }
  }
  /** The labelled sample: three doors, one truck at a door, one waiting with cold goods, and the rest of the day. */
  sample(): void {
    const Y = this.Y, d = this.h.day(this.today())!, n = this.t("tc_y_door"), all = TY_DAYS["d7"]!, mk = (i: number, loads: YdLoad[], base: number): string => Y.addDoor("grace", { name: `${n} ${i}`, loads, from: 360, to: 1_200, days: all, base, each: 2, gap: 10 }).id!, a = mk(1, ["general", "heavy"], 15), b = mk(2, ["cold", "general"], 20), c = mk(3, ["general", "bulk"], 15);
    for (const s of ["P1", "P2", "P3"]) Y.addSpot("grace", s); const hour = Math.floor((this.h.now() - d) / 3_600) + 1, at = (h: number, m = 0): number => d + (hour + h) * 3_600 + m * 60;
    for (const [ref, load, pal, carrier, door, t] of [["CM-1031", "general", 20, "RoadCo", a, at(0)], ["CM-1032", "cold", 12, "CoolCo", b, at(0, 30)], ["CM-1033", "bulk", 10, "RoadCo", c, at(1)], ["CM-1034", "heavy", 6, "SkyCo", a, at(2)]] as const) Y.book("grace", { ref, way: "in", load, pallets: pal, carrier, door, from: t });
    const w = Y.walkIn("grace", { ref: "CM-1035", way: "out", load: "general", pallets: 8, carrier: "SkyCo" }).id!; Y.dock("grace", w, c, this.t("of_hint_reason")); const k = Y.walkIn("grace", { ref: "CM-1036", way: "in", load: "cold", pallets: 4, carrier: "CoolCo" }).id!; Y.get(k)!.came = this.h.now() - 2_100; Y.park("grace", k, Y.spots[0]!.id); Y.visits.filter((v) => v.ref === "CM-1031").forEach((v) => Y.arrive("grace", v.id));
  }
}
