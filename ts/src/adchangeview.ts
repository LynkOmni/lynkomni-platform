/** Changing ads that run, one or many at once, the figures a business sees, its report by email and a picture of an ad before it runs (LynkAds, EVERY
 *  OPTION piece 2), on ts/src/adchange.ts. Drawn only here, inside Your ads. In real use services/ad_change.py does and keeps it all. Words adp_ch_. */
import { AD_CHANGE } from "./adchange.generated.js";
import { adAmountWrong, adFigures, adMailWrong, adMany, adSwap } from "./adchange.js";
import type { AdFigure } from "./adchange.js";
import { adFitWords } from "./adlayout.js";
import { AdStudio } from "./adstudio.js";
import type { StudioLook } from "./adstudio.js";

export interface AhLook extends StudioLook { money: (cents: number) => string }
export interface AhAd { id: string; name: string; text: string; words: Readonly<Record<string, readonly string[]>>; whole: number; spent: number }
export interface AhHost { cents: (v: string) => number; goods: ConstructorParameters<typeof AdStudio>[1]; team: () => readonly { id: string; name: string }[]; /** what stands in the way of these words for this ad, "" when nothing */ stops: (id: string, words: Record<string, string[]>) => string; log: (type: string, payload: Record<string, unknown>) => void }
export const AH_FIG: Readonly<Record<AdFigure, string>> = { spent: "adp_spent", results: "adp_o_results", each: "adp_r_each", seen: "adp_w_seen", clicks: "adp_clicks", rate: "adp_ch_rate", thousand: "adp_ch_thousand" };
/** The name of a figure in the reader's own digits. */
export const ahFig = (L: { t: (k: string, v?: Record<string, string | number>) => string; locale: string }, k: AdFigure): string => L.t(AH_FIG[k], { n: new Intl.NumberFormat(L.locale).format(1000) });
const AH_WAY: Readonly<Record<string, string>> = { up: "adp_ch_up", down: "adp_ch_down", add: "adp_ch_add", less: "adp_ch_less", set: "adp_ch_set" };
const AH_WHY: Readonly<Record<string, string>> = { least: "adp_ch_no_least", spent: "adp_c_spent", same: "adp_ch_no_same" };

