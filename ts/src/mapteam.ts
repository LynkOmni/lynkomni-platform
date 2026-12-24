/** The organisation's side of LynkMap (MAP): its team, its areas with their delivery prices, a day of stops for several vans, where its
 *  customers are and who can be reached in time, its files and every change. All rules are the engine's (maplive, mapwork, mapnet); this
 *  only draws them. A person is on the map only after agreeing and only on shift. Nothing from a file joins before a person has looked. */
import { mpOpen } from "./maplive.js";
import type { LiveMap, MpArea, MpRole, MpSpot } from "./maplive.js";
import type { MpOver, MpPin } from "./mapdraw.js";
import { MAP_REG } from "./map.generated.js";
import { mpBearing } from "./mapgeo.js";
import { mpIn, mpOut, mpPlan } from "./mapwork.js";
import type { MpDay, MpFileKind, MpRow, MpStop, MpVan } from "./mapwork.js";
import { mlNear } from "./mapplace.js";
import type { MlRoads } from "./mapplace.js";
import { locDistanceM } from "./location.js";
import { uploadHtml } from "./placeholder.js";
import type { LocPlace } from "./location.js";

export const MT_PAGES = ["team", "areas", "day", "sales", "files", "shop", "changes", "visit"] as const;
type Page = (typeof MT_PAGES)[number]; type Tx = (k: string, v?: Record<string, string | number>) => string;
export interface MtHost {
  t: Tx; esc: (s: string) => string; locale: () => string; now: () => number; money: (at: LocPlace) => string; live: LiveMap; city: () => MlRoads; km: (m: number) => string; long: (s: number) => string; clock: (p: LocPlace, t: number) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean; id?: string }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string; typed: Record<string, string>; warn: () => string; show: (pts: readonly LocPlace[]) => void; offset: (p: LocPlace) => number; read: (text: string) => { m: number | null; s: number | null; numbers: number[]; at: LocPlace | null; name: string };
}
const MT_ROLES: readonly MpRole[] = ["manager", "accountant", "staff", "driver", "viewer"], MT_KINDS: readonly MpArea["kind"][] = ["delivery", "sales", "field", "site", "no_go"], MT_MINUTES = [5, 10, 15] as const, MT_CELL = 4_000, SHOP = "Safi Shop";

/** A price a person typed, in whole smallest units of its currency; null when it is not a plain amount. Never a guess. */
export function mtAmount(text: string, currency: string): number | null {
  if (!/^[A-Z]{3}$/.test(currency)) return null; const d = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2, m = /^(\d{1,9})(?:[.,](\d+))?$/.exec(text.normalize("NFKC").trim()); if (!m || (m[2]?.length ?? 0) > d) return null; return Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || 0);
}
/** Squares with how many of the places are in each. Every place is counted once. */
export function mtHeat(at: readonly LocPlace[], cell = MT_CELL): { pts: LocPlace[]; n: number }[] { const g = new Map<string, { a: number; b: number; n: number }>(); for (const p of at) { const a = Math.floor(p[0] / cell), b = Math.floor(p[1] / cell), k = `${a},${b}`, x = g.get(k); if (x) x.n++; else g.set(k, { a, b, n: 1 }); } return [...g.values()].map((x) => ({ n: x.n, pts: [[x.a * cell, x.b * cell], [x.a * cell, (x.b + 1) * cell], [(x.a + 1) * cell, (x.b + 1) * cell], [(x.a + 1) * cell, x.b * cell]] })); }
/** The outline of what can be reached: in each of 24 directions the farthest crossing that was reached. */
export function mtOutline(from: LocPlace, reached: readonly LocPlace[]): LocPlace[] { const far = new Map<number, { p: LocPlace; m: number }>(); for (const p of reached) { const m = locDistanceM(from, p); if (m < 20) continue; const k = Math.floor(mpBearing(from, p) / 15), x = far.get(k); if (!x || m > x.m) far.set(k, { p, m }); } return [...far.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1].p); }

