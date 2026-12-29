/** The little lock beside the names while an email is written: whether it goes over an encrypted line to everybody, and to whom it doesn't. */
import { esc } from "./app.js";
import type { Answer, Draft } from "./door.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string; export type Line = "house" | "locked" | "open" | "unknown";
export interface LineHost { t: T; i(n: string): string; pop(html: string | null, from?: HTMLElement | null): void; ask?: (name: string, args: Record<string, unknown>) => Promise<Answer>; real(box: string): string; draft(k: number): Draft | null; root(): HTMLElement; name(address: string): string }
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, all = (d: Draft): string[] => [...new Set([...d.to, ...d.cc, ...d.bcc].map((x) => x.toLowerCase()).filter((x) => MAIL.test(x)))];
export const LINE_ICON: Record<Line, string> = { house: "lock", locked: "lock", unknown: "lock", open: "unlock" }, LINE_WORD: Record<Line, Word> = { house: "ec_house", locked: "ec_locked", unknown: "ec_unknown", open: "ec_open" };

export class LineUp {
  private known = new Map<string, Line>(); private asked = new Set<string>();
  constructor(private h: LineHost) {}
  private worst(d: Draft): Line | "" { const l = all(d); if (!l.length) return ""; const s = l.map((x) => this.known.get(x) ?? "unknown"); return s.includes("open") ? "open" : s.includes("unknown") ? "unknown" : s.includes("locked") ? "locked" : "house"; }
  /** Nothing while nobody is chosen. What isn't known yet is asked for, and the lock changes in its place without touching what is being typed. */
  button(d: Draft, k: number): string {
    if (!this.h.ask || d.crowd || d.with) return ""; const s = this.worst(d); if (!s) return ""; this.fetch(d, k); const w = this.h.t(d.full ? "fz_on" : d.lock ? "lx_title" : LINE_WORD[s]);
    return `<button class="ib lined ${s === "open" && !d.lock && !d.full ? "bad" : ""}" data-act="ec_look" data-line="${k}" aria-haspopup="dialog" aria-label="${this.h.t("ec_title")}: ${w}" title="${w}">${this.h.i(d.lock || d.full ? "lock" : LINE_ICON[s])}</button>`;
  }
  private fetch(d: Draft, k: number): void {
    const l = all(d).filter((x) => !this.known.has(x) && !this.asked.has(x)); if (!l.length) return; for (const x of l) this.asked.add(x);
    void this.h.ask!("mail.lines", { box: this.h.real(d.box), to: l }).then((a) => { if (a.error || !a.v) { for (const x of l) this.asked.delete(x); return; } for (const [x, s] of Object.entries(a.v as Record<string, Line>)) this.known.set(x, s); const el = this.h.root().querySelector<HTMLElement>(`[data-line="${k}"]`), w = this.worst(d); if (el && w) { const t = document.createElement("template"); t.innerHTML = this.button(d, k); const had = document.activeElement === el; el.replaceWith(t.content); if (had) this.h.root().querySelector<HTMLElement>(`[data-line="${k}"]`)?.focus(); } }, () => { for (const x of l) this.asked.delete(x); });
  }
  act(a: string, el: HTMLElement): boolean {
    if (a !== "ec_look") return false; const { t } = this.h, k = Number(el.dataset["line"]), d = this.h.draft(k); if (!d) return true; const s = this.worst(d) || "unknown", l = all(d).map((x) => ({ x, s: this.known.get(x) ?? "unknown" as Line })).sort((p, q) => Number(q.s === "open") - Number(p.s === "open"));
    this.h.pop(`<div class="menu sheet lines3" role="dialog" aria-label="${t("ec_title")}"><h2>${t("ec_mail_title")}</h2><ul class="seals" data-order="fixed" data-why="most_used">${l.map((p) => `<li class="${p.s === "open" ? "off" : ""}">${this.h.i(LINE_ICON[p.s])}<span><b dir="auto">${esc(this.h.name(p.x))}</b><small>${t(LINE_WORD[p.s])}</small></span></li>`).join("")}</ul><p>${t(d.full ? "fz_choice_say" : d.lock ? "ec_is_shut" : s === "open" ? "ec_open_how" : s === "house" ? "ec_house_how" : "ec_locked_how")}</p><div class="feet"><button class="btn" data-act="shut">${t("close")}</button>${d.lock || d.full || s === "house" ? "" : `<button class="btn ${s === "open" ? "main" : ""}" data-act="lx_open" data-win="${k}">${t("lx_title")}</button>`}</div></div>`, el); return true;
  }
}
