/** A quiz on screen, for a learner's own answers (build section 9B): the same questions in the learner's own order wherever it is taken, on
 *  a school's screen or in the family's account. It never holds a right answer. Words live in web/office (prefix sch_). */
import type { AcAnswer } from "./academy.js";
import type { LiveBank } from "./schoolbank.js";

export type SheetQ = ReturnType<LiveBank["sheet"]>[number];
export interface SheetHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; act: string; input: string }
/** What was pressed or typed, as one text a question: a choice, choices joined by commas, or the words themselves. */
export type SheetTyped = Record<string, string>;

export function sheetPress(x: SheetTyped, q: SheetQ, i: number): void {
  if (q.kind !== "many") { x[q.id] = String(i); return; }
  const had = new Set((x[q.id] ?? "").split(",").filter(Boolean)); had.has(String(i)) ? had.delete(String(i)) : had.add(String(i)); x[q.id] = [...had].sort().join(",");
}
export function sheetPlace(x: SheetTyped, q: SheetQ, at: number, value: string): void { const n = q.kind === "match" ? q.left!.length : q.options!.length, l = (x[q.id] ?? "").split(","); x[q.id] = Array.from({ length: n }, (_, k) => (k === at ? value : l[k] ?? "")).join(","); }
export function sheetAnswer(q: SheetQ, typed: string | undefined): AcAnswer {
  const s = (typed ?? "").trim(); if (!s) return null;
  if (q.kind === "one" || q.kind === "yes_no") return Number(s);
  if (q.kind === "many") return s.split(",").map(Number);
  if (q.kind === "order" || q.kind === "match") return /\d/.test(s) ? s.split(",").map((y) => (y === "" ? -1 : Number(y))) : null;
  return s;
}
export function sheetHtml(h: SheetHost, qs: readonly SheetQ[], x: SheetTyped): string {
  const { t, esc } = h;
  return `<ol class="sch-sheet">${qs.map((q, n) => {
    const had = (x[q.id] ?? "").split(","), opts = q.kind === "yes_no" ? [{ i: 0, text: t("acl_yes") }, { i: 1, text: t("acl_no") }] : q.options ?? [], id = `shq${n}`;
    const press = (): string => `<div class="sch-choices" role="group" aria-labelledby="${id}">${opts.map((o) => `<button class="secondary" data-act="${h.act}${esc(q.id)}:${o.i}" aria-pressed="${had.includes(String(o.i))}"><span dir="auto">${esc(o.text)}</span></button>`).join("")}</div>${q.kind === "many" ? `<p class="note">${esc(t("sch_q_many_how"))}</p>` : ""}`;
    const places = (names: readonly string[]): string => `<div class="acl-form">${names.map((name, k) => `<label class="of-field" for="${id}-${k}"><span dir="auto">${esc(name)}</span><select id="${id}-${k}" data-in="${h.input}${esc(q.id)}:${k}"><option value="">–</option>${opts.map((o) => `<option value="${o.i}"${had[k] === String(o.i) ? " selected" : ""}>${esc(o.text)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const box = q.kind === "open" ? `<textarea class="of-note" id="${id}-a" rows="4" tabindex="0" data-draft aria-labelledby="${id}" data-in="${h.input}${esc(q.id)}" placeholder="${esc(t("sch_q_own_hint"))}">${esc(x[q.id] ?? "")}</textarea>`
      : q.kind === "short" || q.kind === "number" ? `<input id="${id}-a" aria-labelledby="${id}" data-in="${h.input}${esc(q.id)}" autocomplete="off" inputmode="${q.kind === "number" ? "decimal" : "text"}" value="${esc(x[q.id] ?? "")}" placeholder="${esc(q.kind === "number" ? t("of_grid_eg", { x: "12" }) : t("sch_q_short"))}">`
      : q.kind === "order" ? places(q.options!.map((_, k) => String(k + 1))) : q.kind === "match" ? places(q.left!) : press();
    return `<li><p id="${id}"><strong dir="auto">${esc(q.text)}</strong> <span class="note">${esc(`${t("pl_col_points")}: ${q.points}`)}</span></p>${box}</li>`;
  }).join("")}</ol>`;
}
