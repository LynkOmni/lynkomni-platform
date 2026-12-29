/** LynkMotion's warranties, recalls and tyre pressure, and its plans for electric vehicles and kilometres by country, in the browser and
 *  the Business app (section 7B; catalog/motion.v1.json ahead). ts/src/coachview.ts holds the one LynkMotion engine and hands these pages
 *  here; figures come only from ts/src/fleetahead.ts. Words live in web/office (prefix dvn_); acts and inputs are of:dv:ah:... */
import { LiveFleetAhead } from "./fleetahead.js";
import type { FahCharge, FahCover, FahElectric } from "./fleetahead.js";
import { flMilli } from "./fleetlive.js";
import type { FmoWork } from "./fleetmore.js";
import type { FvHost } from "./fleetview.js";
import type { MoRes } from "./motionlive.js";

export const FAV_PAGES = ["dv_cover", "dv_power"] as const;
const favEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FAV_WHY: Record<string, string> = { name_missing: "crl_why_name", amount: "acl_why_amount", day: "acl_why_date", reading: "dvn_why_odo", no_unit: "dvm_why_unit", ref_missing: "acl_why_ref", already_there: "dvn_why_there", garage: "dvn_why_garage", pressure: "dvn_why_pressure", level: "dvn_why_level", time: "dvn_why_time", country: "dvn_why_country", range: "dvn_why_range", currency: "cf_why_currency" };
const FAV_COVER: Record<FahCover["state"], string> = { ok: "dvn_in_force", soon: "prp_soon", ended: "iv_sub_ended" };
const FAV_E: Record<FahElectric["state"], string> = { all: "dvn_e_all", some: "dvn_e_some", few_days: "dvn_e_few" };
/** How a pressure is shown, in thousandths of a kilopascal for one: the signs are the same in every language. */
const FAV_P: Record<string, number> = { kPa: 1000, bar: 100_000, psi: 6895 };
const favWhole = (s = ""): number => (/^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN), favClock = (s = ""): number => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(s.trim()); return m && Number(m[1]) < 24 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export class FleetAheadView {
  A: LiveFleetAhead; private f: Record<string, string> = {}; private plan: (FahCharge & { currency: string }) | null = null;
  /** `work`: the work orders still open, so a warranty that may pay for one is named before the garage is paid. */
  constructor(private h: FvHost, private work: () => FmoWork[]) { this.A = new LiveFleetAhead(h.motion(), () => h.offset()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private get E(): LiveFleetAhead { if (this.A.M !== this.h.motion()) this.fresh(); return this.A; }
  fresh(): void { this.A = new LiveFleetAhead(this.h.motion(), () => this.h.offset()); this.f = {}; this.plan = null; }

  private btn(act: string, w: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:ah:${favEsc(act)}">${favEsc(this.t(w))}</button>`; }
  private field(key: string, label: string, eg: string): string { return `<label class="of-field" for="fa${key}"><span>${favEsc(this.t(label))}</span><input id="fa${key}" data-in="of:dv:ah:f:${key}" autocomplete="off" value="${favEsc(this.f[key] ?? "")}" placeholder="${favEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private select(key: string, label: string, o: readonly (readonly [string, string])[], fixed = false): string { if (!o.some(([a]) => a === this.f[key])) this.f[key] = o[0]?.[0] ?? ""; const v = this.f[key]; return `<label class="of-field" for="fa${key}"><span>${favEsc(this.t(label))}</span><select id="fa${key}" data-in="of:dv:ah:f:${key}"${fixed ? ' data-order="fixed" data-why="most_used"' : ""}>${o.map(([a, b]) => `<option value="${favEsc(a)}"${a === v ? " selected" : ""}>${favEsc(b)}</option>`).join("")}</select></label>`; }
  private table(head: string[], rows: string[][]): string { const h = head.map((x) => this.t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${favEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${favEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private section(w: string, body: string, note = ""): string { return `<section class="of-form"><h2>${favEsc(this.t(w))}</h2>${note ? `<p class="note">${favEsc(this.t(note))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${favEsc(this.t("sd_none"))}</p>`; }
  private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private unit(id: string): string { return `<bdi>${favEsc(this.h.motion().unit(id)?.name ?? "")}</bdi>`; }
  private units(): [string, string][] { return this.h.motion().units.filter((u) => !u.away).map((u) => [u.id, u.name]); }
  private at(t: number): string { return `<bdi class="sch-day">${favEsc(new Date((t + this.h.offset()) * 1000).toISOString().slice(0, 16).replace("T", " "))}</bdi>`; }
  private km(m: number): string { return favEsc(this.t("dv_n_km", { n: Math.round(m / 1000) })); }
  private litres(ml: number): string { return favEsc(this.t("dv_n_l", { n: (ml / 1000).toFixed(1) })); }

  // ---- warranties, recalls and tyres ----
  private covers(): string {
    const E = this.E, boss = this.h.boss(), l = E.covers(), live = new Set(l.filter((w) => w.state !== "ended").map((w) => w.unit));
    const left = (w: FahCover): string => w.state === "ended" ? "–" : [w.left_days === null ? "" : this.t("dvn_left_days", { n: w.left_days + 1 }), w.left_m === null ? "" : this.t("dvn_left_km", { n: Math.floor(w.left_m / 1000) })].filter(Boolean).map((x) => `<span>${favEsc(x)}</span>`).join("<br>");
    const ask = this.work().filter((w) => live.has(w.unit)).map((w) => `<p><strong>${favEsc(this.t("dvn_ask", { what: w.what }))}</strong></p>`).join("");
    return this.section("dvn_cover", `${ask}${l.length ? this.table(["ex_f_vehicle", "dvn_covered", "of_col_state", "dvn_left", "of_col_action"], l.map((w) => [this.unit(w.unit), `<strong dir="auto">${favEsc(w.what)}</strong>`, favEsc(this.t(FAV_COVER[w.state])), left(w), boss ? this.btn(`cdrop:${w.id}`, "ex_remove", "link") : "–"])) : this.none()}${boss ? `<div class="acl-form">${this.select("cunit", "ex_f_vehicle", this.units())}${this.field("cwhat", "dvn_covered", this.t("dvn_cover_eg"))}${this.field("cfrom", "dvn_first_day", "2026-03-01")}${this.field("cdays", "dvn_c_days", "730")}${this.field("ckm", "dvn_c_km", "100000")}${this.field("cstart", "dvn_c_start", "12000")}</div>${this.acts(this.btn("cadd", "acl_save", "primary"))}` : ""}`);
  }
  private recalls(): string {
    const E = this.E, boss = this.h.boss(), l = E.recalls.map((r) => `<h3 dir="auto">${favEsc(r.what)}</h3><p><bdi>${favEsc(r.ref)}</bdi></p>${this.table(["ex_f_vehicle", "of_col_state"], r.units.map((u) => [this.unit(u.unit), u.fixed ? `${favEsc(this.t("of_done"))} · <bdi class="sch-day">${favEsc(u.fixed.day)}</bdi> · <bdi>${favEsc(u.fixed.garage)}</bdi>` : `<strong>${favEsc(this.t("dvn_waiting"))}</strong>`]))}`).join("");
    const open = E.recalls.flatMap((r) => r.units.filter((u) => !u.fixed).map((u): [string, string] => [`${u.unit}|${r.ref}`, `${this.h.motion().unit(u.unit)?.name ?? ""} · ${r.ref}`]));
    const boxes = this.units().map(([id, n]) => `<label class="of-check"><input type="checkbox" data-in="of:dv:ah:f:ru-${id}"${this.on(`ru-${id}`) ? " checked" : ""}><span><bdi>${favEsc(n)}</bdi></span></label>`).join("");
    return this.section("dvn_recalls", `${l || this.none()}${boss && open.length ? `<div class="acl-form">${this.select("rfix", "dvn_waiting", open)}${this.field("rgarage", "dvm_garage", this.t("dvm_garage_eg"))}</div>${this.acts(this.btn("rfix", "dvn_fixed"))}` : ""}${boss ? `<p class="note">${favEsc(this.t("dvn_recall_note"))}</p><div class="rm-many">${boxes}</div><div class="acl-form">${this.field("rref", "acl_f_ref", "24V-117")}${this.field("rwhat", "of_col_what", this.t("dvn_recall_eg"))}</div>${this.acts(this.btn("radd", "acl_save", "primary"))}` : ""}`);
  }
  private on(k: string): boolean { return this.f[k] === "true" || this.f[k] === "on"; }
  private tyres(): string {
    const E = this.E, u = this.units(), kinds = Object.keys(FAV_P).map((k): [string, string] => [k, k]), as = (kpa: number): string => { const p = FAV_P[this.f["tshow"] || "kPa"]!; return `<bdi dir="ltr">${(kpa * 1000 / p).toFixed(p === 100_000 ? 1 : 0)} ${this.f["tshow"] || "kPa"}</bdi>`; };
    const show = this.select("tshow", "dvn_unit", kinds, true), rows = u.flatMap(([id]) => E.wheels(id).map((w) => [this.unit(id), `<span dir="auto">${favEsc(w.wheel)}</span>`, as(w.kpa), E.target[id] === undefined ? "–" : as(E.target[id]!), w.low === null ? favEsc(this.t("dvn_say_first")) : w.low ? `<strong>${favEsc(this.t("dvn_low"))}</strong>` : favEsc(this.t("dvn_good")), this.at(w.t)]));
    return this.section("dvn_tyres", `${rows.length ? this.table(["ex_f_vehicle", "dvn_wheel", "dvn_read", "dvn_right", "of_col_state", "of_col_date"], rows) : this.none()}<div class="acl-form">${this.select("tunit", "ex_f_vehicle", u)}${show}${this.field("twheel", "dvn_wheel", this.t("dvn_wheel_eg"))}${this.field("tnow", "dvn_read", this.f["tshow"] === "bar" ? "8.0" : this.f["tshow"] === "psi" ? "116" : "800")}${this.h.boss() ? this.field("tright", "dvn_right", this.f["tshow"] === "bar" ? "8.5" : this.f["tshow"] === "psi" ? "123" : "850") : ""}</div>${this.acts(this.btn("tadd", "acl_save", "primary"))}`);
  }

  // ---- electric, charging and borders ----
  private electric(): string {
    const km = favWhole(this.f["erange"]), l = this.f["edone"] ? this.E.electric(this.h.who(), km * 1000) : null; if (!this.h.boss()) return "";
    return this.section("dvn_electric", `${l ? (l.length ? this.table(["ex_f_vehicle", "of_col_state", "dvn_e_days", "dvn_e_fit", "dvn_e_long"], l.map((x) => [this.unit(x.unit), `<strong>${favEsc(this.t(FAV_E[x.state]))}</strong>`, String(x.days), String(x.fit), this.km(x.longest_m)])) : this.none()) : ""}<div class="acl-form">${this.field("erange", "dvn_range", "300")}</div>${this.acts(this.btn("electric", "dvm_reckon", "primary"))}`, "dvn_e_note");
  }
  private charging(): string {
    const p = this.plan, money = (n: number): string => `\u2068${this.h.money(n, p!.currency)}\u2069`; if (this.f["pcur"] === undefined) this.f["pcur"] = this.h.motion().costs.at(-1)?.currency ?? "";
    const out = p ? `<div role="status"><p><strong>${favEsc(this.t(p.full ? "dvn_ch_full" : "dvn_ch_short", { n: p.ready }))}</strong></p>${this.table(["acl_f_from", "acl_f_to", "of_price"], p.blocks.map((b) => [this.at(b.from), this.at(b.to), favEsc(this.t(b.cheap ? "dvn_cheap" : "dvn_full"))]))}${p.cost < p.plain ? `<p>${favEsc(this.t("dvn_ch_cost", { cost: money(p.cost), plain: money(p.plain) }))}</p>` : ""}</div>` : "";
    return this.section("dvn_charge", `${out}<div class="acl-form">${this.field("pbat", "dvn_battery", "60")}${this.field("plevel", "dvn_level", "20")}${this.field("pwant", "dvn_want", "80")}${this.field("pby", "dvn_by", "06:00")}${this.field("ppower", "dvn_charger", "11")}${this.field("pfrom", "dvn_cheap_from", "23:00")}${this.field("pto", "dvn_cheap_to", "05:00")}${this.field("pprice", "dvn_price", "0.285")}${this.field("pcheap", "dvn_price_cheap", "0.185")}${this.field("pcur", "gl_f_currency", "EUR")}</div>${this.acts(this.btn("charge", "dvm_reckon", "primary"))}`, "dvn_ch_note");
  }
  private country(c: string): string { try { return new Intl.DisplayNames([typeof document === "undefined" ? "en" : document.documentElement.lang || "en"], { type: "region" }).of(c) ?? c; } catch { return c; } }
  private borders(): string {
    const E = this.E, now = this.h.now(), u = this.units(), pick = this.select("bunit", "ex_f_vehicle", u), r = this.f["bunit"] ? E.countries(this.h.who(), this.f["bunit"], now - 30 * 86_400, now + 1) : null;
    const rows = r?.rows.length ? this.table(["fb_kind_country", "co_au_km", "dvn_bought", "dvm_fuel"], r.rows.map((x) => [`<strong><bdi>${favEsc(this.country(x.country))}</bdi></strong>`, this.km(x.metres), this.litres(x.bought), this.litres(x.used)])) : this.none();
    return this.section("dvn_borders", `<div class="acl-form">${pick}</div>${r ? `<p class="note">${favEsc(this.t("hf_month"))}</p>${rows}${r.unknown ? `<p>${favEsc(this.t("dvn_before", { n: this.t("dv_n_km", { n: Math.round(r.unknown / 1000) }) }))}</p>` : ""}` : ""}<div class="acl-form">${this.field("bland", "dvn_into", "CM")}${this.field("bodo", "dvn_odo", "84210")}</div>${this.acts(this.btn("cross", "dvn_write", "primary"))}`, "dvn_b_note");
  }
  draw(page: string): string {
    if (!this.h.motion().units.length) return `${this.h.top(page)}<div class="of-empty"><p>${favEsc(this.t("sd_none"))}</p><p class="note">${favEsc(this.t("dvm_first"))}</p><div class="acl-acts"><button class="secondary" data-act="of:go:dv_fleet">${favEsc(this.t("dv_add_vehicles"))}</button><button class="primary" data-act="of:dv:sample">${favEsc(this.t("so_load_sample"))}</button></div></div>`;
    return `${this.h.top(page)}${page === "dv_cover" ? this.covers() + this.recalls() + this.tyres() : this.electric() + this.charging() + this.borders()}`;
  }

  private tell(r: MoRes): boolean { if (!r.ok && FAV_WHY[r.why ?? ""]) { this.h.tell(false, this.t(FAV_WHY[r.why!]!)); return false; } return this.h.said(r); }
  private kpa(s: string): number { const m = flMilli(s); return m === null ? NaN : Math.round((m * FAV_P[this.f["tshow"] || "kPa"]!) / 1_000_000); }
  act(p: readonly string[]): boolean {
    const [k = "", a = ""] = p, f = this.f, E = this.E, by = this.h.who(), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; }, some = (s = ""): number | null => (s.trim() ? favWhole(s) : null), km = (s = ""): number | null => { const n = some(s); return n === null ? null : n * 1000; };
    if (k === "cadd") { if (this.tell(E.addWarranty(by, { unit: f["cunit"] ?? "", what: f["cwhat"] ?? "", from: (f["cfrom"] ?? "").trim(), days: some(f["cdays"]), metres: km(f["ckm"]), start_m: km(f["cstart"]) }))) wipe("cwhat", "cfrom", "cdays", "ckm", "cstart"); }
    else if (k === "cdrop") this.tell(E.dropWarranty(by, a));
    else if (k === "radd") { const l = this.units().map(([id]) => id).filter((id) => this.on(`ru-${id}`)); if (this.tell(E.addRecall(by, { ref: f["rref"] ?? "", what: f["rwhat"] ?? "", units: l }))) wipe("rref", "rwhat", ...l.map((x) => `ru-${x}`)); }
    else if (k === "rfix") { const x = f["rfix"] ?? "", i = x.indexOf("|"); if (this.tell(E.fixRecall(by, x.slice(i + 1), x.slice(0, i), f["rgarage"] ?? ""))) wipe("rgarage", "rfix"); }
    else if (k === "tadd") { const u = f["tunit"] ?? "", right = (f["tright"] ?? "").trim(), now = (f["tnow"] ?? "").trim(); let ok = true; if (right) { ok = this.tell(E.setTyre(by, u, this.kpa(right))); if (ok) wipe("tright"); } if (ok && (now || !right) && this.tell(E.readTyre(by, u, f["twheel"] ?? "", this.kpa(now)))) wipe("twheel", "tnow"); }
    else if (k === "electric") { f["edone"] = ""; if (favWhole(f["erange"]) > 0) { f["edone"] = "1"; } else this.tell({ ok: false, why: "range" }); }
    else if (k === "charge") this.reckon();
    else if (k === "cross") { if (this.tell(E.cross(by, f["bunit"] ?? "", f["bland"] ?? "", favWhole(f["bodo"]) * 1000))) wipe("bland", "bodo"); }
    else return false; return true;
  }
  private reckon(): void {
    const f = this.f, cur = (f["pcur"] ?? "").trim().toUpperCase(), one = /^[A-Z]{3}$/.test(cur) ? this.h.minor("1", cur) : null, no = (why: string): void => { this.plan = null; this.tell({ ok: false, why }); }, milli = (s = ""): number => flMilli(s) ?? NaN; if (one === null) return no("currency");
    const by = favClock(f["pby"]), a = favClock(f["pfrom"]), b = favClock(f["pto"]), night = !!(f["pfrom"] ?? "").trim() || !!(f["pto"] ?? "").trim(); if (Number.isNaN(by) || (night && (Number.isNaN(a) || Number.isNaN(b) || a === b))) return no("time");
    const now = this.h.now(), o = this.h.offset(), day = Math.floor((now + o) / 86_400) * 86_400 - o; let at = day + by * 60; if (at <= now) at += 86_400; const price = milli(f["pprice"]) * one;
    const r = this.E.charge({ battery_wh: milli(f["pbat"]), level: favWhole(f["plevel"]), want: favWhole(f["pwant"]), power_w: milli(f["ppower"]), by_t: at, cheap: night ? [a, b] : null, price, price_cheap: night && (f["pcheap"] ?? "").trim() ? milli(f["pcheap"]) * one : price }); if (r.ok) this.plan = { ...r, currency: cur }; else no(r.why);
  }
  input(key: string, value: string): boolean { if (!key.startsWith("f:")) return false; const k = key.slice(2); this.f[k] = value; if (k[0] === "p") this.plan = null; if (k === "erange") this.f["edone"] = ""; return k === "tshow" || k === "bunit"; }

  /** The labelled sample: what LynkMotion's own sample vehicles need for these pages. */
  sample(day0: number): void {
    this.fresh(); const E = this.A, M = this.h.motion(), by = "grace", [a, b, c] = M.units.filter((u) => !u.away).map((u) => u.id), day = new Date(day0 * 1000).toISOString().slice(0, 10); if (!a || !b || !c) return;
    E.addWarranty(by, { unit: c, what: this.t("dvn_cover_eg"), from: day, days: 730, metres: 100_000_000 }); E.addWarranty(by, { unit: a, what: this.t("dvn_battery").replace(/ \(.*/, ""), from: day, days: 20, metres: null });
    E.addRecall(by, { ref: "24V-117", what: this.t("dvn_recall_eg"), units: [a, b] }); E.fixRecall(by, "24V-117", a, this.t("dvm_garage_eg")); E.setTyre(by, a, 250); E.readTyre(by, a, this.t("dvn_wheel_eg"), 210);
    const t = M.trips.filter((x) => x.unit === a && !x.open).sort((x, y) => x.start - y.start); if (t[0]) { const s = M.odometer(a, t[0].start); E.cross(by, a, "KE", s, t[0].start); const l = t.at(-1)!, e = M.odometer(a, l.end); if (l.end > t[0].start) E.cross(by, a, "TZ", s + Math.floor((e - s) * 0.6), l.end - 60); } this.f["bunit"] = a;
    Object.assign(this.f, { erange: "300", edone: "1", pbat: "60", plevel: "20", pwant: "80", pby: "06:00", ppower: "11", pfrom: "23:00", pto: "05:00", pprice: "0.285", pcheap: "0.185" });
  }
}
