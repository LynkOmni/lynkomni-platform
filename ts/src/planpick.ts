/** Choosing places on a plan (section 8; blueprint 64.12.12): the same picture as its maker drew, with what is free, the best places together, a kind word when one seat would be left
 *  alone, the whole price and a list for who cannot see the plan. Shared by every service that sells or gives places; ts/src/placeplan.ts keeps the rules. Words pp_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import type { PlacePlan, PpPart, PpPlace } from "./placeplan.js";
import { pdKey, pdSvg } from "./plandraw.js";
import type { PdLook } from "./plandraw.js";

export interface PkHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; money: (n: number) => string; act: string; /** Most places in one order. */ most?: number }
/** Keys on the plan while choosing: Enter or Space chooses, the arrows go to the nearest place that way, and the plan keeps its place after every drawing. Set once for a page. */
let pkOn = false;
export function pkKeys(): void {
  if (pkOn || typeof document === "undefined") return; pkOn = true;
  document.addEventListener("keydown", (ev) => {
    const at = (ev.target as Element | null)?.closest?.<SVGElement>(".pp-pick .pp-place[data-act]"); if (!at) return;
    const again = (act: string): void => void setTimeout(() => document.querySelector<SVGElement>(`.pp-pick [data-act="${CSS.escape(act)}"]`)?.focus({ preventScroll: true }), 0);
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); at.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); again(at.dataset["act"] ?? ""); return; }
    const [dx, dy] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[ev.key] ?? [0, 0]; if (!dx && !dy) return; ev.preventDefault();
    const mid = (e: Element): [number, number] => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(at); let to: SVGElement | null = null, low = Infinity;
    for (const e of at.closest("svg")!.querySelectorAll<SVGElement>(".pp-place[data-act]")) { const [a, b] = mid(e), on = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (on > 1 && on + 3 * off < low) { low = on + 3 * off; to = e; } }
    to?.focus({ preventScroll: true }); to?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
