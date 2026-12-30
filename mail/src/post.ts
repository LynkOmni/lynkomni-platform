/** The post room: takes an email in, finds everyone it is for, keeps it, and then does the jobs the mailboxes wrote down. It holds
 * nothing itself. An email is accepted only after it is safely kept; when anything goes wrong before that, the sender is asked to try
 * again, and trying again never makes a second copy. */
import { FROM_CHAT } from "./chats.js"; import type { RegionState } from "./region.js";
import { linksIn, placeOf, pressable, houseOf } from "./links.js"; import { linkSigns, signsOf, wordSigns } from "./rings.js";
import { siteOf } from "./ownlook.js";
import type { AutoMail, AutoNo, AutoSaid } from "./named.js"; import { ownerWords, trustMail, type TrustMail } from "./trust.js"; import { withMail } from "./withmail.js"; import { reportsIn } from "./namereport.js"; import { languageOf } from "./language.js"; import { freshWords } from "./promise.js"; import type { WorkHouse } from "./work.js";
import { turned } from "./turn.js";
import { linkTo } from "./place.js"; import { POLL, pollAgain, pollPart, type PollAsked } from "./poll.js";
import type { Dial } from "./old.js"; import type { Talk } from "./sso.js"; import { bringRound } from "./move.js"; import { MailError, type Company, type MailboxInfo, type Registry } from "./company.js";
import { readIcs, type IcsFile } from "./ics.js";
import { bookedLetter, bookLetter, type BookNews } from "./booking.js"; import { LINES, READS, type Arrival, type Job, type Mailbox, type Mark } from "./mailbox.js"; import { seeInto } from "./see.js";
import type { Keeper } from "./store.js";
import type { Gone } from "./office.js"; import { moanIn } from "./doctor.js"; import { MAX_HOPS, NO_PROOF, PASSED, addTop, toParcel, type Proof } from "./parcel.js";
import { addressesIn, type Letter, type LetterRow, type Trip } from "./letter.js";
import { htmlWords, readMail } from "./mime.js";
import { isTicket, ticketsIn, withTicket, type HelpDesk } from "./ticket.js";
import { clean, escapeText } from "./clean.js";
import { makeSignature } from "./signature.js";
import { PHOTO_MOST, readPicture } from "./picture.js";
import { judge, looksLikeBill } from "./guard.js";
import { buildMail } from "./build.js";
import { domainOf, plain, type Person } from "./address.js";
import { REACTION, seenPart, whoGets } from "./small.js"; import { keyLine } from "./keyline.js"; import { hex, randomName, sha256Hex, utf8 } from "./bytes.js"; import { codeMail, lockMail } from "./lock.js"; import { tradeStops, type StopHouse } from "./stops.js"; import { staffLooked } from "./linked.js";
import { printOf } from "./sealed.js"; import { lureOf } from "./drill.js"; import { gist } from "./learnt.js"; import { ALIKE_NIGHT, askAlike } from "./alike.js"; import type { Dns } from "./dns.js"; import { readable } from "./twin.js"; import { markHeads, markOn, markStays, type Marked, type Secrecy } from "./secrecy.js"; import { kindsOf, leakLook, type LeakSeen } from "./leaks.js"; import { CHECK_AGAIN, checkBackMail, checkMail } from "./check.js"; import { MUST_AGAIN } from "./must.js"; import { doingsOf, flowFor, type FlowDo } from "./house.js";

