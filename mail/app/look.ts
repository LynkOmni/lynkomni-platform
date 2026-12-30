/** How the words of an email look while they are written: letters, size, colours, lists, sides, links, tables and pictures. The browser's own
 * editor does it, so undo and every keyboard keep working; what comes out is cleaned again on the server. */
import { esc } from "./app.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
/** Letters every device has, so the reader sees what the writer saw. */
export const LETTERS = ["Arial, Helvetica, sans-serif", "Georgia, serif", "Tahoma, Geneva, sans-serif", "Times New Roman, Times, serif", "Trebuchet MS, sans-serif", "Verdana, Geneva, sans-serif", "Courier New, monospace"];
/** Colours for the words of an email. They travel to other people's mail apps, so they are fixed, dark enough on white paper and light enough at night. */
const INKS: [string, Word][] = [["#c23b22", "co_red"], ["#b35c00", "co_orange"], ["#2e7d32", "co_green"], ["#00797a", "co_teal"], ["#2f6fd6", "co_blue"], ["#9040c0", "co_violet"], ["#757575", "co_grey"]], MARKS: [string, Word][] = [["#fff2a8", "co_yellow"], ["#c9f2c7", "co_green"], ["#cfe4ff", "co_blue"], ["#ffd6d6", "co_red"]], SIZES: [string, Word][] = [["2", "sz_small"], ["3", "sz_normal"], ["5", "sz_large"], ["6", "sz_huge"]];
/** An address of a page as people type it: "name.com" gets its https. Mail and phone links and {details} stay as they are. */
export const web = (s: string): string => { const t = s.trim(); return !t || /^(https?:|mailto:|tel:)/i.test(t) || t.includes("{") ? t : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? `mailto:${t}` : /^\+?[\d\s()-]{6,}$/.test(t) ? `tel:${t.replace(/[^\d+]/g, "")}` : `https://${t}`; };

