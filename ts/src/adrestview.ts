/** The last small parts of LynkAds on the page (ADS piece 13; improvements 11, 14, 16, 29, 46, 48, 77 and 159): what an ad needs on LynkOmni's own places, the book of
 *  rights, practice for a person who learns, and quick keys. In real use services/ad_rest.py decides. Words adp_re_. Acts and boxes o_re_. */
import { AD_REST } from "./adrest.generated.js";
import { adKeyFor, adRightsBook } from "./adrest.js";
import type { AdRight } from "./adrest.js";
import { adStarts } from "./adbetter.js";
import { adSubject } from "./adwhoview.js";

export interface AdReLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; locale: string; btn: { primary: string; secondary: string }; day: (d: number) => string }
/** On LynkOmni: the same words in other languages, kinds of shops left out, a countdown, and the share of shops that go without it. */
export interface AdOwnForm { said: Record<string, string>; leave: string[]; count: boolean; without: number }
export const adOwnNone = (): AdOwnForm => ({ said: {}, leave: [], count: false, without: 0 });
export interface AdReHost { today: () => number; languages: () => readonly string[]; log: (what: string, more: Record<string, unknown>) => void }
const ARE_KIND: Readonly<Record<string, string>> = { own: "adp_re_own", bought: "adp_re_bought", creator: "adp_re_creator", made_by_ai: "adp_re_ai" };
const ARE_KEY: Readonly<Record<string, string>> = { new: "adp_new", find: "adp_re_find", results: "adp_o_results", calendar: "adp_pl_calendar" };
const areDay = (s: string): number | null => { const n = Date.parse(`${s}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(n) ? Math.floor(n / 86_400_000) : null; };

export class AdRestPage {
  f: AdOwnForm = adOwnNone(); lang = ""; rights: AdRight[] = []; learning = false; keys = true;
  name = ""; made = ""; kind = "own"; until = "";
  constructor(private h: AdReHost) {}
  private btn(L: AdReLook, act: string, word: string, say = ""): string { return `<button type="button" class="${L.btn.secondary}" data-act="adp:${L.esc(act)}"${say ? ` aria-label="${L.esc(`${L.t(word)}: ${say}`)}"` : ""}>${L.esc(L.t(word))}</button>`; }
  private tongue(L: AdReLook, c: string): string { return new Intl.DisplayNames([L.locale], { type: "language" }).of(c) ?? c; }
  /** In the form, only when the ad also goes to LynkOmni's own places. */
  ownHtml(L: AdReLook, text: string): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), by = (a: string, b: string): number => a.localeCompare(b, L.locale), left = this.h.languages().filter((c) => c !== L.lang && !(c in this.f.said)).map((c): [string, string] => [c, this.tongue(L, c)]).sort((a, b) => by(a[1], b[1]));
    const rtl = (c: string): string => (/^(ar|fa|ur|ps|ckb|sd|ug|he|yi)$/.test(c) ? "rtl" : "ltr");
    return `<h3>${esc(t("adp_re_here"))}</h3><p class="sv-note">${esc(t("adp_re_look", { n: num(AD_REST.look_hours) }))}</p>
      ${Object.entries(this.f.said).map(([c, x]) => `<label class="sv-field" for="adReS_${c}"><span>${esc(t("adp_words"))} (${esc(this.tongue(L, c))})</span><textarea id="adReS_${c}" rows="2" lang="${c}" dir="${rtl(c)}" maxlength="120" data-in="adp:o_re_s_${c}" data-draft="adp:o_re_s_${c}" placeholder="${esc(text || t("adp_x_bread"))}">${esc(x)}</textarea></label><p class="sv-btns">${this.btn(L, `o_re_off:${c}`, "adp_c_remove", this.tongue(L, c))}</p>`).join("")}
      ${left.length && Object.keys(this.f.said).length < AD_REST.languages.most ? `<label class="sv-field" for="adReLang"><span>${esc(t("adp_re_lang"))}</span><select id="adReLang" data-in="adp:o_re_lang"><option value="">${esc(t("adp_se_one"))}</option>${left.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join("")}</select></label>` : ""}
      <fieldset class="ad-pickgoods"><legend>${esc(t("adp_re_leave"))}</legend>${adStarts().map((x): [string, string] => [x.id, t(adSubject(x.id)!)]).sort((a, b) => by(a[1], b[1])).map(([k, n]) => `<label class="ad-tick" for="adReK_${k}"><input type="checkbox" id="adReK_${k}" data-act="adp:o_re_k:${k}"${this.f.leave.includes(k) ? " checked" : ""}><span>${esc(n)}</span></label>`).join("")}</fieldset>
      <label class="ad-tick" for="adReCount"><input type="checkbox" id="adReCount" data-act="adp:o_re_count"${this.f.count ? " checked" : ""}><span>${esc(t("adp_re_count"))}</span></label>
      <label class="sv-field" for="adReWo"><span>${esc(t("adp_re_without"))}</span><select id="adReWo" data-in="adp:o_re_wo">${AD_REST.without.choices.map((n) => `<option value="${n}"${n === this.f.without ? " selected" : ""}>${n ? esc(new Intl.NumberFormat(L.locale, { style: "percent" }).format(n / 100)) : esc(t("adp_re_none"))}</option>`).join("")}</select></label>`;
  }
  bookHtml(L: AdReLook, wrong: string): string {
    const { t, esc } = L, rows = adRightsBook(this.rights, this.h.today()), box = (id: string, word: string, k: string, v: string, hint: string, date = false): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><input class="text" id="${id}"${date ? ' type="date"' : ""} data-in="adp:o_re_${k}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    return `<h2>${esc(t("adp_re_book"))}</h2><p class="sv-note">${esc(t("adp_re_book_h"))}</p>${rows.length ? `<ul class="sv-rows">${rows.map((r) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(r.name)}</span><span class="sv-sub">${esc(t(ARE_KIND[r.kind]!))}${r.made_by ? ` · <bdi data-names="off">${esc(r.made_by)}</bdi>` : ""}</span>${r.until === null ? "" : `<span class="sv-sub">${esc(r.state === "over" ? t("adp_re_over") : t("adp_re_ends", { n: L.day(r.until) }))}</span>`}</span>${this.btn(L, `o_re_drop:${this.rights.findIndex((x) => x.name === r.name)}`, "adp_c_remove", r.name)}</li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_re_empty"))}</p>`}${wrong}
      ${box("adReName", "adp_files", "name", this.name, t("adp_x_bread"))}<label class="sv-field" for="adReKind"><span>${esc(t("adp_re_use"))}</span><select id="adReKind" data-in="adp:o_re_kind">${AD_REST.rights.kinds.map((k) => `<option value="${k}"${k === this.kind ? " selected" : ""}>${esc(t(ARE_KIND[k]!))}</option>`).join("")}</select></label>${box("adReMade", "adp_re_made", "made", this.made, "Ana")}${box("adReUntil", "adp_re_until", "until", this.until, "", true)}<p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_re_write">${esc(t("adp_save"))}</button></p>`;
  }
  /** Beside the team: a world without real platforms for somebody who learns, and the keys of a computer. */
  teamHtml(L: AdReLook, keyboard: boolean): string {
    const { t, esc } = L; return `<h2>${esc(t("adp_re_learn"))}</h2><label class="ad-tick" for="adReLearn"><input type="checkbox" id="adReLearn" data-act="adp:o_re_learn"${this.learning ? " checked" : ""}><span>${esc(t("adp_re_learn_h"))}</span></label>${keyboard ? `<h2>${esc(t("adp_re_keys"))}</h2><label class="ad-tick" for="adReKeys"><input type="checkbox" id="adReKeys" data-act="adp:o_re_keys"${this.keys ? " checked" : ""}><span>${esc(t("adp_re_keys_h"))}</span></label><ul class="sv-rows">${AD_REST.keys.map(([k, a]) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ARE_KEY[a]!))}</span></span><kbd>${esc(k.toUpperCase())}</kbd></li>`).join("")}</ul>` : ""}`;
  }
  key(k: string, typing: boolean, held: boolean): string { return this.keys ? adKeyFor(k, typing, held) : ""; }
  input(w: string, v: string): "redraw" | "typed" {
    const k = w.slice(5); if (k.startsWith("s_")) this.f.said[k.slice(2)] = v; else if (k === "lang") { if (v && this.h.languages().includes(v)) this.f.said[v] = ""; return "redraw"; } else if (k === "wo") this.f.without = Number(v); else if (k === "name") this.name = v; else if (k === "made") this.made = v; else if (k === "kind") this.kind = v; else if (k === "until") this.until = v; return "typed";
  }
  /** "" done, or the id of the box that misses something. */
  act(w: string, v: string): string {
    if (w === "o_re_off") delete this.f.said[v]; else if (w === "o_re_k") this.f.leave = this.f.leave.includes(v) ? this.f.leave.filter((x) => x !== v) : [...this.f.leave, v]; else if (w === "o_re_count") this.f.count = !this.f.count; else if (w === "o_re_keys") this.keys = !this.keys;
    else if (w === "o_re_drop") { this.rights.splice(Number(v), 1); this.h.log("adfile.right", { off: true }); }
    else if (w === "o_re_write") {
      const day = this.until ? areDay(this.until) : null, name = this.name.trim(); if (!name || this.rights.some((r) => r.name === name)) return "adReName"; if (this.until && day === null) return "adReUntil"; if (this.kind === "bought" && day === null && !this.made.trim()) return "adReMade";
      this.rights.push({ name, kind: this.kind, made_by: this.made.trim(), until: day }); this.h.log("adfile.right", { kind: this.kind, until: day }); this.name = this.made = this.until = ""; this.kind = "own";
    }
    return "";
  }
}
