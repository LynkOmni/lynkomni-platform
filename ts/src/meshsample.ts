/** SANDBOX keys and a sandbox cloud for LynkMesh: for tests and for pages that say Sample. It shows who may open what, but it is not
 *  encryption. The real sealing is services/sealing.py in the cloud and the device core in the apps (ledger item mesh_relay). */
import { MESH } from "./mesh.generated.js";
import type { MeArea } from "./mesh.js";
import type { MeAnswer, MeCarried, MeKeys, MeNotice, MeSigned } from "./meshlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const msPrint = (t: string): string => shaHex(sha256(shaUtf8(t)));
/** A device's own keys: the areas and key sets it was given. */
export class SandboxMeshKeys implements MeKeys {
  constructor(private cloud: SandboxMeshCloud, private dev: string, private sets: Set<string> = new Set()) {}
  give(area: string, set: number): void { this.sets.add(`${area}|${set}`); }
  signed(s: MeSigned): boolean { return this.cloud.mine(s); }
  seal(to: string, set: number, text: string): string { const b = JSON.stringify({ to, set, text }); return `${msPrint(b).slice(0, 16)}${b}`; }
  open(to: string, set: number, sealed: string): string | null { if (!this.sets.has(`${to}|${set}`)) return null; const b = sealed.slice(16); if (msPrint(b).slice(0, 16) !== sealed.slice(0, 16)) return null; const x = JSON.parse(b) as { to: string; set: number; text: string }; return x.to === to && x.set === set ? x.text : null; }
  learn(box: string): boolean { const [dev, since, set, areas] = box.split("|"); if (dev !== this.dev || !areas) return false; for (const a of areas.split(",")) for (let n = Number(since); n <= Number(set); n++) this.give(a, n); return true; }
  print(t: string): string { return msPrint(t); }
}

export class SandboxMeshCloud {
  readonly got: { id: string; text: string }[] = []; private answers = new Map<string, MeSigned>(); private sets = new Map<string, number>(); private who = new Map<string, { business: string; place: string; areas: readonly MeArea[]; since: number }>();
  refuse: (text: string) => boolean = () => false; seen = 0;
  constructor(private now: () => number, private secret = "sample") {}
  private sign(o: unknown): MeSigned { const text = JSON.stringify(o); return { text, sig: msPrint(`${this.secret}\n${text}`) }; }
  mine(s: MeSigned): boolean { return s.sig === msPrint(`${this.secret}\n${s.text}`); }
  keySet(business: string, place: string): number { return this.sets.get(`${business}|${place}`) ?? 1; }
  pass(dev: string, business: string, place: string, areas: readonly MeArea[], days: number = MESH.pass.days): MeSigned { this.who.set(dev, { business, place, areas, since: this.who.get(dev)?.since ?? this.keySet(business, place) }); const from = this.now(); return this.sign({ dev, business, place, key_set: this.keySet(business, place), from, until: from + days * 86_400, areas }); }
  keys(dev: string): SandboxMeshKeys { const k = new SandboxMeshKeys(this, dev), w = this.who.get(dev)!; for (const a of w.areas) k.give(a, this.keySet(w.business, w.place)); return k; }
  /** Takes a device out: everybody else of the place gets new keys and a new pass in one signed notice. */
  remove(dev: string): MeSigned {
    const w = this.who.get(dev)!; this.who.delete(dev); return this.turn(w); }
  /** What a device may see from now on: everybody gets new keys, this one only those of its areas. */
  change(dev: string, areas: readonly MeArea[]): MeSigned { const w = this.who.get(dev)!; w.areas = areas; return this.turn(w); }
  areas(dev: string): readonly MeArea[] { return this.who.get(dev)?.areas ?? []; }
  private turn(w: { business: string; place: string }): MeSigned {
    const set = this.keySet(w.business, w.place) + 1; this.sets.set(`${w.business}|${w.place}`, set); const boxes: Record<string, string> = {}, passes: Record<string, MeSigned> = {};
    for (const [d, x] of [...this.who]) if (x.business === w.business && x.place === w.place) { boxes[d] = `${d}|${x.since}|${set}|${x.areas.join(",")}`   /* every key set since it joined, as the cloud does: it may have missed one */; passes[d] = this.pass(d, x.business, x.place, x.areas); }
    const n: MeNotice = { business: w.business, place: w.place, key_set: set, made: this.now(), boxes, passes }; return this.sign(n);
  }
  /** One answer for one packet, however many devices bring it. */
  take = (p: MeCarried): MeSigned | null => {
    this.seen++; const had = this.answers.get(p.id); if (had) return had; const b = p.body.slice(16); let text: string | null = null;
    if (msPrint(b).slice(0, 16) === p.body.slice(0, 16)) { const x = JSON.parse(b) as { to: string; text: string }; if (x.to === "cloud") text = x.text; }
    if (text === null) return null;   // a changed copy gets no word at all, so it never spoils the good one
    const ok = !this.refuse(text); if (ok) this.got.push({ id: p.id, text }); const a: MeAnswer = { id: p.id, ok, at: this.now() }, s = this.sign(a); this.answers.set(p.id, s); return s;
  };
}
