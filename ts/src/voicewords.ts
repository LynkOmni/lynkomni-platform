/** A voice message shown as words (services/voice_words.py decides who gets them and keeps them; this part only draws). Under a voice message in any
 *  chat: ask for the words, read them with the figures to hear again and a translation beside them, and for the speaker alone, put them right.
 *  No DOM: vwHtml() returns a string, the host binds data-act (prefix vw:) and data-in (vw:text:<message>). Words: web/rian (rn_vw_), only on pages
 *  that import this part. */
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

export type VwAnswer = { ok: true; text: string; look: readonly (readonly [number, number])[]; state: "written" | "corrected"; lang: string; translated: { lang: string; text: string } | null } | { ok: false; why: string };
export interface VwHost { t: T; icon: Icon; ask: (message: string) => Promise<VwAnswer>; correct: (message: string, text: string) => Promise<boolean>; change: () => void }

export class VoiceWords {
  private readonly open = new Map<string, VwAnswer | "work">(); private fixing = ""; private typed = "";
  constructor(private readonly h: VwHost) {}
  act(a: string): boolean {
    const [, k, id = ""] = /^vw:(show|hide|fix|save|back):(.+)$/s.exec(a) ?? []; if (!k) return false; const had = this.open.get(id);
    if (k === "show") void this.load(id); else if (k === "hide") { this.open.delete(id); if (this.fixing === id) this.fixing = ""; }
    else if (k === "fix" && had && had !== "work" && had.ok) { this.fixing = id; this.typed = had.text; }
    else if (k === "back") this.fixing = "";
    else if (k === "save" && this.fixing === id && this.typed.trim()) void this.h.correct(id, this.typed.trim()).then((ok) => { if (ok) { this.fixing = ""; void this.load(id); } });
    this.h.change(); return true;
  }
  /** Typing never redraws the box being typed in. */
  input(name: string, value: string): boolean { if (!name.startsWith("vw:text:")) return false; this.typed = value; return true; }
  private async load(id: string): Promise<void> {
    if (this.open.get(id) === "work") return; this.open.set(id, "work"); this.h.change();
    const r = await this.h.ask(id).catch((): VwAnswer => ({ ok: false, why: "machine" })); if (this.open.get(id) === "work") { this.open.set(id, r); this.h.change(); }
  }
  private b(act: string, word: string): string { return `<button type="button" class="vw-b" data-act="vw:${esc(act)}">${esc(this.h.t(word))}</button>`; }
  /** mine: the reader is the one who spoke. */
  html(id: string, mine: boolean): string {
    const t = this.h.t, r = this.open.get(id); if (!r) return `<div class="vw">${this.b(`show:${id}`, "rn_vw_show")}</div>`;
    if (r === "work") return `<div class="vw"><p class="vw-note" role="status">${esc(t("rn_vw_work"))}</p></div>`;
    if (!r.ok) return `<div class="vw"><p class="vw-note" role="status">${esc(t(r.why === "language" || r.why === "no_reader" ? "rn_vw_lang" : "rn_vw_none"))}</p>${this.b(`hide:${id}`, "rn_vw_hide")}</div>`;
    if (this.fixing === id) return `<div class="vw"><label class="vw-note" for="vw-text">${esc(t("rn_vw_fix"))}</label><textarea id="vw-text" data-in="vw:text:${esc(id)}" data-draft="vw-${esc(id)}" rows="3" placeholder="${esc(r.text)}">${esc(this.typed)}</textarea><div class="vw-row">${this.b(`save:${id}`, "rn_vw_save")}${this.b(`back:${id}`, "rn_back")}</div></div>`;
    const figures = r.look.map(([a, b]) => Array.from(r.text).slice(a, b).join(""));
    return `<div class="vw"><blockquote class="vw-text" lang="${esc(r.lang)}" dir="auto">${esc(r.text)}</blockquote>${r.translated ? `<p class="vw-text" lang="${esc(r.translated.lang)}" dir="auto">${esc(r.translated.text)}</p>` : ""}<p class="vw-note">${esc(t(r.state === "corrected" ? "rn_vw_fixed" : "rn_vw_by"))}${figures.length ? ` ${esc(t("rn_vw_figures", { list: figures.join(" · ") }))}` : ""}</p><div class="vw-row">${mine ? this.b(`fix:${id}`, "rn_vw_fix") : ""}${this.b(`hide:${id}`, "rn_vw_hide")}</div></div>`;
  }
}
