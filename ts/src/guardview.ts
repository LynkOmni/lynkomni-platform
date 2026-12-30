/** LynkGuard in the browser (section 7B; catalog/protection.v1.json things, loans, backup, finder and evidence): what you protect, lending a
 *  vehicle, the second tracker, lost things and the owner's evidence pack. Pages are drawn only here, from LynkGuard's engines
 *  (ts/src/guardlive.ts and ts/src/guardcare.ts), which work on their own with no other LynkOmni product. Where each
 *  thing last was is shown on LynkMap to the owner and the manager only, never to a driver, and each look is written down. Words
 *  live in web/office (prefix gd_). The host binds data-act (of:gd:...) and data-in (of:gd:...). */
import { GUARDING } from "./guarding.generated.js";
import { LiveGuard } from "./guardlive.js";
import type { GdPerson, GdRes } from "./guardlive.js";
import { LiveGuardCare } from "./guardcare.js";
import { LiveFinder } from "./finder.js";
import type { FnFix, FnPlace } from "./finder.js";
import { vfPlace } from "./seaairview.js";
import type { GcHealth, GcLimits, GcLoan, GcThing } from "./guardcare.js";
import { noticeHtml } from "./errorbox.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlMark, PlShow } from "./placemap.js";
import type { LocKept, LocPlace } from "./location.js";
import { tkAt, tkLast, tkReplay, tkWays } from "./trackmap.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { GX_WHY, GuardPlusPages } from "./guardplusview.js";
import { GVS_WHY, GuardVisitPage } from "./guardvisitview.js";
import type { GvsHost } from "./guardvisitview.js";
import { maGuard } from "./moveassist.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface GvCtx { t: Tf; icon: (id: string) => string; today: string; /** Minutes between UTC and the business's own time. */ offset?: () => number; /** LynkMotion's own word on a vehicle of this name, when the business uses it: read, never entered again. */ health?: (unit: string) => GcHealth | null; /** The recalls LynkMotion already knows, read only. */ recalls?: NonNullable<GvsHost["motion"]>; /** LynkMap's places of one kind around a point. */ near?: NonNullable<GvsHost["near"]> }
export const GD_PAGES = ["gd_things", "gd_lending", "gd_trackers", "gd_finding", "gd_areas", "gd_file", "gd_care", "gd_evidence"] as const;
const gdvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GV_STAFF: readonly (GdPerson & { word: string; role_word: string })[] = [{ id: "grace", role: "owner", word: "of_sample_staff_1", role_word: "of_role_owner" }, { id: "eric", role: "manager", word: "of_sample_staff_2", role_word: "of_role_manager" }];
/** An animal walks about, so it is added with its area below and is not offered in this table. */
const GV_TYPES = (Object.keys(GUARDING.things.types) as GcThing[]).filter((x) => GUARDING.things.types[x].moved_m !== null);
const GDV_WHY = new Set(["adult_only", "lent_then", "not_agreed", "odometer", "tracker", "distance", "loan_time", "hours", "number", "driver", "tag", "lent_now", "lost_now"]);
const GV_DAY = 86_400, GV_FIRST_S = 300;                              // the first tracker's usual pace while standing still
const gdvDay = (d: string): number | null => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? t / 1000 : null; };
const gvInt = (s: string): number => (/^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN);
const gvHour = (s: string): number | null => { const m = /^(\d{1,2}):(\d\d)$/.exec(s.trim()); const n = m ? Number(m[1]) * 60 + Number(m[2]) : NaN; return m && Number(m[2]) < 60 && n <= 1440 ? n : null; };

const F0 = (x: FnPlace[] | null): FnPlace[] => x ?? [];

