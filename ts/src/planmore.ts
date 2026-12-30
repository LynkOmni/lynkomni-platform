/** The further parts of LynkLayout (locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12): floors, real sizes, a photo to draw on, what a guest answers and
 *  who sits with whom, papers to print, the day itself, everybody out, and what sells first. ts/src/placeplan.ts keeps the rules; ts/src/planview.ts shows these beside the
 *  picture and gives every act and field back here. Words pp_ (web/office). */
import { LAYOUTS } from "./layouts.generated.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";
import { prDraft, prGrey, prShapes } from "./planread.js";
import type { PrDraft } from "./planread.js";
import { pxPicture } from "./planpdf.js";
import { psPicture } from "./planstraight.js";
import type { PsPoint } from "./planstraight.js";
import type { SoBring } from "./seatorder.js";
import type { PlacePlan, PpDone, PpGuest } from "./placeplan.js";
import { pdName } from "./plandraw.js";
import type { PdLook } from "./plandraw.js";

export interface PmHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; money: (n: number) => string; lang: () => string; act: string;
  btn: (act: string, word: string, cls?: string, more?: string) => string; raw: (act: string, text: string, cls?: string, more?: string) => string; field: (k: string, word: string, v: string, eg?: string, more?: string) => string; select: (k: string, word: string, l: readonly (readonly [string, string])[], v: string) => string;
  P: () => PlacePlan; /** Who has a place already: sold, or a sample's. */ taken: () => Set<string>; said: (r: PpDone, good?: string) => boolean; tell: (level: "success" | "warning" | "info", text: string) => void; draw: () => void;
  /** Four arrows, as buttons for this act. */ arrows: (to: string) => string;
  /** A first draft out of the picture, for the person to look at. */ draft?: (d: PrDraft | null) => void;
  /** What guests ordered to their places, for who brings it; null when nothing is sold there. */ bring?: () => { list: readonly SoBring[]; name: (item: string) => string; step: (id: string, to: "making" | "given" | "back") => void } | null;
}
export const PM_DOCS = ["door", "tables", "names", "kitchen"] as const;
type PmDoc = (typeof PM_DOCS)[number];

export class PlanMore {
  /** A photo or a drawing of the hall under the layout: on this device alone, never kept with the layout. */
  under: { src: string; k: number; size: number; clear: number; at?: { x: number; y: number; w: number } } | null = null;
  /** The corners of the paper while a photo taken at an angle is made straight, round from the top left, as parts of the picture. */
  corners: PsPoint[] | null = null; private corner = 0;
  who = ""; private doc: PmDoc = "door"; day = ""; from = ""; leaving = false; private no = new Set<string>();
  constructor(private h: PmHost) {}
  private get P(): PlacePlan { return this.h.P(); }
  private card(h: string, x: string): string { return `<section class="of-form"><h2>${this.h.e(this.h.t(h))}</h2>${x}</section>`; }
  private note(k: string, v?: Record<string, string | number>): string { return `<p class="note">${this.h.e(this.h.t(k, v))}</p>`; }
  clean(): void { this.who = this.day = this.from = ""; this.leaving = false; this.no.clear(); }