export class PlanPick {
  mine = new Set<string>(); areas = new Map<string, number>(); n = 2; section = ""; zoom = 100; note = "";
  constructor(private h: PkHost, public P: PlacePlan, /** Places of others, held or paid. */ public taken: Set<string> = new Set(), public area_taken: Map<string, number> = new Map()) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private e = (s: string): string => this.h.esc(s);
  private gone(x: PpPlace): boolean { return this.taken.has(x.id) || this.P.sold.has(x.id); }
  private room(p: PpPart): number { return Math.max(0, p.room - (this.area_taken.get(p.id) ?? 0)); }
  private get most(): number { return this.h.most ?? 20; }
  count(): number { return this.mine.size + [...this.areas.values()].reduce((n, x) => n + x, 0); }
  total(): number { const by = new Map(this.P.sections.map((s) => [s.id, s.price])); return this.P.places().filter((x) => this.mine.has(x.id)).reduce((n, x) => n + x.price, 0) + [...this.areas].reduce((n, [i, q]) => n + q * (by.get(this.P.part(i)?.section ?? "") ?? 0), 0); }
  private name(id: string): string { const i = this.P.sections.findIndex((s) => s.id === id); return this.P.sections[i]?.name || this.t("pp_section_n", { n: this.h.num(i + 1) }); }
  /** Seats that would stay alone beside the chosen ones: told, never forbidden. */
  lonely(): string[] { const out: string[] = [], rows = new Map<string, PpPlace[]>(); for (const x of this.P.places()) if (this.P.part(x.part)!.kind === "rows") { const k = `${x.part}|${x.row}`; (rows.get(k) ?? rows.set(k, []).get(k)!).push(x); } for (const l of rows.values()) { if (!l.some((x) => this.mine.has(x.id))) continue; const walks = this.P.part(l[0]!.part)!.walks, by = new Map(l.map((x) => [x.no, x])), free = (n: number): boolean => { const x = by.get(n); return !!x && x.mark !== "closed" && !this.gone(x) && !this.mine.has(x.id); }, own = (n: number): boolean => { const x = by.get(n); return !!x && this.mine.has(x.id); }; for (const x of l) if (free(x.no) && x.mark !== "wheelchair") { const left = !walks.includes(x.no - 1), right = !walks.includes(x.no); if (!(left && free(x.no - 1)) && !(right && free(x.no + 1)) && ((left && own(x.no - 1)) || (right && own(x.no + 1)))) out.push(x.label); } } return out; }
  /** A place, or its whole table where the table is sold as one. */
  press(id: string): boolean {
    const all = this.P.places(), x = all.find((q) => q.id === id); this.note = ""; if (!x || x.mark === "closed") return false; const p = this.P.part(x.part)!, set = p.whole ? all.filter((q) => q.part === p.id && q.mark !== "closed") : [x]; if (set.some((q) => this.mine.has(q.id))) { for (const q of set) this.mine.delete(q.id); return true; }
    if (set.some((q) => this.gone(q))) { this.note = "pp_k_taken"; return false; } if (this.count() + set.length > this.most) { this.note = "pp_k_most"; return false; } for (const q of set) this.mine.add(q.id); return true;
  }
  best(): boolean {
    this.mine.clear(); this.areas.clear(); this.note = ""; const whole = this.P.parts.filter((p) => p.kind === "table" && p.whole && (!this.section || p.section === this.section)), of = (p: PpPart): PpPlace[] => this.P.places().filter((x) => x.part === p.id && x.mark !== "closed"), l = this.P.best(this.n, this.taken, this.section);
    if (l && !this.P.part(l[0]!.split(":")[0]!)!.whole) { for (const i of l) this.mine.add(i); return true; } const T = whole.map((p) => ({ p, l: of(p) })).filter((x) => x.l.length >= this.n && !x.l.some((q) => this.gone(q))).sort((a, b) => a.l.length - b.l.length)[0]; if (T) { for (const q of T.l) this.mine.add(q.id); return true; }
    const A = this.P.parts.find((p) => p.kind === "area" && (!this.section || p.section === this.section) && this.room(p) >= this.n); if (A) { this.areas.set(A.id, this.n); return true; } this.note = "pp_k_none"; return false;
  }
  act(a: string): void { const [k = "", ...r] = a.split(":"), v = r.join(":"); if (k === "place") this.press(v); else if (k === "best") this.best(); else if (k === "zoom") this.zoom = v === "0" ? 100 : Math.max(100, Math.min(600, Math.round(this.zoom * (v === "1" ? 1.4 : 1 / 1.4)))); else if (k === "area") { const [id = "", d = "1"] = v.split(":"), p = this.P.part(id), n = (this.areas.get(id) ?? 0) + Number(d); this.note = ""; if (!p || n < 0) return; if (n > this.room(p)) { this.note = "pp_k_taken"; return; } if (Number(d) > 0 && this.count() >= this.most) { this.note = "pp_k_most"; return; } if (n) this.areas.set(id, n); else this.areas.delete(id); } else if (k === "clear") { this.mine.clear(); this.areas.clear(); this.note = ""; } }
  input(k: string, v: string): boolean { if (k === "n") this.n = Math.max(1, Math.min(this.most, Number(v) || 1)); else if (k === "section") this.section = v; return false; }
  private btn(a: string, w: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="${this.h.act}:${this.e(a)}"${more}>${this.e(this.t(w))}</button>`; }
  html(next = ""): string {
    pkKeys();
    const P = this.P, places = P.places(), look: PdLook = { t: this.t, esc: this.h.esc, num: this.h.num, state: (x) => (this.mine.has(x.id) ? "yours" : this.gone(x) ? "taken" : ""), press: (x) => (x.mark === "closed" || this.gone(x) ? null : { act: `data-act="${this.h.act}:place:${x.id}"`, label: [x.label, this.name(x.section), x.price ? this.h.money(x.price) : "", x.mark === "wheelchair" ? this.t("pp_wheelchair") : ""].filter(Boolean).join(", ") }) };
    const used = P.sections.filter((s) => P.parts.some((p) => p.kind !== "thing" && p.section === s.id)), areas = P.parts.filter((p) => p.kind === "area"), mine = places.filter((x) => this.mine.has(x.id)), lone = this.lonely(), free = (s: string): number => places.filter((x) => x.section === s && x.mark !== "closed" && !this.gone(x)).length + areas.filter((p) => p.section === s).reduce((n, p) => n + this.room(p), 0), far = (x: PpPlace): string => { const m = P.far(x.id); return m === null ? "" : this.t("pp_k_far", { n: this.h.num(m) }); };
    return `<div class="pp pp-pick"><div class="acl-form"><label class="of-field" for="pk_n"><span>${this.e(this.t("sh_group"))}</span><select id="pk_n" data-in="${this.h.act}:n" data-order="fixed" data-why="numbered">${Array.from({ length: this.most }, (_, i) => `<option value="${i + 1}"${i + 1 === this.n ? " selected" : ""}>${this.e(this.h.num(i + 1))}</option>`).join("")}</select></label>${used.length > 1 ? `<label class="of-field" for="pk_s"><span>${this.e(this.t("bd_col_section"))}</span><select id="pk_s" data-in="${this.h.act}:section" data-order="fixed" data-why="anchors"><option value="">${this.e(this.t("pp_k_any"))}</option>${used.map((s) => `<option value="${s.id}"${s.id === this.section ? " selected" : ""}>${this.e(this.name(s.id))}</option>`).join("")}</select></label>` : ""}</div><div class="acl-acts">${this.btn("best", "pp_k_best", "primary")}</div>${this.note ? noticeHtml(this.t, { level: "warning", text: this.t(this.note, { n: this.h.num(this.note === "pp_k_most" ? this.most : this.n) }) }) : ""}
<div class="pp-hold"><div class="pp-box" tabindex="0" role="region" aria-label="${this.e(this.t("pp_plan"))}">${pdSvg(P, look, this.zoom, 1, this.t("pp_plan"))}</div></div><div class="pp-bar">${this.btn("zoom:-1", "pp_smaller", "secondary", this.zoom > 100 ? "" : ` disabled data-why="${this.e(this.t("pp_w_nothing"))}"`)}${this.btn("zoom:0", "pp_fit")}${this.btn("zoom:1", "pp_bigger")}</div>${pdKey(P, look, this.h.money, true)}
${areas.map((p) => { const q = this.areas.get(p.id) ?? 0, w = p.name || this.t("pp_area"); return `<div class="pp-step"><button type="button" data-act="${this.h.act}:area:${p.id}:-1" aria-label="${this.e(`${w}: ${this.t("pp_fewer")}`)}">−</button><span>${this.e(`${w}: ${this.h.num(q)}`)}<br><small>${this.e(this.t("pp_k_free", { n: this.h.num(this.room(p)) }))}</small></span><button type="button" data-act="${this.h.act}:area:${p.id}:1" aria-label="${this.e(`${w}: ${this.t("pp_plus")}`)}">+</button></div>`; }).join("")}
<section class="of-form"><h2>${this.e(this.t("pp_k_yours"))}</h2>${this.count() ? `<ul class="rows">${mine.map((x) => `<li><span><strong data-names="off">${this.e(x.label)}</strong><br><span class="note">${this.e([this.name(x.section), x.mark === "wheelchair" ? this.t("pp_wheelchair") : "", far(x)].filter(Boolean).join(" · "))}</span></span>${x.price ? `<span>${this.e(this.h.money(x.price))}</span>` : ""}</li>`).join("")}</ul>${lone.length ? noticeHtml(this.t, { level: "info", text: this.t("pp_k_alone", { seat: lone.join(", ") }) }) : ""}<p><strong>${this.e(this.total() ? this.t("pp_k_total", { n: this.h.num(this.count()), amount: this.h.money(this.total()) }) : this.t("pp_k_count", { n: this.h.num(this.count()) }))}</strong></p><div class="acl-acts">${next}${this.btn("clear", "pp_k_clear")}</div>` : `<p class="note">${this.e(this.t("pp_k_press"))}</p>`}</section>
<section class="of-form"><h2>${this.e(this.t("pp_k_free_list"))}</h2><ul class="rows">${used.map((s) => `<li><span>${this.e(this.name(s.id))}</span><span>${this.e([this.t("pp_k_free", { n: this.h.num(free(s.id)) }), s.price ? this.h.money(s.price) : ""].filter(Boolean).join(" · "))}</span></li>`).join("")}</ul></section></div>`;
  }
}
