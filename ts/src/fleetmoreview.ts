/** LynkMotion's zones, visits and own warnings, and its groups, repairs, standing time and fuel card files, in the browser and the
 *  Business app (section 7B; catalog/motion.v1.json desk). ts/src/coachview.ts holds the one LynkMotion engine and hands these pages
 *  here; figures come only from ts/src/fleetmore.ts. No position is shown. Words live in web/office (prefix dvm_); acts and inputs are
 *  of:dv:mr:... */
import { flMilli } from "./fleetlive.js";
import { LiveGarageBook } from "./garagebook.js";
import { LiveFleetMore } from "./fleetmore.js";
import type { FmoKind, FmoLine, FmoWarn } from "./fleetmore.js";
import type { FvHost } from "./fleetview.js";
import type { LocKept } from "./location.js";
import { MOTION } from "./motion.generated.js";
import type { MoRes } from "./motionlive.js";

export const FMV_PAGES = ["dv_desk", "dv_shop"] as const;
const FMR = MOTION.desk, fmvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FMV_KIND: Record<FmoKind, string> = { speed: "dvm_k_speed", idle: "dvm_k_idle", hours: "dvm_k_hours", zone_enter: "dvm_k_enter", zone_leave: "dvm_k_leave", zone_stay: "dvm_k_stay" };
const FMV_PART: Record<string, string> = { engine: "dvm_p_engine", chassis: "dvm_p_chassis", body: "dvm_p_body", wiring: "dvm_p_wiring", air_fuel: "dvm_p_air_fuel", ignition: "dvm_p_ignition", exhaust: "dvm_p_exhaust", speed_idle: "dvm_p_speed_idle", computer: "dvm_p_computer", gearbox: "dvm_p_gearbox" };
const FMV_LINE: Record<FmoLine["kind"], string> = { part: "cpq_f_rule_part", hours: "sn_labour", other: "ex_cat_other" };
const FMV_WHY: Record<string, string> = { name_missing: "crl_why_name", name_taken: "crl_why_name", zone: "dvm_why_zone", no_zone: "dvm_why_nozone", in_use: "dvm_why_used", code: "dvm_why_code", work_open: "dvm_why_open", put_away: "dvm_why_away", already_given: "dvm_why_given", no_lines: "dvm_why_lines", amount: "acl_why_amount", currency: "cf_why_currency", reason_missing: "ct_why_reason", rows: "dvm_why_rows", twice: "dvm_why_twice", no_unit: "dvm_why_unit", too_few: "dvm_b_few", not_whole: "acl_why_amount", too_many: "prp_more_than_allowed", day: "acl_why_date", ref_missing: "acl_why_ref" };
const fmvMin = (s: string): number => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(s.trim()); return m && Number(m[1]) < 24 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const fmvClock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** A place typed as two figures, the way map apps copy it: whole micro-degrees, or null. */
const fmvPlace = (s: string): [number, number] | null => { const m = /^\s*(-?\d{1,2}(?:\.\d{1,6})?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d{1,6})?)\s*$/.exec(s); if (!m) return null; const u = (x: string): number => { const [a = "0", b = ""] = x.replace("-", "").split("."); return (x.startsWith("-") ? -1 : 1) * (Number(a) * 1_000_000 + Number(b.padEnd(6, "0"))); }; return [u(m[1]!), u(m[2]!)]; };

