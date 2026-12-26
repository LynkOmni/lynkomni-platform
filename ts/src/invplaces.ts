/** LynkInv's Addresses and visits (MAP; catalog/connections.v1.json inv-map): where invoices go, a street that got a new name, and a round
 *  of visits to customers who still owe, on LynkMap. An issued invoice keeps the address of its day; a new street name waits as a draft
 *  until a person says yes; a round is an estimate and says so where no road is known. Rules: ts/src/invlive.ts and maproad.ts. Words:
 *  web/office (ipl_). The host binds data-act (of:ipl:...) and data-in (of:ipl:...). */
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import type { LiveInvoices } from "./invlive.js";
import { ivMoney } from "./invview.js";
import type { LocPlace } from "./location.js";
import { mrRound, mrSays } from "./maproad.js";
import type { MrRound } from "./maproad.js";
import { mwLand } from "./mapworld.js";
import type { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface IplCtx { t: Tf; places: PlaceBook; inv: () => LiveInvoices; lang: () => string; icon: (id: string) => string; sample: () => void; /** Its customers are the invented ones. */ sampleOn: () => boolean }
/** Where the sample's customers are, and their streets: invented, and only for the sample. */
const IPL_SAMPLE: readonly [string, LocPlace][] = [["14 KG 7 Ave", [-1_270_500, 36_811_000]], ["3 KN 4 Ave", [-1_299_000, 36_842_000]], ["8 KG 7 Ave", [-1_286_000, 36_795_000]]];
export const IPL_PAGES = ["inv_places"] as const;
const IPL_STOPS = 20;
const iplEsc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class InvPlacesView {
  note: { ok: boolean; text: string } | null = null; visit: string[] = []; private was = ""; private now = "";
  private g = new DataGrid("ip", [], 0); private map: PlaceMap; private round: { key: string; r: MrRound } | null = null;
  constructor(private c: IplCtx) { this.map = new PlaceMap((k, v) => c.t(k, v), "of:ipl", "iplMap", () => c.places, () => this.show()); }
  private T = (k: string, v?: Record<string, string | number>): string => iplEsc(this.c.t(k, v));
  private grid(): DataGrid {
    const g = new DataGrid("ip", [{ key: "customer", label: "of_customer", kind: "choice", options: this.c.inv().customers.map((x) => [x.id, x.name] as [string, string]) }, { key: "address", label: "crl_f_address", kind: "text", hint: "crl_hint_address" }], 0), old = this.g as unknown as { pasted?: string };
    g.rows = this.g.rows.length ? this.g.rows : [{ customer: "", address: "" }]; (g as unknown as { pasted: string }).pasted = old.pasted ?? ""; return (this.g = g);
  }
  /** What each customer still owes, one line for each currency, the most days late first. */
  private owes(): Map<string, { by: Map<string, number>; days: number }> {
    const L = this.c.inv(), out = new Map<string, { by: Map<string, number>; days: number }>();
    for (const i of L.invoices) { if (i.kind !== "invoice" || !i.no || !["issued", "viewed", "part_paid", "overdue", "disputed"].includes(i.state)) continue; const n = L.open(i); if (n <= 0) continue; const x = out.get(i.customer) ?? { by: new Map<string, number>(), days: 0 }; x.by.set(i.currency, (x.by.get(i.currency) ?? 0) + n); out.set(i.customer, x); }
    for (const q of L.queue()) { const c = L.customers.find((x) => x.id === q.customer || x.name === q.customer), x = c && out.get(c.id); if (x) x.days = Math.max(x.days, q.days); }
    return out;
  }
  private sums = (x?: { by: Map<string, number> }): string => (x ? [...x.by].map(([cur, n]) => ivMoney(n, cur)).join(" + ") : "");
  private name = (id: string): string => this.c.inv().customer(id)?.name ?? id;
  /** The chosen customers who are on the map, in the order that keeps the round short. */
  private way(): { ids: string[]; r: MrRound } | null {
    const ids = this.visit.filter((id) => this.c.places.get(this.name(id))); if (ids.length < 2) return null; const at = ids.map((id) => this.c.places.get(this.name(id))!.at), key = at.map((p) => p.join()).join(";");
    if (this.round?.key !== key) this.round = { key, r: mrRound(mwLand(), at, Math.floor(Date.now() / 1000)) }; return { ids: this.round.r.order.map((i) => ids[i]!), r: this.round.r };
  }
  private show(): PlShow | null {
    const L = this.c.inv(), owes = this.owes(), way = this.way(); if (!L.customers.length) return null;
    return { near: true, title: "fcm_title", rule: "ipl_map_rule", ways: way ? way.r.legs.map((l) => ({ pts: l.line, ...(l.road ? {} : { gap: true }) })) : [],
      marks: L.customers.map((c) => { const n = way ? way.ids.indexOf(c.id) : -1, o = owes.get(c.id); return { key: c.id, place: c.name, text: n >= 0 ? String(n + 1) : o ? "!" : "·", name: `${n >= 0 ? `${n + 1}. ` : ""}${c.name}${o ? `, ${this.c.t("of_still_owed")}: ${this.sums(o)}` : ""}` }; }),
      card: (id) => { const c = L.customer(id), o = owes.get(id); return c ? `<p><strong>${iplEsc(c.name)}</strong>${c.address ? ` · ${iplEsc(c.address)}` : ""}${o ? ` · ${this.T("of_still_owed")}: ${iplEsc(this.sums(o))}` : ""}</p>` : ""; } };
  }
  draw(): string {
    const L = this.c.inv(), owes = this.owes(), head = `<h1>${this.T("of_page_inv_places")}</h1>${this.c.sampleOn() ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${this.T("iv_sample_on")}</span></p>` : ""}${this.note ? noticeHtml(this.c.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.c.t("acl_fix_and_save") }) : ""}`;
    if (!L.customers.length) return `${head}<div class="of-empty"><p>${this.T("so_none")}</p><div class="acl-acts"><button class="secondary" data-act="of:ipl:sample">${this.T("so_load_sample")}</button></div></div>`;
    const way = this.way(), say = mrSays(this.c.lang()), rows = L.customers.slice().sort((a, b) => (owes.get(b.id)?.days ?? -1) - (owes.get(a.id)?.days ?? -1)).map((c) => { const o = owes.get(c.id), on = this.visit.includes(c.id); return `<tr><td data-label="${this.T("of_customer")}"><strong>${iplEsc(c.name)}</strong></td><td data-label="${this.T("crl_f_address")}">${c.address ? iplEsc(c.address) : "–"}</td><td class="of-num" data-label="${this.T("of_still_owed")}">${iplEsc(this.sums(o))}</td><td class="of-num" data-label="${this.T("acl_col_days_late")}">${o?.days ? o.days : ""}</td><td data-label="${this.T("prp_visit")}"><button class="secondary" data-act="of:ipl:visit:${iplEsc(c.id)}" aria-pressed="${on}" aria-label="${this.T("prp_visit")}: ${iplEsc(c.name)}">${this.T("prp_visit")}</button></td></tr>`; }).join("");
    const drafts = L.newAddress.map((d) => `<li><p><strong>${iplEsc(this.name(d.customer))}</strong><br>${iplEsc(d.was)} → ${iplEsc(d.now)}</p><div class="acl-acts"><button class="primary" data-act="of:ipl:take:${iplEsc(d.customer)}">${this.T("cm_accept")}</button><button class="secondary" data-act="of:ipl:keep:${iplEsc(d.customer)}">${this.T("ipl_keep_old")}</button></div></li>`).join("");
    const plan = way ? `<section class="of-form"><h2>${this.T("ipl_round")}</h2><p role="status">${iplEsc(`${say.km(way.r.m)}${way.r.s === null ? "" : ` · ${say.time(way.r.s)}`}`)}</p><ol>${way.ids.map((id, i) => `<li>${iplEsc(this.name(id))}${i ? ` <span class="note">${iplEsc(say.km(way.r.legs[i - 1]!.m))}${way.r.legs[i - 1]!.road ? "" : ` · ${this.T("ipl_straight")}`}</span>` : ""}</li>`).join("")}</ol><p class="note">${this.T("ipl_round_rule")}</p></section>` : "";
    return `${head}<table class="of-table of-stack"><thead><tr>${["of_customer", "crl_f_address", "of_still_owed", "acl_col_days_late", "prp_visit"].map((k, i) => `<th${i === 2 || i === 3 ? ' class="of-num"' : ""}>${this.T(k)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
      ${this.map.html()}${plan}<section class="of-form"><h2>${this.T("ipl_add")}</h2><p class="note">${this.T("ipl_add_rule")}</p>${this.grid().html(this.c.t, iplEsc, "of:ipl:grid")}<div class="acl-acts"><button class="primary" data-act="of:ipl:save">${this.T("acl_save")}</button></div></section>
      <section class="of-form"><h2>${this.T("ipl_street")}</h2><p class="note">${this.T("ipl_street_rule")}</p><div class="acl-form"><label class="of-field" for="iplWas"><span>${this.T("ipl_was")}</span><input id="iplWas" data-in="of:ipl:was" autocomplete="off" value="${iplEsc(this.was)}" placeholder="${iplEsc(this.c.t("of_grid_eg", { x: "KG 7 Ave" }))}"></label><label class="of-field" for="iplNow"><span>${this.T("ipl_now")}</span><input id="iplNow" data-in="of:ipl:now" autocomplete="off" value="${iplEsc(this.now)}" placeholder="${iplEsc(this.c.t("of_grid_eg", { x: "Umuganda Ave" }))}"></label></div><div class="acl-acts"><button class="secondary" data-act="of:ipl:street">${this.T("ipl_find")}</button></div>${drafts ? `<ul class="rows">${drafts}</ul>` : ""}</section>`;
  }
  /** The sample's customers with their streets and places, put in the way a person would. */
  sample(): void { this.c.sample(); this.c.inv().customers.slice(0, IPL_SAMPLE.length).forEach((c, i) => { const [street, at] = IPL_SAMPLE[i]!; this.c.inv().setAddress(c.id, street); if (!this.c.places.get(c.name)) this.c.places.set(c.name, at, "u-owner"); this.visit.push(c.id); }); }
  private save(): void {
    const g = this.grid(), keep: typeof g.rows = []; let n = 0, why = ""; for (const x of g.filled()) { const r = this.c.inv().setAddress(x["customer"] ?? "", x["address"] ?? ""); if (r.ok) n++; else { keep.push(x); why ||= r.why!; } }
    g.rows = keep; if (!keep.length) g.reset(1); this.note = why ? { ok: false, text: this.c.t(why) } : n ? { ok: true, text: this.c.t("fb_ok_saved") } : { ok: false, text: this.c.t("ipl_why_address") };
  }
  act(a: string, who = "u-owner"): boolean {
    if (!a.startsWith("of:ipl:")) return false; const [k = "", v = ""] = a.slice(7).split(":"), L = this.c.inv(); if (k !== "grid") this.note = null; const m = this.map.act(a, who); if (m) { this.note = m.note; return true; }
    if (k === "sample") this.sample(); else if (k === "save") this.save(); else if (k === "grid") this.grid().act(a.slice(12));
    else if (k === "visit") { if (this.visit.includes(v)) this.visit = this.visit.filter((x) => x !== v); else if (this.visit.length >= IPL_STOPS) this.note = { ok: false, text: this.c.t("ipl_why_most", { n: IPL_STOPS }) }; else { this.visit.push(v); if (!this.c.places.get(this.name(v))) this.note = { ok: false, text: this.c.t("fcm_missing", { n: this.name(v) }) }; } }
    else if (k === "street") { const r = L.streetRenamed(this.was, this.now); this.note = r.ok ? { ok: true, text: this.c.t("ipl_found", { n: r.id! }) } : { ok: false, text: this.c.t(r.why!) }; if (r.ok) this.was = this.now = ""; }
    else if (k === "take" || k === "keep") { const r = L.takeAddress(v, k === "take"); this.note = r.ok ? { ok: true, text: this.c.t("fb_ok_saved") } : { ok: false, text: this.c.t(r.why!) }; }
    return true;
  }
  input(key: string, v: string): boolean { if (!key.startsWith("of:ipl:")) return false; if (this.map.input(key, v)) return true; const k = key.slice(7); if (k === "was") this.was = v; else if (k === "now") this.now = v; else if (k.startsWith("grid:")) this.g.input(k.slice(5), v); return true; }
  reset(): void { this.note = null; }
}
