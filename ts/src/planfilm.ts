/** The short films of LynkLayout (H17; section 8; blueprint 64.12.12): one for each thing a hand can do, beside its line of words. Drawn, not filmed: no file, no sound, nothing loaded.
 *  Each plays once, for four seconds, and again only when asked; with less movement asked for, or in Lite, the last picture stands still. The words say everything the film shows. */
export const PF_FILMS = 7, PF_MS = 4000;
const chair = (x: number, y: number, c = ""): string => `<rect class="pf-c${c ? ` ${c}` : ""}" x="${x - 5}" y="${y - 5}" width="10" height="10" rx="3"/>`;
const table = (x: number, y: number, c = "", chairs = 6): string => `<g class="${c}"><circle class="pf-t" cx="${x}" cy="${y}" r="15"/>${Array.from({ length: chairs }, (_, i) => { const a = (i * 2 * Math.PI) / chairs; return chair(Math.round(x + 25 * Math.cos(a)), Math.round(y + 25 * Math.sin(a))); }).join("")}</g>`;
const hand = (c: string, x: number, y: number): string => `<g class="pf-h ${c}"><circle cx="${x}" cy="${y}" r="10"/><circle class="pf-dot" cx="${x}" cy="${y}" r="3"/></g>`;
const rows = (x: number, y: number, n: number, m: number, c: (i: number, j: number) => string): string => Array.from({ length: n * m }, (_, k) => chair(x + (k % n) * 18, y + Math.floor(k / n) * 20, c(k % n, Math.floor(k / n)))).join("");
const PF: Record<number, () => string> = {
  1: () => `<rect class="pf-tray" x="70" y="10" width="180" height="34" rx="10"/><circle class="pf-t" cx="100" cy="27" r="9"/>${rows(150, 27, 3, 1, () => "")}${table(100, 90)}${table(100, 27, "pf-1p")}${hand("pf-1p", 100, 27)}`,
  2: () => `<line class="pf-line" x1="30" x2="290" y1="50" y2="50"/>${table(90, 50)}${table(220, 85, "pf-2p")}${hand("pf-2p", 220, 85)}`,
  3: () => `${rows(80, 55, 4, 2, () => "")}${[4, 5, 6, 7].map((i) => `<g class="pf-3s" style="--pf-n:${i - 4}">${rows(80 + i * 18, 55, 1, 2, () => "")}</g>`).join("")}<g class="pf-3p"><circle class="pf-grip" cx="152" cy="65" r="7"/></g>${hand("pf-3p", 152, 65)}`,
  4: () => `${table(160, 78)}<g class="pf-4n"><rect class="pf-tray" x="105" y="14" width="110" height="28" rx="8"/><path class="pf-word" d="M118 28H170"/></g>${hand("pf-4p", 160, 78)}`,
  5: () => `${table(95, 65, "pf-5a")}${table(225, 65, "pf-5b", 4)}${hand("pf-5a", 95, 65)}`,
  6: () => `${rows(98, 40, 8, 1, () => "")}${Array.from({ length: 8 }, (_, i) => `<g class="pf-6s" style="--pf-n:${i}">${chair(98 + i * 18, 65, "pf-on")}</g><g class="pf-6u" style="--pf-n:${i}">${chair(98 + i * 18, 65)}</g>`).join("")}${rows(98, 90, 8, 1, () => "")}${hand("pf-6p", 98, 65)}`,
  7: () => `<g class="pf-7z">${table(130, 65)}${table(190, 65)}</g>${hand("pf-7a", 150, 65)}${hand("pf-7b", 170, 65)}`,
};
/** One film, as far as it has come: a page that is drawn again does not start it anew. */
export function pfFilm(n: number, since: number, label: string, esc: (s: string) => string): string { const f = PF[n]; return f ? `<svg class="pf" viewBox="0 0 320 130" role="img" aria-label="${esc(label)}" style="--pf-at:-${Math.max(0, Math.min(PF_MS, Math.round(since)))}ms">${f()}</svg>` : ""; }
