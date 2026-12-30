/** LynkGuard's pages Areas and Limits, and Papers and Police Details (section 7B), drawn from ts/src/guardplus.ts only. The host is
 *  ts/src/guardview.ts, which gives its own parts, so every LynkGuard page looks and answers the same. Words: gd_x_ in web/office. */
import { flMilli } from "./fleetlive.js";
import { GUARDING } from "./guarding.generated.js";
import type { GdRes, LiveGuard } from "./guardlive.js";
import { LiveGuardPlus } from "./guardplus.js";
import type { GxFor, GxNews, GxPaper, GxTell } from "./guardplus.js";
import type { FmZone } from "./fleetmap.js";
import type { LocKept } from "./location.js";
import { tkAt, tkLast } from "./trackmap.js";
import { uploadHtml } from "./placeholder.js";
import { sha256, shaHex } from "./sha256.js";

export interface GxHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; f: Record<string, string>; who: () => string; boss: () => boolean; drivers: () => string[]; kept: (unit: string) => readonly LocKept[]; /** The owner's own map of the things, already logged when somebody opens one. */ map: () => string;
  field: (id: string, key: string, label: string, eg: string) => string; select: (id: string, key: string, label: string, opts: readonly [string, string][]) => string; btn: (act: string, word: string, cls?: string) => string; table: (head: string[], rows: string[][], num?: number[]) => string;
  section: (title: string, body: string, rule?: string) => string; top: (page: string) => string; when: (s: number) => string; said: (r: GdRes, word?: string) => boolean;
}
export const GX_WHY: Record<string, string> = { x_name_missing: "gd_x_why_name", x_name_taken: "gd_x_why_name", x_zone: "gd_why_area", x_tell: "gd_x_why_tell", x_speed: "gd_x_why_speed", x_no_driver: "gd_x_why_driver", x_volts: "gd_x_why_volts", x_marks: "gd_x_why_marks", x_chassis: "gd_x_why_chassis", x_contact: "gd_x_why_contact", x_too_many: "gd_x_why_many", x_type: "gd_x_why_file", x_too_big: "gd_x_why_file", x_already_there: "gd_x_why_file" };
const GX_PAPER: Record<GxPaper, string> = { registration: "gd_x_registration", insurance: "of_acct_6120", purchase: "gd_x_purchase", service: "fa_mk_service", photo: "gd_x_photo", other: "ex_cat_other" };
const GX_NEWS: Record<GxNews["what"], string> = { arrives: "gd_x_n_arrives", leaves: "gd_x_n_leaves", too_fast: "gd_x_n_fast", battery_low: "gd_x_n_battery" };
const gxPlace = (s: string): [number, number] | null => { const m = /^\s*(-?\d{1,2}(?:\.\d{1,6})?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d{1,6})?)\s*$/.exec(s); if (!m) return null; const u = (x: string): number => { const [a = "0", b = ""] = x.replace("-", "").split("."); return (x.startsWith("-") ? -1 : 1) * (Number(a) * 1_000_000 + Number(b.padEnd(6, "0"))); }; return [u(m[1]!), u(m[2]!)]; };
const gxNames = (s = ""): string[] => s.split(/[,،、,;؛]/).map((x) => x.trim()).filter(Boolean);

