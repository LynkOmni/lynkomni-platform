/** What the layout needs, on the page of the layout maker (LL piece 2; owner 26 December 2026; section 8; blueprint 64.12.12): the shopping list with its cost, the set-up sheet,
 *  what goes back, a layout from a budget, and the family who looks and chooses. The counting is ts/src/plancount.ts. Prices typed here are the person's own; a price that nobody gave
 *  is said to be missing. Words pp_n_ (web/office). */
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import { noticeHtml } from "./errorbox.js";
import { LAYOUTS } from "./layouts.generated.js";
import { PcReturn, pcAny, pcBudget, pcCost, pcKey, pcNeeds, pcSteps } from "./plancount.js";
import type { PcFit, PcNeed } from "./plancount.js";
import type { PlacePlan, PpBook, PpReady } from "./placeplan.js";
import { pdMini, pdName } from "./plandraw.js";
import type { OrderCloud } from "./ordercloud.js";
import { outAddressHtml } from "./outlink.js";
import type { PvKept } from "./planmine.js";

export interface NdHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; now: () => number; lang: () => string; act: string; money: (n: number) => string; minor: (s: string) => number | null;
  btn: (act: string, word: string, cls?: string, more?: string) => string; raw: (act: string, text: string, cls?: string, more?: string) => string; field: (k: string, word: string, v: string, eg?: string, more?: string, label?: string) => string; select: (k: string, word: string, l: readonly (readonly [string, string])[], v: string) => string;
  P: () => PlacePlan; mine: () => PvKept[]; kinds: () => readonly PpReady[]; table: (n: number) => string; /** The cheapest price for one that a supplier on LynkOmni gives now. */ price: (x: PcNeed) => number | undefined; sample: () => boolean; /** The cloud behind a real page. */ orders?: () => OrderCloud | null; tell: (level: "success" | "warning" | "info", text: string) => void; work: (P: PlacePlan) => void; plan: (b: string) => PlacePlan;
}
type NdSheet = "get" | "up" | "back";
const ND_SHEETS: readonly NdSheet[] = ["get", "up", "back"], ND_WORD: Record<NdSheet, string> = { get: "pp_n_get", up: "pp_n_up", back: "pp_n_back" };
/** The names of the things, for the pages that carry only the words they name. */
export const ND_ITEM: Record<PcNeed["item"], string> = { round_table: "pp_round_table", long_table: "pp_long_table", chair: "pp_n_chair", sofa: "pp_n_sofa", cover: "pp_n_cover", plate: "pp_n_plate", stage: "pp_stage", screen: "pp_screen", dance: "pp_q_dance", bar: "pp_q_bar", food: "pp_q_food", cake: "pp_q_cake", music: "pp_q_music" };
export const ndName = (t: NdHost["t"], n: (x: number) => string, x: { item: PcNeed["item"]; size: number }): string => (x.size ? `${t(ND_ITEM[x.item])} (${n(x.size)})` : t(ND_ITEM[x.item]));
export class PlanNeed {
  private sheet: NdSheet = "get"; private own = new Map<string, number>(); private R = new PcReturn(() => pcNeeds(this.h.P())); private bud = { kind: "wedding" as PpReady, people: 150, money: null as number | null }; private got: ReturnType<typeof pcBudget> | null = null; budgetOpen = false; vote: { ids: PvKept[]; votes: Map<string, number>; me: number | null; code?: string; count?: number[] } | null = null; private pick = ["", ""];
  constructor(private h: NdHost) {}
  clean(): void { this.R.back.clear(); this.got = null; }
  private name(x: PcNeed): string { return ndName(this.h.t, this.h.n, x); }
  private price(x: PcNeed): number | undefined { return this.own.get(pcKey(x)) ?? this.h.price(x); }
  private prices(l: readonly PcNeed[]): Map<string, number> { return new Map(l.flatMap((x) => { const p = this.price(x); return p === undefined ? [] : [[pcKey(x), p] as const]; })); }
  private card(h: string, x: string, cls = ""): string { return `<section class="of-form ${cls}"><h2>${this.h.e(this.h.t(h))}</h2>${x}</section>`; }
  private note(k: string, v?: Record<string, string | number>): string { return `<p class="note">${this.h.e(this.h.t(k, v))}</p>`; }
  private len(m: number): string { const feet = !!this.h.P().b.feet; return new Intl.NumberFormat(this.h.lang(), { style: "unit", unit: feet ? "foot" : "meter", maximumFractionDigits: 1 }).format(feet ? m / 0.3048 : m); }

