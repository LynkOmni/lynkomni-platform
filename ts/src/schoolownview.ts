/** The school's own fields, own reports, shop and lockers, on the school's own page (build section 9B; catalog/school.v1.json own), drawn
 *  with the parts of ts/src/schoolview.ts from ts/src/schoolown.ts. Words in web/office (sch_ow_). */
import { SCHOOL } from "./school.generated.js";
import type { ScRes, ScRole } from "./schoollive.js";
import { LiveSchoolOwn } from "./schoolown.js";
import type { SwnField, SwnKind, SwnOrder } from "./schoolown.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";

export const SOV_PAGES = ["sch_fields", "sch_reports", "sch_shop", "sch_lockers"] as const;
const SOV_WHY: Record<string, string> = { own_choices: "sch_ow_why_choices", own_see: "sch_ow_why_see", own_many: "sch_ow_why_many", own_card: "sch_ow_why_card", own_columns: "sch_ow_why_cols", own_none: "sch_ow_why_none", own_ready: "sch_ow_why_ready", own_late: "sch_ow_why_late", own_locker: "sch_ow_why_locker", own_has: "sch_ow_why_has", figure: "prp_check_what_you_typed", no_learner: "sch_why_learner" };
const SOV_ROLES = SCHOOL.record.roles.filter((r) => r !== "driver");
const SOV_DAYS = ["fw_wd_1", "fw_wd_2", "fw_wd_3", "fw_wd_4", "fw_wd_5", "fw_wd_6", "fw_wd_7"] as const;
/** "S 10, M 12": each size with its number; a number alone is a thing without sizes. Null when it cannot be read. */
export function sovSizes(text: string): { size: string; stock: number }[] | null {
  const l = text.split(/[,;،、]/).map((x) => x.trim()).filter(Boolean).map((x) => /^(.*?)\s*(\d{1,6})$/.exec(x)); return l.length && l.every(Boolean) ? l.map((m) => ({ size: m![1]!.trim(), stock: Number(m![2]) })) : null;
}

