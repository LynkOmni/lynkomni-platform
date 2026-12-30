/** LynkMotion Sea's pages Routes and Ports, Areas and Notices and Past Days, and LynkMotion Air's Day of Flights, Airfields and Notices and
 *  Past Flights (section 7B), drawn from ts/src/passageplus.ts, sealive.ts and airlive.ts only. The host is ts/src/seaairview.ts, which gives
 *  its own parts, so every page of the two looks and answers the same. Words: vf_x_ in web/office. */
import type { AvFlight, LiveAir } from "./airlive.js";
import { FLIGHTS } from "./flights.generated.js";
import type { LocKept, LocPlace } from "./location.js";
import { LivePassage } from "./passageplus.js";
import type { PgNotice, PgRoute, PgSide, PgStage } from "./passageplus.js";
import type { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";
import type { LiveSea, VoAreaKind, VoVoyage } from "./sealive.js";
import { voSailed } from "./sealive.js";
import { tkAt, tkLast, tkReplay, tkWays } from "./trackmap.js";
import { VOYAGES } from "./voyages.generated.js";

const PASS_NM = 1852, PASS_H = 3600, PASS_D = 86_400;
type PvRes = { ok: boolean; why?: string; id?: string };
export interface PvHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; f: Record<string, string>; who: () => string; boss: () => boolean; now: () => number; kept: (unit: string) => readonly LocKept[]; book: () => PlaceBook; place: (s: string) => LocPlace | null;
  field: (key: string, label: string, eg: string) => string; select: (key: string, label: string, opts: readonly (readonly [string, string])[]) => string; pick: (key: string, opts: readonly (readonly [string, string])[]) => string; btn: (act: string, word: string, cls?: string) => string;
  table: (head: string[], rows: string[][]) => string; section: (title: string, body: string) => string; rows: (l: readonly string[]) => string; row: (title: string, sub: readonly string[], side?: string) => string; top: (page: string, rule: string) => string;
  when: (s: number) => string; near: (s: number) => string; dayStart: (s: number) => number; said: (r: PvRes, why: Readonly<Record<string, string>>) => boolean; looked: (what: string) => void; person: (name: string) => string;
}
const PASS_WHY: Record<string, string> = { name_missing: "crl_why_name", name_taken: "dv_why_name", place: "vf_why_place", stops: "vf_x_why_stops", no_place: "vf_x_why_noplace", in_use: "vf_x_why_used", turn: "vf_x_why_turn", times: "vf_x_why_shift", craft_taken: "vf_taken", state: "vf_x_why_shift", area_broken: "gd_why_area", note_long: "vf_x_why_note", ref: "vf_ref_how", hours: "vf_hours_how", no_skipper: "gd_why_driver", source_missing: "crl_why_name" };
const PASS_NOTICE: Record<PgNotice, string> = { left_port: "vf_x_w_left", arrived: "vf_x_w_arrived", entered: "vf_x_w_entered", left_area: "vf_x_w_out", stayed: "vf_x_w_stayed", forecast: "vf_x_w_weather", paper: "vf_x_w_paper", moves: "vf_x_w_moves", took_off: "vf_x_w_off", landed: "vf_x_w_landed", parked: "vf_x_w_parked", clash: "vf_x_w_clash" };
const PASS_STAGE: Record<PgStage, string> = { moves: "vf_x_s_moves", took_off: "vf_took_off", landed: "vf_landed", parked: "vf_x_s_parked" };
const passList = (s = ""): string[] => s.split(/[,،、,;؛]/).map((x) => x.trim()).filter(Boolean);

