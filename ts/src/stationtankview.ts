/** LynkStation's tanks and deliveries on screen (STATION UPDATE, master blueprint 88.6 and 88.9): what each tank holds and should hold, the
 *  daily check, and a tanker compartment by compartment: the fuel is checked before the first drop, the tank is read before and after, and
 *  what came is set against the supplier's note. The rules are ts/src/stationstock.ts alone; the words web/station (prefix fu_), the styles
 *  web/shell/station.css. A difference is Please check, never an accusation. */
import { fuRead } from "./station.js";
import { FV_GRADE, FV_WHY, fvQty } from "./stationview.js";
import type { FvCtx } from "./stationview.js";
import type { FuComp, FuTankClose, FuTanks, FuTruck } from "./stationstock.js";
import type { FuRes } from "./stationlive.js";

const fkEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface FkCtx extends FvCtx { notice: (level: "error" | "warning" | "success" | "info", text: string, how?: string, field?: string) => string; day: (s: number) => string; locale: () => string; me: () => string; may: () => boolean }
const FK_Q = { water: "fu_q_water", density: "fu_q_density", colour: "fu_q_colour" } as const;
export type FkView = "tanks" | "tank" | "truck" | "truck_new";
/** Every page of the tanks: the host keeps view and at (so Back works) and passes its presses and typing on. */
export class FkDesk {
  form: Record<string, string> = {}; ok: Record<string, boolean> = {}; msg = ""; how = ""; field = ""; done = "";
  constructor(readonly c: FkCtx, readonly k: FuTanks, public go: (view: FkView, at: string) => void) {}
  clear(): void { this.form = {}; this.ok = {}; this.msg = ""; this.how = ""; this.field = ""; }
  private qty(n: number): string { return fvQty(this.c, n, this.k.s.s.unit); }
  name(id: string): string { const i = this.k.tanks.findIndex((x) => x.id === id), x = this.k.tanks[i]!; return `${this.c.t("fu_tank", { n: i + 1 })} · ${this.c.t(FV_GRADE[x.grade] ?? "fu_g_petrol")}`; }
  private last(id: string): FuTankClose | undefined { return this.k.days.filter((d) => d.tank === id).at(-1); }
  private look(id: string): { word: string; icon: string; tone: string } { const d = this.last(id); return d?.leak ? { word: "fu_leak", icon: "ui-warning", tone: "stop" } : d?.check ? { word: "fu_check", icon: "ui-warning", tone: "ask" } : this.k.low(id) ? { word: "fu_low", icon: "ui-bell", tone: "ask" } : { word: "fu_fine", icon: "ui-check", tone: "calm" }; }
  private state(l: { word: string; icon: string; tone: string }): string { return `<span class="fv-state fv-${l.tone}">${this.c.icon(l.icon)}<span>${fkEsc(this.c.t(l.word))}</span></span>`; }
  private share(id: string): number { const x = this.k.tank(id)!; return Math.max(0, Math.min(100, Math.floor((this.k.book(id) * 100) / x.size))); }
  private bar(id: string): string { const p = this.share(id); return `<span class="fk-bar" aria-hidden="true"><span style="inline-size:${p}%"></span></span><span class="fv-line">${fkEsc(this.c.t("fu_level", { share: this.c.num(p, 0) }))}</span>`; }
  private note(): string { return this.done ? this.c.notice("success", this.done) : ""; }
  private bad(field = ""): string { return this.msg && (!field || field === this.field) && (field || !this.field) ? this.c.notice("error", this.msg, this.how, field) : ""; }
  /** The unit alone, as it is written beside a quantity. */
  private qtyWord(): string { return this.qty(0).replace(/[\p{Nd}.,٫٬\s]/gu, ""); }
  private box(id: string, word: string, hint: string, litres = true): string { return `<label class="field" for="fk_${id}"><span>${fkEsc(this.c.t(word))}${litres ? ` (${fkEsc(this.qtyWord())})` : ""}</span><input id="fk_${id}" data-fk="${id}" value="${fkEsc(this.form[id] ?? "")}" placeholder="${fkEsc(hint)}" inputmode="decimal" autocomplete="off"></label>`; }

