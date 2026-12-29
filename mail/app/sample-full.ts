/** The full lock in the made-up mail: real keys, made in the page when it opens, for invented people. Nothing leaves the page. */
import type { Answer, Ask, FileChip } from "./door.js"; import type { SampleDoor } from "./sample.js"; import type { Drawer } from "./kept.js"; import { FullKeys, wayFor } from "./fullkeys.js"; import { certOf, makeOwn, readCert } from "../src/pgp.js"; import type { KnownKey, OwnKey } from "../src/keys.js";
const DAY = 86_400_000, ME = "ama@group.example", PEOPLE = ["greta@olsenlaw.example", "nadia@harbourfoods.example", "mei@northbay.example", "zoe@elsewhere.example", "kofi@group.example"];
/** Whether the made-up company lets people use it. */
export const FULL_ON: { on: boolean; /** The made-up people have their keys. */ ready: Promise<unknown> } = { on: true, ready: Promise.resolve() };
export function sampleFullAsk(door?: SampleDoor): (name: string, a: Record<string, unknown>) => Answer | null {
  let key: OwnKey | null = null; const known = new Map<string, KnownKey[]>(), v = (x: unknown = null): Answer => ({ v: x }), one = (a: Record<string, unknown>): KnownKey | undefined => known.get(String(a["address"]))?.find((k) => k.kind === a["kind"]), now = Date.now();
  const made = async (address: string): Promise<{ key: string; fp: string }> => { const o = await makeOwn(address.split("@")[0]!, address, now - 90 * DAY), c = await readCert(certOf(o), now); return { key: o.cert, fp: c.fp }; }, all = (): SampleDoor["all"] => door?.all ?? [];
  if (globalThis.crypto?.subtle) FULL_ON.ready = Promise.all([...PEOPLE.entries()].map(([i, address]) => made(address).then(async (x) => { known.set(address, [{ kind: "pgp", ...x, how: i === 4 ? "here" : i === 1 ? "web" : "mail", at: now - 20 * DAY, ends: 0, name: "", sure: i === 0 || i === 3, was: i === 2 ? "0".repeat(40) : "", next: i === 3 ? { ...await made(address), at: now - DAY } : null }]); for (const c of all()) for (const m of c.msgs) if (m.full && m.from.email === address) m.full.fp = x.fp; })));
  return (name, a) => {
    switch (name) {
      case "full.me": return v({ on: FULL_ON.on, key, name: "Ama Mensah", addresses: [ME, "ama.mensah@group.example"] }); case "full.me.set": key = { box: String(a["box"]), pub: String(a["pub"]), papers: (a["papers"] as string[] | undefined) ?? [], at: Date.now(), fp: "" }; return v({ fp: "" });
      case "full.me.fp": if (key) key.fp = String(a["fp"]); return v(); case "full.me.drop": key = null; return v();
      case "full.keys": return v(Object.fromEntries((a["to"] as string[]).map((x) => [x, structuredClone(known.get(x) ?? [])])));
      case "full.key.keep": { const x = String(a["address"]); if (!/-----BEGIN PGP PUBLIC|^[A-Za-z0-9+/=\s]{40,}$/.test(String(a["key"]))) return { error: "key_unreadable" }; known.set(x, [{ kind: "pgp", key: "", fp: "5a3e9c10b7d24f6681aa03c97e1d2b4f60c8e795", how: "hand", at: Date.now(), ends: 0, name: "", sure: false, was: "", next: null }]); return v(known.get(x)![0]); }
      case "full.key.sure": { const k = one(a); if (!k) return { error: "key_other" }; k.sure = !!a["on"]; if (k.sure) k.was = ""; return v(); } case "full.key.next": { const k = one(a); if (!k?.next) return { error: "key_other" }; Object.assign(k, { key: k.next.key, was: k.fp, fp: k.next.fp, sure: false, next: null }); return v(); }
      case "full.key.drop": known.set(String(a["address"]), []); return v(); case "run.full.set": FULL_ON.on = !!a["on"]; return v(); default: return null;
    }
  };
}
/** Keeps the made-up person's keys only in the page. Any well-formed code opens them again, because nobody was given one. */
class SampleKeys extends FullKeys { last = ""; override async save(s: Parameters<FullKeys["save"]>[0], code: string): Promise<Answer> { this.last = code; return super.save(s, code); } override open(): Promise<Answer> { return super.open(this.last); } }
export function sampleFull(ask: Ask, door: SampleDoor): FullKeys | undefined {
  if (!globalThis.crypto?.subtle) return undefined;
  const all = new Map<string, unknown>(), d: Drawer = { get: async (k) => all.get(k), put: async (k, x) => { all.set(k, x); }, del: async (k) => { all.delete(k); }, keys: async (f) => [...all.keys()].filter((k) => k.startsWith(f)), clear: async () => { all.clear(); } };
  const net: Ask = async (n, a) => { const r = await ask(n, a); if (n === "full.me.set" && !r.error) { const s = String(a?.["pub"] ?? ""), fp = (await readCert(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), Date.now())).fp; await ask("full.me.fp", { fp }); return { v: { fp } }; } return r; }, code = "SAMP-LEAA-BCDE-FGHJ-KMNP-QRST-UVWX", first = new SampleKeys(d, net), begun = (async () => { await first.me(); await first.save(await first.make(), code); })();
  const keys = new SampleKeys(d, async (n, a) => { if (n === "full.keys") await FULL_ON.ready; if (n === "full.me") await begun; return net(n, a); }); keys.last = code;
  const held = new Map<string, { html: string; files: FileChip[]; subject: string }>();
  keys.turned = (here) => { for (const c of door.all) for (const m of c.msgs) if (m.full) { const h = held.get(m.id); if (here && h) { m.html = h.html; m.files = h.files; c.subject = h.subject; m.full.state = "open"; held.delete(m.id); } else if (!here && !h) { held.set(m.id, { html: m.html, files: m.files, subject: c.subject }); m.html = ""; m.files = []; c.subject = "Fully locked email"; m.full.state = "shut"; } } };
  door.full = {
    open: async (id) => { const m = door.all.flatMap((c) => c.msgs).find((x) => x.id === id); if (!m?.full) return; const here = !!await keys.secrets(), k = (await keys.of("me", [m.from.email], true))[m.from.email]?.find((x) => x.fp === m.full!.fp); m.full.state = here ? "open" : "shut"; m.full.sure = !!k?.sure; }, draft: async () => ({ v: true }),
    turn: async (x, to) => { if (to) { x.full = true; delete x.lock; delete x.poll; } else delete x.full; return { v: true }; }, way: async (x, fresh) => { const l = await keys.of("me", [...x.to, ...x.cc, ...x.bcc], fresh); return { ...wayFor(l, false, Date.now()), keys: l }; },
  };
  return keys;
}