export class PassagePages {
  readonly P: LivePassage; private routes: PlaceMap; private past: PlaceMap; private plan: { flight: string; by_s: number } | null = null; private day = 0;
  constructor(private h: PvHost, readonly side: PgSide, private sea: () => LiveSea | null, private air: () => LiveAir | null, private ns: string, slot: string) {
    this.P = new LivePassage(side, () => h.book(), () => h.boss()); const t = (k: string, v?: Record<string, string | number>): string => h.t(k, v);
    this.routes = new PlaceMap(t, `${ns}:pr`, `${slot}Routes`, () => h.book(), () => this.onRoutes()); this.past = new PlaceMap(t, `${ns}:pp`, `${slot}Past`, () => h.book(), () => this.onPast());
  }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private miles(m: number): number { return Math.round(m / PASS_NM); }
  draw(page: string): string { return page === "vf_routes" ? this.routesPage() : page === "vf_areas" || page === "vf_fields" ? this.noticePage(page) : page === "vf_past" || page === "vf_pastair" ? this.pastPage(page) : page === "vf_day" ? this.dayPage() : ""; }

  // ---- own ports and airfields, and routes -------------------------------------------------------------------------------------
  private placesPart(): string {
    const h = this.h, P = this.P; return h.section(this.t(this.side === "sea" ? "vf_x_ports" : "vf_x_fields"), `${P.places.length ? h.rows([...P.places].map((p, i) => ({ p, i })).sort((a, b) => a.p.name.localeCompare(b.p.name)).map(({ p, i }) => { const at = P.at(p.name); return h.row(`\u2068${p.name}\u2069`, [...(at ? [`\u2066${(at[0] / 1e6).toFixed(5)}, ${(at[1] / 1e6).toFixed(5)}\u2069`] : []), ...(p.note ? [p.note] : [])], h.boss() ? h.btn(`unplace:${i}`, "ex_remove", "link") : ""); })) : `<p class="note">${h.esc(this.t("sd_none"))}</p>`}${h.boss() ? `<div class="acl-form">${h.field("xpn", "crl_f_name", this.side === "sea" ? "Kisumu" : "HRYR")}${h.field("xpp", "vf_x_place", "-0.10, 34.74")}${h.field("xpt", "acl_f_note", this.t(this.side === "sea" ? "vf_x_note_sea" : "vf_x_note_air"))}</div><div class="acl-acts">${h.btn("place", "acl_save", "primary")}</div>` : ""}`);
  }
  private one(): PgRoute | undefined { const o = this.P.routes.map((r) => [r.id, r.name] as const); return this.P.routes.find((r) => r.id === this.h.pick("xr", o)); }
  private onRoutes(): PlShow | null {
    const P = this.P, r = this.one(), S = this.sea(); if (!P.places.length) return null;
    return { title: "vf_x_map", rule: "vf_x_press", marks: P.places.map((p) => ({ key: p.name, layer: "own", place: p.name, text: p.name, name: p.name })), ways: r ? [{ pts: P.line(r) }] : [], zones: (S?.areas ?? []).flatMap((a) => (a.zone.shape === "corridor" ? [] : [{ zone: a.zone, layer: "areas" }])), layers: [{ id: "own", name: this.t("vf_x_ports") }, { id: "areas", name: this.t("vfm_areas") }], card: (k) => { const p = P.places.find((x) => x.name === k); return p ? `<p><strong>${this.h.esc(p.name)}</strong>${p.note ? `<br><span class="note">${this.h.esc(p.note)}</span>` : ""}</p>` : ""; } };
  }
  private pastFuel(vessel: string): { distance_m: number; ml: number }[] { const S = this.sea()!; return S.voyages.filter((v) => v.vessel === vessel && v.state === "ended" && v.left !== null && v.ended !== null).flatMap((v) => { const f = S.fuelUsed(vessel, v.left!, v.ended!), d = voSailed(this.h.kept(vessel), v.left!, v.ended!); return f && !f.check && !d.gaps ? [{ distance_m: d.distance_m, ml: f.ml }] : []; }); }
  private routesPage(): string {
    const h = this.h, P = this.P, S = this.sea()!, r = this.one(), boats = S.vessels.map((v) => [v.id, v.name] as const), b = S.vessel(h.pick("xb", boats)), top = h.top("vf_routes", "vf_x_rule_routes"); let one = "";
    if (r && b) {
      const legs = P.legs(r, b.usual_mms, h.now()), all = legs.reduce((n, x) => n + x.distance_m, 0), last = legs.at(-1), hit = P.touches(r, S.areas, 2 * PASS_NM), fuel = P.fuel(all, this.pastFuel(b.id)), hours = last ? Math.round((last.at - h.now()) / 360) / 10 : 0;
      one = h.section(this.t("vf_x_routes"), `<div class="acl-form">${h.select("xr", "tc_x_route", P.routes.map((x) => [x.id, x.name]))}${h.select("xb", "vf_boat", boats)}</div>${h.table(["acl_f_from", "acl_f_to", "vf_t_miles", "vf_x_course", "vf_x_there"], legs.map((l) => [l.from, l.to, String(this.miles(l.distance_m)), `${l.bearing}°`, h.near(l.at)]))}<p><strong>${h.esc(this.t("vf_x_total", { n: this.miles(all), h: hours }))}</strong></p>${hit.length ? `<p>${h.esc(this.t("vf_x_touches", { list: hit.join(", ") }))}</p>` : ""}<p>${h.esc(fuel ? this.t("vf_x_fuel", { a: Math.round(fuel.ml / 1000), b: Math.round(fuel.most_ml / 1000), n: fuel.voyages }) : this.t("vf_x_fuel_few"))}</p><h3>${h.esc(this.t("vf_x_use"))}</h3><div class="acl-form">${h.field("xsk", "vf_skipper", "Rose")}${h.field("xrf", "vf_ref_sea", "V-110")}${h.field("xin", "vf_in_hours", "2")}${h.field("xaw", "vf_away_hours", String(Math.max(1, Math.ceil(hours * 1.5))))}</div><div class="acl-acts">${h.btn("use", "vf_plan_voyage", "primary")}${h.boss() ? h.btn(`drop:${r.id}`, "ex_remove") : ""}</div>`);
    }
    return `${top}${this.routes.html()}${one}${h.boss() ? h.section(this.t("vf_x_new_route"), `<p class="note">${h.esc(this.t("vf_x_press"))}</p><div class="acl-form">${h.field("xrn", "crl_f_name", this.t("vf_x_route_eg"))}${h.field("xrs", "vf_x_stops", "Kisumu, Homa Bay")}</div><div class="acl-acts">${h.btn("route", "acl_save", "primary")}</div>`) : ""}${this.placesPart()}`;
  }