/** The same thing, somewhere else: on Cloudflare every mailbox and company is a small machine of its own, so each call is a message. */
export type Far<T> = { [K in keyof T as T[K] extends (...a: never[]) => unknown ? K : never]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
/** What one letter would meet on its way out of the company. */
export async function wayOut(co: Far<Company>, l: { from: string; name: string; to: Person[]; cc: Person[]; subject: string; words: string; files: { name: string; inline?: boolean; size: number }[]; all: string[] }): Promise<FlowDo[]> { const flows = await co.outFlows({ from: l.from, to: l.all, words: `${l.subject}\n${l.words}\n${[...l.to, ...l.cc].map((x) => x.address).join(" ")}` }); return flows.length ? doingsOf(flowFor(flows, "out", { from: { name: l.name, address: l.from }, to: l.to, cc: l.cc, subject: l.subject, words: l.words, files: l.files, size: l.files.reduce((t, f) => t + f.size, l.words.length), list: "", machine: "" }, (await co.domains()).map((d) => d.name), l.all)) : []; }
/** The same for a letter as it stands in the mailbox. */
export const wayOutOf = (co: Far<Company>, me: { name: string; address: string }, l: Letter): Promise<FlowDo[]> => wayOut(co, { from: plain(l.from) || me.address, name: me.name, to: l.to, cc: l.cc, subject: l.subject, words: l.text || htmlWords(l.html), files: l.files.map((f) => ({ name: f.name, inline: f.cid !== undefined, size: f.size })), all: addressesIn(l) });
/** Mail that leaves for the rest of the world. `key` names it, and the same key is never sent twice. */
export interface Outgoing { key: string; mailbox: string; from: string; to: string[]; raw: Uint8Array }
export interface Regions { list: readonly string[]; of(company: string, fresh?: boolean): Promise<RegionState>; go(company: string, to: string): Promise<void> }
export interface World {
  /** The internet's address book, for names that look like ours. */ dns?: Dns;
  registry(): Far<Registry>; company(id: string): Far<Company>; mailbox(company: string, id: string): Far<Mailbox>; keeper(company: string, branch: string): Keeper;
  send(company: string, m: Outgoing): Promise<void>; /** Another service sent an email back later. Gives whom the way out doesn't know. */ back?(company: string, mailbox: string, family: string, gone: Gone[]): Promise<Gone[]>; alert(company: string, mailbox: string, family: string, vip: boolean, only?: { people?: string[]; key: string; /** An event of the calendar, not an email. */ event?: boolean; task?: boolean; /** An email the clock brings back to mind. */ mail?: boolean; /** The page for today. */ today?: boolean; /** An ordinary new email, told only to those who work now. */ fresh?: boolean }): Promise<void>;
  /** The help desk of this mailbox's business. Null when it has none, or its plan has no tickets; an error when it can't be reached just now, and then it is asked again. */
  desk?(company: string, mailbox: string): Promise<HelpDesk | null>;
  /** The list of the business outside its mail, of everybody who stopped its offers. Null when there is none beside this mail. */
  stops?(company: string): Promise<StopHouse | null>;
  /** The services an email can become work in. Null when there is none beside this mail. */
  work?(company: string): Promise<WorkHouse | null>;
  /** The domains of the business's other services, whose alerts may be sent on by their kind. None: every alert arrives where it was written to. */
  alertsFrom?: string[];
  /** Has this company's plan this function? Left out: it has every one. */ has?(company: string, fn: string): Promise<boolean>;
  /** Reads the words in a picture of a paper, for the look for leaks. */ eyes?(company: string, p: { bytes: Uint8Array; type: string }): Promise<string | null>; /** Where the big mail services send their daily reports about who writes in our names. */ reports?: string;
  /** The web address of this app, for the links in emails. */ site?: string; /** A locked line to an old mail service. Left out: nobody can bring their mail with a sign-in. */ dial?: Dial;
  /** Asks a service on the web and reads its answer. Left out: no company can bring its whole old mail. */ talk?: Talk; /** How many mailboxes move in at the same moment, for each company. */ lanes?: number;
  /** How many people outside this whole app may write to in a day. Left out: as many as it likes. */ dayMost?: number | undefined; /** How many days this company's plan keeps the record of actions; null: always. */ recordDays?(company: string): Promise<number | null>; /** How many days the time machine of its plan goes back, 0 for none; null: a year. */ pastDays?(company: string): Promise<number | null>; /** Says to the store of the large files whether a case holds this mailbox. */ hold?(company: string, mailbox: string, on: boolean): Promise<void>;
  /** The regions in which this server can keep a company's mail. Left out: there is only one place, and nothing to choose. */ regions?: Regions;
  /** Tells the host that this mailbox has work to do now. */
  wake(company: string, mailbox: string): Promise<void>;
}
export interface Incoming { from: string; to: string[]; raw: Uint8Array; proof: Proof; at: number }
export type Reply = { ok: true; family: string; copies: number } | { ok: false; again: boolean; code: number; why: "unknown" | "too_large" | "loop" | "busy" | "nobody" | "rule" | "shut"; text: string };
const no = (code: number, why: Exclude<Reply, { ok: true }>["why"], text: string): Reply => ({ ok: false, again: code < 500, code, why, text });
export const MAX_MAIL = 40 * 1024 * 1024;

/** The calendar file in an email: the part made for calendars first, else a file with that ending. */
export function inviteIn(raw: Uint8Array, home: string): IcsFile | null { const l = readMail(raw).files, f = l.find((x) => x.type === "text/calendar" && x.bytes.length) ?? l.find((x) => /\.ics$/i.test(x.name)); if (!f || f.bytes.length > 20_000_000) return null; const got = readIcs(new TextDecoder().decode(f.bytes), home); return got.events.length ? got : null; }

/** Takes an email back from everybody who has their mailbox on this system and has not opened it, also where it climbed on. What went to other mail services stays there: nobody can reach into those. */
export async function takeBack(w: Pick<World, "registry" | "company" | "mailbox" | "wake">, company: string, mailbox: string, id: string, now: number): Promise<{ address: string; how: "back" | "read" | "outside" | "none" }[]> {
  const box = w.mailbox(company, mailbox), m = await box.message(id); if (!m || !m.mine) throw new MailError("message_unknown", id); if (now - m.at > 30 * 86_400_000) throw new MailError("recall_too_old"); const out: { address: string; how: "back" | "read" | "outside" | "none" }[] = [];
  const lock = await box.lockOf(id, now), saw = (a: string): boolean => !!lock && (lock.how === "password" ? lock.used > 0 : lock.people.some((p) => p.address === a && p.first !== null)); if (lock && await box.lockEnd(id, now)) await w.wake(company, mailbox);      // behind a lock it can be taken back from everybody
  for (const t of await box.trips(id)) {
    if (t.state === "refused") continue; if (lock) { out.push({ address: t.address, how: saw(plain(t.address)) ? "read" : "back" }); continue; } const c = await w.registry().companyOf(t.address); if (!c) { out.push({ address: t.address, how: "outside" }); continue; }
    const seen = new Set([`${company}/${mailbox}`]), ask = (await w.company(c).route(t.address)).boxes.map((b) => b.id); let back = 0, read = 0;
    while (ask.length && seen.size < 500) { const b = ask.shift()!; if (seen.has(`${c}/${b}`)) continue; seen.add(`${c}/${b}`); const r = await w.mailbox(c, b).takenBack(id, m.from.address, now); if (r.how === "back") { back++; await w.wake(c, b); } if (r.how === "read") read++; ask.push(...r.on); }
    out.push({ address: t.address, how: read ? "read" : back ? "back" : "none" });
  }
  await box.cameBack(id, out.filter((x) => x.how === "back").map((x) => x.address), now); return out;
}

/** People a message of the company reaches in one block, and how many of them at the same moment. */
const BLOCK = 200, many = async <T>(l: T[], f: (x: T) => Promise<void>): Promise<void> => { for (let i = 0; i < l.length; i += 20) await Promise.all(l.slice(i, i + 20).map(f)); };
export class PostRoom {
  constructor(private w: World, private opt: { maxMail?: number } = {}) {}
  /** Where links in this company's emails lead. */ private async home(company: string): Promise<string> { return siteOf(this.w, company, !this.w.has || await this.w.has(company, "company_look")); }
  get largest(): number { return this.opt.maxMail ?? MAX_MAIL; }
  /** Asked while the sender is still on the line, so a wrong address is refused before the email travels. */
  async knows(address: string, now = Date.now()): Promise<boolean> { return await this.stands(address, now) !== "no"; }
  /** Whether an address leads to a closed mailbox only. Who wrote is put down there. */
  private async shutTo(address: string, family: string, from: string, now: number): Promise<boolean> { const c = await this.w.registry().companyOf(address); if (c === null) return false; const co = this.w.company(c), r = await co.route(address); await co.missed(r.closed, family, from, now); return r.closed.length > 0; }
  /** "shut": its mailbox was closed only today, so the sender is asked to try again. */
  private async stands(address: string, now: number): Promise<"yes" | "shut" | "no"> { const c = await this.w.registry().companyOf(address); if (c === null) return "no"; const co = this.w.company(c), r = await co.route(address); return r.found ? "yes" : r.closed.length && await co.shutSoft(r.closed, now) ? "shut" : "no"; }

  async receive(m: Incoming): Promise<Reply> {
    if (m.raw.length > this.largest) return no(552, "too_large", "This email is too large. Please send the files as a link.");
    try {
      const homes = new Map<string, { boxes: Map<string, { box: MailboxInfo; wroteTo: string; copy?: boolean }>; outside: Map<string, string> }>(); let found = false, report = false, soft = false; const shut = new Map<string, Set<string>>(), waits = new Set<string>();
      for (const to of new Set(m.to.map((x) => plain(x)).filter(Boolean))) {
        if (this.w.reports && to === plain(this.w.reports)) { found = report = true; continue; }
        const c = await this.w.registry().companyOf(to); if (!c) continue;
        const co = this.w.company(c), r = await co.route(to); if (r.closed.length) { shut.set(c, new Set([...(shut.get(c) ?? []), ...r.closed])); if (!r.found && await co.shutSoft(r.closed, m.at)) soft = true; } if (!r.found) continue; found = true; if (r.waits) waits.add(c);
        const h = homes.get(c) ?? { boxes: new Map(), outside: new Map() }; homes.set(c, h);
        for (const box of r.boxes) if (!h.boxes.has(box.id)) h.boxes.set(box.id, { box, wroteTo: to });
        for (const o of r.outside) h.outside.set(o, to);
      }
      if (shut.size) { const { parcel } = await toParcel(m.raw, m.from, m.proof, m.at); for (const [c, ids] of shut) await this.w.company(c).missed([...ids], parcel.family, parcel.from.address || m.from, m.at); }      // nothing that comes for a closed mailbox is taken and thrown away
      const later = no(451, "shut", "This mailbox is not open just now. Please try again later."); if (!found) return soft ? later : no(550, "unknown", "There is no such address here."); if (report) { await this.reported(m); await this.moaned(m); } if (report && !homes.size) return { ok: true, family: "", copies: 0 };
      const { parcel, hops, passed } = await toParcel(m.raw, m.from, m.proof, m.at);
      if (hops > MAX_HOPS) return no(554, "loop", "This email has gone round in a circle.");
      let copies = 0;
      for (const [c, h] of homes) {
        const co = this.w.company(c); if ((parcel.key || parcel.paper) && parcel.proof.dmarc === "pass") await co.keySeen(parcel.from.address, { ...(parcel.key ? { pgp: parcel.key } : {}), ...(parcel.paper ? { smime: parcel.paper } : {}) }, m.at); const mine = (await co.domains()).map((d) => d.name); let says = judge(parcel, mine); const bill = looksLikeBill(parcel);
        if (parcel.proof.dmarc === "error" && says.why === "fake_ours") return no(451, "busy", "We can't check this sender just now. Please try again in a few minutes.");
        const kind = says.place === "inbox" ? turned(parcel, this.w.alertsFrom ?? []) : "", at = kind && (!this.w.has || await this.w.has(c, "alerts_to_the_right_mailbox")) ? (await co.turns())[kind] : undefined;
        if (at) { const b = await co.mailbox(at); h.boxes.clear(); h.outside.clear(); h.boxes.set(b.id, { box: b, wroteTo: b.address }); }
        const flows = await co.flows(), then = flows.length ? doingsOf(flowFor(flows, "in", { ...parcel, machine: parcel.machine }, mine, [])) : [], stop = then.find((d): d is FlowDo & { do: "refuse" } => d.do === "refuse");
        if (stop && homes.size === 1) return no(550, "rule", stop.text);                                    // when other companies are waiting for the same email, it is put away here instead, and nobody else loses it
        if (says.place === "inbox" && (stop || then.some((d) => d.do === "spam"))) says = { place: "spam", why: "company_rule" };
        if (says.place === "inbox" && await co.alikeStops(domainOf(parcel.from.address))) says = { place: "held", why: "alike_stop" };
        if (says.place === "inbox") for (const d of then) if (d.do === "copy" || d.do === "route") { const to = (await co.route(d.to)).boxes; if (!to.length) continue; if (d.do === "route") h.boxes.clear(); for (const box of to) if (!h.boxes.has(box.id)) h.boxes.set(box.id, { box, wroteTo: d.to, copy: d.do === "copy" }); }
        const desk = [...h.boxes.values()].find((b) => b.box.kind === "desk")?.box.id;              // a help desk gives the one answer itself
        if (desk) await co.claim(`answer:${parcel.family}`, desk, m.at);
        if (parcel.secrecy && !(await co.domains()).some((d) => d.state === "on" && d.name === domainOf(parcel.from.address))) delete parcel.secrecy;                      // only a colleague can mark an email
        for (const { box, wroteTo, copy } of h.boxes.values()) {
          const got = await this.keep(c, box, m.raw, parcel, { ...says, wroteTo, steps: await co.stepsFrom(box.id), path: passed, up: "", answered: desk !== undefined || copy === true, ...(at === box.id && kind ? { turn: kind } : {}), bill, mine: await co.addressesOf(box.id), now: m.at });
          copies++; if (got) await this.w.wake(c, box.id); if (waits.has(c)) await co.cameAfter(box.id, parcel.family, m.at);
        }
        const stays = says.place === "inbox" && await this.stays(co, parcel.secrecy, parcel.subject, [...h.outside.keys()], m.at);
        for (const [o] of h.outside) if (says.place === "inbox" && !parcel.poll && !stays) await this.out(c, { key: `team:${parcel.family}:${o}`, mailbox: "", from: "", to: [o], raw: addTop(m.raw, [`${PASSED}: ${[...passed, ...h.boxes.keys()].join(" ")}`]) }, m.at);
      }
      return soft ? later : { ok: true, family: parcel.family, copies };
    } catch (e) { return no(451, "busy", `Please try again in a few minutes.${e instanceof MailError ? ` (${e.code})` : ""}`); }
  }
  /** A daily report about who sends in the name of one of our domains. It counts only from a service whose own name is proven, and only for a domain that is here. */
  private async reported(m: Incoming): Promise<void> {
    if (m.proof.dmarc !== "pass") return; const org = domainOf(m.from) || ""; for (const r of await reportsIn(m.raw)) {
      const c = await this.w.registry().companyOf(`postmaster@${r.domain}`); if (!c || this.w.has && !await this.w.has(c, "name_protection")) continue; const co = this.w.company(c), got = await co.nameReport(org, r, m.at);
      if (got.fresh) for (const e of await co.marksEnding(m.at)) for (const a of await co.admins()) for (const id of (await co.ownBoxes(a.person)).slice(0, 1)) await this.tell(c, id, `mark:${e.domain}:${e.until}:${Math.floor(m.at / 86_400_000)}`, `The logo certificate of ${e.domain} ${e.until > m.at ? "ends soon" : "has ended"}`, `${e.until > m.at ? "Until" : "Since"} ${new Date(e.until).toISOString().slice(0, 10)}. Without a new one, Gmail and Apple Mail stop showing your logo beside your emails. Get a new certificate from the company that made it, then choose the file in Company settings, Domains, ${e.domain}, Logo beside your name.`, m.at);
      if (!got.tell) continue;
      for (const a of await co.admins()) for (const id of (await co.ownBoxes(a.person)).slice(0, 1)) await this.tell(c, id, `name:${r.domain}:${Math.floor(m.at / 86_400_000)}`, `Somebody sends emails as ${r.domain}`, `${got.tell} emails in the name of ${r.domain} came from senders you have not had before, and they could not prove that they belong to you. Open Company settings, Domains, ${r.domain}, Name protection. There you see who they are, and what to press so that other mail services refuse them.`, m.at);
    }
  }
  /** Somebody pressed "this is spam" and their service says so. It counts only from a service whose own name is proven. Whoever got the email through a list of ours is taken off by the link in it. */
  private async moaned(m: Incoming): Promise<void> {
    if (m.proof.dmarc !== "pass") return; const x = moanIn(readMail(m.raw)); if (!x) return; const c = await this.w.registry().companyOf(`postmaster@${x.domain}`); if (!c || this.w.has && !await this.w.has(c, "delivery_doctor")) return; const co = this.w.company(c), got = await co.moan(domainOf(m.from) || domainOf(readMail(m.raw).from[0]?.address ?? ""), x.id, x.domain, m.at);
    const at = x.link ? await this.w.registry().linkAt(x.link) : null, [cc, box] = (at ?? "/").split("/") as [string, string]; if (cc === c && box) { const who = await this.w.mailbox(c, box).massBehind(x.link); if (who) { await co.stop(who, box, m.at); await this.w.mailbox(c, box).stopsGo(m.at); await this.w.wake(c, box); } }
    if (got.tell) for (const a of await co.admins()) for (const id of (await co.ownBoxes(a.person)).slice(0, 1)) await this.tell(c, id, `moans:${x.domain}:${Math.floor(m.at / 86_400_000)}`, `Readers call emails from ${x.domain} spam`, `${got.tell} people pressed "this is spam" on emails from ${x.domain} in the last seven days. When many do, other mail services put all your emails into spam. Open Company settings, Delivery doctor. There you see what to do.`, m.at);
  }
  /** A message of the mail itself to one address, wherever it lies. */
  private async outOrHere(c: string, me: MailboxInfo, to: string, raw: Uint8Array, key: string, now: number): Promise<void> {
    if (await this.w.registry().companyOf(to) !== null) { const r = await this.receive({ from: me.address, to: [to], raw, proof: { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(me.address)] }, at: now }); if (!r.ok) throw new MailError(r.why, r.text); return; }
    await this.out(c, { key, mailbox: me.id, from: "", to: [to], raw }, now);
  }
  /** An automatic email of another service, from the business's own address. It goes out once; what can't go out this way is refused at once with its reason, so nobody waits for it. */
  async inName(c: string, m: AutoMail, now: number, most: { day: number | null; month: number | null }): Promise<AutoSaid> {
    const co = this.w.company(c), set = (await co.autos()).find((x) => x.kind === m.kind), no = (why: AutoNo): AutoSaid => ({ sent: false, no: why }); if (!set) return no("off"); const me = await co.mailbox(set.mailbox); if (me.state !== "on") return no("off"); if (!await co.autoReady(me.address)) return no("domain");
    const host = domainOf(me.address), mid = `auto.${hex(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(m.key) as Uint8Array<ArrayBuffer>))).slice(0, 32)}@${host}`, g = await co.growSays(now); if (g && g.left === 0) return no("full"); const took = await co.autoTake({ key: m.key, kind: m.kind, mid, about: m.about, link: m.link }, now, most); if (took !== "new") return took === "had" ? { sent: true, no: "" } : no("full");
    const from = { name: set.name || me.name, address: me.address }, raw = buildMail({ from, to: [m.to], subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...(m.files.length ? { files: m.files } : {}), date: now, mid, more: [["Auto-Submitted", "auto-generated"], ["X-Auto-Response-Suppress", "OOF, AutoReply"]] });
    try { await this.outOrHere(c, me, m.to.address, raw, `auto:${mid}`, now); } catch (e) { await co.autoBack(m.key); if (e instanceof MailError) return no(e.code === "app_full" ? "full" : "address"); throw e; } return { sent: true, no: "" };
  }
  /** A few words from the mail itself into somebody's own mailbox. The same key twice arrives once. */
  private async tell(c: string, id: string, key: string, subject: string, text: string, now: number, reply?: Person): Promise<void> {
    const me = await this.w.company(c).mailbox(id), host = domainOf(me.address), raw = buildMail({ from: { name: "", address: `postmaster@${host}` }, to: [{ name: me.name, address: me.address }], ...(reply ? { replyTo: [reply] } : {}), subject, text, html: `<p>${escapeText(text).replace(/\n/g, "<br>")}</p>`, date: now, mid: `${key.replace(/[^a-z0-9.-]+/gi, ".")}@${host}`, more: [["Auto-Submitted", "auto-generated"]] }), { parcel } = await toParcel(raw, "", { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [host] }, now), k = this.w.keeper(c, me.branch), at = k.key(parcel.family);
    await k.hold(at, id, now); await k.save(at, raw); const got = await this.w.mailbox(c, id).deliver({ ...parcel, raw: at }, { place: "inbox", wroteTo: me.address, steps: [], path: [], up: "", answered: true, bill: false, mine: [me.address], now }); if (got.jobs) await this.w.wake(c, id);
  }
  /** Says to those who run the mail which names are new, and once how many there were at the start. */
  private async alikeTell(c: string, now: number): Promise<void> {
    const co = this.w.company(c), n = await co.alikeNews(), day = Math.floor(now / 86_400_000), say = (x: string): string => { const r = x.split(".").map(readable).join("."); return r === x ? x : `${r} (${x})`; }; if (!n.fresh.length && !n.stood.length) return;
    const where = "Open Company settings, Lookalike watch. There you see each name, and can stop its emails and links."; for (const a of await co.admins()) for (const id of (await co.ownBoxes(a.person)).slice(0, 1)) {
      if (n.fresh.length) await this.tell(c, id, `alike:${day}`, n.fresh.length === 1 ? `Somebody registered a name like yours: ${n.fresh[0]!.name}` : `${n.fresh.length} new names look like yours`, `${n.fresh.slice(0, 10).map((x) => `${say(x.name)} looks like ${x.domain}${x.mail ? " and can send emails" : ""}.`).join("\n")}\n\nIt may be an honest business. It may also be somebody who wants to write to your customers or staff in your name. ${where}`, now);
      for (const s of n.stood) await this.tell(c, id, `alike:first:${s.domain}`, `${s.count} ${s.count === 1 ? "name looks" : "names look"} like ${s.domain}`, `The first look is done. ${s.count === 1 ? "One name" : `${s.count} names`} that could be mistaken for ${s.domain} ${s.count === 1 ? "is" : "are"} registered already. Many belong to honest businesses. From now on you hear only about new ones. ${where}`, now);
    }
  }
  private async vows(company: string): Promise<boolean> { return this.w.has ? this.w.has(company, "promises_kept") : true; }
  /** The marker first, then the email, then the mailbox: at every point in between, trying again puts it right. */
  private async keep(company: string, box: MailboxInfo, raw: Uint8Array, parcel: Parameters<Mailbox["deliver"]>[0], how: Arrival): Promise<boolean> {
    const k = this.w.keeper(company, box.branch), key = k.key(parcel.family);
    await k.hold(key, box.id, how.now); await k.save(key, raw);
    return (await this.w.mailbox(company, box.id).deliver({ ...parcel, raw: key }, { ...how, desk: box.kind === "desk", ...await this.aimed(company, box.id, domainOf(parcel.from.address)), vows: await this.vows(company), namesakes: parcel.from.name ? await this.w.company(company).called(parcel.from.name, parcel.from.address) : [] })).jobs > 0;
  }

  /** Attack mode: the owner of this mailbox is somebody attackers look for. */
  private async aimed(c: string, box: string, from: string): Promise<{ tight?: true; home?: true }> { if (this.w.has && !await this.w.has(c, "attack_mode")) return {}; const co = this.w.company(c); return await co.targetBox(box) ? { tight: true, ...((await co.domains()).some((d) => d.state === "on" && d.name === from) ? { home: true } : {}) } : {}; }
  /** Does what a mailbox wrote down. Safe to stop at any moment and to run twice. Returns how many jobs were done; what is left comes in the next round. A block of 200 mailboxes counts as 200, so one round never calls on more others than a server allows. */
  async work(company: string, mailbox: string, now: number, most = 1000): Promise<number> {
    const box = this.w.mailbox(company, mailbox), me = await this.w.company(company).mailbox(mailbox), down = new Set<string>(), sure = new Set<string>(), tried = new Set<number>(); let n = 0, calls = 0;
    const go = async (j: Job): Promise<boolean> => { try { await box.done(j.n, now, await this.one(company, me, j, now)); n++; if (LINES.includes(j.kind) && !sure.has(j.kind)) { sure.add(j.kind); await box.lineUp(j.kind, now); } return true; } catch (e) { await box.failed(j.n, e instanceof Error ? e.message : String(e), now); return e instanceof MailError; } };
    while (calls < most) {
      const jobs = await box.jobs(now, 50); if (!jobs.length) break;
      for (const j of jobs) { if (calls >= most) break; calls += j.kind === "must" || j.kind === "drill" || j.kind === "must_again" ? BLOCK : 1; if (down.has(j.kind) || tried.has(j.n) || await go(j) || !LINES.includes(j.kind) || sure.has(j.kind)) continue;
        const other = await box.lineOther(j.n, j.kind, j.tries); if (other) { calls++; tried.add(other.n); } if (other && !await go(other)) { down.add(j.kind); await box.lineDown(j.kind); } }
    }
    return n;
  }
  /** The company's signature for this address comes first; without one, the mailbox's own. A picture that is gone is left out, never an email. */
  private async signature(c: string, me: MailboxInfo, box: Far<Mailbox>, k: Keeper, from: string, sender: string, answer: boolean, chosen: string | undefined, words: string): Promise<{ html: string; text: string; files: { name: string; type: string; bytes: Uint8Array; cid: string }[] } | null> {
    const firm = await this.w.company(c).signatureFor(from, sender, languageOf(freshWords(words), "")), own = firm ? null : await box.signatureFor(from, answer, chosen); if (!firm && !own) return null;
    const made = makeSignature(firm?.design ?? own!.design, firm?.who ?? { name: me.name, email: from, photo: (await this.w.company(c).photo("mailbox", me.id)) ?? "" }), files: { name: string; type: string; bytes: Uint8Array; cid: string }[] = []; let html = made.html;
    for (const p of made.pictures) { const bytes = await k.readPicture(p.key); if (bytes) { const { type } = readPicture(bytes, PHOTO_MOST); files.push({ name: `${p.cid.split("@")[0]!}.${type.slice(6)}`, type, bytes, cid: p.cid }); } else html = html.replace(new RegExp(`<img src="cid:${p.cid}"[^>]*>`, "g"), ""); }
    return { html, text: made.text, files };
  }
  private async one(c: string, me: MailboxInfo, j: Job, now: number): Promise<{ family: string; mailbox: string }[]> {
    const d = j.data, box = this.w.mailbox(c, me.id), co = this.w.company(c), k = this.w.keeper(c, me.branch), family = String(d["family"] ?? "");
    switch (j.kind) {
      case "seal": { const e = await box.sealCheck(await co.sealsOf(me.id)); await co.note({ who: "", what: e.wrong ? "proof.wrong" : "proof.sealed", about: { mailbox: me.id, number: String(e.wrong || e.n), ...(e.wrong ? {} : { code: e.seal }) }, device: "" }, now); return []; }
      case "mark": await this.w.mailbox(c, String(d["to"])).takeMark(d["mark"] as Mark, me.id, now); await this.w.wake(c, String(d["to"])); return [];
      case "alert": await this.w.alert(c, me.id, family, d["vip"] === true, ...(Array.isArray(d["people"]) ? [{ people: d["people"] as string[], key: j.key, ...(d["fresh"] ? { fresh: true } : {}) }] as const : [])); if (!this.w.has || await this.w.has(c, "lynkomni_links")) for (const ref of await co.bellsFor(me.id, Array.isArray(d["people"]) ? d["people"] as string[] : null)) await box.bellJob(ref, family, now); return [];
      case "bell": { const h = await this.w.work?.(c) ?? null; if (!h?.ring || !await co.doorAt(String(d["ref"]))) return []; await h.ring({ company: c, ref: String(d["ref"]), key: (await sha256Hex(utf8(`${c}.${family}.${String(d["ref"])}`))).slice(0, 40) }); return []; }
      case "invite": { const m = await box.message(family), raw = m ? await k.read(m.raw) : null, f = raw ? inviteIn(raw, await box.calHome("", now)) : null; if (f) { await box.calTake(family, f, [me.address, ...await co.addressesOf(me.id)], now); await this.w.wake(c, me.id); } return []; }
      case "ring": { if (d["today"]) { await this.w.alert(c, me.id, "today", true, { key: j.key, event: true, today: true }); return []; } if (d["mail"]) { await this.w.alert(c, me.id, String(d["mail"]), true, { key: j.key, event: true, mail: true, ...(Array.isArray(d["people"]) ? { people: d["people"] as string[] } : {}) }); return []; } if (d["task"]) { await this.w.alert(c, me.id, String(d["task"]), true, { key: j.key, event: true, task: true }); return []; } const id = String(d["id"]); let e; try { e = await box.calGet(id, d["at"] === null || d["at"] === undefined ? null : Number(d["at"])); } catch { return []; } for (const to of [me.id, ...(await co.calWith(me.id, e.cal)).filter((x) => x.may !== "busy").map((x) => x.mailbox)]) await this.w.alert(c, to, id, true, { key: j.key, event: true }); return []; }
      case "small": {
        const m = await box.message(family); if (!m) return []; const as = String(d["as"]), secret = await co.isHidden(as), who: Person = { name: secret ? "" : me.name, address: as }, seen = d["kind"] === "seen", emoji = String(d["emoji"] ?? ""), mine = [me.address, ...await co.addressesOf(me.id)], to = seen ? [{ name: m.from.name, address: String(d["to"]) }] : whoGets(m, mine), subject = `${seen ? "Read" : "Re"}: ${m.subject.replace(/^(re|aw|sv|read)\s*:\s*/i, "")}`;
        const text = seen ? `${subject}\n\n${as}\n${new Date(now).toUTCString()}` : String(d["say"] || `${who.name || as} ${emoji}`), mid = `${seen ? "seen" : "nod"}.${(await sha256Hex(utf8(j.key))).slice(0, 32)}@${domainOf(as)}`;
        const raw = buildMail({ from: who, to, subject, text, date: now, mid, refs: [...m.info.refs, m.info.mid], ...(seen ? { report: seenPart(as, m.info.mid), more: [["Auto-Submitted", "auto-replied"]] } : { html: `<div>${escapeText(text)}</div>`, also: { type: REACTION, text: JSON.stringify({ version: 1, emoji }) } }) }), from = seen ? "" : as, here: string[] = [], far: string[] = [];
        for (const p of to) { const a = plain(p.address); if ((await this.w.registry().companyOf(a)) === null) far.push(a); else if (await this.stands(a, now) === "yes") here.push(a); }
        if (here.length) { const r = await this.receive({ from, to: here, raw, proof: { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(as)], locked: true }, at: now }); if (!r.ok) throw new MailError(r.why, r.text); }
        if (far.length) await this.out(c, { key: j.key, mailbox: me.id, from, to: far, raw }, now); return [];
      }
      case "bring": await bringRound(this.w, c, me, String(d["move"]), now, j.tries >= 27); return [];
      case "unbring": await box.moveOut(String(d["move"]), now); return [];
      case "poll_over": await box.pollDone(String(d["poll"]), now); return [];
      case "poll_again": {                                              // whoever is still missing: a colleague sees the email again, everybody else gets the question once more
        const id = String(d["poll"]), to = String(d["to"]), l = await box.pollLetter(id, to); if (!l || l.said || l.ends <= now || me.state !== "on") return []; if (l.inside) { const sent = (await box.pollFamily(id)); for (const b of (await co.route(to)).boxes) { await this.w.mailbox(c, b.id).mustBack(sent, now); await this.w.wake(c, b.id); } return []; }
        const site = await this.home(c), raw = pollAgain(l, to, (n) => linkTo(site, `poll=${l.link}.${n}`), `${(await sha256Hex(utf8(j.key))).slice(0, 32)}@${domainOf(l.sender.address)}`, now), ours = (await this.w.registry().companyOf(to)) !== null; if (!ours) await this.out(c, { key: j.key, mailbox: me.id, from: l.sender.address, to: [to], raw }, now); else await this.receive({ from: l.sender.address, to: [to], raw, proof: { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(l.sender.address)], locked: true }, at: now }); return [];
      }
      case "back": { const gone = d["gone"] as Gone[], left = this.w.back ? await this.w.back(c, me.id, family, gone) : gone; if (left.length) await box.news(family, left.map((g) => ({ ...g, state: "refused" as const })), now); return []; }
      case "drop": if (k.mine(String(d["raw"]))) await k.letGo(String(d["raw"]), me.id, now); return [];
      case "answer": {
        const m = await box.message(family); if (!m || !(await co.claim(`answer:${family}`, me.id, now))) return [];
        const a = await box.autoReply(), mine = await co.addressesOf(me.id), as = mine.includes(String(d["as"])) ? String(d["as"]) : me.address, auto = d["auto"] !== false, led = d["ask"] === true && this.w.site && (!this.w.has || await this.w.has(c, "follow_my_request")) ? await box.askLink(family, now) : null, follow = led ? { words: (await box.track()).text, link: linkTo(await this.home(c), `ask=${led.id}.${led.code}`) } : null, text = [auto ? String(d["text"] ?? "") || a.text : "", follow ? `${follow.words}\n${follow.link}` : ""].filter(Boolean).join("\n\n"); if (!text) return []; if (led) await this.w.registry().putLink(led.id, `${c}/${me.id}`, led.ends, now);
        const who: Person = { name: me.name, address: as }, to = m.info.replyTo[0]?.address ? m.info.replyTo[0] : m.from;
        const sig = await this.signature(c, me, box, k, as, "", true, undefined, text), more = follow ? `<p>${escapeText(follow.words).replace(/\n/g, "<br>")}<br><a href="${follow.link}">${follow.link}</a></p>` : "", page = auto && !d["text"] && a.html ? clean(a.html, { keepCid: true }).html + more : follow ? `${auto ? `<div style="white-space:pre-wrap">${escapeText(String(d["text"] ?? "") || a.text)}</div><br>` : ""}${more}` : sig?.html ? `<div style="white-space:pre-wrap">${escapeText(text)}</div>` : "";
        const raw = buildMail({ from: who, to: [to], subject: auto && a.subject || `Re: ${m.subject}`, text: [text, sig?.text].filter(Boolean).join("\n\n"), ...(page ? { html: page + (sig?.html ? `<br>${sig.html}` : "") } : {}), files: page ? sig?.files ?? [] : [], date: now, mid: `auto.${family}@${domainOf(as)}`, refs: [...m.info.refs, m.info.mid], more: [["Auto-Submitted", "auto-replied"], ["X-Auto-Response-Suppress", "All"], ["Precedence", "auto_reply"]] });
        await this.out(c, { key: `auto:${family}`, mailbox: me.id, from: "", to: [to.address], raw }, now); return [];
      }
      case "trust": {                                                    // a trusted person asked, or the time ran out: whoever it is for is told, unless it is over by now
        const id = String(d["trust"]), what = String(d["what"]) as TrustMail, asked = Number(d["asked"]), x = await co.trustAbout(id, what, asked); if (!x) return []; const host = domainOf(me.address);
        if (what === "soon") {
          const w = ownerWords({ name: x.name, address: x.address, opens: x.opens, left: Math.max(1, Math.round((x.opens - now) / 86_400_000)) }), also = plain(String(d["also"] ?? "")); await this.tell(c, me.id, j.key, w.subject, w.text, now);
          if (also) await this.outOrHere(c, me, also, buildMail({ from: { name: me.name, address: me.address }, to: [{ name: "", address: also }], subject: w.subject, text: w.text, date: now, mid: `trust.${randomName(8)}@${host}`, more: [["Auto-Submitted", "auto-generated"]] }), `${j.key}:also`, now); return [];
        }
        const n = what === "code" ? await co.trustDigits(id, now) : null; if (what === "code" && !n) return []; const raw = trustMail(what, { from: { name: me.name, address: me.address }, to: { name: x.name, address: x.address }, app: "", link: linkTo(await this.home(c), `trust=${x.link}`), days: x.days, opens: x.opens, ...(n ? { digits: n.digits } : {}) }, `trust.${randomName(8)}@${host}`, now); await this.outOrHere(c, me, x.address, raw, j.key, now); return [];
      }
      case "stops": await this.sameStops(c); return [];
      case "past": await box.pastRound(now); return [];
      case "booked": {                                                  // somebody chose a time on a booking page: word to the owner, or the reminder to the one who booked
        const what = String(d["what"]) as BookNews, r = await box.bookMine(String(d["booked"])); if (!r) return []; const { booked: b, page: p } = r; if (what !== "soon") { if (what !== "off" && (b.off || b.start !== Number(d["start"]))) return []; const w = bookedLetter(what, p, b); await this.tell(c, me.id, j.key, w.subject, w.text, now, { name: b.name, address: b.address }); return []; }
        if (b.off || b.start !== Number(d["start"]) || b.start < now || me.state !== "on") return []; const site = await this.home(c), w = bookLetter("soon", p, b, me.name || me.address, (k) => linkTo(site, `${k}=${k === "booked" ? b.link : r.open}`)); await this.outOrHere(c, me, b.address, buildMail({ from: { name: me.name, address: me.address }, to: [{ name: b.name, address: b.address }], subject: w.subject, text: w.text, date: now, mid: `${(await sha256Hex(utf8(j.key))).slice(0, 32)}@${domainOf(me.address)}`, more: [["Auto-Submitted", "auto-generated"]] }), j.key, now); return [];
      }
      case "with": {                                                    // a colleague is asked to write along; by now it may have left already
        const id = String(d["letter"]), l = await box.letter(id); if (!l || l.state !== "draft") return []; const by = String(d["by"]) || me.name, raw = withMail({ from: { name: by, address: me.address }, to: { name: String(d["name"]), address: String(d["to"]) }, subject: l.letter.subject, link: linkTo(await this.home(c), `with=${me.id}.${id}`) }, `with.${randomName(8)}@${domainOf(me.address)}`, now);
        await this.outOrHere(c, me, String(d["to"]), raw, j.key, now); return [];
      }
      case "lock_code": {                                               // the code for a locked email: made now, told once, and only to the reader's own address
        const to = String(d["to"]), l = await box.lockDigits(String(d["lock"]), to, now); if (!l) return []; const raw = codeMail(l, to, `code.${randomName(8)}@${domainOf(l.from.address)}`, now);
        if (await this.w.registry().companyOf(to) !== null) { const r = await this.receive({ from: l.from.address, to: [to], raw, proof: { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(l.from.address)] }, at: now }); if (!r.ok) throw new MailError(r.why, r.text); return []; }
        await this.out(c, { key: `code:${randomName(8)}`, mailbox: me.id, from: "", to: [to], raw }, now); return [];
      }
      case "day": {                                                     // once a day, each mailbox at its own minute of the night
        const rules = await co.keepFor(me.id), held = await co.heldFor(me.id, now), n = await box.clearOld(rules, now); await box.pastTidy((await this.w.pastDays?.(c)) ?? 365, rules, now, held); await box.notesTidy(held); await this.w.hold?.(c, me.id, held.length > 0); if (n) await co.note({ who: "", what: "kept.over", about: { mailbox: me.id, count: String(n) }, device: "" }, now); if (n >= 3000) { await box.dayDone(now, true); return []; }
        await co.told(me.id, await box.figures(now), now); if (await co.claim(`tidy:${Math.floor(now / 86_400_000)}`, me.id, now)) { await co.tidy(now, (await this.w.recordDays?.(c)) ?? null); if (await co.oldTidy(now)) await this.w.registry().oldKeyDrop(c); const end = await co.recordEnd(); if (end.n) await this.w.registry().sealKeep(c, end, now); const sum = await co.figure(now); if (sum) await this.w.registry().figurePut(c, sum, now); await box.stopsGo(now); await this.samePeople(c, now); for (const t of await co.sayToday(now)) await this.tell(c, t.mailbox, t.key, t.subject, t.text, now); if (this.w.dns && (!this.w.has || await this.w.has(c, "lookalike_watch"))) await box.alikeGo(0, now); } await box.dayDone(now); return [];
      }
      case "learn": { const m = await box.message(family), raw = m ? await k.read(m.raw) : null; if (m && raw) { const mail = readMail(raw); const bad = d["as"] === "bad"; await box.learn(family, m.subject, mail.text.trim() ? mail.text : htmlWords(mail.html), bad ? "bad" : d["as"] === "none" ? "none" : "good", now); if (bad) await co.tellPlaces(me.id, family, linksIn(mail.html ? clean(mail.html).html : pressable(mail.text, escapeText)).map(placeOf), now); else await co.untellPlaces(me.id, family); } return []; }
      case "read": {
        const m = await box.message(family), raw = m ? await k.read(m.raw) : null; if (!raw) return []; const out: { name: string; text: string }[] = [];
        for (const f of readMail(raw).files.filter((f) => READS.includes(f.name.split(".").pop()?.toLowerCase() ?? "")).slice(0, 10)) { let text = ""; try { text = (await seeInto(f.bytes, f.name, f.type)).blocks.map((b) => b.t === "table" ? b.rows.map((r) => r.join(" ")).join("\n") : b.s).join("\n"); } catch { /* a damaged file has no words */ } out.push({ name: f.name, text }); }
        await box.keepInside(family, out, now); return [];
      }
      case "mass": {
        await this.sameStops(c);                                                     // whoever stopped in another service of the business gets nothing here either
        const id = String(d["id"]), next = await box.massNext(id), stopped = new Set(await co.stopped(next.map((g) => g.reader.address))), h = next.length && (!this.w.has || await this.w.has(c, "lynkomni_links")) ? await this.w.work?.(c) ?? null : null; if (h?.room) for (const a of await h.room({ company: c, addresses: [...new Set(next.map((g) => plain(g.reader.address)))].filter((a) => !stopped.has(a)), key: (await sha256Hex(utf8(`${c}.${me.id}.${id}`))).slice(0, 40) })) for (const g of next) if (plain(g.reader.address) === a) stopped.add(g.reader.address); const go = next.filter((g) => !stopped.has(g.reader.address)), links: { n: number; link: string }[] = [];
        const home = await this.home(c); for (const g of go) { await this.w.registry().putLink(g.link, `${c}/${me.id}`, now + 2 * 365 * 86_400_000, now); links.push({ n: g.n, link: `${home}/api/stop?l=${g.link}` }); }
        await box.massGo(id, Number(d["step"]), { go: links, stopped: next.filter((g) => stopped.has(g.reader.address)).map((g) => g.n) }, { mine: [me.address, ...await co.addressesOf(me.id)], free: (await co.domains()).map((x) => x.name), now }); return [];
      }
      case "must": {                                                    // a message of the company sets out: each block is written down before the next one
        const id = String(d["id"]), step = Number(d["step"]), m = await co.mustGet(id); if (!m || m.over) return []; const l = await co.mustNext(id, String(d["after"] ?? ""), BLOCK); await many(l, async (r) => { await this.w.mailbox(c, r.mailbox).mustDue(id, m.morning, now); await this.w.wake(c, r.mailbox); });
        await co.mustHanded(id, l.map((r) => r.person)); if (l.length === BLOCK) await box.mustGo(id, step + 1, now, l[BLOCK - 1]!.person); else if (m.every) await box.mustAgain(id, 1, now + m.every * 86_400_000); return [];
      }
      case "check_again": {                                             // nobody has looked yet: once a day it comes back to the top
        const n = Number(d["n"]), id = String(d["check"]), x = await co.checkGet(id); if (x?.state !== "open") return []; for (const p of x.people) if (!p.yes && p.family) { await this.w.mailbox(c, p.mailbox).mustBack(p.family, now); await this.w.wake(c, p.mailbox); } if (n < CHECK_AGAIN) await box.checkAgain(id, n + 1, now); return [];
      }
      case "check_back": {
        const x = await co.checkGet(String(d["check"])); if (x?.state !== "no") return []; const by = await co.checker(x.by), from = by ?? { name: "", address: me.address };
        await this.bringCheck(c, me, x.id, checkBackMail({ from, to: { name: me.name, address: me.address }, subject: x.subject, words: x.words }, `check.${(await sha256Hex(utf8(`${x.id} back`))).slice(0, 32)}@${domainOf(me.address)}`, now), from.address, now); return [];
      }
      case "must_mine": {
        const id = String(d["id"]), m = await co.mustCopy(id, me.id); if (!m) return []; const from = await co.mailbox(m.mailbox), html = m.text.split(/\n{2,}/).map((p) => `<p>${escapeText(p).replace(/\n/g, "<br>")}</p>`).join(""), host = domainOf(from.address);
        const raw = buildMail({ from: { name: from.name, address: from.address }, to: [{ name: me.name, address: me.address }], subject: m.subject, text: m.text, html, date: now, mid: `must.${id}.${me.id}@${host}` }), { parcel } = await toParcel(raw, from.address, { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [host] }, now), key = k.key(parcel.family); await k.hold(key, me.id, now); await k.save(key, raw);
        await box.deliver({ ...parcel, raw: key }, { must: id, place: "inbox", wroteTo: me.address, steps: [], path: [], up: "", answered: true, bill: false, mine: [me.address, ...await co.addressesOf(me.id)], now }); await co.mustCame(id, me.id, parcel.family, now); return [];
      }
      case "alike": {                                                   // names that look like ours: a part of them every night
        const l = await co.alikeNext(); if (!l || !this.w.dns) return []; if (l.names.length || !Number(d["step"])) await co.alikeFound(l.domain, l.names, await askAlike(this.w.dns, l.names.map((x) => x.name)), now); if (Number(d["step"]) + 1 < ALIKE_NIGHT) { await box.alikeGo(Number(d["step"]) + 1, now); return []; } await this.alikeTell(c, now); return [];
      }
      case "drill": {                                                   // a practice sets out: each mailbox picks its own hour
        const id = String(d["id"]), step = Number(d["step"]), days = await co.drillDays(id, now); if (!days) return []; const l = await co.drillNext(id, String(d["after"] ?? ""), BLOCK); await many(l, async (r) => { await this.w.mailbox(c, r.mailbox).drillDue(id, days, now); await this.w.wake(c, r.mailbox); });
        await co.drillHanded(id, l.map((r) => r.person)); if (l.length === BLOCK) await box.drillGo(id, step + 1, now, l[BLOCK - 1]!.person); return [];
      }
      case "drill_mine": {
        const id = String(d["id"]), one = await co.drillCopy(id, me.id, now); if (!one) return []; const l = lureOf(one.kind, me.kind === "person" ? one.name.split(/\s+/)[0] ?? "" : "", domainOf(me.address)), host = domainOf(l.from.address), html = `${l.text.split(/\n{2,}/).map((p) => `<p>${escapeText(p)}</p>`).join("")}${l.link ? `<p><a href="${l.link.url}">${escapeText(l.link.word)}</a></p>` : ""}`;
        const raw = buildMail({ from: l.from, to: [{ name: me.name, address: me.address }], subject: l.subject, text: `${l.text}${l.link ? `\n\n${l.link.word}: ${l.link.url}` : ""}`, html, date: now, mid: `${(await sha256Hex(utf8(`${id} ${me.id}`))).slice(0, 24)}@${host}` }), { parcel } = await toParcel(raw, l.from.address, { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [host] }, now), key = k.key(parcel.family); await k.hold(key, me.id, now); await k.save(key, raw);
        await box.deliver({ ...parcel, raw: key }, { drill: id, place: "inbox", wroteTo: me.address, steps: [], path: [], up: "", answered: true, bill: false, vows: false, mine: [me.address, ...await co.addressesOf(me.id)], now }); await co.drillCame(id, me.id, now); return [];
      }
      case "must_again": {
        const id = String(d["id"]), n = Number(d["n"]), once = d["once"] === true, m = await co.mustGet(id); if (!m || m.over) return []; const day = 86_400_000, by = Number(d["by"]) || (once ? now : now - m.every * day + day / 2), l = await co.mustLate(id, by, String(d["after"] ?? ""), BLOCK); await many(l, async (r) => { await this.w.mailbox(c, r.mailbox).mustBack(r.family, now); await this.w.wake(c, r.mailbox); });
        await co.mustAsked(id, l.map((r) => r.person)); if (l.length === BLOCK) { await box.mustAgain(id, n, now, once, l[BLOCK - 1]!.person, by); return []; } if (!once && m.every && n < MUST_AGAIN && m.read < m.all) await box.mustAgain(id, n + 1, now + m.every * day); return [];
      }
      case "ticket": {
        const m = await box.message(family); if (me.kind !== "desk" || !m) return []; const desk = await this.w.desk?.(c, me.id); if (!desk) return []; if (!(await box.ticketTurn(family))) throw new MailError("ticket_waits", family);
        const raw = await k.read(m.raw), mail = raw ? readMail(raw) : null, own = String(d["mine"] ?? ""), wroteTo = String(d["to"] ?? ""), number = await box.ticketOf(family);
        const got = (await desk.take({ key: `${c}/${me.id}/${family}`, company: c, mailbox: me.id, at: m.at, from: m.from, to: m.info.to, wroteTo, subject: m.subject, text: (mail?.text || htmlWords(mail?.html ?? "")).slice(0, 100_000), files: m.info.files.filter((f) => !f.inline).map((f) => ({ name: f.name, size: f.size })), number, says: own ? [] : ticketsIn(m.subject, wroteTo).filter((x) => x !== number), proven: own !== "" || m.info.proof.dmarc === "pass", mine: own })).number;
        if (!isTicket(got)) throw new MailError("ticket_wrong", got.slice(0, 60)); await box.setTicket(family, got, now); return [];
      }
      case "chat": {
        const m = await box.message(family); if (!m || this.w.has && !await this.w.has(c, "lynkomni_links") || !(await co.chatBoxes()).includes(me.id) || !await box.chatMay(family)) return []; const h = await this.w.work?.(c) ?? null; if (!h?.chat) return []; if (!await box.chatTurn(family)) throw new MailError("chat_waits", family);
        const own = String(d["mine"] ?? ""), conv = await box.chatOf(family); if (own && !conv) return []; const raw = await k.read(m.raw), mail = raw ? readMail(raw) : null, words = freshWords(mail?.text || htmlWords(mail?.html ?? "")).trim().slice(0, 50_000), by = own ? (await co.people()).find((p) => p.id === own) : null;
        const said = await h.chat({ key: `${c}.${family}`, company: c, mailbox: me.id, at: m.at, from: own ? { name: me.name, address: me.address } : m.from, subject: m.subject, text: words, lang: languageOf(words, ""), files: m.info.files.filter((f) => !f.inline).map((f) => f.name).slice(0, 50), conv, mine: own ? { name: by?.name ?? "", address: by?.login ?? "" } : null }); await box.setChatOf(family, said.conv, now); return [];
      }
      case "came": {                                                    // an automation of LynkFlow may begin with it: who wrote and when, never the words
        const m = await box.message(family); if (!m || this.w.has && !await this.w.has(c, "lynkomni_links") || !(await co.flowBoxes()).includes(me.id) || !await box.chatMay(family)) return []; const h = await this.w.work?.(c) ?? null; if (!h?.came) return []; const raw = await k.read(m.raw), mail = raw ? readMail(raw) : null;
        await h.came({ key: `${c}.${family}`, company: c, mailbox: me.address, at: m.at, from: m.from, first: d["first"] === true, files: m.info.files.filter((f) => !f.inline).length, lang: languageOf(freshWords(mail?.text || htmlWords(mail?.html ?? "")), "") }); return [];
      }
      case "files": await k.dropFile(String(d["key"])); return [];
      case "post": {
        if (await this.looksFirst(c, me, String(d["id"]), now) || await this.growsFirst(c, me, String(d["id"]), now)) return []; const l = await box.leaves(String(d["id"]), now); if (!l) return [];
        const w = l.letter, from = plain(w.from), files: { name: string; type: string; bytes: Uint8Array; cid?: string }[] = [];
        for (const f of w.files) { const bytes = await k.readFile(f.key); if (!bytes) throw new MailError("file_missing", f.name); files.push({ name: f.name, type: f.type, bytes, ...(f.cid ? { cid: f.cid } : {}) }); }
        const secret = await co.isHidden(from);                                                     // an address without a name stays without one
        const own = w.text || htmlWords(w.html), sig = w.signature === "" || secret && w.signature === undefined ? null : await this.signature(c, me, box, k, from, l.who, w.answers !== "", w.signature, own); files.push(...(sig && !w.plain ? sig.files : []));
        const then = await wayOut(co, { from, name: me.name, to: w.to, cc: w.cc, subject: w.subject, words: own, files: files.map((f) => ({ name: f.name, inline: f.cid !== undefined, size: f.bytes.length })), all: addressesIn(w) });
        const mineKey = me.kind === "person" && from === plain(me.address) && !w.stop && !w.lock ? (await co.keyOwn(await co.holder(me.id)))?.pub ?? "" : "", feet = w.full ? [] : then.flatMap((d) => d.do === "footer" && !(w.quote?.text ?? "").includes(d.text.split("\n")[0]!) ? [d.text] : []), under = feet.length ? `<div style="margin-top:16px;font-size:12px;color:#5b6472;white-space:pre-wrap">${escapeText(feet.join("\n\n"))}</div>` : "";           // once in a conversation is enough
        const mark = await this.marked(c, co, me, w), leak = await this.leak(c, co, me, k, l), stop = then.find((d): d is FlowDo & { do: "refuse" } => d.do === "refuse") ?? (mark?.does === "stop" ? { do: "refuse" as const, text: `It is marked ${mark.mark}, and an email with this mark may not leave the company.` } : mark?.does === "pass" ? { do: "refuse" as const, text: `It passes on an email marked ${mark.mark}, and that may not be passed on.` } : undefined) ?? (leak?.does === "stop" ? { do: "refuse" as const, text: `It holds something that may not leave the company (${kindsOf(leak.found)}).` } : undefined); if (leak?.does === "stop") await co.leaked(leak.found.map((f) => f.what), "stop", now);
        const page = (h: string): string => clean(h, { keepCid: true, pictures: "show", via: (u) => u }).html, foot = w.stop ? { text: `\n\n--\n${w.stop.why}\n${w.stop.stop}: ${w.stop.link}`, html: `<div style="margin-top:24px;font-size:12px;color:#5b6472">${escapeText(w.stop.why)} <a href="${escapeText(w.stop.link)}" style="color:#5b6472">${escapeText(w.stop.stop)}</a></div>` } : null, pageOf = w.plain || !(w.html || sig?.html || w.quote?.html) ? "" : [w.html ? page(w.html) : `<div style="white-space:pre-wrap">${escapeText(own)}</div>`, sig?.html, under, w.quote?.html ? page(w.quote.html) : w.quote?.text ? `<div style="white-space:pre-wrap">${escapeText(w.quote.text)}</div>` : ""].filter(Boolean).join("<br>");
        let asked: PollAsked | null = null; const outside = new Set<string>(); if (w.poll && !stop) {                // colleagues answer in the email itself, everybody else has links of their own
          const people = new Map<string, { address: string; name: string; inside: boolean }>(), named = new Map([...w.to, ...w.cc, ...w.bcc].map((p) => [plain(p.address), p.name])); if (addressesIn(w).some((a) => a !== from) && !this.w.site) throw new MailError("lock_no_link");
          for (const a of addressesIn(w)) { if ((await this.w.registry().companyOf(a)) !== c) { people.set(a, { address: a, name: named.get(a) ?? "", inside: false }); continue; } const r = await co.route(a); for (const b of r.boxes) people.set(b.address, { address: b.address, name: b.name, inside: true }); for (const o of r.outside) if (!people.has(plain(o))) { people.set(plain(o), { address: plain(o), name: "", inside: false }); outside.add(plain(o)); } }
          asked = await box.pollMake(l.id, w.poll, { sender: { name: w.name || (secret ? "" : me.name), address: from }, subject: w.subject, people: [...people.values()] }, now); for (const p of asked.links) await this.w.registry().putLink(p.link, `${c}/${me.id}`, asked.ends + 30 * 86_400_000, now);
        }
        const site = asked ? await this.home(c) : "", titled = me.kind === "desk" && w.answers ? withTicket(w.subject, await box.ticketOf(w.answers)) : w.subject, build = (link: string): Uint8Array => { const part = asked ? pollPart(w.poll!, asked.ends, link ? (n) => linkTo(site, `poll=${link}.${n}`) : null) : null, html = link ? [w.html ? page(w.html) : `<div style="white-space:pre-wrap">${escapeText(own)}</div>`, part!.html, sig?.html, under, w.quote?.html ? page(w.quote.html) : w.quote?.text ? `<div style="white-space:pre-wrap">${escapeText(w.quote.text)}</div>` : ""].filter(Boolean).join("<br>") : pageOf; const text = [own, part?.text, sig?.text, ...feet, w.quote?.text].filter(Boolean).join("\n\n");
          const keyHead: [string, string][] = mineKey ? [["Autocrypt", keyLine(from, mineKey)]] : []; if (w.full) { if (files.length !== 1) throw new MailError("full_empty"); return buildMail({ from: { name: w.name || me.name, address: from }, to: w.to, cc: w.cc, replyTo: w.replyTo, subject: w.subject, text: "", shut: { kind: w.full, bytes: files[0]!.bytes }, more: keyHead, date: l.due ?? now, mid: `${l.id}@${domainOf(from)}`, refs: w.refs }); }
          return buildMail({ from: { name: w.name || (secret ? "" : me.name), address: from }, to: w.to, cc: w.cc, replyTo: w.replyTo, subject: titled, text: text + (foot?.text ?? ""), ...(html ? { html: html + (foot?.html ?? "") } : {}), ...(w.receipt && !w.stop || asked && !link || mineKey || w.secrecy && w.secrecy !== "public" ? { more: [...keyHead, ...markHeads(w.secrecy || undefined), ...(w.receipt && !w.stop ? [["Disposition-Notification-To", from]] : []), ...(asked && !link ? [[POLL, `${me.id}.${asked.id}`]] : [])] as [string, string][] } : {}), ...(w.stop ? { more: [["List-Unsubscribe", `<${w.stop.link}>`], ["List-Unsubscribe-Post", "List-Unsubscribe=One-Click"], ["Precedence", "bulk"]] as [string, string][] } : {}), ...(w.calendar ? { calendar: w.calendar } : {}), date: l.due ?? now, mid: `${l.id}@${domainOf(from)}`, refs: w.refs, files }); }, raw = build("");
        const proof: Proof = { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(from)], locked: true }, { parcel } = await toParcel(raw, from, proof, now), key = k.key(parcel.family);
        await k.hold(key, me.id, now); await k.save(key, raw); await box.keepOwn({ ...parcel, raw: key }, now, w.answers ? { id: w.answers, who: l.who, ...(l.id.startsWith(FROM_CHAT) && !w.passed ? { told: true } : {}) } : undefined, await this.vows(c));
        let go = raw, notice = ""; if (w.lock && !stop) {                                           // only the notice travels; without a link to open it, nothing does
          if (!this.w.site) throw new MailError("lock_no_link"); const who = { name: w.name || (secret ? "" : me.name), address: from }, lock = await box.lockMake(l.id, w.lock, who, addressesIn(w), now); if (!lock.key) await box.lockHolds(lock.id, await k.saveFile(raw)); await this.w.registry().putLink(lock.id, `${c}/${me.id}`, lock.ends, now);
          go = lockMail(w.lock, { from: who, to: w.to, cc: w.cc, replyTo: w.replyTo, subject: w.subject, refs: w.refs, mid: `${l.id}@${domainOf(from)}`, date: l.due ?? now, link: linkTo(await this.home(c), `locked=${lock.id}.${lock.code}`) }); notice = (await toParcel(go, from, proof, now)).parcel.family;
        }
        const seen = new Set([...w.to, ...w.cc].map((p) => plain(p.address))), trips: Trip[] = [], here: string[] = [], far: string[] = [];
        for (const a of addressesIn(w)) {
          const hidden = !seen.has(a); if (stop) { trips.push({ address: a, hidden, state: "refused", code: 550, words: `company_rule ${stop.text}` }); continue; } const ours = (await this.w.registry().companyOf(a)) !== null;
          if (!ours) { far.push(a); trips.push({ address: a, hidden, state: "going" }); } else if (await this.stands(a, now) === "yes") { here.push(a); trips.push({ address: a, hidden, state: "there", locked: true }); } else trips.push({ address: a, hidden, state: "refused", code: 550, words: await this.shutTo(a, parcel.family, from, now) ? "This mailbox is closed." : "There is no such address here." });
        }
        const together = asked ? here.filter((a) => !asked!.links.some((p) => p.address === a)) : here; if (together.length) { const r = await this.receive({ from, to: together, raw: go, proof, at: now }); if (!r.ok) throw new MailError(r.why, r.text); }      // people on the same system get it at once, without leaving the house
        if (asked) for (const p of asked.links) { if (stop) break; const mail = build(p.link); if ((await this.w.registry().companyOf(p.address)) === null) await this.w.send(c, { key: `post:${parcel.family}:${p.link.slice(0, 12)}`, mailbox: me.id, from, to: [p.address], raw: mail }); else if (here.includes(p.address)) { const r = await this.receive({ from, to: [p.address], raw: mail, proof, at: now }); if (!r.ok) throw new MailError(r.why, r.text); } }
        else if (far.length) await this.w.send(c, { key: `post:${parcel.family}`, mailbox: me.id, from, to: far, raw: go });
        if (!stop) for (const d of then) if (d.do === "copy" && !here.includes(d.to)) await this.receive({ from, to: [d.to], raw, proof, at: now });
        if (!stop && (!this.w.has || await this.w.has(c, "proof_of_sending"))) { const m = readMail(raw); await box.sealSent(parcel.family, { mid: m.mid, from: { name: m.from[0]?.name ?? "", address: from }, subject: m.subject, to: w.to, cc: w.cc, hidden: addressesIn(w).filter((a) => !seen.has(a)).map((address) => ({ name: "", address })), print: await printOf(m), files: files.filter((f) => !f.cid).map((f) => ({ name: f.name, size: f.bytes.length })), ...(w.lock ? { apart: "lock" as const } : asked?.links.length ? { apart: "poll" as const } : {}) }, now); }
        if (!stop && w.answers && !w.full && !w.lock && (!this.w.has || await this.w.has(c, "answers_that_learn"))) await box.answerSent(parcel.family, gist("", own), now);
        await box.leftNow(l.id, parcel.family, [], now, l.who, notice); await box.news(parcel.family, trips, now); return [];
      }
      case "unopened": {                                                // nobody opened it in time: the next ones on the ladder are called
        const m = await box.message(family); if (!m || ["trash", "spam", "held", "door"].includes(m.place) || await box.touched(family)) return [];
        const to = String(d["to"]), kids = await box.climbed(family, to) ? [] : await this.up(c, me.id, family, to, m.info.path, m.wrote_to[0] ?? "", true, now);
        for (const next of (await co.route(to)).boxes) if (!m.info.path.includes(next.id) && await this.w.mailbox(c, next.id).called(family, await co.stepsFrom(next.id), now)) await this.w.wake(c, next.id);
        return kids;
      }
      case "climb": return this.up(c, me.id, family, String(d["to"]), d["path"] as string[], String(d["wroteTo"] ?? ""), d["answered"] === true, now, d["tight"] === true);
    }
  }
  /** What may not simply leave: found when it was sent, and looked for again only when it wasn't. */
  private async leak(c: string, co: Far<Company>, me: MailboxInfo, k: Keeper, l: LetterRow): Promise<LeakSeen | null> {
    if (this.w.has && !await this.w.has(c, "stop_leaks")) return null; const rules = await co.leaks(); if (!rules.on) return null; const eyes = this.w.eyes;
    const seen = await leakLook({ rules, ours: (await co.domains()).filter((d) => d.state === "on").map((d) => d.name), letter: l.letter, version: l.version, read: (key) => k.readFile(key), ...(eyes ? { eyes: (p) => eyes(c, p) } : {}) }); if (seen && seen !== l.letter.leak) await this.w.mailbox(c, me.id).leakKeep(l.id, seen); return seen;
  }
  /** What the secrecy mark of an email asks for now, by the rules of this moment. */
  private async marked(c: string, co: Far<Company>, me: MailboxInfo, w: LetterRow["letter"]): Promise<Marked | null> { if (w.stop || this.w.has && !await this.w.has(c, "secrecy_marks")) return null; const r = await co.secrecy(); if (!r.on) return null; const from = w.answers || w.passes, old = from ? (await this.w.mailbox(c, me.id).message(from))?.info.secrecy : undefined; return markOn(r, w, old, (await co.domains()).filter((d) => d.state === "on").map((d) => d.name)); }
  /** A marked email doesn't climb to an address outside. The record says that it stayed. */
  private async stays(co: Far<Company>, mark: Secrecy | undefined, subject: string, to: string[], now: number): Promise<boolean> { if (!mark || !to.length || !markStays(await co.secrecy(), mark)) return false; await co.note({ who: "", what: "mark.stays", about: { name: subject.slice(0, 120), mark, to: to.slice(0, 3).join(", ") }, device: "" }, now); return true; }
  /** True when somebody has to look at this email first, or when it only waits for its hour now that nobody has to. */
  private async looksFirst(c: string, me: MailboxInfo, id: string, now: number): Promise<boolean> {
    const co = this.w.company(c), box = this.w.mailbox(c, me.id), l = await box.letter(id); if (!l || l.state === "asking") return true; if (l.state !== "waiting") return false; if (l.letter.passed) return (l.due ?? now) > now;                // its own job comes at that hour
    const w = l.letter, then = await wayOutOf(co, me, w), groups = then.flatMap((d) => d.do === "check" ? [d.who] : []), leak = await this.leak(c, co, me, this.w.keeper(c, me.branch), l); const mark = await this.marked(c, co, me, w); if (leak?.does === "check") groups.push((await co.leaks()).who); if (mark?.does === "check") groups.push((await co.secrecy()).who); if (leak?.does === "stop" || mark?.does === "stop" || mark?.does === "pass") return (l.due ?? now) > now; if (!groups.length || then.some((d) => d.do === "refuse")) return (l.due ?? now) > now && !await box.goesFree(id, "", now);
    const run = w.stop ? id.slice(0, id.lastIndexOf("-")) : "", x = await co.checkAsk({ id: `${me.id}.${run || `${id}.${l.version}`}`, mailbox: me.id, letter: id, many: run !== "", writer: await box.writerOf(id), subject: w.subject, groups }, now);
    if (!x || x.state === "yes") return !await box.goesFree(id, x?.by ?? "", now); const from = { name: w.name || me.name, address: plain(w.from) || me.address };
    if (x.state === "open") for (const p of x.people) if (!p.family) { const to = await co.mailbox(p.mailbox), family = await this.bringCheck(c, to, x.id, checkMail({ from, to: { name: to.name, address: to.address }, subject: x.subject }, `check.${(await sha256Hex(utf8(`${x.id} ${p.person}`))).slice(0, 32)}@${domainOf(me.address)}`, now), from.address, now); await co.checkMailed(x.id, p.person, family); }
    if (!await box.asking(id, x.id, x.names, now)) await co.checkGone(x.id, now); else if (x.state === "no") await box.checkNo(x.id, x.by, x.words, now); return true;
  }
  private salt = "";
  /** A new customer sends a little more every day. An email over today's number, or from an account that shares too much with many others, isn't refused: it waits and asks again. */
  private async growsFirst(c: string, me: MailboxInfo, id: string, now: number): Promise<boolean> {
    const co = this.w.company(c), says = await co.growSays(now); if (!says) return false; const box = this.w.mailbox(c, me.id), l = await box.letter(id), reg = this.w.registry(); if (l?.state !== "waiting") return false; if ((l.due ?? now) > now) return true;
    const w = l.letter; let n = 0; for (const a of addressesIn(w)) if ((await reg.companyOf(a)) !== c) n++; if (!n) return false; let held = says.held;                              // other customers of ours are strangers too
    if (!held && await co.ringYoung(now)) {
      const own = (await co.domains()).map((x) => houseOf(x.name)), links = linkSigns([...linksIn(w.html), ...(w.text.match(/https?:\/\/[^\s<>"')]+/g) ?? [])], own), words = w.full || w.lock ? [] : wordSigns(gist(w.subject, w.text || htmlWords(w.html)));
      this.salt ||= await reg.ringSalt(); const r = await reg.ringSee(c, await signsOf(this.salt, [...words.map((say) => ({ kind: "words" as const, say })), ...links.map((say) => ({ kind: "link" as const, say }))]), n, now); for (const f of new Set([...r.fresh, ...(r.held ? [c] : [])])) await this.w.company(f).growHold(true); held = r.held;
    }
    let at = await co.growTake(`post:${id}`, n, now), why: "grow" | "look" | "busy" = held ? "look" : "grow"; if (!at) { at = await this.dayTake(co, n, now, false); why = "busy"; } if (!at) return false; await box.letterWaits(id, why, at); return true;
  }
  /** The number of the whole day, for everybody in this app together. */
  private async dayTake(co: Far<Company>, n: number, now: number, go: boolean): Promise<number> { return this.w.dayMost === undefined || !n || !await co.growSays(now) ? 0 : this.w.registry().dayTake(n, now, this.w.dayMost, await co.pays(now), go); }
  /** Everything else that leaves is counted too. What a person set going by hand can wait; what answers somebody can't. */
  private async out(c: string, m: Outgoing, now: number, may: "wait" | "go" = "go"): Promise<void> { const co = this.w.company(c); let at = await co.growTake(m.key, m.to.length, now); if (at && may === "wait") throw new MailError("grow_waits", String(at)); at = await this.dayTake(co, m.to.length, now, may === "go"); if (at) throw new MailError("app_full", String(at)); await this.w.send(c, m); }
  private async bringCheck(c: string, to: MailboxInfo, id: string, raw: Uint8Array, from: string, now: number): Promise<string> {
    const k = this.w.keeper(c, to.branch), { parcel } = await toParcel(raw, from, { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [domainOf(from)] }, now), key = k.key(parcel.family); await k.hold(key, to.id, now); await k.save(key, raw);
    await this.w.mailbox(c, to.id).deliver({ ...parcel, raw: key }, { check: id, wroteTo: to.address, steps: [], path: [], up: "", answered: true, bill: false, mine: [to.address, ...await this.w.company(c).addressesOf(to.id)], now }); await this.w.wake(c, to.id); return parcel.family;
  }
  /** Makes the list of the business and ours the same. Without another list there is nothing to do; one that can't be reached is an error, and the job is tried again. */
  /** Once a day: who of the staff is away, so they are not on duty, and a word to each the day before. The staff service being away changes nothing until tomorrow. */
  async samePeople(c: string, now: number): Promise<void> {
    const h = await this.w.work?.(c); if (!h?.people) return; const co = this.w.company(c), said = await h.people(c).then(staffLooked, () => null); if (!said) return; const off = await co.staffOffs(said.rows);
    for (const b of await co.mailboxes()) if (b.kind === "shared" && b.state === "on") { await this.w.mailbox(c, b.id).setOff(off, now); await this.w.wake(c, b.id); }
    const today = Math.floor(now / 86_400_000) * 86_400_000, day = (ms: number): string => new Date(ms).toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    for (const o of off) if (o.first >= today && o.first <= today + 86_400_000) { const own = (await co.ownBoxes(o.person))[0]; if (own) await this.tell(c, own, `off:${o.person}:${o.first}`, "You are away soon", `You are away ${o.first === o.last ? `on ${day(o.first)}` : `from ${day(o.first)} to ${day(o.last)}`}.\n\nMeanwhile you are not on duty in shared mailboxes. If people should get an answer while you are away, switch on your automatic answer in the settings.`, now); }
  }
  private async sameStops(c: string): Promise<void> { const h = await this.w.stops?.(c); if (h) await tradeStops(h, this.w.company(c), c); }
  /** One step up the ladder: every mailbox there gets its copy, and an address outside is written to. */
  private async up(c: string, me: string, family: string, to: string, path: string[], wroteTo: string, answered: boolean, now: number, tight = false): Promise<{ family: string; mailbox: string }[]> {
    const co = this.w.company(c), box = this.w.mailbox(c, me), m = await box.message(family); if (!m) return []; const k = this.w.keeper(c, (await co.mailbox(me)).branch);
    const raw = await k.read(m.raw); if (!raw) throw new MailError("email_missing", m.raw);
    const r = await co.route(to); if (r.closed.length) await co.missed(r.closed, family, m.from.address, now); if (!r.found && r.via) return [];
    if (!r.found && await this.stays(co, m.info.secrecy, m.subject, [to], now)) return []; if (!r.found && tight) { await co.note({ who: "", what: "target.stays", about: { mailbox: me, to }, device: "" }, now); return []; } if (!r.found) { await this.out(c, { key: `climb:${family}:${to}`, mailbox: me, from: "", to: [to], raw: addTop(raw, [`${PASSED}: ${path.join(" ")}`]) }, now, "wait"); return []; }
    const { parcel } = await toParcel(raw, m.info.machine === "bounce" ? "" : m.from.address, m.info.proof, m.at), kids: { family: string; mailbox: string }[] = [];
    for (const next of r.boxes) {
      if (path.includes(next.id)) continue;                                                     // it was there already: no circles
      const got = await this.keep(c, next, raw, { ...parcel, machine: m.info.machine as typeof parcel.machine, ...(parcel.secrecy ? { secrecy: m.info.secrecy } : {}) } as typeof parcel, { wroteTo: wroteTo, steps: await co.stepsFrom(next.id), path, up: me, answered: answered, bill: m.info.bill, mine: await co.addressesOf(next.id), now: m.at > now ? m.at : now });
      kids.push({ family, mailbox: next.id }); if (got) await this.w.wake(c, next.id);
    }
    if (!await this.stays(co, m.info.secrecy, m.subject, r.outside, now)) for (const o of r.outside) await this.out(c, { key: `climb:${family}:${o}`, mailbox: me, from: "", to: [o], raw: addTop(raw, [`${PASSED}: ${path.join(" ")}`]) }, now, "wait");
    return kids;
  }
}
