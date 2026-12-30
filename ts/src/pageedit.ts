/** What a business writes about its offers on LynkBooking (section 8; blueprint 64.12.12): the page bk_page, drawn inside BookView. What customers read on the full pages
 *  (ts/src/offerview.ts), what they can add with its price, and their questions before booking. Prices and times stay the service's own. Words bo_pg_ (web/office); the kinds and
 *  features are the customers' own words bc_of_ (web/bookcust), named here so that the page carries them. */
import type { BdPage } from "./bookcloud.js";
import type { BkAdd, BkService } from "./booklive.js";
import type { BookView } from "./bookview.js";
import { DataGrid } from "./datagrid.js";
import type { GridRow } from "./datagrid.js";
import { HouseEdit } from "./houseedit.js";
import { OFFERS } from "./offers.generated.js";
import { swFilm } from "./showlive.js";
import { WE_CAR, WheelEdit } from "./wheeledit.js";

export const PAGE_PAGES = ["bk_page"] as const;
type PgSvc = keyof typeof OFFERS.ways;
/** The kinds and features of catalog/offers.v1.json, as words. */
export const PAGE_WORDS = ["bc_of_h_at_home", "bc_of_h_audio", "bc_of_h_beginner", "bc_of_h_child_seat", "bc_of_h_described", "bc_of_h_evening", "bc_of_h_family", "bc_of_h_gluten_free", "bc_of_h_guide", "bc_of_h_halal", "bc_of_h_indoor", "bc_of_h_kitchen", "bc_of_h_large_screen", "bc_of_h_late_kitchen", "bc_of_h_music", "bc_of_h_online", "bc_of_h_outdoor", "bc_of_h_parking", "bc_of_h_pets", "bc_of_h_pick_up", "bc_of_h_private", "bc_of_h_quiet", "bc_of_h_screen", "bc_of_h_showers", "bc_of_h_signed", "bc_of_h_small_group", "bc_of_h_stage", "bc_of_h_standing", "bc_of_h_step_free", "bc_of_h_subtitles", "bc_of_h_terrace", "bc_of_h_three_d", "bc_of_h_vegan", "bc_of_h_view", "bc_of_h_water", "bc_of_h_wifi", "bc_of_h_women_only", "bc_of_k_action", "bc_of_k_adventure", "bc_of_k_african", "bc_of_k_animation", "bc_of_k_art", "bc_of_k_asian", "bc_of_k_cafe", "bc_of_k_car_care", "bc_of_k_comedy", "bc_of_k_comfort", "bc_of_k_concert", "bc_of_k_cooking", "bc_of_k_dance", "bc_of_k_day_trip", "bc_of_k_dentist", "bc_of_k_doctor", "bc_of_k_documentary", "bc_of_k_drama", "bc_of_k_electric", "bc_of_k_festival", "bc_of_k_fish", "bc_of_k_food", "bc_of_k_grill", "bc_of_k_gym", "bc_of_k_hair", "bc_of_k_italian", "bc_of_k_language", "bc_of_k_large", "bc_of_k_massage", "bc_of_k_match", "bc_of_k_meeting", "bc_of_k_museum", "bc_of_k_nails", "bc_of_k_nature", "bc_of_k_party", "bc_of_k_photo", "bc_of_k_premium", "bc_of_k_ramp", "bc_of_k_sport", "bc_of_k_standard", "bc_of_k_studio", "bc_of_k_talk", "bc_of_k_theatre", "bc_of_k_vegetarian", "bc_of_k_walk", "bc_of_k_water", "bc_of_k_work", "bc_of_k_yoga"] as const;
const pgEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const PG_KIND: Partial<Record<BkService["kind"], PgSvc>> = { appointment: "appointment", table: "table", class: "class", tour: "tour", event: "event", cinema: "cinema", space: "space", transfer: "ride" };
const PG_LISTS = [["inside", "bc_wh_included"], ["outside", "bc_of_outside"], ["bring", "bc_wh_bring"], ["rules", "bc_of_rules"]] as const;
const PG_PER: Record<BkAdd["per"], string> = { guest: "bo_per_guest", order: "bo_per_booking", night: "bo_per_night" };

