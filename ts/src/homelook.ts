/** The office's part of a home to let that people look at (build section 9B; ts/src/homeads.ts): what the home has, and its pictures,
 *  each checked by every picture rule on the device before it is put there. Drawn beside the ads of ts/src/propertyjoin.ts. */
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { LiveHomeAds } from "./homeads.js";
import type { HaHas } from "./homeads.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { PROPERTY } from "./property.generated.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";

const HK_RULES = PROPERTY.links.look;
export const HK_HAS: Record<HaHas, string> = { step_free: "prp_h_step_free", lift: "pp_lift", pets: "prp_h_pets", furnished: "prp_h_furnished", parking: "dv_c_parking", garden: "prp_garden", balcony: "pp_q_balc", internet: "prp_h_internet" };
/** A drawn room that stands in for a photo in a sample: a window, a floor and a chair, in the page's own colours. No words, no people. */
export function hkSample(n = 0): string {
  const c = document.createElement("canvas"); c.width = 960; c.height = 720; const g = c.getContext("2d"); if (!g) return ""; const s = getComputedStyle(document.documentElement), col = (k: string): string => s.getPropertyValue(k).trim() || "currentColor", box = (k: string, x: number, y: number, w: number, h: number): void => { g.fillStyle = col(k); g.fillRect(x, y, w, h); };
  box("--bg-subtle", 0, 0, 960, 720); box("--border-subtle", 0, 520, 960, 200); const at = [120, 380, 560][n % 3]!; box("--border-strong", at - 10, 90, 260, 280); box("--brand-subtle", at, 100, 115, 260); box("--brand-subtle", at + 125, 100, 115, 260); box("--brand-primary", 960 - at - 300, 430, 240, 90); box("--brand-primary", 960 - at - 300, 330, 40, 110); box("--border-strong", 960 - at - 290, 520, 20, 70); box("--border-strong", 960 - at - 90, 520, 20, 70); return c.toDataURL("image/webp", 0.8);
}
export class HomeLook {
  A: LiveHomeAds; private bad: PfRead | null = null; private busy = ""; private prints: Record<string, string[]> = {};
  constructor(private v: PropertyView) { this.A = new LiveHomeAds(v.H); }
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  reset(): void { this.A = new LiveHomeAds(this.v.H); this.bad = null; this.busy = ""; this.prints = {}; }
  private unit(): string { return this.v.f["aunit"] ?? ""; }
  box(): string {
    const v = this.v, u = this.unit(), x = v.H.unit(u); if (!x) return ""; if (this.A.h !== v.H) this.reset(); const k = this.A.facts[u], pics = this.A.pictures[u] ?? [];
    if (v.f["lkfor"] !== u) { v.f["lkfor"] = u; v.f["lkrooms"] = k?.rooms === null || !k ? "" : String(k.rooms); v.f["lkfloor"] = k?.floor === null || !k ? "" : String(k.floor); for (const h of HK_RULES.has) v.f[`lk_${h}`] = k?.has.includes(h) ? "true" : ""; }
    const ticks = HK_RULES.has.map((h) => `<label class="of-check"><input type="checkbox" data-in="of:prp:f:lk_${h}"${v.f[`lk_${h}`] === "true" || v.f[`lk_${h}`] === "on" ? " checked" : ""}><span>${pqEsc(this.t(HK_HAS[h]))}</span></label>`).join("");
    const shots = pics.length ? `<ul class="prp-pics" data-order="fixed" data-why="most_used">${pics.map((p, i) => `<li>${pictureHtml(p.src, p.words, "4 / 3")}<span dir="auto">${pqEsc(p.words)}</span><div class="acl-acts">${i ? v.btn(`lkfirst:${i}`, "prp_pic_first", "link") : ""}${v.btn(`lkdrop:${i}`, "ex_remove", "link")}</div></li>`).join("")}</ul>` : "";
    const why = this.bad ? `${this.bad.src ? markedPictureHtml((a, b) => this.t(a, b), this.bad.src, this.bad.problems) : ""}${pictureProblemsHtml((a, b) => this.t(a, b), this.bad.problems, "of:prp:lkfix", "prpPic")}` : "";
    const add = pics.length >= HK_RULES.pictures_most ? "" : `${pictureRulesHtml((a, b) => this.t(a, b), "home_photo")}${v.form(v.field("lkwords", "prp_pic_words", this.t("prp_pic_eg")), `<label class="secondary prp-file" for="prpPic"><span>${pqEsc(this.t("bd_add"))}</span><input id="prpPic" type="file" data-file="of:prp:pic" accept="image/png,image/jpeg,image/webp" aria-describedby="prpPic-msg"></label>${v.sampleOn ? v.btn("lksample", "emk_fi_sample_photo") : ""}`)}${this.busy ? uploadHtml(this.busy, 100, "queued", (a) => this.t(a)) : ""}${why}`;
    return v.section(`${this.t("prp_look_title")}: ${x.name}`, `<p class="note">${pqEsc(this.t("prp_look_note"))}</p>${v.form(v.field("lkrooms", "sch_rooms", "2", "numeric") + v.field("lkfloor", "prp_floor", "3", "numeric") + ticks, v.btn("lksave", "acl_save"))}${shots}${add}`);
  }
  private put(src: string, print = ""): void { const v = this.v, u = this.unit(); if (v.said(this.A.addPicture(v.who, u, src, v.f["lkwords"] ?? ""))) { v.clear("lkwords"); if (print) (this.prints[u] ??= []).push(print); } }
  private read(r: PfRead, redraw: () => void): void { this.busy = ""; this.bad = r.problems.length ? r : null; if (!r.problems.length) this.put(r.src, r.print); redraw(); }
  /** A file chosen on the device. Without words that say what it shows it is not even read. */
  file(f: Blob, name: string, redraw: () => void): void {
    const v = this.v; if (!(v.f["lkwords"] ?? "").trim()) { v.said({ ok: false, why: "what" }); redraw(); return; } this.busy = name; redraw(); pfRead("home_photo", f, name, this.prints[this.unit()] ?? [], (r) => this.read(r, redraw)); this.again = redraw;
  }
  private again: () => void = () => undefined;
  act(rest: string): boolean {
    const v = this.v, u = this.unit(), [k = "", x = ""] = rest.split(":"); if (!k.startsWith("lk")) return false; if (this.A.h !== v.H) this.reset(); v.note = null; const n = (y: string): number | null => { const s = (v.f[y] ?? "").trim(); return s ? (/^-?\d{1,4}$/.test(s) ? Number(s) : NaN) : null; };
    if (k === "lksave") v.said(this.A.setFacts(v.who, u, { rooms: n("lkrooms"), floor: n("lkfloor"), has: HK_RULES.has.filter((h) => v.f[`lk_${h}`] === "true" || v.f[`lk_${h}`] === "on") }));
    else if (k === "lkfirst") v.said(this.A.firstPicture(v.who, u, Number(x))); else if (k === "lkdrop") { if (v.said(this.A.dropPicture(v.who, u, Number(x)))) this.prints[u]?.splice(Number(x), 1); }
    else if (k === "lksample" && v.sampleOn) { v.f["lkwords"] ||= this.t("prp_pic_eg"); this.put(hkSample(this.A.pictures[u]?.length ?? 0)); }
    else if (k === "lkfix" && this.bad) { const b = this.bad; if (x === "ask") { this.bad = null; v.said({ ok: true }, "bd_asked"); } else pfFix("home_photo", x, b, this.prints[u] ?? [], (r) => this.read(r, this.again)); }
    return true;
  }
}