export class SchoolOwnView {
  private kept: LiveSchoolOwn | null = null; private ask = ""; private shown = ""; private left: string[] = [];
  constructor(private v: SchoolView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get O(): LiveSchoolOwn { const v = this.v; if (this.kept?.school !== v.E) { this.kept = new LiveSchoolOwn(v.E, v.more.F); this.ask = ""; this.shown = ""; this.left = []; } return this.kept; }
  why(w: string): string | null { return SOV_WHY[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private nm(l: string): string { return `<bdi>${shEsc(this.v.name(l))}</bdi>`; }
  private day(d: string): string { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
  private on(k: string): boolean { const x = this.v.f[k]; return x === "true" || x === "on"; }
  private tick(k: string, word: string): string { return `<label class="of-check"><input type="checkbox" data-in="of:sch:f:${shEsc(k)}"${this.on(k) ? " checked" : ""}><span dir="auto">${shEsc(word)}</span></label>`; }
  private ticks(title: string, l: [string, string][]): string { return `<fieldset class="sch-ticks"><legend>${shEsc(this.t(title))}</legend><div class="rm-many">${l.map(([k, w]) => this.tick(k, w)).join("")}</div></fieldset>`; }
  private kids(): [string, string][] { return this.v.E.learners.filter((l) => l.state === "enrolled" && this.O.mine(this.v.who, l.id)).sort((a, b) => (a.name < b.name ? -1 : 1)).map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }
  private kindWord(k: SwnKind): string { return this.t(k === "text" ? "sd_col_text" : k === "number" ? "of_ftype_number" : k === "day" ? "of_col_date" : k === "yes_no" ? "gv_t_yes_no" : "of_ftype_choice"); }
  private say(f: SwnField | undefined, v: string | null): string { return v === null ? "–" : f?.kind === "yes_no" ? this.t(v === "yes" ? "acl_yes" : "acl_no") : v; }

  // ---- own fields ----
  private fieldsPage(): string {
    const v = this.v, O = this.O, list = O.fieldsFor(v.who), lead = v.E.can(v.who, SCHOOL.own.fields.write), all = lead ? O.fields : list, roles = (l: readonly ScRole[]): string => l.map((r) => v.role(r)).join(", ") || "–";
    const rows = all.map((f) => [`<strong dir="auto">${shEsc(f.name)}</strong>`, `${shEsc(this.kindWord(f.kind))}${f.choices.length ? `<br><span class="note" dir="auto">${shEsc(f.choices.join(", "))}</span>` : ""}`, shEsc(roles(f.see)), shEsc(roles(f.fill)), lead ? v.btn(`ofdrop:${f.id}`, "ex_remove", "link") : ""]);
    const gone = O.fields.find((f) => f.id === this.ask), sure = gone ? `<div role="status"><p><strong dir="auto">${shEsc(gone.name)}</strong>: ${shEsc(this.t("sch_ow_dropf"))}</p><div class="acl-acts">${v.btn(`ofgone:${gone.id}`, "ex_remove", "primary")}${v.btn("ofkeep", "of_cancel")}</div></div>` : "";
    const who = this.kids(), pick = who.length && list.length ? v.select("ofA", "ofl", "sch_learner", who) : "", l = v.f["ofl"] ?? "";
    const one = pick ? v.section(this.t("sch_learner"), `<div class="acl-form">${pick}${list.map((f, i) => { const x = O.value(v.who, f.id, l)?.value ?? "", k = `ofv-${f.id}-${l}`; if (!O.mayFill(v.who, f.id)) return `<p class="of-field"><span dir="auto">${shEsc(f.name)}</span><strong dir="auto">${shEsc(this.say(f, x || null))}</strong></p>`; if (v.f[k] === undefined) v.f[k] = x;
      return f.kind === "yes_no" || f.kind === "choice" ? `<label class="of-field" for="ofv${i}"><span dir="auto">${shEsc(f.name)}</span><select id="ofv${i}" data-in="of:sch:f:${k}">${[["", "–"], ...(f.kind === "yes_no" ? [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]] : f.choices.map((c) => [c, c]))].map(([a, b]) => `<option value="${shEsc(a)}"${a === v.f[k] ? " selected" : ""}>${shEsc(b)}</option>`).join("")}</select></label>`
        : `<label class="of-field" for="ofv${i}"><span dir="auto">${shEsc(f.name)}</span><input id="ofv${i}" data-in="of:sch:f:${k}" inputmode="${f.kind === "number" ? "numeric" : "text"}" autocomplete="off" value="${shEsc(v.f[k])}" placeholder="${shEsc(this.t("of_grid_eg", { x: f.kind === "number" ? "3" : f.kind === "day" ? v.E.today() : this.t("sch_ow_value_eg") }))}"></label>`; }).join("")}</div>${list.some((f) => O.mayFill(v.who, f.id)) ? `<div class="acl-acts">${v.btn("offill", "acl_save", "primary")}</div>` : ""}`) : "";
    const add = lead ? v.section(this.t("sch_ow_addf"), `<div class="acl-form">${v.field("ofB", "ofn", "crl_f_name", this.t("sch_ow_eg"))}${v.select("ofC", "ofk", "sch_ow_kind", SCHOOL.own.fields.kinds.map((k) => [k, this.kindWord(k)]))}${v.f["ofk"] === "choice" ? v.field("ofD", "ofc", "sch_ow_choices", this.t("sch_ow_choices_eg")) : ""}</div>${this.ticks("sch_ow_see", SOV_ROLES.map((r) => [`ofs-${r}`, v.role(r)]))}${this.ticks("sch_ow_fill", SOV_ROLES.map((r) => [`ofw-${r}`, v.role(r)]))}<div class="acl-acts">${v.btn("ofadd", "acl_save")}</div>`) : "";
    return `${v.top("sch_fields")}${rows.length ? v.table(["crl_f_name", "sch_ow_kind", "sch_ow_see", "sch_ow_fill", "of_col_action"], rows) : this.none()}${sure}${one}${add}`;
  }

  // ---- own reports ----
  private column(c: string): string { return c.startsWith("own:") ? this.O.fields.find((f) => f.id === c.slice(4))?.name ?? "" : this.t(c === "class" ? "sch_class" : c === "here" ? "sch_here_col" : c === "missing" ? "sch_ow_missing" : c === "owed" ? "of_still_owed" : "sch_ow_locker"); }
  private reportsPage(): string {
    const v = this.v, O = this.O, cols = O.columns(v.who), may = v.E.can(v.who, SCHOOL.own.reports.write), ready = O.ready(v.who), r = O.reports.find((x) => x.id === this.shown), run = r ? O.run(v.who, r.id) : null;
    const cell = (c: string, x: string | number | null): string => x === null ? "–" : c === "here" ? shEsc(v.c.share(Number(x))) : c === "owed" ? `<bdi>${shEsc(v.c.money(Number(x)))}</bdi>` : c.startsWith("own:") ? `<span dir="auto">${shEsc(this.say(O.fields.find((f) => f.id === c.slice(4)), String(x)))}</span>` : shEsc(x);
    const show = r && run ? v.section(r.name, `<p>${shEsc(this.t("sch_ow_count", { n: run.rows.length }))}</p>${run.left ? `<p class="note">${shEsc(this.t("sch_ow_left", { n: run.left }))}</p>` : ""}${run.rows.length ? `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr><th>${shEsc(this.t("sch_learner"))}</th>${run.columns.map((c) => `<th dir="auto">${shEsc(this.column(c))}</th>`).join("")}</tr></thead><tbody>${run.rows.map((x) => `<tr><td data-label="${shEsc(this.t("sch_learner"))}">${this.nm(x.learner)}</td>${x.cells.map((y, i) => `<td data-label="${shEsc(this.column(run.columns[i]!))}">${cell(run.columns[i]!, y)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : this.none()}`) : "";
    const where = O.fieldsFor(v.who), f = where.find((x) => x.id === v.f["orw"]);
    const list = O.reports.map((x) => [`<strong dir="auto">${shEsc(x.name)}</strong><br><span class="note">${this.nm(x.by)}</span>`, x.weekday === null ? "–" : shEsc(this.t(SOV_DAYS[x.weekday]!)), `<div class="acl-acts">${v.btn(`orshow:${x.id}`, "sch_ow_run", "link")}${x.by === v.who || v.E.can(v.who, SCHOOL.record.lead) ? v.btn(`ordrop:${x.id}`, "ex_remove", "link") : ""}</div>`]);
    const add = may ? v.section(this.t("sch_ow_addr"), `<div class="acl-form">${v.field("orA", "orn", "crl_f_name", this.t("sch_ow_rep_eg"))}${v.select("orB", "orc", "sch_class", [["", this.t("cc_any")], ...v.classes()])}${where.length ? v.select("orC", "orw", "sch_ow_only", [["", "–"], ...where.map((x): [string, string] => [x.id, x.name])]) : ""}${f ? (f.kind === "yes_no" || f.kind === "choice" ? v.select("orD", "orv", "sch_ow_is", f.kind === "yes_no" ? [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]] : f.choices.map((c) => [c, c])) : v.field("orD", "orv", "sch_ow_is", f.kind === "number" ? "3" : f.kind === "day" ? v.E.today() : this.t("sch_ow_value_eg"))) : ""}<label class="of-field" for="orE"><span>${shEsc(this.t("sch_ow_week"))}</span><select id="orE" data-order="fixed" data-why="time_size" data-in="of:sch:f:ord"><option value="">${shEsc(this.t("sch_ow_never"))}</option>${SOV_DAYS.map((d, i) => `<option value="${i}"${v.f["ord"] === String(i) ? " selected" : ""}>${shEsc(this.t(d))}</option>`).join("")}</select></label></div>${this.ticks("sch_ow_columns", cols.map((c) => [`orx-${c}`, this.column(c)]))}<div class="acl-acts">${v.btn("oradd", "acl_save", "primary")}</div>`) : "";
    return `${v.top("sch_reports")}${ready.length ? v.section(this.t("sch_ow_ready"), `<div class="acl-acts">${ready.map((x) => `<button class="secondary" data-act="of:sch:orshow:${x.id}" dir="auto">${shEsc(x.name)}</button>`).join("")}</div>`) : ""}${list.length ? v.table(["crl_f_name", "sch_ow_week", "of_col_action"], list) : this.none()}${show}${add}`;
  }

  // ---- the shop ----
  private state(o: SwnOrder): string { return this.t(o.state === "asked" ? "cw_bl_asked" : o.state === "ready" ? "mq_l_ready" : o.state === "given" ? "sch_ow_hand" : "sch_ow_off"); }
  private shopPage(): string {
    const v = this.v, O = this.O, may = v.E.can(v.who, SCHOOL.own.shop.write), item = (id: string) => O.items.find((i) => i.id === id)!, title = (i: { name: string; used: boolean }): string => `<strong dir="auto">${shEsc(i.name)}</strong>${i.used ? `<br><span class="note">${shEsc(this.t("sch_ow_used"))}</span>` : ""}`;
    const things = O.items.map((i) => [title(i), `<bdi>${shEsc(v.c.money(i.price))}</bdi>`, i.sizes.map((s) => `<bdi>${shEsc([s.size, s.stock].filter((x) => x !== "").join(": "))}</bdi>`).join("<br>"), may ? v.btn(`oishelf:${i.id}:${i.on ? 0 : 1}`, i.on ? "sch_ow_shelf_off" : "sch_ow_shelf_on", "link") : ""]);
    const open = [...O.orders].reverse().filter((o) => o.state !== "off").map((o) => { const i = item(o.item), sizes = i.sizes.filter((s) => s.size !== o.size && s.stock >= o.n);
      return [`${this.nm(o.learner)}<br><span class="note">${this.day(o.day)}</span>`, `${title(i)}<br><bdi>${shEsc([o.size, o.n > 1 ? `×${o.n}` : ""].filter(Boolean).join(" "))}</bdi>`, `<bdi>${shEsc(v.c.money(o.each * o.n))}</bdi>`, shEsc(this.state(o)), may ? `<div class="acl-acts">${o.state === "asked" ? v.btn(`olay:${o.id}`, "sch_ow_lay", "link") + v.btn(`ooff:${o.id}`, "sch_ow_calloff", "link") : o.state === "ready" ? v.btn(`ohand:${o.id}`, "sch_ow_hand", "link") : ""}${sizes.map((s) => `<button class="link" data-act="of:sch:oswap:${o.id}:${i.sizes.indexOf(s)}">${shEsc(`${this.t("sch_ow_swap")}: ${s.size}`)}</button>`).join("")}</div>` : ""]; });
    const sizes = O.items.flatMap((i) => i.sizes.map((s, n): [string, string] => [`${i.id}:${n}`, [i.name, i.used ? this.t("sch_ow_used") : "", s.size].filter(Boolean).join(" · ")]));
    return `${v.top("sch_shop")}${v.section(this.t("sch_ow_orders"), open.length ? v.table(["sch_learner", "of_col_what", "of_total", "of_col_state", "of_col_action"], open, [2]) : this.none())}${v.section(this.t("sch_ow_things"), `${things.length ? v.table(["of_col_what", "of_price", "wh_col_in_stock", "of_col_action"], things, [1]) : this.none()}${may && sizes.length ? `<div class="acl-form">${v.select("osA", "oss", "of_col_what", sizes)}${v.field("osB", "osn", "sch_ow_more", "10", "numeric")}</div><div class="acl-acts">${v.btn("ostock", "acl_save")}</div>` : ""}`)}
      ${may ? v.section(this.t("sch_ow_addi"), `<div class="acl-form">${v.field("oiA", "oin", "crl_f_name", this.t("sch_ow_item_eg"))}${v.field("oiB", "oip", "of_price", "12.00", "decimal")}${v.field("oiC", "ois", "sch_ow_sizes", "S 10, M 12, L 8")}${this.tick("oiu", this.t("sch_ow_used"))}</div><div class="acl-acts">${v.btn("oiadd", "acl_save")}</div>`) : ""}`;
  }

  // ---- lockers ----
  private lockersPage(): string {
    const v = this.v, O = this.O, d = v.E.today(), may = v.E.can(v.who, SCHOOL.own.lockers.write), end = v.termNow()?.to ?? shAdd(d, 90), last = end >= d ? end : shAdd(d, 90), free = O.lockers.filter((l) => !l.learner && !l.broken), empty = O.lockers.filter((l) => O.over(l));
    const rows = O.lockers.map((l) => [`<strong>${shEsc(l.no)}</strong>`, `<span dir="auto">${shEsc(l.place)}</span>`, l.broken ? shEsc(this.t("sch_ow_broken")) : l.learner ? this.nm(l.learner) : shEsc(this.t("hb_free")), l.until ? this.day(l.until) : "–", may ? `<div class="acl-acts">${l.learner ? v.btn(`olback:${l.id}`, "sch_ow_back", "link") : ""}${v.btn(`olmend:${l.id}:${l.broken ? 0 : 1}`, l.broken ? "sch_ow_mended" : "sch_ow_broken", "link")}</div>` : ""]);
    const without = this.kids().filter(([id]) => !O.lockerOf(id));
    const give = may && free.length && without.length ? v.section(this.t("sch_ow_give"), `<div class="acl-form">${v.select("olA", "oll", "sch_learner", without)}${v.select("olB", "olk", "sch_ow_locker", free.map((l) => [l.id, `${l.no} · ${l.place}`]))}${v.field("olC", "olu", "so_f_promo_to", last)}</div><div class="acl-acts">${v.btn("olgive", "acl_save", "primary")}</div><h3>${shEsc(this.t("sch_ow_class"))}</h3><div class="acl-form">${v.select("olD", "olc", "sch_class", v.classes())}</div><div class="acl-acts">${v.btn("olclass", "sch_ow_class")}</div>`) : "";
    const add = may ? v.section(this.t("sch_ow_addl"), `<div class="acl-form">${v.field("olE", "olp", "sc_col_place", this.t("sch_ow_place_eg"))}${v.field("olF", "olf", "sch_ow_from_no", "1", "numeric")}${v.field("olG", "olt", "sch_ow_to_no", "40", "numeric")}</div><div class="acl-acts">${v.btn("oladd", "acl_save")}</div>`) : "";
    return `${v.top("sch_lockers")}<p><strong>${shEsc(this.t("sch_ow_free", { n: free.length }))}</strong></p>${this.left.length ? `<p role="status">${shEsc(this.t("sch_ow_leftover", { list: this.left.map((x) => v.name(x)).join(", ") }))}</p>` : ""}${empty.length ? v.section(this.t("sch_ow_empty"), `<ul class="rows">${empty.map((l) => `<li><span><strong>${shEsc(l.no)}</strong> · ${this.nm(l.learner!)}${l.until ? ` · ${this.day(l.until)}` : ""}</span>${may ? v.btn(`olback:${l.id}`, "sch_ow_back", "link") : ""}</li>`).join("")}</ul>`) : ""}${rows.length ? v.table(["of_ftype_number", "sc_col_place", "sch_learner", "so_f_promo_to", "of_col_action"], rows) : this.none()}${give}${add}`;
  }
  draw(page: string): string { return page === "sch_fields" ? this.fieldsPage() : page === "sch_reports" ? this.reportsPage() : page === "sch_shop" ? this.shopPage() : this.lockersPage(); }

  act(rest: string): boolean {
    const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, O = this.O, w = v.who, s = (x: string): string => (f[x] ?? "").trim(), did = (r: ScRes, word = "acl_ok_kept", x?: Record<string, string | number>): boolean => v.said(r, word, x), wipe = (...l: string[]): void => { for (const x of l) f[x] = ""; }, ticked = (p: string): string[] => Object.keys(f).filter((x) => x.startsWith(p) && this.on(x)).map((x) => x.slice(p.length)), clear = (p: string): void => { for (const x of Object.keys(f)) if (x.startsWith(p)) f[x] = ""; };
    const until = (): string => s("olu") || (v.termNow()?.to ?? ""), acts: Record<string, () => void> = {
      ofadd: () => { if (did(O.addField(w, { name: s("ofn"), kind: (f["ofk"] || "text") as SwnKind, choices: s("ofc").split(/[,;،、]/), see: ticked("ofs-") as ScRole[], fill: ticked("ofw-") as ScRole[] }))) { wipe("ofn", "ofc"); clear("ofs-"); clear("ofw-"); } },
      ofdrop: () => { this.ask = a; }, ofkeep: () => { this.ask = ""; }, ofgone: () => { this.ask = ""; did(O.dropField(w, a)); clear(`ofv-${a}-`); },
      offill: () => { const l = f["ofl"] ?? ""; for (const x of O.fieldsFor(w)) { if (!O.mayFill(w, x.id)) continue; const key = `ofv-${x.id}-${l}`; if (!did(O.fill(w, x.id, l, f[key] ?? ""))) return; delete f[key]; } },
      oradd: () => { const r = O.addReport(w, { name: s("orn"), cls: f["orc"] ?? "", where: f["orw"] && s("orv") ? { field: f["orw"], value: s("orv") } : null, columns: ticked("orx-"), weekday: f["ord"] ? Number(f["ord"]) : null }); if (did(r)) { this.shown = r.id!; wipe("orn", "orv", "ord"); clear("orx-"); } },
      orshow: () => { this.shown = this.shown === a ? "" : a; }, ordrop: () => did(O.dropReport(w, a)),
      oiadd: () => { const sizes = sovSizes(s("ois")), price = v.c.minor(s("oip")); if (did(!sizes || price === null ? { ok: false, why: "figure" } : O.addItem(w, { name: s("oin"), price, used: this.on("oiu"), sizes }))) wipe("oin", "oip", "ois", "oiu"); },
      oishelf: () => did(O.shelf(w, a, b === "1")), ostock: () => { const [i = "", n = ""] = (f["oss"] ?? "").split(":"); if (did(O.stock(w, i, O.items.find((x) => x.id === i)?.sizes[Number(n)]?.size ?? "", shInt(s("osn"))))) wipe("osn"); },
      olay: () => did(O.lay(w, a)), ooff: () => did(O.callOff(w, a)), ohand: () => did(O.hand(w, a)), oswap: () => { const o = O.orders.find((x) => x.id === a); did(O.swap(w, a, O.items.find((i) => i.id === o?.item)?.sizes[Number(b)]?.size ?? "")); },
      oladd: () => { const r = O.addLockers(w, s("olp"), shInt(s("olf")), shInt(s("olt"))); if (did(r, "acl_rows_saved", { n: r.made })) wipe("olf", "olt"); }, olgive: () => { this.left = []; did(O.give(w, f["olk"] ?? "", f["oll"] ?? "", until())); },
      olclass: () => { const r = O.giveClass(w, f["olc"] ?? "", until()); if (did(r, "sch_ow_given", { n: r.given })) this.left = r.left; }, olback: () => { this.left = []; did(O.back(w, a)); }, olmend: () => did(O.mend(w, a, b === "1")),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; if (k !== "ofdrop") this.ask = ""; go(); return true;
  }
  /** The labelled sample: two fields, a report set for today, a shirt in sizes and lockers in every state. */
  sample(s: { a: string; zoe: string; kai: string; lea: string; max: string }): void {
    const O = this.O, d = this.v.E.today(), w = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7, bus = O.addField("ama", { name: this.t("sch_ow_eg"), kind: "text", choices: [], see: ["office", "teacher", "head"], fill: ["office", "head"] }).id!, choir = O.addField("ama", { name: this.t("sch_ow_eg2"), kind: "yes_no", choices: [], see: ["teacher", "head"], fill: ["teacher", "head"] }).id!;
    O.fill("ama", bus, s.zoe, this.t("sch_ow_value_eg")); O.fill("ama", choir, s.zoe, "yes"); O.fill("ama", choir, s.kai, "yes"); this.shown = O.addReport("ama", { name: this.t("sch_ow_rep_eg"), cls: "", where: { field: choir, value: "yes" }, columns: ["class", "here", "missing", "owed", "locker", `own:${bus}`], weekday: w }).id!;
    const shirt = O.addItem("omar", { name: this.t("sch_ow_item_eg"), price: 1_200, used: false, sizes: [{ size: "S", stock: 10 }, { size: "M", stock: 12 }, { size: "L", stock: 0 }] }).id!; O.addItem("omar", { name: this.t("sch_ow_item_eg"), price: 400, used: true, sizes: [{ size: "M", stock: 2 }] });
    const g = (l: string): string => this.v.E.guardians.find((x) => x.learner === l && x.limit === "none")?.person ?? ""; O.ask(g(s.kai), s.kai, shirt, "M", 2); O.hand("omar", (O.lay("omar", O.ask(g(s.lea), s.lea, shirt, "S", 1).id!), O.orders.at(-1)!.id));
    O.addLockers("omar", this.t("sch_ow_place_eg"), 1, 6); const L = O.lockers; O.give("omar", L[0]!.id, s.zoe, shAdd(d, 60)); O.give("omar", L[1]!.id, s.kai, d); O.mend("omar", L[3]!.id, true); O.give("omar", L[2]!.id, s.max, shAdd(d, 60));
  }
}
