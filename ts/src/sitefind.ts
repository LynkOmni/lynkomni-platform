/** Search on the website (catalog/navigation.v1.json header.website): every product, page, feature, business word, answer, template,
 *  tool and post, found in the reader's own language and by its Lynk name. Everything is looked up on the page itself: what a person
 *  types is never sent, kept or put in the address. A small slip of the finger still finds its word. */
export interface FindItem { path: string; title: string; about: string; more?: string; weight?: number }
export interface Found { items: FindItem[]; near: string }
export const SITE_FIND_MAX = 30;
const sfPlain = (s: string): string => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLocaleLowerCase();
const sfWords = (s: string): string[] => sfPlain(s).match(/[\p{L}\p{N}]+/gu) ?? [];
/** At most one letter added, left out, changed or swapped with its neighbour. */
export function oneSlip(a: string, b: string): boolean {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const sfPart = (hay: string, w: string): number => { const at = hay.indexOf(w); return at < 0 ? 0 : at === 0 || !/[\p{L}\p{N}]/u.test(hay[at - 1]!) ? 2 : 1; };
interface SfRow { item: FindItem; t: string; a: string; m: string }
export class SiteFind {
  private rows: SfRow[]; private vocab: Set<string>;
  constructor(items: readonly FindItem[]) {
    const seen = new Set<string>();
    this.rows = items.filter((x) => x.title && !seen.has(x.path) && seen.add(x.path)).map((item) => ({ item, t: sfPlain(item.title), a: sfPlain(item.about), m: sfPlain(item.more ?? "") }));
    this.vocab = new Set(this.rows.flatMap((r) => [...sfWords(r.t), ...sfWords(r.m)]));
  }
  private look(ws: string[]): FindItem[] {
    const out: { r: SfRow; s: number }[] = [];
    for (const r of this.rows) {
      let s = r.item.weight ?? 0, all = true;
      for (const w of ws) { const v = Math.max(sfPart(r.t, w) * 10, sfPart(r.m, w) * 6, sfPart(r.a, w) * 2); if (!v) { all = false; break; } s += v; }
      if (all) out.push({ r, s: s + (r.t === ws.join(" ") ? 20 : r.t.startsWith(ws[0]!) ? 6 : 0) });
    }
    return out.sort((x, y) => y.s - x.s || x.r.t.length - y.r.t.length || (x.r.t < y.r.t ? -1 : 1)).slice(0, SITE_FIND_MAX).map((x) => x.r.item);
  }
  /** What was found; `near` is the word looked for instead when a word was mistyped. */
  find(q: string): Found {
    const ws = sfWords(q.slice(0, 80)); if (!ws.length) return { items: [], near: "" };
    const items = this.look(ws); if (items.length) return { items, near: "" };
    let changed = false;
    const near = ws.map((w) => { if (w.length < 4 || [...this.vocab].some((v) => v.startsWith(w))) return w; const v = [...this.vocab].filter((x) => x.length > 3 && oneSlip(w, x)).sort((x, y) => Math.abs(x.length - w.length) - Math.abs(y.length - w.length) || (x < y ? -1 : 1))[0]; if (!v) return w; changed = true; return v; });
    return changed ? { items: this.look(near), near: near.join(" ") } : { items: [], near: "" };
  }
}
