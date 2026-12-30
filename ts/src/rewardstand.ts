/** The LynkRewards stand on a counter (emulator rewards.stand; catalog/rewards.v1.json stand): the port of core/reward_stand.py and
 *  services/reward_stand.py on the same members and points as ts/src/rewardslive.ts. The stand never learns a name: the member's own phone
 *  reads its code and says yes there, and a person with no phone takes a paper card that is worth what is on it, like cash. */
import { RW, rwAddDays, rwBalance, rwTake } from "./rewardslive.js";
import type { LiveRewards, RwLot, RwMember, RwProgramme, RwRes } from "./rewardslive.js";

/** Where the phone reads the stand's code: the code travels after the #, which no server ever sees. */
export const RS_READ_AT = `account.lynkomni.com${RW.stand.phone_path}`;
const RW_STD = RW.stand, RS_LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
/** A card's code as typed or read, or null when it cannot be one. */
export function rsClean(text: string): string | null { const x = text.toUpperCase().replace(/[ -]/g, ""); return x.length === RW_STD.card_letters && [...x].every((c) => RS_LETTERS.includes(c)) ? x : null; }
export const rsPrinted = (code: string): string => code.match(/.{1,4}/g)!.join("-");
export const rsCodeOpen = (made: number, used: boolean, now: number): boolean => !used && made <= now && now < made + RW_STD.code_seconds;
export const rsLocked = (wrong: readonly number[], now: number): boolean => wrong.filter((t) => t > now - RW_STD.wrong_minutes * 60).length >= RW_STD.wrong_most;
type RsHas = Pick<RwMember, "lots" | "stamps" | "debt">;
/** What a member has after a paper card is put into their own account. */
export function rsJoinCard(to: RsHas, card: RsHas, p: RwProgramme, day: string): RsHas & { full: string[] } {
  const lots: RwLot[] = [...to.lots, ...card.lots].map((x) => ({ ...x })), stamps = { ...to.stamps }, full: string[] = [];
  for (const c of p.stamps ?? []) { const n = (to.stamps[c.id] ?? 0) + (card.stamps[c.id] ?? 0); for (let i = 0; i < Math.floor(n / c.need); i++) full.push(c.reward); stamps[c.id] = n % c.need; }
  const debt = to.debt + card.debt, pay = Math.min(debt, rwBalance(lots, day)); if (pay) rwTake(lots, pay, day); return { lots, stamps, debt: debt - pay, full };
}

export class LiveRewardStand {
  private shows: { code: string; at: number; used: boolean } | null = null; private who: { person: string; last: number } | null = null; private wrong: number[] = []; private cards = 0;
  constructor(readonly R: LiveRewards, private readonly now: () => number, private readonly day: () => string, private readonly rand: (n: number) => string, private readonly online: () => boolean, private readonly redeem: (person: string, reward: string, day: string) => RwRes = (a, b, c) => R.redeem(a, b, c)) {}
  /** The code on the screen; a new one when the last was used or its time is over. */
  code(): string { if (!this.shows || !rsCodeOpen(this.shows.at, this.shows.used, this.now())) this.shows = { code: this.rand(24), at: this.now(), used: false }; return this.shows.code; }
  /** The person's yes on their own phone opens their visit here; it joins them if they were not a member. */
  sayYes(person: string, name: string, code: string, yes: boolean): RwRes {
    if (yes !== true) return { ok: false, why: "yes" }; if (!this.online()) return { ok: false, why: "offline" }; const v = this.shows; if (!v || v.code !== code || !rsCodeOpen(v.at, v.used, this.now())) return { ok: false, why: "code" };
    const r = this.R.join(person, name, true, this.day()); if (r.ok) { v.used = true; this.who = { person, last: this.now() }; } return r;
  }
  /** A card for a person with no phone: its code is printed once. Works offline. */
  newCard(): RwRes & { code?: string } { if (this.cards >= RW_STD.cards_a_day) return { ok: false, why: "cards" }; const code = this.rand(RW_STD.card_letters), r = this.R.join(`card:${code}`, "", true, this.day()); if (!r.ok) return r; this.cards += 1; this.who = { person: `card:${code}`, last: this.now() }; return { ...r, code: rsPrinted(code) }; }
  readCard(text: string): RwRes {
    const t = this.now(); if (rsLocked(this.wrong, t)) return { ok: false, why: "locked" }; const c = rsClean(text), who = `card:${c}`; if (!c || !this.R.of(who)) { this.wrong.push(t); return { ok: false, why: "card" }; } this.who = { person: who, last: t }; return { ok: true };
  }
  /** On the person's own phone: the card's points go into their account, and the card is empty. */
  keepCard(person: string, name: string, text: string, yes: boolean): RwRes {
    if (yes !== true) return { ok: false, why: "yes" }; const c = rsClean(text), card = c ? this.R.of(`card:${c}`) : undefined, d = this.day(); if (!card) return { ok: false, why: "card" };
    const r = this.R.join(person, name, true, d); if (!r.ok) return r; const x = this.R.of(person)!, j = rsJoinCard(x, card, this.R.programme, d); x.lots = j.lots; x.stamps = j.stamps; x.debt = j.debt; card.lots = []; x.log = [...(x.log ?? []), ...(card.log ?? [])].slice(-RW.log.most);
    for (const v of this.R.vouchers.values()) if (v.member === card.id) v.member = x.id; for (const v of this.R.sales.values()) if (v.member === card.id) v.member = x.id;
    for (const what of j.full) this.R.voucher(x, what, "stamps", rwAddDays(d, RW.stamps.reward_days)); this.R.leave(card.person); if (this.who?.person === card.person) this.who = null; return { ok: true };
  }
  /** Whose visit it is, for the rules only; the screen never shows it. */
  get visit(): { m: RwMember; card: boolean } | null { const w = this.who; if (!w) return null; const m = this.R.of(w.person); if (!m || this.now() >= w.last + RW_STD.idle_seconds) { this.who = null; return null; } return { m, card: w.person.startsWith("card:") }; }
  /** Seconds until the visit ends by itself. */
  get left(): number { return this.visit ? Math.max(0, this.who!.last + RW_STD.idle_seconds - this.now()) : 0; }
  stay(): void { if (this.visit) this.who!.last = this.now(); }
  /** A reward costs points only when the cloud can say they are still there. */
  take(reward: string): RwRes { const v = this.visit; if (!v) return { ok: false, why: "code" }; if (!this.online()) return { ok: false, why: "offline" }; this.stay(); return this.redeem(v.m.person, reward, this.day()); }
  end(): void { this.who = null; this.shows = null; }
}