  // ---- the list, the sheet and what goes back
  html(): string {
    const { t, e, n, money } = this.h, P = this.h.P(); if (!pcAny(P)) return ""; const l = pcNeeds(P); if (!l.length) return ""; const tabs = `<div class="pp-tabs" role="tablist">${ND_SHEETS.map((s) => `<button type="button" role="tab" aria-selected="${this.sheet === s}" data-act="${this.h.act}:nsheet:${s}">${e(t(ND_WORD[s]))}</button>`).join("")}</div>`; let body: string;
    if (this.sheet === "get") { const c = pcCost(l, this.prices(l)); body = `${this.note("pp_n_get_how")}<ul class="rows pp-rows pp-need">${l.map((x) => { const p = this.price(x), k = pcKey(x); return `<li><span><strong>${e(n(x.n))}</strong> ${e(this.name(x))}</span>${this.h.field(`np_${k}`, "sc_col_unit_price", this.own.has(k) ? this.plain(p!) : "", p === undefined ? "2.50" : this.plain(p), ' inputmode="decimal"', `${t("sc_col_unit_price")}: ${this.name(x)}`)}<strong class="pp-need-sum">${e(p === undefined ? "–" : money(p * x.n))}</strong></li>`; }).join("")}</ul><p class="pp-sum"><span>${e(t("of_total"))}</span><strong>${e(money(c.total))}</strong></p>${c.none.length ? noticeHtml(t, { level: "info", text: t("pp_n_none", { what: c.none.map((x) => this.name(x)).join(", ") }) }) : ""}`; }
    else if (this.sheet === "up") body = `${this.note("pp_n_up_how")}<ol class="pp-steps">${this.steps().slice(0, 12).map((r) => `<li><strong data-names="off">${e(r[0]!)}</strong><br><span class="note">${e(r.slice(1).filter(Boolean).join(" · "))}</span></li>`).join("")}</ol>${pcSteps(P).length > 12 ? this.note("pp_n_more", { n: n(pcSteps(P).length - 12) }) : ""}`;
    else { const left = this.R.left(); body = `${this.note("pp_n_back_how")}<ul class="rows pp-rows pp-need">${l.map((x) => { const k = pcKey(x), b = this.R.back.get(k) ?? 0; return `<li><span>${e(this.name(x))}<br><span class="note">${e(t("gv_of", { a: n(Math.min(b, x.n)), b: n(x.n) }))}</span></span>${this.h.field(`nb_${k}`, "pp_n_is_back", b ? String(b) : "", String(x.n), ' inputmode="numeric"', `${t("pp_n_is_back")}: ${this.name(x)}`)}${this.h.btn(`nall:${k}`, "of_filter_all", b >= x.n ? "primary" : "secondary", ` aria-pressed="${b >= x.n}" aria-label="${e(`${t("of_filter_all")}: ${this.name(x)}`)}"`)}</li>`; }).join("")}</ul>${left.length ? noticeHtml(t, { level: "info", text: t("pp_n_left", { what: left.map((x) => `${n(x.n)} ${this.name(x.need)}`).join(", ") }) }) : noticeHtml(t, { level: "success", text: t("pp_n_done") })}`; }
    return this.card("pp_n_h", `${tabs}${body}${outputsHtml(t, e, `${this.h.act}:nout`)}`, "pp-wide");
  }
  private plain(n: number): string { return this.h.money(n).replace(/[^\d.,\u0660-\u0669\u06f0-\u06f9]/g, "").replace(/^[.,]+|[.,]+$/g, "") || String(n); }
  private steps(): string[][] { const P = this.h.P(), { t, n } = this.h; return pcSteps(P).map((s) => { const p = P.part(s.part)!; return [pdName(P, p, t), P.floors.length > 1 ? P.floors[s.floor] ?? "" : "", t("pp_n_at", { x: this.len(s.x), y: this.len(s.y) }), s.chairs ? `${n(s.chairs)} ${t("pp_n_chair")}` : ""]; }); }
  /** The three papers. */
  paper(s: NdSheet = this.sheet): OutDoc {
    const P = this.h.P(), { t, n, money } = this.h, l = pcNeeds(P), pr = this.prices(l), c = pcCost(l, pr); let sections: DocSection[];
    if (s === "get") sections = [{ heading: t("pp_n_get"), table: { head: [t("gd_thing"), t("pp_doc_n"), t("sc_col_unit_price"), t("of_total")], rows: [...l.map((x) => { const p = pr.get(pcKey(x)); return [this.name(x), n(x.n), p === undefined ? "" : money(p), p === undefined ? "" : money(p * x.n)]; }), [t("of_total"), "", "", money(c.total)]], num: [1, 2, 3] } }];
    else if (s === "up") sections = [{ heading: t("pp_n_up"), table: { head: ["", t("gd_thing"), t("wh_col_where"), t("of_done")], rows: this.steps().map((r, i) => [n(i + 1), r[0]!, r.slice(1).filter(Boolean).join(" · "), ""]) } }];
    else sections = [{ heading: t("pp_n_back"), table: { head: [t("gd_thing"), t("pp_doc_n"), t("pp_n_is_back")], rows: l.map((x) => { const b = this.R.back.get(pcKey(x)); return [this.name(x), n(x.n), b ? n(b) : ""]; }), num: [1, 2] } }];
    return { title: P.name, about: [t(ND_WORD[s])], sections, lang: this.h.lang(), dir: typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: `${P.name} ${t(ND_WORD[s])}` };
  }

