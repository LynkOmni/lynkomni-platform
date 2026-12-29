/** The shop's side of an item's own page (rules: ts/src/marketpage.ts; the cloud: services/market_page.py): its details, words
 *  LynkAssist drafts only from them, its pictures, a longer page in parts, and two versions that take turns. Words: web/market (mkp_). */
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { MPG, mpgCompare, mpgDraft, mpgMissing, mpgProblems, mpgVersionProblem, type MpgCount, type MpgDetails, type MpgPart, type MpgVersion } from "./marketpage.js";
import { MPV_WORD } from "./marketpageview.js";
import { pfFix, pfRead, type PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

export interface MpdPic { id: string; src: string; print: string; /** The file it came from, while the cloud looks at it. */ name?: string }
export interface MpdPage { details: MpgDetails; parts: MpgPart[]; pictures: MpdPic[]; test: { v: MpgVersion; a: MpgCount; b: MpgCount } | null }
export type MpdAsk = { what: "page"; id: string; details: MpgDetails; parts: MpgPart[] } | { what: "page_words"; id: string; text: string } | { what: "page_pics"; id: string; pictures: MpdPic[] } | { what: "page_try"; id: string; v: MpgVersion } | { what: "page_keep"; id: string; use: "a" | "b" };
export interface MpdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, d?: number) => string; lang: string; online: boolean }
interface MpdItem { id: string; name: string; text: string; category: string }
const MPD_MOST = 10;                                                     // pictures of one item (catalog/branding.v1.json product_photo)
export const mpdEmpty = (): MpdPage => ({ details: {}, parts: [], pictures: [], test: null });

export class PageDesk {
  told: string | null = null; private d: MpgDetails = {}; private parts: MpgPart[] = []; private tried = false; private words = ""; private asked = false; private why: PfRead | null = null; private what = "name"; private other = ""; private pic = ""; private tryBad = false;
  constructor(private readonly x: MpdItem, private readonly p: MpdPage) { this.d = { ...p.details }; this.parts = p.parts.map((y) => ({ ...y })); }
  private ids(): string[] { return this.p.pictures.map((y) => y.id); }
  private src(id: string | null): string { return this.p.pictures.find((y) => y.id === id)?.src ?? ""; }

