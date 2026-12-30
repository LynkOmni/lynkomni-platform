/** LynkMotion Sea's voyages and LynkMotion Air's flights, and the ships and aircraft nearby, in the browser and the Business app
 *  (section 7B; catalog/voyages.v1.json, catalog/flights.v1.json, catalog/broadcasts.v1.json). Figures come only from
 *  ts/src/sealive.ts, ts/src/airlive.ts and ts/src/broadcasts.ts. Everything is advisory: never "safe", never navigation, and
 *  LynkOmni calls nobody by itself. Others nearby live only in memory. Words live in web/office (prefix vf_); acts are of:vf:... */
import { alertNoteHtml } from "./alertcard.js";
import { LiveAround, brRead } from "./broadcasts.js";
import type { BrSource } from "./broadcasts.js";
import { LiveSea } from "./sealive.js";
import type { VoRes, VoVoyage, VoWarn } from "./sealive.js";
import { LiveAir } from "./airlive.js";
import type { AvBlock, AvFlight, AvLimits } from "./airlive.js";
import type { LocKept, LocPlace, LocZone } from "./location.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlMark, PlShow } from "./placemap.js";
import type { FmZone } from "./fleetmap.js";
import { tkAt, tkLast, tkReplay, tkWays } from "./trackmap.js";
import { PassagePages } from "./passageview.js";
import type { PvHost } from "./passageview.js";
import { GroundPage } from "./groundhelpview.js";
import { tiScaled } from "./trackerin.js";
import { flMilli } from "./fleetlive.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { maAir, maSea } from "./moveassist.js";
import type { MaFact } from "./moveassist.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface VfCtx { t: Tf; icon: (id: string) => string; today: string; offset?: () => number; /** Where the business's own places are (MAP). */ places?: PlaceBook; /** An amount in its own currency, as the reader sees it. */ money?: (minor: number, currency: string) => string }
export const SEA_PAGES = ["vf_voyages", "vf_routes", "vf_areas", "vf_past", "vf_ships"] as const;
export const AIR_PAGES = ["vf_flights", "vf_day", "vf_ground", "vf_fields", "vf_pastair", "vf_planes"] as const;
type VfRes = { ok: boolean; why?: string; id?: string };
const vfEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const vfApart = (s: string): string => `\u2068${s}\u2069`;
const VF_H = 3600, VF_NM = 1852;
/** A typed pair such as -1.95, 30.06 as whole micro-degrees, or null. */
export function vfPlace(text: string): LocPlace | null {
  const m = /^\s*([+-]?\d{1,3}(?:\.\d{1,9})?)\s*[,; ]\s*([+-]?\d{1,3}(?:\.\d{1,9})?)\s*$/.exec(text), a = m && tiScaled(m[1]!, 1_000_000), b = m && tiScaled(m[2]!, 1_000_000);
  return a === null || b === null || Math.abs(a) > 90_000_000 || Math.abs(b) > 180_000_000 ? null : [a, b];
}
const VF_KN = (mms: number): string => { const t = Math.round((mms * 36) / VF_NM / 10 * 10); return `${Math.floor(t / 10)}${t % 10 ? `.${t % 10}` : ""}`; };   // tenths of a knot
const vfKnots = (text: string): number | null => { const v = tiScaled(text.trim().replace(",", "."), 4630, 9); return v !== null && v > 0 ? v : null; };

