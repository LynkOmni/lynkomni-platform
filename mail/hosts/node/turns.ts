import { brotliCompress, constants, gzip } from "node:zlib";
/** Everybody in turn. When more is asked than one server can answer, those who wait are taken by whom they come from, one from each: a crowd that asks a thousand times from one place gets one turn a round, like the person who asks once. On Cloudflare its own edge does this before we hear of it. */
export class Turns {
  private lines = new Map<string, ((go: boolean) => void)[]>(); private waiting = 0; private now = 0;
  constructor(private atOnce = 64, private each = 200, private all = 20_000) {}
  /** True when it is this one's turn; then leave() must follow. False: there is no room, come back later. */
  enter(who: string): Promise<boolean> {
    if (this.now < this.atOnce && !this.waiting) { this.now++; return Promise.resolve(true); } const l = this.lines.get(who) ?? []; if (l.length >= this.each) return Promise.resolve(false);
    if (this.waiting >= this.all) { let most: ((go: boolean) => void)[] = []; for (const x of this.lines.values()) if (x.length > most.length) most = x; if (most.length <= l.length + 1) return Promise.resolve(false); most.pop()!(false); this.waiting--; }
    return new Promise((ok) => { l.push(ok); this.lines.set(who, l); this.waiting++; });
  }
  leave(): void {
    for (const [who, l] of this.lines) { this.lines.delete(who); const next = l.shift(); if (!next) continue; if (l.length) this.lines.set(who, l); this.waiting--; next(true); return; }                    // whoever was served goes to the end of the round
    this.now--;
  }
  get crowd(): number { return this.waiting; }
}
/** The page, pressed small once for each version of it. A place gets its first few in a minute at once; what is more goes out only as fast as our line can carry, so a crowd that loads it again and again can't fill the line. */
export class Pages {
  private kept = new Map<string, Promise<Uint8Array | null>>(); private seen = new Map<string, number>(); private min = 0; private sec = 0; private out = 0;
  constructor(private first = 3, private second = 20, private ever = 60, private most = 24) {}
  may(who: string, now: number): boolean { const m = Math.floor(now / 60_000), s = Math.floor(now / 1000); if (m !== this.min || this.seen.size > 200_000) { this.min = m; this.seen.clear(); } if (s !== this.sec) { this.sec = s; this.out = 0; } const n = (this.seen.get(who) ?? 0) + 1; this.seen.set(who, n); if (this.out >= (n > this.first ? this.second : this.ever)) return false; this.out++; return true; }
  get(tag: string, how: string, page: () => Promise<Uint8Array | null>): Promise<Uint8Array | null> {
    const k = `${how} ${tag}`, had = this.kept.get(k); if (had) { this.kept.delete(k); this.kept.set(k, had); return had; }
    const made = page().then((b) => !b || !how ? b : new Promise<Uint8Array>((ok, bad) => { const done = (e: Error | null, x: Uint8Array): void => { if (e) bad(e); else ok(x); }; if (how === "br") brotliCompress(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }, done); else gzip(b, { level: 9 }, done); })); this.kept.set(k, made); made.then((b) => { if (!b) this.kept.delete(k); }, () => { this.kept.delete(k); }); if (this.kept.size > this.most) this.kept.delete(this.kept.keys().next().value!); return made;
  }
}