  html(o: MpdLook): string {
    const { t, esc } = o, off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, bad = this.tried ? mpgProblems(this.d, this.parts, this.ids()) : [], x = this.x;
    const btn = (act: string, word: string, cls = "ghost", more = ""): string => `<button type="button" class="${cls} inline" data-act="ms:i:p:${act}"${more}>${esc(t(word))}</button>`;
    const say = (where: string, field: string, longest: number): string => bad.filter(([w]) => w === where).map(([, y]) => noticeHtml(t, { level: "error", text: y === "long" ? t("mkd_i_e_text", { n: o.num(longest) }) : t(y === "contact" ? "mkp_e_contact" : "mkp_e_empty"), field, how: t("fd_type_again") })).join("");
    const list = (ks: readonly string[]): string => new Intl.ListFormat(o.lang, { type: "conjunction" }).format(ks.map((k) => t(MPV_WORD[k as keyof typeof MPV_WORD]))), lacks = mpgMissing(x.category, this.d);
    const facts = MPG.details.map((k) => `<label class="ms-field" for="mpd_${k}"><span>${esc(t(MPV_WORD[k]))}</span><input class="text" id="mpd_${k}" type="text" autocomplete="off" dir="auto" data-in="ms:i:p:d:${k}" maxlength="${MPG.longest_detail}" value="${esc(this.d[k] ?? "")}" placeholder="–"></label>${say(k, `mpd_${k}`, MPG.longest_detail)}`).join("");
    const draft = this.words ? `<div class="mpd-draft" role="status"><p><strong>${esc(t("mkp_sug"))}</strong></p><p class="mpd-words" dir="auto">${esc(this.words)}</p><p class="sub">${esc(t("mkp_draft_note"))}</p><div class="ms-acts">${btn("words", "mkp_use_words", "primary", ` data-send${off}`)}${btn("nowords", "nv_back")}</div></div>` : `<div class="ms-acts">${btn("draft", "mkp_draft")}</div>${this.asked ? noticeHtml(t, { level: "info", text: t("mkp_draft_need") }) : ""}`;
    const pics = this.p.pictures.map((y, i) => `<li>${pictureHtml(y.src, t("mko_pic", { n: o.num(i + 1) }), "1 / 1")}${y.name ? uploadHtml(y.name, 100, "accepted", t) : ""}<div class="ms-acts">${i ? btn(`first:${y.id}`, "mkp_first", "ghost", `${off} aria-label="${esc(`${t("mkp_first")}: ${t("mko_pic", { n: o.num(i + 1) })}`)}"`) : ""}${btn(`drop:${y.id}`, "mk_remove", "ghost", `${off} aria-label="${esc(`${t("mk_remove")}: ${t("mko_pic", { n: o.num(i + 1) })}`)}"`)}</div></li>`).join("");
    const refused = this.why ? `${this.why.src ? markedPictureHtml(t, this.why.src, this.why.problems) : ""}${pictureProblemsHtml(t, this.why.problems, "ms:i:p:pic", "mpdPic")}` : "";
    const add = this.p.pictures.length < MPD_MOST ? `${pictureRulesHtml(t, "product_photo")}<div class="bd-acts"><input class="bd-file" id="mpdPic" type="file" accept="image/png,image/jpeg,image/webp" data-file="ms:page"><label class="ghost inline bd-upload" for="mpdPic">${esc(t("bd_add"))}</label></div>` : "";
    const part = (y: MpgPart, n: number): string => `<fieldset class="ms-choose mpd-part"><legend>${esc(t("mkp_part", { n: o.num(n + 1) }))}</legend><label class="ms-field" for="mpdH${n}"><span>${esc(t("mkp_head"))}</span><input class="text" id="mpdH${n}" type="text" autocomplete="off" dir="auto" data-in="ms:i:p:h:${n}" maxlength="${MPG.longest_head}" value="${esc(y.head)}" placeholder="${esc(t("mkp_use"))}"></label>
      <label class="ms-field" for="mpdT${n}"><span>${esc(t("mkd_i_words"))}</span><textarea class="text" id="mpdT${n}" rows="3" dir="auto" data-draft data-in="ms:i:p:t:${n}" maxlength="${MPG.longest_part}" placeholder="${esc(t("mk_tell_hint"))}">${esc(y.text)}</textarea></label>
      ${this.p.pictures.length ? `<div class="mpd-pick" role="radiogroup" aria-label="${esc(t("mkp_pics"))}" data-order="fixed" data-why="time_size">${[null, ...this.ids()].map((id, i) => `<label><input type="radio" name="mpdP${n}" data-act="toggle:ms:i:p:pick:${n}:${id ?? ""}"${y.picture === id ? " checked" : ""}><span>${esc(id ? t("mko_pic", { n: o.num(i) }) : t("mkd_pb_no_picture"))}</span></label>`).join("")}</div>` : ""}${say(`part:${n}`, `mpdH${n}`, MPG.longest_part)}<div class="ms-acts">${btn(`cut:${n}`, "mk_remove", "ghost", ` aria-label="${esc(`${t("mk_remove")}: ${t("mkp_part", { n: o.num(n + 1) })}`)}"`)}</div></fieldset>`;
    return `${this.told ? noticeHtml(t, { level: "success", text: t(this.told) }) : ""}<section class="card" data-form><h2 data-names="off">${esc(x.name)}</h2><p>${esc(t("mkp_note"))}</p>${lacks.length ? `<p class="mpd-lacks">${esc(t("mkp_asked", { list: list(lacks) }))}</p>` : ""}${facts}${draft}</section>
      <section class="card"><h2>${esc(t("mkp_pics"))}</h2>${pics ? `<ul class="mpd-pics" data-order="fixed" data-why="time_size">${pics}</ul>` : ""}${refused}${add}</section>
      <section class="card" data-form><h2>${esc(t("mkp_page"))}</h2>${this.parts.map(part).join("")}<div class="ms-acts">${this.parts.length < MPG.most_parts ? btn("add", "mkp_add") : ""}</div></section>
      <div class="ms-acts">${btn("save", "mkd_o_save", "primary", ` data-send${off}`)}<button type="button" class="ghost inline" data-act="ms:i:close">${esc(t("nv_back"))}</button></div>${this.two(o, off, btn)}`;
  }
  /** Two versions: only totals, the better one only when it is clear, and the shop decides. */
  private two(o: MpdLook, off: string, btn: (a: string, w: string, c?: string, m?: string) => string): string {
    const { t, esc } = o, T = this.p.test, head = `<section class="card" data-form><h2>${esc(t("mkp_two"))}</h2><p>${esc(t("mkp_two_note"))}</p>`;
    if (T) {
      const r = mpgCompare(T.a, T.b), one = (k: "a" | "b", c: MpgCount, what: string): string => `<li><h3>${esc(t(k === "a" ? "mkp_two_now" : "mkp_two_other"))}</h3><p dir="auto">${what}</p>${r.enough ? `<p class="sub">${esc(t("mkp_two_count", { n: o.num(c.seen), m: o.num(c.orders) }))}</p>` : ""}${r.better === k ? `<p><strong>${esc(t("mkp_two_better"))}</strong></p>` : ""}<div class="ms-acts">${btn(`keep:${k}`, "mkp_two_keep", r.better === k ? "primary" : "ghost", off)}</div></li>`;
      const show = (id: string | undefined): string => (this.src(id ?? null) ? pictureHtml(this.src(id ?? null), this.x.name, "1 / 1") : ""), a = T.v.what === "name" ? esc(this.x.name) : show(this.ids()[0]), b = T.v.what === "name" ? esc(T.v.name ?? "") : show(T.v.picture);
      return `${head}${r.enough ? (r.better ? "" : noticeHtml(t, { level: "info", text: t("mkp_two_same") })) : noticeHtml(t, { level: "info", text: t("mkp_two_few", { n: o.num(MPG.versions.visits_least) }) })}<ul class="mpd-two" data-order="fixed" data-why="steps">${one("a", T.a, a)}${one("b", T.b, b)}</ul><p class="sub">${esc(t("mkp_two_end", { n: o.num(MPG.versions.days_most) }))}</p></section>`;
    }
    const radio = (v: string, w: string): string => `<label><input type="radio" name="mpdWhat" data-act="toggle:ms:i:p:what:${v}"${this.what === v ? " checked" : ""}><span>${esc(t(w))}</span></label>`, many = this.p.pictures.length > 1;
    return `${head}${many ? `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mkp_two_other"))}</legend>${radio("name", "mkp_two_name")}${radio("picture", "mkp_two_pic")}</fieldset>` : ""}
      ${this.what === "name" || !many ? `<label class="ms-field" for="mpdName"><span>${esc(t("mkp_two_name"))}</span><input class="text" id="mpdName" type="text" autocomplete="off" dir="auto" data-in="ms:i:p:name" maxlength="${MARKET.items.longest_name}" value="${esc(this.other)}" placeholder="${esc(t("p_rice"))}"></label>${this.tryBad ? noticeHtml(t, { level: "error", text: t("mkd_i_e_name", { n: o.num(MARKET.items.longest_name) }), field: "mpdName", how: t("fd_type_again") }) : ""}`
        : `<div class="mpd-pick" role="radiogroup" aria-label="${esc(t("mkp_two_pic"))}" data-order="fixed" data-why="time_size">${this.ids().slice(1).map((id, i) => `<label><input type="radio" name="mpdOther" data-act="toggle:ms:i:p:other:${esc(id)}"${this.pic === id ? " checked" : ""}><span>${esc(t("mko_pic", { n: o.num(i + 2) }))}</span></label>`).join("")}</div>${this.tryBad ? noticeHtml(t, { level: "error", text: t("mkd_choose"), how: t("mkd_choose") }) : ""}`}
      <div class="ms-acts">${btn("try", "mkp_start", "ghost", ` data-send${off}`)}</div></section>`;
  }
  /** Typed and kept; the page is not drawn again. */
  input(k: string, v: string): boolean {
    this.told = null; const [a = "", b = ""] = k.split(":"), p = this.parts[Number(b)];
    if (a === "d") this.d[b] = v; else if (a === "name") this.other = v; else if (a === "h" && p) p.head = v; else if (a === "t" && p) p.text = v; return false;
  }
  file(f: File, draw: () => void): void { pfRead("product_photo", f, f.name, this.p.pictures.map((y) => y.print).filter(Boolean), (r) => this.took(r, draw)); }
  /** A picture that passes every rule waits for the cloud's own look; a refused one says every reason and its fix. */
  onPics: (p: MpdPic[]) => void = () => {};
  private took(r: PfRead, draw: () => void): void { this.why = r.problems.length ? r : null; if (!r.problems.length) this.onPics([...this.p.pictures, { id: `pic-${crypto.randomUUID()}`, src: r.src, print: r.print, name: r.name }]); draw(); }
  act(rest: string, o: MpdLook, draw: () => void): MpdAsk | null {
    const [what = "", id = "", more = ""] = rest.split(":"), at = Number(id), x = this.x; this.told = null;
    switch (what) {
      case "draft": { this.asked = false; this.words = mpgDraft(x.name, this.d, Object.fromEntries(MPG.details.map((k) => [k, o.t(MPV_WORD[k])]))).text; if (!this.words) this.asked = true; return null; }
      case "nowords": this.words = ""; return null;
      case "words": { const text = this.words; if (!o.online || !text) return null; this.words = ""; return { what: "page_words", id: x.id, text }; }
      case "pic": if (this.why) { if (id === "ask") { const w = this.why; this.why = null; this.onPics([...this.p.pictures, { id: `pic-${crypto.randomUUID()}`, src: w.src, print: w.print, name: w.name }]); } else pfFix("product_photo", id, this.why, this.p.pictures.map((y) => y.print).filter(Boolean), (r) => this.took(r, draw)); } return null;
      case "first": return o.online ? { what: "page_pics", id: x.id, pictures: [...this.p.pictures.filter((y) => y.id === id), ...this.p.pictures.filter((y) => y.id !== id)] } : null;
      case "drop": for (const p of this.parts) if (p.picture === id) p.picture = null; return o.online ? { what: "page_pics", id: x.id, pictures: this.p.pictures.filter((y) => y.id !== id) } : null;
      case "add": if (this.parts.length < MPG.most_parts) this.parts.push({ head: "", text: "", picture: null }); return null;
      case "cut": this.parts.splice(at, 1); return null;
      case "pick": { const p = this.parts[at]; if (p) p.picture = more || null; return null; }
      case "save": this.tried = true; return !o.online || mpgProblems(this.d, this.parts, this.ids()).length ? null : { what: "page", id: x.id, details: Object.fromEntries(MPG.details.filter((k) => (this.d[k] ?? "").trim()).map((k) => [k, this.d[k]!.trim()])), parts: this.parts.map((p) => ({ head: p.head.trim(), text: p.text.trim(), picture: p.picture })) };
      case "what": this.what = id; this.tryBad = false; return null;
      case "other": this.pic = id; return null;
      case "try": { const v: MpgVersion = this.what === "picture" && this.p.pictures.length > 1 ? { what: "picture", picture: this.pic } : { what: "name", name: this.other.trim().split(/\s+/).join(" ") }; this.tryBad = mpgVersionProblem(v, x.name, this.ids()) !== null; return this.tryBad || !o.online ? null : { what: "page_try", id: x.id, v }; }
      case "keep": return o.online && this.p.test && (id === "a" || id === "b") ? { what: "page_keep", id: x.id, use: id } : null;
      default: return null;
    }
  }
}