abstract class WaterAir {
  who = "grace"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; f: Record<string, string> = {}; now: number;
  abstract readonly service: "sea" | "air"; abstract readonly around: LiveAround;
  protected unread = 0; private g: DataGrid; private bad: (string | null)[] = [];
  protected people: { id: string; role: string }[];
  constructor(protected c: VfCtx, private hand: string, crew: string) {
    this.now = Math.floor(Date.parse(`${c.today}T00:00:00Z`) / 1000) + 10 * VF_H; this.g = new DataGrid(hand, [], 0);
    this.people = [{ id: "grace", role: "owner" }, { id: "eric", role: "manager" }]; this.crew = crew;
    this.chart = new PlaceMap((k, v) => this.t(k, v), `of:vf:${hand}`, `${hand}Map`, () => this.book, () => this.onMap());
  }
  protected crew: string;
  /** Routes, areas, notices, past days and the day of flights (ts/src/passageview.ts); made when first needed. */
  private more: PassagePages | null = null;
  get pg(): PassagePages {
    return this.more ??= new PassagePages(this.hostOf(), this.service, () => this.boats(), () => this.planes(), `of:vf:${this.hand}`, this.hand);
  }
  protected hostOf(): PvHost {
    return { t: (k, v) => this.t(k, v), esc: vfEsc, f: this.f, who: () => this.who, boss: () => this.boss(), now: () => this.now, kept: (u) => this.kept.get(u) ?? [], book: () => this.book, place: (s) => vfPlace(s), field: (...a) => this.field(...a), select: (...a) => this.select(...a), pick: (...a) => this.pick(...a), btn: (a, w, c) => this.btn(a, w, c), table: (...a) => this.table(...a), section: (...a) => this.section(...a), rows: (l) => this.rows(l), row: (...a) => this.row(...a), top: (...a) => this.top(...a),
      when: (s) => this.when(s), near: (s) => this.near(s), dayStart: (s) => Math.floor((s + this.off()) / 86_400) * 86_400 - this.off(), said: (r, w) => this.said(r, w), looked: (what) => { this.looks.push({ who: this.who, what, t: this.now }); }, person: (n) => this.person(n) };
  }
  protected boats(): LiveSea | null { return null; } protected planes(): LiveAir | null { return null; }
  // ---- on the map --------------------------------------------------------------------------------------------------------------
  /** Positions by boat or aircraft, as its tracker sent them. */
  kept = new Map<string, LocKept[]>(); /** Who pressed which boat or aircraft on the map, and when. */ readonly looks: { who: string; what: string; t: number }[] = [];
  private own_book: PlaceBook | null = null; protected get book(): PlaceBook { return this.c.places ?? (this.own_book ??= new PlaceBook()); }
  protected chart: PlaceMap;
  /** Everyone's for the owner and the manager; a skipper or a pilot sees their own. */
  protected abstract onMap(): PlShow | null;
  protected since(x: LocKept): string { return this.t("vf_heard", { n: Math.max(0, Math.floor((this.now - x.t) / 60)) }); }
  /** Others nearby, from a receiver, only while they are on this screen. */
  protected others(): PlMark[] {
    const here = vfPlace(this.f["here"] ?? ""); return (here ? this.around.around(here, (this.whole("reach") ?? 50) * 1000) : []).map((x): PlMark => ({ key: `o:${x.id}`, at: [x.lat, x.lon], layer: "others", place: "", text: x.name || x.id, name: `${x.name || x.id}, ${this.t(`of_page_${this.service === "sea" ? "vf_ships" : "vf_planes"}`)}` }));
  }
  protected otherCard(key: string): string {
    const here = vfPlace(this.f["here"] ?? ""), x = here && this.around.around(here, (this.whole("reach") ?? 50) * 1000).find((y) => `o:${y.id}` === key); if (!x) return "";
    return `<p><strong>${vfEsc(vfApart(x.name || x.id))}</strong><br><span class="note">${[this.t("vf_away", { n: Math.round(x.away_m / 1000) }), ...(x.speed_mms === undefined ? [] : [this.t("vf_speed", { n: VF_KN(x.speed_mms) })]), ...(x.height_m === undefined ? [] : [this.t("vf_height", { n: x.height_m })]), this.t("vf_heard", { n: Math.max(0, Math.floor((this.now - x.place_t) / 60)) })].map(vfEsc).join(" · ")}</span></p>`;
  }
  protected drawn(list: readonly { zone: LocZone }[]): { zone: FmZone; layer: string }[] { return list.flatMap((a) => (a.zone.shape === "corridor" ? [] : [{ zone: a.zone, layer: "areas" }])); }
  protected layers(own: string): NonNullable<PlShow["layers"]> { return [{ id: "own", name: this.t(own) }, { id: "others", name: this.t(this.service === "sea" ? "of_page_vf_ships" : "of_page_vf_planes") }, { id: "areas", name: this.t("vfm_areas") }]; }
  protected t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  reset(): void { this.note = null; }
  // ---- parts -------------------------------------------------------------------------------------------------------------------
  protected off(): number { return (this.c.offset?.() ?? 0) * 60; }
  protected when(s: number): string { return new Date((s + this.off()) * 1000).toISOString().slice(0, 16).replace("T", " "); }
  protected clock(s: number): string { return this.when(s).slice(11); }
  protected near(s: number): string { return this.when(s).slice(0, 10) === this.when(this.now).slice(0, 10) ? this.clock(s) : this.when(s); }
  protected two(s: number): { day: string; time: string } { return { day: vfApart(this.when(s).slice(0, 10)), time: this.clock(s) }; }
  protected btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:vf:${this.hand}:${vfEsc(act)}">${vfEsc(this.t(word))}</button>`; }
  protected field(key: string, label: string, eg: string): string { return `<label class="of-field" for="${this.hand}${key}"><span>${vfEsc(this.t(label))}</span><input id="${this.hand}${key}" data-in="of:vf:${this.hand}:f:${key}"${eg.includes(", ") ? ` dir="ltr"` : ""} autocomplete="off" value="${vfEsc(this.f[key] ?? "")}" placeholder="${vfEsc(this.t("of_grid_eg", { x: vfApart(eg) }))}"></label>`; }
  protected pick(key: string, opts: readonly (readonly [string, string])[]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  protected select(key: string, label: string, opts: readonly (readonly [string, string])[]): string { const v = this.pick(key, opts); return `<label class="of-field" for="${this.hand}${key}"><span>${vfEsc(this.t(label))}</span><select id="${this.hand}${key}" data-in="of:vf:${this.hand}:f:${key}">${opts.map(([a, b]) => `<option value="${vfEsc(a)}"${a === v ? " selected" : ""}>${vfEsc(b)}</option>`).join("")}</select></label>`; }
  protected section(title: string, body: string): string { return `<section class="of-form"><h2>${vfEsc(title)}</h2>${body}</section>`; }
  protected rows(list: readonly string[]): string { return `<ul class="rows">${list.join("")}</ul>`; }
  protected row(title: string, sub: readonly string[], side = ""): string { return `<li><span><div><strong>${vfEsc(title)}</strong>${sub.length ? `<br><span class="note">${sub.map(vfEsc).join(" · ")}</span>` : ""}</div></span>${side ? `<span>${side}</span>` : ""}</li>`; }
  protected table(head: string[], rows: string[][]): string { const h = head.map((x) => this.t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${vfEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${vfEsc(h[i] ?? "")}">${vfEsc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  protected boss(): boolean { return ["grace", "eric"].includes(this.who); }
  protected crews(): string[] { return this.people.filter((p) => p.role === this.crew).map((p) => p.id); }
  protected top(page: string, rule: string): string {
    const n = !this.note ? "" : noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const seats = [["grace", `${this.t("of_sample_staff_1")} · ${this.t("of_role_owner")}`], ["eric", `${this.t("of_sample_staff_2")} · ${this.t("of_role_manager")}`], ...this.crews().map((d) => [d, `${d} · ${this.t(this.crew === "pilot" ? "vf_pilot" : "vf_skipper")}`])] as [string, string][];
    const time = this.sampleOn ? `<p class="note">${vfEsc(this.when(this.now))}</p><div class="acl-acts">${this.btn("tick:3600", "sd_hour_later")}${this.btn("tick:86400", "sd_day_later")}</div>` : "";
    return `<h1>${vfEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${vfEsc(this.t("vf_sample_on"))}</span></p>` : ""}<div class="acl-form"><label class="of-field acl-who" for="${this.hand}Who"><span>${vfEsc(this.t("acl_working_as"))}</span><select id="${this.hand}Who" data-in="of:vf:${this.hand}:who">${seats.map(([a, b]) => `<option value="${vfEsc(a)}"${a === this.who ? " selected" : ""}>${vfEsc(b)}</option>`).join("")}</select></label></div>${time}${n}<p class="note">${vfEsc(this.t(rule))}</p>`;
  }
  protected empty(): string { return `<div class="of-empty"><p>${vfEsc(this.t("sd_none"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`; }
  protected tell(ok: boolean, text: string, how?: string): void { this.note = { ok, text, ...(how ? { how } : {}) }; }
  protected said(r: VfRes, why: Readonly<Record<string, string>>, word = "acl_ok_kept"): boolean {
    if (r.ok) this.tell(true, this.t(word)); else if (r.why === "not_allowed") this.tell(false, this.t("sd_why_state"), this.t("fd_ask_manager")); else this.tell(false, this.t(why[r.why ?? ""] ?? "sd_why_state"));
    return r.ok;
  }
  protected clear(...ks: string[]): void { for (const k of ks) this.f[k] = ""; }
  protected whole(k: string): number | null { const v = (this.f[k] ?? "").trim(); return /^\d{1,4}$/.test(v) ? Number(v) : null; }
  protected person(name: string): string { const had = this.people.find((p) => p.id.toLowerCase() === name.toLowerCase()); if (had) return had.id; this.people.push({ id: name, role: this.crew }); return name; }

  protected abstract addPaper(person: string, kind: string, ends: string): VfRes;
  /** The papers of the crew, so that what ends soon is known before it stops a trip. */
  protected papers(list: readonly { person: string; kind: string; ends: string }[]): string {
    if (!this.boss()) return "";
    const rows = [...list].sort((a, b) => (a.ends < b.ends ? -1 : 1)).map((c) => `<li><span>${vfEsc(vfApart(c.person))} · ${vfEsc(vfApart(c.kind))}</span><span class="note">${vfEsc(c.ends)}</span></li>`).join("");
    return this.section(this.t("dv_papers"), `${rows ? `<ul class="rows">${rows}</ul>` : ""}<div class="acl-form">${this.field("pWho", "crl_f_name", "Rose")}${this.field("pKind", "crl_f_kind", this.t("dv_p_certificate"))}${this.field("pEnds", "sc_f_expires", `${Number(this.c.today.slice(0, 4)) + 1}-01-31`)}</div><div class="acl-acts">${this.btn("paper", "ex_add_line")}</div>`);
  }
  private keepPaper(): void {
    const who = (this.f["pWho"] ?? "").trim(), kind = (this.f["pKind"] ?? "").trim();
    if (!who || !kind) { this.tell(false, this.t("crl_why_name")); return; }
    if (this.said(this.addPaper(this.person(who), kind, (this.f["pEnds"] ?? "").trim()), { date: "acl_why_date" })) this.clear("pWho", "pKind", "pEnds");
  }
  protected today(): string { return new Date(this.now * 1000).toISOString().slice(0, 10); }
  /** LynkAssist's skill in LynkMotion: what the records say needs somebody, for the owner and the manager. */
  protected help(list: readonly MaFact[]): string {
    if (!list.length || !this.boss()) return "";
    return this.section(this.t("of_page_acc_assist"), `<ul class="rows">${list.slice(0, 8).map((f) => `<li><span><strong>${vfEsc(vfApart(f.about))}</strong> · ${vfEsc(f.what === "paper" ? `${vfApart(f.detail)}: ${this.t(f.days! < 0 ? "dv_days_over" : "dv_days_left", { n: Math.abs(f.days!) })}` : `${this.t(f.what === "unsafe" ? "vf_b_grounded" : `dv_${f.what}`)} ${vfApart(f.detail)}`)}</span></li>`).join("")}</ul><p class="note">${vfEsc(this.t("la_never_motion"))}</p>`);
  }

  // ---- several boats or aircraft at once ---------------------------------------------------------------------------------------
  protected abstract cols(): GridCol[];
  protected abstract one(r: (k: string) => string): VfRes;
  protected abstract readonly why: Readonly<Record<string, string>>;
  private grid(): DataGrid {
    const cols = this.cols(), g = new DataGrid(this.hand, cols, 0), blank = (): Record<string, string> => Object.fromEntries(cols.map((c) => [c.key, ""]));
    g.rows = this.g.rows.length ? this.g.rows : [blank(), blank()]; (g as unknown as { pasted: string }).pasted = (this.g as unknown as { pasted: string }).pasted ?? ""; this.g = g; return g;
  }
  protected addMany(title: string): string { return this.section(this.t(title), `${this.grid().html(this.c.t, vfEsc, `of:vf:${this.hand}:grid`, this.bad)}<div class="acl-acts">${this.btn("many", "acl_save")}</div>`); }
  private many(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    for (const r of rows) { const x = this.one((k) => (r[k] ?? "").trim()); if (!x.ok) { keep.push(r); why.push(this.why[x.why ?? ""] ?? "sd_why_state"); } }
    const good = rows.length - keep.length; g.rows = keep; this.bad = why;
    if (!rows.length) this.tell(false, this.t("crl_why_name")); else if (why.length) this.tell(false, `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}`); else this.tell(true, this.t("acl_rows_saved", { n: good }));
  }

  // ---- others nearby -----------------------------------------------------------------------------------------------------------
  protected aroundPage(page: string): string {
    const here = vfPlace(this.f["here"] ?? ""), reach = this.whole("reach") ?? 50, list = here ? this.around.around(here, reach * 1000) : [];
    const rows = list.map((x) => this.row(vfApart(x.name || x.id), [...(x.name ? [vfApart(x.id)] : []), this.t("vf_away", { n: Math.round(x.away_m / 1000) }), ...(x.speed_mms === undefined ? [] : [this.t("vf_speed", { n: VF_KN(x.speed_mms) })]), ...(x.height_m === undefined ? [] : [this.t("vf_height", { n: x.height_m })]), this.t("vf_heard", { n: Math.max(0, Math.floor((this.now - x.place_t) / 60)) })], x.distress ? `<strong>${vfEsc(this.t("vf_distress"))}</strong>` : ""));
    const help = list.some((x) => x.distress) ? alertNoteHtml(this.t, { word: "sos", text: this.t("vf_distress"), how: this.t("vf_distress_do") }) : "";
    const src: [string, string][] = this.service === "sea" ? [["ais", "AIS (AIVDM)"]] : [["aircraft_json", "aircraft.json"], ["sbs", "SBS (MSG)"]];
    return `${this.top(page, "vf_rule_around")}<div class="acl-form">${this.field("here", "vf_here", "-1.95, 30.06")}${this.field("reach", "vf_reach", "50")}</div><div class="acl-acts">${this.btn("look", "vf_look")}</div>${help}${here ? this.section(this.t(`of_page_${page}`), rows.length ? this.rows(rows) : `<p class="note">${vfEsc(this.t("sd_none"))}</p>`) : ""}${this.section(this.t("vf_receiver"), `${src.length > 1 ? `<div class="acl-form">${this.select("src", "crl_f_kind", src)}</div>` : ""}<div class="acl-form"><label class="of-field" for="${this.hand}heard"><span>${vfEsc(this.t("vf_heard_text"))}</span><textarea id="${this.hand}heard" rows="4" dir="ltr" autocomplete="off" data-in="of:vf:${this.hand}:f:heard" placeholder="${vfEsc(this.t("of_grid_eg", { x: vfApart(this.service === "sea" ? "!AIVDM,1,1,,B,177KQJ5000G?tO`K>RA1wUbN0TKH,0*5C" : "MSG,3,1,1,06A1E3,1") }))}">${vfEsc(this.f["heard"] ?? "")}</textarea></label></div><div class="acl-acts">${this.btn("read", "vf_read")}</div>`)}${this.sampleOn ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`}`;
  }
  protected hear(source: BrSource, text: string): { n: number; bad: number } { const r = brRead(source, text, this.now); this.around.hear(r.heard, "own"); return { n: r.heard.length, bad: r.bad.length }; }

  abstract draw(page: string): string;
  protected abstract doing(k: string, v: string): boolean;
  protected abstract loadSample(): void;
  act(p: readonly string[]): boolean {
    const k = p[0] ?? "", v = p[1] ?? "";
    const on = this.chart.act(`of:vf:${this.hand}:${p.join(":")}`, this.who);
    if (on) { if (on.note) this.note = on.note; const id = this.chart.chosen; if (id && !id.startsWith("o:") && !id.startsWith("p:")) { this.f["open"] = id; this.looks.push({ who: this.who, what: id, t: this.now }); } return true; }
    this.note = null;
    if (k === "sample") { this.loadSample(); this.sampleOn = true; }
    else if (k === "tick") this.now += Number(v);
    else if (k === "many") this.many();
    else if (k === "paper") this.keepPaper();
    else if (k === "grid") { const n = this.grid().act(p.slice(1).join(":")); if (n > 0) this.tell(true, this.t("of_grid_added", { n })); }
    else if (k === "look") { if (!vfPlace(this.f["here"] ?? "")) this.tell(false, this.t("vf_why_place")); }
    else if (k === "read") {
      const r = this.hear((this.service === "sea" ? "ais" : this.pick("src", [["aircraft_json", ""], ["sbs", ""]])) as BrSource, this.f["heard"] ?? "");
      if (r.n) { this.clear("heard"); this.tell(true, `${this.t("vf_read_n", { n: r.n })}${r.bad ? ` ${this.t("vf_unread", { n: r.bad })}` : ""}`); } else this.tell(false, this.t("vf_unread", { n: r.bad }));
    }
    else if (this.pg.act(p)) return true;
    else return this.doing(k, v);
    return true;
  }
  input(k: string, value: string): boolean {
    if (this.chart.input(`of:vf:${this.hand}:${k}`, value)) return false;
    if (this.pg.input(k, value)) return false;
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { this.grid().input(k.slice(5), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:open" || PassagePages.redraws(k); }
    return false;
  }
}

const SEA_WARN: Record<VoWarn, string> = { certificate_expired: "vf_b_expired", certificate_missing: "vf_b_missing", over_capacity: "vf_b_over", rest_short: "vf_b_rest", weather_over_limits: "vf_n_return", weather_unknown: "vf_w_unknown" };
const VF_LATE = ["vf_do_late", "vf_do_contacts", "vf_do_rescue"] as const;

export class SeaView extends WaterAir {
  readonly service = "sea"; S: LiveSea; readonly around: LiveAround;
  protected readonly why = { ref: "vf_ref_how", times: "vf_hours_how", port_missing: "vf_why_port", needs_reason: "so_why_reason", reason_missing: "so_why_reason", name_missing: "crl_why_name", name_taken: "dv_why_name", speed: "vf_why_speed", not_whole: "vf_whole", line: "vf_why_place", line_broken: "vf_why_place", line_width: "vf_why_place", vessel_away: "vf_why_away", fewer_than_nobody: "vf_whole", no_skipper: "gd_why_driver" };
  constructor(c: VfCtx) { super(c, "se", "skipper"); this.S = new LiveSea(this.people, () => this.now); this.around = new LiveAround(() => this.now); }
  protected cols(): GridCol[] { return [{ key: "name", label: "crl_f_name", kind: "text" }, { key: "speed", label: "vf_usual_speed", kind: "amount" }, { key: "cap", label: "vf_capacity", kind: "amount" }, { key: "wind", label: "vf_wind", kind: "amount" }, { key: "wave", label: "vf_wave", kind: "amount" }]; }
  protected one(r: (k: string) => string): VfRes {
    const speed = vfKnots(r("speed")), cap = r("cap"), wind = r("wind") ? vfKnots(r("wind")) : null, wave = r("wave") ? flMilli(r("wave")) : null;
    if (speed === null || (r("wind") && wind === null) || (r("wave") && !wave)) return { ok: false, why: "speed" };
    if (cap && !/^\d{1,5}$/.test(cap)) return { ok: false, why: "not_whole" };
    return this.S.addVessel({ name: r("name"), usual_mms: speed, ...(cap ? { capacity: Number(cap) } : {}), ...(wind ? { wind_mms: wind } : {}), ...(wave ? { wave_mm: wave } : {}), by: this.who });
  }
  private boat(v: VoVoyage): string { return this.S.vessel(v.vessel)!.name; }
  /** What needs somebody ashore now: a boat past its time, one the forecast calls back and one off its way. */
  private needs(): string[] {
    const out: string[] = [];
    for (const v of this.S.voyages) if (v.state === "under_way") {
      const late = this.now - v.deadline, kept = this.kept.get(v.vessel) ?? [];
      if (late >= 0) out.push(this.row(vfApart(this.boat(v)), [this.t("vf_late", { time: this.near(v.deadline), n: Math.floor(late / 60) }), this.t(VF_LATE[late >= 7200 ? 2 : late >= 3600 ? 1 : 0])], vfEsc(this.t("vf_n_late"))));
      const w = this.S.weather(v.id); if (w.answer === "return_to_port") out.push(this.row(vfApart(this.boat(v)), [this.t("vf_w_over", { time: this.near(w.at!) })], vfEsc(this.t("vf_n_return"))));
      const o = this.S.offLine(v.id, kept).at(-1); if (o?.what === "left") out.push(this.row(vfApart(this.boat(v)), [this.t("vf_off_line", { time: this.near(o.t) })], vfEsc(this.t("vf_n_off"))));
    }
    return out;
  }
  protected onMap(): PlShow | null {
    const S = this.S, live = S.voyages.filter((v) => (v.state === "under_way" || v.state === "in_port") && (this.boss() || v.skipper === this.who)), marks: PlMark[] = [], ways: NonNullable<PlShow["ways"]>[number][] = [];
    const way = (v: VoVoyage): LocKept[] => (this.kept.get(v.vessel) ?? []).filter((x) => v.left !== null && x.t >= v.left && (v.ended === null || x.t <= v.ended));
    for (const v of live) {
      const last = tkLast(way(v)); if (last) marks.push({ key: v.id, at: tkAt(last), layer: "own", place: "", text: this.boat(v), name: `${this.boat(v)}, ${this.state(v)}, ${this.since(last)}` });
      ways.push(...tkWays(way(v)), { pts: [last ? tkAt(last) : v.line[0]!, v.line.at(-1)!], gap: true });
    }
    const near = this.others(), zones = this.drawn(S.areas), one = live.find((v) => v.id === this.chart.chosen); if (!marks.length && !near.length) return null;
    return { title: "vfm_sea_title", rule: "vfm_sea_rule", marks: [...marks, ...near], ways, zones, layers: this.layers("of_page_vf_voyages"), replay: one ? tkReplay(way(one)) : null, card: (key) => this.told(key, live.find((v) => v.id === key)) };
  }
  private told(key: string, v: VoVoyage | undefined): string {
    if (!v) return this.otherCard(key); const kept = this.kept.get(v.vessel) ?? [], last = tkLast(kept), a = this.S.arrival(v.id, kept);
    return `<p><strong>${vfEsc(vfApart(this.boat(v)))}</strong> · ${vfEsc(this.state(v))}<br><span class="note">${[...(last ? [this.since(last)] : []), ...(a && a.at >= this.now ? [this.t("vf_eta", { time: this.near(a.at) }), this.t("vf_left", { n: Math.round(a.left_m / VF_NM) })] : [])].map(vfEsc).join(" · ")}</span></p>`;
  }
  private state(v: VoVoyage): string { return this.t({ planned: "vf_planned", under_way: "vf_under_way", in_port: "vf_in_port", ended: "vf_ended", cancelled: "so_o_cancelled" }[v.state]); }
  protected override boats(): LiveSea { return this.S; }
  draw(page: string): string { return page === "vf_routes" || page === "vf_areas" || page === "vf_past" ? (this.S.vessels.length ? this.pg.draw(page) : `${this.top(page, "vf_rule_sea")}${this.empty()}`) : page === "vf_ships" ? this.aroundPage(page) : page === "vf_voyages" ? this.every(page) + this.help(maSea(this.S, this.today())) + this.papers(this.S.certificates) : ""; }
  private every(page: string): string {
    const S = this.S, top = this.top(page, "vf_rule_sea"), live = S.voyages.filter((v) => v.state !== "ended" && v.state !== "cancelled"), need = this.needs(), add = this.boss() ? this.addMany("vf_add_boats") : "";
    if (!S.vessels.length) return `${top}${this.empty()}${add}`;
    const calm = need.length ? this.section(this.t("vf_asking_sea", { n: need.length }), this.rows(need)) : `<p>${vfEsc(this.t("vf_calm_sea"))}</p>`;
    const list = live.length ? this.rows(live.map((v) => { const a = S.arrival(v.id, this.kept.get(v.vessel) ?? []); return this.row(`${vfApart(this.boat(v))} · ${vfApart(v.ref)}`, [v.state === "planned" ? this.t("vf_leaves", this.two(v.leave)) : this.t("vf_back_by", this.two(v.deadline)), ...(a && a.at >= this.now ? [this.t("vf_eta", { time: this.near(a.at) }), this.t("vf_left", { n: Math.round(a.left_m / VF_NM) }), this.t("vf_speed", { n: VF_KN(a.speed_mms) })] : [])], vfEsc(this.state(v))); })) : `<p class="note">${vfEsc(this.t("sd_none"))}</p>`;
    return `${top}${calm}${this.chart.html()}${this.section(this.t("of_page_vf_voyages"), list)}${live.length ? this.open(live) : ""}${this.planForm()}${this.ended()}${add}`;
  }
  private open(live: readonly VoVoyage[]): string {
    const opts = live.map((v) => [v.id, `${this.boat(v)} · ${v.ref}`] as const), v = this.S.voyage(this.pick("open", opts))!, S = this.S, w = S.weather(v.id);
    const warns = S.before(v.id).filter((x) => x !== "weather_unknown"), sky = this.t(w.answer === "within_limits" ? "vf_w_in" : w.answer === "return_to_port" ? "vf_w_over" : "vf_w_unknown", { time: w.at === null ? "" : this.near(w.at) });
    const body = v.state === "planned" ? `<h3>${vfEsc(this.t("vf_before"))}</h3>${warns.length ? this.rows(warns.map((x) => `<li><span>${vfEsc(this.t(x === "weather_over_limits" ? "vf_w_over" : SEA_WARN[x], { time: w.at === null ? "" : this.near(w.at) }))}</span></li>`)) : `<p>${vfEsc(this.t("vf_b_none"))}</p>`}${warns.length ? `<div class="acl-form">${this.field("reason", "acl_f_reason", this.t("ct_hint_reason"))}</div>` : ""}<div class="acl-acts">${this.btn(`depart:${v.id}`, "vf_has_left", "primary")}${this.btn(`cancel:${v.id}`, "vf_cancel_voyage")}</div>`
      : v.state === "in_port" ? `<p>${vfEsc(v.calls.at(-1)!.port)}</p><div class="acl-acts">${this.btn(`leave:${v.id}`, "vf_has_left", "primary")}</div>`
      : `<div class="acl-form">${this.field("port", "vf_port", "Kisumu")}</div><div class="acl-acts">${this.btn(`end:${v.id}`, "vf_ended", "primary")}${this.btn(`call:${v.id}`, "vf_in_port")}</div><h3>${vfEsc(this.t("vf_new_time"))}</h3><p class="note">${vfEsc(this.t("vf_new_rule_sea"))}</p><div class="acl-form">${this.field("more", "vf_hours", "2")}${this.field("moreWhy", "acl_f_reason", this.t("vf_reason_hint"))}</div><div class="acl-acts">${this.btn(`extend:${v.id}`, "acl_save")}</div>`;
    const cap = S.vessel(v.vessel)!.capacity;
    return this.section(`${vfApart(this.boat(v))} · ${vfApart(v.ref)}`, `<div class="acl-form">${this.select("open", "vf_voyage", opts)}</div><p>${vfEsc(this.state(v))} · ${vfEsc(this.t("vf_skipper"))}: ${vfEsc(vfApart(v.skipper))}${cap === null ? "" : ` · ${vfEsc(this.t("vf_people", { n: v.passengers, max: cap }))}`}</p><p>${vfEsc(sky)}${w.source ? ` <span class="note">${vfEsc(vfApart(w.source))} · ${vfEsc(this.near(w.made!))}</span>` : ""}</p>${body}`);
  }
  private planForm(): string {
    return this.section(this.t("vf_plan_voyage"), `<div class="acl-form">${this.select("boat", "vf_boat", this.S.vessels.map((v) => [v.id, v.name] as const))}${this.field("skipper", "vf_skipper", "Rose")}${this.field("ref", "vf_ref_sea", "V-104")}${this.field("a", "acl_f_from", "-0.10, 34.74")}${this.field("b", "acl_f_to", "-0.32, 32.60")}${this.field("inh", "vf_in_hours", "2")}${this.field("away", "vf_away_hours", "12")}</div><div class="acl-acts">${this.btn("plan", "acl_save", "primary")}</div>`);
  }
  private ended(): string {
    const done = this.S.voyages.filter((v) => v.state === "ended"); if (!done.length) return "";
    return this.section(this.t("vf_ended_all"), this.table(["vf_voyage", "vf_boat", "vf_t_miles", "vf_t_hours", "vf_t_late"], done.map((v) => { const r = this.S.voyageReport(v.id, this.kept.get(v.vessel) ?? [])!; return [v.ref, this.boat(v), r.distance_m ? String(Math.round(r.distance_m / VF_NM)) : "–", String(Math.round((v.ended! - v.left!) / 360) / 10), String(Math.floor(Math.max(0, v.ended! - v.deadline) / 60))]; })));
  }
  protected doing(k: string, v: string): boolean {
    const S = this.S, f = this.f, why = this.why, W = this.who;
    if (k === "depart") { if (this.said(S.depart(v, this.now, W, f["reason"] ?? ""), why)) this.clear("reason"); }
    else if (k === "cancel") this.said(S.cancel(v, W), why);
    else if (k === "leave") this.said(S.leavePort(v, this.now, W), why);
    else if (k === "end" || k === "call") { if (this.said(S.arrive(v, f["port"] ?? "", this.now, W, k === "end"), why)) this.clear("port"); }
    else if (k === "extend") { const h = this.whole("more"), y = S.voyage(v)!; if (this.said(!h ? { ok: false, why: "times" } : S.extend(v, Math.max(this.now, y.deadline) + h * VF_H, f["moreWhy"] ?? "", W), why)) this.clear("more", "moreWhy"); }
    else if (k === "plan") {
      const a = vfPlace(f["a"] ?? ""), b = vfPlace(f["b"] ?? ""), x = this.whole("inh"), y = this.whole("away"), name = (f["skipper"] ?? "").trim();
      const r: VoRes = !a || !b ? { ok: false, why: "line" } : x === null || !y ? { ok: false, why: "times" } : !name ? { ok: false, why: "no_skipper" } : S.plan({ vessel: this.pick("boat", S.vessels.map((q) => [q.id, q.name] as const)), ref: f["ref"] ?? "", skipper: this.boss() ? this.person(name) : name, line: [a, b], width_m: 2 * VF_NM, leave: this.now + x * VF_H, deadline: this.now + (x + y) * VF_H, by: W });
      if (this.said(r, why)) this.clear("ref", "a", "b", "inh", "away", "skipper");
    } else return false;
    return true;
  }
  protected addPaper(person: string, kind: string, ends: string): VfRes { return this.S.addCertificate(person, kind, ends, this.who); }
  protected loadSample(): void {
    const day0 = Math.floor(Date.parse(`${this.c.today}T00:00:00Z`) / 1000) - this.off(), at = (h: number): void => { this.now = day0 + Math.round(h * VF_H); };
    this.people = [...this.people.slice(0, 2), { id: "Rose", role: "skipper" }, { id: "Samuel", role: "skipper" }, { id: "Aline", role: "skipper" }]; at(-20);
    const S = this.S = new LiveSea(this.people, () => this.now), boat = (name: string, kn: number, cap: number): string => S.addVessel({ name, usual_mms: tiScaled(String(kn), 4630, 9)!, capacity: cap, wind_mms: 10_000, wave_mm: 1500, by: "grace" }).id!;
    S.addCertificate("Rose", this.t("dv_p_certificate"), new Date((day0 + 12 * 24 * VF_H) * 1000).toISOString().slice(0, 10), "grace");
    const [a, b, c] = [boat("Malaika", 9, 40), boat("Nuru", 7, 12), boat("Upendo", 6, 6)], P: LocPlace = [-100_000, 34_740_000], Q: LocPlace = [-320_000, 32_600_000], R: LocPlace = [-1_000_000, 33_900_000];
    const plan = (vessel: string, ref: string, skipper: string, line: LocPlace[], from: number, to: number): string => S.plan({ vessel, ref, skipper, line, width_m: 2 * VF_NM, leave: day0 + from * VF_H, deadline: day0 + to * VF_H, by: "grace" }).id!;
    const go = (id: string, vessel: string, line: readonly [LocPlace, LocPlace], h: number, hours: number, kn: number): void => {      // a position every ten minutes along the line
      at(h); S.depart(id, this.now, "grace", this.t("ct_hint_reason")); const t0 = this.now, step = kn * VF_NM / 6, all = 111_195 * Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) / 1_000_000, list = this.kept.get(vessel) ?? [];
      for (let i = 0; i <= hours * 6; i++) { const q = Math.min(1, (i * step) / all); list.push({ device: vessel, seq: list.length, t: t0 + i * 600, lat: Math.round(line[0][0] + q * (line[1][0] - line[0][0])), lon: Math.round(line[0][1] + q * (line[1][1] - line[0][1])), acc_m: 10, state: "ok" }); }
      this.kept.set(vessel, list);
    };
    this.kept.clear();
    const v0 = plan(a, "V-101", "Rose", [Q, R], -18, -4); go(v0, a, [Q, R], -18, 12, 8); at(-5); S.arrive(v0, "Kisumu", this.now, "grace", true);
    const v1 = plan(a, "V-102", "Rose", [P, Q], 4, 26), v2 = plan(b, "V-103", "Samuel", [P, R], 2, 9.5), v3 = plan(c, "V-104", "Aline", [Q, R], 13, 30);
    go(v2, b, [P, R], 2, 8, 6); go(v1, a, [P, Q], 4, 6, 9); at(10); void v3;
    S.addArea({ name: "Bay", kind: "protected", zone: { shape: "circle", lat: -420_000, lon: 33_600_000, radius_m: 12_000 }, source: this.t("vf_sample_source"), by: "grace" });
    S.count(v1, 27, 0, "grace"); S.setForecast({ voyage: v1, source: this.t("vf_sample_source"), made: day0 + 6 * VF_H, hours: Array.from({ length: 18 }, (_, i) => ({ t: day0 + (9 + i) * VF_H, wind_mms: 5000, wave_mm: 600 })) });
    const g = this.pg.P; for (const [n, at, note] of [["Kisumu", P, this.t("vf_x_note_sea")], ["Homa Bay", [-520_000, 34_450_000], ""], ["Mwanza", [-2_517_000, 32_900_000], ""], ["Entebbe", [-55_000, 32_480_000], ""]] as [string, LocPlace, string][]) if (!g.places.some((x) => x.name === n)) g.place("grace", n, at, note);
    if (!g.routes.length) g.route("grace", this.t("vf_x_route_eg"), ["Kisumu", "Homa Bay", "Mwanza"]);
    this.f["here"] = "-0.13, 34.40"; this.f["reach"] = "60";
    this.hear("ais", VF_SHIPS);
  }
}

const AIR_WARN: Record<AvBlock, string> = { grounding_defect: "vf_b_grounded", inspection_due: "vf_b_inspection", certificate_expired: "vf_b_pilot_expired", certificate_missing: "vf_b_pilot_missing", duty_over: "vf_b_duty" };

export class AirView extends WaterAir {
  readonly service = "air"; A: LiveAir; readonly around: LiveAround;
  protected readonly why = { ref: "vf_ref_how_air", times: "vf_hours_how", place_missing: "crl_why_name", souls: "vf_whole", beyond_fuel: "vf_no_fuel", craft_taken: "vf_taken", needs_reason: "so_why_reason", reason_missing: "so_why_reason", grounding_defect: "vf_b_grounded", name_missing: "crl_why_name", name_taken: "dv_why_name", not_whole: "vf_whole", speed: "vf_whole", no_pilot: "gd_why_driver" };
  constructor(c: VfCtx) { super(c, "ai", "pilot"); this.A = new LiveAir(this.people, () => this.now); this.around = new LiveAround(() => this.now); }
  protected cols(): GridCol[] { return [{ key: "name", label: "crl_f_name", kind: "text" }, { key: "kind", label: "crl_f_kind", kind: "choice", options: [["aircraft", this.t("vf_craft")], ["drone", this.t("vf_drone")]] }, { key: "wind", label: "vf_wind", kind: "amount" }, { key: "vis", label: "vf_visibility", kind: "amount" }, { key: "cloud", label: "vf_cloud", kind: "amount" }]; }
  protected one(r: (k: string) => string): VfRes {
    const m = (k: string): number | null => (/^\d{1,6}$/.test(r(k)) && Number(r(k)) > 0 ? Number(r(k)) : null), wind = vfKnots(r("wind")), lim: AvLimits = { ...(wind ? { wind_mms: wind } : {}), ...(m("vis") ? { visibility_m: m("vis")! } : {}), ...(m("cloud") ? { cloud_base_m: m("cloud")! } : {}) };
    if ((r("wind") && !wind) || (r("vis") && !m("vis")) || (r("cloud") && !m("cloud"))) return { ok: false, why: "not_whole" };
    const x = this.A.addCraft({ name: r("name"), kind: r("kind") === "drone" ? "drone" : "aircraft", by: this.who }); if (x.ok && Object.keys(lim).length) this.A.setLimits(x.id!, lim, this.who);
    return x;
  }
  protected onMap(): PlShow | null {
    const A = this.A, live = A.flights.filter((f) => (f.state === "airborne" || f.state === "planned") && (this.boss() || f.pilot === this.who)), marks: PlMark[] = [], ways: NonNullable<PlShow["ways"]>[number][] = [], where = (n: string): LocPlace | null => this.book.get(n)?.at ?? null;
    const way = (f: AvFlight): LocKept[] => (this.kept.get(f.craft) ?? []).filter((x) => f.off !== null && x.t >= f.off && (f.down === null || x.t <= f.down));
    for (const f of live) {
      const last = tkLast(way(f)), a = where(f.from), b = where(f.to);
      if (last) marks.push({ key: f.id, at: tkAt(last), layer: "own", place: "", text: this.craft(f), name: `${this.craft(f)}, ${this.state(f)}, ${this.since(last)}` });
      ways.push(...tkWays(way(f))); const go = last ? tkAt(last) : a; if (go && b) ways.push({ pts: [go, b], gap: true });
    }
    for (const n of new Set(live.flatMap((f) => [f.from, f.to]))) marks.push({ key: `p:${n}`, place: n, text: n, name: n });
    const near = this.others(), one = live.find((f) => f.id === this.chart.chosen); if (!marks.length && !near.length) return null;
    return { title: "vfm_air_title", rule: "vfm_air_rule", marks: [...marks, ...near], ways, zones: this.drawn(A.zones?.list ?? []), layers: this.layers("of_page_vf_flights"), replay: one ? tkReplay(way(one)) : null, card: (key) => this.told(key, live.find((f) => f.id === key)) };
  }
  private told(key: string, f: AvFlight | undefined): string {
    if (key.startsWith("p:")) return `<p><strong>${vfEsc(key.slice(2))}</strong></p>`; if (!f) return this.otherCard(key); const last = tkLast(this.kept.get(f.craft) ?? []), p = this.A.predict(f.id)!;
    return `<p><strong>${vfEsc(vfApart(this.craft(f)))}</strong> · ${vfEsc(this.state(f))}<br><span class="note">${[this.t("vf_way", { a: vfApart(f.from), b: vfApart(f.to) }), ...(last ? [this.since(last)] : []), ...(p.landing < this.now ? [] : [this.t("vf_eta", { time: this.near(p.landing) })]), this.t("vf_land_by", { time: this.near(f.deadline) })].map(vfEsc).join(" · ")}</span></p>`;
  }
  private craft(f: AvFlight): string { return this.A.craft(f.craft)!.name; }
  private state(f: AvFlight): string { return this.t({ planned: "vf_planned", airborne: "vf_flying", landed: "vf_landed", cancelled: "so_o_cancelled", handed_to_rescue: "vf_handed" }[f.state]); }
  protected override planes(): LiveAir { return this.A; }
  /** Help on the ground (ts/src/groundhelp.ts). */
  private groundP: GroundPage | null = null;
  get gr(): GroundPage { return this.groundP ??= new GroundPage(this.hostOf(), () => this.A, () => this.sampleOn, this.c.money ? { show: this.c.money } : {}); }
  draw(page: string): string { return page === "vf_ground" ? (this.A.crafts.length ? this.gr.page() : `${this.top(page, "vf_g_rule")}${this.empty()}`) : page === "vf_day" || page === "vf_fields" || page === "vf_pastair" ? (this.A.crafts.length ? this.pg.draw(page) : `${this.top(page, "vf_rule_air")}${this.empty()}`) : page === "vf_planes" ? this.aroundPage(page) : page === "vf_flights" ? this.every(page) + this.help(maAir(this.A, this.today())) + this.papers(this.A.certificates) : ""; }
  private every(page: string): string {
    const A = this.A, top = this.top(page, "vf_rule_air"), add = this.boss() ? this.addMany("vf_add_craft") : "", live = A.flights.filter((f) => f.state === "planned" || f.state === "airborne");
    if (!A.crafts.length) return `${top}${this.empty()}${add}`;
    const need = live.filter((f) => f.state === "airborne" && this.now >= f.deadline).map((f) => { const late = this.now - f.deadline; return this.row(`${vfApart(this.craft(f))} · ${vfApart(f.ref)}`, [this.t("vf_late_air", { time: this.near(f.deadline), n: Math.floor(late / 60) }), this.t(late >= 3600 ? "vf_do_rescue_air" : late >= 1800 ? "vf_do_contacts_air" : "vf_do_late_air"), ...(f.off !== null && this.now >= f.off + f.endurance_s ? [this.t("vf_fuel_out")] : [])], vfEsc(this.t("vf_n_late"))); });
    const list = live.length ? this.rows(live.map((f) => { const p = A.predict(f.id)!; return this.row(`${vfApart(this.craft(f))} · ${vfApart(f.ref)}`, [this.t("vf_way", { a: vfApart(f.from), b: vfApart(f.to) }), f.state === "planned" ? this.t("vf_leaves_air", this.two(f.leave)) : p.landing < this.now ? "" : this.t("vf_eta", { time: this.near(p.landing) }), this.t("vf_land_by", { time: this.near(f.deadline) })].filter(Boolean), vfEsc(this.state(f))); })) : `<p class="note">${vfEsc(this.t("sd_none"))}</p>`;
    const done = A.flights.filter((f) => f.state === "landed").slice(-10).reverse();
    return `${top}${need.length ? this.section(this.t("vf_asking_air", { n: need.length }), this.rows(need)) : `<p>${vfEsc(this.t("vf_calm_air"))}</p>`}${this.chart.html()}${this.section(this.t("of_page_vf_flights"), list)}${live.length ? this.open(live) : ""}${this.planForm()}${done.length ? this.section(this.t("vf_landed_all"), this.table(["vf_flight", "vf_craft", "acl_f_from", "acl_f_to", "vf_landed"], done.map((f) => [f.ref, this.craft(f), f.from, f.to, this.near(f.down!)]))) : ""}${add}`;
  }
  private open(live: readonly AvFlight[]): string {
    const A = this.A, opts = live.map((f) => [f.id, `${this.craft(f)} · ${f.ref}`] as const), f = A.flight(this.pick("open", opts))!, p = A.predict(f.id)!, w = A.weather(f.id)!, min = (s: number): number => Math.round(s / 60);
    const when = `${p.landing < this.now ? "" : `<h3>${vfEsc(this.t("vf_eta", { time: this.near(p.on_stand ?? p.landing) }))}</h3>`}<p>${vfEsc(p.from === "confirmed_logs" && p.out_s !== null && p.in_s !== null ? this.t("vf_parts", { a: min(p.out_s), b: min(p.air_s), c: min(p.in_s) }) : this.t("vf_parts_few"))}</p>${p.air_n ? `<p class="note">${vfEsc(this.t("vf_from_flights", { n: p.air_n }))}</p>` : ""}`;
    const sky = `<h3>${vfEsc(this.t("vf_weather"))}</h3>${this.rows(w.ends.map((e) => `<li><span><div><strong>${vfEsc(vfApart(e.end === "from" ? f.from : f.to))}</strong><div>${vfEsc(this.t(e.answer === "within_limits" ? "vf_w_in_air" : e.answer === "over_limits" ? "vf_w_over_air" : "vf_w_unknown", { time: e.at === null ? "" : this.near(e.at) }))}</div><div class="note">${vfEsc([...e.over.map((x) => this.t({ wind: "vf_wind", visibility: "vf_visibility", cloud_base: "vf_cloud" }[x])), ...(e.source ? [`${vfApart(e.source)}, ${this.near(e.made!)}`] : [])].join(" · "))}</div></div></span></li>`))}`;
    const warns = f.state === "planned" ? A.before(f.id) : [], grounded = warns.includes("grounding_defect");
    const body = f.state === "planned" ? `<h3>${vfEsc(this.t("vf_before"))}</h3>${warns.length ? this.rows(warns.map((x) => `<li><span>${vfEsc(this.t(AIR_WARN[x]))}</span></li>`)) : `<p>${vfEsc(this.t("vf_b_none"))}</p>`}${warns.length && !grounded ? `<div class="acl-form">${this.field("reason", "acl_f_reason", this.t("vf_why_hint"))}</div>` : ""}<div class="acl-acts">${grounded ? "" : this.btn(`start:${f.id}`, "vf_took_off", "primary")}${this.btn(`cancel:${f.id}`, "vf_cancel_flight")}</div>`
      : `<div class="acl-acts">${this.btn(`land:${f.id}`, "vf_landed", "primary")}</div><h3>${vfEsc(this.t("vf_new_time"))}</h3><p class="note">${vfEsc(this.t("vf_new_rule_air"))}</p><div class="acl-form">${this.field("more", "vf_minutes", "20")}${this.field("moreWhy", "acl_f_reason", this.t("vf_why_hint"))}</div><div class="acl-acts">${this.btn(`extend:${f.id}`, "acl_save")}</div>`;
    return this.section(`${vfApart(this.craft(f))} · ${vfApart(f.ref)}`, `<div class="acl-form">${this.select("open", "vf_flight", opts)}</div><p>${vfEsc(this.state(f))} · ${vfEsc(this.t("vf_pilot"))}: ${vfEsc(vfApart(f.pilot))} · ${vfEsc(this.t("vf_souls", { n: f.souls }))}</p>${when}${sky}${body}`);
  }
  private planForm(): string {
    return this.section(this.t("vf_plan_flight"), `<div class="acl-form">${this.select("craft", "vf_craft", this.A.crafts.map((v) => [v.id, v.name] as const))}${this.field("pilot", "vf_pilot", "Paul")}${this.field("ref", "vf_ref_air", "F-207")}${this.field("a", "acl_f_from", "HRYR")}${this.field("b", "acl_f_to", "HKNW")}${this.field("souls", "vf_aboard", "3")}${this.field("inh", "vf_in_hours_air", "2")}${this.field("within", "vf_within", "3")}${this.field("fuel", "vf_fuel_h", "5")}</div><div class="acl-acts">${this.btn("plan", "acl_save", "primary")}</div>`);
  }
  protected doing(k: string, v: string): boolean {
    const A = this.A, f = this.f, why = this.why, W = this.who;
    if (k === "g") this.gr.act(v);
    else if (k === "start") { if (this.said(A.start(v, this.now, W, f["reason"] ?? ""), why)) this.clear("reason"); }
    else if (k === "cancel") this.said(A.cancel(v, W), why);
    else if (k === "land") this.said(A.land(v, this.now, W), why);
    else if (k === "extend") { const m = this.whole("more"), x = A.flight(v)!; if (this.said(!m ? { ok: false, why: "not_whole" } : A.extend(v, Math.max(this.now, x.deadline) + m * 60, f["moreWhy"] ?? "", W), why)) this.clear("more", "moreWhy"); }
    else if (k === "plan") {
      const x = this.whole("inh"), y = this.whole("within"), z = this.whole("fuel"), n = this.whole("souls"), name = (f["pilot"] ?? "").trim();
      const r: VfRes = x === null || !y || !z ? { ok: false, why: "times" } : n === null ? { ok: false, why: "souls" } : !name ? { ok: false, why: "no_pilot" } : A.plan({ craft: this.pick("craft", A.crafts.map((q) => [q.id, q.name] as const)), ref: f["ref"] ?? "", pilot: this.boss() ? this.person(name) : name, from: f["a"] ?? "", to: f["b"] ?? "", leave: this.now + x * VF_H, deadline: this.now + (x + y) * VF_H, endurance_s: z * VF_H, souls: n, by: W });
      if (this.said(r, why)) this.clear("ref", "a", "b", "inh", "within", "fuel", "souls", "pilot");
    } else return false;
    return true;
  }
  protected addPaper(person: string, kind: string, ends: string): VfRes { return this.A.addCertificate(person, kind, ends, this.who); }
  protected loadSample(): void {
    const day0 = Math.floor(Date.parse(`${this.c.today}T00:00:00Z`) / 1000) - this.off(), at = (m: number): void => { this.now = day0 + m * 60; };
    this.people = [...this.people.slice(0, 2), { id: "Paul", role: "pilot" }, { id: "Chantal", role: "pilot" }]; at(-5 * 1440);
    const A = this.A = new LiveAir(this.people, () => this.now), craft = (name: string): string => { const id = A.addCraft({ name, kind: "aircraft", by: "grace" }).id!; A.setLimits(id, { wind_mms: 12_861, visibility_m: 5000, cloud_base_m: 450 }, "grace"); return id; }, a = craft("9XR-AB"), b = craft("9XR-CD");
    A.addCertificate("Paul", this.t("dv_p_certificate"), new Date((day0 + 12 * 86_400) * 1000).toISOString().slice(0, 10), "grace");
    const plan = (c: string, ref: string, pilot: string, m: number, within: number): string => A.plan({ craft: c, ref, pilot, from: "HRYR", to: "HKNW", leave: day0 + m * 60, deadline: day0 + (m + within) * 60, endurance_s: 300 * 60, souls: 3, by: "grace" }).id!;
    [[-4, 9, 96, 6], [-3, 12, 101, 7], [-2, 10, 98, 5]].forEach(([d, out, up, inn], i) => {                                          // three flights whose pilots confirmed their logs
      const m = d! * 1440 + 480, id = plan(a, `F-20${i + 1}`, "Paul", m, 150); at(m + out!); A.start(id, this.now, "grace"); at(m + out! + up! + inn!); const down = this.now - inn! * 60; A.land(id, down, "grace");
      A.writeLog(id, { off_stand: day0 + m * 60, take_off: down - up! * 60, landing: down, on_stand: this.now, landings: 1, night_s: 0 }, "Paul"); A.confirmLog(id, "Paul");
    });
    const f1 = plan(a, "F-204", "Paul", 540, 130); at(550); A.start(f1, this.now, "grace"); const f2 = plan(b, "F-205", "Chantal", 420, 150); at(425); A.start(f2, this.now, "grace"); at(600); plan(b, "F-206", "Chantal", 780, 150);
    const hours = (wind: number, cloud: number) => Array.from({ length: 16 }, (_, i) => ({ t: day0 + (6 + i) * VF_H, wind_mms: wind, visibility_m: 9999, cloud_base_m: cloud })), made = day0 + 5 * VF_H, source = this.t("vf_sample_source");
    A.setForecast("HRYR", { source, made, hours: hours(4000, 1200) }); A.setForecast("HKNW", { source, made, hours: hours(5000, 300) });
    // both sample airfields, and a position every five minutes of the two flights in the air; the older one stopped speaking after an hour
    const K: LocPlace = [-1_968_600, 30_139_500], N: LocPlace = [-1_319_200, 36_927_500]; this.book.set("HRYR", K, "grace"); this.book.set("HKNW", N, "grace"); this.kept.clear();
    for (const [c, off, last] of [[a, 550, 600], [b, 425, 485]] as const) this.kept.set(c, Array.from({ length: Math.floor((last - off) / 5) + 1 }, (_, i) => ({ device: c, seq: i, t: day0 + (off + i * 5) * 60, lat: Math.round(K[0] + (N[0] - K[0]) * i * 5 / 98), lon: Math.round(K[1] + (N[1] - K[1]) * i * 5 / 98), acc_m: 15, state: "ok" as const })));
    const g = this.pg.P; for (const [n, at] of [["HRYR", K], ["HKNW", N]] as const) if (!g.places.some((x) => x.name === n)) g.place("grace", n, at, n === "HRYR" ? this.t("vf_x_note_air") : "");
    plan(b, "F-207", "Chantal", 940, 100);                                                                                          // ten minutes after F-206 must be down: the day shows that they do not fit
    this.f["here"] = "-1.97, 30.13"; this.f["reach"] = "120"; this.gr.sample();
    this.hear("aircraft_json", '{"aircraft":[{"hex":"06a1e3","flight":"SAMPLE1","alt_baro":12000,"gs":301,"track":80,"lat":-1.81,"lon":30.61,"seen_pos":4},{"hex":"04c0f1","flight":"SAMPLE2","alt_baro":35000,"gs":455,"track":172,"lat":-2.42,"lon":29.72,"seen_pos":1}]}');
  }
}
/** Three made-up ships on the sample's lake, as a receiver would write them (tools/broadcasts_vectors.py sentence). */
const VF_SHIPS = "!AIVDM,1,1,,A,H:2idqA<4m0hF0tpD00000000000,0*60\n!AIVDM,1,1,,A,1:2idq@01DRM3hQwr903Q2lt0000,0*37\n!AIVDM,1,1,,A,H9L`CBQ<4m0hF1ALt00000000000,0*28\n!AIVDM,1,1,,A,19L`CBP00jRN:4Qwv:l3Q2lt0000,0*65\n!AIVDM,1,1,,A,1:3fgsh01hRL<61whW`3Q2lt0000,0*28";
