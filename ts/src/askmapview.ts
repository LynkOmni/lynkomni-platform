/** LynkAssist's Ask the map (MAP): a question about places in the person's own words, its answer on LynkMap with what it is based on, and
 *  drafts of a day plan or an area that only a person saves. Rules: ts/src/askmap.ts; the owner's stop for AI agents stops this too.
 *  Words: web/office (aam_) and web/map. The host binds data-act (of:aam:...) and data-in (of:aam:...). */
import { LiveAskMap } from "./askmap.js";
import type { AmAnswer } from "./askmap.js";
import { noticeHtml } from "./errorbox.js";
import type { LocPlace } from "./location.js";
import { mrSays } from "./maproad.js";
import { mwLand, mwTown } from "./mapworld.js";
import type { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface AamCtx { t: Tf; icon: (id: string) => string; today: () => string; lang: () => string; places: PlaceBook; known: () => readonly { name: string; at: LocPlace }[]; stopped: () => boolean }
/** The sample's places: names anybody can read, never a real shop. */
const AAM_SAMPLE: readonly [string, LocPlace][] = [["Kivu Depot", [-1_283_300, 36_823_500]], ["Karen Store", [-1_319_500, 36_707_000]], ["Umoja Store", [-1_281_000, 36_894_000]]];
export const AAM_PAGES = ["ag_map"] as const;
const aamEsc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class AskMapView {
  readonly X: LiveAskMap; q = ""; name = ""; answer: AmAnswer | null = null; sampleOn = false; note: { ok: boolean; text: string } | null = null; private map: PlaceMap; private saw = "";
  constructor(private c: AamCtx) { this.X = new LiveAskMap(mwLand, () => c.known(), mwTown); this.map = new PlaceMap((k, v) => c.t(k, v), "of:aam", "aamMap", () => c.places, () => this.show()); }
  private T = (k: string, v?: Record<string, string | number>): string => aamEsc(this.c.t(k, v));
  private show(): PlShow | null {
    const kept = this.X.saved.find((x) => x.id === this.saw), a = this.answer, dot = (p: { name: string; at: LocPlace }, i: number): PlShow["marks"][number] => ({ key: p.name, place: p.name, at: p.at, text: String(i + 1), name: `${i + 1}. ${p.name}` }), card = (key: string): string => `<p><strong>${aamEsc(key)}</strong></p>`;
    if (kept) return { title: "aam_on_map", rule: "aam_rule", marks: kept.places.map(dot), ...(kept.kind === "area" ? { zones: [{ zone: { shape: "circle" as const, lat: kept.places[0]!.at[0], lon: kept.places[0]!.at[1], radius_m: kept.m } }] } : { ways: kept.places.slice(1).map((p, i) => ({ pts: [kept.places[i]!.at, p.at], gap: true })) }), card };
    if (!a || a.kind === "none") return null;
    if (a.kind === "plan") return { title: "aam_on_map", rule: "aam_rule", marks: a.stops.map(dot), ways: a.round.legs.map((l) => ({ pts: l.line, ...(l.road ? {} : { gap: true }) })), card };
    return { title: "aam_on_map", rule: "aam_rule", marks: [a.at, ...(a.kind === "area" ? a.inside : a.near)].map(dot), ...(a.kind === "area" ? { zones: [{ zone: { shape: "circle" as const, lat: a.at.at[0], lon: a.at.at[1], radius_m: a.m } }] } : {}), card };
  }
  private told(): string {
    const a = this.answer, say = mrSays(this.c.lang()); if (!a) return ""; if (a.kind === "none") return noticeHtml(this.c.t, { level: "info", text: this.c.t("mp_ask_none") });
    const list = (l: readonly { name: string; m: number }[]): string => (l.length ? `<ol>${l.map((x) => `<li>${aamEsc(x.name)} <span class="note">${aamEsc(say.km(x.m))}</span></li>`).join("")}</ol>` : `<p>${this.T("so_none")}</p>`);
    const says = a.kind === "plan" ? `<p><strong>${aamEsc(`${say.km(a.round.m)}${a.round.s === null ? "" : ` · ${say.time(a.round.s)}`}`)}</strong></p><ol>${a.stops.map((s, i) => `<li>${aamEsc(s.name)}${i ? ` <span class="note">${aamEsc(say.km(a.round.legs[i - 1]!.m))}${a.round.legs[i - 1]!.road ? "" : ` · ${this.T("ipl_straight")}`}</span>` : ""}</li>`).join("")}</ol>`
      : a.kind === "area" ? `<p><strong>${this.T("aam_area", { n: a.inside.length, km: say.km(a.m), place: a.at.name })}</strong></p>${list(a.inside)}` : `<p><strong>${this.T("aam_near", { place: a.at.name })}</strong></p>${list(a.near)}`;
    const save = a.kind === "one" ? "" : `<div class="acl-form"><label class="of-field" for="aamName"><span>${this.T("crl_f_name")}</span><input id="aamName" data-in="of:aam:name" maxlength="60" autocomplete="off" value="${aamEsc(this.name)}" placeholder="${aamEsc(this.c.t("of_grid_eg", { x: this.c.t("wh_hint_wh_name") }))}"></label></div><div class="acl-acts"><button class="primary" data-act="of:aam:save">${this.T("acl_save")}</button></div>`;
    return `<section class="of-form" aria-live="polite">${says}<p class="note">${this.T("mp_ask_how")}</p>${save}</section>`;
  }
  draw(): string {
    const say = mrSays(this.c.lang()), stop = this.c.stopped(), saved = this.X.saved.length ? `<section class="of-form"><h2>${this.T("aam_saved")}</h2><ul class="rows">${this.X.saved.map((x) => `<li><p><strong>${aamEsc(x.name)}</strong> <span class="note">${aamEsc(say.km(x.m))}</span></p><div class="acl-acts"><button class="secondary" data-act="of:aam:see:${x.id}" aria-pressed="${this.saw === x.id}">${this.T("mp_v_show")}</button><button class="secondary" data-act="of:aam:drop:${x.id}">${this.T("of_grid_remove_short")}</button></div></li>`).join("")}</ul></section>` : "";
    return `<h1>${this.T("of_page_ag_map")}</h1><p class="note">${this.T("aam_intro")}</p>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${this.T("so_sample_on")}</span></p>` : ""}${this.note ? noticeHtml(this.c.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.c.t("acl_fix_and_save") }) : ""}${stop ? noticeHtml(this.c.t, { level: "info", text: this.c.t("ag_why_stopped") }) : `<section class="of-form"><label class="of-field" for="aamQ"><span>${this.T("bd_ask_title")}</span><input id="aamQ" data-in="of:aam:q" maxlength="300" autocomplete="off" value="${aamEsc(this.q)}" placeholder="${aamEsc(this.c.t("of_grid_eg", { x: this.c.t("aam_eg") }))}"></label><div class="acl-acts"><button class="primary" data-act="of:aam:ask">${this.T("bd_ask")}</button></div></section>`}${stop ? "" : this.told()}${stop && !this.saw ? "" : this.map.html()}${saved}`;
  }
  act(a: string, who = "u-owner"): boolean {
    if (!a.startsWith("of:aam:")) return false; const [k = "", v = ""] = a.slice(7).split(":"); this.note = null; const m = this.map.act(a, who); if (m) { this.note = m.note; return true; }
    if (k === "ask") { if (this.c.stopped()) return true; this.saw = ""; this.map.chosen = ""; if (!this.q.trim()) { this.answer = null; this.note = { ok: false, text: this.c.t("fb_write") }; } else this.answer = this.X.ask(this.q, this.c.lang(), Math.floor(Date.now() / 1000)); }
    else if (k === "save" && this.answer) { const r = this.X.save(this.answer, this.name, who, this.c.today()); this.note = r.ok ? { ok: true, text: this.c.t("fb_ok_saved") } : { ok: false, text: this.c.t(r.why) }; if (r.ok) { this.name = ""; this.answer = null; this.saw = r.id; } }
    else if (k === "see") { this.saw = this.saw === v ? "" : v; this.map.chosen = ""; } else if (k === "drop") { this.X.drop(v); if (this.saw === v) this.saw = ""; } return true;
  }
  input(key: string, v: string): boolean { if (!key.startsWith("of:aam:")) return false; if (this.map.input(key, v)) return true; if (key === "of:aam:q") this.q = v; else if (key === "of:aam:name") this.name = v; return true; }
  /** Two invented places and a question, so the answer can be seen before the business has places of its own. */
  sample(): void { this.sampleOn = true; for (const [n, at] of AAM_SAMPLE) if (!this.c.places.get(n)) this.c.places.set(n, at, "u-owner"); this.q = AAM_SAMPLE.map(([n]) => n).join(", "); this.act("of:aam:ask"); }
  reset(): void { this.note = null; }
}