  // ---- start from my budget
  budget(): string {
    const { t, e, n, money } = this.h, B = this.bud, kinds = this.h.kinds().filter((k) => (LAYOUTS.needs.kinds as readonly string[]).includes(k) && k !== "empty"); if (!kinds.length) return ""; if (!this.budgetOpen) return `<div class="acl-acts">${this.h.btn("nbud:1", "pp_n_bud")}</div>`; const G = this.got;
    const fit = (f: PcFit, i: number): string => `<div><div class="pp-pic">${pdMini(f.P, { t, esc: e, num: n })}</div><div><strong>${e(t(`pp_t_${B.kind}_${f.template}`))}</strong><p class="note">${e(`${t("pp_n_places", { n: n(f.P.totals().places) })} · ${money(f.total)}`)}</p></div>${this.h.btn(`nuse:${i}`, "pp_use", "primary")}</div>`;
    const out = !G ? "" : G.fits.length ? `<p>${e(t("pp_n_bud_fits"))}</p><div class="pp-cards">${G.fits.map(fit).join("")}</div>` : noticeHtml(t, G.short ? { level: "info", text: t("pp_n_bud_none", { min: money(G.short.fit.total), by: money(G.short.by) }) } : { level: "info", text: t("pp_n_none", { what: G.none.map((x) => this.name(x)).join(", ") || t("pp_n_bud") }) });
    return `<div class="pp-budget"><h3>${e(t("pp_n_bud"))}</h3>${this.note("pp_n_bud_how")}<div class="acl-form">${this.h.select("bud_kind", "pp_what_for", kinds.map((k) => [k, t(`pp_r_${k}`)] as const), B.kind)}${this.h.field("bud_n", "pp_n_people", String(B.people), "150")}${this.h.field("bud_m", "pp_n_money", B.money === null ? "" : this.plain(B.money), "2000", ' inputmode="decimal"')}</div><div class="acl-acts">${this.h.btn("nfind", "pp_n_bud_go", "primary")}${this.h.btn("nbud:0", "pp_s_not")}</div>${out}</div>`;
  }