export class GuardPlusPages {
  readonly X: LiveGuardPlus;
  constructor(private h: GxHost, private G: LiveGuard) { this.X = new LiveGuardPlus(G); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private said(r: GdRes): boolean { return this.h.said(r.ok || !GX_WHY[`x_${r.why}`] ? r : { ...r, why: `x_${r.why}` }); }
  /** Things on wheels, water or rails: an animal has no speed limit, battery or papers here. */
  private things(all = false): [string, string][] { return this.G.items.filter((i) => all || i.kind !== "animal").map((i) => [i.unit, i.unit]); }
  private unit(): string { const l = this.things(); return l.some(([u]) => u === this.h.f["xu"]) ? this.h.f["xu"]! : l[0]?.[0] ?? ""; }
  private chooser(): string { return `<div class="acl-form">${this.h.select("gxU", "xu", "gd_thing", this.things())}</div>`; }
  private volts(mv: number): string { return (mv / 1000).toFixed(1); }
  private tell(n: GxNews): string { return this.t(GX_NEWS[n.what], n.what === "too_fast" ? { n: Math.round((n.value * 3600) / 1_000_000) } : n.what === "battery_low" ? { n: this.volts(n.value) } : { area: `\u2068${this.X.areas.find((a) => a.id === n.area)?.name ?? "–"}\u2069` }); }
  /** The areas for the map, and a thing chosen on it: its place goes into the new area. */
  zones(): { zone: FmZone; layer: string }[] { return this.X.areas.flatMap((a) => (a.zone.shape === "corridor" ? [] : [{ zone: a.zone, layer: "areas" }])); }
  here(unit: string): void { const x = tkLast(this.h.kept(unit)), at = x ? tkAt(x) : null; if (at) this.h.f["xp"] = at.map((n) => (n / 1e6).toFixed(5)).join(", "); }
  areasPage(): string {
    const h = this.h, X = this.X, boss = h.boss(), who = h.who(), u = this.unit(); for (const i of this.G.items) X.watch(i.unit, h.kept(i.unit));
    const names = Object.entries(X.speeds).filter(([, s]) => s.drivers.includes(who) && !s.read.includes(who)).map(([unit, s]) => `<div role="note"><p><strong><bdi>${h.esc(unit)}</bdi>: ${h.esc(this.t("gd_x_kmh"))} ${Math.round((s.mms * 3600) / 1_000_000)}</strong></p><div class="acl-acts">${h.btn(`x:read:${this.G.items.findIndex((i) => i.unit === unit)}`, "gd_x_read", "primary")}</div></div>`).join("");
    const news = X.news.slice(-20).reverse(), list = h.section(this.t("gd_x_news"), news.length ? h.table(["gd_thing", "of_col_what", "of_col_date"], news.map((n) => [`<strong><bdi>${h.esc(n.unit)}</bdi></strong>`, h.esc(this.tell(n)), `<bdi class="sch-day">${h.esc(h.when(n.t))}</bdi>`])) : `<p class="note">${h.esc(this.t("sd_none"))}</p>`); if (!boss) return `${h.top("gd_areas")}${names || `<p class="note">${h.esc(this.t("sd_none"))}</p>`}`;
    const map = h.map(), areas = h.section(this.t("gd_x_areas"), `${X.areas.length ? h.table(["crl_f_name", "gd_thing", "gd_x_tell", "of_col_action"], X.areas.map((a) => [`<strong dir="auto">${h.esc(a.name)}</strong>`, a.units.map((x) => `<bdi>${h.esc(x)}</bdi>`).join(", "), h.esc(this.t(a.tell.length > 1 ? "gd_x_both" : a.tell[0] === "leaves" ? "gd_x_leaves" : "gd_x_arrives")), h.btn(`x:adrop:${a.id}`, "ex_remove", "link")])) : `<p class="note">${h.esc(this.t("sd_none"))}</p>`}<div class="acl-form">${h.field("gxN", "xn", "crl_f_name", this.t("gd_x_area_eg"))}${h.field("gxP", "xp", "dvm_place", "-1.28638, 36.81722")}${h.field("gxR", "xr", "dvm_radius", "200")}${h.select("gxW", "xw", "gd_x_which", [["", this.t("gd_x_all")], ...this.things(true)])}${h.select("gxT", "xt", "gd_x_tell", [["both", this.t("gd_x_both")], ["arrives", this.t("gd_x_arrives")], ["leaves", this.t("gd_x_leaves")]])}</div>${map ? `<p class="note">${h.esc(this.t("gd_x_press"))}</p>` : ""}<div class="acl-acts">${h.btn("x:aadd", "acl_save", "primary")}</div>`);
    const s = X.speeds[u], wait = s ? s.drivers.filter((d) => !s.read.includes(d)) : [], speed = `${s ? `<p><strong>${Math.round((s.mms * 3600) / 1_000_000)} km/h</strong> · ${h.esc(s.from === null ? this.t("gd_x_waits", { names: wait.join(", ") }) : this.t("gd_x_counts"))}</p>` : ""}<div class="acl-form">${h.field("gxS", "xs", "gd_x_kmh", "90")}${h.field("gxD", "xd", "gd_x_drivers", h.drivers()[0] ?? "Paul")}</div><div class="acl-acts">${h.btn("x:speed", "acl_save", "primary")}${s ? h.btn("x:nospeed", "ex_remove") : ""}</div>`;
    const b = X.volts.filter((x) => x.unit === u).at(-1), battery = `${b ? `<p>${h.esc(this.t("gd_x_last"))}: <strong>${h.esc(this.t("gd_x_volt_n", { n: this.volts(b.mv) }))}</strong> <bdi class="sch-day">${h.esc(h.when(b.t))}</bdi></p>` : ""}<div class="acl-form">${h.field("gxV", "xv", "gd_x_volts", X.low[u] ? this.volts(X.low[u]!) : "12.0")}</div><div class="acl-acts">${h.btn("x:volts", "acl_save", "primary")}</div>`;
    return `${h.top("gd_areas")}${list}${map}${areas}${this.things().length ? `${this.chooser()}${h.section(this.t("gd_x_speed"), speed)}${h.section(this.t("gd_x_battery"), battery)}` : ""}`;
  }
  filePage(): string {
    const h = this.h, X = this.X, u = this.unit(), top = h.top("gd_file"); if (!h.boss() || !u) return `${top}<p class="note">${h.esc(this.t("sd_none"))}</p>`; const m = X.marksFor(h.who(), u), files = X.files.filter((f) => f.unit === u), call = X.callers[u] ?? [];
    const marks = `${m ? `<p>${[["gd_x_plate", m.plate], ["gd_x_colour", m.colour], ["gd_x_chassis", m.chassis]].filter(([, v]) => v).map(([k, v]) => `${h.esc(this.t(k!))}: <strong><bdi>${h.esc(v)}</bdi></strong>`).join("<br>")}</p>` : ""}<div class="acl-form">${h.field("gxPl", "xpl", "gd_x_plate", "KDA 123A")}${h.field("gxCo", "xco", "gd_x_colour", this.t("gd_x_colour_eg"))}${h.field("gxCh", "xch", "gd_x_chassis", "JT1234567890")}</div><div class="acl-acts">${h.btn("x:marks", "acl_save", "primary")}</div>`;
    const callers = `${call.length ? `<ol data-order="fixed" data-why="steps">${call.map((c) => `<li><bdi>${h.esc(c.name)}</bdi></li>`).join("")}</ol>` : ""}<div class="acl-form">${h.field("gxCa", "xca", "gd_x_call_how", this.t("gd_x_call_eg"))}</div><div class="acl-acts">${h.btn("x:call", "acl_save", "primary")}</div>`;
    const papers = `${files.map((f) => `<p><strong>${h.esc(this.t(GX_PAPER[f.kind]))}</strong> <bdi class="sch-day">${h.esc(h.when(f.t))}</bdi></p>${uploadHtml(f.name, 100, "queued", this.h.t)}<div class="acl-acts">${h.btn(`x:pdrop:${f.id}`, "ex_remove", "link")}</div>`).join("") || `<p class="note">${h.esc(this.t("sd_none"))}</p>`}<div class="acl-form">${h.select("gxK", "xk", "crl_f_kind", GUARDING.plus.paper_kinds.map((k) => [k, this.t(GX_PAPER[k])]))}<label class="of-field" for="gxF"><span>${h.esc(this.t("gd_x_add"))}</span><input id="gxF" type="file" data-file="of:gx:paper" accept=".jpg,.jpeg,.png,.webp,.pdf"></label></div>`;
    const pack = (to: GxFor, w: string): string => { const p = X.pack(h.who(), u, to)!; return h.section(this.t(w), `<p><strong>${h.esc(this.t("gd_x_in", { n: p.files.length }))}</strong></p>${p.files.length ? `<ul>${p.files.map((f) => `<li>${h.esc(this.t(GX_PAPER[f.kind]))}: <bdi>${h.esc(f.name)}</bdi></li>`).join("")}</ul>` : ""}<p>${h.esc(p.missing.length ? this.t("gd_x_missing", { list: p.missing.map((k) => this.t(GX_PAPER[k])).join(", ") }) : this.t("gd_x_full"))}</p>`); };
    return `${top}${this.chooser()}${h.section(this.t("gd_x_marks"), marks)}${h.section(this.t("gd_x_call"), callers)}${h.section(this.t("gd_x_papers"), papers)}${pack("insurer", "gd_x_insurer")}${pack("buyer", "gd_x_buyer")}`;
  }
  file(name: string, data: Uint8Array): void { const u = this.unit(); if (u) this.said(this.X.file(this.h.who(), u, { kind: (this.h.f["xk"] || GUARDING.plus.paper_kinds[0]) as GxPaper, name, data, sha: shaHex(sha256(data)) })); }
  act(rest: string): void {
    const [k = "", v = ""] = rest.split(":"), h = this.h, f = h.f, X = this.X, by = h.who(), u = this.unit(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    if (k === "aadd") { const at = gxPlace(f["xp"] ?? ""), r = /^\d{1,6}$/.test((f["xr"] ?? "").trim()) ? Number(f["xr"]) : NaN, tell: GxTell[] = f["xt"] === "arrives" ? ["arrives"] : f["xt"] === "leaves" ? ["leaves"] : ["arrives", "leaves"]; if (this.said(at ? X.addArea(by, { name: f["xn"] ?? "", zone: { shape: "circle", lat: at[0], lon: at[1], radius_m: r }, units: f["xw"] ? [f["xw"]] : this.things(true).map(([x]) => x), tell }) : { ok: false, why: "zone" })) clear("xn", "xp", "xr"); }
    else if (k === "adrop") this.said(X.dropArea(by, v));
    else if (k === "speed") { const n = /^\d{1,3}$/.test((f["xs"] ?? "").trim()) ? Math.round((Number(f["xs"]) * 1_000_000) / 3600) : NaN; if (this.said(X.setSpeed(by, u, n, gxNames(f["xd"])))) clear("xs", "xd"); }
    else if (k === "nospeed") this.said(X.noSpeed(by, u));
    else if (k === "read") { const i = this.G.items[Number(v)]; if (i) this.said(X.readSpeed(by, i.unit)); }
    else if (k === "volts") { if (this.said(X.setBattery(by, u, flMilli(f["xv"] ?? "") ?? NaN))) clear("xv"); }
    else if (k === "marks") { if (this.said(X.setMarks(by, u, { plate: f["xpl"] ?? "", colour: f["xco"] ?? "", chassis: f["xch"] ?? "" }))) clear("xpl", "xco", "xch"); }
    else if (k === "call") { if (this.said(X.setCallers(by, u, gxNames(f["xca"]).map((name) => ({ name, contact: name }))))) clear("xca"); }
    else if (k === "pdrop") this.said(X.unfile(by, v));
  }
  /** The labelled sample, on LynkGuard's own sample things. */
  sample(): void {
    const X = this.X, by = "grace", now = this.G.now(), jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]); this.h.f["xu"] = "Van 7"; if (!this.G.item("Van 7")) return;
    X.addArea(by, { name: this.t("gd_x_area_eg"), zone: { shape: "circle", lat: -1_286_380, lon: 36_817_220, radius_m: 300 }, units: ["Van 7", "Van 4"], tell: ["arrives", "leaves"] }); for (const a of X.areas) a.made = now - 86_400;
    X.setSpeed(by, "Van 7", 25_000, ["Paul"]); X.setBattery(by, "Van 7", 12_000); X.battery("Van 7", 11_800, now - 1200); X.battery("Van 7", 11_700, now - 600);
    X.setMarks(by, "Van 7", { plate: "KDA 123A", colour: this.t("gd_x_colour_eg"), chassis: "JT1234567890" }); X.setCallers(by, "Van 7", gxNames(this.t("gd_x_call_eg")).map((name) => ({ name, contact: name }))); X.file(by, "Van 7", { kind: "photo", name: "van-7.jpg", data: jpg, sha: "sample" });
  }
}