export class Words {
  /** Where the cursor stood, kept while a menu is open over it. */
  private at: Range | null = null; private area: HTMLElement | null = null;
  on(area: HTMLElement | null): boolean { return !!area && area === this.area; }
  hold(area: HTMLElement | null): void { this.area = area; const s = document.getSelection(); this.at = area && s?.rangeCount && area.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; }
  /** The window around the words is drawn again: the cursor kept for a menu stays where it was, or goes behind the words when they changed. */
  safe(): (now: (old: HTMLElement) => HTMLElement | null) => void {
    const r = this.at, a = this.area, p = r && [r.startContainer, r.startOffset, r.endContainer, r.endOffset] as const;
    return (now) => { if (!a || a !== this.area) return; const n = now(a); if (n !== a) { if (n) { this.area = n; this.at = null; } } else if (r && p) { r.setStart(p[0], p[1]); r.setEnd(p[2], p[3]); } };
  }
  private back(): boolean { if (!this.area?.isConnected) return false; this.area.focus(); const s = document.getSelection(); if (this.at && s && this.area.contains(this.at.startContainer)) { s.removeAllRanges(); s.addRange(this.at); } else if (s) { s.selectAllChildren(this.area); s.collapseToEnd(); } return true; }
  /** What the marked words say, for the link that is about to stand on them. */
  marked(): string { return this.at?.toString().trim().slice(0, 200) ?? ""; }
  do(what: string, value = ""): void { if (!this.back()) return; document.execCommand("styleWithCSS", false, "true"); document.execCommand(what, false, value); }
  put(html: string): void { this.do("insertHTML", html); }
  menu(t: T, i: (n: string) => string): string {
    const pick = (what: string, w: Word, all: [string, string][], first: Word): string => `<label class="choice"><span>${t(w)}</span><select data-words="${what}" data-order="fixed" data-why="time_size"><option value="">${t(first)}</option>${all.map(([v, l]) => `<option value="${esc(v)}">${l}</option>`).join("")}</select></label>`, dots = (what: string, w: Word, l: [string, Word][], none: Word): string => `<div class="inks" role="group" aria-label="${t(w)}"><b>${t(w)}</b><span>${l.map(([c, n]) => `<button type="button" class="ib" data-act="words" data-v="${what}:${c}" aria-label="${t(n)}" title="${t(n)}"><i style="background:${c}"></i></button>`).join("")}<button type="button" class="ib" data-act="words" data-v="${what}:" aria-label="${t(none)}" title="${t(none)}">${i("close")}</button></span></div>`, b = (v: string, icon: string, w: Word): string => `<button type="button" class="ib" data-act="words" data-v="${v}" aria-label="${t(w)}" title="${t(w)}">${i(icon)}</button>`;
    return `<div class="menu looks2" role="dialog" aria-label="${t("wl_title")}"><h2>${t("wl_title")}</h2><div class="pairs">${pick("fontName", "sh_font", LETTERS.map((f) => [f, f.split(",")[0]!]), "wl_same")}${pick("fontSize", "pc_size", SIZES.map(([v, w]) => [v, t(w)]), "wl_same")}</div>${dots("foreColor", "tl_colour", INKS, "wl_plain_ink")}${dots("hiliteColor", "wl_marker", MARKS, "wl_no_marker")}<div class="many2">${b("insertUnorderedList:", "list", "list")}${b("insertOrderedList:", "numbers", "wl_numbers")}${b("justifyLeft:", "left", "wl_left")}${b("justifyCenter:", "middle", "wl_middle")}${b("justifyRight:", "right", "wl_right")}</div><div class="wide2"><button type="button" class="btn" data-act="link_new">${i("link")}<span>${t("wl_link")}</span></button><label class="btn">${i("image")}<span>${t("wl_picture")}</span><input type="file" class="off" accept="image/png,image/jpeg,image/gif,image/webp" data-act="inpicture"></label><button type="button" class="btn" data-act="table_new">${i("table")}<span>${t("wl_table")}</span></button><button type="button" class="btn" data-act="words" data-v="removeFormat:">${i("clear")}<span>${t("wl_clear")}</span></button></div></div>`;
  }
  linkForm(t: T): string { return `<div class="menu sheet" role="dialog" aria-label="${t("wl_link")}"><h2>${t("wl_link")}</h2><div class="grid"><label for="ln_text">${t("wl_words")}</label><input id="ln_text" value="${esc(this.marked())}" placeholder="${t("wl_words_hint")}"><label for="ln_to">${t("pc_link")}</label><input id="ln_to" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="${t("hint_web")}" ${this.marked() ? "data-first" : ""}></div><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-act="link_go">${t("sx_add")}</button></div></div>`; }
  tableForm(t: T): string { const n = (id: string, w: Word, most: number, now: number): string => `<label for="${id}">${t(w)}</label><select id="${id}" data-order="fixed" data-why="time_size">${Array.from({ length: most }, (_x, k) => `<option ${k + 1 === now ? "selected" : ""}>${k + 1}</option>`).join("")}</select>`; return `<div class="menu sheet" role="dialog" aria-label="${t("wl_table")}"><h2>${t("wl_table")}</h2><div class="grid">${n("tb_rows", "wl_rows", 12, 3)}${n("tb_cols", "wl_cols", 6, 3)}</div><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-act="table_go">${t("sx_add")}</button></div></div>`; }
  link(text: string, to: string): boolean { const url = web(to); if (!/^(https?:\/\/[^\s.]+\.\S+|mailto:\S+@\S+|tel:\+?\d+)$/i.test(url)) return false; try { new URL(url); } catch { return false; } this.put(`<a href="${esc(url)}">${esc(text.trim() || to.trim())}</a>&nbsp;`); return true; }
  table(rows: number, cols: number): void { this.put(`<table style="border-collapse:collapse;width:100%"><tbody>${`<tr>${`<td style="border:1px solid #bbbbbb;padding:6px 8px;vertical-align:top"><br></td>`.repeat(cols)}</tr>`.repeat(rows)}</tbody></table><p><br></p>`); }
}

/** A photo from a phone is far larger than any reader needs: it is made smaller before it stands in the words. Anything that can't be is left as it is. */
export async function smaller(f: File, most = 1600): Promise<File> {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || typeof createImageBitmap !== "function") return f;
  try {
    const b = await createImageBitmap(f), k = Math.min(1, most / Math.max(b.width, b.height)); if (k === 1 && f.size < 700_000) return f; const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
    const type = f.type === "image/jpeg" ? "image/jpeg" : "image/png", o = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.86)); return o && o.size < f.size ? new File([o], f.name.replace(/\.\w+$/, type === "image/png" ? ".png" : ".jpg"), { type }) : f;
  } catch { return f; }
}
export const asData = (f: File): Promise<string> => new Promise((r) => { const x = new FileReader(); x.onload = () => r(String(x.result)); x.onerror = () => r(""); x.readAsDataURL(f); });
