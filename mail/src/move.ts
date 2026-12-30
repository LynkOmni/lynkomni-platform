/** Brings emails over from another mail service: one after the other into the mailbox, quietly. No rule runs, nothing is answered or passed on, no phone rings, and each keeps its own date. */
import type { MailboxInfo } from "./company.js"; import { MailError } from "./company.js";
import type { Far, World } from "./post.js"; import type { Mailbox } from "./mailbox.js";
import { NO_PROOF, toParcel } from "./parcel.js";
import { plain } from "./address.js";
import type { Marks } from "./bring.js"; import type { OnPaper } from "./paper.js";
import { OldBox, OldError, oldHosts, type Dial, type OldFolder } from "./old.js";
import { lockWords, openWords, type OldHome } from "./moves.js"; import { forgetWords, openFirm, type OldFirm, type OldReader } from "./oldfirm.js"; import { oldCals, oldCards } from "./oldbook.js"; import { LANES, type HouseState } from "./oldmoves.js"; import { readIcs } from "./ics.js"; import { folderMarks } from "./bring.js";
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
export const ROUND = { emails: 100, bytes: 60 * 1024 * 1024, ms: 20_000 }; type Bringer = Rooms & Pick<World, "registry" | "wake" | "talk" | "lanes"> & { dial?: Dial };
/** The key to a company's whole old mail, put together from its two halves. */
export async function firmOf(w: Pick<World, "registry" | "company">, company: string): Promise<OldFirm | null> { const box = await w.company(company).oldBox(), key = box ? await w.registry().oldKey(company) : ""; if (!box || !key) return null; try { return JSON.parse(await openWords(box, key)) as OldFirm; } catch { return null; } }
/** Contacts and calendars come first, because people miss them first. */
async function books(w: Bringer, company: string, me: MailboxInfo, f: OldFirm, user: string, now: number): Promise<{ people: number; events: number }> {
  const box = w.mailbox(company, me.id), x = { talk: w.talk!, now }, out = { people: 0, events: 0 }, cards = await oldCards(f, user, x); for (let i = 0; i < cards.length; i += 500) { const { v } = await box.takeBook(cards.slice(i, i + 500), now); out.people += v.added + v.joined + v.same; }
  for (const c of await oldCals(f, user, x)) { const { events } = readIcs(c.ics, await box.calHome("", now)); if (!events.length) continue; const name = c.name.slice(0, 100), id = !name ? "main" : (await box.cals(now)).cals.find((y) => y.name.toLowerCase() === name.toLowerCase())?.id ?? await box.calSave({ name }, now); for (let i = 0; i < events.length; i += 2000) await box.calBring(events.slice(i, i + 2000), id, now); out.events += events.length; } return out;
}
/** One round: signs in again, brings the next emails and writes down how far it came. A line that broke goes on behind the last email that came, and right away when some came: only a line that brings nothing waits longer and longer. After five days without anything (`last`) it is given up, and the person or the admin is told and can let it go on. */
export async function bringRound(w: Bringer, company: string, me: MailboxInfo, id: string, now: number, last = false, clock: () => number = Date.now): Promise<void> {
  const box = w.mailbox(company, me.id), co = w.company(company), m = await box.moveOne(id); if (m.state !== "going" && m.state !== "follows") return; const old: OldHome | null = await box.moveOld(id), firm = old?.firm === true, key = firm ? "" : await co.keyOf(id), again = m.state === "follows", got: { people?: number; events?: number } = {};
  /** The admin sees how far this one is, says whether it may go on, and the next ones start. */
  const tell = async (): Promise<void> => {
    if (!firm) return; const n = await box.moveOne(id); if (!await co.oldTold(me.id, { state: n.state as HouseState, all: n.all, got: n.got, same: n.same, bad: n.bad, ...got, why: n.why || (old?.books === "shut" ? "old_book" : "") }, now) && (n.state === "going" || n.state === "follows")) await box.moveSet(id, n.state === "follows" ? "done" : "stopped", now);
    const l = await co.oldNext(me.id, w.lanes ?? LANES, now); if (l.length) { const { follow } = await co.oldSeen(); for (const x of l) { await w.mailbox(company, x.mailbox).moveFirm(x.address, follow, now); await w.wake(company, x.mailbox); } }
  };
  const over = async (why: string): Promise<void> => { await box.moveSet(id, again ? "done" : "failed", now, why); if (!firm) await co.dropKey(id); await tell(); }, house = firm ? await firmOf(w, company) : null;
  if (firm) { const is = (await co.oldOne(me.id))?.state; if (is === "stopped" || is === "done") { await box.moveSet(id, again ? "done" : "stopped", now); return; } }
  if (!old || !w.dial || (firm ? !house || !w.talk : !key)) { await over("old_login"); return; } if (again) for (const p of old.parts) p.over = false;
  const mine = [me.address, plain(old.user), ...await co.addressesOf(me.id)], began = clock(); let n = 0, size = 0, line: OldReader;
  try {
    line = house ? await openFirm(house, old.user, { talk: w.talk!, dial: w.dial, now }) : await OldBox.open(w.dial, old.host, old.user, await openWords(old.box, key));
    if (house && !old.parts.length) { await tell(); if ((await box.moveOne(id)).state !== "going") { line.end(); return; } let l: OldFolder[]; try { l = await line.folders(); } catch (e) { line.end(); throw e; } old.parts = l.filter((f) => !["trash", "spam"].includes(folderMarks(f.way, f.use).place)).map((f) => ({ ...f, last: 0, valid: 0, over: false })); await box.moveParts(id, old, old.parts.reduce((a, p) => a + p.count, 0)); }
  } catch (e) { if (house) forgetWords(); if (e instanceof OldError && e.why === "login") { await over("old_login"); return; } if (last) { await over("old_line"); return; } await box.moveNote(id, "old_line"); await tell(); throw e; }
  try {
    if (house && !old.books) { try { Object.assign(got, await books(w, company, me, house, old.user, now)); old.books = "in"; } catch (e) { if (!(e instanceof OldError) || e.why === "line") throw e; old.books = "shut"; } await box.moveKept(id, old); }
    for (const p of old.parts) {
      if (p.over) continue; let r; try {
        r = await line.read(p, p.last, p.valid, async (x, valid) => { const how = x.raw ? await bringOne(w, company, me, id, x.raw, x.marks, mine, now, undefined, again) : "bad"; if (how === "bad") await box.moveCount(id, "bad", 1); n++; size += x.size; p.last = x.uid; p.valid = valid; return n < ROUND.emails && size < ROUND.bytes && clock() - began < ROUND.ms; });
      } catch (e) { if (e instanceof OldError && e.why === "folder") { p.over = true; await box.moveCount(id, "bad", p.count); continue; } throw e; }
      p.last = r.last; p.valid = r.valid; p.over = r.over; if (!r.over) break;
    }
    if (again) await box.moveLooked(id, old, now); else await box.moveOn(id, old, now); if (!firm && ["done", "failed", "undone"].includes((await box.moveOne(id)).state)) await co.dropKey(id); await tell();
  } catch (e) { if (house && e instanceof OldError && e.why === "login") forgetWords(); if (n && !again && e instanceof OldError && e.why === "line") { await box.moveOn(id, old, now); await box.moveNote(id, "old_line"); await tell(); return; } if (last) { await over("old_line"); return; } if (n) await box.moveKept(id, old); await box.moveNote(id, "old_line"); await tell(); throw e; } finally { line.end(); }
}