  html(view: FkView, at: string): string { return view === "tank" && this.k.tank(at) ? this.tankHtml(at) : view === "truck" && this.k.trucks.some((x) => x.id === at) ? this.truckHtml(at) : view === "truck_new" ? this.newHtml() : this.listHtml(); }
  private listHtml(): string {
    const { t } = this.c, T = this.k.trucks, st = { on_the_way: { word: "fu_t_on_the_way", icon: "ui-clock", tone: "busy" }, arrived: { word: "fu_t_arrived", icon: "ui-bell", tone: "ask" }, done: { word: "fu_t_done", icon: "ui-check", tone: "calm" } };
    return `<h2>${fkEsc(t("fu_tanks"))}</h2>${this.note()}<div class="fv-yard fk-yard">${this.k.tanks.map((x) => `<button class="fv-tile" data-act="fk:tank:${fkEsc(x.id)}"><strong>${fkEsc(this.name(x.id))}</strong>${this.state(this.look(x.id))}${this.bar(x.id)}<span class="fv-line"><bdi>${fkEsc(this.qty(this.k.book(x.id)))}</bdi></span></button>`).join("")}</div>
      <section class="card" aria-labelledby="c_t"><h3 id="c_t">${fkEsc(t("fu_deliveries"))}</h3>${T.length ? T.slice().reverse().map((x) => `<div class="row"><div><strong>${fkEsc(t("fu_truck", { name: x.supplier }))}</strong><span class="sub"><bdi>${fkEsc(this.qty(x.comps.reduce((a, y) => a + y.noted, 0)))}</bdi></span>${this.state(st[x.state])}</div><button class="secondary" data-act="fk:truck:${fkEsc(x.id)}">${fkEsc(t("fu_open"))}</button></div>`).join("") : `<p class="sub">${fkEsc(t("fu_truck_none"))}</p>`}${this.c.may() ? `<div class="acts"><button class="primary" data-act="fk:new">${this.c.icon("ui-plus")} ${fkEsc(t("fu_new_truck"))}</button></div>` : ""}</section>`;
  }
  private rows(d: FuTankClose): string { const { t } = this.c, r: [string, number][] = [["fu_d_open", d.opening], ["fu_d_came", d.delivered], ["fu_d_sold", d.sold - d.back], ["fu_d_expect", d.expected], ["fu_d_read", d.reading], ["fu_d_diff", d.diff]]; return `<dl class="fk-sum">${r.map(([w, n]) => `<div><dt>${fkEsc(t(w))}</dt><dd><bdi>${fkEsc(this.qty(n))}</bdi></dd></div>`).join("")}</dl>`; }
  private tankHtml(id: string): string {
    const { t } = this.c, x = this.k.tank(id)!, d = this.last(id), more = this.k.days.filter((y) => y.tank === id).slice(-8, -1).reverse(), water = this.k.water[id] ?? 0;
    return `${this.back()}<h2>${fkEsc(this.name(id))}</h2>${this.note()}${d?.leak ? this.c.notice("warning", t("fu_leak_line"), t("fu_leak_how")) : ""}${water > 20 ? this.c.notice("warning", t("fu_water_line"), t("fu_water_how")) : ""}<section class="card">${this.state(this.look(id))}${this.bar(id)}<p class="sub">${fkEsc(t("fu_holds", { qty: this.qty(this.k.book(id)) }))}</p></section>
      ${this.c.may() ? `<section class="card" aria-labelledby="c_d"><h3 id="c_d">${fkEsc(t("fu_daily"))}</h3>${this.bad("fk_read")}${x.chart ? this.box("mm", "fu_read_stick", this.c.num(1450, 0), false) : this.box("read", "fu_read_fuel", this.c.num(Math.floor(x.size / 2000), 0))}${this.box("water", "fu_read_water", this.c.num(0, 0), false)}<div class="acts"><button class="primary" data-act="fk:day:${fkEsc(id)}">${fkEsc(t("fu_save_reading"))}</button></div></section>` : ""}
      ${d ? `<section class="card" aria-labelledby="c_l"><h3 id="c_l">${fkEsc(this.c.day(d.t))}</h3>${this.rows(d)}<p>${this.c.icon(d.check ? "ui-warning" : "ui-check")} ${fkEsc(t(d.check ? "fu_diff_check" : "fu_diff_ok"))}</p></section>` : ""}${more.length ? `<section class="card" aria-labelledby="c_m"><h3 id="c_m">${fkEsc(t("fu_d_diff"))}</h3><dl class="fk-sum">${more.map((y) => `<div><dt>${fkEsc(this.c.day(y.t))}</dt><dd><bdi>${fkEsc(this.qty(y.diff))}</bdi></dd></div>`).join("")}</dl></section>` : ""}`;
  }
  private back(): string { return `<button class="link" data-act="back">${this.c.icon("ui-arrow-left")}${fkEsc(this.c.t("back"))}</button>`; }
  private newHtml(): string {
    const { t } = this.c;
    return `${this.back()}<h2>${fkEsc(t("fu_new_truck"))}</h2><section class="card">${this.bad()}<label class="field" for="fk_supplier"><span>${fkEsc(t("fu_supplier"))}</span><input id="fk_supplier" data-fk="supplier" value="${fkEsc(this.form["supplier"] ?? "")}" placeholder="${fkEsc(t("fu_supplier_hint"))}" autocomplete="off"></label>${this.k.tanks.map((x) => `<label class="field" for="fk_n_${fkEsc(x.id)}"><span>${fkEsc(`${t("fu_noted")}: ${this.name(x.id)} (${this.qtyWord()})`)}</span><input id="fk_n_${fkEsc(x.id)}" data-fk="n_${fkEsc(x.id)}" value="${fkEsc(this.form[`n_${x.id}`] ?? "")}" placeholder="${fkEsc(this.c.num(10000, 0))}" inputmode="decimal" autocomplete="off"></label>`).join("")}<div class="acts"><button class="primary" data-act="fk:order">${fkEsc(t("fu_save_truck"))}</button></div></section>`;
  }
  private compHtml(x: FuTruck, c: FuComp, n: number): string {
    const { t } = this.c, key = `${x.id}:${c.id}`, r = x.result?.parts.find((p) => p.comp === c.id), may = this.c.may() && x.state !== "done"; let body = "";
    if (r) body = `<p>${this.c.icon(r.check ? "ui-warning" : "ui-check")} ${fkEsc(t("fu_came", { qty: this.qty(r.came) }))}${r.short > 0 ? ` · ${fkEsc(t("fu_short", { qty: this.qty(r.short) }))}` : ""}</p><p><strong>${fkEsc(t("fu_pay_for", { qty: this.qty(r.pay) }))}</strong></p>`;
    else if (c.check === "failed") body = this.state({ word: "fu_refused", icon: "ui-close", tone: "stop" });
    else if (c.check === "none") body = !may ? "" : `<p>${fkEsc(t("fu_quality"))}</p><div class="acts" role="group" aria-label="${fkEsc(t("fu_quality"))}">${(["water", "density", "colour"] as const).map((q) => `<button class="secondary" data-act="fk:tick:${fkEsc(key)}:${q}" aria-pressed="${Boolean(this.ok[`${key}:${q}`])}">${this.ok[`${key}:${q}`] ? this.c.icon("ui-check") : ""}${fkEsc(t(FK_Q[q]))}</button>`).join("")}</div><div class="acts">${["water", "density", "colour"].every((q) => this.ok[`${key}:${q}`]) ? `<button class="primary" data-act="fk:good:${fkEsc(key)}">${fkEsc(t("fu_quality_ok"))}</button>` : `<button class="secondary" data-act="fk:bad:${fkEsc(key)}">${fkEsc(t("fu_refuse"))}</button>`}</div>`;
    else if (c.before === null) body = !may ? "" : `${this.bad(`fk_b_${c.id}`)}${this.box(`b_${c.id}`, "fu_before", this.c.num(Math.floor(this.k.book(c.tank) / 1000), 0))}<div class="acts"><button class="primary" data-act="fk:begin:${fkEsc(key)}">${fkEsc(t("fu_begin"))}</button></div>`;
    else if (c.after === null) body = !may ? "" : `<p class="sub">${fkEsc(`${t("fu_before")}: ${this.qty(c.before)}`)}</p>${this.bad(`fk_a_${c.id}`)}${this.box(`a_${c.id}`, "fu_after", this.c.num(Math.floor((c.before + c.noted) / 1000), 0))}${this.box(`t_${c.id}`, "fu_temp", this.c.num(150, 1), false)}<div class="acts"><button class="primary" data-act="fk:end:${fkEsc(key)}">${fkEsc(t("fu_end"))}</button></div>`;
    else body = `<p>${this.c.icon("ui-check")} ${fkEsc(`${t("fu_after")}: ${this.qty(c.after)}`)}</p>`;
    return `<section class="card" aria-labelledby="c_${n}"><h3 id="c_${n}">${fkEsc(t("fu_part", { n }))} · ${fkEsc(this.name(c.tank))}</h3><p class="sub">${fkEsc(`${t("fu_noted")}: ${this.qty(c.noted)}`)}</p>${body}</section>`;
  }
  private truckHtml(id: string): string {
    const { t } = this.c, x = this.k.trucks.find((y) => y.id === id)!, ready = x.state !== "done" && x.comps.every((c) => c.check === "failed" || c.after !== null);
    return `${this.back()}<h2>${fkEsc(t("fu_truck", { name: x.supplier }))}</h2>${this.note()}${this.bad()}${x.comps.map((c, i) => this.compHtml(x, c, i + 1)).join("")}${ready && this.c.may() ? `<div class="acts"><button class="primary" data-act="fk:finish:${fkEsc(id)}">${fkEsc(t("fu_finish"))}</button></div>` : ""}${x.result ? `<p class="due"><bdi>${fkEsc(t("fu_pay_for", { qty: this.qty(x.result.pay) }))}</bdi></p>` : ""}`;
  }

