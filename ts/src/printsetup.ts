/** Printing for the whole organisation, the part that is set up (blueprint 95; words dq_ in web/hardware, styles web/shell/hardware.css): a person's own
 *  printers and what is left of their limits; and, for the owner or a manager, the printers, limits, apps, moving in and what was changed.
 *  Drawn only here and in ts/src/printview.ts, on ts/src/driverfleet.ts. */
import { ckParseAmount } from "./checkout.js";
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { LiveDriverFleet, fltMay, type FltBy, type FltCap, type FltDone, type FltEvery, type FltFor, type FltPrinter, type FltWho } from "./driverfleet.js";
import { noticeHtml } from "./errorbox.js";
import { dvEsc, type DvLook } from "./hwview.js";

const DQ_REG = DRIVER_FLEET;
export interface DqLook extends DvLook { me: string; /** The day of a moment, in the reader's own way of writing it. */ day: (at: number) => string; money: (minor: number) => string; team: (id: string) => string; decimals: number }
/** What a person typed and opened on this page. */
export interface DqForm { f: Record<string, string>; tick: Set<string>; tab: string; open: string; said: { ok: boolean; text: string } | null; rows: { row: number; what: string }[] }
export const dqForm = (): DqForm => ({ f: {}, tick: new Set(), tab: "", open: "", said: null, rows: [] });
const DQ_KINDS = ["kitchen_printer", "label_printer", "office_printer", "receipt_printer", "ticket_printer"] as const, DQ_PLACES = ["front", "kitchen", "stock", "office", "entrance", "other"] as const, DQ_TABS = ["printers", "limits", "apps", "moving", "changes"] as const;
const DQ_PRICES = [["mono", "dq_p1"], ["color", "dq_p2"], ["mono2", "dq_p1"], ["color2", "dq_p2"]] as const;
/** What was changed, as two words people know. Who printed or fetched a paper is never in this list. */
const DQ_LOG: Record<string, readonly [string, string]> = { printer_added: ["dq_printers", "dv_h_added"], printer_changed: ["dq_printers", "dq_changed"], printer_removed: ["dq_printers", "dq_removed"], source_allowed: ["dq_apps", "dv_h_added"], source_stopped: ["dq_apps", "dq_removed"], source_refused: ["dq_apps", "ppl_at_vstate_refused"], limit: ["dq_limits", "dq_changed"], limit_off: ["dq_limits", "dq_removed"], given: ["dq_printers", "dv_h_added"], given_back: ["dq_printers", "dq_removed"], site_copied: ["dq_moving", "dv_h_added"], moved_in: ["dq_moving", "dv_h_added"] };
/** A username inside another language's sentence: it keeps its own direction. */
export const dqAt = (id: string): string => `\u2066@${id}\u2069`;
const dqKind = (L: DvLook, role: string): string => L.t(role === "office_printer" ? "dq_office" : `emk_hw_${role}`);
const dqBtn = (L: DvLook, act: string, word: string, main = false, on?: boolean): string => `<button type="button" class="${main ? L.primary : L.secondary}" data-act="dq:${dvEsc(act)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${dvEsc(L.t(word))}</button>`;

/** Fields of this page: a name above, the value kept while the page is drawn again. */
export class DqFields {
  constructor(private L: DvLook, private W: DqForm) {}
  text(k: string, word: string, hint: string, mode = "", more = ""): string { return `<label class="dq-field" for="dq_${k}"><span>${dvEsc(this.L.t(word))}${more ? ` · ${dvEsc(this.L.t(more))}` : ""}</span><input id="dq_${k}" data-in="dq:${k}" autocomplete="off"${mode} value="${dvEsc(this.W.f[k] ?? "")}" placeholder="${dvEsc(hint)}"></label>`; }
  pick(k: string, word: string, opts: readonly (readonly [string, string])[], fixed = false): string {
    const v = opts.some(([a]) => a === this.W.f[k]) ? this.W.f[k]! : opts[0]?.[0] ?? ""; this.W.f[k] = v;
    return `<label class="dq-field" for="dq_${k}"><span>${dvEsc(this.L.t(word))}</span><select id="dq_${k}" data-in="dq:${k}"${fixed ? ' data-order="fixed" data-why="time_size"' : ""}>${opts.map(([a, b]) => `<option value="${dvEsc(a)}"${a === v ? " selected" : ""}>${dvEsc(b)}</option>`).join("")}</select></label>`;
  }
  tick(k: string, label: string): string { return `<label class="dq-tick"><input type="checkbox" data-act="dq:tick:${dvEsc(k)}"${this.W.tick.has(k) ? " checked" : ""}><span>${dvEsc(label)}</span></label>`; }
}