  // ---- areas and notices -------------------------------------------------------------------------------------------------------
  /** Everything this person is told, newest first, without what they switched off. */
  news(): { t: number; who: string; text: string }[] {
    const h = this.h, P = this.P, me = h.who(), out: { t: number; who: string; text: string; what: string }[] = [], S = this.sea(), A = this.air(), week = h.now() - 7 * PASS_D;
    if (S) for (const v of S.voyages) {
      if (!h.boss() && v.skipper !== me) continue; const boat = S.vessel(v.vessel)!.name, end = v.ended ?? h.now(), kept = h.kept(v.vessel).filter((x) => v.left !== null && x.t >= v.left && x.t <= end);
      if (v.left !== null) out.push({ t: v.left, who: boat, text: this.t("vf_has_left"), what: "left_port" });
      for (const c of v.calls) { out.push({ t: c.came, who: boat, text: this.t("gd_x_n_arrives", { area: c.port }), what: "arrived" }); if (c.left !== null) out.push({ t: c.left, who: boat, text: this.t("gd_x_n_leaves", { area: c.port }), what: "left_port" }); }
      for (const m of S.areaMoves(kept)) out.push({ t: m.t, who: boat, text: this.t(m.what === "entered" ? "gd_x_n_arrives" : m.what === "left" ? "gd_x_n_leaves" : "vf_x_stayed", { area: m.area }), what: m.what === "entered" ? "entered" : m.what === "left" ? "left_area" : "stayed" });
      const w = v.state === "under_way" ? S.weather(v.id) : null; if (w?.answer === "return_to_port" && w.made) out.push({ t: w.made, who: boat, text: this.t("vf_n_return"), what: "forecast" });
    }
    if (A) {
      for (const c of A.crafts) { const mine = A.flights.filter((f) => f.craft === c.id && (h.boss() || f.pilot === me)); if (mine.length) for (const s of P.stages(h.kept(c.id)).filter((s) => h.boss() || mine.some((f) => s.t >= f.leave - PASS_H && s.t <= f.deadline + PASS_H))) out.push({ t: s.t, who: c.name, text: this.t(PASS_STAGE[s.what]), what: s.what }); }
      for (const r of P.day(A.flights, h.now(), h.now() + 7 * PASS_D)) for (const x of r.flights) if (x.clash && (h.boss() || x.f.pilot === me)) out.push({ t: h.now(), who: `${A.craft(r.craft)!.name} · ${x.f.ref}`, text: this.t(x.clash === "craft" ? "vf_x_clash_craft" : "vf_x_clash_pilot"), what: "clash" });
    }
    for (const c of S?.certificates ?? A?.certificates ?? []) { const d = Math.round((Date.parse(`${c.ends}T00:00:00Z`) / 1000 - h.now()) / PASS_D); if (d >= 0 && d <= 30 && (h.boss() || c.person === me)) out.push({ t: h.now(), who: c.person, text: `${c.kind}: ${this.t("dv_days_left", { n: d })}`, what: "paper" }); }
    return out.filter((x) => x.t > week && P.wants(me, x.what)).sort((a, b) => b.t - a.t);
  }
  private noticePage(page: string): string {
    const h = this.h, S = this.sea(), side = this.side, top = h.top(page, side === "sea" ? "vf_x_rule_areas" : "vf_x_rule_fields"), news = this.news().slice(0, 20), kinds = (side === "sea" ? VOYAGES : FLIGHTS).plus.notices;
    const told = h.section(this.t("gd_x_news"), news.length ? h.rows(news.map((n) => h.row(`\u2068${n.who}\u2069`, [n.text, h.near(n.t)]))) : `<p class="note">${h.esc(this.t("sd_none"))}</p>`);
    const wants = h.section(this.t("vf_x_notices"), `<p class="note">${h.esc(this.t(side === "sea" ? "vf_x_always_sea" : "vf_x_always_air"))}</p><div class="acl-acts" role="group" aria-label="${h.esc(this.t("vf_x_notices"))}">${kinds.map((k) => `<button class="secondary" data-act="${this.ns}:want:${k}" aria-pressed="${this.P.wants(h.who(), k)}">${h.esc(this.t(PASS_NOTICE[k]))}</button>`).join("")}</div>`);
    const areas = !S ? "" : h.section(this.t("gd_x_areas"), `${S.areas.length ? h.rows(S.areas.map((a) => h.row(`\u2068${a.name}\u2069`, [this.t(a.kind === "own" ? "vf_x_k_own" : a.kind === "protected" ? "vf_x_k_protected" : "vf_x_k_high"), ...(a.stay_s ? [this.t("vf_x_stay_n", { n: Math.round(a.stay_s / PASS_H) })] : [])], h.boss() ? h.btn(`noarea:${a.id}`, "ex_remove", "link") : ""))) : `<p class="note">${h.esc(this.t("sd_none"))}</p>`}${h.boss() ? `<div class="acl-form">${h.field("xan", "crl_f_name", this.t("vf_x_area_eg"))}${h.select("xak", "crl_f_kind", VOYAGES.areas.kinds.map((k) => [k, this.t(k === "own" ? "vf_x_k_own" : k === "protected" ? "vf_x_k_protected" : "vf_x_k_high")] as const).reverse())}${h.field("xap", "vf_x_place", "-0.42, 33.60")}${h.field("xar", "dvm_radius", "5000")}${h.field("xas", "vf_x_stay", "3")}</div><div class="acl-acts">${h.btn("area", "acl_save", "primary")}</div>` : ""}`);
    return `${top}${told}${wants}${areas}${side === "air" ? this.placesPart() : ""}`;
  }