  /** What was typed, in thousandths of the unit; nothing typed is never a nought. */
  private num(id: string, places: number): number | null { const v = (this.form[id] ?? "").trim(); if (!v) return null; if (places === 1 && /^[-−]/.test(v)) { const n = fuRead(v.slice(1), 1, this.c.locale()); return n === null ? null : -n; } return fuRead(v, places, this.c.locale()); }
  private fail(why: string, field = ""): void { this.msg = this.c.t(FV_WHY[why] ?? "fu_w_reading"); this.how = this.c.t(why === "fu_why_role" ? "fd_ask_manager" : why === "fu_why_quality" ? "fu_quality" : "fd_type_again"); this.field = field; }
  private tell(r: FuRes, field = ""): boolean { if (r.ok) return true; this.fail(r.why ?? "", field); return false; }
  input(id: string, value: string): void { this.form[id] = value; }
  /** True when the press was the desk's own. */
  act(a: string): boolean {
    const [p, k = "", v = "", c = "", q = ""] = a.split(":"); if (p !== "fk") return false; const by = this.c.me(); this.msg = ""; this.field = ""; this.done = "";
    if (k === "tank" || k === "truck") { this.clear(); this.go(k, v); } else if (k === "new") { this.clear(); this.go("truck_new", ""); } else if (!this.c.may()) this.fail("fu_why_role");
    else if (k === "day") { const x = this.k.tank(v)!, water = (this.form["water"] ?? "").trim() ? this.num("water", 0) : 0, n = x.chart ? this.num("mm", 0) : this.num("read", 3); if (n === null || water === null) this.fail("fu_why_reading", "fk_read"); else if (this.tell(this.k.closeDay(v, { ...(x.chart ? { mm: n } : { qty: n }), water, tenths: 150 }, by), "fk_read")) { this.clear(); this.done = this.c.t("fu_reading_saved"); } }
    else if (k === "order") { const comps = this.k.tanks.map((x, i) => ({ id: `C${i + 1}`, tank: x.id, noted: this.num(`n_${x.id}`, 3), noted_tenths: 150 })), name = (this.form["supplier"] ?? "").trim(), some = comps.filter((x) => (this.form[`n_${x.tank}`] ?? "").trim()), id = `T${this.k.trucks.length + 1}`; if (!name) this.fail("fu_why_supplier"); else if (some.some((x) => x.noted === null)) this.fail("fu_why_reading"); else if (this.tell(this.k.order(id, name, some.map((x) => ({ ...x, noted: x.noted! })), by))) { this.clear(); this.go("tanks", ""); } }
    else if (k === "tick") this.ok[`${v}:${c}:${q}`] = !this.ok[`${v}:${c}:${q}`];
    else if (k === "good" || k === "bad") { const on = (w: string): boolean => Boolean(this.ok[`${v}:${c}:${w}`]); this.tell(this.k.quality(v, c, { water: on("water") ? 0 : 1, density_ok: on("density"), colour_ok: on("colour") }, by)); }
    else if (k === "begin") { const n = this.num(`b_${c}`, 3); if (n === null) this.fail("fu_why_reading", `fk_b_${c}`); else this.tell(this.k.begin(v, c, { qty: n, water: 0, tenths: 150 }, by), `fk_b_${c}`); }
    else if (k === "end") { const n = this.num(`a_${c}`, 3), t = (this.form[`t_${c}`] ?? "").trim() ? this.num(`t_${c}`, 1) : 150; if (n === null || t === null) this.fail("fu_why_reading", `fk_a_${c}`); else this.tell(this.k.end(v, c, { qty: n, water: 0, tenths: t }, by), `fk_a_${c}`); }
    else if (k === "finish") this.tell(this.k.finish(v, by));
    return true;
  }
}
