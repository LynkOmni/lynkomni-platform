/** An idea's own page on the ideas board (lynkomni.com/feedback/{LOFBK}): its words, what happened to it with dates, comments, following
 *  it, and changing or deleting your own; and the picture a person may add to an idea, with every square they tap covered before it
 *  leaves the device. Rules only in ts/src/ideaslive.ts (catalog/ideas.v1.json); words fk_ in web/ideas; styles web/shell/ideas.css.
 *  The page is never indexed: it holds what people wrote. */
import { noticeHtml } from "./errorbox.js";
import type { IdeasHost } from "./ideasview.js";
import { ideaRow, ideaTitle } from "./ideasview.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { esc } from "./shell.js";

type IpT = (k: string, v?: Record<string, string | number>) => string;
export interface IdeaPageLook { t: IpT; icon: (id: string) => string; locale: string; serviceName: (s: string) => string; back: (label: string) => string; share: (name: string, url: string) => string; post?: (slug: string) => string }
export const IDEA_PATH = "/feedback";
/** The idea an address opens, or null when the address is not an idea's. */
export const ideaAt = (path: string): string | null => /^\/feedback\/(LOFBK-\d{4}-\d{4}-\d{4})$/.exec(path)?.[1] ?? null;

const IP_COLS = 6, IP_ROWS = 6, IP_SIDE = 1280, IP_MAX = 10_000_000;
/** The picture beside an idea. It is drawn again on the device, so its place and camera are gone, and covered squares are painted over for good. */
export class IdeaPicture {
  src = ""; ratio = "1 / 1"; bad = false; covered = new Set<number>(); private img: HTMLImageElement | null = null;
  constructor(private readonly draw: () => void) {}
  html(t: IpT): string {
    const why = this.bad ? noticeHtml(t, { level: "error", text: t("fk_pic_bad"), how: t("fk_pic_how"), cls: "fk-notice" }) : "";
    if (!this.src) return `<div class="fk-pic"><label class="fk-secondary" for="fkPic">${esc(t("fk_pic"))}</label><input class="fk-file" id="fkPic" type="file" accept="image/png,image/jpeg,image/webp" data-file="fk:pic"><p class="fk-note">${esc(t("fk_pic_note"))}</p>${why}</div>`;
    const squares = Array.from({ length: IP_COLS * IP_ROWS }, (_, n) => `<button type="button" aria-pressed="${this.covered.has(n)}" data-act="fk:cover:${n}" aria-label="${esc(t("fk_pic_square", { n: n + 1 }))}"></button>`).join("");
    return `<div class="fk-pic"><p class="fk-note" id="fkPicHow">${esc(t("fk_pic_cover"))}</p><div class="fk-shot" role="group" aria-describedby="fkPicHow">${pictureHtml(this.src, t("fk_pic"), this.ratio)}<div class="fk-squares">${squares}</div></div>${uploadHtml(t("fk_pic"), 0, "queued", t)}<p class="fk-note">${esc(t("fk_pic_note"))}</p><button type="button" class="fk-secondary" data-act="fk:nopic">${esc(t("fk_pic_off"))}</button></div>`;
  }
  file(f: Blob): void {
    this.bad = false;
    void f.slice(0, 12).arrayBuffer().then((b) => {
      const x = new Uint8Array(b), is = (at: number, ...w: number[]): boolean => w.every((v, i) => x[at + i] === v), ok = f.size <= IP_MAX && (is(0, 0x89, 0x50, 0x4e, 0x47) || is(0, 0xff, 0xd8, 0xff) || (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)));
      const no = (): void => { this.bad = true; this.draw(); }; if (!ok) { no(); return; }
      const r = new FileReader(); r.onerror = no;
      r.onload = () => { const img = new Image(); img.onerror = no; img.onload = () => { this.img = img; this.covered.clear(); this.ratio = `${img.naturalWidth} / ${img.naturalHeight}`; this.src = this.paint(false); this.draw(); }; img.src = String(r.result); };
      r.readAsDataURL(f);
    });
  }
  private paint(cover: boolean): string {
    const i = this.img; if (!i) return ""; const f = Math.max(1, Math.max(i.naturalWidth, i.naturalHeight) / IP_SIDE), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(i.naturalWidth / f)); c.height = Math.max(1, Math.round(i.naturalHeight / f));
    const g = c.getContext("2d"); if (!g) return ""; g.drawImage(i, 0, 0, c.width, c.height); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--text-primary").trim() || "currentColor";
    if (cover) for (const n of this.covered) { const x = Math.floor(((n % IP_COLS) * c.width) / IP_COLS), y = Math.floor((Math.floor(n / IP_COLS) * c.height) / IP_ROWS); g.fillRect(x, y, Math.ceil(c.width / IP_COLS) + 1, Math.ceil(c.height / IP_ROWS) + 1); }
    return c.toDataURL("image/webp", 0.85);
  }
  /** What leaves the device: null without a picture. */
  take(): string | null { const s = this.src ? this.paint(true) : ""; return s || null; }
  clear(): void { this.src = ""; this.img = null; this.covered.clear(); this.bad = false; }
  act(k: string, v: string): boolean {
    if (k === "nopic") { this.clear(); return true; }
    if (k === "cover") { const n = Number(v); if (this.covered.has(n)) this.covered.delete(n); else if (n >= 0 && n < IP_COLS * IP_ROWS) this.covered.add(n); return true; }
    return false;
  }
}

