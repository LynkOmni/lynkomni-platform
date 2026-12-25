/** Learn this screen (build section 6, ACADEMY UPDATE 78.10): a short lesson on the screen the person is on, made from the screen itself,
 *  so it is right on every screen, in every language and without internet. It says what the service is, shows each main part in its place,
 *  one at a time, presses nothing and never reads what is typed, then asks one or two questions: what the service is, and which state of a
 *  payment is final. A wrong answer is only explained; nothing is scored, kept or sent. Words in web/shell (prefix ln_). */
import { NAMES_REG } from "./names.generated.js";
import { nameLabel, plainOf } from "./names.js";
import type { ExLine } from "./explain.js";

type LnT = (k: string, v?: Record<string, string | number>) => string;
export type LnStep = { kind: "start" } | { kind: "part"; line: ExLine } | { kind: "name"; choices: string[]; right: number } | { kind: "paid" } | { kind: "end" };
export interface LnLesson { name: string; steps: LnStep[]; at: number; picked: number | null }
const LN_PARTS = 6;

/** Three plain words to choose from, the right one among them: the same lesson always asks the same thing. */
export function lnChoices(name: string, t: LnT): { choices: string[]; right: number } | null {
  const own = plainOf(name, t); if (!own) return null;
  const all = NAMES_REG.names.filter((n) => n.kind === "product" && n.name !== name).map((n) => plainOf(n.name, t)).filter((p) => p && p !== own);
  if (all.length < 2) return null;
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 9973;
  const a = all[h % all.length]!, rest = all.filter((x) => x !== a), b = rest[(h * 7 + 3) % rest.length]!, right = h % 3, choices = [a, b];
  choices.splice(right, 0, own);
  return { choices, right };
}
/** The lesson of one screen: what the service is, up to six of its parts in the screen's own order, the questions, the end. */
export function lnLesson(name: string, lines: readonly ExLine[], t: LnT): LnLesson {
  const q = lnChoices(name, t);
  return { name, at: 0, picked: null, steps: [{ kind: "start" }, ...lines.filter((l) => !l.off).slice(0, LN_PARTS).map((line) => ({ kind: "part" as const, line })), ...(q ? [{ kind: "name" as const, ...q }] : []), { kind: "paid" }, { kind: "end" }] };
}
/** Next, back, an answer, or from the start. A question has to be answered before the next step; an answer is given once. */
export function lnAct(l: LnLesson, a: string): LnLesson {
  const s = l.steps[l.at]!, asks = s.kind === "name" || s.kind === "paid";
  if (a === "again") return { ...l, at: 0, picked: null };
  if (a === "back") return l.at > 0 ? { ...l, at: l.at - 1, picked: null } : l;
  if (a === "next") return l.at < l.steps.length - 1 && !(asks && l.picked === null) ? { ...l, at: l.at + 1, picked: null } : l;
  if (a.startsWith("pick:") && asks && l.picked === null) return { ...l, picked: Number(a.slice(5)) };
  return l;
}
/** Where on the screen the lesson is pointing, or null. */
export const lnPoint = (l: LnLesson): number | null => { const s = l.steps[l.at]!; return s.kind === "part" ? s.line.at : null; };

function lnAsk(q: string, choices: readonly string[], right: number, picked: number | null, why: string, t: LnT, esc: (s: string) => string): string {
  const said = picked === null ? "" : `<p role="status">${esc(t(picked === right ? "ln_right" : "ln_wrong"))}${why ? ` ${esc(why)}` : ""}</p>`;      // above the choices: always in view on a small screen
  return `<h3>${esc(q)}</h3>${said}<div class="ln-choices${choices.length === 2 ? " two" : ""}" data-order="fixed" data-why="own_order">${choices.map((c, i) => `<button type="button" class="ln-choice${picked !== null && i === right ? " right" : ""}" data-act="dsh:learn:pick:${i}"${picked === null ? "" : ` aria-disabled="true"`} aria-pressed="${picked === i}">${esc(c)}${picked !== null && i === right ? ` <span aria-hidden="true">✓</span>` : ""}</button>`).join("")}</div>`;
}
export function lnHtml(l: LnLesson, t: LnT, esc: (s: string) => string): string {
  const s = l.steps[l.at]!, asks = s.kind === "name" || s.kind === "paid", last = s.kind === "end";
  const body = s.kind === "start" ? `<p><strong>${nameLabel(l.name, t) || esc(l.name)}</strong></p><p>${esc(t("ln_intro"))}</p>`
    : s.kind === "part" ? `<h3>${esc(s.line.label)}${s.line.more ? ` <small>${esc(t("ex_more", { n: s.line.more }))}</small>` : ""}</h3><p>${esc(t(s.line.kind === "press" ? "ln_press" : "ln_fill"))}</p>`
    : s.kind === "name" ? lnAsk(t("ln_q_name", { name: l.name }), s.choices, s.right, l.picked, "", t, esc)
    : s.kind === "paid" ? lnAsk(t("ln_q_paid", { state: t("st_sent") }), [t("ln_yes"), t("ln_no")], 1, l.picked, `${t("st_confirmed")}: ${t("kp_state_confirmed")}`, t, esc)
    : `<p>${esc(t("ln_done"))}</p>`;
  return `<aside class="help-panel ln-panel" role="dialog" aria-label="${esc(t("ln_title"))}"><h2>${esc(t("ln_title"))} <small>${esc(t("ln_of", { n: l.at + 1, total: l.steps.length }))}</small></h2><div class="ln-body"${s.kind === "name" ? ` data-names="off"` : ""}>${body}</div>
    <div class="ln-nav" data-order="fixed" data-why="steps">${last ? `<button type="button" class="dsh-secondary" data-act="dsh:learn:again">${esc(t("ln_again"))}</button><button type="button" class="dsh-primary" data-act="dsh:close">${esc(t("ln_finish"))}</button>`
      : `${l.at === 0 ? "" : `<button type="button" class="dsh-secondary" data-act="dsh:learn:back">${esc(t("ln_back"))}</button>`}<button type="button" class="dsh-primary" data-act="dsh:learn:next"${asks && l.picked === null ? ` disabled data-why="${esc(t("ln_answer_first"))}"` : ""}>${esc(t("ln_next"))}</button>`}</div></aside>`;
}
const marked: Element[] = [];
/** Takes the outline off the part the lesson spoke about last. A screen that keeps a part between two draws (a map) would keep its outline too. */
export function lnClear(): void { for (const e of marked.splice(0)) e.classList.remove("mo-found"); }

/** After every draw of a lesson: the part it speaks about comes into view with an outline, and the sheet moves to the other half of the
 *  screen, so it never lies over what it explains. */
export function lnShow(root: HTMLElement, el: HTMLElement | undefined): void {
  lnClear();
  const scrim = root.querySelector<HTMLElement>(".dsh-scrim"); if (!scrim) return;
  scrim.classList.add("ln-scrim"); if (!el) return;
  el.scrollIntoView({ block: "center", inline: "nearest" }); el.classList.add("mo-found"); marked.push(el);
  const r = root.getBoundingClientRect(), e = el.getBoundingClientRect();
  scrim.classList.toggle("ln-top", e.top + e.height / 2 > r.top + r.height / 2);
}