const dqCapText = (L: DqLook, c: FltCap, n: number): string => (c.by === "money" ? L.money(n) : L.n(n));
/** A limit in words: whose it is, what it counts and how often it starts again. */
const dqCapName = (L: DqLook, c: FltCap): string => `${c.kind === "team" ? L.team(c.id) : dqAt(c.id)} · ${L.t(c.by === "money" ? "dq_cost" : c.by === "paper" ? "dq_paper" : "dq_pages")}${c.by === "paper" ? "" : ` · ${L.t(`dq_e_${c.every}`)}`}`;
export function mineHtml(F: LiveDriverFleet, W: DqForm, w: FltWho, L: DqLook): string {
  const t = L.t, D = new DqFields(L, W), l = F.mine(w), more = F.offered(w), left = F.left(w);
  const card = ({ p, first }: { p: FltPrinter; first: boolean }): string => `<li class="dv-card"><div class="dv-head"><strong data-names="off">${dvEsc(p.name)}</strong>${first ? `<span>${dvEsc(t("dq_first"))}</span>` : ""}</div><p class="dv-sub">${dvEsc(dqKind(L, p.role))} · ${dvEsc(t(`dv_p_${p.place}`))}${p.works ? "" : ` · ${dvEsc(t("emk_hwc_broken"))}`}</p>${p.note ? `<p class="dv-sub" data-names="off">${dvEsc(p.note)}</p>` : ""}<div class="dv-row">${first ? "" : dqBtn(L, `first:${p.id}`, "dq_mkfirst")}${dqBtn(L, `off:${p.id}`, "dv_remove")}</div></li>`;
  return `<section class="dv-place"><h3>${dvEsc(t("dq_mine"))}</h3>${l.length ? `<ul class="dv-list" data-order="fixed" data-why="most_used">${l.map(card).join("")}</ul>` : `<p>${dvEsc(t("dq_nomine"))}</p>`}
    ${more.length ? `<div class="dq-form">${D.pick("add", "dq_printers", more.map((p) => [p.id, `${p.name} · ${t(`dv_p_${p.place}`)}`] as const))}</div><div class="dv-row">${dqBtn(L, "add", "dv_add")}</div>` : ""}
    ${left.length ? `<ul class="dq-teams" data-order="fixed" data-why="most_used">${left.map((x) => `<li><strong>${dvEsc(dqCapName(L, x.cap))}</strong><span>${dvEsc(x.cap.by === "paper" ? `${t("dq_most")}: ${dqCapText(L, x.cap, x.cap.most)}` : t("dq_used", { n: dqCapText(L, x.cap, x.used), all: dqCapText(L, x.cap, x.cap.most) }))}</span></li>`).join("")}</ul>` : ""}</section>`;
}