  // ---- floors and sizes
  floorName(i: number): string { return this.P.floors[i] || this.h.t("pp_floor_n", { n: this.h.n(i + 1) }); }
  floors(): string { const l = this.P.floors; return l.length > 1 ? `<div class="pp-tabs" role="tablist" aria-label="${this.h.e(this.h.t("pp_floors"))}">${l.map((_, i) => `<button type="button" role="tab" aria-selected="${this.P.floor === i}" data-act="${this.h.act}:floor:${i}"><span data-names="off">${this.h.e(this.floorName(i))}</span></button>`).join("")}</div>` : ""; }
  /** A length as the page shows it, in metres or in feet. */
  length(m: number): string { const feet = !!this.P.b.feet; return new Intl.NumberFormat(this.h.lang(), { style: "unit", unit: feet ? "foot" : "meter", maximumFractionDigits: 0 }).format(feet ? m / 0.3048 : m); }
  place(): string {
    const P = this.P, l = P.floors, s = P.span(), i = P.floor, kept = P.parts.some((p) => Object.values(p.marks).includes("kept"));
    return `${this.card("pp_floors", `${l.length > 1 ? `${this.h.field("floor", "pp_floor_name", this.floorName(i), this.h.t("pp_name_eg"), "")}` : this.note("pp_floors_how")}<div class="acl-acts">${this.h.btn("floor:+", "pp_floor_add")}${l.length > 1 ? this.h.btn("floor:-", "pp_floor_drop") : ""}</div>${s.w ? `<p>${this.h.e(this.h.t("pp_span", { wide: this.length(s.w), deep: this.length(s.h) }))}</p>${this.h.select("feet", "pp_show_in", [["m", this.h.t("pp_metres")], ["ft", this.h.t("pp_feet")]], P.b.feet ? "ft" : "m")}${this.note("pp_span_note")}` : ""}`)}${kept ? this.card("pp_m_kept", `${this.h.field("kept_who", "pp_kept_who", P.b.kept?.who ?? "", this.h.t("pp_kept_eg"), "")}<label class="of-field" for="pv_kept_until"><span>${this.h.e(this.h.t("pp_kept_until"))}</span><input type="text" data-date="day" id="pv_kept_until" data-pv-set="kept_until" placeholder="2027-01-31" value="${this.h.e(P.b.kept?.until ?? "")}"></label>`) : ""}${this.photo()}`;
  }
  private photo(): string { const u = this.under, r = (k: "size" | "clear", w: string, a: number, z: number): string => `<label class="of-field" for="pv_u${k}"><span>${this.h.e(this.h.t(w))}</span><input type="range" id="pv_u${k}" data-pv-set="under_${k}" min="${a}" max="${z}" step="5" value="${u![k]}"></label>`; if (u && this.corners) return this.card("pp_under", this.angle(u.src)); return this.card("pp_under", `${this.note("pp_under_how")}${u ? `${r("size", "pp_under_size", 20, 300)}${r("clear", "pp_under_fade", 10, 100)}<div class="acl-acts">${this.h.draft ? this.h.btn("under:read", "pp_rd_go", "primary") : ""}${u.at ? "" : this.h.btn("under:angle", "pp_an_go")}${this.h.btn("under:off", "pp_under_off")}</div>` : `<label class="of-field" for="pv_photo"><span>${this.h.e(this.h.t("pp_under_file"))}</span><input type="file" id="pv_photo" data-pv-file="under" accept="image/png,image/jpeg,image/webp,application/pdf"></label>${this.note("pp_under_pdf")}`}`); }
  /** The photo with four points on it: pulled by hand, moved by the arrow keys, or by the buttons under it. */
  private angle(src: string): string {
    const c = this.corners!, w = (n: number): string => this.h.e(this.h.t("pp_an_n", { n: this.h.n(n + 1) })); return `${this.note("pp_an_how")}<div class="pp-angle" dir="ltr"><svg viewBox="0 0 1 1" preserveAspectRatio="none" style="aspect-ratio:${(1 / this.under!.k).toFixed(4)}" role="img" aria-label="${this.h.e(this.h.t("pp_under"))}"><image href="${src}" width="1" height="1" preserveAspectRatio="none"/><polygon points="${c.map((p) => p.join()).join(" ")}"/></svg>${c.map((p, i) => `<button type="button" class="pp-corner" data-pm-corner="${i}" data-act="${this.h.act}:corner:${i}" aria-pressed="${i === this.corner}" aria-label="${w(i)}" style="inset-inline-start:${(p[0] * 100).toFixed(2)}%;inset-block-start:${(p[1] * 100).toFixed(2)}%"><span>${this.h.e(this.h.n(i + 1))}</span></button>`).join("")}</div><div class="pp-angle-to" role="group" aria-label="${w(this.corner)}"><strong>${w(this.corner)}</strong>${this.h.arrows("corner_to")}</div><div class="acl-acts">${this.h.btn("under:straight", "pp_an_ok", "primary")}${this.h.btn("under:as_is", "pp_an_no")}</div>`;
  }
  private put(i: number, x: number, y: number): void { const c = this.corners; if (c) c[i] = [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]; }
  /** A corner pulled by hand: only the point and its lines move, the page is not drawn again. */
  grab(b: HTMLElement, e: PointerEvent): void {
    const i = Number(b.dataset["pmCorner"]), box = b.parentElement!, r = box.getBoundingClientRect(), line = box.querySelector("polygon"); this.corner = i; b.setPointerCapture?.(e.pointerId);
    const go = (x: PointerEvent): void => { if (!this.corners || Math.hypot(x.clientX - e.clientX, x.clientY - e.clientY) < 3) return; this.put(i, (x.clientX - r.left) / r.width, (x.clientY - r.top) / r.height); const p = this.corners[i]!; b.style.insetInlineStart = `${p[0] * 100}%`; b.style.insetBlockStart = `${p[1] * 100}%`; line?.setAttribute("points", this.corners.map((q) => q.join()).join(" ")); };
    const end = (): void => { b.removeEventListener("pointermove", go); }; b.addEventListener("pointermove", go); b.addEventListener("pointerup", end, { once: true }); b.addEventListener("pointercancel", end, { once: true });
  }
  private straight(): void { const u = this.under, c = this.corners; if (!u || !c) return; const im = new Image(); im.onload = (): void => { const s = psPicture(im, c); if (s) { this.corners = null; this.show(s); } else { this.h.tell("warning", this.h.t("pp_an_bad")); this.h.draw(); } }; im.src = u.src; }