/** What the page remembers: the comment being written, the author's changes, and what was just said. */
export class IdeaPage {
  text = ""; edit: { title: string; text: string } | null = null; sure = false; said: { ok: boolean; key: string } | null = null;
  private at = "";
  constructor(private readonly h: IdeasHost) {}
  html(id: string, o: IdeaPageLook): string | null {
    if (id !== this.at) { this.at = id; this.leave(); }                 // another idea: nothing typed or said for the last one stays
    const { t, icon } = o, H = this.h, i = H.L.open(H.person, id); if (!i) return null;
    const day = (at: number): string => new Intl.DateTimeFormat(o.locale, { dateStyle: "medium", timeZone: "UTC" }).format(at), sample = H.samples.has(i.id), mine = i.author === H.person;
    const steps = i.notes.map((n) => `<li><strong>${esc(day(n.at))}</strong> <span class="fk-status st-${n.status}">${esc(t(`fk_status_${n.status}`))}</span>${n.note ? `<p>${esc(sample ? t("fk_note_sample") : n.note)}</p>` : ""}${n.status === "done" && n.version ? `<p>${esc(t("fk_note_done", { version: n.version }))}</p>` : ""}${n.post && o.post?.(n.post) ? `<p>${o.post(n.post)}</p>` : ""}${n.reason ? `<p>${esc(t("fk_reason", { reason: n.reason }))}</p>` : ""}</li>`).join("");
    const talk = H.L.comments(H.person, i.id).map((c) => `<li><p dir="auto">${esc(c.text)}</p><span class="fk-meta"><span>${esc(c.staff ? "LynkOmni" : c.by === H.person ? t("fk_c_me") : t("fk_c_customer"))}</span><span>${esc(day(c.at))}</span>${c.state === "waiting" ? `<span class="fk-sample">${esc(t("fk_c_waits"))}</span>` : ""}</span></li>`).join("");
    const box = (idn: string, name: string, label: string, hint: string, v: string, long: boolean): string => long ? `<label class="field fk-field" for="${idn}"><span>${esc(label)}</span><textarea id="${idn}" data-in="${name}" rows="3" placeholder="${esc(hint)}" data-draft>${esc(v)}</textarea></label>` : `<label class="field fk-field" for="${idn}"><span>${esc(label)}</span><input type="text" id="${idn}" data-in="${name}" value="${esc(v)}" placeholder="${esc(hint)}" autocomplete="off"></label>`;
    const say = this.said ? noticeHtml(t, this.said.ok ? { level: "success", text: t(this.said.key), cls: "fk-notice" } : { level: "error", text: t(this.said.key), fix: { label: t(this.edit ? "fk_title" : "fk_comment"), focus: this.edit ? "fkETitle" : "fkC" }, cls: "fk-notice" }) : "";
    const own = !mine ? "" : this.edit ? `<section class="fk-own">${box("fkETitle", "fp:title", t("fk_title"), t("fk_title_hint"), this.edit.title, false)}${box("fkEText", "fp:etext", t("fk_text"), t("fk_text_hint"), this.edit.text, true)}<div class="fk-actions"><button type="button" class="fk-primary" data-act="fp:save">${esc(t("bd_save"))}</button><button type="button" class="fk-secondary" data-act="fp:stop">${esc(t("fk_not_now"))}</button></div></section>`
      : `<div class="fk-actions">${i.status === "under_review" ? `<button type="button" class="fk-secondary" data-act="fp:edit">${esc(t("fk_edit"))}</button>` : ""}<button type="button" class="fk-secondary" data-act="fp:${this.sure ? "gone" : "sure"}">${esc(t(this.sure ? "fk_sure_delete" : "fk_delete"))}</button></div>`;
    return `<div class="fk-idpage"><p>${o.back(t("fk_to_board"))}</p><h1 class="fk-h1" dir="auto">${esc(ideaTitle(H, i, t))}</h1>${i.text ? `<p class="fk-words" dir="auto">${esc(i.text)}</p>` : ""}<ul class="fk-list">${ideaRow(H, i, t, icon, o.serviceName, false, false)}</ul>${say}${own}
      <div class="fk-two"><section aria-labelledby="fkTalk"><h2 id="fkTalk">${esc(t("fk_comments"))}</h2>${talk ? `<ul class="fk-talk" data-order="fixed" data-why="time_size">${talk}</ul>` : `<p class="fk-note">${esc(t("fk_c_none"))}</p>`}${box("fkC", "fp:text", t("fk_comment"), t("fk_comment_hint"), this.text, true)}<p class="fk-note">${esc(t("fk_c_rule"))}</p><button type="button" class="fk-primary" data-act="fp:say">${esc(t("fk_send"))}</button></section>
      <section aria-labelledby="fkPast"><h2 id="fkPast">${esc(t("fk_history"))}</h2><ol class="fk-past" data-order="fixed" data-why="steps">${steps}</ol>${o.share(t("fk_share"), `https://lynkomni.com${IDEA_PATH}/${i.id}`)}</section></div></div>`;
  }
  /** fp:<what>. "gone" when the idea was deleted and the board is the place to be; false when the act is not this page's. */
  act(id: string, a: string, at: number): boolean | "gone" {
    if (!a.startsWith("fp:")) return false; const H = this.h, k = a.slice(3), i = H.L.open(H.person, id); this.said = null; if (!i) return true;
    if (k === "say") { const r = H.L.comment(H.person, i.id, this.text, at); this.said = r.ok ? { ok: true, key: "fk_c_sent" } : { ok: false, key: `fk_${r.error}` }; if (r.ok) this.text = ""; }
    else if (k === "edit") this.edit = { title: i.title, text: i.text };
    else if (k === "stop") this.edit = null;
    else if (k === "save" && this.edit) { if (!this.edit.title.trim()) this.said = { ok: false, key: "fk_need_title" }; else { const r = H.L.edit(H.person, i.id, this.edit.title, this.edit.text); this.said = r.ok ? { ok: true, key: "fk_changed" } : { ok: false, key: `fk_${r.error}` }; if (r.ok) this.edit = null; } }
    else if (k === "sure") this.sure = true;
    else if (k === "gone") { H.L.remove(H.person, i.id); this.sure = false; return "gone"; }
    return true;
  }
  input(name: string, v: string): boolean { if (name === "fp:text") this.text = v.slice(0, 1000); else if (name === "fp:title" && this.edit) this.edit.title = v.slice(0, 120); else if (name === "fp:etext" && this.edit) this.edit.text = v.slice(0, 2000); else return false; return true; }
  leave(): void { this.text = ""; this.edit = null; this.sure = false; this.said = null; }
}