/** What only the owner or a manager sees: five parts, one open at a time. */
export function setupHtml(F: LiveDriverFleet, W: DqForm, w: FltWho, L: DqLook, teams: readonly string[], /** The code that hangs on a printer. */ code: (id: string) => string = () => ""): string {
  if (!fltMay(L.role)) return ""; const t = L.t, D = new DqFields(L, W);
  const body = W.tab === "printers" ? dqPrinters(F, W, L, teams, D, code) : W.tab === "limits" ? dqLimits(F, W, L, teams, D) : W.tab === "apps" ? dqApps(F, L) : W.tab === "moving" ? dqMoving(F, W, L, D) : W.tab === "changes" ? dqChanges(F, L, teams) : "";
  return `<section class="dv-place dq-set"><div class="dv-row dq-tabs" role="group" aria-label="${dvEsc(t("dq_title"))}">${DQ_TABS.map((x) => dqBtn(L, `tab:${x}`, x === "changes" ? "dv_history" : `dq_${x}`, false, W.tab === x)).join("")}</div>${body}</section>`;
}
const dqSites = (F: LiveDriverFleet): string[] => [...new Set(F.printers.map((p) => p.site))].sort();
/** The fields that say what a printer is; the same when one is added and when one is changed. */
function dqAbout(W: DqForm, L: DqLook, D: DqFields, fresh: boolean): string {
  const t = L.t;
  return `<div class="dq-form">${D.text("name", "ppl_at_name", `${t("dv_p_office")} 2`)}${fresh ? D.text("address", "dq_address", "192.168.1.20", ' dir="ltr" inputmode="decimal"') + D.pick("kind", "dq_kind", DQ_KINDS.map((k) => [k, dqKind(L, k)] as const)) + D.text("site", "dq_site", `${t("ppl_qu_place")} 2`) : ""}${D.pick("place", "dv_where", DQ_PLACES.map((p) => [p, t(`dv_p_${p}`)] as const))}${D.text("note", "dq_note", t("dv_p_entrance"))}</div>
    <div class="dq-ticks">${D.tick("color", t("dq_p2"))}${D.tick("both", t("dq_sides"))}${D.tick("hide", t("dq_hide"))}</div><h4>${dvEsc(t("dq_price"))}</h4><div class="dq-form">${DQ_PRICES.filter(([k]) => W.tick.has("color") || !k.startsWith("color")).map(([k, word]) => D.text(`pr_${k}`, word, L.decimals ? "1.25" : "125", ' inputmode="decimal"', k.endsWith("2") ? "dq_sides" : "")).join("")}</div>`;
}
const dqTo = (L: DqLook, g: { kind: FltFor; to: string }): string => (g.kind === "all" ? L.t("dq_all") : g.kind === "person" ? dqAt(g.to) : g.kind === "team" ? `${L.t("dq_team")}: ${L.team(g.to)}` : L.t(`dv_p_${g.to}`));
function dqPrinters(F: LiveDriverFleet, W: DqForm, L: DqLook, teams: readonly string[], D: DqFields, code: (id: string) => string): string {
  const t = L.t, sites = dqSites(F), who = (W.f["gkind"] ?? "all") as FltFor;
  const change = (p: FltPrinter): string => `${dqAbout(W, L, D, false)}<div class="dv-row">${dqBtn(L, `save:${p.id}`, "ppl_sv_save", true)}${dqBtn(L, `gone:${p.id}`, "dv_remove")}${dqBtn(L, "close", "ppl_sv_close")}</div>
    <h4>${dvEsc(t("dq_who"))}</h4>${F.gives.some((g) => g.printer === p.id) ? `<ul class="dq-teams" data-order="alpha">${F.gives.filter((g) => g.printer === p.id).map((g) => `<li data-label="${dvEsc(dqTo(L, g))}"><strong>${dvEsc(dqTo(L, g))}${g.first ? ` · ${dvEsc(t("dq_first"))}` : ""}</strong>${dqBtn(L, `back:${g.kind}:${g.to}:${p.id}`, "dv_remove")}</li>`).join("")}</ul>` : ""}
    <div class="dq-form">${D.pick("gkind", "dq_who", [["all", t("dq_all")], ["place", t("ppl_qu_place")], ["team", t("dq_team")], ["person", t("dq_person")]])}${who === "place" ? D.pick("gplace", "dv_where", DQ_PLACES.map((x) => [x, t(`dv_p_${x}`)] as const)) : who === "team" ? D.pick("gteam", "dq_team", teams.map((x) => [x, L.team(x)] as const)) : who === "person" ? D.text("gperson", "username", "username", ' dir="ltr"') : ""}</div><div class="dq-ticks">${D.tick("gfirst", t("dq_first"))}</div><div class="dv-row">${dqBtn(L, `give:${p.id}`, "dv_add")}</div>${code(p.id)}`;
  const card = (p: FltPrinter): string => `<li class="dv-card${W.open === p.id ? " dq-open" : ""}"><div class="dv-head"><strong data-names="off">${dvEsc(p.name)}</strong><span>${dvEsc(t(p.works ? "emk_hwc_connected" : "emk_hwc_broken"))}</span></div><p class="dv-sub">${dvEsc(dqKind(L, p.role))} · ${dvEsc(t(`dv_p_${p.place}`))}${sites.length > 1 ? ` · <span data-names="off">${dvEsc(p.site)}</span>` : ""}</p>${p.address ? `<p class="dv-sub"><code dir="ltr" data-names="off">${dvEsc(p.address)}</code></p>` : ""}${W.open === p.id ? change(p) : `<div class="dv-row">${dqBtn(L, `edit:${p.id}`, "change")}</div>`}</li>`;
  return `<ul class="dv-list" data-order="alpha">${[...F.printers].sort((a, b) => (a.name < b.name ? -1 : 1)).map(card).join("")}</ul>${W.open ? `<div class="dv-row">${dqBtn(L, "close", "dq_new")}</div>` : `<h3>${dvEsc(t("dq_new"))}</h3>${dqAbout(W, L, D, true)}<div class="dv-row">${dqBtn(L, "put", "dv_add", true)}</div>`}`;
}
function dqLimits(F: LiveDriverFleet, W: DqForm, L: DqLook, teams: readonly string[], D: DqFields): string {
  const t = L.t, person = W.f["lkind"] === "person", by = (W.f["lby"] ?? "pages") as FltBy;
  const l = F.caps.map((c) => `<li data-label="${dvEsc(dqCapName(L, c))}"><div><strong>${dvEsc(dqCapName(L, c))}</strong><p class="dv-sub">${dvEsc(c.by === "paper" ? `${t("dq_most")}: ${dqCapText(L, c, c.most)}` : c.kind === "person" ? `${t("dq_most")}: ${dqCapText(L, c, c.most)}` : t("dq_used", { n: dqCapText(L, c, F.spent(c)), all: dqCapText(L, c, c.most) }))}</p></div>${dqBtn(L, `capoff:${c.kind}:${c.by}:${c.id}`, "dv_remove")}</li>`);
  return `<p class="dv-sub">${dvEsc(t("dq_limits_rule"))}</p>${l.length ? `<ul class="dq-teams" data-order="alpha">${l.join("")}</ul>` : ""}<div class="dq-form">${D.pick("lkind", "dq_who", [["team", t("dq_team")], ["person", t("dq_person")]])}${person ? D.text("lperson", "username", "username", ' dir="ltr"') : D.pick("lteam", "dq_team", teams.map((x) => [x, L.team(x)] as const))}${D.pick("lby", "dq_limits", [["pages", t("dq_pages")], ["money", t("dq_cost")], ["paper", t("dq_paper")]])}${by === "paper" ? "" : D.pick("levery", "dq_often", DQ_REG.caps.every.map((x) => [x, t(`dq_e_${x}`)] as const), true)}${D.text("lmost", "dq_most", by === "money" ? (L.decimals ? "25.00" : "25000") : "200", ' inputmode="decimal"')}</div><div class="dv-row">${dqBtn(L, "capset", "dv_add", true)}</div>`;
}
function dqApps(F: LiveDriverFleet, L: DqLook): string {
  const t = L.t, a = F.apps(), name = (x: string): string => (x === "lynkomni" ? "LynkOmni" : x.replace(/^app:/, "")), row = (x: string, act: string): string => `<li data-label="${dvEsc(name(x))}"><strong data-names="off">${dvEsc(name(x))}</strong>${act}</li>`;
  return `<h3>${dvEsc(t("dq_may"))}</h3><ul class="dq-teams" data-order="alpha">${a.may.map((x) => row(x, x === "lynkomni" ? "" : dqBtn(L, `appoff:${x}`, "dv_remove"))).join("")}</ul>${a.asked.length ? `<h3>${dvEsc(t("dq_asked"))}</h3><ul class="dq-teams" data-order="alpha">${a.asked.map((x) => row(x, dqBtn(L, `appon:${x}`, "ppl_at_allow"))).join("")}</ul>` : ""}`;
}
function dqMoving(F: LiveDriverFleet, W: DqForm, L: DqLook, D: DqFields): string {
  const t = L.t, sites = dqSites(F);
  return `<h3>${dvEsc(t("dq_paste"))}</h3><p class="dv-sub">${dvEsc(t("dq_cols"))}</p><label class="dq-field dq-wide" for="dq_list"><span>${dvEsc(t("dq_printers"))}</span><textarea id="dq_list" data-in="dq:list" data-draft="dq_list" rows="5" dir="ltr" placeholder="${dvEsc(`${t("dv_p_office")} 2, 192.168.1.20, A200, ${t("ppl_qu_place")} 2, ${dqKind(L, "office_printer")}`)}">${dvEsc(W.f["list"] ?? "")}</textarea></label>${W.rows.length ? `<ul class="dq-teams" data-order="fixed" data-why="numbered">${W.rows.map((r) => `<li><strong>${dvEsc(t("dq_row", { n: L.n(r.row) }))}</strong><span>${dvEsc(t(r.what === "address" ? "dq_x_address" : `dq_r_${r.what}`))}</span></li>`).join("")}</ul>` : ""}<div class="dv-row">${dqBtn(L, "movein", "dv_add", true)}</div>
    <h3>${dvEsc(t("dq_like"))}</h3>${F.wanted.length ? `<p>${dvEsc(t("dq_arrive"))}</p><ul class="dv-list" data-order="fixed" data-why="numbered">${F.wanted.map((p, i) => `<li class="dv-card"><div class="dv-head"><strong data-names="off">${dvEsc(p.name)}</strong><span data-names="off">${dvEsc(p.site)}</span></div><p class="dv-sub">${dvEsc(dqKind(L, p.role))} · ${dvEsc(t(`dv_p_${p.place}`))}</p>${D.text(`at${i}`, "dq_address", "192.168.1.20", ' dir="ltr" inputmode="decimal"')}<div class="dv-row">${dqBtn(L, `arrive:${i}`, "dv_add")}</div></li>`).join("")}</ul>` : `<div class="dq-form">${D.pick("from", "dq_site", sites.map((s) => [s, s] as const))}${D.text("newsite", "dq_site", `${t("ppl_qu_place")} 2`)}</div><div class="dv-row">${dqBtn(L, "likeit", "dv_add")}</div>`}`;
}
function dqChanges(F: LiveDriverFleet, L: DqLook, teams: readonly string[]): string {
  const t = L.t, l = F.log.filter((x) => DQ_LOG[x.what]).slice(-30).reverse();
  return l.length ? `<ol class="dv-log" data-order="fixed" data-why="time_size">${l.map((x) => `<li><span><strong>${dvEsc(`${t(DQ_LOG[x.what]![0])}: ${t(DQ_LOG[x.what]![1])}`)}</strong> <span data-names="off">${dvEsc(x.what.startsWith("limit") ? (teams.includes(x.about) ? L.team(x.about) : dqAt(x.about)) : x.about.replace(/^app:/, ""))}</span></span><span>${x.by ? `<span data-names="off">${dvEsc(dqAt(x.by))}</span> · ` : ""}${dvEsc(L.when(x.at))}</span></li>`).join("")}</ol>` : `<p>–</p>`;
}
export const saidHtml = (W: DqForm, L: DvLook): string => (W.said ? noticeHtml(L.t, W.said.ok ? { level: "success", text: L.t(W.said.text) } : { level: "error", text: L.t(W.said.text), how: L.t("dq_fix") }) : "");