export class MapTeam {
  page: Page | "" = ""; private drawing: LocPlace[] | null = null; private door = false; private said = ""; private vans = 2; private days: { days: MpDay[]; left_out: string[] } | null = null; private stops: (MpStop & { p: LocPlace })[] = []; private from: LocPlace; private minutes: number = 10; private report: { rows: MpRow[]; bad: { row: number; why: "place" | "name" }[] } | null = null; private kind: MpFileKind = "csv"; private day0 = 0;
  private who = [{ id: "Grace", on: true, agreed: true, at: [-1_286_000, 36_826_000] as LocPlace }, { id: "Eric", on: true, agreed: true, at: [-1_273_000, 36_812_000] as LocPlace }, { id: "Aline", on: false, agreed: true, at: null }, { id: "Paul", on: true, agreed: false, at: null }]; private customers: LocPlace[] = [];
  constructor(private h: MtHost, private known: readonly { name: string; at: LocPlace }[]) { this.from = known[2]?.at ?? [0, 0]; for (const [id, r] of [["Grace", "manager"], ["Eric", "driver"], ["Aline", "driver"], ["Paul", "staff"]] as const) h.live.addPerson(id, r, "me"); }
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v)); private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private cash(minor: number, c: string): string { const f = new Intl.NumberFormat(this.h.locale(), { style: "currency", currency: c }), d = f.resolvedOptions().maximumFractionDigits ?? 2; return f.format(minor / 10 ** d); }

  menu(): string { return `<h2>${this.X("mp_k_work")}</h2><div class="mp-row">${MT_PAGES.filter((p) => p !== "visit").map((p) => this.h.btn(`w-page:${p}`, this.h.t(`mp_k_${p}`))).join("")}</div>`; }
  /** What a customer sees at shop.lynkomni.com/{username}/map: the places the business shows, whether they are open by their own clock, and
   *  what delivery costs at a door. Never staff, vans, customers, hidden places or who changed what. */
  private visitHtml(): string {
    const now = this.h.now(), row = (p: MpSpot): string => { const open = mpOpen(p.hours, now, this.h.offset(p.at)); return `<div class="mp-line"><span><b>${this.h.esc(p.name)}</b><small>${[p.landmark, open === null ? "" : this.h.t(open ? "mp_v_open" : "mp_v_closed")].filter(Boolean).map((x) => this.h.esc(x!)).join(" · ")}</small></span>${this.h.btn(`goto:${p.id}`, this.h.t("mp_go_here"))}</div>`; };
    return `<h2>${this.h.esc(SHOP)}</h2>${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${this.h.live.areas.some((a) => a.kind === "delivery") ? `<p>${this.X("mp_v_door")}</p>` : ""}${this.h.live.places.filter((p) => p.public).map(row).join("")}<div class="mp-row">${this.h.btn("w-page:shop", this.h.t("mp_v_back"))}</div>`;
  }
  private shopHtml(): string { return `<p class="mp-sub">${this.X("mp_k_shop_s")}</p>${this.h.live.places.map((p) => `<div class="mp-line"><span><b>${this.h.esc(p.name)}</b><small>${this.X(p.public ? "mp_v_shown" : "mp_v_hidden")}</small></span>${this.h.btn(`w-public:${p.id}`, this.h.t(p.public ? "mp_v_hide" : "mp_v_show"))}</div>`).join("")}<div class="mp-row">${this.h.btn("w-page:visit", this.h.t("mp_k_visit"), { main: true })}</div>`; }
  /** The answer at a customer's door. */
  door_at(p: LocPlace): void { const d = this.h.live.deliverTo(p, this.h.money(p)); this.asked_at = p; this.said = d.ok ? this.h.t("mp_k_costs", { name: d.name, price: this.cash(d.minor, d.currency) }) : this.h.t(d.why === "no_go" || this.page === "visit" ? "mp_k_kind_no_go" : "mp_k_outside"); }
  private asked_at: LocPlace | null = null;
  html(): string {
    if (this.page === "visit") return this.visitHtml();
    const said = this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : "", body = this.page === "team" ? this.teamHtml() : this.page === "areas" ? this.areasHtml() : this.page === "day" ? this.dayHtml() : this.page === "sales" ? this.salesHtml() : this.page === "files" ? this.filesHtml() : this.page === "shop" ? this.shopHtml() : this.changesHtml();
    return `<h2>${this.X(`mp_k_${this.page}`)}</h2>${said}${body}<div class="mp-row">${this.h.btn("w-page:", this.h.t("mp_all"))}</div>`;
  }
  private teamHtml(): string {
    const L = this.h.live, max = MAP_REG.plans[L.tier].people; return `<p class="mp-sub">${this.X("mp_k_team_s")}</p>${L.people.filter((p) => p.id !== "me").map((p) => { const w = this.who.find((x) => x.id === p.id); return `<div class="mp-line"><span><b>${this.h.esc(p.id)}</b><small>${this.X(`mp_k_role_${p.role}`)}</small></span><span class="mp-sub">${this.X(!w?.agreed ? "mp_k_no" : w.on ? "mp_k_on" : "mp_k_off")}</span></div>`; }).join("")}<p class="mp-sub">${this.X("mp_k_people", { n: this.num(L.people.length), max: this.num(max) })}</p><details id="mpPerson"><summary>${this.X("mp_k_add_person")}</summary>${this.h.field("w-person", this.h.t("mp_name"), "Diane")}${this.h.select("w-role", this.h.t("mp_k_role"), MT_ROLES.map((r) => [r, this.h.t(`mp_k_role_${r}`)] as const), this.h.typed["w-role"] ?? "staff")}<div class="mp-row">${this.h.btn("w-person", this.h.t("mp_k_add_person"), { main: true })}</div></details>`;
  }
  private areasHtml(): string {
    const L = this.h.live, D = this.drawing, c = this.h.money(D?.[0] ?? this.known[0]!.at), kind = (this.h.typed["w-kind"] ?? "delivery") as MpArea["kind"];
    if (D) return `${this.drafted ? "" : `<p class="mp-sub">${this.X("mp_k_draw_s")}</p>`}${this.h.field("w-area", this.h.t("mp_name"), "Westlands")}${this.h.select("w-kind", this.h.t("mp_k_kind"), MT_KINDS.map((k) => [k, this.h.t(`mp_k_kind_${k}`)] as const), kind)}${kind === "delivery" ? this.h.field("w-price", this.h.t("mp_k_price", { currency: c }), "500") : ""}<div class="mp-row">${this.h.btn("w-save", this.h.t("mp_k_save_area"), { main: true })}${D.length && !this.drafted ? this.h.btn("w-undo", this.h.t("mp_k_undo")) : ""}${this.h.btn("w-cancel", this.h.t("mp_k_cancel"))}</div>`;
    return `<div class="mp-row">${this.h.btn("w-draw", this.h.t("mp_k_draw"), { main: true })}${this.h.btn("w-door", this.h.t("mp_k_door"), { on: this.door })}</div>${this.door ? `<p class="mp-sub">${this.X("mp_k_door_s")}</p>` : ""}${L.areas.length ? L.areas.map((a) => `<div class="mp-line"><span><b>${this.h.esc(a.name)}</b><small>${this.X(`mp_k_kind_${a.kind}`)}${a.price ? ` · ${this.h.esc(this.cash(a.price.minor, a.price.currency))}` : ""} · ${this.h.esc(new Intl.NumberFormat(this.h.locale(), { maximumFractionDigits: 1 }).format(Math.round(a.m2 / 100_000) / 10))} km²</small></span>${this.h.btn(`w-remove:${a.id}`, this.h.t("mp_k_remove"))}</div>`).join("") : `<p class="mp-sub">${this.X("mp_k_none")}</p>`}<details id="mpDraft"><summary>${this.X("mp_draft")}</summary>${this.h.field("w-draft", this.h.t("mp_ask_yours"), this.h.t("mp_draft_hint"))}<div class="mp-row">${this.h.btn("w-drafted", this.h.t("mp_draft_go"), { main: true })}</div></details>`;
  }
  /** Sample stops with the hours each was promised; with one van some do not fit, and the page says which. */
  /** LynkAssist's draft (catalog/assist.v1.json map_area_draft): the outline the words ask for, on the map as a drawing; only the person saves it. */
  private draft(text: string): void {
    const d = this.h.read(text), far = d.m !== null && d.m >= 100 && d.m <= 100_000; let pts: LocPlace[] = [];
    if (d.at && far) { const [la, lo] = d.at, wide = Math.max(0.01, Math.cos((la * Math.PI) / 180e6)); pts = Array.from({ length: 24 }, (_, i): LocPlace => { const a = (i * Math.PI) / 12; return [Math.round(la + (Math.cos(a) * d.m! * 1e6) / 111_195), Math.round(lo + (Math.sin(a) * d.m! * 1e6) / (111_195 * wide))]; }); }
    else if (d.at && d.s !== null && d.s >= 60 && d.s <= 7200) { const R = this.h.city(), n = mlNear(R, d.at); if (n.m < 2_000) pts = mtOutline(R.net.nodes.get(n.node)!.at, [...R.net.reach(n.node, "motorbike", d.s).keys()].map((x) => R.net.nodes.get(x)!.at)); }
    if (pts.length < 3) { this.said = this.h.t("mp_draft_none"); return; }
    this.drawing = pts; this.drafted = true; const T = this.h.typed; T["w-area"] = d.name; T["w-kind"] = "delivery"; if (d.numbers[0] !== undefined) T["w-price"] = String(d.numbers[0]); else delete T["w-price"]; delete T["w-draft"]; this.said = this.h.t("mp_draft_ok"); this.h.show(pts);
  }
  private drafted = false;
  private samples(): void {
    if (this.stops.length) return; const R = this.h.city(), now = this.h.now(); this.day0 = now - (now % 3600) + 3600; const at: readonly (readonly [number, number, number, number])[] = [[-1_270_000, 36_806_000, 0, 9], [-1_281_000, 36_845_000, 0, 9], [-1_291_000, 36_822_000, 1, 3], [-1_300_000, 36_810_000, 0, 2], [-1_276_000, 36_824_000, 2, 5], [-1_268_000, 36_815_000, 0, 9], [-1_289_000, 36_853_000, 1, 4], [-1_305_000, 36_828_000, 0, 9], [-1_266_000, 36_826_000, 3, 6]];
    this.stops = at.map(([la, lo, a, b], i) => { const n = mlNear(R, [la, lo]).node; return { id: String(i + 1), at: n, p: R.net.nodes.get(n)!.at, from: this.day0 + a * 3600, to: this.day0 + b * 3600, stay_s: 600, load: 1 + (i % 3) }; });
    let k = 7; const ids = [...R.net.nodes.values()], hot: readonly LocPlace[] = [[-1_283_000, 36_822_000], [-1_268_000, 36_808_000], [-1_279_000, 36_847_000]]; for (let i = 0; i < 160; i++) { k = (k * 48_271) % 2_147_483_647; const h = hot[i % 4 === 3 ? 0 : i % 3]!, spread = i % 5 === 0 ? 45_000 : 9_000, x: LocPlace = [h[0] + (k % spread) - spread / 2, h[1] + (Math.floor(k / spread) % spread) - spread / 2], p = ids[mlNear(R, x).node]; if (p) this.customers.push(p.at); }
  }
  private plan(): void {
    const R = this.h.city(), depot = mlNear(R, this.known[0]!.at).node, t = this.day0, vans: MpVan[] = Array.from({ length: this.vans }, (_, i) => ({ id: String(i + 1), start: depot, end: depot, room: 10, from: t, to: t + 6 * 3600 }));
    this.days = mpPlan(vans, this.stops, (a, b) => { const r = R.net.route({ from: a, to: b, mode: "truck", at: t, news: this.h.live.news() }); return r.ok ? { m: r.m, s: r.s } : null; }); this.h.show(this.stops.map((s) => s.p));
  }
  private dayHtml(): string {
    const P = this.days, at = (id: string): MpStop & { p: LocPlace } => this.stops.find((s) => s.id === id)!, T = (s: number): string => this.h.clock(this.from, s);
    return `<p class="mp-sub">${this.X("mp_k_day_s")}</p><label>${this.X("mp_k_vans")}</label><div class="mp-row">${[1, 2, 3].map((n) => this.h.btn(`w-vans:${n}`, this.num(n), { on: n === this.vans })).join("")}</div>${P ? `${P.days.map((d) => `<h3>${this.X("mp_k_van", { n: this.num(Number(d.van)) })}</h3><p class="mp-sub">${this.X("mp_k_day_sum", { km: this.h.km(d.m), time: T(d.back) })}</p><ol class="mp-steps" data-order="fixed" data-why="steps">${d.stops.map((s) => { const x = at(s.id); return `<li><span>${this.X("mp_k_stop", { n: this.num(Number(s.id)) })}<small>${this.X("mp_k_promised", { a: T(x.from!), b: T(x.to!) })}</small></span><b>${this.h.esc(T(s.start))}</b></li>`; }).join("")}</ol>`).join("")}${P.left_out.length ? `<h3>${this.X("mp_k_left")}</h3><p>${this.h.esc(new Intl.ListFormat(this.h.locale(), { type: "unit" }).format(P.left_out.map((x) => this.h.t("mp_k_stop", { n: this.num(Number(x)) }))))}</p>` : ""}` : ""}`;
  }
  private reached(): { shape: LocPlace[]; n: number } { const R = this.h.city(), from = mlNear(R, this.from).node, r = R.net.reach(from, "car", this.minutes * 60), at = [...r.keys()].map((n) => R.net.nodes.get(n)!.at), in_time = new Set(at.map((p) => `${p[0]},${p[1]}`)); return { shape: mtOutline(R.net.nodes.get(from)!.at, at), n: this.customers.filter((p) => in_time.has(`${p[0]},${p[1]}`)).length }; }
  private salesHtml(): string { return `<p class="mp-sub">${this.X("mp_k_heat_s")}</p><div class="mp-row">${MT_MINUTES.map((n) => this.h.btn(`w-min:${n}`, this.h.long(n * 60), { on: n === this.minutes })).join("")}</div><p role="status"><b>${this.X("mp_k_reached", { n: this.num(this.reached().n), all: this.num(this.customers.length), time: this.h.long(this.minutes * 60) })}</b></p><p class="mp-sub">${this.X("mp_k_reach_s")}</p>`; }
  private filesHtml(): string {
    const R = this.report, n = this.h.live.places.length; return `${n ? `<h3>${this.X("mp_k_out")}</h3><div class="mp-row">${MAP_REG.files.out.map((k) => this.h.btn(`w-out:${k}`, k.toUpperCase())).join("")}</div>` : ""}<h3>${this.X("mp_k_in")}</h3><label class="mp-file"><span>${this.X("mp_k_choose")}</span><input type="file" id="mp-w-file" data-map-file accept=".csv,.kml,.gpx,.geojson,.json"></label>${this.doc ? uploadHtml(this.doc, 100, "queued", (x) => this.h.t(x)) : ""}<label for="mp-w-text">${this.X("mp_k_paste")}</label><textarea id="mp-w-text" class="mp-inp mp-area" data-in="map:w-text" data-draft="map:list" placeholder="name,latitude,longitude">${this.h.esc(this.h.typed["w-text"] ?? "")}</textarea><div class="mp-row">${this.h.btn("w-look", this.h.t("mp_k_look"), { main: !R })}${this.h.btn("w-sample", this.h.t("mp_k_sample"))}</div>${R ? `<p><b>${this.X("mp_k_found", { n: this.num(R.rows.length), bad: this.num(R.bad.length) })}</b></p>${R.bad.slice(0, 10).map((b) => `<p class="mp-sub">${this.X(b.why === "place" ? "mp_k_row_place" : "mp_k_row_name", { n: this.num(b.row) })}</p>`).join("")}${R.rows.length ? `<div class="mp-row">${this.h.btn("w-bring", this.h.t("mp_k_bring"), { main: true })}</div>` : ""}` : ""}`;
  }
  private changesHtml(): string { const L = this.h.live, f = new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium", timeStyle: "short" }); return `<ol class="mp-steps" data-order="fixed" data-why="time_size">${[...L.log].reverse().slice(0, 30).map((x) => `<li><span>${this.h.esc(this.nameOf(x.what))}<small>${this.X(x.did.endsWith("_added") ? "mp_k_did_add" : x.did.endsWith("_removed") ? "mp_k_did_remove" : "mp_k_did_other")} · ${x.by === "me" ? this.X("mp_o_person") : this.h.esc(x.by)}</small></span><b>${this.h.esc(f.format(new Date(x.t * 1000)))}</b></li>`).join("")}</ol>`; }
  private readonly gone = new Map<string, string>();
  private nameOf(id: string): string { return this.h.live.areas.find((a) => a.id === id)?.name ?? this.h.live.place(id)?.name ?? this.gone.get(id) ?? id; }

  // ---- on the map
  areas(): NonNullable<MpOver["areas"]> {
    if (this.page === "sales") { const R = this.reached(); return [...mtHeat(this.customers).flatMap((c) => Array.from({ length: Math.min(5, c.n) }, () => ({ pts: c.pts, colour: this.h.warn() }))), ...(R.shape.length > 2 ? [{ pts: R.shape }] : [])]; }
    if (this.page === "visit" || this.page === "shop") return this.h.live.areas.filter((a) => a.kind === "delivery").map((a) => ({ pts: a.points })); if (this.page !== "areas") return []; return [...this.h.live.areas.map((a) => ({ pts: a.points, ...(a.kind === "no_go" ? { colour: this.h.warn() } : {}) })), ...(this.drawing && this.drawing.length > 2 ? [{ pts: this.drawing }] : [])];
  }
  lines(): Partial<MpOver> { if (this.page !== "day" || !this.days) return {}; const R = this.h.city(), depot = mlNear(R, this.known[0]!.at).node, line = (d: MpDay | undefined): LocPlace[] => { if (!d) return []; const n = [depot, ...d.stops.map((s) => this.stops.find((x) => x.id === s.id)!.at), depot], out: LocPlace[] = []; for (let i = 1; i < n.length; i++) { const r = R.net.route({ from: n[i - 1]!, to: n[i]!, mode: "truck", at: this.day0 }); if (r.ok) for (const l of r.legs) out.push(...R.net.line(l)); } return out; }, k = `${this.vans}`; if (this.drawn.k !== k) this.drawn = { k, a: line(this.days.days[0]), b: line(this.days.days[1]) }; return { ...(this.drawn.a.length ? { route: this.drawn.a } : {}), ...(this.drawn.b.length ? { trail: this.drawn.b } : {}) }; }
  private drawn: { k: string; a: LocPlace[]; b: LocPlace[] } = { k: "", a: [], b: [] };
  pins(): MpPin[] {
    if (this.page === "visit" || this.page === "shop") return [...this.h.live.places.filter((p) => p.public).map((p) => ({ id: p.id, at: p.at, name: p.name })), ...(this.asked_at && this.page === "visit" ? [{ id: "door", at: this.asked_at, chosen: true }] : [])];
    if (this.page === "team") return this.who.filter((w) => w.on && w.agreed && w.at && this.h.live.people.some((p) => p.id === w.id)).map((w) => ({ id: w.id, at: w.at!, name: w.id, chosen: true }));
    if (this.page === "areas") return (this.drafted ? [] : this.drawing ?? []).map((p, i) => ({ id: `c${i}`, at: p, n: 2, name: this.num(i + 1) })); if (this.page === "day") return this.stops.map((s) => ({ id: s.id, at: s.p, n: 2, name: this.num(Number(s.id)) })); return this.page === "sales" ? [{ id: "from", at: this.from, chosen: true }] : this.page === "files" ? this.h.live.places.map((p) => ({ id: p.id, at: p.at, name: p.name })) : [];
  }
  /** A tap on the map while one of these pages is open; false when it means nothing there. */
  tap(p: LocPlace): boolean {
    if (this.page === "areas" && this.drawing && this.drafted) return false; if (this.page === "areas" && this.drawing) { if (this.drawing.length < MAP_REG.areas.points[1]!) this.drawing.push(p); this.said = ""; return true; }
    if (this.page === "visit" || (this.page === "areas" && this.door)) { this.door_at(p); return true; }
    if (this.page === "sales") { this.from = p; return true; } return false;
  }
  act(k: string, v: string): void {
    const L = this.h.live, T = this.h.typed, t = this.h.t; if (k !== "page") this.said = "";
    if (k === "public") { const p = L.place(v); if (p) L.change(v, { public: !p.public }, "me", p.v); } else if (k === "page") { this.page = (MT_PAGES as readonly string[]).includes(v) ? (v as Page) : ""; this.said = ""; this.drawing = null; this.door = false; this.report = null; if (this.page) { this.samples(); if (["areas", "shop", "visit"].includes(this.page) && !L.areas.length) this.first(); if (this.page === "shop" || this.page === "visit") this.stores(); this.asked_at = null; if (this.page === "day") this.plan(); else this.h.show(this.page === "sales" ? this.customers : this.page === "shop" || this.page === "visit" ? L.places.filter((p) => p.public).map((p) => p.at) : [...this.known.map((x) => x.at)]); } }
    else if (k === "person") { const name = (T["w-person"] ?? "").trim(), r = name ? L.addPerson(name, (T["w-role"] ?? "staff") as MpRole, "me") : { ok: false, why: "name" }; this.said = r.ok ? t("mp_k_did_add") : t(r.why === "plan_people" ? "mp_k_full" : r.why === "already_there" ? "mp_k_there" : "mp_k_e_person"); if (r.ok) delete T["w-person"]; }
    else if (k === "drafted") this.draft(T["w-draft"] ?? ""); else if (k === "draw") { this.drafted = false; this.drawing = []; this.door = false; } else if (k === "cancel") this.drawing = null; else if (k === "undo") this.drawing?.pop(); else if (k === "door") { this.door = !this.door; }
    else if (k === "save" && this.drawing) { const kind = (T["w-kind"] ?? "delivery") as MpArea["kind"], c = this.h.money(this.drawing[0] ?? this.known[0]!.at), minor = kind === "delivery" ? mtAmount(T["w-price"] ?? "", c) : null; if (kind === "delivery" && minor === null) { this.said = t("mp_k_e_price"); return; } const r = L.addArea({ name: T["w-area"] ?? "", kind, points: this.drawing, ...(minor === null ? {} : { price: { minor, currency: c } }), by: "me" }); this.said = t(r.ok ? "mp_k_saved_area" : r.why === "name" ? "mp_k_e_person" : r.why === "price" ? "mp_k_e_price" : r.why === "plan_areas" ? "mp_k_full" : "mp_k_e_corners"); if (r.ok) { this.drawing = null; delete T["w-area"]; delete T["w-price"]; } }
    else if (k === "remove") { this.gone.set(v, this.nameOf(v)); L.removeArea(v, "me"); } else if (k === "vans") { this.vans = Number(v); this.plan(); } else if (k === "min") this.minutes = Number(v);
    else if (k === "out") this.give(v as MpFileKind); else if (k === "sample") { T["w-text"] = 'name,latitude,longitude,note\nDepot,-1.2990,36.8160,Gate 2\n,-1.2700,36.8100,\nShop,-1.2841,96.8219x,\nClinic,-1.2750,36.8450,Blue door'; this.kind = "csv"; this.look(); } else if (k === "look") this.look();
    else if (k === "bring" && this.report) { let n = 0; for (const r of this.report.rows) if (L.add({ kind: "other", name: r.name, at: r.at, note: r.note, by: "me" }).ok) n++; this.report = null; this.doc = ""; delete T["w-text"]; this.said = t("mp_k_brought", { n: this.num(n) }); this.h.show(L.places.map((p) => p.at)); }
  }
  input(k: string, _v: string): boolean { if (k === "text") this.report = null; return k === "kind"; }
  /** A file the person chose: its kind comes from what is inside, never from its name. */
  file(text: string, name: string): void { this.doc = name; this.h.typed["w-text"] = text; this.look(); }
  private look(): void { const x = (this.h.typed["w-text"] ?? "").trim(); this.kind = x.startsWith("{") ? "geojson" : /<gpx[\s>]/i.test(x) ? "gpx" : /<kml[\s>]/i.test(x) ? "kml" : "csv"; const r = mpIn(this.kind, x); this.report = r.why ? null : { rows: r.rows, bad: r.bad }; if (r.why) this.said = this.h.t(`mp_k_e_${r.why}`); }
  private doc = "";
  private give(k: MpFileKind): void { const text = mpOut(k, this.h.live.places.map((p) => ({ name: p.name, at: p.at, note: p.note ?? p.landmark ?? "" }))), a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: k === "csv" ? "text/csv" : k === "geojson" ? "application/geo+json" : "application/xml" })); a.href = url; a.download = `lynkmap.${k}`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }
  /** Sample places of the shop: two that customers see, with their hours, and one that stays inside the business. */
  private stores(): void { const L = this.h.live; if (L.places.some((p) => p.name === SHOP)) return; const week = (o: number, c: number, days: readonly number[]) => days.map((day) => ({ day, open: o * 60, close: c * 60 })); L.add({ kind: "shop", name: SHOP, at: [-1_267_600, 36_810_800], landmark: "Waiyaki Way", hours: week(8, 20, [1, 2, 3, 4, 5, 6]), public: true, by: "me" }); L.add({ kind: "shop", name: `${SHOP} 2`, at: [-1_275_000, 36_850_000], landmark: "Eastleigh", hours: week(6, 23, [0, 1, 2, 3, 4, 5, 6]), public: true, by: "me" }); L.add({ kind: "warehouse", name: "Depot", at: [-1_299_000, 36_816_000], by: "me" }); }
  /** The sample organisation starts with two areas, so the page is never empty at first. */
  private first(): void { const c = this.h.money(this.known[0]!.at), L = this.h.live; if (c) L.addArea({ name: "Westlands", kind: "delivery", points: [[-1_258_000, 36_797_000], [-1_258_000, 36_820_000], [-1_276_000, 36_822_000], [-1_279_000, 36_798_000]], price: { minor: mtAmount("500", c) ?? 0, currency: c }, by: "me" }); L.addArea({ name: "Eastleigh", kind: "sales", points: [[-1_268_000, 36_838_000], [-1_268_000, 36_858_000], [-1_286_000, 36_858_000], [-1_286_000, 36_838_000]], by: "me" }); }
}