export class GuardView {
  who = "grace"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; open = "";
  f: Record<string, string> = {};
  now: number;
  private people: GdPerson[] = [...GV_STAFF];
  private G: LiveGuard; private K: LiveGuardCare; private F: LiveFinder; private seen: Record<string, FnFix[]> = {}; private spots: FnPlace[] = [];
  private pack: ReturnType<LiveGuardCare["evidence"]> = null;
  constructor(private c: GvCtx) { this.now = (gdvDay(c.today) ?? 0) + 10 * 3600; this.G = new LiveGuard(this.people, () => this.now); this.K = this.make(); this.F = this.search(); }
  /** Own areas and limits, police details, who to call and papers (ts/src/guardplus.ts). */
  Xp!: GuardPlusPages; /** Recalls, the garage and places nearby (ts/src/guardvisit.ts). */ Vp!: GuardVisitPage;
  private make(): LiveGuardCare { const host: GvsHost = { t: this.t, esc: gdvEsc, f: this.f, who: () => this.who, boss: () => this.boss(), drivers: () => [...new Set(this.K?.loans.map((l) => l.driver) ?? [])], kept: (u) => this.kept?.get(u) ?? [], map: () => this.chart.html(), field: (...a) => this.field(...a), select: (...a) => this.select(...a), btn: (...a) => this.btn(...a), table: (...a) => this.table(...a), section: (...a) => this.section(...a), top: (p) => this.top(p), when: (x) => this.when(x), said: (r, w) => this.said(r, w), sample: () => this.sampleOn, offset: () => this.c.offset?.() ?? 0, look: (unit) => { this.looks.push({ who: this.who, unit, t: this.now }); }, ...(this.c.near ? { near: this.c.near } : {}), ...(this.c.recalls ? { motion: this.c.recalls } : {}) }; this.Xp = new GuardPlusPages(host, this.G); this.Vp = new GuardVisitPage(host, this.G); return new LiveGuardCare(this.G, () => undefined, (u) => this.c.health?.(u) ?? null); }
  /** The locked places are opened on this device alone; here the sample's own. A driver who has the thing on time is never searched for. */
  private search(): LiveFinder { return new LiveFinder(this.G, (tag) => this.seen[tag] ?? [], (u) => { const l = this.K.live(u); return !!l && l.until > this.now; }); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveGuardCare { return this.K; }
  reset(): void { this.note = null; this.open = ""; this.finding = ""; this.spots = []; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private name(id: string): string { const s = GV_STAFF.find((p) => p.id === id); return s ? this.t(s.word) : id; }
  private boss(): boolean { return GV_STAFF.some((p) => p.id === this.who); }
  private when(s: number): string { return new Date((s + (this.c.offset?.() ?? 0) * 60) * 1000).toISOString().slice(0, 16).replace("T", " "); }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button class="${cls}" data-act="of:gd:${gdvEsc(act)}"${more}>${gdvEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, eg: string, more = ""): string {
    return `<label class="of-field" for="${id}"><span>${gdvEsc(this.t(label))}</span><input id="${id}" data-in="of:gd:f:${key}" autocomplete="off" value="${gdvEsc(this.f[key] ?? "")}" placeholder="${gdvEsc(this.t("of_grid_eg", { x: eg }))}"${more}></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${gdvEsc(this.t(label))}</span><select id="${id}" data-in="of:gd:f:${key}">${opts.map(([a, b]) => `<option value="${gdvEsc(a)}"${a === v ? " selected" : ""}>${gdvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${gdvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${gdvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${gdvEsc(title)}</h2>${rule ? `<p class="note">${gdvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private top(page: string): string {
    const n = !this.note ? "" : this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const seats: [string, string][] = [...GV_STAFF.map((p) => [p.id, `${this.t(p.word)} · ${this.t(p.role_word)}`] as [string, string]), ...[...new Set(this.K.loans.map((l) => l.driver))].map((d) => [d, `${d} · ${this.t("gd_driver")}`] as [string, string])];
    const who = `<label class="of-field acl-who" for="gdWho"><span>${gdvEsc(this.t("acl_working_as"))}</span><select id="gdWho" data-in="of:gd:who">${seats.map(([a, b]) => `<option value="${gdvEsc(a)}"${a === this.who ? " selected" : ""}>${gdvEsc(b)}</option>`).join("")}</select></label>`;
    const clock = this.sampleOn ? `<p class="note">${gdvEsc(this.when(this.now))}</p><div class="acl-acts">${this.btn("tick:3600", "sd_hour_later")}${this.btn(`tick:${GV_DAY}`, "sd_day_later")}</div>` : "";
    return `<h1>${gdvEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${gdvEsc(this.t("gd_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${clock}${n}<p class="note">${gdvEsc(this.t(`gd_rule_${page.slice(3)}`))}</p>`;
  }
  private said(r: GdRes, word = "acl_ok_kept"): boolean {
    this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, ...this.why(r.why ?? "") };
    return r.ok;
  }
  private why(w: string): { text: string; how?: string } {
    if (GX_WHY[w]) return { text: this.t(GX_WHY[w]!) }; if (GVS_WHY[w]) return { text: this.t(GVS_WHY[w]!) };
    if (w === "not_allowed" || w === "no_loan" || w === "other_side") return { text: this.t("sd_why_state"), how: this.t("fd_ask_manager") };
    if (w === "unsafe") return { text: this.t("dv_why_unsafe") };
    if (w === "too_early" || w === "too_late") w = "loan_time"; else if (w === "speed") w = "number";
    return { text: this.t(w === "time" ? "cm_why_day" : GDV_WHY.has(w) ? `gd_why_${w}` : "sd_why_state") };
  }
  private things(): [string, string][] { return this.G.items.filter((i) => i.kind !== "animal").map((i) => [i.unit, i.unit]); }

  // ---- on the map --------------------------------------------------------------------------------------------------------------
  /** Positions by thing, as its tracker sent them; where watching began counts while nothing newer came. */
  kept = new Map<string, LocKept[]>(); readonly looks: { who: string; unit: string; t: number }[] = [];
  private book = new PlaceBook(); private chart = new PlaceMap((k, v) => this.t(k, v), "of:gd", "gdMap", () => this.book, () => this.onMap());
  private onMap(): PlShow | null {
    if (!this.boss()) return null; const marks: PlMark[] = [], one = this.G.item(this.chart.chosen);
    for (const i of this.G.items) {
      const x = tkLast(this.kept.get(i.unit) ?? []), at: LocPlace | null = x ? tkAt(x) : i.armed ? i.armed.place : null, t = x?.t ?? i.armed?.t ?? 0; if (!at) continue;
      marks.push({ key: i.unit, at, layer: "own", place: "", text: i.unit, name: `${i.unit}, ${this.t(i.theft ? "gd_stolen" : `gd_ty_${this.types[i.unit] ?? "car"}`)}, ${this.t("vf_heard", { n: Math.max(0, Math.floor((this.now - t) / 60)) })}` });
    }
    if (!marks.length) return null; const way = one ? this.kept.get(one.unit) ?? [] : [];
    return { title: "gdm_title", rule: "gdm_rule", marks, ways: tkWays(way), replay: tkReplay(way), layers: [{ id: "own", name: this.t("of_page_gd_things") }, { id: "areas", name: this.t("vfm_areas") }],
      zones: this.G.items.flatMap((i) => (i.zone && i.zone.shape !== "corridor" ? [{ zone: i.zone, layer: "areas" }] : [])).concat(this.Xp.zones()).filter((z, n, all) => all.findIndex((y) => JSON.stringify(y.zone) === JSON.stringify(z.zone)) === n),
      card: (u) => { const i = this.G.item(u), x = tkLast(this.kept.get(u) ?? []), t = x?.t ?? i?.armed?.t; return i ? `<p><strong>${gdvEsc(u)}</strong> · ${gdvEsc(this.t(i.theft ? "gd_stolen" : this.K.live(u) ? "gd_lent" : i.armed || i.kind === "animal" ? "gd_watched" : "gd_resting"))}${t === undefined ? "" : `<br><span class="note">${gdvEsc(this.t("vf_heard", { n: Math.max(0, Math.floor((this.now - t) / 60)) }))}</span>`}</p>` : ""; } };
  }

  /** The places of the lost thing that is open, newest first, on LynkMap. */
  private findMap = new PlaceMap((k, v) => this.t(k, v), "of:gd:fm", "gdfMap", () => this.book, () => this.onFind());
  private onFind(): PlShow | null {
    if (!this.spots.length) return null; const say = (x: FnPlace): string => this.when(x.until);
    return { title: "gd_f_map", rule: "gd_f_map_rule", ways: this.spots.length > 1 ? [{ pts: [...this.spots].reverse().map((x): LocPlace => [x.lat, x.lon]), gap: true }] : [],
      marks: this.spots.map((x, i) => ({ key: `s${i}`, at: [x.lat, x.lon] as LocPlace, layer: "own", place: "", text: i ? "" : this.finding, name: `${this.finding}, ${say(x)}` })), layers: [{ id: "own", name: this.t("gd_f_map") }],
      card: (k) => { const x = this.spots[Number(k.slice(1))]; return x ? `<p><strong>${gdvEsc(this.finding)}</strong> · ${gdvEsc(say(x))}</p>` : ""; } };
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (!this.G.items.length && page !== "gd_things") return `${this.top(page)}<div class="of-empty"><p>${gdvEsc(this.t("sd_none"))}</p><p class="note">${gdvEsc(this.t("gd_first"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    return page === "gd_things" ? this.thingsPage() : page === "gd_lending" ? this.lendingPage() : page === "gd_trackers" ? this.trackersPage() : page === "gd_finding" ? this.findingPage() : page === "gd_areas" ? this.Xp.areasPage() : page === "gd_file" ? this.Xp.filePage() : page === "gd_care" ? this.Vp.page() : page === "gd_evidence" ? this.evidencePage() : "";
  }

  private tg = new DataGrid("gd", [], 0); private tgWhy: (string | null)[] = []; private types: Record<string, GcThing> = {};
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "name", label: "gd_thing", kind: "text", example: "Van 7" }, { key: "type", label: "ex_col_kind", kind: "choice", options: GV_TYPES.map((x) => [x, this.t(`gd_ty_${x}`)]) }, { key: "m", label: "gd_distance", kind: "text" }];
    const g = new DataGrid("gd", cols, 0);
    g.rows = this.tg.rows.length ? this.tg.rows : [{ name: "", type: "", m: "" }, { name: "", type: "", m: "" }];
    (g as unknown as { pasted: string }).pasted = (this.tg as unknown as { pasted: string }).pasted ?? "";
    this.tg = g; return g;
  }
  private saveThings(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    let good = 0;
    for (const r of rows) {
      const unit = (r["name"] ?? "").trim(), type = (r["type"] || "car") as GcThing, m = (r["m"] ?? "").trim();
      const res = !unit ? { ok: false, why: "name" } : this.K.protectThing({ unit, type, by: this.who, ...(m ? { moved_m: gvInt(m) } : {}) });
      if (res.ok) { good++; this.types[unit] = type; } else { keep.push(r); why.push(res.why === "name" ? "crl_why_name" : res.why === "distance" ? "gd_why_distance" : "sd_why_state"); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.tgWhy = why;
    if (!rows.length) this.note = { ok: false, text: this.t("crl_why_name") };
    else this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  /** Several animals that share one area, saved together: a name already used by something else is never taken over. */
  private saveHerd(): void {
    const f = this.f, names = [...new Set((f["hn"] ?? "").split(/[,;،、，]/).map((x) => x.trim()).filter(Boolean))], at = vfPlace(f["hm"] ?? ""), far = gvInt(f["hf"] ?? "");
    if (!names.length) { this.note = { ok: false, text: this.t("crl_why_name") }; return; }
    if (names.some((u) => { const i = this.G.item(u); return i && i.kind !== "animal"; })) { this.note = { ok: false, text: this.t("dv_why_name") }; return; }
    for (const unit of names) {
      const res = at ? this.K.protectThing({ unit, type: "animal", zone: { shape: "circle", lat: at[0], lon: at[1], radius_m: far }, by: this.who }) : { ok: false, why: "zone" };
      if (!res.ok) { this.note = { ok: false, text: this.t(res.why === "zone" ? "gd_why_area" : "sd_why_state") }; return; }
      this.types[unit] = "animal";
    }
    for (const k of ["hn", "hm", "hf"]) f[k] = "";
    this.note = { ok: true, text: this.t("acl_rows_saved", { n: names.length }) };
  }
  private thingsPage(): string {
    const state = (u: string): string => { const i = this.G.item(u)!, l = this.K.live(u); return i.theft ? `<strong>${gdvEsc(this.t("gd_stolen"))}</strong>` : gdvEsc(l ? `${this.t("gd_lent")} · ${l.driver}` : this.t(i.armed || i.kind === "animal" ? "gd_watched" : "gd_resting")); };
    const care = (u: string): string => { const h = this.K.healthOf(u); return h ? `<div class="note">LynkMotion: ${gdvEsc(this.t(h.unsafe ? "dv_why_unsafe" : h.service === "due" ? "dv_service_due" : h.service === "soon" ? "dv_service_soon" : "dv_all_good"))}</div>` : ""; };
    const told = (u: string): string => { const a = this.G.alarms.filter((x) => x.unit === u && !x.ended).at(-1); return a ? `<div><strong>${gdvEsc(this.t(`gd_a_${a.alarm}`))}</strong> · ${gdvEsc(this.when(a.t))}</div>` : ""; };
    const mine = (u: string): string => { const a = this.G.alarms.filter((x) => x.unit === u && !x.ended).at(-1); return a ? `<button class="link" data-act="of:gd:mine:${gdvEsc(a.id)}">${gdvEsc(this.t("gd_was_me", { name: this.name(this.who) }))}</button>` : ""; };
    const rows = this.G.items.map((i) => [`<strong>${gdvEsc(i.unit)}</strong>`, gdvEsc(this.t(`gd_ty_${this.types[i.unit] ?? "car"}`)), gdvEsc(String(i.kind === "animal" && i.zone?.shape === "circle" ? i.zone.radius_m : i.moved_m)), `<div>${state(i.unit)}</div>${told(i.unit)}${care(i.unit)}`, this.boss() ? mine(i.unit) + this.btn(`theft:${i.theft ? "off" : "on"}:${this.G.items.indexOf(i)}`, i.theft ? "gd_is_back" : "gd_mark_stolen", "link") : ""]);
    const add = this.boss() ? this.section(this.t("gd_add"), `${this.grid().html(this.c.t, gdvEsc, "of:gd:grid", this.tgWhy)}<div class="acl-acts">${this.btn("savethings", "acl_save", "primary")}${this.G.items.length ? "" : this.btn("sample", "so_load_sample")}</div>`) + this.section(this.t("gd_herd"), `<div class="acl-form">${this.field("gdHn", "hn", "gd_herd_names", this.t("gd_herd_eg"))}${this.field("gdHm", "hm", "gd_herd_mid", "-1.95, 30.06", ' dir="ltr"')}${this.field("gdHf", "hf", "gd_herd_far", "600", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("herd", "acl_save")}</div>`, "gd_herd_rule") : "";
    return `${this.top("gd_things")}${rows.length ? this.table(["gd_thing", "ex_col_kind", "gd_distance", "of_col_state", "of_col_action"], rows, [2]) : `<div class="of-empty"><p>${gdvEsc(this.t("sd_none"))}</p><p class="note">${gdvEsc(this.t("gd_first"))}</p></div>`}${this.chart.html()}${this.help()}${add}`;
  }
  /** LynkAssist's skill in LynkGuard: what each open alarm asks of the owner, in order. */
  private help(): string {
    const open = this.boss() ? this.G.items.flatMap((i) => { const a = maGuard(this.G, i.unit); return a ? [[i.unit, a] as const] : []; }).slice(0, 5) : [];
    if (!open.length) return "";
    return this.section(this.t("of_page_acc_assist"), `${open.map(([u, a]) => `<p><strong>${gdvEsc(u)}</strong> · ${gdvEsc(this.t(`gd_a_${a.alarm}`))}</p><ol class="rows">${a.steps.map((s) => `<li><span>${gdvEsc(this.t(`la_g_${s}`))}</span></li>`).join("")}</ol>`).join("")}<p class="note">${gdvEsc(this.t("la_never_guard"))}</p>`);
  }

  private loanState(l: GcLoan): string { return l.ended ? "fa_ls_ended" : l.back ? "gd_is_back" : l.out ? "gd_st_out" : l.agreed !== null ? "of_agreed" : "gd_st_waiting"; }
  private limits(x: GcLimits): string {
    const h = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`, out: string[] = [];
    if (x.hours) out.push(`${h(x.hours.from_min)} – ${h(x.hours.to_min)}`);
    if (x.max_mms !== null) out.push(`${Math.round(x.max_mms * 9 / 2500)} km/h`);
    return out.join(" · ") || this.t("so_no_limit");
  }
  private lendingPage(): string {
    const mine = this.K.loans.filter((l) => this.boss() || l.driver === this.who);
    const rows = mine.map((l) => [`<strong>${gdvEsc(l.unit)}</strong><br><span class="note">${gdvEsc(this.t(`gd_k_${l.kind}`))}</span>`, gdvEsc(l.driver), gdvEsc(`${this.when(l.from).slice(0, 10)} – ${this.when(l.until - 1).slice(0, 10)}`),
      `${gdvEsc(this.t(this.loanState(l)))}${l.breaches.length && !l.ended ? `<br><strong>${gdvEsc(this.t(`gd_b_${l.breaches.at(-1)!.what}`))}</strong>` : ""}`, this.btn(`open:${l.id}`, "sd_open", "link")]);
    const lend = this.boss() ? this.section(this.t("gd_lend"), `<div class="acl-form">${this.select("gdUnit", "unit", "gd_thing", this.things())}${this.select("gdKind", "kind", "ex_col_kind", GUARDING.loans.kinds.map((k) => [k, this.t(`gd_k_${k}`)]))}${this.field("gdDriver", "driver", "gd_driver", "Paul")}${this.field("gdFrom", "from", "fa_col_from", this.c.today)}${this.field("gdUntil", "until", "gl_f_until", this.c.today)}${this.field("gdH1", "h1", "gd_from_hour", "06:00")}${this.field("gdH2", "h2", "gd_to_hour", "22:00")}${this.field("gdMax", "max", "gd_max_speed", "90", ' inputmode="numeric"')}</div>
      <label class="of-check"><input type="checkbox" data-act="of:gd:adult"${this.f["adult"] ? " checked" : ""}><span>${gdvEsc(this.t("gd_adult"))}</span></label><div class="acl-acts">${this.btn("lend", "gd_ask_driver", "primary")}</div>`) : "";
    return `${this.top("gd_lending")}${this.open ? this.loanPart(this.open) : ""}${rows.length ? this.table(["gd_thing", "gd_driver", "fa_col_from", "of_col_state", "of_col_action"], rows) : `<p class="note">${gdvEsc(this.t("sd_none"))}</p>`}${lend}`;
  }
  private loanPart(id: string): string {
    const l = this.K.loan(id);
    if (!l || (!this.boss() && l.driver !== this.who)) return "";
    const told = this.K.told(id, l.driver), wrote = (which: "out" | "back"): string => { const x = l[which]; if (!x) return "";
      const mayAgree = !x.agreed && (x.by === l.driver ? this.boss() : this.who === l.driver);
      return `<p><strong>${gdvEsc(this.t(which === "out" ? "gd_st_out" : "gd_is_back"))}</strong> · ${gdvEsc(this.when(x.t))} · ${gdvEsc(`${x.odo_km} km`)}${x.note ? ` · ${gdvEsc(x.note)}` : ""}<br><span class="note">${gdvEsc(this.name(x.by))}${x.agreed ? ` · ${gdvEsc(this.t("of_agreed"))}: ${gdvEsc(this.name(x.agreed))}` : ""}</span></p>${mayAgree ? `<div class="acl-acts">${this.btn(`confirm:${which}`, "gd_agree")}</div>` : ""}`; };
    const breaches = l.breaches.map((b) => `<p>${gdvEsc(this.when(b.t))} · <strong>${gdvEsc(this.t(`gd_b_${b.what}`))}</strong></p>`).join("");
    const over = l.ended || l.back, form = over || (l.agreed === null) ? "" : `<div class="acl-form">${this.field("gdOdo", "odo", "gd_odometer", "48200", ' inputmode="numeric"')}${this.field("gdNote", "note", "fa_f_note", this.t("gd_hint_note"))}</div><div class="acl-acts">${this.btn(l.out ? "giveback" : "take", l.out ? "gd_is_back" : "gd_take", "primary")}</div>`;
    const end = !over && this.boss() ? `<div class="acl-form">${this.field("gdWhy", "why", "acl_f_reason", this.t("ct_hint_reason"))}</div><div class="acl-acts">${this.btn("endloan", "gd_end")}</div>` : "";
    return this.section(`${l.unit} · ${l.driver}`, `<p>${gdvEsc(this.t(this.loanState(l)))} · ${gdvEsc(this.limits(l.limits))}</p>${told ? `<p class="note">${gdvEsc(this.t("gd_told", { n: told.trackers }))}</p>` : ""}${wrote("out")}${wrote("back")}${l.out && l.back ? `<p>${gdvEsc(this.t("gd_driven", { n: l.back.odo_km - l.out.odo_km }))}</p>` : ""}${l.ended ? `<p class="note">${gdvEsc(l.ended.reason)}</p>` : ""}${breaches}
      ${!over && l.agreed === null && this.who === l.driver ? `<div class="acl-acts">${this.btn("agree", "gd_agree", "primary")}</div>` : ""}${form}${end}<div class="acl-acts">${this.btn("close", "gr_close", "link")}</div>`);
  }

  private trackersPage(): string {
    if (!this.boss()) return `${this.top("gd_trackers")}<p class="note">${gdvEsc(this.t("fd_ask_manager"))}</p>`;
    const rows = this.K.trackers.map((x) => { const l = this.K.pairLook(x.unit, GV_FIRST_S)!;
      const says = l.main && l.second ? "gd_both" : l.main ? "gd_second_silent" : l.use ? "gd_took_over" : "gd_none_speaks";
      return [`<strong>${gdvEsc(x.unit)}</strong>`, gdvEsc(x.main), `${gdvEsc(x.backup)}<br><span class="note">${gdvEsc(this.K.hint(x.unit, this.who) ?? "")}</span>`, `${l.main && l.second ? gdvEsc(this.t(says)) : `<strong>${gdvEsc(this.t(says))}</strong>`}${x.battery === null ? "" : `<br>${l.low ? "<strong>" : ""}${gdvEsc(this.t("gd_battery", { n: x.battery }))}${l.low ? "</strong>" : ""}`}`]; });
    const add = this.section(this.t("gd_pair"), `<div class="acl-form">${this.select("gdTu", "tu", "gd_thing", this.things())}${this.field("gdTm", "tm", "gd_main", "TRK 1042")}${this.field("gdTb", "tb", "of_page_gd_trackers", "TRK 2217")}${this.field("gdTe", "te", "gd_every", "24", ' inputmode="numeric"')}${this.field("gdTh", "th", "gd_where", this.t("gd_hint_where"))}</div><div class="acl-acts">${this.btn("pair", "acl_save", "primary")}</div>`);
    return `${this.top("gd_trackers")}${rows.length ? this.table(["gd_thing", "gd_main", "of_page_gd_trackers", "of_col_state"], rows) : `<p class="note">${gdvEsc(this.t("sd_none"))}</p>`}${add}`;
  }

  finding = "";
  private findingPage(): string {
    if (!this.boss()) return `${this.top("gd_finding")}<p class="note">${gdvEsc(this.t("fd_ask_manager"))}</p>`;
    const F = this.F, rows = F.tags.map((x, i) => [`<strong>${gdvEsc(x.unit)}</strong>`, gdvEsc(x.tag), x.lost ? `<strong>${gdvEsc(this.t("gd_f_since", { t: this.when(x.lost.t) }))}</strong>` : gdvEsc(x.back ? this.t("gd_f_back", { t: this.when(x.back.t) }) : this.t("gd_f_safe")),
      x.lost ? this.btn(`look:${i}`, "gd_f_look", "link") + this.btn(`back:${i}`, "gd_is_back", "link") : this.btn(`lost:${i}`, "gd_f_mark", "link")]);
    const one = F.of(this.finding)?.lost ? this.finding : "", list = !one ? "" : this.spots.length
      ? this.findMap.html() + this.section(one, this.table(["gd_f_seen", "gd_f_times", "wh_col_where"], this.spots.map((x) => [gdvEsc(this.when(x.until)), String(x.times), `<span dir="ltr">${(x.lat / 1e6).toFixed(5)}, ${(x.lon / 1e6).toFixed(5)}</span> · ${gdvEsc(this.t("gd_f_close", { n: x.acc_m }))}`]), [1]), "gd_f_care")
      : this.section(one, `<p>${gdvEsc(this.t("gd_f_none"))}</p>`);
    const add = this.section(this.t("gd_f_add"), `<div class="acl-form">${this.select("gdFu", "fu", "gd_thing", this.things())}${this.field("gdFt", "ft", "gd_f_tag", "TAG 3301")}</div><div class="acl-acts">${this.btn("tagon", "acl_save", "primary")}</div>`);
    return `${this.top("gd_finding")}${rows.length ? this.table(["gd_thing", "gd_f_tag", "of_col_state", "of_col_action"], rows) : `<p class="note">${gdvEsc(this.t("sd_none"))}</p>`}${list}${add}`;
  }
  private lookNow(): void { this.findMap.chosen = ""; this.spots = F0(this.F.look(this.finding, this.who)); }

  private evidencePage(): string {
    if (this.who !== "grace") return `${this.top("gd_evidence")}<p class="note">${gdvEsc(this.t("acl_why_owner_only"))}</p>`;
    const p = this.pack?.pack as { unit: string; from: number; to: number; alarms: { alarm: string; t: number; ended: { by: string } | null }[]; links: { to: string; ends: number }[]; safe_stops: unknown[]; lent: unknown[]; theft: { since: number } | null; protection: { moved_m: number; trackers: number } } | undefined;
    const shown = p && this.pack ? this.section(`${p.unit} · ${this.when(p.from).slice(0, 10)} – ${this.when(p.to - 1).slice(0, 10)}`, `${this.table(["fa_col_name", "of_col_state"], [
      [gdvEsc(this.t("gd_distance")), gdvEsc(String(p.protection.moved_m))], [gdvEsc(this.t("of_page_gd_trackers")), gdvEsc(this.t(p.protection.trackers === 2 ? "acl_yes" : "fa_no"))],
      [gdvEsc(this.t("gd_stolen")), gdvEsc(p.theft ? this.when(p.theft.since) : this.t("fa_no"))],
      ...p.alarms.map((a) => [gdvEsc(this.t(`gd_a_${a.alarm}`)), `${gdvEsc(this.when(a.t))}${a.ended ? ` · ${gdvEsc(this.t("gd_was_me", { name: this.name(a.ended.by) }))}` : ""}`]),
      ...p.links.map((l) => [gdvEsc(this.t("gd_link")), gdvEsc(`${l.to} · ${this.when(l.ends)}`)]), [gdvEsc(this.t("gd_times_lent")), gdvEsc(String(p.lent.length))]])}<p class="note">${gdvEsc(this.t("gl_col_fingerprint"))}: <span data-names="off">${gdvEsc(this.pack.fingerprint)}</span></p>`) : "";
    return `${this.top("gd_evidence")}<div class="of-form"><div class="acl-form">${this.select("gdEu", "eu", "gd_thing", this.things())}${this.field("gdE1", "e1", "fa_col_from", this.c.today)}${this.field("gdE2", "e2", "gl_f_until", this.c.today)}</div><div class="acl-acts">${this.btn("evidence", "gd_make", "primary")}</div></div>${shown}`;
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    this.people = [...GV_STAFF]; this.G = new LiveGuard(this.people, () => this.now); const K = this.K = this.make(), t0 = this.now = (gdvDay(this.c.today) ?? 0) + 10 * 3600;
    for (const [u, y] of [["Van 7", "van"], ["Motorbike 3", "motorbike"], ["Trailer 2", "trailer"], ["Drill 12", "tool"], ["Van 4", "van"]] as [string, GcThing][]) { K.protectThing({ unit: u, type: y, by: "grace" }); this.types[u] = y; }
    const yard: Record<string, LocPlace> = { "Motorbike 3": [-1_283_200, 36_821_900], "Trailer 2": [-1_286_900, 36_817_400], "Drill 12": [-1_287_300, 36_817_800] }; this.kept.clear();
    for (const [u, at] of Object.entries(yard)) this.G.arm(u, at, "grace");
    const day = Math.floor(t0 / GV_DAY) * GV_DAY - (this.c.offset?.() ?? 0) * 60;
    K.pair({ unit: "Van 7", main: "TRK 1042", backup: "TRK 2217", every_s: GV_DAY, hint: this.t("gd_hint_where"), by: "grace" });
    K.pair({ unit: "Motorbike 3", main: "TRK 1043", backup: "TRK 2218", every_s: 6 * 3600, hint: this.t("gd_hint_where"), by: "grace" });
    const a = K.lend({ unit: "Van 7", kind: "rental", driver: "Paul", adult: true, from: day, until: day + 2 * GV_DAY, by: "eric", limits: { hours: { from_min: 360, to_min: 1320, offset_min: this.c.offset?.() ?? 0 }, max_mms: 25_000 } }).id!;
    K.agree(a, "Paul"); K.take(a, "eric", 48_200, this.t("gd_hint_note"));
    K.lend({ unit: "Motorbike 3", kind: "work", driver: "Chantal", adult: true, from: day + GV_DAY, until: day + 2 * GV_DAY, by: "eric" });
    // two cows in a field of 600 m; one walks out of it (1 000 micro-degrees north are about 111 m)
    for (const u of ["Cow 12", "Cow 15"]) { K.protectThing({ unit: u, type: "animal", zone: { shape: "circle", lat: -1_330_000, lon: 36_780_000, radius_m: 600 }, by: "grace" }); this.types[u] = "animal"; }
    this.kept.set("Cow 12", [2, 3, 7, 8].map((q, i) => ({ device: "Cow 12", seq: i, t: t0 + i * 600, lat: -1_330_000 + q * 1000, lon: 36_780_000, acc_m: 10, state: "ok" as const }))); this.G.watch("Cow 12", this.kept.get("Cow 12")!);
    this.kept.set("Cow 15", [{ device: "Cow 15", seq: 0, t: t0 + 1200, lat: -1_331_200, lon: 36_781_500, acc_m: 10, state: "ok" }]);
    // the lent van on its way through town, silent for a while in the middle
    this.kept.set("Van 7", [0, 5, 10, 15, 45, 50, 55].map((m, i) => ({ device: "TRK 1042", seq: i, t: t0 + m * 60, lat: -1_287_000 + m * 110, lon: 36_816_500 + m * 150, acc_m: 8, state: "ok" as const })));
    // the motorbike's first tracker falls silent and the second one still speaks
    this.now = t0 + 3600; K.heard("TRK 1042", this.now); K.heard("TRK 2217", this.now, 82); K.heard("TRK 2218", this.now, 18); K.pairState("Motorbike 3", GV_FIRST_S);
    // the drill disappeared from the yard: heard by three phones since, twice near the same corner
    this.F = this.search(); this.finding = ""; this.spots = []; const F = this.F, end = this.now; this.now -= 3 * 3600; const at = (m: number, lat: number, lon: number, acc_m: number): FnFix => ({ t: this.now + m * 60, lat, lon, acc_m });
    F.pair("Drill 12", "TAG 3301", "grace"); F.pair("Van 7", "TAG 3302", "grace"); F.pair("Trailer 2", "TAG 3303", "grace"); F.lost("Drill 12", "grace");
    this.seen = { "TAG 3301": [at(20, -1_285_100, 36_821_300, 18), at(95, -1_279_600, 36_826_800, 25), at(170, -1_279_700, 36_826_700, 9)] }; this.now = end;
    this.sampleOn = true; this.Xp.sample(); this.Vp.sample();
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:gd:")) return false;
    const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", f = this.f, K = this.K, l = K.loan(this.open);
    const fm = this.findMap.act(a, this.who); if (fm) return true;
    const on = this.chart.act(a, this.who); if (on) { this.Xp.here(this.chart.chosen); if (on.note) this.note = on.note; if (this.chart.chosen) this.looks.push({ who: this.who, unit: this.chart.chosen, t: this.now }); return true; }
    this.note = null;
    const day = (key: string): number | null => { const d = gdvDay((f[key] ?? "").trim()); return d === null ? null : d - (this.c.offset?.() ?? 0) * 60; };
    if (k === "sample") this.loadSample();
    else if (k === "x") this.Xp.act(p.slice(3).join(":"));
    else if (k === "v") this.Vp.act(p.slice(3).join(":"));
    else if (k === "tick") { this.now += Number(v); if (K.trackers.some((x) => x.unit === "Van 7")) K.heard("TRK 1042", this.now); K.lateNow(); for (const x of K.trackers) K.pairState(x.unit, GV_FIRST_S); }
    else if (k === "grid") { const n = this.grid().act(p.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "savethings") this.saveThings();
    else if (k === "herd") this.saveHerd();
    else if (k === "mine") this.said(this.G.itWasMe(v, this.who));
    else if (k === "theft") { const i = this.G.items[Number(p[4])]; if (i) this.said(this.G.theft(i.unit, v === "on", this.who)); }
    else if (k === "adult") f["adult"] = f["adult"] ? "" : "1";
    else if (k === "lend") {
      const from = day("from"), until = day("until"), h1 = (f["h1"] ?? "").trim(), h2 = (f["h2"] ?? "").trim(), m1 = gvHour(h1), m2 = gvHour(h2), max = (f["max"] ?? "").trim();
      if (!(f["driver"] ?? "").trim() || GV_STAFF.some((s) => s.id === (f["driver"] ?? "").trim())) { this.said({ ok: false, why: "driver" }); return true; }
      if ((h1 || h2) && (m1 === null || m2 === null)) { this.said({ ok: false, why: "hours" }); return true; }
      const r = from === null || until === null ? { ok: false, why: "time" } : K.lend({ unit: f["unit"] || (this.G.items[0]?.unit ?? ""), kind: (f["kind"] || "rental") as GcLoan["kind"], driver: f["driver"]!.trim(), adult: !!f["adult"], from, until: until + GV_DAY, by: this.who,
        limits: { hours: m1 !== null && m2 !== null ? { from_min: m1, to_min: m2, offset_min: this.c.offset?.() ?? 0 } : null, max_mms: max ? Math.floor(gvInt(max) * 2500 / 9) : null } });
      if (this.said(r, "acl_ok_kept")) { for (const x of ["driver", "from", "until", "h1", "h2", "max", "adult"]) f[x] = ""; this.open = (r as GdRes).id ?? ""; }
    }
    else if (k === "open") { this.open = v; f["odo"] = ""; f["note"] = ""; f["why"] = ""; }
    else if (k === "close") this.open = "";
    else if (k === "agree") this.said(K.agree(this.open, this.who));
    else if ((k === "take" || k === "giveback") && l) { if (this.said(k === "take" ? K.take(l.id, this.who, gvInt(f["odo"] ?? ""), f["note"] ?? "") : K.giveBack(l.id, this.who, gvInt(f["odo"] ?? ""), f["note"] ?? ""))) { f["odo"] = ""; f["note"] = ""; } }
    else if (k === "confirm") this.said(K.confirm(this.open, v === "back" ? "back" : "out", this.who));
    else if (k === "endloan") { const r = K.endLoan(this.open, this.who, f["why"] ?? ""); if (r.why === "reason_missing") this.note = { ok: false, text: this.t("ct_why_reason") }; else if (this.said(r)) f["why"] = ""; }
    else if (k === "pair") { const e = gvInt(f["te"] ?? ""); if (this.said(e >= 1 && e <= 168 ? K.pair({ unit: f["tu"] || (this.G.items[0]?.unit ?? ""), main: (f["tm"] ?? "").trim(), backup: (f["tb"] ?? "").trim(), every_s: e * 3600, hint: (f["th"] ?? "").trim(), by: this.who }) : { ok: false, why: "tracker" })) for (const x of ["tm", "tb", "te", "th"]) f[x] = ""; }
    else if (k === "tagon") { const u = f["fu"] || (this.things()[0]?.[0] ?? ""); if (this.said(this.F.pair(u, f["ft"] ?? "", this.who))) f["ft"] = ""; }
    else if (k === "lost" || k === "back" || k === "look") { const x = this.F.tags[Number(v)]; if (!x) return true;
      if (k === "look" || this.said(k === "lost" ? this.F.lost(x.unit, this.who) : this.F.back(x.unit, this.who))) { this.finding = k === "back" ? "" : x.unit; this.spots = []; if (k !== "back") this.lookNow(); } }
    else if (k === "evidence") { const from = day("e1"), to = day("e2"); this.pack = from === null || to === null ? null : K.evidence(f["eu"] || (this.G.items[0]?.unit ?? ""), from, to + GV_DAY, this.who); if (!this.pack) this.said({ ok: false, why: "time" }); }
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:gd:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; this.spots = []; this.finding = ""; return true; }
    if (k.startsWith("grid:")) { this.grid().input(k.slice(5), value); return false; }
    if (k.startsWith("f:")) this.f[k.slice(2)] = value;
    return false;
  }
}
