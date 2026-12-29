/** My layouts (locked as LL, owner 26 December 2026; section 8; blueprint 64.12.12): as many as anybody wants, each with the day it goes when nobody uses it, Deleted layouts for
 *  30 days, the one No Deletion switch, folders, search, and the same event once more. The days come only from ts/src/plansaved.ts; the cloud alone deletes and counts a payment
 *  (services/saved_layouts.py). Part of the layout maker (ts/src/planview.ts). Words pp_s_ (web/office). */
import { LAYOUTS } from "./layouts.generated.js";
import { fileName } from "./outputs.js";
import { noticeHtml } from "./errorbox.js";
import { plfRead } from "./planfile.js";
import type { PpBook, PpReady } from "./placeplan.js";
import { psPrice, psState } from "./plansaved.js";
import type { PsItem, PsOrg, PsTier, PsWhy } from "./plansaved.js";
import type { LayoutCloud } from "./layoutcloud.js";

export interface PvKept extends Partial<PsItem> { name: string; kind: PpReady; book: string; folder?: string; /** In the cloud: its number there, this page's own word for it, and that its guests or all of it are still only there. */ id?: string; key?: string; part?: boolean; guests?: boolean }
export interface PnHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; now: () => number; lang: () => string; act: string;
  btn: (act: string, word: string, cls?: string, more?: string) => string; raw: (act: string, text: string, cls?: string, more?: string) => string; field: (k: string, word: string, v: string, eg?: string, more?: string) => string; select: (k: string, word: string, l: readonly (readonly [string, string])[], v: string) => string;
  /** The branches of this business; a copy for one is changed for its own hall. */ places?: () => readonly string[]; mine: () => PvKept[]; tier: () => PsTier; /** A price fixed in US cents, as this page shows it. */ usd: (cents: number) => string; sample: () => boolean; /** The cloud behind a real page; a sample has none. */ cloud?: () => LayoutCloud | null; tell: (level: "success" | "warning" | "info", text: string) => void; /** Draw again, after something came from the cloud. */ again?: () => void;
}
const PN_WHY: Record<PsWhy, string> = { sale: "pp_s_w_sale", coming: "pp_s_w_coming", present: "pp_s_w_present", organiser: "pp_s_w_organiser", booked: "pp_s_w_booked", offline: "pp_s_w_offline" }, PN_DAY = 86400, PN_LONG = 6;
export class PlanMine {
  gone: PvKept[] = []; org: Omit<PsOrg, "tier"> = {}; private open = ""; private find = ""; private folder = ""; private pay: "" | "month" | "year" = ""; /** Paid by the person, not yet confirmed by the provider. */ private waits = false; /** Days a sample has moved on. */ private ahead = 0;
  constructor(private h: PnHost) {}
  private now(): number { return this.h.now() + this.ahead * PN_DAY; }
  private get C(): LayoutCloud | null { return this.h.cloud?.() ?? null; }
  private get plan(): PsOrg { return this.C?.loaded ? this.C.org : { ...this.org, tier: this.h.tier() }; }
  private get paying(): boolean { return this.waits || !!this.C?.paying; }
  /** What is paid for a month or a year, as the cloud says it for this country. */
  private price(yearly = false): string { return this.h.usd(this.C?.cents?.[yearly ? 1 : 0] ?? psPrice(this.plan.tier, yearly)); }
  private date(t: number): string { return new Intl.DateTimeFormat(this.h.lang(), { dateStyle: "medium", timeZone: "UTC" }).format(t * 1000); }
  private span(n: number, unit: "day" | "month"): string { const y = unit === "month" && n % 12 === 0; return new Intl.NumberFormat(this.h.lang(), { style: "unit", unit: y ? "year" : unit, unitDisplay: "long" }).format(y ? n / 12 : n); }
  /** Opened, used or kept: its time begins again. */
  used(m: PvKept): void { m.last = this.now(); delete m.told7; delete m.told1; if (m.key || m.id) this.C?.push("use", m, { at: m.last }); }
  /** Kept, or changed and kept again. */
  kept(m: PvKept): void { m.last = this.now(); delete m.told7; delete m.told1; this.C?.save(m); }
  /** Why the cloud kept something as it was, in words; empty when it is none of these. */
  why(w: string): string { return w in PN_WHY ? this.h.t(PN_WHY[w as PsWhy]) : ""; }
  private item(m: PvKept): PsItem { return { ...m, last: m.last ?? this.h.now() }; }
  /** What the cloud does once a day, shown on samples: a layout nobody used moves to Deleted layouts, told in time. */
  private pass(): void { const l = this.h.mine(); for (const m of [...l]) { const s = psState(this.item(m), this.plan, this.now()); if (s.state === "soon" && s.tell === 7) m.told7 = this.now(); else if (s.state === "soon" && s.tell === 1) m.told1 = this.now(); else if (s.state === "delete") { l.splice(l.indexOf(m), 1); m.gone = this.now(); this.gone.unshift(m); } } }
  private line(m: PvKept): string {
    const s = psState(this.item(m), this.plan, this.now()), t = this.h.t; return s.state === "needed" ? t(PN_WHY[s.why]) : s.state === "forever" ? t("pp_s_nd") : s.state === "dated" || s.state === "soon" || s.state === "delete" ? t("pp_s_date", { date: this.date(s.date) }) : s.state === "provider" ? t("pp_w_fixed") : "";
  }
  private row(m: PvKept, i: number): string {
    const { t, e } = this.h, s = psState(this.item(m), this.plan, this.now()), id = String(i), on = this.open === id, near = s.state === "soon" || s.state === "delete";
    return `<li class="pp-kept${near ? " pp-soon" : ""}"><span><strong data-names="off">${e(m.name)}</strong><br><span class="note">${e([m.folder ?? "", this.line(m)].filter(Boolean).join(" · "))}</span></span><span class="pp-bar">${near ? this.h.btn(`skeep:${i}`, "pp_s_keep", "primary") : ""}${this.h.btn(`open:${i}`, "pp_open", "secondary", ` aria-label="${e(`${t("pp_open")}: ${m.name}`)}"`)}${this.h.btn(`smore:${i}`, "pp_more", "secondary", ` aria-expanded="${on}" aria-label="${e(`${t("pp_more")}: ${m.name}`)}"`)}</span></li>${on ? `<li class="pp-kept-more"><div>${this.h.field("s_folder", "pp_s_folder", m.folder ?? "", t("pp_r_wedding"), ' maxlength="40"')}</div><span class="pp-bar">${this.h.btn(`snext:${i}`, "pp_s_next")}${this.h.btn(`sdown:${i}`, "pp_s_down")}${this.h.btn(`drop:${i}`, "gl_delete_record")}</span><p class="note">${e(t("pp_s_next_how"))}</p>${(this.h.places?.() ?? []).length > 1 ? `<span class="pp-bar">${this.h.places!().map((p, j) => this.h.raw(`splace:${i}|${j}`, t("pp_s_for", { name: p }))).join("")}</span>` : ""}</li>` : ""}`;
  }
  list(): string {
    const { t, e } = this.h, l = this.h.mine(), k = LAYOUTS.saving.keep[this.plan.tier], time = "days" in k ? this.span(k.days, "day") : this.span(k.months, "month"), folders = [...new Set(l.map((m) => m.folder ?? "").filter(Boolean))], seen = l.map((m, i) => [m, i] as const).filter(([m]) => (!this.folder || m.folder === this.folder) && m.name.toLocaleLowerCase(this.h.lang()).includes(this.find.trim().toLocaleLowerCase(this.h.lang())));
    const C = this.C, wait = C?.waits ? noticeHtml(t, { level: "info", text: t("gl_offline_waiting", { n: this.h.n(C.waits) }) }) : ""; if (!l.length) return `${wait}<p class="note">${e(t("pp_kept_how"))}</p>`;
    return `${wait}<p class="note">${e(`${t("pp_s_n", { n: this.h.n(l.length) })} ${this.plan.forever ? "" : t("pp_s_rule", { time })}`)}</p>${l.length > PN_LONG || this.find ? this.h.field("s_find", "pp_s_find", this.find, l[0]!.name, ' data-recents type="search"') : ""}${folders.length ? this.h.select("s_in", "pp_s_folder", [["", t("pp_s_all")], ...folders.map((f): [string, string] => [f, f])], this.folder) : ""}<div class="pp-mylist"><ul class="rows pp-rows">${seen.map(([m, i]) => this.row(m, i)).join("")}</ul></div>${seen.length ? "" : `<p class="note">${e(t("pp_s_none"))}</p>`}`;
  }
  /** Deleted layouts, a layout from a file, and the one switch. */
  html(): string {
    const { t, e } = this.h, card = (h: string, x: string): string => `<section class="of-form"><h2>${e(t(h))}</h2>${x}</section>`, month = this.price(), year = this.price(true), gone = this.gone.map((m, i) => [m, i, psState(this.item(m), this.plan, this.now())] as const).filter(([, , s]) => s.state === "deleted");
    const pay = this.pay ? `<div class="pp-tabs" role="group">${(["month", "year"] as const).map((x) => this.h.raw(`spay:${x}`, x === "month" ? t("fa_a_month", { amount: month }) : t("pp_s_a_year", { amount: year }), "secondary", ` aria-pressed="${this.pay === x}"`)).join("")}</div><div class="acl-acts">${this.h.btn("sgo", "pp_s_go", "primary")}${this.h.btn("spay:", "pp_s_not")}</div>` : `<div class="acl-acts">${this.h.btn("spay:month", "dp_turn_on", "primary")}</div>`;
    const forever = this.plan.forever ? `<p><strong>${e(t("pp_s_is_on"))}</strong></p><p class="note">${e(t("pp_s_off_how"))}</p><div class="acl-acts">${this.h.btn("soff", "dp_turn_off")}</div>` : this.paying ? `${noticeHtml(t, { level: "info", text: t("pp_s_waits") })}${this.h.sample() ? `<div class="acl-acts">${this.h.btn("spaid", "pp_s_t_paid")}</div>` : ""}` : `${this.pay ? "" : `<p><strong>${e(t("fa_a_month", { amount: month }))}</strong></p>`}${pay}`;
    return `${card("pp_s_nd", `<p>${e(t("pp_s_nd_how"))}</p>${forever}<p class="note">${e(t("pp_s_names"))}</p>`)}${gone.length ? card("pp_s_gone", `<p class="note">${e(t("pp_s_gone_how"))}</p><ul class="rows pp-rows">${gone.map(([m, i, s]) => `<li class="pp-gone"><span><strong data-names="off">${e(m.name)}</strong><br><span class="note">${e(t("pp_s_until", { date: this.date("until" in s ? s.until : 0) }))}</span></span>${this.h.btn(`sback:${i}`, "gw_put_back", "secondary", ` aria-label="${e(`${t("gw_put_back")}: ${m.name}`)}"`)}</li>`).join("")}</ul>`) : ""}${card("pp_s_file", `<p class="note">${e(t("pp_s_file_how"))}</p><label class="of-field" for="pv_file_layout"><span>${e(t("pp_s_file_pick"))}</span><input type="file" id="pv_file_layout" data-pv-file="layout" accept=".json,application/json"></label>`)}${this.h.sample() && this.h.mine().length + this.gone.length ? `<p class="pp-bar">${this.h.btn("stime", "pp_s_t_time")}</p>` : ""}`;
  }
  /** False when the act belongs to somebody else. */
  act(k: string, v: string): boolean {
    const l = this.h.mine(), i = Number(v), m = l[i], t = this.h.t;
    if (k === "smore") { this.open = this.open === v ? "" : v; return true; } if (k === "skeep") { if (m) { this.used(m); this.h.tell("success", t("pp_s_kept", { name: m.name })); } return true; }
    if (k === "drop") { if (!m) return true; const s = psState(this.item(m), this.plan, this.now()); if (s.state === "needed" && s.why !== "offline") { this.h.tell("warning", t(PN_WHY[s.why])); return true; } l.splice(i, 1); this.open = ""; m.gone = this.now(); this.gone.unshift(m); this.C?.push("drop", m); this.h.tell("success", t("pp_s_went", { name: m.name })); return true; }
    if (k === "sback") { const g = this.gone[i]; if (!g || psState(this.item(g), this.plan, this.now()).state !== "deleted") return true; this.gone.splice(i, 1); delete g.gone; g.last = this.now(); this.C?.push("restore", g); l.unshift(g); this.h.tell("success", t("pp_s_kept", { name: g.name })); return true; }
    if (k === "snext") { if (!m || this.half(m)) return true; const b = JSON.parse(m.book) as { name: string; guests: unknown[]; at_table: object }, name = this.free(t("pp_s_copy", { name: m.name })); b.name = name; b.guests = []; b.at_table = {}; l.unshift({ name, kind: m.kind, book: JSON.stringify(b), last: this.now(), ...(m.folder ? { folder: m.folder } : {}) }); this.C?.save(l[0]!); this.open = ""; this.h.tell("success", t("pp_s_copied", { name })); return true; }
    if (k === "splace") { const [a, b] = v.split("|").map(Number), x = l[a ?? -1], p = this.h.places?.()[b ?? -1]; if (x && p && !this.half(x)) { const y = JSON.parse(x.book) as { name: string; guests: unknown[]; at_table: object; ok: boolean }, name = this.free(`${x.name}, ${p}`); Object.assign(y, { name, guests: [], at_table: {}, ok: false }); l.unshift({ name, kind: x.kind, book: JSON.stringify(y), last: this.now(), folder: p }); this.C?.save(l[0]!); this.open = ""; this.h.tell("success", t("pp_s_copied", { name })); } return true; }
    if (k === "sdown") { if (m && !this.half(m, () => this.download(m))) this.download(m); return true; } if (k === "spay") { this.pay = v as "" | "month" | "year"; return true; } if (k === "sgo") { const y = this.pay === "year"; this.pay = ""; if (this.C) this.C.push("forever", null, { yearly: y }); else this.waits = true; return true; }
    if (k === "spaid") { if (this.waits && this.h.sample()) { this.waits = false; this.org = { forever: true }; } return true; } if (k === "soff") { if (this.C) this.C.push("stop", null); else this.org = { ended: this.now() }; return true; } if (k === "stime") { for (let i = 0; i < 25; i++) { this.ahead++; this.pass(); } return true; } return false;
  }
  /** True while the layout, or its guests, are still only in the cloud: they come first, and then what was asked is done. */
  half(m: PvKept, then?: () => void): boolean {
    if (!m.part || !this.C) return false; void this.C.whole(m).then((ok) => { if (ok) then?.(); else this.h.tell("info", this.h.t("pp_o_offline")); this.h.again?.(); }); return true;
  }
  private free(name: string): string { const l = new Set(this.h.mine().map((m) => m.name)); let n = name, i = 2; while (l.has(n)) n = `${name} ${this.h.n(i++)}`; return n.slice(0, 60); }
  set(k: string, v: string): boolean {
    if (k === "s_find") { this.find = v; this.open = ""; return true; } if (k === "s_in") { this.folder = v; this.open = ""; return true; } if (k !== "s_folder") return false;
    const m = this.h.mine()[Number(this.open)]; if (this.open && m) { const f = v.trim().slice(0, 40); if (f) m.folder = f; else { delete m.folder; } this.C?.push("file", m, { folder: f }); if (this.folder && f !== this.folder) this.folder = ""; } return true;
  }
  /** A layout somebody kept as a file, read on this device; it is opened for work and has to be confirmed anew. */
  read(text: string): PpBook | null { const b = plfRead(text); if (!b) { this.h.tell("warning", this.h.t("pp_s_file_bad")); return null; } b.name = this.free(b.name); this.h.tell("success", this.h.t("pp_s_file_ok", { name: b.name })); return b; }
  private download(m: PvKept): void { const u = URL.createObjectURL(new Blob([m.book], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = fileName(m.name, "json"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
