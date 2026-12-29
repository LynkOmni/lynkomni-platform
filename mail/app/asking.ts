/** Ask your inbox: a question typed in the search bar is answered from the person's own emails. The answer always stands beside the emails it comes from,
 * in their own words, so nobody has to believe it; and when the emails don't say, it says so. Nothing is asked before the person presses. */
import { esc } from "./app.js";
import type { Answer, Ask } from "./door.js";
import { skeletonHtml } from "../../ts/src/placeholder.js";
import type { Word } from "./words.js";
interface Place { id: string; box: string; at: number; mine: boolean; who: string; subject: string; quote: string; file: string }
interface Got { found: boolean; text: string; check: string[]; from: Place[] }
export interface AskHost { t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; ask: Ask | undefined; can(): boolean; /** Which mailboxes are asked: the one that is open, or all. */ boxes(): string[]; trouble(a: Answer): void; list(): void; open(at: string): void; when(at: number): string; check(l: string[]): string; sample(): string; used(): void }
const MOST = 500;
/** Something a person would ask, and not a word to look for or a search in Gmail's own signs. */
export const asksOf = (q: string): boolean => q.length <= MOST && !/(?:^|\s)-?(?:from|to|cc|subject|has|filename|label|in|is|before|after|older|newer|older_than|newer_than|larger|smaller|size):/i.test(q) && (/[?？؟;՞፧]\s*$/.test(q) && q.trim().length > 3 || (q.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 3 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]{5,}/u.test(q));

export class Asking {
  private had = new Map<string, Got | "busy">();
  constructor(private h: AskHost) {}
  private key(q: string): string { return `${this.h.boxes().join(" ")}\n${q}`; }
  /** An answer stands or is on its way, so an empty list below has nothing to say. */
  busy(q: string): boolean { return !!q && this.h.can() && this.had.has(this.key(q)); }
  html(q: string): string {
    if (!q || !this.h.can() || !asksOf(q)) return ""; const t = this.h.t, x = this.had.get(this.key(q)); if (!x) return `<div class="asking"><button class="btn" data-act="ay_go">${this.h.i("short")}<span>${t("ay_go")}</span></button></div>`;
    if (x === "busy") return `<section class="aid asking" tabindex="-1" aria-busy="true" aria-label="${t("ay_title")}"><p class="asked" dir="auto">${esc(q)}</p>${skeletonHtml("text", t("ay_reading"), 3)}</section>`;
    const from = x.from.map((m) => `<li><button class="from" data-act="ay_open" data-v="${esc(`${m.box}/${m.id}`)}"><b dir="auto">${esc(m.subject || t("ln_no_subject"))}</b><small>${m.mine ? t("ay_you") : `<bdi>${esc(m.who)}</bdi>`}, ${this.h.when(m.at)}${m.file ? `. ${t("ay_file", { x: `<bdi>${esc(m.file)}</bdi>` })}` : ""}</small>${m.quote ? `<q dir="auto">${esc(m.quote)}</q>` : ""}</button></li>`).join("");
    return `<section class="aid asking" tabindex="-1" aria-label="${t("ay_title")}"><header><h2>${this.h.i("short")}${t("ay_title")}</h2><button class="ib" data-act="ay_shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><p class="asked" dir="auto">${esc(q)}</p><p class="said" role="status" dir="auto">${x.found ? esc(x.text) : t(x.from.length ? "ay_none_near" : "ay_none")}</p>${this.h.check(x.check)}${from ? `<h3>${t(x.found ? "ay_from" : "ay_near")}</h3><ul class="sources" data-order="fixed" data-why="most_used">${from}</ul>` : ""}${x.found ? `<p class="hint">${t("ay_machine")}${this.h.sample()}</p>` : ""}</section>`;
  }
  private async go(q: string): Promise<void> {
    const k = this.key(q); if (this.had.has(k) || !this.h.ask) return; this.had.set(k, "busy"); this.h.list(); const boxes = this.h.boxes(), a = await this.h.ask("smart.ask", { box: boxes[0]!, boxes, q });
    if (a.error) { this.had.delete(k); this.h.trouble(a); } else { this.had.set(k, a.v as Got); if (this.had.size > 30) this.had.delete(this.had.keys().next().value!); this.h.used(); } this.h.list();
  }
  act(a: string, v: string, q: string): boolean { if (a === "ay_go") void this.go(q); else if (a === "ay_shut") { this.had.delete(this.key(q)); this.h.list(); } else if (a === "ay_open") this.h.open(v); else return false; return true; }
}