  // ---- past days ---------------------------------------------------------------------------------------------------------------
  private units(): (readonly [string, string])[] { const h = this.h, S = this.sea(), A = this.air(); return S ? S.vessels.filter((v) => h.boss() || S.voyages.some((y) => y.vessel === v.id && y.skipper === h.who())).map((v) => [v.id, v.name] as const) : (A?.crafts ?? []).filter((c) => h.boss() || A!.flights.some((f) => f.craft === c.id && f.pilot === h.who())).map((c) => [c.id, c.name] as const); }
  private days(): (readonly [string, string])[] { return VOYAGES.plus.past_days.map((n) => [String(n), this.t("vf_x_days_n", { n })] as const).reverse(); }
  /** For a skipper or a pilot only what they sailed or flew themselves. */
  private track(): LocKept[] {
    const h = this.h, u = h.pick("xu", this.units()), all = this.P.past(h.kept(u), h.now(), Number(h.pick("xd", this.days()))); if (h.boss()) return all; const me = h.who();
    const mine = this.sea()?.voyages.filter((v: VoVoyage) => v.vessel === u && v.skipper === me && v.left !== null).map((v) => [v.left!, v.ended ?? h.now()] as const) ?? this.air()?.flights.filter((f) => f.craft === u && f.pilot === me && f.off !== null).map((f) => [f.off!, f.down ?? h.now()] as const) ?? []; return all.filter((x) => mine.some(([a, b]) => x.t >= a && x.t <= b));
  }
  private onPast(): PlShow | null {
    const k = this.track(), last = tkLast(k), u = this.units().find(([id]) => id === this.h.pick("xu", this.units())); if (!last || !u) return null;
    return { title: this.side === "sea" ? "of_page_vf_past" : "of_page_vf_pastair", rule: "vf_x_rule_past", marks: [{ key: u[0], at: tkAt(last), layer: "own", place: "", text: u[1], name: `${u[1]}, ${this.h.near(last.t)}` }], ways: tkWays(k), replay: tkReplay(k), zones: (this.sea()?.areas ?? []).flatMap((a) => (a.zone.shape === "corridor" ? [] : [{ zone: a.zone, layer: "areas" }])), card: () => `<p><strong>${this.h.esc(u[1])}</strong> · ${this.h.esc(this.h.near(last.t))}</p>` };
  }
  private pastPage(page: string): string {
    const h = this.h, U = this.units(), top = h.top(page, "vf_x_rule_past"); if (!U.length) return `${top}<p class="note">${h.esc(this.t("sd_none"))}</p>`; const k = this.track(), from = h.now() - Number(h.pick("xd", this.days())) * PASS_D, u = h.pick("xu", U), s = k.length > 1 ? voSailed(k, k[0]!.t, k.at(-1)!.t) : null, S = this.sea(), A = this.air();
    const trips = S ? S.voyages.filter((v) => v.vessel === u && v.left !== null && (v.ended ?? h.now()) > from && (h.boss() || v.skipper === h.who())).map((v) => [v.ref, h.near(v.left!), v.ended ? h.near(v.ended) : "–"]) : (A?.flights ?? []).filter((f) => f.craft === u && f.off !== null && (f.down ?? h.now()) > from && (h.boss() || f.pilot === h.who())).map((f) => [f.ref, h.near(f.off!), f.down ? h.near(f.down) : "–"]);
    return `${top}${h.section(this.t(this.side === "sea" ? "vf_boat" : "vf_craft"), `<div class="acl-form">${h.select("xu", this.side === "sea" ? "vf_boat" : "vf_craft", U)}${h.select("xd", "vf_x_days", this.days())}</div>${s ? `<p><strong>${h.esc(this.t("vf_x_sailed", { n: this.miles(s.distance_m) }))}</strong>${s.gaps ? ` · ${h.esc(this.t("vf_x_gaps", { n: s.gaps }))}` : ""}</p>` : `<p class="note">${h.esc(this.t("vf_x_no_track"))}</p>`}`)}${this.past.html()}${trips.length ? h.section(this.t(this.side === "sea" ? "of_page_vf_voyages" : "of_page_vf_flights"), h.table([this.side === "sea" ? "vf_voyage" : "vf_flight", "vf_x_left_at", "vf_x_came_at"], trips)) : ""}`;
  }

