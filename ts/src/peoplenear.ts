/** Chatting nearby without internet (LynkChat for people, piece 5): sealed messages travel from phone to phone. Every phone here only carries
 *  boxes: each is wrapped for one device, so the carrier learns neither the words nor who wrote to whom. The radios are LynkMesh's; when two
 *  phones are near each other it calls phMeet. Rules: catalog/people-chats.v1.json near. */
import { pzTag, pzUnwrap, pzWrap } from "./peoplecrypto.js";
import type { PzPair, PzWrapped } from "./peoplecrypto.js";
import { PEOPLE_CHATS } from "./peoplechats.generated.js";

const PHN = PEOPLE_CHATS.near, PHN_DAY = 1440;
export interface PhNearBox { id: string; w: PzWrapped; at: number; hops: number }
export class PhNear {
  private boxes = new Map<string, PhNearBox>(); private seen = new Map<string, number>(); private own = new Set<string>(); private givers = new Map<string, number>(); private n = 0;
  constructor(readonly phone: string) {}
  get size(): number { return this.boxes.size; }
  /** What this phone carries, as a thief of it would see it. */
  look(): string { return JSON.stringify([...this.boxes.values()]); }
  async put(ik: string, text: string, now: number): Promise<boolean> { const w = await pzWrap(ik, Math.floor(now / PHN_DAY), text), b: PhNearBox = { id: `${w.ek.slice(0, 24)}`, w, at: now, hops: 0 }; if (w.body.length > PHN.box_bytes) return false; this.tidy(now); this.boxes.set(b.id, b); this.own.add(b.id); this.seen.set(b.id, now); this.n += 1; return true; }
  /** Old boxes go by themselves. */
  tidy(now: number): void { const old = (at: number): boolean => now - at > PHN.hours * 60; for (const [id, b] of this.boxes) if (old(b.at)) { this.boxes.delete(id); this.own.delete(id); } for (const [id, at] of this.seen) if (old(at - 60)) this.seen.delete(id); }
  /** Boxes for this device: opened, taken out, and never opened twice. */
  async mine(me: PzPair, now: number): Promise<string[]> { this.tidy(now); const day = Math.floor(now / PHN_DAY), tags = new Set(await Promise.all([day + 1, day, day - 1, day - 2].map((d) => pzTag(me.pub, d)))), out: { at: number; t: string }[] = []; for (const b of [...this.boxes.values()]) if (tags.has(b.w.tag)) { this.boxes.delete(b.id); const t = await pzUnwrap(me, b.w); if (t !== null) out.push({ at: b.at, t }); } return out.sort((a, b) => a.at - b.at).map((x) => x.t); }
  /** What this phone offers another: its owner's own first, then the freshest; never what has travelled too far. */
  offer(now: number): PhNearBox[] { this.tidy(now); return [...this.boxes.values()].filter((b) => b.hops < PHN.hops).sort((a, b) => Number(this.own.has(b.id)) - Number(this.own.has(a.id)) || b.at - a.at); }
  /** Takes a box from another phone. One giver can never fill a phone, and a box seen before is not taken again. */
  take(b: PhNearBox, giver: string, now: number): boolean {
    const day = `${giver}|${Math.floor(now / PHN_DAY)}`, had = this.givers.get(day) ?? 0; if (this.seen.has(b.id) || had >= PHN.from_one_giver_a_day || typeof b.w?.body !== "string" || b.w.body.length > PHN.box_bytes || b.id !== b.w.ek.slice(0, 24) || b.at > now + 10 || now - b.at > PHN.hours * 60 || b.hops >= PHN.hops) return false;
    if (this.boxes.size >= PHN.carry) { const old = [...this.boxes.values()].filter((x) => !this.own.has(x.id)).sort((x, y) => x.at - y.at)[0]; if (!old || old.at >= b.at) return false; this.boxes.delete(old.id); }
    this.givers.set(day, had + 1); this.seen.set(b.id, now); this.boxes.set(b.id, { ...b, hops: b.hops + 1 }); return true;
  }
}
/** Two phones near each other: each hands the other what it has not seen. How many boxes went over. */
export function phMeet(a: PhNear, b: PhNear, now: number): number { let n = 0; const x = a.offer(now), y = b.offer(now); for (const [from, to, list] of [[a, b, x], [b, a, y]] as const) { let k = 0; for (const box of list) { if (k >= PHN.a_meeting) break; if (to.take(box, from.phone, now)) { k += 1; n += 1; } } } return n; }