export class FleetMoreView {
  F: LiveFleetMore; f: Record<string, string> = {}; kept: Record<string, LocKept[]> = {}; private tried: FmoWarn[] | null = null; private look: ReturnType<LiveFleetMore["lookCards"]> | null = null;
  /** Garages, parts, ready work and services put off, on the same records. */
  book: LiveGarageBook;
  constructor(private h: FvHost) { this.F = new LiveFleetMore(h.motion(), () => h.offset()); this.book = this.newBook(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private get E(): LiveFleetMore { if (this.F.M !== this.h.motion()) this.fresh(); return this.F; }
  fresh(): void { this.F = new LiveFleetMore(this.h.motion(), () => this.h.offset()); this.book = this.newBook(); this.f = {}; this.kept = {}; this.tried = null; this.look = null; }
  private newBook(): LiveGarageBook { return new LiveGarageBook(this.F, () => new Date((this.h.now() + this.h.offset()) * 1000).toISOString().slice(0, 10)); }
  get B(): LiveGarageBook { void this.E; return this.book; }

  private btn(act: string, w: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:dv:mr:${fmvEsc(act)}">${fmvEsc(this.t(w, v))}</button>`; }
  private field(key: string, label: string, eg: string, v?: Record<string, string>): string { return `<label class="of-field" for="fm${key}"><span>${fmvEsc(this.t(label, v))}</span><input id="fm${key}" data-in="of:dv:mr:f:${key}" autocomplete="off" value="${fmvEsc(this.f[key] ?? "")}" placeholder="${fmvEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private pick(key: string, o: readonly (readonly [string, string])[]): string { if (!o.some(([a]) => a === this.f[key])) this.f[key] = o[0]?.[0] ?? ""; return this.f[key]!; }
  private select(key: string, label: string, o: readonly (readonly [string, string])[]): string { const v = this.pick(key, o); return `<label class="of-field" for="fm${key}"><span>${fmvEsc(this.t(label))}</span><select id="fm${key}" data-in="of:dv:mr:f:${key}">${o.map(([a, b]) => `<option value="${fmvEsc(a)}"${a === v ? " selected" : ""}>${fmvEsc(b)}</option>`).join("")}</select></label>`; }
  private table(head: string[], rows: string[][]): string { const h = head.map((x) => this.t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${fmvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${fmvEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private section(w: string, body: string): string { return `<section class="of-form"><h2>${fmvEsc(this.t(w))}</h2>${body}</section>`; }
  private none(): string { return `<p class="note">${fmvEsc(this.t("sd_none"))}</p>`; }
  private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private unit(id: string): string { return `<bdi>${fmvEsc(this.h.motion().unit(id)?.name ?? "")}</bdi>`; }
  private units(all = false): [string, string][] { return this.h.motion().units.filter((u) => all || !u.away).map((u) => [u.id, u.name]); }
  private at(t: number): string { return `<bdi class="sch-day">${fmvEsc(new Date((t + this.h.offset()) * 1000).toISOString().slice(0, 16).replace("T", " "))}</bdi>`; }
  private mins(s: number): string { return fmvEsc(this.t("sd_minutes", { n: Math.round(s / 60) })); }
  private litres(ml: number): string { return fmvEsc(this.t("dv_n_l", { n: (ml / 1000).toFixed(1) })); }

  // ---- zones and warnings ----
  private zonesHtml(): string {
    const E = this.E, l = E.zones, v = E.visits(this.h.who(), this.kept, "") ?? [], name = (id: string): string => fmvEsc(l.find((z) => z.id === id)?.name ?? "");
    const zones = l.length ? this.table(["crl_f_name", "dvm_radius", "of_col_action"], l.map((z) => [`<strong dir="auto">${fmvEsc(z.name)}</strong>`, z.zone.shape === "circle" ? String(z.zone.radius_m) : "–", this.h.boss() ? this.btn(`zdrop:${z.id}`, "ex_remove", "link") : "–"])) : this.none();
    return this.section("dvm_zones", `${zones}${this.h.boss() ? `<div class="acl-form">${this.field("zname", "crl_f_name", this.t("dvm_zone_eg"))}${this.field("zplace", "dvm_place", "-1.28638, 36.81722")}${this.field("zsize", "dvm_radius", "200")}</div>${this.acts(this.btn("zadd", "acl_save", "primary"))}` : ""}`)
      + this.section("dvm_visits", v.length ? this.table(["ex_f_vehicle", "wh_f_zone", "dvm_came", "dvm_gone", "dvm_stay"], v.slice(0, 50).map((x) => [this.unit(x.unit), `<span dir="auto">${name(x.zone)}</span>`, x.began ? fmvEsc(this.t("dvm_before")) : this.at(x.from), x.to === null ? fmvEsc(this.t("dvm_there")) : this.at(x.to), this.mins((x.to ?? this.h.now()) - x.from)])) : this.none());
  }
  private draft(): Parameters<LiveFleetMore["addRule"]>[1] {
    const f = this.f, kind = (f["rkind"] || "speed") as FmoKind, n = (f["rlimit"] ?? "").trim(), whole = /^\d{1,5}$/.test(n) ? Number(n) : NaN, z = kind.startsWith("zone_");
    return { name: f["rname"] ?? "", kind, limit: kind === "hours" ? fmvMin(f["rfrom"] ?? "") : kind === "speed" ? Math.round((whole * 1_000_000) / 3600) : kind === "idle" || kind === "zone_stay" ? whole * 60 : 0, to: kind === "hours" ? fmvMin(f["rto"] ?? "") : 0, zone: z ? f["rzone"] || null : null, group: f["rgroup"] || null };
  }
  private rulesHtml(): string {
    const E = this.E, kinds = FMR.rules.kinds.map((k): [string, string] => [k, this.t(FMV_KIND[k])]), kind = this.pick("rkind", kinds) as FmoKind, zones = E.zones.map((z): [string, string] => [z.id, z.name]), groups: [string, string][] = [["", this.t("dvm_all")], ...E.groups.map((g): [string, string] => [g.id, g.name])];
    const say = (w: FmoWarn): string => { const r = E.rules.find((x) => x.id === w.rule); return r ? `<strong dir="auto">${fmvEsc(r.name)}</strong>` : ""; }, more = (r: { kind: FmoKind; limit: number; to: number }): string => r.kind === "speed" ? String(Math.round((r.limit * 3600) / 1_000_000)) : r.kind === "hours" ? `<bdi dir="ltr">${fmvClock(r.limit)}–${fmvClock(r.to)}</bdi>` : r.kind === "idle" || r.kind === "zone_stay" ? String(r.limit / 60) : "";
    const list = E.rules.length ? this.table(["crl_f_name", "dvm_warn", "of_col_state", "of_col_action"], E.rules.map((r) => [`<strong dir="auto">${fmvEsc(r.name)}</strong>`, `${fmvEsc(this.t(FMV_KIND[r.kind]))} ${more(r)}`, fmvEsc(this.t(r.on ? "dvm_on" : "gv_st_off")), this.h.boss() ? this.btn(`rset:${r.id}:${r.on ? 0 : 1}`, r.on ? "dp_turn_off" : "dp_turn_on", "link") : "–"])) : this.none();
    const form = this.h.boss() ? `<div class="acl-form">${this.field("rname", "crl_f_name", this.t("dvm_rule_eg"))}${this.select("rkind", "dvm_warn", kinds)}${kind === "hours" ? `${this.field("rfrom", "acl_f_from", "06:00")}${this.field("rto", "acl_f_to", "20:00")}` : kind === "zone_enter" || kind === "zone_leave" ? "" : this.field("rlimit", "dvm_limit", kind === "speed" ? "90" : "15")}${kind.startsWith("zone_") && zones.length ? this.select("rzone", "wh_f_zone", zones) : ""}${groups.length > 1 ? this.select("rgroup", "of_group", groups) : ""}</div>${this.tried ? `<p role="status"><strong>${fmvEsc(this.t("dvm_tried", { n: this.tried.length }))}</strong></p>` : ""}${this.acts(this.btn("rtry", "dvm_try", this.tried ? "secondary" : "primary"), ...(this.tried ? [this.btn("radd", "ca_switch_on", "primary")] : []))}` : "";
    const last = E.warned.slice(-20).reverse(); return this.section("dvm_rules", `${list}${form}`) + this.section("dvm_last", last.length ? this.table(["of_col_what", "ex_f_vehicle", "of_col_date"], last.map((w) => [say(w), this.unit(w.unit), this.at(w.t)])) : this.none());
  }

  // ---- groups, repairs, standing time and fuel cards ----
  private groupsHtml(): string {
    const E = this.E, M = this.h.motion(), boss = this.h.boss(), people = M.people.filter((p) => !["owner", "manager"].includes(p.role)).map((p): [string, string] => [p.id, p.id]);
    const boxes = this.units().map(([id, n]) => `<label class="of-check"><input type="checkbox" data-in="of:dv:mr:f:gu-${id}"${this.on(`gu-${id}`) ? " checked" : ""}><span><bdi>${fmvEsc(n)}</bdi></span></label>`).join("");
    const g = E.groups.length ? this.table(["crl_f_name", "of_page_dv_fleet", "dvm_sees", "of_col_action"], E.groups.map((x) => [`<strong dir="auto">${fmvEsc(x.name)}</strong>`, x.units.map((u) => this.unit(u)).join(", "), x.seers.map((p) => `<bdi>${fmvEsc(p)}</bdi>`).join(", ") || "–", boss ? this.btn(`gdrop:${x.id}`, "ex_remove", "link") : "–"])) : this.none();
    const away = M.units.filter((u) => u.away);
    return this.section("dvm_groups", `${g}${boss ? `<div class="rm-many">${boxes}</div><div class="acl-form">${this.field("gname", "crl_f_name", this.t("dvm_group_eg"))}${this.select("gsee", "dvm_sees", [["", "–"], ...people])}</div>${this.acts(this.btn("gadd", "acl_save", "primary"))}` : ""}`)
      + this.section("dvm_away", `${away.length ? this.table(["ex_f_vehicle", "of_col_date", "acl_f_reason", "of_col_action"], away.map((u) => [this.unit(u.id), `<bdi>${fmvEsc(u.away!.day)}</bdi>`, `<span dir="auto">${fmvEsc(u.away!.why)}</span>`, boss ? this.btn(`back:${u.id}`, "dvm_back", "link") : "–"])) : this.none()}${boss ? `<div class="acl-form">${this.select("aunit", "ex_f_vehicle", this.units())}${this.field("awhy", "acl_f_reason", this.t("dvm_away_eg"))}</div>${this.acts(this.btn("away", "dvm_put"))}` : ""}`);
  }
  private on(k: string): boolean { return this.f[k] === "true" || this.f[k] === "on"; }
  private repairs(): string {
    if (this.f["wcur"] === undefined) this.f["wcur"] = this.h.motion().costs.at(-1)?.currency ?? "";
    const E = this.E, boss = this.h.boss(), part = (c: string): string => { const k = LiveFleetMore.part(c); return k ? this.t(FMV_PART[k]!) : ""; }, kinds = FMR.work.kinds.map((k): [string, string] => [k, this.t(FMV_LINE[k])]);
    const codes = E.faults.length ? this.table(["ex_f_vehicle", "dvm_code", "dvm_about"], E.faults.map((x) => [this.unit(x.unit), `<bdi dir="ltr">${fmvEsc(x.code)}</bdi>`, fmvEsc(part(x.code))])) : this.none();
    const w = E.work.slice().reverse().slice(0, 20).map((x) => `<h3 dir="auto">${fmvEsc(x.what)}</h3><p>${this.unit(x.unit)}${x.garage ? ` · <bdi>${fmvEsc(x.garage)}</bdi>` : ""} · <bdi class="sch-day">${fmvEsc(x.day)}</bdi>${x.codes.length ? ` · <bdi dir="ltr">${fmvEsc(x.codes.join(", "))}</bdi>` : ""}</p>${x.lines.length ? this.table(["of_col_what", "crl_f_kind", "of_col_amount"], x.lines.map((l) => [`<span dir="auto">${fmvEsc(l.name)}</span>`, fmvEsc(this.t(FMV_LINE[l.kind])), `<bdi>${fmvEsc(this.h.money(l.amount, x.currency))}</bdi>`])) : ""}${x.done ? `<p><strong>${fmvEsc(this.t("dvm_finished"))}</strong> <bdi>${fmvEsc(this.h.money(x.done.total, x.currency))}</bdi></p>` : boss ? `<div class="acl-form">${this.field(`ln-${x.id}`, "of_col_what", this.t("dvm_line_eg"))}${this.select(`lk-${x.id}`, "crl_f_kind", kinds)}${this.field(`la-${x.id}`, "of_col_amount", "45.00")}</div>${this.acts(this.btn(`line:${x.id}`, "acl_save"), ...(x.lines.length ? [this.btn(`done:${x.id}`, "dvm_finish", "primary")] : []))}` : ""}`).join("");
    return this.section("dvm_codes", `${codes}<p class="note">${fmvEsc(this.t("dvm_code_note"))}</p><div class="acl-form">${this.select("cunit", "ex_f_vehicle", this.units())}${this.field("code", "dvm_code", "P0301")}</div>${this.acts(this.btn("cadd", "acl_save"))}`)
      + this.section("dvm_work", `${w || this.none()}${boss ? `<div class="acl-form">${this.select("wunit", "ex_f_vehicle", this.units())}${this.field("wwhat", "of_col_what", this.t("dvm_work_eg"))}${this.field("wgarage", "dvm_garage", this.t("dvm_garage_eg"))}${this.field("wcur", "gl_f_currency", "EUR")}</div>${this.acts(this.btn("wadd", "dvm_open", "primary"))}` : ""}`);
  }
  private bookHtml(): string {
    const B = this.B, E = this.E, boss = this.h.boss(), money = (n: number, c: string): string => `<bdi>${fmvEsc(this.h.money(n, c))}</bdi>`, open = E.work.filter((w) => !w.done).map((w): [string, string] => [w.id, `${w.what} · ${this.h.motion().unit(w.unit)?.name ?? ""}`]), cur = this.f["bcur"] ??= this.h.motion().costs.at(-1)?.currency ?? "";
    const g = B.garages.length ? this.table(["crl_f_name", "dvm_b_does", "of_col_action"], B.garages.map((x) => [`<strong dir="auto">${fmvEsc(x.name)}</strong>`, `<span dir="auto">${fmvEsc(x.does || "–")}</span>`, boss ? this.btn(`bgdrop:${x.id}`, "ex_remove", "link") : "–"])) : this.none();
    const p = B.parts.length ? this.table(["crl_f_name", "dvm_b_left", "of_price", "of_col_action"], B.parts.map((x) => [`<strong dir="auto">${fmvEsc(x.name)}</strong>${x.number ? `<br><bdi class="note">${fmvEsc(x.number)}</bdi>` : ""}`, String(x.left), money(x.price, x.currency), boss ? `${open.length && x.left ? this.btn(`bpuse:${x.id}`, "dvm_b_use", "link") : ""}${this.btn(`bpdrop:${x.id}`, "ex_remove", "link")}` : "–"])) : this.none();
    const k = B.tasks.length ? this.table(["crl_f_name", "of_col_what", "of_col_amount", "of_col_action"], B.tasks.map((x) => [`<strong dir="auto">${fmvEsc(x.name)}</strong>`, x.lines.map((l) => `<span dir="auto">${fmvEsc(l.name)}</span>`).join(", "), money(x.lines.reduce((n, l) => n + l.amount, 0), x.currency), boss ? `${open.length ? this.btn(`btuse:${x.id}`, "dvm_b_use", "link") : ""}${this.btn(`btdrop:${x.id}`, "ex_remove", "link")}` : "–"])) : this.none(), full = E.work.filter((w) => w.lines.length).slice(-20).reverse().map((w): [string, string] => [w.id, `${w.what} · ${w.day}`]);
    const due = this.h.motion().due().filter((d) => d.state !== "ok"), later = due.length ? this.table(["ex_f_vehicle", "fa_mk_service", "of_col_state", "of_col_action"], due.map((d) => { const o = B.off(d.plan); return [this.unit(d.unit), `<span dir="auto">${fmvEsc(d.name)}</span>`, `${fmvEsc(this.t(d.state === "due" ? "dv_service_due" : "dv_service_soon"))}${o ? `<br><span dir="auto">${fmvEsc(this.t("dvm_b_until", { day: o.until, why: o.why }))}</span>` : ""}`, boss ? this.btn(`boff:${d.plan}`, "dvm_b_off", "link") : "–"]; })) : this.none();
    return this.section("dvm_b_later", `<p class="note">${fmvEsc(this.t("dvm_b_off_note", { n: MOTION.book.off_days }))}</p>${later}${boss && due.length ? `<div class="acl-form">${this.field("bdays", "prp_days", "7")}${this.field("bwhy", "acl_f_reason", this.t("dvm_b_off_eg"))}</div>` : ""}`)
      + this.section("dvm_b_parts", `${p}${boss ? `<div class="acl-form">${open.length ? this.select("bwork", "dvm_work", open) : ""}${open.length ? this.field("bpieces", "dvm_b_pieces", "1") : ""}</div><div class="acl-form">${this.field("bpname", "crl_f_name", this.t("dvm_b_part_eg"))}${this.field("bpno", "dvm_b_number", "OF-2210")}${this.field("bpprice", "of_price", "9.50")}${this.field("bcur", "gl_f_currency", cur || "EUR")}${this.field("bpleft", "dvm_b_left", "12")}</div>${this.acts(this.btn("bpadd", "acl_save"))}` : ""}`)
      + this.section("dvm_b_tasks", `${k}${boss && full.length ? `<div class="acl-form">${this.select("btfrom", "dvm_work", full)}${this.field("btname", "crl_f_name", this.t("dvm_b_task_eg"))}</div>${this.acts(this.btn("btadd", "dvm_b_keep"))}` : ""}`)
      + this.section("dvm_b_garages", `${g}${boss ? `<div class="acl-form">${this.field("bgname", "crl_f_name", this.t("dvm_garage_eg"))}${this.field("bgdoes", "dvm_b_does", this.t("dvm_b_does_eg"))}</div>${this.acts(this.btn("bgadd", "acl_save"))}` : ""}`);
  }
  private bookAct(k: string, a: string): boolean {
    const B = this.B, f = this.f, by = this.h.who(), whole = (x: string): number => (/^\d{1,6}$/.test((f[x] ?? "").trim()) ? Number(f[x]) : NaN), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; };
    if (k === "bgadd") { if (this.tell(B.addGarage(by, f["bgname"] ?? "", f["bgdoes"] ?? ""))) wipe("bgname", "bgdoes"); } else if (k === "bgdrop") this.tell(B.dropGarage(by, a));
    else if (k === "bpadd") { const c = (f["bcur"] ?? "").trim().toUpperCase(); if (this.tell(B.setPart(by, { name: f["bpname"] ?? "", number: f["bpno"] ?? "", price: /^[A-Z]{3}$/.test(c) ? this.h.minor(f["bpprice"] ?? "", c) ?? NaN : 0, currency: c, left: whole("bpleft") }))) wipe("bpname", "bpno", "bpprice", "bpleft"); }
    else if (k === "bpdrop") this.tell(B.dropPart(by, a)); else if (k === "bpuse") this.tell(B.usePart(by, f["bwork"] ?? "", a, (f["bpieces"] ?? "").trim() ? whole("bpieces") : 1));
    else if (k === "btadd") { if (this.tell(B.saveTask(by, f["btname"] ?? "", f["btfrom"] ?? ""))) wipe("btname"); } else if (k === "btdrop") this.tell(B.dropTask(by, a)); else if (k === "btuse") this.tell(B.useTask(by, f["bwork"] ?? "", a));
    else if (k === "boff") { if (this.tell(B.putOff(by, a, whole("bdays"), f["bwhy"] ?? ""))) wipe("bdays", "bwhy"); } else return false; return true;
  }
  private standing(): string {
    const now = this.h.now(), rate = flMilli(this.f["ihour"] ?? ""), rows = this.E.idling(this.h.who(), now - 30 * 86_400, now, Object.fromEntries(rate ? this.units(true).map(([id]) => [id, rate]) : [])); if (!rows) return "";
    return this.section("dvm_idle", `<p class="note">${fmvEsc(this.t("hf_month"))}</p>${rows.length ? this.table(["ex_f_vehicle", "sn_f_minutes", "dvm_fuel", "of_col_amount"], rows.map((r) => [this.unit(r.unit), String(Math.round(r.s / 60)), r.fuel === null ? "–" : this.litres(r.fuel), r.cost === null ? "–" : `<bdi>${fmvEsc(this.h.money(r.cost, r.currency))}</bdi>`])) : this.none()}<div class="acl-form">${this.field("ihour", "dvm_idle_hour", "1.5")}</div>${this.acts(this.btn("idle", "dvm_reckon"))}`);
  }
  private cards(): string {
    if (!this.h.boss()) return ""; const l = this.look, eg = "Van 1; 2026-11-02 08:00; 45.5; 72.80; EUR; 10023";
    return this.section("dvm_cards", `<p class="note">${fmvEsc(this.t("dvm_cards_note"))}</p><label class="of-field" for="fmcards"><span>${fmvEsc(this.t("dvm_rows"))}</span><textarea class="of-note" id="fmcards" rows="4" dir="ltr" data-draft data-in="of:dv:mr:f:cards" placeholder="${fmvEsc(this.t("of_grid_eg", { x: eg }))}">${fmvEsc(this.f["cards"] ?? "")}</textarea></label>${l ? `<div role="status"><p><strong>${fmvEsc(this.t("dvm_ready", { n: l.ok.length }))}</strong>${l.there ? ` ${fmvEsc(this.t("dvm_here", { n: l.there }))}` : ""}</p>${l.bad.map((b) => `<p>${fmvEsc(`${this.t("of_grid_row", { n: b.row })}: ${this.t(FMV_WHY[b.why] ?? "sd_why_state")}`)}</p>`).join("")}</div>` : ""}${this.acts(this.btn("clook", "dvm_look", l?.ok.length && !l.bad.length ? "secondary" : "primary"), ...(l?.ok.length && !l.bad.length ? [this.btn("cjoin", "dvm_join", "primary")] : []))}`);
  }
  draw(page: string): string {
    this.E.watch(this.kept); if (!this.h.motion().units.length) return `${this.h.top(page)}<div class="of-empty"><p>${fmvEsc(this.t("sd_none"))}</p><p class="note">${fmvEsc(this.t("dvm_first"))}</p><div class="acl-acts"><button class="secondary" data-act="of:go:dv_fleet">${fmvEsc(this.t("dv_add_vehicles"))}</button><button class="primary" data-act="of:dv:sample">${fmvEsc(this.t("so_load_sample"))}</button></div></div>`;
    return `${this.h.top(page)}${page === "dv_desk" ? this.zonesHtml() + this.rulesHtml() : this.groupsHtml() + this.repairs() + this.bookHtml() + this.standing() + this.cards()}`; }

  private tell(r: MoRes, word?: string): boolean { if (!r.ok && FMV_WHY[r.why ?? ""]) { this.h.tell(false, this.t(FMV_WHY[r.why!]!)); return false; } return this.h.said(r, word); }
  act(p: readonly string[]): boolean {
    const [k = "", a = "", b = ""] = p, f = this.f, E = this.E, by = this.h.who(), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; }, tried = this.tried; if (k !== "radd") this.tried = null;
    if (k === "zadd") { const at = fmvPlace(f["zplace"] ?? ""), m = /^\d{1,6}$/.test((f["zsize"] ?? "").trim()) ? Number(f["zsize"]) : NaN; if (this.tell(at ? E.addZone(by, f["zname"] ?? "", { shape: "circle", lat: at[0], lon: at[1], radius_m: m }) : { ok: false, why: "zone" })) wipe("zname", "zplace", "zsize"); }
    else if (k === "zdrop") this.tell(E.dropZone(by, a));
    else if (k === "rtry") { const r = E.tryRule(by, this.draft(), this.kept); if (r.ok) this.tried = r.times!; else this.tell(r); }
    else if (k === "radd") { if (tried && this.tell(E.addRule(by, this.draft()))) { this.tried = null; wipe("rname", "rlimit", "rfrom", "rto"); } }
    else if (k === "rset") this.tell(E.setRule(by, a, b === "1"));
    else if (k === "gadd") { const l = this.units().map(([id]) => id).filter((id) => this.on(`gu-${id}`)); if (this.tell(E.addGroup(by, f["gname"] ?? "", l, f["gsee"] ? [f["gsee"]] : []))) { wipe("gname", ...l.map((x) => `gu-${x}`)); } }
    else if (k === "gdrop") this.tell(E.dropGroup(by, a));
    else if (k === "away") { if (this.tell(E.putAway(by, f["aunit"] ?? "", f["awhy"] ?? ""))) wipe("awhy", "aunit"); }
    else if (k === "back") this.tell(E.bringBack(by, a));
    else if (k === "cadd") { if (this.tell(E.fault(by, f["cunit"] ?? "", f["code"] ?? ""))) wipe("code"); }
    else if (k === "wadd") { const u = f["wunit"] ?? ""; if (this.tell(E.addWork(by, { unit: u, what: f["wwhat"] ?? "", garage: f["wgarage"] ?? "", currency: (f["wcur"] ?? "").trim().toUpperCase(), codes: E.faults.filter((x) => x.unit === u && !E.work.some((w) => !w.done && w.unit === u && w.codes.includes(x.code))).map((x) => x.code) }))) wipe("wwhat", "wgarage"); }
    else if (k === "line") { const w = E.work.find((x) => x.id === a), n = w ? this.h.minor(f[`la-${a}`] ?? "", w.currency) : null; if (this.tell(E.addLine(by, a, { kind: (f[`lk-${a}`] || "part") as FmoLine["kind"], name: f[`ln-${a}`] ?? "", amount: n ?? NaN }))) wipe(`ln-${a}`, `la-${a}`); }
    else if (k === "done") this.tell(E.finish(by, a));
    else if (k === "idle") { if (flMilli(f["ihour"] ?? "") === null) this.h.tell(false, this.t("dv_why_litres")); }
    else if (k === "clook") this.look = E.lookCards((f["cards"] ?? "").split(/\r?\n/).filter((x) => x.trim()).map((x) => { const [unit = "", when = "", l = "", c = "", cur = "", ref = ""] = (x.includes("\t") ? x.split("\t") : x.includes(";") ? x.split(";") : x.split(",")).map((y) => y.trim()), currency = cur.toUpperCase(); return { unit, when, amount: flMilli(l), cost: /^[A-Z]{3}$/.test(currency) ? this.h.minor(c, currency) : 0, currency, ref }; }));
    else if (k === "cjoin") { const l = this.look; this.look = null; if (l) { const r = E.takeCards(by, l); if (this.tell(r)) { wipe("cards"); this.h.tell(true, this.t("of_grid_added", { n: r.joined ?? 0 })); } } }
    else return this.bookAct(k, a); return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("f:")) return false; const k = key.slice(2); this.f[k] = value; if (k[0] === "r") this.tried = null; if (k === "cards") this.look = null; return k === "rkind"; }

  /** The labelled sample: a yard with visits, a group, a warning that has spoken, a code with its work order, and one vehicle sold. */
  sample(day0: number): void {
    this.fresh(); const E = this.F, M = this.h.motion(), by = "grace", [a, b, c] = M.units.map((u) => u.id), sold = M.addUnit({ name: "Van 9", kind: "vehicle", by }).id!; if (!a || !b || !c) return;
    E.addZone(by, this.t("dvm_zone_eg"), { shape: "circle", lat: -1_286_380, lon: 36_817_220, radius_m: 200 });
    const way = (rows: [number, boolean][]): LocKept[] => rows.flatMap(([t, inn]) => [0, 60].map((d) => ({ device: "s", seq: 0, t: day0 + t + d, lat: -1_286_380 + (inn ? 0 : 60_000), lon: 36_817_220, acc_m: 6, state: "ok" as const }))).map((x, seq) => ({ ...x, seq }));
    this.kept = { [a]: way([[21_600, true], [25_200, false], [34_200, true]]), [b]: way([[25_200, false], [28_800, true], [30_600, false]]) };
    E.addGroup(by, this.t("dvm_group_eg"), [a, b], ["Paul"]); E.putAway(by, sold, this.t("dvm_away_eg")); E.fault(by, c, "P0301"); const w = E.addWork(by, { unit: c, what: this.t("dvm_work_eg"), garage: this.t("dvm_garage_eg"), currency: M.costs[0]?.currency ?? "EUR", codes: ["P0301"] }).id; if (w) E.addLine(by, w, { kind: "part", name: this.t("dvm_line_eg"), amount: this.h.minor("45", M.costs[0]?.currency ?? "EUR") ?? 0 });
    const t = M.trips.filter((x) => x.unit === a).at(-1); if (t && !t.idle_s) t.idle_s = 1500; E.addRule(by, { name: this.t("dvm_rule_eg"), kind: "hours", limit: 420, to: 1200, zone: null, group: null }); E.since(E.rules[0]!.id, day0);
    const B = this.B, cur = M.costs[0]?.currency ?? "EUR"; B.addGarage(by, this.t("dvm_garage_eg"), this.t("dvm_b_does_eg")); B.setPart(by, { name: this.t("dvm_b_part_eg"), number: "OF-2210", price: this.h.minor("9.50", cur) ?? 0, currency: cur, left: 6 }); if (w) B.saveTask(by, this.t("dvm_b_task_eg"), w); const s = M.due().find((x) => x.state !== "ok"); if (s) B.putOff(by, s.plan, 5, this.t("dvm_b_off_eg"));
  }
}
