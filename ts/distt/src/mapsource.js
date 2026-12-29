/** The map is never down (MAP 66): a piece of the map comes from the first source; when that is out, slow or sends something broken, from the second;
 *  and with neither, from what the device already keeps, with its day. A piece counts only when its fingerprint is the one in the signed list, so a
 *  second source can never bring another map. A source that failed rests, longer each time, and is tried again by itself.
 *  Rules: catalog/map.v1.json sources. */
import { MAP_REG } from "./map.generated.js";
const R = MAP_REG.sources;
export class MapSources {
    doors;
    list;
    print;
    kept;
    now;
    wait;
    rest = new Map();
    last = "well";
    fails = [];
    /** wait: a clock that ends a call that takes too long; the page gives setTimeout, a test its own. */
    constructor(doors, list, print, kept, now, wait) {
        this.doors = doors;
        this.list = list;
        this.print = print;
        this.kept = kept;
        this.now = now;
        this.wait = wait;
    }
    /** A newer signed list replaces the old one; an older one never does. */
    newer(l) { if (l.day <= this.list.day)
        return false; this.list = l; return true; }
    async piece(id) {
        const want = this.list.pieces[id], have = this.kept(id);
        if (want && have && this.print(have.text) === want)
            return { text: have.text, from: "device", day: this.list.day, old: false }; // the same piece is never fetched twice
        if (want)
            for (const [i, d] of this.doors.entries()) {
                const r = this.rest.get(d.id);
                if (r && this.now() < r.until)
                    continue;
                let text = null, why = "";
                try {
                    const g = await Promise.race([d.get(id), this.wait(R.wait_ms).then(() => undefined)]);
                    if (g === undefined)
                        why = "slow";
                    else if (g !== null && this.print(g) !== want)
                        why = "broken";
                    else
                        text = g;
                }
                catch {
                    why = "out";
                }
                if (why) {
                    const times = (r?.times ?? 0) + 1;
                    this.rest.set(d.id, { times, until: this.now() + Math.min(R.rest_most_s, R.rest_s * 2 ** (times - 1)) });
                    this.fails.push({ source: d.id, t: this.now(), why });
                    if (this.fails.length > R.keep)
                        this.fails.shift();
                    continue;
                }
                if (text === null)
                    continue;
                this.rest.delete(d.id);
                this.last = i ? "second" : "well";
                return { text, from: d.id, day: this.list.day, old: false };
            }
        this.last = have ? "saved" : "out";
        return have ? { text: have.text, from: "device", day: have.day, old: true } : null;
    }
    /** One honest line for LynkStatus: how the map comes now, and what failed since a moment. No person and no place is in it. */
    status(since) { const n = {}; for (const f of this.fails)
        if (f.t >= since)
            n[f.source] = (n[f.source] ?? 0) + 1; return { state: this.last, fails: n }; }
}
