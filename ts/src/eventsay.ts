/** What customers read about an event or a film (LynkBooking section 8; blueprint 64.12.12), written by the business on its events page inside ts/src/showview.ts: the kind, a description,
 *  where it is, when the doors open, from which age, what it has, who is on stage and a trailer. One page serves every showing of the same name. Words bo_pg_, bo_ev_, bo_fn_, bo_vd
 *  (web/office) and the customers' own words. */
import type { BookView } from "./bookview.js";
import { swName } from "./showlive.js";
import type { LiveShows, ShEvent, ShRes, ShSay } from "./showlive.js";
import { SHOWS } from "./shows.generated.js";

const EY_F = ["cat", "area", "doors", "age", "who", "film", "about"] as const;
const eyEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export class EventSay {
  private at = ""; private facts = new Set<string>();
  constructor(private v: BookView, private E: LiveShows, private say: (r: ShRes) => boolean) {}
  private groups(on: readonly ShEvent[]): Map<string, ShEvent[]> { const m = new Map<string, ShEvent[]>(); for (const e of on) { const k = `${e.kind}:${swName(e)}`; m.set(k, [...(m.get(k) ?? []), e]); } return m; }
  private chosen(on: readonly ShEvent[]): ShEvent[] { const m = this.groups(on); return m.get(this.v.sel("yz", [...m.keys()])) ?? [...m.values()][0] ?? []; }
  private load(l: readonly ShEvent[]): void { const e = l[0]!, f = this.v.f; if (this.at === e.id) return; this.at = e.id; this.facts = new Set(e.facts ?? []); const has: Record<(typeof EY_F)[number], string> = { cat: e.cat ?? "", area: e.area ?? "", doors: e.doors ? String(e.doors) : "", age: e.from_age ? String(e.from_age) : "", who: (e.with ?? []).join(", "), film: e.film ?? "", about: e.about ?? "" }; for (const k of EY_F) f[`ey_${k}`] = has[k]; }
  html(on: readonly ShEvent[]): string {
    const v = this.v, l = this.chosen(on); if (!l.length) return ""; this.load(l); const kind = l[0]!.kind, P = SHOWS.event.page;
    return v.section(v.t("bo_pg_page"), `<div class="acl-form">${this.groups(on).size > 1 ? v.select("yz", "sc_col_event", [...this.groups(on)].map(([k, x]): [string, string] => [k, swName(x[0]!)])) : ""}${v.select("ey_cat", "bc_of_kind", [["", "–"], ...(P.cats[kind] as readonly string[]).map((k): [string, string] => [k, v.t(`bc_of_k_${k}`)])])}${v.field("ey_area", "bc_st_where", v.t("bo_pg_eg_area"))}${v.num("ey_doors", "bo_ev_doors", "60")}${v.num("ey_age", "bo_pg_age", "6")}${v.field("ey_who", "bo_fn_who", v.t("bo_fn_eg"))}${v.field("ey_film", "bo_vd", "https://example.com/film")}</div><label class="of-field pg-wide" for="ey_about"><span>${eyEsc(v.t("bo_pg_about"))}</span><textarea id="ey_about" class="of-note" rows="4" maxlength="${P.about}" data-in="of:bo:f:ey_about" data-draft="ey_about" placeholder="${eyEsc(v.t("of_grid_eg", { x: v.t("bo_ev_eg_about") }))}">${eyEsc(v.f["ey_about"] ?? "")}</textarea></label><fieldset class="dp-ticks"><legend>${eyEsc(v.t("bo_pg_has"))}</legend>${(P.facts[kind] as readonly string[]).map((k) => `<label class="of-check"><input type="checkbox" data-act="of:bo:eyhas:${k}"${this.facts.has(k) ? " checked" : ""}><span>${eyEsc(v.t(`bc_of_h_${k}`))}</span></label>`).join("")}</fieldset>${v.acts(v.btn("eysave", "acl_save", "primary"))}`, l.length > 1 ? "bo_ev_same" : "");
  }
  act(k: string, x: string, on: readonly ShEvent[]): boolean {
    if (k === "eyhas") { if (!this.facts.delete(x)) this.facts.add(x); return true; } if (k !== "eysave") return false; const f = this.v.f, w = (y: string): string => (f[`ey_${y}`] ?? "").trim(), n = (y: string): number => (w(y) ? (/^\d{1,3}$/.test(w(y)) ? Number(w(y)) : NaN) : 0), l = this.chosen(on); if (!l.length) return true;
    const say: ShSay = { cat: w("cat"), area: w("area"), about: w("about"), doors: n("doors"), from_age: n("age"), film: w("film"), with: w("who").split(","), facts: [...this.facts] }; if (this.say(this.E.say(l.map((e) => e.id), say, this.v.who))) this.at = ""; return true;
  }
}
