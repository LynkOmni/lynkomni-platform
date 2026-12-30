/** Brings emails over from another mail service: one after the other into the mailbox, quietly. No rule runs, nothing is answered or passed on, no phone rings, and each keeps its own date. */
import type { MailboxInfo } from "./company.js"; import { MailError } from "./company.js";
import type { Far, World } from "./post.js"; import type { Mailbox } from "./mailbox.js";
import { NO_PROOF, toParcel } from "./parcel.js";
import { plain } from "./address.js";
import type { Marks } from "./bring.js"; import type { OnPaper } from "./paper.js";
import { OldBox, OldError, oldHosts, type Dial, type OldFolder } from "./old.js";
import { lockWords, openWords, type OldHome } from "./moves.js";
import type { Dns } from "./dns.js";

const NOBODY = "nobody@unknown.invalid"; type Rooms = Pick<World, "company" | "keeper"> & { mailbox(company: string, id: string): Far<Mailbox> };
/** The marker first, then the email, then the mailbox, as with every email: at each point in between, trying again puts it right. */
export async function bringOne(w: Rooms, company: string, me: MailboxInfo, move: string, raw: Uint8Array, marks: Marks, mine: string[], now: number, paper?: OnPaper, fresh = false): Promise<"got" | "same" | "bad"> {
  let p; try { p = (await toParcel(raw, NOBODY, NO_PROOF, now)).parcel; } catch { return "bad"; } if ((p.from.address === NOBODY || !p.from.address.includes("@")) && !p.subject && !p.words.trim() && !p.files.length) return "bad";
  if (p.from.address === NOBODY) p.from = { ...p.from, address: "" }; const k = w.keeper(company, me.branch), key = k.key(p.family); await k.hold(key, me.id, now); await k.save(key, raw);
  return w.mailbox(company, me.id).bring({ ...p, raw: key, bounce: "" }, { ...marks, mine: marks.place === "sent" || mine.includes(plain(p.from.address)), move, now, ...(paper ? { paper } : {}), ...(fresh ? { fresh } : {}) });
}

export interface OldSeen { id: string; host: string; parts: { n: number; way: string[]; use: string; count: number }[] }
const wrong = (e: unknown): never => { throw e instanceof OldError ? new MailError(e.why === "login" ? "old_login" : e.why === "server" || e.why === "words" ? "old_server" : "old_line", "") : e; };
/** Tries the old sign-in and says which folders lie there. Nothing comes over yet. */
export async function lookOld(x: { w: Rooms; company: string; me: MailboxInfo; dial: Dial | undefined; dns: Pick<Dns, "mx">; now: number }, address: string, password: string, host: string): Promise<OldSeen> {
  if (!x.dial) throw new MailError("old_off", ""); const box = x.w.mailbox(x.company, x.me.id), l = host ? [host] : await oldHosts(address, x.dns); if (l === "microsoft") throw new MailError("old_microsoft", ""); await box.moveLook(x.now); let last: unknown = new OldError("line");
  for (const h of l.slice(0, 3)) {
    let old: OldBox; try { old = await OldBox.open(x.dial, h, address, password); } catch (e) { last = e; if (e instanceof OldError && e.why === "login") break; continue; }
    try { const parts = (await old.folders()).map((f: OldFolder) => ({ ...f, last: 0, valid: 0, over: false })), locked = await lockWords(password), id = await box.moveStart("sign-in", address, x.now, 0, { host: h, user: address, box: locked.box, parts }); await x.w.company(x.company).keepKey(id, locked.key, x.now); return { id, host: h, parts: parts.map((p, n) => ({ n, way: p.way, use: p.use, count: p.count })) }; } catch (e) { return wrong(e); } finally { old.end(); }
  }
  return wrong(last);
}
export const ROUND = { emails: 100, bytes: 60 * 1024 * 1024, ms: 20_000 };
/** One round: signs in again, brings the next emails and writes down how far it came. A line that broke goes on behind the last email that came. */
export async function bringRound(w: Rooms & { dial?: Dial }, company: string, me: MailboxInfo, id: string, now: number, clock: () => number = Date.now): Promise<void> {
  const box = w.mailbox(company, me.id), co = w.company(company), m = await box.moveOne(id); if (m.state !== "going" && m.state !== "follows") return; const old: OldHome | null = await box.moveOld(id), key = await co.keyOf(id); const again = m.state === "follows"; if (!old || !key || !w.dial) { await box.moveSet(id, again ? "done" : "failed", now, "old_login"); return; } if (again) for (const p of old.parts) p.over = false;
  const mine = [me.address, plain(old.user), ...await co.addressesOf(me.id)], began = clock(); let n = 0, size = 0, line: OldBox;
  try { line = await OldBox.open(w.dial, old.host, old.user, await openWords(old.box, key)); } catch (e) { if (e instanceof OldError && e.why === "login") { await box.moveSet(id, again ? "done" : "failed", now, "old_login"); await co.dropKey(id); return; } await box.moveNote(id, "old_line"); throw e; }
  try {
    for (const p of old.parts) {
      if (p.over) continue; let r; try {
        r = await line.read(p, p.last, p.valid, async (x, valid) => { const how = x.raw ? await bringOne(w, company, me, id, x.raw, x.marks, mine, now, undefined, again) : "bad"; if (how === "bad") await box.moveCount(id, "bad", 1); n++; size += x.size; p.last = x.uid; p.valid = valid; return n < ROUND.emails && size < ROUND.bytes && clock() - began < ROUND.ms; });
      } catch (e) { if (e instanceof OldError && e.why === "folder") { p.over = true; await box.moveCount(id, "bad", p.count); continue; } throw e; }
      p.last = r.last; p.valid = r.valid; p.over = r.over; if (!r.over) break;
    }
    if (again) await box.moveLooked(id, old, now); else await box.moveOn(id, old, now); if (["done", "failed", "undone"].includes((await box.moveOne(id)).state)) await co.dropKey(id);
  } catch (e) { if (n) await box.moveKept(id, old); await box.moveNote(id, "old_line"); throw e; } finally { line.end(); }
}
