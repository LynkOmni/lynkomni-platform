/** Ask LynkQuery in your own words: a typed question is matched, on the device and in the reader's own language, with the questions
 *  LynkQuery can answer from the business's own figures, or with a word the business follows. The match uses only the translated questions
 *  themselves, so it works the same in every language; when it is not clear it says so and never guesses an answer. Nothing typed is kept or sent. */
import { qyNorm } from "./querywords.js";

export const QY_ASKS = ["first", "fell", "visits", "places", "missing", "goals", "health", "seldom", "far", "rules", "did", "camps", "write", "steps", "arrivals", "page_search", "page_groups"] as const;
export type QyAskId = typeof QY_ASKS[number];
export type QyAskHit = { kind: "question"; id: QyAskId } | { kind: "word"; word: string } | null;
/** Words of a text; writing without spaces is cut into pairs of signs. */
const qkParts = (s: string): string[] => [...new Set(qyNorm(s).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).flatMap((w) => /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(w) ? Array.from({ length: Math.max(1, [...w].length - 1) }, (_, i) => [...w].slice(i, i + 2).join("")) : [w]))];
/** Two words that begin alike count as one: visit and visits, goal and goals. */
const qkSame = (a: string, b: string): boolean => { if (a === b) return true; const n = Math.min(a.length, b.length); return n >= 4 && a.slice(0, Math.max(4, Math.ceil(n * 0.75))) === b.slice(0, Math.max(4, Math.ceil(n * 0.75))); };

export function qyAsk(typed: string, questions: Record<QyAskId, string>, words: readonly string[]): QyAskHit {
  const said = ` ${qyNorm(typed)} `, mine = qkParts(typed); if (!mine.length) return null;
  const word = [...words].filter((w) => w && (said.includes(` ${w} `) || (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(w) && said.includes(w)))).sort((a, b) => b.length - a.length)[0]; if (word) return { kind: "word", word };
  const parts = QY_ASKS.map((id) => ({ id, p: qkParts(questions[id]) })), held = (m: string): number => parts.filter((q) => q.p.some((x) => qkSame(x, m))).length;
  // a word that stands in one question only says most; one that stands in many says nothing
  const score = parts.map((q) => ({ id: q.id, n: mine.reduce((s, m) => s + (q.p.some((x) => qkSame(x, m)) ? [0, 6, 2, 1][held(m)] ?? 0 : 0), 0) })).sort((a, b) => b.n - a.n);
  return score[0]!.n >= 4 && score[0]!.n > score[1]!.n ? { kind: "question", id: score[0]!.id } : null;
}
