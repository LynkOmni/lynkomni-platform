/** The sending office: writes an email down in the way out, carries what is due, seals it at the door, and tells the mailbox what became of it. */
import type { Far, Outgoing } from "./post.js";
import type { Company } from "./company.js"; import type { Mailbox } from "./mailbox.js";
import type { Answer, Load, Outbox } from "./outbox.js";
import type { Blobs } from "./store.js";
import { parts, sign, type Seal } from "./dkim.js";
import { sha256Hex, utf8 } from "./bytes.js";
import { domainOf } from "./address.js"; import { mustLine } from "./house.js";
import { readMail } from "./mime.js";

/** Takes one load to one place and says what happened to every person in it. */
export interface Carrier { /** It can be told to use a locked line only. */ readonly locks?: boolean; carry(l: Load, raw: Uint8Array): Promise<Answer[]> }
export interface OfficeWorld { blobs: Blobs; carrier: Carrier; seals(company: string, domain: string): Promise<Seal[]>; outbox(company: string, lane: string): Far<Outbox>; company(id: string): Far<Company>; mailbox(company: string, id: string): Far<Mailbox>; ready(company: string, lane: string): Promise<void>; wake(company: string, mailbox: string): Promise<void> }
export type Gone = { address: string; code: number; words: string };
export const laneOf = (mailbox: string): string => mailbox || "_team";

export class Office {
  constructor(private w: OfficeWorld) {}
  async send(company: string, m: Outgoing, now: number): Promise<void> {
    const lane = laneOf(m.mailbox), box = this.w.outbox(company, lane); if (await box.has(m.key)) return;
    const raw = m.raw, at = `co/${company}/out/${await sha256Hex(utf8(m.key))}`;
    await this.w.blobs.put(at, raw); await box.add({ key: m.key, mailbox: m.mailbox, from: m.from, to: m.to, raw: at, size: raw.length }, now); await this.w.ready(company, lane);
  }
  /** The seal is for the domain a reader sees, and only when that domain is ours. An email passed on for a stranger keeps his own seal. It is put on at the door, at every try: so an email that waited while a key was changed leaves with the new one. */
  private async sealed(company: string, raw: Uint8Array, now: number): Promise<Uint8Array> { const seals = await this.w.seals(company, domainOf(readMail(raw.subarray(0, raw.length - parts(raw).body.length)).from[0]?.address ?? "")); return seals.length ? sign(raw, seals, now) : raw; }
  /** Another service sent an email back after it had taken it. Whom this way out doesn't know any more is given back. */
  async back(company: string, mailbox: string, family: string, gone: Gone[]): Promise<Gone[]> { const lane = laneOf(mailbox), had = new Set(await this.w.outbox(company, lane).back(`post:${family}`, gone)); if (had.size) await this.w.ready(company, lane); return gone.filter((g) => !had.has(g.address)); }
  /** Carries everything that is due now. Returns how many people's copies were tried. */
  async work(company: string, lane: string, now: number, most = 200): Promise<number> {
    const box = this.w.outbox(company, lane); let n = 0;
    while (n < most) {
      const loads = await box.take(now); if (!loads.length) break; const rule = this.w.carrier.locks ? await this.w.company(company).lineRule() : null, seen = new Map<string, boolean>(), ready = new Map<string, Promise<Uint8Array | null>>(), get = (at: string): Promise<Uint8Array | null> => { let p = ready.get(at); if (!p) { p = this.w.blobs.get(at).then((b) => b && this.sealed(company, b, now)); ready.set(at, p); } return p; };
      await Promise.all(loads.map(async (l) => {
        let said: Answer[]; const later = (words: string): Answer[] => l.to.map((address) => ({ address, how: "later", code: 0, words }));
        try { const raw = await get(l.raw); said = raw ? await this.w.carrier.carry(rule && mustLine(rule, l.domain) ? { ...l, must: true } : l, raw) : later("email_missing"); } catch (e) { said = later(e instanceof Error ? e.message : String(e)); }
        for (const a of said) if (a.locked !== undefined) seen.set(l.domain, a.locked); const heard = new Set(said.map((a) => a.address)); await box.answered(l.out, [...said, ...later("no_answer").filter((a) => !heard.has(a.address))], now); n += l.to.length;
      })); if (seen.size) await this.w.company(company).linesSeen([...seen].map(([domain, locked]) => ({ domain, locked })), now);
    }
    for (let news = await box.toTell(); news.length; news = await box.toTell()) for (const t of news) {
      const family = /^(?:post|climb):([0-9a-f]{32})/.exec(t.key)?.[1];
      if (family && t.mailbox) await this.w.mailbox(company, t.mailbox).news(family, t.news.map((x) => ({ address: x.address, state: x.state, code: x.code, words: x.words, ...(x.locked === undefined ? {} : { locked: x.locked }) })), now), await this.w.wake(company, t.mailbox);
      await box.told({ out: t.out, news: t.news, over: t.over }, now);
    }
    for (let t = await box.tally(); t; t = await box.tally()) { await this.w.company(company).went(lane, t.rows, now); await box.tallied(t); }
    for (let done = await box.spent(); done.length; done = await box.spent()) for (const d of done) { await this.w.blobs.del(d.raw); await box.dropped(d.out); }
    return n;
  }
}