export class AdChangePage {
  /** the running ad that is being changed, and what was typed */
  at = ""; text = ""; head = ""; last = ""; studio: AdStudio; again = false;
  tool: "" | "budget" | "words" = ""; way = "up"; n = "10"; find = ""; put = ""; seen = false;
  figs: AdFigure[] = adFigures([]); every = ""; people: string[] = []; mailed: { every: string; people: string[] } | null = null;
  constructor(private h: AhHost) { this.studio = this.fresh(); }
  private fresh(): AdStudio { return new AdStudio("places", this.h.goods, true); }
  private btn(L: AhLook, act: string, word: string, main = false, say = ""): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}"${say ? ` aria-label="${L.esc(`${L.t(word)}: ${say}`)}"` : ""}>${L.esc(L.t(word))}</button>`; }
  private field(L: AhLook, id: string, word: string, k: string, v: string, hint: string, more = ""): string { return `<label class="sv-field" for="${id}"><span>${L.esc(word)}</span><input class="text" id="${id}" data-in="adp:o_ch_${k}"${more} placeholder="${L.esc(hint)}" value="${L.esc(v)}" autocomplete="off"></label>`; }

  // ---- one running ad
  open(id: string, text: string, head: string, last: string): void { this.at = id; this.text = text; this.head = head; this.last = last; this.again = false; this.studio = this.fresh(); }
  oneHtml(L: AhLook, id: string, live: boolean, photo: boolean): string {
    const { t, esc } = L; if (!live) return ""; if (this.at !== id) return `<p class="sv-btns">${this.btn(L, "o_ch_open", "adp_ch_one")}</p>`;
    return `<section class="ad-edit" aria-label="${esc(t("adp_ch_one"))}"><h3>${esc(t("adp_ch_one"))}</h3><p class="sv-note">${esc(t("adp_ch_one_h"))}</p><label class="sv-field" for="adChText"><span>${esc(t("adp_words"))}</span><textarea id="adChText" rows="2" data-in="adp:o_ch_text" data-draft="adp:o_ch_text" placeholder="${esc(t("adp_x_bread"))}">${esc(this.text)}</textarea></label>${this.field(L, "adChHead", t("adp_o_head"), "head", this.head, t("adp_x_bread"))}
      <label class="sv-field" for="adChLast"><span>${esc(t("adp_last"))}</span><input class="text" type="date" id="adChLast" data-in="adp:o_ch_last" placeholder="" value="${esc(this.last)}" autocomplete="off"></label>
      ${photo ? `<label class="ad-tick" for="adChPhoto"><input type="checkbox" id="adChPhoto" data-act="adp:o_ch_photo"${this.again ? " checked" : ""}><span>${esc(t("adp_ch_photo"))}</span></label>${this.again ? this.studio.html(L) : ""}` : ""}<p class="sv-btns">${this.btn(L, "o_ch_send", "adp_ch_send", true)}${this.btn(L, "o_ch_close", "adp_ch_close")}</p></section>`;
  }

  // ---- many at once
  /** What every ticked ad becomes: [ad, before, after, why not]. */
  becomes(L: AhLook, ads: readonly AhAd[]): [string, string, string, string][] {
    if (this.tool === "budget") { const m = adMany(Object.fromEntries(ads.map((a) => [a.id, [a.whole, a.spent] as const])), this.way, this.amount()); return ads.map((a) => [a.id, L.money(a.whole), L.money(Math.max(0, m[a.id]![0])), m[a.id]![1] ? L.t(AH_WHY[m[a.id]![1]]!) : ""]); }
    return ads.flatMap((a): [string, string, string, string][] => { const w = adSwap(a.words, this.find, this.put); if (JSON.stringify(w) === JSON.stringify(a.words)) return []; const k = Object.keys(w).filter((x) => JSON.stringify(w[x]) !== JSON.stringify(a.words[x])).sort((x, y) => Number(y === "text") - Number(x === "text"))[0]!; return [[a.id, a.words[k]!.join(" / "), w[k]!.join(" / "), this.h.stops(a.id, w)]]; });
  }
  amount(): number { return this.way === "up" || this.way === "down" ? (/^\d{1,3}$/.test(this.n.trim()) ? Number(this.n) : 0) : this.h.cents(this.n); }
  manyHtml(L: AhLook, ads: readonly AhAd[]): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (!ads.length) return "";
    const top = `<p class="sv-btns">${this.btn(L, "o_ch_tool:budget", "adp_ch_budget")}${this.btn(L, "o_ch_tool:words", "adp_ch_words")}</p>`; if (!this.tool) return top;
    const pct = this.way === "up" || this.way === "down", rows = this.seen ? this.becomes(L, ads) : [], can = rows.filter((r) => !r[3]).length, name = (id: string): string => ads.find((a) => a.id === id)!.name;
    return `${top}<section class="ad-edit" aria-label="${esc(t(this.tool === "budget" ? "adp_ch_budget" : "adp_ch_words"))}">${this.tool === "budget" ? `<label class="sv-field" for="adChWay"><span>${esc(t("adp_ch_budget"))}</span><select id="adChWay" data-in="adp:o_ch_way">${Object.entries(AH_WAY).map(([k, w]) => `<option value="${k}"${k === this.way ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>${this.field(L, "adChN", `${t("adp_ch_much")} (${pct ? "%" : "$"})`, "n", this.n, pct ? num(10) : "50.00", ` inputmode="${pct ? "numeric" : "decimal"}"`)}` : `${this.field(L, "adChFind", t("adp_ch_find"), "find", this.find, t("adp_x_bread"), ` maxlength="${AD_CHANGE.swap.letters}"`)}${this.field(L, "adChPut", t("adp_ch_put"), "put", this.put, t("adp_x_beds"), ` maxlength="${AD_CHANGE.swap.letters}"`)}`}
      <p class="sv-btns">${this.btn(L, "o_ch_see", "adp_ch_see", !this.seen)}${this.btn(L, "o_ch_tool:", "adp_ch_close")}</p>
      ${this.seen ? (rows.length ? `<p><strong>${esc(t("adp_mo_will"))}</strong></p><ul class="sv-rows">${rows.map(([id, was, now, why]) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(name(id))}</span><span class="sv-sub"><bdi data-names="off">${esc(was)}</bdi> <span class="ad-to">→</span> <bdi data-names="off">${esc(now || "–")}</bdi></span>${why ? `<span class="sv-sub"><strong>${esc(t("adp_ch_not"))}</strong> ${esc(why)}</span>` : ""}</span></li>`).join("")}</ul>${can ? `<p class="sv-btns">${this.btn(L, "o_ch_go", "adp_mo_do", true)}</p>` : ""}` : `<p class="sv-note">${esc(t("adp_ch_none"))}</p>`) : ""}</section>`;
  }

  // ---- figures and the report by email
  figsHtml(L: AhLook): string {
    const { t, esc } = L, left = AD_CHANGE.figures.filter((k) => !this.figs.includes(k));
    return `<details class="ad-how"><summary>${esc(t("adp_ch_figs"))}</summary><ol class="sv-rows">${this.figs.map((k, i) => `<li><span class="sv-main"><span class="sv-nm">${esc(ahFig(L, k))}</span></span>${i ? this.btn(L, `o_ch_up:${k}`, "adp_ch_first", false, ahFig(L, k)) : ""}${this.figs.length > 1 ? this.btn(L, `o_ch_fig:${k}`, "adp_c_remove", false, ahFig(L, k)) : ""}</li>`).join("")}</ol>${left.length ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_ch_more"))}">${left.map((k) => `<button type="button" class="${L.btn.secondary}" data-act="adp:o_ch_fig:${k}">+ ${esc(ahFig(L, k))}</button>`).join("")}</div>` : ""}</details>`;
  }
  mailHtml(L: AhLook): string {
    const { t, esc } = L, m = this.mailed, team = this.h.team();
    return `<h3>${esc(t("adp_ch_mail"))}</h3><p class="sv-note">${esc(t("adp_ch_mail_h"))}</p>${m ? `<p><strong>${esc(t(m.every === "week" ? "adp_ch_week" : "adp_ch_month"))}</strong>: <bdi data-names="off">${esc(m.people.map((p) => team.find((x) => x.id === p)?.name ?? "").filter(Boolean).join(", "))}</bdi></p>` : ""}
      <label class="sv-field" for="adChEvery"><span>${esc(t("adp_ch_often"))}</span><select id="adChEvery" data-in="adp:o_ch_every"><option value="">${esc(t("adp_ch_never"))}</option>${AD_CHANGE.mail.every.map((k) => `<option value="${k}"${k === this.every ? " selected" : ""}>${esc(t(k === "week" ? "adp_ch_week" : "adp_ch_month"))}</option>`).join("")}</select></label>
      ${this.every ? `<fieldset class="ad-pickgoods" id="adChPeople" tabindex="-1"><legend>${esc(t("adp_c_team"))}</legend>${team.map((p) => `<label class="ad-tick" for="adChP_${esc(p.id)}"><input type="checkbox" id="adChP_${esc(p.id)}" data-act="adp:o_ch_person:${esc(p.id)}"${this.people.includes(p.id) ? " checked" : ""}><span dir="auto" data-names="off">${esc(p.name)}</span></label>`).join("")}</fieldset>` : ""}<p class="sv-btns">${this.btn(L, "o_ch_mail", "adp_save", false, t("adp_ch_mail"))}</p>`;
  }

  // ---- pressing and typing
  input(w: string, v: string): "redraw" | "typed" {
    const k = w.slice(5); if (k === "text") this.text = v; else if (k === "head") this.head = v; else if (k === "last") this.last = v; else if (k === "every") { this.every = v; return "redraw"; }
    else { if (k === "way") { const was = this.way === "up" || this.way === "down", now = v === "up" || v === "down"; this.way = v; if (was !== now) this.n = now ? "10" : ""; this.seen = false; return "redraw"; } if (k === "n") this.n = v; else if (k === "find") this.find = v; else if (k === "put") this.put = v; if (this.seen) { this.seen = false; return "redraw"; } }
    return "typed";
  }
  /** What is only of this page: "" done, [field, word, more] for something wrong, null when the host does it. */
  act(w: string, v: string, money: (n: number) => string): "" | "adp_ok_kept" | [string, string, Record<string, string | number>] | null {
    if (w === "o_ch_close") { this.at = ""; return ""; } if (w === "o_ch_photo") { this.again = !this.again; return ""; }
    if (w === "o_ch_tool") { this.tool = v === "budget" || v === "words" ? v : ""; this.seen = false; return ""; }
    if (w === "o_ch_see") {
      if (this.tool === "words" && !this.find.trim()) return ["adChFind", "adp_e_words", {}]; if (this.tool === "budget" && adAmountWrong(this.way, this.amount())) return ["adChN", this.way === "up" || this.way === "down" ? "adp_ch_e_pct" : "adp_e_least", this.way === "up" || this.way === "down" ? { n: this.way === "up" ? AD_CHANGE.many.up_most : AD_CHANGE.many.down_most } : { n: money(1) }];
      this.seen = true; return "";
    }
    const f = v as AdFigure; if (w === "o_ch_fig") { this.figs = this.figs.includes(f) ? this.figs.filter((x) => x !== f) : adFigures([...this.figs, f]); this.h.log("adchange.figures", { n: this.figs.length }); return ""; }
    if (w === "o_ch_up") { const i = this.figs.indexOf(f); if (i > 0) { const x = [...this.figs]; [x[i - 1], x[i]] = [x[i]!, x[i - 1]!]; this.figs = x; } return ""; }
    if (w === "o_ch_person") { this.people = this.people.includes(v) ? this.people.filter((x) => x !== v) : [...this.people, v]; return ""; }
    if (w === "o_ch_mail") {
      if (!this.every) { this.mailed = null; this.h.log("adchange.mail", { on: false }); return "adp_ok_kept"; } if (adMailWrong(this.every, this.people, this.h.team().map((p) => p.id)).length) return ["adChPeople", "adp_ch_e_nobody", {}];
      this.mailed = { every: this.every, people: [...this.people] }; this.h.log("adchange.mail", { on: true, every: this.every, people: this.people.length }); return "adp_ok_kept";
    }
    return null;
  }
}

/** One picture of the ad as people will see it, to show somebody before it runs: the photo, its label, words and button; no money, no days, nobody it is for. */
export interface AhPicture { label: string; shop: string; head: string; text: string; button: string; rtl: boolean; lang: string; font: string; colours: { back: string; text: string; soft: string; fill: string; on: string } }
export function adPreviewPaint(g: CanvasRenderingContext2D, w: number, h: number, p: AhPicture, pic: { img: CanvasImageSource; w: number; h: number } | null): string[] {
  const m = Math.round(w * 0.05), bad: string[] = [], x = p.rtl ? w - m : m, high = pic ? Math.min(Math.round((w * pic.h) / pic.w), Math.round(h * 0.6)) : 0; g.fillStyle = p.colours.back; g.fillRect(0, 0, w, h); g.direction = p.rtl ? "rtl" : "ltr"; g.textBaseline = "alphabetic"; g.textAlign = p.rtl ? "right" : "left";
  const put = (what: string, text: string, top: number, room: number, most: number, bold: boolean, colour: string): number => {
    if (!text.trim()) return 0; const f = adFitWords((s, px) => { g.font = `${bold ? 700 : 400} ${px}px ${p.font}`; return g.measureText(s).width; }, text, w - 2 * m, room, most, 14, p.lang); if (!f) { bad.push(what); return 0; }
    g.font = `${bold ? 700 : 400} ${f.px}px ${p.font}`; g.fillStyle = colour; f.lines.forEach((s, i) => g.fillText(s, x, top + f.px * (1 + 1.3 * i))); return f.px * 1.3 * f.lines.length;
  };
  let y = m; y += put("shop", `${p.shop}${p.shop ? " · " : ""}${p.label}`, y, h * 0.07, w * 0.035, false, p.colours.soft) + m * 0.4;
  if (pic) { const k = Math.min(pic.w / w, pic.h / high), sw = w * k, sh = high * k; g.drawImage(pic.img, (pic.w - sw) / 2, (pic.h - sh) / 2, sw, sh, 0, y, w, high); y += high + m * 0.6; }
  const foot = p.button ? Math.round(h * 0.09) : 0, room = h - y - m - foot; y += put("head", p.head === p.text ? "" : p.head, y, room * 0.45, w * 0.06, true, p.colours.text); put("text", p.text, y + m * 0.2, h - m - foot - y - m * 0.3, w * (pic ? 0.045 : 0.07), false, p.colours.text);
  if (p.button) { g.font = `700 ${Math.round(foot * 0.4)}px ${p.font}`; const bw = Math.min(w - 2 * m, g.measureText(p.button).width + foot), bx = p.rtl ? w - m - bw : m, by = h - m - foot * 0.85; g.fillStyle = p.colours.fill; g.fillRect(bx, by, bw, foot * 0.85); g.fillStyle = p.colours.on; g.textAlign = "center"; g.fillText(p.button, bx + bw / 2, by + foot * 0.56); }
  return bad;
}