  // ---- a day of flights --------------------------------------------------------------------------------------------------------
  private dayPage(): string {
    const h = this.h, A = this.air()!, top = h.top("vf_day", "vf_x_rule_day"), a = h.dayStart(h.now()) + this.day * PASS_D, b = a + PASS_D, seen = (f: AvFlight): boolean => h.boss() || f.pilot === h.who(), rows = this.P.day(A.flights, a, b).map((r) => ({ ...r, flights: r.flights.filter((x) => seen(x.f)) })).filter((r) => r.flights.length);
    const pct = (t: number): number => Math.round((Math.max(0, Math.min(PASS_D, t - a)) * 1000) / PASS_D) / 10, two = (f: AvFlight): string => `${h.when(f.off ?? f.leave).slice(11)}–${h.when(f.down ?? f.deadline).slice(11)}`;
    const bars = rows.map((r) => `<div class="vf-lane"><strong><bdi>${h.esc(A.craft(r.craft)!.name)}</bdi></strong><div class="vf-bars" dir="ltr" aria-hidden="true">${[6, 12, 18].map((n) => `<s style="--at:${n / 24}"></s>`).join("")}${r.flights.map((x) => { const p = pct(x.f.off ?? x.f.leave), w = Math.max(1, pct(x.f.down ?? x.f.deadline) - p); return `<i class="${x.clash ? "bad" : x.f.state === "planned" ? "" : "done"}" style="--at:${p / 100};--long:${w / 100}"></i>`; }).join("")}</div>${h.rows(r.flights.map((x) => h.row(`\u2068${x.f.ref}\u2069 · \u2066${two(x.f)}\u2069`, [this.t("vf_way", { a: x.f.from, b: x.f.to }), ...(x.clash ? [this.t(x.clash === "craft" ? "vf_x_clash_craft" : "vf_x_clash_pilot")] : [])], x.clash ? `<span class="vf-bad">${h.esc(this.t("vf_x_w_clash"))}</span>` : "")))}</div>`).join("");
    const board = h.section(h.when(a).slice(0, 10), `<div class="acl-acts">${h.btn("day:-1", "vf_x_prev")}${h.btn("day:0", "dp_today")}${h.btn("day:1", "vf_x_next")}</div>${bars || `<p class="note">${h.esc(this.t("sd_none"))}</p>`}`), free = A.flights.filter((f) => f.state === "planned"); if (!h.boss() || !free.length) return `${top}${board}`;
    const mv = this.plan ? this.P.moved(A.flights, this.plan.flight, this.plan.by_s) : [], list = mv.length ? `${h.rows(mv.map((m) => { const f = A.flight(m.flight)!; return h.row(`\u2068${A.craft(f.craft)!.name} · ${f.ref}\u2069`, [`\u2066${h.near(m.was)} → ${h.near(m.leave)}\u2069`, ...(m.why === "chosen" ? [] : [this.t(m.why === "craft" ? "vf_x_clash_craft" : "vf_x_clash_pilot")])]); }))}<div class="acl-acts">${h.btn("move", "vf_x_move_all", "primary")}</div>` : "";
    return `${top}${board}${h.section(this.t("vf_x_move"), `<div class="acl-form">${h.select("xf", "vf_flight", free.map((f) => [f.id, `${A.craft(f.craft)!.name} · ${f.ref}`]))}${h.field("xby", "vf_x_by", "60")}</div><div class="acl-acts">${h.btn("what", "vf_x_what")}</div>${list}`)}${h.section(this.t("vf_x_turn"), `<p>${h.esc(this.t("vf_x_turn_n", { n: Math.round(this.P.turn_s / 60) }))}</p><div class="acl-form">${h.field("xtu", "vf_x_minutes", "30")}</div><div class="acl-acts">${h.btn("turn", "acl_save")}</div>`)}`;
  }