  // ---- the family looks and chooses
  family(): string {
    const { t, e, n } = this.h, l = this.h.mine(); if (!l.length) return ""; const V = this.vote; if (!V) { const one = (i: 0 | 1): string => this.h.select(`fam_${i}`, i ? "pp_n_second" : "pp_n_first", [...(i ? [["", t("pp_n_only")] as const] : []), ...l.map((m, j) => [String(j), m.name] as const)], this.pick[i]! || (i ? "" : "0")); return this.card("pp_n_fam", `${this.note("pp_n_fam_how")}<div class="acl-form">${one(0)}${l.length > 1 ? one(1) : ""}</div><div class="acl-acts">${this.h.btn("nfam", "pp_n_fam_go", "primary")}</div>`); }
    const count = (i: number): number => V.count ? V.count[i] ?? 0 : [...V.votes.values()].filter((x) => x === i).length, all = V.count ? V.count.reduce((a, x) => a + x, 0) : V.votes.size;
    return this.card("pp_n_fam", `${this.note("pp_n_fam_link")}${V.code ? outAddressHtml(t, `https://lynkomni.com/booking/layout#${V.code}`) : ""}<div class="pp-cards">${V.ids.map((m, i) => `<div><div class="pp-pic">${pdMini(this.h.plan(m.book), { t, esc: e, num: n })}</div><div><strong data-names="off">${e(m.name)}</strong>${V.ids.length > 1 ? `<p class="note">${e(t("pp_n_votes", { n: n(count(i)) }))}</p>` : ""}</div></div>`).join("")}</div>${V.ids.length > 1 && all ? this.note("pp_n_voted", { n: n(all) }) : ""}<div class="acl-acts">${V.code && V.ids.length > 1 ? this.h.btn("nvotes", "pp_n_fam_see") : ""}${this.h.sample() && V.ids.length > 1 ? this.h.btn("nsample", "pp_n_fam_t") : ""}${this.h.btn("nstop", "pp_n_fam_stop")}</div>`);
  }

  /** False when the act belongs to somebody else. */
  act(k: string, v: string): boolean {
    const t = this.h.t; if (k === "nsheet") { this.sheet = v as NdSheet; return true; } if (k === "nout") { deliverOutput(this.paper(), v as OutputKind); return true; }
    if (k === "nall") { const x = pcNeeds(this.h.P()).find((y) => pcKey(y) === v); if (x) this.R.set(v, (this.R.back.get(v) ?? 0) >= x.n ? 0 : x.n); return true; }
    if (k === "nbud") { this.budgetOpen = v === "1"; this.got = null; return true; } if (k === "nfind") { const B = this.bud; if (B.money === null) { this.h.tell("warning", t("bo_why_number")); return true; } this.got = pcBudget(B.kind, B.people, B.money, (x) => this.price(x), t, this.h.now, this.h.table); return true; }
    if (k === "nuse") { const f = this.got?.fits[Number(v)]; if (f) { this.budgetOpen = false; this.got = null; this.h.work(f.P); } return true; }
    if (k === "nfam") { const l = this.h.mine(), a = l[Number(this.pick[0] || 0)], b = this.pick[1] ? l[Number(this.pick[1])] : undefined; const X = this.h.orders?.() ?? null; if (X && a) { const ids = b && b !== a ? [a, b] : [a]; if (ids.some((m) => !m.id)) this.h.tell("info", this.h.t("pp_e_first")); else void X.say("share", { ids: ids.map((m) => m.id) }).then((r) => { if (r) this.vote = { ids, votes: new Map(), me: null, code: String(r["code"]), count: ids.map(() => 0) }; }); return true; } if (a) this.vote = { ids: b && b !== a ? [a, b] : [a], votes: new Map(), me: null }; return true; }
    if (k === "nsample") { const V = this.vote; if (V) ["a", "b", "c", "d"].forEach((w, i) => V.votes.set(w, i === 2 ? 1 : 0)); return true; } if (k === "nvotes") { const V = this.vote, X = this.h.orders?.() ?? null; if (X && V?.code) void X.say("votes", { code: V.code }).then((r) => { if (r) V.count = r["votes"] as number[]; }); return true; } if (k === "nstop") { const V = this.vote, X = this.h.orders?.() ?? null; if (X && V?.code) void X.say("end", { code: V.code }); this.vote = null; return true; } return false;
  }
  set(k: string, v: string): boolean {
    const whole = (): number => (/^\d{1,7}$/.test(v.trim()) ? Number(v) : NaN), t = this.h.t;
    if (k.startsWith("np_")) { const i = k.slice(3), m = v.trim() ? this.h.minor(v) : undefined; if (m === null) this.h.tell("warning", t("bo_why_number")); else if (m === undefined) this.own.delete(i); else this.own.set(i, m); return true; }
    if (k.startsWith("nb_")) { if (!this.R.set(k.slice(3), v.trim() ? whole() : 0)) this.h.tell("warning", t("bo_why_number")); return true; }
    if (k === "bud_kind") { this.bud.kind = v as PpReady; this.got = null; return true; } if (k === "bud_n") { const n = whole(); if (n >= 1 && n <= 2000) this.bud.people = n; else this.h.tell("warning", t("bo_why_number")); this.got = null; return true; } if (k === "bud_m") { this.bud.money = v.trim() ? this.h.minor(v) : null; this.got = null; return true; }
    if (k === "fam_0" || k === "fam_1") { this.pick[k === "fam_0" ? 0 : 1] = v; return true; } return false;
  }
}
