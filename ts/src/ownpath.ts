/** The path of step-by-step help as a picture (SUPPORT, 2026-12-29): each step a numbered circle, a yes or Done on the line at one side, a no broken at the
 *  other, the end with its tick and a person at the foot. The words of the steps and where each answer leads stand under it as choosers, so nothing is only drawn. */
export interface OpStep { text: string; ask: boolean; no?: number; next?: number }
export interface OpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string }
/** Where a step leads: the number of a later step, "end" or "person". */
export const opYes = (s: OpStep, i: number, n: number): number | "end" => { const to = s.next ?? i + 1; return to >= n ? "end" : to; };
/** What is kept of the choices when the steps changed: only ways that still lead ahead. */
export function opKeep(texts: readonly { text: string; ask: boolean }[], no: (i: number) => string, next: (i: number) => string): OpStep[] {
  const n = texts.length, ok = (v: string, i: number, most: number): number | undefined => { const x = Number(v); return v !== "" && Number.isInteger(x) && x > i && x <= most ? x : undefined; };
  return texts.map((s, i) => { const a = s.ask ? ok(no(i), i, n - 1) : undefined, b = ok(next(i), i, n); return { ...s, ...(a === undefined ? {} : { no: a }), ...(b === undefined || b === i + 1 ? {} : { next: b }) }; });
}
export function ownPathSvg(L: OpLook, steps: readonly OpStep[]): string {
  const n = steps.length, R = 18, G = 62, X = 130, y = (i: number): number => 24 + i * G, end = y(n), foot = y(n + 1), out: string[] = [], said: string[] = [], person = steps.some((s) => s.no === undefined);
  const arc = (from: number, to: number, side: 1 | -1, cls: string): void => { const w = Math.min(96, 26 + (to - from) / 5); out.push(`<path class="${cls}" d="M${X + side * R} ${from} C${X + side * (R + w)} ${from} ${X + side * (R + w)} ${to} ${X + side * (R + 6)} ${to}" marker-end="url(#opTip)"/>`); };
  steps.forEach((s, i) => {
    const yes = opYes(s, i, n), to = yes === "end" ? n : yes, word = L.t(s.ask ? "owp_yes" : "ohg_done"), name = (x: number): string => (x >= n ? L.t("sup_s_resolved") : L.num(x + 1));
    if (to === i + 1) out.push(`<path class="op-yes" d="M${X} ${y(i) + R} V${y(to) - R - 6}" marker-end="url(#opTip)"/>`); else arc(y(i), y(to), 1, "op-yes");
    arc(y(i), s.no === undefined ? foot : y(s.no), -1, "op-no"); said.push(`${L.num(i + 1)}: ${word} – ${name(to)}, ${L.t(s.ask ? "owp_no" : "ohg_cannot")} – ${s.no === undefined ? L.t("ohg_person") : name(s.no)}`);
  });
  steps.forEach((_, i) => out.push(`<circle class="op-dot" cx="${X}" cy="${y(i)}" r="${R}"/><text x="${X}" y="${y(i) + 5}" text-anchor="middle">${L.esc(L.num(i + 1))}</text>`));
  out.push(`<circle class="op-end" cx="${X}" cy="${end}" r="${R}"/><path class="op-sign" d="M${X - 7} ${end} l5 5 l9 -10"/>`); if (person) out.push(`<circle class="op-dot" cx="${X}" cy="${foot}" r="${R}"/><circle class="op-sign" cx="${X}" cy="${foot - 5}" r="4"/><path class="op-sign" d="M${X - 8} ${foot + 9} q8 -12 16 0"/>`);
  return `<svg class="op-path" viewBox="0 0 260 ${(person ? foot : end) + 24}" role="img" aria-label="${L.esc(said.join(". "))}"><defs><marker id="opTip" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z"/></marker></defs>${out.join("")}</svg>`;
}