  // ---- guests
  /** What the host knows of one guest. Who sits with whom is never shown to a guest. */
  guest(): string {
    const P = this.P, g = P.guests.find((x) => x.id === this.who); if (!g) return ""; const with_ = (k: "near" | "apart"): PpGuest[] => P.guests.filter((x) => x !== g && (g[k]?.includes(x.id) || x[k]?.includes(g.id))), pick = (k: "near" | "apart", w: string): string => { const on = with_(k); return `${this.h.select(`g_${k}`, w, [["", this.h.t("pp_g_choose")], ...P.guests.filter((x) => x !== g && !on.includes(x)).map((x) => [x.id, x.name] as const)], "")}${on.length ? `<div class="pp-bar">${on.map((x) => `<button type="button" class="secondary" data-names="off" data-act="${this.h.act}:pair:${k}:${x.id}" aria-label="${this.h.e(`${this.h.t("gl_delete_record")}: ${x.name}`)}">${this.h.e(x.name)} ×</button>`).join("")}</div>` : ""}`; };
    return `<section class="of-form pp-about"><h2><span data-names="off">${this.h.e(g.name)}</span></h2>${this.h.select("g_reply", "pp_g_reply", [["", this.h.t("pp_g_wait")], ["yes", this.h.t("pp_g_yes")], ["no", this.h.t("pp_g_notcome")]], g.reply ?? "")}${this.h.field("g_food", "pp_g_food", g.food ?? "", this.h.t("pp_g_food_eg"), "")}${pick("near", "pp_g_near")}${pick("apart", "pp_g_apart")}${this.note("pp_g_private")}<div class="acl-acts">${this.h.btn("about:", "ag_finish", "primary")}</div></section>`;
  }
  answers(): string { const G = this.P.guests; return this.h.t("pp_g_counts", { a: this.h.n(G.filter((g) => g.reply === "yes").length), b: this.h.n(G.filter((g) => !g.reply).length), c: this.h.n(G.filter((g) => g.reply === "no").length) }); }
  papers(): string { return this.P.guests.length ? this.card("pp_print", `${this.h.select("doc", "pp_doc", PM_DOCS.map((d) => [d, this.h.t(`pp_doc_${d}`)] as const), this.doc)}${outputsHtml(this.h.t, this.h.e, `${this.h.act}:doc`)}`) : ""; }
  /** The papers of a party: who comes in at the door, a card for each table and each guest, and what the kitchen makes. Who does not come is on none of them. */
  paper(d: PmDoc = this.doc): OutDoc {
    const P = this.P, t = this.h.t, come = P.guests.filter((g) => g.reply !== "no").sort((a, b) => a.name.localeCompare(b.name, this.h.lang())), at = (g: PpGuest): string => P.part(P.b.at_table[g.id] ?? "")?.name ?? t("pp_g_none"), tables = P.parts.filter((p) => p.kind === "table"); let sections: DocSection[];
    if (d === "door") sections = [{ heading: t("pp_doc_door"), table: { head: [t("crl_f_name"), t("vt_tables"), t("pp_in")], rows: come.map((g) => [g.name, at(g), ""]) } }];
    else if (d === "tables") sections = tables.filter((p) => P.at(p.id).length).map((p) => ({ heading: p.name, lines: P.at(p.id).map((g) => g.name) }));
    else if (d === "names") sections = come.map((g) => ({ heading: g.name, lines: [at(g)] }));
    else sections = [{ heading: t("pp_doc_kitchen"), table: { head: [t("vt_tables"), t("pp_g_food"), t("pp_doc_n")], rows: P.kitchen().flatMap((k) => [...k.food].map(([f, n]) => [k.table, f || t("pp_g_nofood"), this.h.n(n)])), num: [2] } }];
    return { title: P.name, about: [t(`pp_doc_${d}`)], sections, lang: this.h.lang(), dir: typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: `${P.name} ${t(`pp_doc_${d}`)}` };
  }
  /** A guest who found their table says whether they come and what they eat. */
  reply(name: string): string { const g = this.P.guests.filter((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase()); return g.length === 1 ? this.card("pp_are_you", `${this.h.field("my_food", "pp_g_food", g[0]!.food ?? "", this.h.t("pp_g_food_eg"), "")}<div class="acl-acts">${this.h.btn("reply:yes", "pp_i_come", "primary", ` aria-pressed="${g[0]!.reply === "yes"}"`)}${this.h.btn("reply:no", "pp_i_not", "secondary", ` aria-pressed="${g[0]!.reply === "no"}"`)}</div>`) : ""; }

  // ---- on the day
  private name(id: string): string { const P = this.P; return P.guests.find((g) => g.id === id)?.name ?? P.names().get(id) ?? ""; }
  look(): Partial<PdLook> {
    const P = this.P, sold = this.h.taken(), at = (id: string): "" | "yours" | "help" => (P.help.has(id) ? "help" : P.here.has(id) ? "yours" : ""); if (P.priv) return { found: this.day, state: (x) => { const g = P.at(x.part)[x.no - 1]; return g ? at(g.id) : "free"; }, part: (p) => (p.kind === "table" ? ` role="button" tabindex="0" aria-label="${this.h.e(p.name)}" aria-pressed="${this.day === p.id}" data-act="${this.h.act}:day:${p.id}"` : "") };
    return { state: (x) => (sold.has(x.id) ? at(x.id) : "free"), press: (x) => (sold.has(x.id) || (this.from && x.mark !== "closed") ? { act: `data-act="${this.h.act}:day:${x.id}"`, label: [x.label, sold.has(x.id) ? this.word(x.id) : this.h.t("pp_k_open")].join(", ") } : null), part: () => "" };
  }
  private word(id: string): string { return this.h.t(this.P.help.has(id) ? "pp_help" : this.P.here.has(id) ? "pp_in" : "pp_not_here"); }
  key(): string { return `<ul class="pp-key">${([["pp-dot-mine", "pp_in"], ["pp-dot-help", "pp_help"], ["", "pp_not_here"], ["pp-dot-off", "pp_k_open"]] as const).map(([c, w]) => `<li><i class="pp-dot ${c}"></i><span>${this.h.e(this.h.t(w))}</span></li>`).join("")}</ul>`; }
  private person(id: string): string { const P = this.P, b = (a: string, w: string, on = false): string => this.h.btn(`${a}:${id}`, w, on ? "primary" : "secondary", ` aria-pressed="${on}"`); return `<li class="pp-man"><strong data-names="off">${this.h.e(this.name(id))}</strong><div class="pp-bar">${b("come", "pp_in", P.here.has(id))}${b("help", "pp_help", P.help.has(id))}${b("shift", "pp_move_to", this.from === id)}</div></li>`; }
  /** Orders to bring: the oldest first, the place and the things, never who sits there. */
  private orders(): string {
    const B = this.h.bring?.(); if (!B) return ""; const { t, e, n, btn, money } = this.h;
    return this.card("pp_f_h", B.list.length ? `<ul class="rows pp-rows" data-order="fixed" data-why="time_size">${B.list.map((o) => `<li><span><strong data-names="off">${e(o.place)}</strong><br>${e(o.items.map(([k, c]) => `${n(c)} × ${B.name(k)}`).join(", "))}${o.cash ? `<br><span class="note">${e(t("pp_f_cash", { amount: money(o.cash) }))}</span>` : ""}${o.state === "making" ? `<br><span class="note">${e(t("pp_f_making"))}</span>` : ""}</span><span class="pp-bar">${o.state === "making" ? "" : btn(`fmake:${o.id}`, "pp_f_make")}${btn(`fgive:${o.id}`, "pp_f_given", "primary")}${btn(`fback:${o.id}`, "pp_f_cannot")}</span></li>`).join("")}</ul>` : this.note("pp_f_none"));
  }
  dayHtml(): string {
    const P = this.P, c = P.counts(this.h.taken()), come = c.reduce((n, x) => n + x.come, 0), of = c.reduce((n, x) => n + x.of, 0), help = c.reduce((n, x) => n + x.help, 0), people = P.priv ? P.at(this.day).map((g) => g.id) : this.day ? [this.day] : [], sec = (x: { id: string; name: string }): string => x.name || this.h.t("vt_places");
    if (this.leaving) { const left = c.filter((x) => x.come); return this.card("pp_out", `${this.note("pp_out_how")}<p class="pp-sum"><strong>${this.h.e(this.h.t(come ? "pp_inside_n" : "pp_out_done", { n: this.h.n(come) }))}</strong></p>${left.length ? `<ul class="rows pp-rows">${left.map((x) => { const w = P.way_out(x.id); return `<li><span><strong data-names="off">${this.h.e(sec(x))}</strong>: ${this.h.e(this.h.n(x.come))}${w ? `<br><span class="note">${this.h.e(this.h.t("pp_way_out", { door: pdName(P, w.part, this.h.t), far: this.length(w.m) }))}</span>` : ""}</span>${this.h.btn(`gone:${x.id}`, "pp_empty_now", "primary")}</li>`; }).join("")}</ul>` : ""}<div class="acl-acts">${this.h.btn("out:0", "pp_out_end")}</div>`); }
    return `${this.card("pp_day", `<p class="pp-sum"><strong>${this.h.e(this.h.t("pp_come_n", { a: this.h.n(come), b: this.h.n(of) }))}</strong>${help ? `<span>${this.h.e(this.h.t("pp_help_n", { n: this.h.n(help) }))}</span>` : ""}</p>${people.length ? `<ul class="rows pp-rows">${people.map((i) => this.person(i)).join("")}</ul>${this.from ? this.note(P.priv ? "pp_move_table" : "pp_move_now") : ""}` : (P.priv && this.day ? this.note("pp_g_empty", { table: P.part(this.day)?.name ?? "" }) : this.note(P.priv ? "pp_day_table" : "pp_day_how"))}${c.length ? `<ul class="rows pp-rows">${c.map((x) => `<li><span data-names="off">${this.h.e(sec(x))}</span><strong>${this.h.e(this.h.t("gv_of", { a: this.h.n(x.come), b: this.h.n(x.of) }))}</strong></li>`).join("")}</ul>` : ""}<div class="acl-acts">${this.h.btn("out:1", "pp_out")}</div>`)}${this.orders()}${P.priv ? "" : this.sell()}`;
  }
  private sell(): string { const l = this.P.selling(this.h.taken()), price = (id: string, bp: number): number => { const p = this.P.sections.find((s) => s.id === id)!.price, v = Math.round((p * (10000 + bp)) / 10000), step = 10 ** Math.max(0, String(p).length - 2); return Math.max(step, Math.round(v / step) * step); }; return this.card("pp_sell", l.length ? `<ul class="rows pp-rows">${l.map((x) => { const p = price(x.id, x.bp), ask = x.bp && !this.no.has(x.id) && p !== this.P.sections.find((s) => s.id === x.id)!.price; return `<li><span><strong data-names="off">${this.h.e(x.name || this.h.t("vt_places"))}</strong><br><span class="note">${this.h.e(this.h.t("pp_sold_of", { a: this.h.n(x.sold), b: this.h.n(x.of) }))}${ask ? ` ${this.h.e(this.h.t(x.bp > 0 ? "pp_sell_up" : "pp_sell_down", { amount: this.h.money(p) }))}` : ""}</span>${ask ? `<span class="pp-bar">${this.h.btn(`price:${x.id}:${p}`, "pp_sell_take")}${this.h.btn(`noprice:${x.id}`, "pp_sell_no")}</span>` : ""}</span></li>`; }).join("")}</ul>${this.note("pp_sell_note")}` : this.note("pp_sell_few")); }

  // ---- acts and fields; false when they belong to somebody else
  act(k: string, v: string): boolean {
    const P = this.P, [a = "", ...r] = v.split(":"), b = r.join(":");
    if (k === "floor") { if (v === "+") this.h.said(P.add_floor(this.h.t("pp_floor_n", { n: this.h.n(1) }), this.h.t("pp_floor_n", { n: this.h.n(Math.max(1, P.floors.length) + 1) }))); else if (v === "-") { const x = P.drop_floor(P.floor); if (x === "full") this.h.tell("warning", this.h.t("pp_floor_full")); else this.h.said(x); } else P.floor = Number(v); return true; }
    if (k === "to_floor") { const x = P.to_floor([a], Number(b)); if (this.h.said(x)) P.floor = Number(b); return true; }
    if (k === "fmake" || k === "fgive" || k === "fback") { this.h.bring?.()?.step(v, k === "fmake" ? "making" : k === "fgive" ? "given" : "back"); return true; }
    if (k === "under" && v === "read") { this.read(); return true; } if (k === "under" && v === "angle") { this.corners = [[0.08, 0.08], [0.92, 0.08], [0.92, 0.92], [0.08, 0.92]]; this.corner = 0; return true; } if (k === "under" && v === "straight") { this.straight(); return true; } if (k === "under" && v === "as_is") { this.corners = null; return true; }
    if (k === "corner") { this.corner = Math.max(0, Math.min(3, Number(v) || 0)); return true; } if (k === "corner_to") { const p = this.corners?.[this.corner]; if (p) this.put(this.corner, p[0] + (v === "left" ? -0.01 : v === "right" ? 0.01 : 0), p[1] + (v === "up" ? -0.01 : v === "down" ? 0.01 : 0)); return true; }
    if (k === "under") { this.under = this.corners = null; return true; } if (k === "about") { this.who = v; return true; } if (k === "pair") { this.h.said(P.pair(this.who, b, a as "near" | "apart")); return true; }
    if (k === "doc") { deliverOutput(this.paper(), v as OutputKind); return true; }
    if (k === "companions") { const n = P.companions(); if (n) this.h.tell("success", this.h.t("pp_companions_n", { n: this.h.n(n) })); else this.h.said("none"); return true; }
    if (k === "day") { if (this.from) { this.shift(v); return true; } this.day = this.day === v ? "" : v; return true; }
    if (k === "come") { if (!P.here.delete(v)) P.here.add(v); return true; } if (k === "help") { if (!P.help.delete(v)) P.help.add(v); return true; } if (k === "shift") { this.from = this.from === v ? "" : v; return true; }
    if (k === "out") { this.leaving = v === "1"; this.from = this.day = ""; return true; } if (k === "gone") { for (const x of P.priv ? P.at(v).map((g) => g.id) : P.places().filter((q) => q.section === v).map((q) => q.id)) { P.here.delete(x); P.help.delete(x); } return true; }
    if (k === "price") { const f = P.fixed; if (f?.by === "provider") { this.h.said("fixed"); return true; } this.h.said(P.set_section(a, { price: Number(b) })); this.no.add(a); return true; } if (k === "noprice") { this.no.add(v); return true; } return false;
  }
  private shift(to: string): void { const P = this.P, who = this.from; if (P.priv) { const r = P.sit(who, to); if (r === "full") this.h.tell("warning", this.h.t("pp_g_full", { table: P.part(to)?.name ?? "" })); else if (this.h.said(r, this.h.t("pp_g_sits", { name: this.name(who), table: P.part(to)?.name ?? "" }))) { this.from = ""; this.day = to; } return; } const r = P.shift(who, to, this.h.taken()); if (r === "full") this.h.tell("warning", this.h.t("pp_k_taken")); else if (this.h.said(r)) { this.from = ""; this.day = to; } }
  set(k: string, v: string): boolean {
    const P = this.P; if (k === "floor") { this.h.said(P.name_floor(P.floor, v)); return true; } if (k === "feet") { this.h.said(P.feet(v === "ft")); return true; } if (k === "doc") { this.doc = v as PmDoc; return true; }
    if (k === "kept_who" || k === "kept_until") { const was = P.b.kept ?? { who: "", until: "" }; this.h.said(P.keep(k === "kept_who" ? v : was.who, k === "kept_until" ? v : was.until)); return true; }
    if (k === "under_size" || k === "under_clear") { if (this.under) this.under[k === "under_size" ? "size" : "clear"] = Number(v); return true; }
    if (k === "g_reply") { this.h.said(P.guest(this.who, { reply: v as "yes" | "no" | "" })); return true; } if (k === "g_food") { this.h.said(P.guest(this.who, { food: v.trim().slice(0, 80) })); return true; } if (k === "g_near" || k === "g_apart") { if (v) this.h.said(P.pair(this.who, v, k === "g_near" ? "near" : "apart")); return true; }
    return false;
  }
  /** A file that was chosen: a photo to draw on, or a list of guests, one on each line. */
  /** Read on this device and thrown away; the picture itself stays under the draft. */
  private read(): void { const u = this.under; if (!u || !this.h.draft) return; const im = new Image(); im.onload = (): void => { const p = prGrey(im); this.h.draft!(p ? prDraft(prShapes(p.g, p.w, p.h), p.w) : null); this.h.draw(); }; im.src = u.src; }
  /** A picture put under the layout, once it can be opened. */
  private show(src: string): void { const im = new Image(); im.onload = (): void => { this.under = { src, k: im.height / im.width, size: 100, clear: 45 }; this.h.draw(); }; im.onerror = (): void => { this.h.tell("warning", this.h.t("pp_under_bad")); this.h.draw(); }; im.src = src; }
  file(k: string, f: File, list: (text: string) => void): void {
    if (k === "guests") { void f.text().then((x) => { list(x); this.h.draw(); }); return; }
    const bad = (): void => { this.h.tell("warning", this.h.t("pp_under_bad")); this.h.draw(); }; void f.arrayBuffer().then(async (a) => {
      const b = new Uint8Array(a), top = String.fromCharCode(...b.subarray(0, 1024)), kind = top.startsWith("\x89PNG") ? "png" : top.startsWith("\xff\xd8\xff") ? "jpeg" : top.startsWith("RIFF") && top.slice(8, 12) === "WEBP" ? "webp" : top.includes("%PDF-") ? "pdf" : ""; if (!kind) { bad(); return; }
      const src = kind === "pdf" ? await pxPicture(b) : await new Promise<string>((ok) => { const R = new FileReader(); R.onload = (): void => ok(String(R.result)); R.readAsDataURL(new Blob([b as unknown as BlobPart], { type: `image/${kind}` })); }); if (src) this.show(src); else bad();
    }).catch(bad);
  }
}