  /** Its own presses; null when the press belongs to another part of the page. */
  act(p: readonly string[]): boolean {
    const h = this.h, f = h.f, P = this.P, by = h.who(), [k = "", v = ""] = p, full = `${this.ns}:${p.join(":")}`, clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; }, said = (r: PvRes): boolean => h.said(r, PASS_WHY), int = (s = ""): number => (/^-?\d{1,6}$/.test(s.trim()) ? Number(s) : NaN);
    if (k === "pr" && this.routes.act(full, by)) { const n = this.routes.chosen, l = passList(f["xrs"]); if (n && h.boss() && l.at(-1) !== n) f["xrs"] = [...l, n].join(", "); return true; }
    if (k === "pp" && this.past.act(full, by)) { h.looked(h.pick("xu", this.units())); return true; }
    const S = this.sea(), A = this.air();
    if (k === "place") { if (said(P.place(by, f["xpn"] ?? "", h.place(f["xpp"] ?? ""), f["xpt"] ?? ""))) clear("xpn", "xpp", "xpt"); }
    else if (k === "unplace") { const x = P.places[Number(v)]; if (x) said(P.unplace(by, x.name)); }
    else if (k === "route") { const r = P.route(by, f["xrn"] ?? "", passList(f["xrs"])); if (said(r)) { f["xr"] = r.id!; clear("xrn", "xrs"); } }
    else if (k === "drop") said(P.drop(by, v));
    else if (k === "use" && S) {
      const r = this.one(), x = int(f["xin"]), y = int(f["xaw"]), name = (f["xsk"] ?? "").trim(), b = h.pick("xb", S.vessels.map((q) => [q.id, q.name] as const));
      if (r && said(!(x >= 0 && x < 1000) || !(y > 0 && y < 1000) ? { ok: false, why: "hours" } : !name ? { ok: false, why: "no_skipper" } : S.plan({ vessel: b, ref: f["xrf"] ?? "", skipper: h.boss() ? h.person(name) : name, line: P.line(r), width_m: 2 * PASS_NM, leave: h.now() + x * PASS_H, deadline: h.now() + (x + y) * PASS_H, by }))) clear("xsk", "xrf", "xin", "xaw");
    }
    else if (k === "area" && S) {
      const at = h.place(f["xap"] ?? ""), r = int(f["xar"]), s = (f["xas"] ?? "").trim() ? int(f["xas"]) : 0, kinds = VOYAGES.areas.kinds.map((x) => [x, ""] as const).reverse();
      if (said(!at || !(r > 0) ? { ok: false, why: "area_broken" } : !(s >= 0 && s <= VOYAGES.plus.stay_h_max) ? { ok: false, why: "hours" } : S.addArea({ name: f["xan"] ?? "", kind: h.pick("xak", kinds) as VoAreaKind, zone: { shape: "circle", lat: at[0], lon: at[1], radius_m: r }, ...(s ? { stay_s: s * PASS_H } : {}), source: by, by }))) clear("xan", "xap", "xar", "xas");
    }
    else if (k === "noarea" && S) said(S.dropArea(v, by));
    else if (k === "want") P.want(by, v as PgNotice);
    else if (k === "day") { this.day = v === "0" ? 0 : this.day + Number(v); this.plan = null; }
    else if (k === "what" && A) { const m = int(f["xby"]), id = h.pick("xf", A.flights.filter((x) => x.state === "planned").map((x) => [x.id, ""] as const)); this.plan = null; if (!m || Math.abs(m) * 60 > FLIGHTS.plus.shift_max_s) said({ ok: false, why: "times" }); else this.plan = { flight: id, by_s: m * 60 }; }
    else if (k === "move" && A && this.plan) { if (said(A.retime(P.moved(A.flights, this.plan.flight, this.plan.by_s), by))) { this.plan = null; clear("xby"); } }
    else if (k === "turn") { if (said(P.setTurn(by, int(f["xtu"]) * 60))) clear("xtu"); }
    else return false;
    return true;
  }
  input(k: string, v: string): boolean { return this.routes.input(`${this.ns}:${k}`, v) || this.past.input(`${this.ns}:${k}`, v); }
  /** Whether a choice needs the page drawn again. */
  static redraws(k: string): boolean { return ["f:xr", "f:xb", "f:xu", "f:xd"].includes(k); }
}