export class PageEdit {
  private g: { of: string; G: DataGrid } | null = null; private why: (string | null)[] = []; private typed: { of: string; f: Record<string, string>; facts: Set<string> } | null = null;
  private H: HouseEdit; private V: WheelEdit; constructor(private v: BookView) { this.H = new HouseEdit(v); this.V = new WheelEdit(v); }
  /** The vehicles are open: chosen, or all there is. */
  private wheels(): boolean { return this.V.has() && (this.v.f["pgs"] === "v" || (!this.list().length && !this.H.places().length)); }
  /** The place to sleep that is open, or none. */
  private house(): string { const l = this.H.places(), x = this.v.f["pgs"] ?? ""; return x.startsWith("h:") && l.some((p) => p.id === x.slice(2)) ? x.slice(2) : this.list().length || !l.length ? "" : l[0]!.id; }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  /** The services customers find on the full pages; places to sleep and vehicles have pages of their own. */
  private list(): BkService[] { return this.v.booking.services.filter((s) => PG_KIND[s.kind]); }
  private at(): BkService | undefined { const l = this.list(); return l.find((s) => s.id === this.v.f["pgs"]) ?? l[0]; }
  private money(n: number): string { const u = this.v.minor("1") ?? 1; return n % u ? (n / u).toFixed(String(u).length - 1) : String(n / u); }
  private grid(s: BkService): DataGrid {
    if (this.g?.of === s.id) return this.g.G; const G = new DataGrid("pg", [{ key: "name", label: "crl_f_name", kind: "text", example: this.t("bo_pg_eg_line") }, { key: "price", label: "of_price", kind: "text", example: "5" }, { key: "per", label: "bo_pg_per", kind: "choice", options: (Object.keys(PG_PER) as BkAdd["per"][]).filter((k) => k !== "night" || s.way === "nights").map((k): [string, string] => [k, this.t(PG_PER[k])]) }, { key: "most", label: "rd_col_high", kind: "text", example: "2" }], 0);
    G.rows = (s.adds ?? []).map((x): GridRow => ({ kind: x.kind, name: x.name, price: this.money(x.price), per: x.per, most: String(x.most) })); if (!G.rows.length) G.rows = [{ name: "", price: "", per: "", most: "" }]; this.g = { of: s.id, G }; this.why = []; return G;
  }
  private now(s: BkService): NonNullable<PageEdit["typed"]> {
    if (this.typed?.of === s.id) return this.typed; const p: BdPage = this.v.more.pages.get(s.id) ?? { svc: PG_KIND[s.kind]! }; return (this.typed = { of: s.id, f: { cat: p.cat ?? "", area: p.area ?? "", about: p.about ?? "", meet: p.meet ?? "", age: p.from_age ? String(p.from_age) : "", with: (p.with ?? []).join(", "), film: p.film ?? "", ...Object.fromEntries(PG_LISTS.map(([k]) => [k, (p[k] ?? []).join("\n")])) }, facts: new Set([...(p.facts ?? []), ...(p.later ? ["later"] : [])]) });
  }
  private text(key: string, label: string, eg: string, most: number): string { return `<label class="of-field" for="pg_${key}"><span>${pgEsc(this.t(label))}</span><input id="pg_${key}" maxlength="${most}" autocomplete="off" data-in="of:bo:pgf:${key}" value="${pgEsc(this.typed!.f[key] ?? "")}" placeholder="${pgEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private long(key: string, label: string, eg: string, most: number): string { return `<label class="of-field" for="pg_${key}"><span>${pgEsc(this.t(label))}</span><textarea id="pg_${key}" class="of-note" rows="3" maxlength="${most}" data-in="of:bo:pgf:${key}" data-draft="pg_${key}" placeholder="${pgEsc(this.t("of_grid_eg", { x: eg }))}">${pgEsc(this.typed!.f[key] ?? "")}</textarea></label>`; }
  draw(): string {
    const v = this.v; if (this.wheels()) return `${v.top("bk_page")}${this.questions()}${v.manages() ? `${this.which("v")}${v.ph.html(this.V.things())}${this.V.draw()}` : ""}`; const l = this.list(), s = this.at(), h = this.house(); if (h || (!s && this.H.places().length)) return `${v.top("bk_page")}${this.questions()}${v.manages() ? `${this.which(`h:${h}`)}${v.ph.html([{ of: `place:${h}`, name: v.booking.place(h)?.name ?? "" }, ...(v.more.houses.get(h)?.rooms ?? []).map((r) => ({ of: `room:${h}|${r.id}`, name: r.name }))])}${this.H.draw(h)}${this.adds(this.H.services(h)[0]!)}` : ""}`; if (!s) return `${v.top("bk_page")}<p class="note">${pgEsc(this.t("bo_pg_none"))}</p>`; const T = this.now(s), svc = PG_KIND[s.kind]!, boss = v.manages();
    const cats = (OFFERS.cats[svc] as readonly string[]).map((k): [string, string] => [k, this.t(`bc_of_k_${k}`)]), cat = `<label class="of-field" for="pg_cat"><span>${pgEsc(this.t("bc_of_kind"))}</span><select id="pg_cat" data-in="of:bo:pgf:cat"><option value="">–</option>${cats.map(([a, b]) => `<option value="${a}"${a === T.f["cat"] ? " selected" : ""}>${pgEsc(b)}</option>`).join("")}</select></label>`;
    const page = v.section(this.t("bo_pg_page"), `<div class="acl-form">${cat}${this.text("area", "bc_st_where", this.t("bo_pg_eg_area"), 80)}${this.text("age", "bo_pg_age", "6", 2)}${svc === "event" ? this.text("with", "bo_fn_who", this.t("bo_fn_eg"), 600) : ""}${this.text("film", "bo_vd", "https://example.com/film", 300)}${this.text("meet", "bc_of_meet", this.t("bo_pg_eg_meet"), 300)}</div>${this.long("about", "bo_pg_about", this.t("bo_pg_eg_about"), 2_000).replace("of-field", "of-field pg-wide")}<fieldset class="dp-ticks"><legend>${pgEsc(this.t("bo_pg_has"))}</legend>${(OFFERS.facts[svc] as readonly string[]).map((k) => `<label class="of-check"><input type="checkbox" data-act="of:bo:pgh:${k}"${T.facts.has(k) ? " checked" : ""}><span>${pgEsc(this.t(`bc_of_h_${k}`))}</span></label>`).join("")}${s.rule === "flexible" ? `<label class="of-check"><input type="checkbox" data-act="of:bo:pgh:later"${T.facts.has("later") ? " checked" : ""}><span>${pgEsc(this.t("bo_pg_later"))}</span></label>` : ""}</fieldset><p class="note">${pgEsc(this.t("bo_pg_lines"))}</p><div class="acl-form pg-lists">${PG_LISTS.map(([k, w]) => this.long(k, w, this.t(k === "rules" ? "bo_pg_eg_rule" : "bo_pg_eg_line"), 6_000)).join("")}</div>${v.acts(v.btn("pgsave", "acl_save", "primary"))}`);
    return `${v.top("bk_page")}${this.questions()}${boss ? `${this.which(s.id)}${v.ph.html([{ of: `service:${s.id}`, name: s.name }])}${page}${this.adds(s)}` : ""}`;
  }
  private which(on: string): string { return `<div class="acl-form"><label class="of-field" for="bo_pgs"><span>${pgEsc(this.t("bo_what"))}</span><select id="bo_pgs" data-in="of:bo:f:pgs">${[...this.list(), ...this.H.places().map((p) => ({ id: `h:${p.id}`, name: p.name })), ...(this.V.has() ? [{ id: "v", name: this.t(WE_CAR) }] : [])].map((x) => `<option value="${pgEsc(x.id)}"${x.id === on ? " selected" : ""}>${pgEsc(x.name)}</option>`).join("")}</select></label></div>`; }
  private adds(s: BkService): string { const v = this.v; return v.section(this.t("bc_of_add"), `${this.grid(s).html(this.t, pgEsc, "of:bo:pggrid", this.why)}${v.acts(v.btn("pgadds", "acl_save", "primary"))}`, "bo_pg_adds_rule"); }
  private questions(): string {
    const v = this.v, asks = v.more.asks.filter((x) => !x.a); return v.section(this.t("bo_pg_asks"), asks.length ? `<ul class="rows">${asks.map((x) => `<li><span><strong data-names="off">${pgEsc(x.q)}</strong><br><span class="note">${pgEsc(v.booking.service(x.service)?.name ?? (x.service === "cars" ? this.t(WE_CAR) : ""))}</span></span></li><li class="acl-form">${v.field(`pga_${x.id}`, "pt_reply", this.t("bo_pg_eg_answer"))}<span class="acl-acts">${v.btn(`pganswer:${x.id}`, "acl_save")}</span></li>`).join("")}</ul>` : `<p class="note">${pgEsc(this.t("bo_pg_no_asks"))}</p>`, "bo_pg_asks_rule");
  }
  act(k: string, x: string[]): boolean {
    if (!k.startsWith("pg")) return false; if (k.startsWith("pgv")) return this.V.act(k, x); const v = this.v, h = this.house(), all = h ? this.H.services(h) : [], s = all[0] ?? this.at();
    if (k === "pganswer") { const i = `pga_${x[0]}`; if (v.said(v.more.answerFirst(x[0]!, v.f[i] ?? "", v.who), "bo_pg_ok")) delete v.f[i]; return true; } if (h && k !== "pgadds" && k !== "pggrid") return this.H.act(h, k, x); if (!s) return true;
    if (k === "pgh") { const F = this.now(s).facts, f = x[0]!; if (!F.delete(f)) F.add(f); return true; }
    if (k === "pggrid") { this.grid(s).act(x.join(":")); return true; }
    if (k === "pgsave") {
      const T = this.now(s), lines = (n: string): string[] => (T.f[n] ?? "").split("\n").map((y) => y.trim()).filter(Boolean), age = (T.f["age"] ?? "").trim(), n = Number(age || 0); if (!Number.isInteger(n) || n < 0 || n > 21) { v.said({ ok: false, why: "number" }); return true; }
      const p: BdPage = { svc: PG_KIND[s.kind]!, facts: [...T.facts].filter((y) => y !== "later"), from_age: n, ...(T.facts.has("later") && s.rule === "flexible" ? { later: true } : {}) }; const film = (T.f["film"] ?? "").trim(); if (film && !swFilm(film)) { v.said({ ok: false, why: "link" }); return true; } for (const f of ["cat", "area", "about", "meet", "film"] as const) { const y = (T.f[f] ?? "").trim(); if (y) p[f] = y; } for (const [f] of PG_LISTS) { const y = lines(f); if (y.length) p[f] = y; } const on = (T.f["with"] ?? "").split(",").map((y) => y.trim().slice(0, 80)).filter(Boolean).slice(0, 20); if (on.length) p.with = on; const was = v.more.pages.get(s.id); if (was?.langs) p.langs = was.langs;
      if (v.said(v.more.setPage(s.id, p, v.who), "bo_pg_ok")) this.typed = null; return true;
    }
    if (k === "pgadds") {
      const G = this.grid(s), rows = G.filled(), why = rows.map((r) => { const p = v.minor(r["price"] ?? ""), m = (r["most"] ?? "").trim() ? Number(r["most"]) : 1; return !(r["name"] ?? "").trim() ? "bo_why_name" : p === null || !Number.isInteger(m) || m < 1 || m > 99 ? "bo_why_number" : null; }); this.why = why; if (why.some(Boolean)) { v.said({ ok: false, why: "number" }); return true; }
      const used = new Set<string>(), adds = rows.map((r): BkAdd => { let kind = r["kind"] || `x${(r["name"] ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 24)}`, i = 2; while (used.has(kind)) kind = `${kind}_${i++}`; used.add(kind); return { kind, name: (r["name"] ?? "").trim().slice(0, 80), price: v.minor(r["price"] ?? "")!, per: (r["per"] || "order") as BkAdd["per"], most: (r["most"] ?? "").trim() ? Number(r["most"]) : 1 }; });
      let r = v.booking.setAdds(s.id, adds, v.who); for (const y of all.slice(1)) if (r.ok) r = v.booking.setAdds(y.id, adds, v.who); if (v.said(r, "bo_pg_ok")) this.g = null; return true;      // what a house adds goes with every way to buy its rooms
    }
    return true;
  }
  input(k: string, value: string): boolean {
    const s = this.at(), h = this.house(); if (!k.startsWith("pg")) return false; if (k.startsWith("pgv")) return this.V.input(k, value); if (h && !k.startsWith("pggrid:")) return this.H.input(h, k, value); const a = h ? this.H.services(h)[0] : s; if (!a) return false; if (k.startsWith("pggrid:")) { this.grid(a).input(k.slice(7), value); return true; } if (!s) return false; if (k.startsWith("pggrid:")) { this.grid(s).input(k.slice(7), value); return true; } if (k.startsWith("pgf:")) { this.now(s).f[k.slice(4)] = value; return true; } return false;
  }
}
