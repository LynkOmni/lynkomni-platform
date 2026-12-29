/** Places and the ways between them for taxis and transfers (section 8; blueprint 64.12.12; core/cabs.py): the business's own table, joined where two known ways meet. */
export class CabWays {
  direct = new Map<string, { m: number; s: number }>();
  set(a: string, b: string, m: number, s: number): void { this.direct.set([a, b].sort().join("|"), { m, s }); }
  places(): string[] { return [...new Set([...this.direct.keys()].flatMap((k) => k.split("|")))].sort(); }
  /** The quickest way over the known ones, or null when no way is known. */
  way(a: string, b: string): { m: number; s: number } | null {
    if (a === b) return { m: 0, s: 0 }; const left = new Map<string, { m: number; s: number }>([[a, { m: 0, s: 0 }]]), done = new Set<string>();
    for (;;) { let at: string | null = null; for (const [p, x] of left) if (!done.has(p) && (at === null || x.s < left.get(at)!.s)) at = p; if (at === null) return null; const x = left.get(at)!; if (at === b) return x; done.add(at); for (const [k, w] of this.direct) { const [p, q] = k.split("|") as [string, string], to = p === at ? q : q === at ? p : null; if (to !== null && (left.get(to)?.s ?? Infinity) > x.s + w.s) left.set(to, { m: x.m + w.m, s: x.s + w.s }); } }
  }
}
