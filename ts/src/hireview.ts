/** The Suppliers' Calendar for a business that hires things out (LL piece 3, E16; owner 26 December 2026; section 8; blueprint 64.12.12): what it has, how many are free on each
 *  day of a month, and a hire that is promised only when enough is free. The page bk_hire, drawn inside BookView on ts/src/supplycal.ts. Words sy_ (web/office). */
import type { BookView } from "./bookview.js";
import { BillCard } from "./billcard.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { LAYOUTS } from "./layouts.generated.js";
import { GT_STATE } from "./planget.js";
import type { GtAsk } from "./planget.js";
import { ndName } from "./planneed.js";
import type { PcNeed } from "./plancount.js";
import { SupplyCal, scDate, scDay } from "./supplycal.js";
import type { ScItem, ScRes, ScThing } from "./supplycal.js";
import { noticeHtml } from "./errorbox.js";

export const HIRE_PAGES = ["bk_hire"] as const;
const syEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!), SY_WHY = { few: "sy_few", days: "sy_w_days", number: "bo_why_number", none: "sd_why_state", used: "sd_why_state", late: "sy_w_late" } as const;
const SY_SIZE: readonly ScItem[] = ["round_table", "long_table"];
export class HirePages {
  readonly bill: BillCard;
  readonly C = new SupplyCal(() => this.v.now); private g: DataGrid | null = null; private why: (string | null)[] = []; private at = 0; private n = 0; private low: number | null = null;
  constructor(private v: BookView) { this.bill = new BillCard(v); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private num(n: number): string { return this.v.digits(n); }
  private name(x: ThingName): string { return ndName(this.t, (n) => this.num(n), x); }
  private grid(): DataGrid {
    const item = LAYOUTS.needs.items.map((i): [string, string] => [i, this.name({ item: i, size: 0 })]); return (this.g ??= new DataGrid("sy", [{ key: "name", label: "crl_f_name", kind: "text", example: this.t("sy_eg") }, { key: "item", label: "acl_col_journal_kind", kind: "choice", options: item }, { key: "size", label: "sy_size", kind: "amount", eg: "8" }, { key: "have", label: "sy_have", kind: "amount", eg: "300" }, { key: "price", label: "sy_price", kind: "amount", eg: "2.00" }, { key: "gap", label: "sy_gap", kind: "amount", eg: "1" }] satisfies GridCol[], 2, { item: "chair" }));
  }
  /** What suppliers on LynkOmni ask for one of it today, the cheapest; on samples only until real suppliers are there. */
  price(x: PcNeed): number | undefined { const l = [...this.C.things.values()].filter((y) => y.item === x.item && (x.size ? y.size >= x.size : true) && y.have - y.out > 0).map((y) => y.price); return l.length ? Math.min(...l) : undefined; }
  sample(): void { this.bill.sample(); const u = this.v.unit(), add = (id: string, item: ScItem, size: number, have: number, price: number, gap = 0): void => void this.C.put({ id, by: "me", item, size, name: this.name({ item, size }), have, out: 0, price: Math.round(price * u), gap }); add("s1", "chair", 0, 300, 2, 1); add("s2", "round_table", 8, 30, 10); add("s3", "round_table", 10, 20, 12); add("s4", "round_table", 12, 10, 14); add("s5", "long_table", 14, 25, 9); add("s6", "cover", 0, 60, 4, 1); add("s7", "plate", 0, 500, 1, 1); add("s8", "stage", 0, 1, 150); add("s9", "dance", 0, 1, 120); add("sa", "food", 0, 6, 15); add("sb", "cake", 0, 4, 12); add("sc", "music", 0, 2, 200); add("sd", "sofa", 0, 20, 25); add("se", "bar", 0, 2, 80); add("sf", "screen", 0, 2, 90); const d = scDay(this.v.day) + 3; for (const [r, n, a, z] of [["a", 200, 0, 1], ["b", 100, 4, 5], ["c", 300, 9, 9]] as const) { this.C.hold(r, "s1", n, d + a, d + z); this.C.confirm(r); } }
  private seen = "";
  private get X() { return this.v.planner.O; }
  /** On a real page the cloud holds the list and says what is free each day: asked once for each thing and month. */
  private load(id: string, first: number, days: number): void {
    const X = this.X; if (!X || X.busy) return; if (!this.seen) { this.seen = "list"; void X.say("things").then((r) => { if (r) this.list(r); else this.seen = ""; }); return; }
    const k = `${id}|${first}`; if (!id || this.seen === k) return; this.seen = k; void X.say("month", { id, from: first, days }).then((r) => { if (r) (r["days"] as number[]).forEach((n, i) => this.C.known.set(`${id}|${first + i}`, n)); });
  }
  private list(r: Record<string, unknown>): void { this.C.things.clear(); this.C.known.clear(); for (const x of r["things"] as ScThing[]) this.C.things.set(x.id, x); }
  draw(): string {
    this.load("", 0, 0);
    const v = this.v, l = [...this.C.things.values()], add = `${this.grid().html(this.t, syEsc, "of:bo:sygrid", this.why)}${v.acts(v.btn("syadd", "acl_save", "primary"))}`;
    return `${v.top("bk_hire")}${this.asked()}${l.length ? this.calendar(l) + v.section(this.t("sy_mine"), `<ul class="rows">${l.map((x) => { const s = this.C.short(x.id); return `<li><span><span><strong data-names="off">${syEsc(x.name)}</strong><br><span class="note">${syEsc([this.t("sy_have_n", { n: this.num(x.have - x.out) }), this.t("sy_a_day", { amount: v.money(x.price, v.cur()) }), x.gap ? this.t("sy_gap_n", { n: this.num(x.gap) }) : "", s.length ? this.t("sy_short", { days: s.map((d) => this.day(d)).join(", ") }) : ""].filter(Boolean).join(" · "))}</span></span></span></li>`; }).join("")}</ul>`) : v.none()}${v.section(this.t("gd_add"), add)}${this.bill.html()}${v.sampleOn || l.length ? "" : v.acts(v.btn("sample", "so_load_sample"))}`;
  }
  /** What hosts asked for through a layout, with the four figures before the yes: counts, date and area, and nobody's name. */
  private asked(): string {
    const v = this.v, t = this.t, l = v.planner.G.requests(); if (!l.length) return ""; const m = (n: number): string => syEsc(v.money(n, v.cur()));
    return v.section(t("pp_o_ask"), `<p class="note">${syEsc(t("pp_o_ask_how"))}</p><ul class="pp-parts">${l.map((x) => `<li class="pp-part"><div><strong>${syEsc(x.title)}</strong><b>${syEsc(this.day(x.day))}</b></div><p class="note">${syEsc([t("pp_n_places", { n: this.num(x.n) }), x.area].filter(Boolean).join(" · "))}</p>${x.things.length ? `<p>${x.things.map(syEsc).join("<br>")}</p>` : ""}<dl class="sy-four"><div><dt>${syEsc(t("pp_o_f_price"))}</dt><dd>${m(x.terms.price)}</dd></div><div><dt>${syEsc(t("pp_o_f_charge"))}</dt><dd>${m(x.terms.charge)}</dd></div><div><dt>${syEsc(t("pp_o_f_share"))}</dt><dd>${m(x.terms.share)}</dd></div><div class="sy-gets"><dt>${syEsc(t("pp_o_f_gets"))}</dt><dd>${m(x.terms.gets)}</dd></div></dl>${x.state === "asked" ? v.acts(v.btn(`syyes:${x.ref}`, "pp_o_say", "primary") + v.btn(`syno:${x.ref}`, "pp_o_s_no")) : `<p class="pp-state">${syEsc(t(GT_STATE[x.state]))}</p>`}${this.claim(x)}</li>`).join("")}</ul><p class="note">${syEsc(t("pp_o_nothing"))}</p>`);
  }
  /** The host says that something was not as promised: the business gives it back, or offers less. */
  private claim(x: GtAsk): string {
    const v = this.v, t = this.t, k = x.talk; if (!k || k.state === "settled") return ""; const m = (n: number): string => v.money(n, v.cur()), half = v.planner.G.talk.half(x.ref);
    return `${noticeHtml(t, { level: "warning", text: t("pp_d_host", { amount: m(k.asks) }) })}${k.why ? `<blockquote class="pp-q" data-names="off">${syEsc(k.why)}</blockquote>` : ""}${k.state === "open" ? v.acts(v.btn(`sygive:${x.ref}`, "pp_d_give", "primary") + `<button class="secondary" data-act="of:bo:syless:${syEsc(x.ref)}">${syEsc(t("pp_d_less", { amount: m(half) }))}</button>`) : ""}`;
  }
  private day(d: number): string { return new Intl.DateTimeFormat(this.v.locale(), { day: "numeric", month: "short", timeZone: "UTC" }).format(d * 86_400_000); }
  private calendar(l: ScThing[]): string {
    const v = this.v, id = v.sel("sy_what", l.map((x) => x.id)), x = this.C.things.get(id)!, m = this.month(), first = scDay(`${m}-01`), days = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate(), lead = (new Date(first * 86_400_000).getUTCDay() + 6) % 7, loc = v.locale(), all = x.have - x.out, today = scDay(v.day);
    const wd = Array.from({ length: 7 }, (_, i) => `<span class="sy-wd">${syEsc(new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2026, 0, 5 + i)))}</span>`).join(""), cell = (i: number): string => { const d = first + i, f = this.C.free(id, d), past = d < today, c = past ? "sy-past" : f === 0 ? "sy-none" : f < all ? "sy-some" : ""; return `<span class="sy-day ${c}"><span>${syEsc(this.num(i + 1))}</span><strong>${past ? "" : syEsc(this.num(f))}</strong></span>`; };
    this.load(id, first, days); const title = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" }).format(first * 86_400_000), pad = '<span class="sy-pad"></span>'.repeat(lead);
    const few = this.low === null ? "" : noticeHtml(this.t, { level: "warning", text: this.t("sy_few_n", { n: this.num(this.low) }) });
    return v.section(this.t("sy_cal"), `<div class="acl-form">${v.select("sy_what", "acl_col_journal_kind", l.map((y): [string, string] => [y.id, y.name]))}</div><div class="sy-head">${v.btn("symonth:-1", "cs_col_before")}<strong>${syEsc(title)}</strong>${v.btn("symonth:1", "bu_later")}</div><div class="sy-cal" role="group" aria-label="${syEsc(this.t("sy_free_each"))}">${wd}${pad}${Array.from({ length: days }, (_, i) => cell(i)).join("")}</div><p class="note">${syEsc(this.t("sy_free_each"))}</p><h3>${syEsc(this.t("sy_hire"))}</h3>${few}<div class="acl-form">${v.field("sy_n", "ho_how_many", "100", ' inputmode="numeric"')}${v.field("sy_from", "so_f_promo_from", scDate(today + 3))}${v.field("sy_to", "so_f_promo_to", scDate(today + 4))}</div>${v.acts(v.btn("syhire", "sy_promise", "primary"))}`);
  }
  private month(): string { const [y, m] = this.v.day.split("-").map(Number) as [number, number]; const d = new Date(Date.UTC(y, m - 1 + this.at, 1)); return d.toISOString().slice(0, 7); }
  private rows(): { r: Record<string, string>; y: ScThing }[] {
    const whole = (s: string | undefined, or = NaN): number => ((s ?? "").trim() ? (/^\d{1,7}$/.test(s!.trim()) ? Number(s) : NaN) : or); return this.grid().filled().map((r) => { const item = (r["item"] || "chair") as ScItem, size = SY_SIZE.includes(item) ? whole(r["size"]) : 0; return { r, y: { id: "", by: "me", item, size, name: (r["name"] ?? "").trim() || this.name({ item, size: size || 0 }), have: whole(r["have"]), out: 0, price: this.v.minor(r["price"] ?? "") ?? NaN, gap: whole(r["gap"], 0) } }; });
  }
  /** Each good row goes to the cloud; a row that was refused stays with its reason. */
  private async add(): Promise<void> {
    const X = this.X!, g = this.grid(), all = this.rows(), left: typeof all = []; this.why = []; for (const x of all) { const { by: _b, ...thing } = { ...x.y, id: `t${X.key()}` }; void _b; const r = Number.isNaN(x.y.have + x.y.price + x.y.gap + x.y.size) || (SY_SIZE.includes(x.y.item) && !x.y.size) ? null : await X.say("thing", { thing }); if (r) this.list(r); else { left.push(x); this.why.push(this.t("bo_why_number")); } }
    if (left.length) g.rows = left.map((x) => x.r); else g.reset(); this.seen = "list"; this.v.note = all.length > left.length ? { ok: true, text: this.t("acl_ok_kept") } : { ok: false, text: this.t("bo_why_number") }; X.draw();
  }
  private said(r: ScRes, word: string): void { this.low = !r.ok && r.why === "few" ? r.free ?? 0 : null; this.v.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(SY_WHY[r.why]) }; }
  act(k: string, x: string[]): boolean {
    if (this.bill.act(k, x)) return true; if (!k.startsWith("sy")) return false; const v = this.v, f = v.f; if (k === "sygrid") { this.grid().act(x.join(":")); return true; } if (k === "symonth") { this.at = Math.max(0, Math.min(24, this.at + Number(x[0]))); return true; } if (!v.manages()) { v.said({ ok: false, why: "not_allowed" }); return true; }
    if (k === "sygive" || k === "syless") { const T = v.planner.G.talk, i = x[0]!; T.answer(i, k === "sygive" ? T.talks.get(i)?.asks ?? 0 : T.half(i)); return true; }
    if (k === "syyes" || k === "syno") { v.planner.G.answer(x[0]!, k === "syyes"); return true; }
    if (k === "syadd" && this.X) { void this.add(); return true; } if (k === "syadd") { const g = this.grid(), rows = g.filled(), whole = (s: string | undefined, or = NaN): number => ((s ?? "").trim() ? (/^\d{1,7}$/.test(s!.trim()) ? Number(s) : NaN) : or); this.why = []; const left: typeof rows = []; for (const r of rows) { const item = (r["item"] || "chair") as ScItem, size = SY_SIZE.includes(item) ? whole(r["size"]) : 0, price = v.minor(r["price"] ?? ""), y = { id: `t${++this.n}`, by: "me", item, size, name: (r["name"] ?? "").trim() || this.name({ item, size: size || 0 }), have: whole(r["have"]), out: 0, price: price ?? NaN, gap: whole(r["gap"], 0) }, ok = !(SY_SIZE.includes(item) && !size) && this.C.put(y).ok; if (!ok) { left.push(r); this.why.push(this.t("bo_why_number")); } } g.rows = left.length ? left : g.rows; if (!left.length) g.reset(); v.note = rows.length > left.length ? { ok: true, text: this.t("acl_ok_kept") } : { ok: false, text: this.t("bo_why_number") }; return true; }
    if (k === "syhire") { const X = this.X; const n = /^\d{1,7}$/.test((f["sy_n"] ?? "").trim()) ? Number(f["sy_n"]) : NaN, a = scDay((f["sy_from"] ?? "").trim()), z = (f["sy_to"] ?? "").trim() ? scDay(f["sy_to"]!.trim()) : a, id = v.sel("sy_what", [...this.C.things.keys()]); if (X) { void X.say("hire", { key: X.key(), id, n, from: a, to: z }).then((r) => { if (r) { this.C.known.clear(); this.seen = "list"; f["sy_n"] = f["sy_from"] = f["sy_to"] = ""; v.note = { ok: true, text: this.t("sy_promised") }; } }); return true; } const ref = `h${++this.n}`, r = this.C.hold(ref, id, n, a, z); if (r.ok) { this.C.confirm(ref); f["sy_n"] = f["sy_from"] = f["sy_to"] = ""; } this.said(r, "sy_promised"); } return true;
  }
  input(k: string, value: string): boolean { if (!k.startsWith("sygrid:")) return false; this.grid().input(k.slice(7), value); return true; }
}
type ThingName = { item: PcNeed["item"]; size: number };
