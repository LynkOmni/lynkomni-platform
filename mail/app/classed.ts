/** How secret an email is: the line that says so while it is written, the sheet that changes it, and the mark on what is read. The company's rules decide what each mark means; the server holds everybody to them. */
import { esc } from "./app.js"; import type { Answer, Conv, Draft, Msg } from "./door.js"; import type { Word } from "./words.js"; import type { Marked, MarkRule, MarkRules, Secrecy } from "../src/secrecy.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
export type Rules = Omit<MarkRules, "who">;
export interface ClassedHost { t: T; i: (n: string) => string; ask?: (name: string, args?: Record<string, unknown>) => Promise<Answer>; pop(html: string | null, from?: HTMLElement | null): void; toast(text: string): void; draft(k: number): Draft | null; windows(): void; reading(): void; root(): HTMLElement; one(id: string): Conv | null }
const ALL: Secrecy[] = ["public", "internal", "secret"], FRESH = 60_000;
export const MARK_ICON: Record<Secrecy, string> = { public: "globe", internal: "home", secret: "hidden" };
export const markWord = (m: Secrecy): Word => `ft_${m}` as Word;
/** What a mark means, in plain words. */
export const means = (r: MarkRule, t: T): string => [t(`ft_m_${r.out}` as Word), ...(r.lock && r.out !== "stop" ? [t("ft_m_lock")] : []), ...(r.pass ? [] : [t("ft_m_pass")])].join(" ");
/** What is asked, or said, when a marked email is about to leave. */
export function markAsk(m: Marked, t: T): { say: string; how: "ask" | "check" | "stop" } {
  const x = m.mark ? `<b>${t(markWord(m.mark))}</b>` : "", out = !m.out || m.does === "pass" || m.does === "choose" ? "" : ` ${m.out === 1 ? t("ft_out_one", { a: `<bdi dir="ltr">${esc(m.first)}</bdi>` }) : t("ft_out_n", { n: m.out, a: `<bdi dir="ltr">${esc(m.first)}</bdi>` })}`; return { say: t(`ft_g_${m.does || "ask"}` as Word, { x }) + out, how: m.does === "ask" || m.does === "check" ? m.does : "stop" };
}
export class Classed {
  private r: Rules | null = null; private when = 0; private k = -1;
  constructor(private h: ClassedHost) {}
  /** The rules are asked for once, and again now and then, so a change counts without signing in again. */
  look(): void { if (!this.h.ask || Date.now() - this.when < FRESH) return; this.when = Date.now(); void this.h.ask("secrecy").then((a) => { const was = JSON.stringify(this.r); this.r = a.error ? null : a.v as Rules; if (JSON.stringify(this.r) !== was) { this.h.windows(); this.h.reading(); } }, () => { this.when = 0; }); }
  /** After the rules were changed on this very device. */ again(): void { this.when = 0; this.look(); }
  get on(): boolean { return this.r?.on === true; }
  /** The mark of the email this one answers or passes on. */
  private old(d: Draft): Secrecy | undefined { const c = d.reply ? this.h.one(d.reply) : null; return d.over ?? c?.msgs.at(-1)?.secrecy; }
  private of(d: Draft): Secrecy | "" { const o = this.old(d), s = this.r!.start; return d.secrecy ? d.secrecy : o && ALL.indexOf(o) > (s ? ALL.indexOf(s) : -1) ? o : s; }
  /** What an answer or an email passed on starts with, so that the mark stays with it. */
  keeps(m: Msg | undefined, on: boolean): Partial<Draft> { return m?.secrecy ? { over: m.secrecy, secrecy: m.secrecy, ...(on ? { passes: m.id } : {}) } : {}; }
  passes(m: Msg | undefined): boolean { return !m?.secrecy || !this.on || this.r!.rules[m.secrecy].pass; }
  /** Always in sight while an email is written. */
  strip(d: Draft): string {
    if (!this.on || d.crowd || d.with) return ""; const { t, i } = this.h, m = this.of(d), go = `data-act="ft_open" aria-haspopup="dialog"`; if (!m) return `<div class="locks marked open">${i("info")}<span>${t("ft_title")}</span><button class="btn main" ${go}>${t("ft_choose")}</button></div>`;
    return `<div class="locks marked ${m}">${i(MARK_ICON[m])}<span><b>${t(markWord(m))}</b> ${means(this.r!.rules[m], t)}</span><button class="btn" ${go} aria-label="${esc(`${t("ft_title")}: ${t("lx_change_short")}`)}">${t("lx_change_short")}</button></div>`;
  }
  private sheet(): void {
    const d = this.h.draft(this.k); if (!d || !this.r) return; const { t, i } = this.h, now = this.of(d), old = this.old(d), low = (m: Secrecy): boolean => !!old && ALL.indexOf(m) < ALL.indexOf(old), say = old && old !== "public" ? t(this.r.lower ? "ft_lowered" : "ft_low", { x: `<b>${t(markWord(old))}</b>` }) : "";
    this.h.pop(`<div class="menu sheet classed" role="dialog" aria-label="${t("ft_title")}"><h2>${t("ft_title")}</h2>${say ? `<p>${say}</p>` : ""}<div role="radiogroup" aria-label="${t("ft_title")}" data-order="fixed" data-why="steps">${ALL.map((m) => `<button role="radio" aria-checked="${m === now}" class="mk" data-act="ft_set" data-v="${m}" ${low(m) && !this.r!.lower ? "disabled" : ""}>${i(MARK_ICON[m])}<span><b>${t(markWord(m))}</b><small>${means(this.r!.rules[m], t)}</small></span><span class="mkon">${m === now ? i("check") : ""}</span></button>`).join("")}</div><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button></div></div>`);
  }
  act(a: string, v: string, el: HTMLElement): boolean {
    if (a === "ft_open") { this.k = Number(el.closest<HTMLElement>(".win")?.dataset["k"] ?? 0); this.sheet(); this.h.root().querySelector<HTMLElement>(".classed [aria-checked=true], .classed .mk")?.focus(); return true; }
    if (a !== "ft_set") return false; const d = this.h.draft(this.k); if (d) d.secrecy = v as Secrecy; this.h.pop(null); this.h.windows(); this.h.root().querySelectorAll<HTMLElement>(".win")[this.k]?.querySelector<HTMLElement>("[data-act=ft_open]")?.focus(); return true;
  }
  /** On what is read. A public email needs no mark. */
  chip(m: Secrecy | undefined, full = false): string { if (!m || m === "public") return ""; if (full) this.look(); const { t, i } = this.h, say = full && this.on ? means(this.r!.rules[m], t) : ""; return full ? `<p class="named"><span class="chip soft marked ${m}">${i(MARK_ICON[m])}${t(markWord(m))}</span>${say ? `<span class="hint">${say}</span>` : ""}</p>` : `<span class="chip soft marked ${m}" title="${t("ft_title")}">${i(MARK_ICON[m])}${t(markWord(m))}</span>`; }
}