/** A whole number a person typed, in the digits of the scripts we know. */
export const dqWhole = (s: string): number => ckParseAmount(s, 0) ?? -1;
export function setupAct(F: LiveDriverFleet, W: DqForm, w: FltWho, k: string, v: string, role: string, decimals: number, kindOf: (word: string) => string): boolean {
  const f = W.f, me = w.id, say = (r: FltDone): boolean => { const why = r.ok ? "" : r.why; W.said = { ok: r.ok, text: r.ok ? "dq_changed" : ["person", "address", "already", "self_only", "nothing"].includes(why) ? `dq_x_${why}` : why === "too_many" ? "dq_x_number" : "dq_x_other" }; return r.ok; };
  /** The prices of 100 pages, in thousandths for one page: exact, never a fraction of a coin. */
  const price = (): FltPrinter["cost"] | null | undefined => {
    const n = Object.fromEntries(DQ_PRICES.map(([x]) => [x, (f[`pr_${x}`] ?? "").trim() ? ckParseAmount(f[`pr_${x}`]!, decimals) : undefined])); if (Object.values(n).some((x) => x === null)) return null; const m = n["mono"], c = n["color"] ?? m, m2 = n["mono2"], c2 = n["color2"] ?? m2; if (m === undefined) return m2 === undefined && n["color"] === undefined && n["color2"] === undefined ? undefined : null;
    return { mono: m! * 10, color: c! * 10, ...(m2 === undefined ? {} : { both: { mono: m2! * 10, color: c2! * 10 } }) };
  };
  const about = (): { note: string; color: boolean; both: boolean; hidden: boolean; place: string } => ({ note: (f["note"] ?? "").trim().slice(0, DQ_REG.printer.note_max), color: W.tick.has("color"), both: W.tick.has("both"), hidden: W.tick.has("hide"), place: f["place"] ?? "other" }), clear = (): void => { for (const x of ["name", "address", "note", ...DQ_PRICES.map(([p]) => `pr_${p}`)]) f[x] = ""; W.tick.clear(); W.open = ""; };
  switch (k) {
    case "tick": if (!W.tick.delete(v)) W.tick.add(v); return true;
    case "tab": W.tab = W.tab === v ? "" : v; clear(); return true;
    case "add": say(F.add(w, f["add"] ?? "")); return true;
    case "off": say(F.takeOff(w, v)); return true;
    case "first": say(F.first(w, v)); return true;
    case "edit": { const p = F.get(v); if (!p) return true; clear(); W.open = v; f["name"] = p.name; f["note"] = p.note ?? ""; f["place"] = p.place; const show = (n: number | undefined): string => (n === undefined ? "" : (n / 10 / 10 ** decimals).toFixed(decimals)); f["pr_mono"] = show(p.cost?.mono); f["pr_color"] = show(p.cost?.color); f["pr_mono2"] = show(p.cost?.both?.mono); f["pr_color2"] = show(p.cost?.both?.color); if (p.color) W.tick.add("color"); if (p.both) W.tick.add("both"); if (p.hidden) W.tick.add("hide"); return true; }
    case "close": clear(); return true;
    case "save": case "put": {
      const cost = price(), name = (f["name"] ?? "").trim(); if (cost === null) { say({ ok: false, why: "too_many" }); return true; } if (!name || [...name].length > DQ_REG.printer.name_max) { say({ ok: false, why: "nothing" }); return true; }
      const { cost: _was, ...old } = F.get(v) ?? { cost: undefined }; const r = k === "save" ? F.put({ ...(old as FltPrinter), ...about(), name, ...(cost ? { cost } : {}) }, me, role) : F.byAddress({ ...about(), name, address: f["address"] ?? "", site: (f["site"] ?? "").trim() || w.site, role: f["kind"] ?? "office_printer", model: "", ...(cost ? { cost } : {}) }, me, role);
      if (say(r)) clear(); return true;
    }
    case "gone": if (say(F.drop(v, me, role))) clear(); return true;
    case "give": { const kind = (f["gkind"] ?? "all") as FltFor, to = kind === "place" ? f["gplace"] ?? "" : kind === "team" ? f["gteam"] ?? "" : kind === "person" ? (f["gperson"] ?? "").trim().replace(/^@/, "").toLowerCase() : ""; if (say(F.give({ printer: v, kind, to, first: W.tick.has("gfirst") }, true, me, role))) { W.tick.delete("gfirst"); f["gperson"] = ""; } return true; }
    case "back": { const [kind, to = "", ...id] = v.split(":"); say(F.give({ printer: id.join(":"), kind: kind as FltFor, to, first: false }, false, me, role)); return true; }
    case "capset": { const kind = f["lkind"] === "person" ? "person" : "team", by = (f["lby"] ?? "pages") as FltBy, most = by === "money" ? ckParseAmount(f["lmost"] ?? "", decimals) ?? -1 : dqWhole(f["lmost"] ?? ""), id = kind === "person" ? (f["lperson"] ?? "").trim().replace(/^@/, "").toLowerCase() : f["lteam"] ?? ""; if (say(F.cap({ kind, id, by, every: (f["levery"] ?? "month") as FltEvery, most }, true, me, role))) f["lmost"] = ""; return true; }
    case "capoff": { const [kind, by, ...id] = v.split(":"), c = F.caps.find((x) => x.kind === kind && x.by === by && x.id === id.join(":")); if (c) say(F.cap(c, false, me, role)); return true; }
    case "appon": case "appoff": say(F.allow(v, k === "appon", me, role)); return true;
    case "movein": {
      const l = (f["list"] ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((x) => { const c = x.split(/\t|,|;/).map((y) => y.trim()); return { name: c[0] ?? "", address: c[1] ?? "", model: c[2] ?? "", site: c[3] ?? "", role: kindOf(c[4] ?? "") }; }), r = F.moveIn(l, me, role); W.rows = !r.ok && "rows" in r ? r.rows : [];
      if (!r.ok) W.said = { ok: false, text: W.rows.length ? "dq_x_other" : "dq_x_nothing" }; else { say(r); f["list"] = ""; } return true;
    }
    case "likeit": { const to = (f["newsite"] ?? "").trim(); say(to ? F.copySite(f["from"] ?? "", to, me, role) : { ok: false, why: "nothing" }); return true; }
    case "arrive": if (say(F.arrived(Number(v), f[`at${v}`] ?? "", me, role))) for (const x of Object.keys(f)) if (/^at\d+$/.test(x)) f[x] = ""; return true;
    default: return false;
  }
}
/** The word a person wrote for a kind of printer, or the kind's own name, as the kind; empty when it is neither. */
export const dqKindOf = (L: DvLook) => (word: string): string => DQ_KINDS.find((k) => k === word || dqKind(L, k).toLocaleLowerCase() === word.toLocaleLowerCase()) ?? "";
