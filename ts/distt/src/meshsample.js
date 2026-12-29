/** SANDBOX keys and a sandbox cloud for LynkMesh: for tests and for pages that say Sample. It shows who may open what, but it is not
 *  encryption. The real sealing is services/sealing.py in the cloud and the device core in the apps (ledger item mesh_relay). */
import { MESH } from "./mesh.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const msPrint = (t) => shaHex(sha256(shaUtf8(t)));
/** A device's own keys: the areas and key sets it was given. */
export class SandboxMeshKeys {
    cloud;
    dev;
    sets;
    constructor(cloud, dev, sets = new Set()) {
        this.cloud = cloud;
        this.dev = dev;
        this.sets = sets;
    }
    give(area, set) { this.sets.add(`${area}|${set}`); }
    signed(s) { return this.cloud.mine(s); }
    seal(to, set, text) { const b = JSON.stringify({ to, set, text }); return `${msPrint(b).slice(0, 16)}${b}`; }
    open(to, set, sealed) { if (!this.sets.has(`${to}|${set}`))
        return null; const b = sealed.slice(16); if (msPrint(b).slice(0, 16) !== sealed.slice(0, 16))
        return null; const x = JSON.parse(b); return x.to === to && x.set === set ? x.text : null; }
    learn(box) { const [dev, since, set, areas] = box.split("|"); if (dev !== this.dev || !areas)
        return false; for (const a of areas.split(","))
        for (let n = Number(since); n <= Number(set); n++)
            this.give(a, n); return true; }
    print(t) { return msPrint(t); }
}
export class SandboxMeshCloud {
    now;
    secret;
    got = [];
    answers = new Map();
    sets = new Map();
    who = new Map();
    refuse = () => false;
    seen = 0;
    constructor(now, secret = "sample") {
        this.now = now;
        this.secret = secret;
    }
    sign(o) { const text = JSON.stringify(o); return { text, sig: msPrint(`${this.secret}\n${text}`) }; }
    mine(s) { return s.sig === msPrint(`${this.secret}\n${s.text}`); }
    keySet(business, place) { return this.sets.get(`${business}|${place}`) ?? 1; }
    pass(dev, business, place, areas, days = MESH.pass.days) { this.who.set(dev, { business, place, areas, since: this.who.get(dev)?.since ?? this.keySet(business, place) }); const from = this.now(); return this.sign({ dev, business, place, key_set: this.keySet(business, place), from, until: from + days * 86_400, areas }); }
    keys(dev) { const k = new SandboxMeshKeys(this, dev), w = this.who.get(dev); for (const a of w.areas)
        k.give(a, this.keySet(w.business, w.place)); return k; }
    /** Takes a device out: everybody else of the place gets new keys and a new pass in one signed notice. */
    remove(dev) {
        const w = this.who.get(dev);
        this.who.delete(dev);
        const set = this.keySet(w.business, w.place) + 1;
        this.sets.set(`${w.business}|${w.place}`, set);
        const boxes = {}, passes = {};
        for (const [d, x] of [...this.who])
            if (x.business === w.business && x.place === w.place) {
                boxes[d] = `${d}|${x.since}|${set}|${x.areas.join(",")}` /* every key set since it joined, as the cloud does: it may have missed one */;
                passes[d] = this.pass(d, x.business, x.place, x.areas);
            }
        const n = { business: w.business, place: w.place, key_set: set, made: this.now(), boxes, passes };
        return this.sign(n);
    }
    /** One answer for one packet, however many devices bring it. */
    take = (p) => {
        this.seen++;
        const had = this.answers.get(p.id);
        if (had)
            return had;
        const b = p.body.slice(16);
        let text = null;
        if (msPrint(b).slice(0, 16) === p.body.slice(0, 16)) {
            const x = JSON.parse(b);
            if (x.to === "cloud")
                text = x.text;
        }
        if (text === null)
            return null; // a changed copy gets no word at all, so it never spoils the good one
        const ok = !this.refuse(text);
        if (ok)
            this.got.push({ id: p.id, text });
        const a = { id: p.id, ok, at: this.now() }, s = this.sign(a);
        this.answers.set(p.id, s);
        return s;
    };
}
