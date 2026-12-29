/** LynkQuery: a business beside its rivals (EVERY OPTION, second walk, 29 December 2026): which words and which linking websites each side
 *  has, where visits begin and end, and how many go on along a way a person chooses. Only totals and lists already kept; nobody is followed. */
export type QySideKind = "some" | "missing" | "weak" | "strong" | "shared" | "unique";
/** A place, or null where the list names the word without one. */
export interface QySideRow { name: string; value: number; mine: number | null | undefined; theirs: Record<string, number | null> }
const qeBest = (l: readonly (number | null)[]): number | null => (l.some((x) => x === null) ? null : Math.min(...(l as number[])));
/** Whether a row belongs to a kind. mine undefined: the business does not have it. Behind and before need every place to be known. */
export function qySideIs(r: QySideRow, kind: QySideKind, rivals: number): boolean {
  const l = Object.values(r.theirs), have = r.mine !== undefined; if (kind === "unique") return have && !l.length; if (kind === "some") return !have && l.length > 0; if (kind === "missing") return !have && l.length === rivals && rivals > 0; if (!have || l.length !== rivals || !rivals) return false;
  if (kind === "shared") return true; if (r.mine === null || l.some((x) => x === null)) return false; const p = l as number[]; return kind === "weak" ? p.every((x) => x < r.mine!) : p.every((x) => x > r.mine!);
}
/** Every name of either side once, the most searched (or most linked) first. */
export function qySides(mine: ReadonlyMap<string, { value: number; place: number | null }>, rivals: ReadonlyMap<string, ReadonlyMap<string, { value: number; place: number | null }>>): QySideRow[] {
  const by = new Map<string, QySideRow>(); for (const [name, x] of mine) by.set(name, { name, value: x.value, mine: x.place, theirs: {} });
  for (const [who, l] of rivals) for (const [name, x] of l) { const r = by.get(name) ?? by.set(name, { name, value: 0, mine: undefined, theirs: {} }).get(name)!; r.theirs[who] = x.place; r.value = Math.max(r.value, x.value); }
  return [...by.values()].sort((a, b) => b.value - a.value || (qeBest(Object.values(a.theirs)) ?? 999) - (qeBest(Object.values(b.theirs)) ?? 999) || (a.name < b.name ? -1 : 1));
}
/** Totals of the last 28 days (services/query_see.py flow): each page opened, visits that began there, and steps from it to another own page. */
export interface QyFlow { views: number; visits: number; pages: [page: string, views: number, began: number, on: number][] }
/** The most opened first. A page's last openings are those nobody went on from; a page opened anew from itself counts too, so it is about. */
export const qyEnds = (f: QyFlow): { page: string; views: number; began: number; ended: number }[] => f.pages.map(([page, views, began, on]) => ({ page, views, began, ended: Math.max(0, views - on) })).sort((a, b) => b.views - a.views || (a.page < b.page ? -1 : 1));
/** The pages a person typed, in their order: 2 to 6 different ones of the own website, or null. */
export function qyChosenWay(typed: string): string[] | null { const l = typed.split("\n").map((x) => x.trim()).filter(Boolean); return l.length >= 2 && l.length <= 6 && new Set(l).size === l.length && l.every((x) => /^\/[^\s?#]*$/.test(x)) ? l : null; }
/** From each page straight to the next: of how many openings, and how many; null when fewer than the smallest group did. */
export const qyWayOn = (l: readonly string[], f: QyFlow | null, ways: readonly { from: string; to: string; n: number }[]): { from: string; to: string; of: number | null; n: number | null }[] => l.slice(1).map((to, i) => ({ from: l[i]!, to, of: f?.pages.find((x) => x[0] === l[i])?.[1] ?? null, n: ways.find((x) => x.from === l[i] && x.to === to)?.n ?? null }));
/** What moved between two lists of a rival's words (services/query_rivals.py). */
export interface QyWordMoves { from: string; to: string; new: [word: string, value: number, place: number | null][]; gone: [word: string, value: number, place: number | null][]; moved: [word: string, place: number, was: number][] }
