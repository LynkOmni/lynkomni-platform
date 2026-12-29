/** The one door between a mail screen and the engine. Every question a screen may ask is a line in CALLS, with the function of the plan it belongs to and who may ask it.
 * Each app has its own copy of this program, its own storage, logins and keys, and knows from birth which app it is: the sold app answers only what the plan marks for it,
 * and whatever isn't listed doesn't exist for it. Nothing here reaches from one app into the other. */
import { linksIn, pressable } from "./links.js"; import { lookAtLink } from "./safelink.js";
import type { SignRule } from "./signs.js"; import { wallOf, zoneOk } from "./when.js";
import { MOST_WRITERS } from "./joint.js"; import type { Change as Piece } from "./together.js"; import { MOST_PEOPLE, type Head } from "./letter.js";
import { checked, readWork, WORKS, type Work, type WorkDraft, type WorkHouse, type WorkMade } from "./work.js";
import { TURN_KINDS } from "./turn.js";
import { BRING_MOST, unpacked } from "./bring.js"; import { bringOne, lookOld } from "./move.js"; import type { Dial } from "./old.js"; import { askToStop, mayAsk, pictureFrom, type Fetcher, type Poster } from "./outside.js";
import { hidePays } from "./money.js";
import { factsOf, signedWith, type Doneness } from "./deeds.js"; import { AREAS, RUNS, touchOf } from "./roles.js"; import { KEPT, RISKY, type Flow } from "./house.js"; import { takeBack, wayOut } from "./post.js"; import type { PullAsk } from "./mailbox.js";
import { emptyFor, fill, holesIn, MASS_MOST, readersIn, sift, stoppedIn, type Reader } from "./merge.js";
import { MailError, type Company, type Limits, type Registry, type MailboxInfo, type MailboxKind, type Right, type When } from "./company.js";
import { UNDO_MS, type Action, type Mailbox, type MessageRow, type NewRule, type Pick, type QuickDo, type Sorted } from "./mailbox.js";
import { flat, type Loose } from "./book.js";
import { COPY_FOR, csv, safeName, zip, type Entry } from "./copy.js";
import type { Keeper } from "./store.js";
import type { Far } from "./post.js";
import type { Proof } from "./passkey.js";
import type { Second, Session, SignIn, StepAction, Told, Where } from "./signin.js";
import { PIECE, type BigFile, type Shares } from "./share.js";
import { FUNCTIONS, TIER_LIMITS } from "./plan.generated.js";
import { randomName, sha256Hex, utf8 } from "./bytes.js";
import { asciiDomain, domainOf, isAddress, NOWHERE, plain } from "./address.js";
import { clean, escapeText } from "./clean.js";
import { fileOf, htmlWords, readMail } from "./mime.js"; import { codeIn } from "./code.js"; import { freshWords } from "./promise.js"; import { helpHear, helpSee, helpShort, helpSpeak, helpWords, helpWrite, LANGS, TONES, usable, WRITES, type Smart } from "./smart.js";
import { newcomers } from "./many.js";
import { seeInto } from "./see.js";
import type { PushTo } from "./push.js";
import { cardsIn } from "./card.js"; import { MOST_EVENTS, readIcs, writeIcs, type Method } from "./ics.js"; import { inviteIn } from "./post.js"; import type { CalHow } from "./mailbox.js"; import type { TaskIn } from "./todo.js"; import type { Clock } from "./rota.js"; import type { Plan, Scope, Show } from "./diary.js"; import type { CalMay } from "./company.js";
import { readPicture, PHOTO_MOST, type Picture } from "./picture.js"; import { letterSays, PAGE_MOST, PAGES, paperMail } from "./paper.js";
import { addressesIn, whyOf, type Letter, type LetterRow, type SendLimits } from "./letter.js"; import { lockShown, lockWish } from "./lock.js";
import type { Condition, Doing } from "./rules.js";
import type { Dns } from "./dns.js"; import { dmarcLine, lookAt, type Home } from "./domain.js"; import { liveOf, nextStep } from "./shield.js"; import { TRUST_DAYS } from "./trust.js";
import { held, holds, linkTo, pathOf } from "./place.js";
import { lookNow, siteOf, type Places } from "./ownlook.js";
import { checkDesign, makeSignature, type Design, type Details } from "./signature.js";

export type AppKind = "own" | "sold";
/** Free 0, Plus 1, Pro 2, Max 3; null is the group's own app, which has no tiers. */
export type Tier = 0 | 1 | 2 | 3 | null;
export interface ApiWorld {
  /** A locked line to an old mail service. */ dial?: Dial; site: string; registry(): Far<Registry>; blob(key: string): Promise<Uint8Array | null>;
  /** Asks an address on the internet for a picture. */
  fetcher: Fetcher; /** Hands a short text to an address on the internet, to stop a newsletter. */ poster: Poster;
  /** The internet's address book, and where the mail of a domain of ours has to arrive. */
  dns: Dns; home(domain: string): Promise<Home>;
  signin(shard: string): Far<SignIn>; company(id: string): Far<Company>; mailbox(company: string, id: string): Far<Mailbox>; shares(company: string, id: string): Far<Shares>; keeper(company: string, branch: string): Keeper;
  /** The domains of the business's other services, whose alerts can be sent on by their kind. */ alertsFrom?: string[];
  /** Where a web address of a company's own is set up. Left out: there is none yet. */ places?: Places;
  /** Lists of dangerous places that answer over the name service. */ linkLists?: string[];
  /** The services an email can become work in. */ work?(company: string): Promise<WorkHouse | null>;
  wake(company: string, mailbox: string): Promise<void>; tier(company: string): Promise<Tier>;
  /** Puts a warning into one mailbox of the person, once, however often it is asked. */
  warn(company: string, mailbox: string, key: string, t: Told): Promise<void>;
  /** The way back in, sent to the address outside. */
  wayBack(to: string, code: string, opens: number): Promise<void>;
  /** The public half of the server's key for alerts, or nothing when alerts for a closed app are not set up. */ pushKey?(): Promise<string>; /** The language model for the smart help. Without one, or with one that keeps what it is sent, there is no smart help. */ smart?: Smart;
  now(): number; /** Hears what broke, with the number the person sees. */ broke(ref: string, e: unknown): void;
}
export type Args = Record<string, unknown>;
export interface Kit { w: ApiWorld; who: Session; si: Far<SignIn>; co: Far<Company>; box: Far<Mailbox>; info: MailboxInfo; keep: Keeper; now: number; tier: Tier; where: Where; most(k: keyof typeof TIER_LIMITS): number | null }
export type May = "me" | Right | "run" | "own";
export interface Call { fn: string; may: May; /** Asks once more who it is, for this action. */ sure?: StepAction; run(k: Kit, a: Read): Promise<unknown> }

const maxed = (fn: string, tier: Tier): boolean => tier === null || tier === 3 && has(fn, tier);
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
/** Reads what a screen sent. Anything of the wrong kind or size stops here. */
export class Read {
  constructor(private a: Args) {}
  has = (k: string): boolean => this.a[k] !== undefined && this.a[k] !== null;
  s(k: string, most = 1000): string { const v = this.a[k]; need(typeof v === "string" && v.length <= most, "asked_wrong", k); return v as string; }
  so(k: string, most = 1000): string { return this.has(k) ? this.s(k, most) : ""; }
  n(k: string, low = 0, high = Number.MAX_SAFE_INTEGER): number { const v = this.a[k]; need(Number.isSafeInteger(v) && (v as number) >= low && (v as number) <= high, "asked_wrong", k); return v as number; }
  b(k: string): boolean { const v = this.a[k]; need(typeof v === "boolean", "asked_wrong", k); return v as boolean; }
  l(k: string, most = 1000, each = 1000): string[] { const v = this.a[k]; need(Array.isArray(v) && v.length <= most && v.every((x) => typeof x === "string" && x.length <= each), "asked_wrong", k); return v as string[]; }
  o<T>(k: string, most = 200_000): T { const v = this.a[k]; need(v !== null && typeof v === "object" && JSON.stringify(v).length <= most, "asked_wrong", k); return v as T; }
  one<T extends string>(k: string, of: readonly T[]): T { const v = this.s(k); need((of as readonly string[]).includes(v), "asked_wrong", k); return v as T; }
}
const ACTIONS = ["read", "unread", "star", "unstar", "pin", "unpin", "archive", "inbox", "trash", "spam", "not_spam", "snooze", "label", "unlabel", "mute", "unmute", "delete"] as const satisfies readonly Action[];
const FN_OF: Partial<Record<Action, string>> = { snooze: "snooze", mute: "mute", unmute: "mute", star: "stars_flags_and_pins", unstar: "stars_flags_and_pins", pin: "stars_flags_and_pins", unpin: "stars_flags_and_pins", label: "labels_and_folders", unlabel: "labels_and_folders", spam: "block_and_report", not_spam: "block_and_report" };
/** The time machine writes down each quarter of an hour. */
const quarter = (a: Read): number => Math.floor(a.n("at") / 900_000) * 900_000;
const pick = (a: Read, k: Kit): Pick => ({ inside: has("search_inside_files", k.tier), ...(a.has("ids") ? { ids: a.l("ids", 5000) } : {}), ...(a.has("threads") ? { threads: a.o<number[]>("threads").filter(Number.isSafeInteger) } : {}), ...(a.has("search") ? { search: a.s("search") } : {}) });
/** What a screen may know of an email: never where it lies in the store. */
/** A device keeps the last emails of a long conversation, and one answer never grows far past some megabytes. */
const KEEP_LAST = 30, KEEP_PAGE = 12 * 1024 * 1024;
/** One email as the reader sees it. */
/** After how many minutes the next ones are called; only with the plan that has the ladder map. */
function callsIn(k: Kit, a: Read): number { const n = a.has("within") ? a.n("within") : 0; need(!n || has("ladder_map", k.tier), "not_in_plan", "ladder_map"); return n; }
/** Where this email is on the ladder: every mailbox that holds it from the bottom up, who opened it, and whom the clock calls next. Nothing for an email that lies in one place only. */
async function standing(k: Kit, m: MessageRow) {
  if (m.mine || !has("ladder_map", k.tier)) return null; const s = await k.box.standing(m.id); if (!s.kin.length && !s.next.length) return null;
  const all = await k.co.mailboxes(), people = new Map((await k.co.people()).map((p) => [p.id, p.name])); type At = { id: string; w: Awaited<ReturnType<typeof k.box.whereIs>> }; const at: At[] = [], met = new Set([k.info.id]);
  for (let next = [k.info.id]; next.length && at.length < 40;) { const l = await Promise.all(next.map(async (id): Promise<At> => ({ id, w: await k.w.mailbox(k.who.company, id).whereIs(m.id) }))); at.push(...l); next = [...new Set(l.flatMap((x) => x.w?.kin ?? []))].filter((id) => !met.has(id)); for (const id of next) met.add(id); }
  return { rows: at.filter((x) => x.w).sort((x, y) => x.w!.deep - y.w!.deep).map(({ id, w }) => { const b = all.find((x) => x.id === id), mine = s.marks.filter((x) => x.mailbox === id && x.what !== "called"), last = mine[mine.length - 1]; return { address: b?.address ?? "", name: b?.name ?? "", here: id === k.info.id, place: w!.place, did: last ? { what: last.what, who: people.get(last.who) ?? "", at: last.at } : null, called: s.marks.find((x) => x.mailbox === id && x.what === "called")?.at ?? null }; }), next: s.next };
}
async function opened(k: Kit, m: MessageRow, how: { show: boolean; light: boolean; mark: boolean }) { const { show, light } = how, mail = readMail(await rawOf(k, m)), c = clean(mail.html || `<div>${pressable(mail.text, escapeText).replace(/\r?\n/g, "<br>")}</div>`, { pictures: show ? "show" : "ask", light, via: (u) => `${k.where.place ?? ""}/api/picture?box=${encodeURIComponent(k.info.id)}&id=${encodeURIComponent(m.id)}&url=${encodeURIComponent(u)}`, inside: (cid) => { const f = mail.files.find((x) => x.cid === cid); return f ? fileLink(k, m.id, f.path) : null; } }); if (how.mark && !m.read) await k.box.act({ ids: [m.id] }, "read", { now: k.now, who: k.who.person }); const hide = await k.box.unsure(m.id); const wish = m.info.asks && !m.info.asked && !m.mine && ["inbox", "archive", "snoozed"].includes(m.place) && has("read_receipt", k.tier) ? await k.box.seenWish() : ""; if (how.mark && wish === "always" && await k.co.may(k.who.person, k.info.id, "answer") && await k.box.saySeen(m.id, true, k.info.address, k.now)) await k.w.wake(k.who.company, k.info.id); const made = k.w.work ? await workMade(k, m.id) : []; return { ...seen(m), ...(made.length ? { made } : {}), ...(!m.mine && await k.box.isBlocked(m.from.address) ? { blocked: true } : {}), ...(wish === "ask" ? { seen_ask: true } : {}), html: hidePays(c.html, hide), ...(hide.length ? { preview: hidePays(m.preview, hide) } : {}), designed: !!mail.html, cards: m.info.proof.dmarc === "pass" && m.place !== "spam" ? cardsIn(mail.html) : [], pictures: c.pictures.length, trackers: c.trackers, false_links: c.false_links, cut: c.cut, waits: { n: c.waits.length, bytes: c.waits.reduce((n, w) => n + (w.bytes || (mail.files.find((f) => f.cid === w.cid)?.bytes.length ?? 0)), 0) }, handled: await k.box.handled(m.id), standing: await standing(k, m), ...(m.mine ? await k.box.lockOf(m.id, k.now).then((l) => l ? { lock: lockSeen(l) } : {}) : {}), ...(m.info.must && has("must_read_notice", k.tier) ? { must: { id: m.info.must, ...await k.co.mustMine(m.info.must, k.who.person) } } : {}), invite: has("calendar_beside_the_mail", k.tier) ? await invited(k, m, mail.files.some((f) => f.type === "text/calendar" || /\.ics$/i.test(f.name)) ? await rawOf(k, m) : null) : null }; }
/** One help from the model: only when there is one, it is wanted and there is some left; what doesn't come doesn't count. */
async function smartly<T>(k: Kit, go: (s: Smart) => Promise<T>): Promise<T> { const s = k.w.smart; need(usable(s), "smart_none"); await k.co.smartTake(k.who.person, k.most("smart_help_a_month"), k.now); try { return await go(s!); } catch (e) { await k.co.smartBack(k.who.person, k.now); throw e; } }
/** The words of a talk for the model, each person's own only and the newest thirty. Nothing that may be a trap: a few neat lines would make it look honest. */
async function talkOf(k: Kit, thread: number, upTo = ""): Promise<{ id: string; from: string; words: string; code: string }[]> {
  const all = (await k.box.thread(thread)).filter((m) => m.place !== "trash"), end = upTo ? all.findIndex((m) => m.id === upTo) + 1 : all.length, l = all.slice(0, end).slice(-30); need(l.length, "message_unknown", String(thread)); for (const m of l) need(m.place !== "spam" && m.place !== "held" && !(m.info.money && (await k.box.unsure(m.id)).length), "smart_unsafe");
  return Promise.all(l.map(async (m) => { const mail = readMail(await rawOf(k, m)), words = freshWords(mail.text.trim() ? mail.text : htmlWords(mail.html)); return { id: m.id, from: m.from.name || plain(m.from.address).split("@")[0]!, words, code: codeIn(m.subject, words) }; }));
}
const seen = ({ raw: _raw, ...m }: MessageRow): Omit<MessageRow, "raw"> => m;
const message = async (k: Kit, id: string): Promise<MessageRow> => { const m = await k.box.message(id); if (!m) { const by = await k.box.wasTaken(id); need(!by, "mail_taken", by?.name ?? ""); } need(m, "message_unknown", id); return m!; }, rawOf = async (k: Kit, m: MessageRow): Promise<Uint8Array> => { const r = await k.keep.read(m.raw); need(r, "message_unknown", m.id); return r!; };
const mine = async (k: Kit): Promise<string[]> => [k.info.address, ...await k.co.addressesOf(k.info.id)], ours = async (k: Kit): Promise<string[]> => (await k.co.domains()).map((d) => d.name);
const limits = (k: Kit): SendLimits => ({ day: k.most("emails_a_day"), month: k.most("emails_a_month") });
const workMade = async (k: Kit, id: string): Promise<(WorkMade & { who: string })[]> => Promise.all((await k.co.workOf(id)).map(async (w) => ({ ...w, who: (await k.co.person(w.who))?.name ?? "" })));
const lockSeen = (l: Awaited<ReturnType<Far<Mailbox>["lockOf"]>>): object | null => l && { how: l.how, hint: l.hint, at: l.at, ends: l.ends, over: l.over, called: l.called, used: l.used, last: l.last, people: l.people };
/** A draft as a screen may see it: that a password is set, never what became of it. */
const toShow = (l: LetterRow): object => { const { lock, ...x } = l.letter; return { ...l, letter: { ...x, ...(lock ? { lock: lockShown(lock) } : {}) } }; };
const LETTER = ["from", "name", "to", "cc", "bcc", "replyTo", "subject", "text", "html", "files", "answers", "refs", "signature", "quote", "plain", "every", "remind", "receipt"] as const;
function letter(a: Read): Partial<Letter> { const l = a.o<Record<string, unknown>>("letter", 1_900_000), out: Record<string, unknown> = {}; for (const f of LETTER) if (l[f] !== undefined) out[f] = l[f] === null && ["every", "remind"].includes(f) ? undefined : l[f]; for (const f of ["to", "cc", "bcc", "replyTo"]) if (out[f] !== undefined) need(Array.isArray(out[f]) && (out[f] as { address?: unknown; name?: unknown }[]).every((p) => typeof p?.address === "string" && typeof p.name === "string"), "asked_wrong", f); for (const f of ["from", "name", "subject", "text", "html", "answers"]) if (out[f] !== undefined) need(typeof out[f] === "string", "asked_wrong", f); if (typeof out["html"] === "string") out["html"] = clean(out["html"], { pictures: "show", inside: (c) => `cid:${c}` }).html; const q = out["quote"] as { html?: unknown; text?: unknown } | null | undefined; if (q) { need(typeof q.html === "string" && typeof q.text === "string", "asked_wrong", "quote"); out["quote"] = { html: clean(q.html as string, { pictures: "show" }).html, text: q.text }; } if (out["signature"] !== undefined) need(typeof out["signature"] === "string", "asked_wrong", "signature"); return out as Partial<Letter>; }
const ROW = (m: MailboxInfo): object => ({ id: m.id, address: m.address, name: m.name, kind: m.kind, state: m.state });

const readers = (a: Read): Reader[] => { const l = a.o<Reader[]>("people", 2_900_000); need(Array.isArray(l) && l.length <= MASS_MOST && l.every((r) => r && typeof r.address === "string" && r.address.length <= 320 && typeof r.name === "string" && r.name.length <= 300 && (r.more === undefined || r.more && typeof r.more === "object" && Object.values(r.more).every((x) => typeof x === "string"))), "asked_wrong", "people"); return l.map((r) => ({ address: r.address, name: r.name, more: r.more ?? {} })); };
/** Every question both apps may be asked. An app adds its own beside these when it is made; the sold app's are marked for it in the plan. */
export const CALLS: Record<string, Call> = {
  // ---- me
  "me.look": { fn: "light_and_dark", may: "me", run: (k, a) => k.co.setLook(k.who.person, a.o<Record<string, unknown>>("look", 20_000)) },
  "me": { fn: "many_mailboxes", may: "me", run: async (k) => { const mine = has("company_look", k.tier), firm = mine ? await k.co.logo() : null; if (mine) await lookNow(k, k.who.company); await k.co.over(k.now); const p = await k.co.person(k.who.person), l = await k.co.mailboxesOf(k.who.person), own = await k.co.ownBoxes(k.who.person), hands = new Map((await k.co.handsTo(k.who.person, k.now)).map((h) => [h.mailbox, h.name])); return { ...(firm ? { firm: { name: await k.co.named(), ...firm } } : {}), look: await k.co.look(k.who.person), name: p?.name ?? "", login: (await k.si.who(k.who.login)).name, device: k.who.device, careful: k.who.careful, runs: (await k.co.duty(k.who.person)).kind, works: has("email_becomes_work", k.tier) && !!(await k.w.work?.(k.who.company)), recovery: await k.si.recovery(k.who.login), knock: await knocks(k), boxes: await Promise.all(l.filter((m) => m.state !== "closed").map(async (m) => ({ ...ROW(m), own: own.includes(m.id), hand: hands.get(m.id) ?? "", addresses: await k.co.addressesOf(m.id), photo: !!await k.co.photo("mailbox", m.id), may: { answer: await k.co.may(k.who.person, m.id, "answer"), manage: await k.co.may(k.who.person, m.id, "manage") }, sort: await sortedIn(k.w.mailbox(k.who.company, m.id), m) }))) }; } },
  "me.push": { fn: "phone_tablet_computer", may: "me", run: async (k) => ({ key: k.w.pushKey ? await k.w.pushKey() : "" }) },
  "me.push.on": { fn: "phone_tablet_computer", may: "me", run: (k, a) => k.co.setPush(k.who.person, k.who.id, a.o<PushTo & { zone: string; words: { fresh: string; vip: string; called?: string; soon?: string } }>("device", 5000), k.now) },
  "me.push.off": { fn: "phone_tablet_computer", may: "me", run: (k, a) => k.co.dropPush(k.who.person, { endpoint: a.s("endpoint", 1000) }) },
  "me.ways": { fn: "two_step_sign_in", may: "me", run: (k) => k.si.ways(k.who.login) },
  "me.devices": { fn: "two_step_sign_in", may: "me", run: async (k) => (await k.si.sessions(k.who.login)).map((s) => ({ ...s, here: s.id === k.who.id })) },
  "me.history": { fn: "record_of_actions", may: "me", run: (k) => k.si.history(k.who.login) },
  "me.device.out": { fn: "two_step_sign_in", may: "me", run: async (k, a) => { const id = a.s("id"), done = await k.si.end(k.who.login, id, k.now); await k.co.dropPush(k.who.person, { session: id }); return done; } },
  "me.out": { fn: "two_step_sign_in", may: "me", run: async (k) => { await k.co.dropPush(k.who.person, { session: k.who.id }); return k.si.end(k.who.login, k.who.id); } },
  "me.out.everywhere": { fn: "two_step_sign_in", may: "me", run: async (k, a) => { const but = a.b("here_too") ? "" : k.who.id; await k.co.dropPush(k.who.person, { but }); return k.si.endAll(k.who.login, k.now, but, k.who.device); } },
  "me.question": { fn: "two_step_sign_in", may: "me", run: (k) => k.si.question(k.now, k.who.login) },
  "me.sure": { fn: "two_step_sign_in", may: "me", run: (k, a) => k.si.stepUp(k.who, a.one("action", ["password_change", "way_remove", "way_add", "backup_codes", "export", "recovery_address", "sign_out_all"]), a.o<Second | { password: string }>("how", 20_000), k.where, k.now) },
  "me.password": { fn: "two_step_sign_in", may: "me", run: async (k, a) => { const done = await k.si.setPassword(k.who, a.s("password", 2000), k.now); await k.co.dropPush(k.who.person, { but: k.who.id }); return done; } },
  "me.codes": { fn: "two_step_sign_in", may: "me", run: (k) => k.si.newCodes(k.who, k.now) },
  "me.way.remove": { fn: "two_step_sign_in", may: "me", run: (k, a) => k.si.removeWay(k.who, a.has("key") ? { key: a.s("key", 2000) } : "totp", k.now) },
  "me.back": { fn: "getting_back_in", may: "me", run: (k, a) => k.si.setBack(k.who, a.s("address"), k.now) },
  /** Somebody who may read my mailbox after a waiting time, if I ever can't. */
  "me.trust": { fn: "trusted_person", may: "me", run: async (k) => { const b = await myBox(k); return { trust: b ? await k.co.trustOf(b) : null, able: !!b, days: TRUST_DAYS, outside: await k.co.admin(k.who.person) === "owner", people: (await k.co.people()).filter((p) => p.state === "on" && p.id !== k.who.person && p.login && !p.id.startsWith(GUEST)).map((p) => ({ name: p.name, address: p.login })) }; } },
  "me.trust.set": { fn: "trusted_person", may: "me", sure: "recovery_address", run: async (k, a) => {
    const b = await myBox(k), address = plain(a.s("address", 320)); need(b, "no_box"); need(isAddress(address), "address_wrong", address); need((await k.co.people()).some((p) => p.state === "on" && plain(p.login) === address) || await k.co.admin(k.who.person) === "owner", "trust_inside");      // staff choose a colleague; only who owns the company may trust somebody outside with company mail
    const x = await k.co.trustSet(b!, k.who.person, { address, name: a.s("name", 200), days: a.n("days", 1, 365) }, k.now); if (x.fresh) { await k.w.registry().putLink(x.id, `${k.who.company}/${b}`, k.now + 50 * 365 * 86_400_000, k.now); await tellTrust(k, b!, [{ id: x.id, what: "invite", asked: 0, at: k.now }]); }
  } },
  "me.trust.again": { fn: "trusted_person", may: "me", run: async (k) => { const b = await myBox(k), t = b ? await k.co.trustOf(b) : null; need(b && t?.state === "invited", "trust_gone"); await tellTrust(k, b!, [{ id: await k.co.trustId(b!), what: "invite", asked: 0, at: k.now, n: Math.floor(k.now / 3_600_000) }]); } },
  /** I am here: a request that runs ends at once. */
  "me.trust.stop": { fn: "trusted_person", may: "me", run: async (k) => { const b = await myBox(k), id = b ? await k.co.trustStop(b) : ""; if (id) await tellTrust(k, b!, [{ id, what: "no", asked: k.now, at: k.now }]); return { stopped: !!id }; } },
  "me.trust.drop": { fn: "trusted_person", may: "me", run: async (k) => { const b = await myBox(k); if (b) await endTrust(k.w, k.who.company, k.co, b); } },
  "me.back.stop": { fn: "getting_back_in", may: "me", run: (k) => k.si.stop(k.who, k.now) },
  "me.photo": { fn: "profile_photo", may: "me", run: async (k, a) => k.co.setPhoto("person", k.who.person, await picture(k, a)) },
  /** What stands in the company's signature about this person, and what only the company may change. */
  "me.details": { fn: "assigned_to_staff", may: "me", run: async (k) => { const { photo: _p, email: _e, ...d } = await k.co.seenAs(k.who.person); return { details: d, locked: await k.co.lockedDetails(), used: await k.co.usedDetails() }; } },
  "me.details.set": { fn: "assigned_to_staff", may: "me", run: (k, a) => k.co.setDetails(k.who.person, a.o("details", 20_000), "self") },

  // ---- smart help: a model reads and writes, a person decides
  "smart": { fn: "off_switch", may: "me", run: async (k) => ({ ready: usable(k.w.smart), voice: has("voice_email", k.tier), hears: usable(k.w.smart) && !!k.w.smart.hear, together: has("write_together", k.tier), past: has("time_machine", k.tier) ? k.most("time_machine_days") ?? 365 : 0, paper: has("paper_letters_in", k.tier), sees: usable(k.w.smart) && !!k.w.smart.see, talk: has("two_languages_one_talk", k.tier), most: k.most("smart_help_a_month"), ...await k.co.smartState(k.who.person, k.now) }) },
  "smart.set": { fn: "off_switch", may: "me", run: (k, a) => k.co.setSmart(k.who.person, a.b("on")) },
  "smart.write": { fn: "write_and_reply", may: "answer", run: async (k, a) => {
    const how = a.one("how", WRITES), id = a.so("id"), l = how === "reply" ? await talkOf(k, (await message(k, id)).thread, id) : [];
    return smartly(k, (s) => helpWrite(s, { how, told: a.so("told", 4000), text: a.so("text", 60_000), tone: a.has("tone") && a.s("tone", 20) ? a.one("tone", TONES) : "", read: l.slice(-6), name: k.info.name }));
  } },
  "smart.short": { fn: "short_summary", may: "read", run: async (k, a) => {
    const thread = a.n("thread"), lang = a.one("lang", LANGS), l = await talkOf(k, thread), last = l[l.length - 1]; need(last, "message_unknown"); const what = `short/${lang}`, st = await k.co.smartState(k.who.person, k.now);
    if (st.company && st.mine) { const had = await k.box.aid(last!.id, what); if (had) return had; } const v = { ...await smartly(k, (s) => helpShort(s, l, lang)), count: l.length }; await k.box.keepAid(last!.id, what, thread, v, k.now); return v;
  } },
  "smart.words": { fn: "translate", may: "read", run: async (k, a) => {
    const m = await message(k, a.s("id")), to = a.one("to", LANGS), what = `words/${to}`, st = await k.co.smartState(k.who.person, k.now); need(m.place !== "held", "smart_unsafe"); if (st.company && st.mine) { const had = await k.box.aid(m.id, what); if (had) return had; }
    const mail = readMail(await rawOf(k, m)), v = await smartly(k, (s) => helpWords(s, { subject: m.subject, words: mail.text.trim() ? mail.text : htmlWords(mail.html) }, to)); await k.box.keepAid(m.id, what, null, v, k.now); return v;
  } },
  "paper.read": { fn: "paper_letters_in", may: "answer", run: async (k, a) => { const b = await k.keep.readFile(a.s("key", 300)); need(b, "file_unknown"); need(b!.length <= PAGE_MOST, "smart_long"); const p = readPicture(b!, PAGE_MOST), v = await smartly(k, (s) => helpSee(s, { bytes: p.bytes, type: p.type }, a.so("lang", 20))); return { ...v, ...letterSays(v.text) }; } },
  "paper.add": { fn: "paper_letters_in", may: "answer", run: async (k, a) => {
    const keys = a.l("pages", PAGES + 1); need(keys.length <= PAGES, "paper_pages", String(PAGES)); const day = a.s("day", 10), date = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T12:00:00Z`) : NaN; need(Number.isFinite(date) && date <= k.now + 36 * 3_600_000 && date > -2_208_988_800_000, "paper_day"); const pages: Picture[] = []; for (const x of keys) { const b = await k.keep.readFile(x); need(b, "file_unknown"); pages.push(readPicture(b!, PAGE_MOST)); }
    const say = a.o<{ page?: string; words?: string }>("say"), id = randomName(12), me = await k.co.person(k.who.person), raw = await paperMail({ pages, from: a.s("from", 200), subject: a.s("subject", 600), date: Math.min(date, k.now), words: a.so("words", 100_000), mid: `paper.${id}@${NOWHERE}`, to: { name: k.info.name, address: k.info.address }, say: { page: String(say.page ?? "{n}"), words: String(say.words ?? "") } });
    need(await bringOne(k.w, k.who.company, k.info, "", raw, { place: "inbox", read: true, star: false, labels: a.has("label") && a.s("label", 200) ? [a.s("label", 200)] : [] }, [], k.now, { by: me?.name ?? "", at: k.now }) === "got", "asked_wrong", "pages"); const m = await k.box.byMid(`paper.${id}@${NOWHERE}`); return { id: m?.id ?? "", thread: m?.thread ?? 0 };
  } },
  "voice.words": { fn: "voice_email", may: "read", run: async (k, a) => {
    const lang = a.so("lang", 20); if (a.has("key")) { const b = await k.keep.readFile(a.s("key", 300)); need(b, "file_unknown"); return smartly(k, (s) => helpHear(s, b!, lang)); }
    const m = await message(k, a.s("id")), path = a.s("path", 100), what = `hear ${path}`, st = await k.co.smartState(k.who.person, k.now); need(m.place !== "held", "smart_unsafe"); if (st.company && st.mine) { const had = await k.box.aid(m.id, what); if (had) return had; } const f = fileOf(await rawOf(k, m), path); need(f, "file_unknown"); const v = await smartly(k, (s) => helpHear(s, f!.bytes, lang)); await k.box.keepAid(m.id, what, null, v, k.now); return v;
  } },
  "smart.talk": { fn: "two_languages_one_talk", may: "answer", run: async (k, a) => { const to = a.so("to", 20); if (to) a.one("to", LANGS); await k.box.setTongue(a.n("thread"), to); } },
  "smart.speak": { fn: "two_languages_one_talk", may: "answer", run: (k, a) => { const to = a.one("to", LANGS), text = a.s("text", 60_000); return smartly(k, (s) => helpSpeak(s, text, to)); } },

  // ---- reading and sorting
  "mail.list": { fn: "conversations", may: "read", run: async (k, a) => { const r = await k.box.list(a.s("place") === "g:me" ? `g:${k.who.person}` : a.s("place"), { limit: a.has("limit") ? a.n("limit", 1, 200) : 50, next: a.so("next"), unread: a.has("unread") && a.b("unread"), but: a.so("but", 40), who: k.who.person }), folk = r.rows.some((x) => x.given) ? new Map((await k.co.whoOpens(k.info.id)).map((p) => [p.id, p.name])) : null; return { ...r, rows: r.rows.map((x) => ({ ...x, given: x.given ? { person: x.given.person, state: x.given.state, name: folk!.get(x.given.person) ?? x.given.person, me: x.given.person === k.who.person } : null })) }; } },
  "mail.counts": { fn: "conversations", may: "read", run: async (k) => ({ ...await countsFor(k), files: await k.w.shares(k.who.company, k.info.id).bytes(), all: gb(k.most("storage_gb")) }) },
  "mail.thread": { fn: "conversations", may: "read", run: async (k, a) => { const l = await k.box.thread(a.n("thread")), n = has("reactions_and_mentions", k.tier) ? await k.box.nods(l.map((m) => m.id)) : []; const tongue = has("two_languages_one_talk", k.tier) ? await k.box.tongue(a.n("thread")) : ""; return l.map((m, i) => { const own = n.filter((x) => x.id === m.id).map(({ id: _id, ...x }) => x); return { ...seen(m), ...(own.length ? { nods: own } : {}), ...(tongue && i === l.length - 1 ? { tongue } : {}) }; }); } },
  "mail.search": { fn: "search_bar_on_top", may: "read", run: async (k, a) => { const r = await k.box.search(a.s("words"), { now: k.now, limit: 50, next: a.so("next"), inside: has("search_inside_files", k.tier) }); return { ...r, rows: r.rows.map(seen) }; } },
  /** One search over every mailbox the person may open. Each mailbox answers for itself, so nothing they may not read can come back. */
  "mail.search.all": { fn: "search_all_mailboxes", may: "me", run: async (k, a) => { const words = a.s("words"), at = a.so("next", 20_000), from = at ? ((): Record<string, string> => { try { return JSON.parse(at) as Record<string, string>; } catch { throw new MailError("asked_wrong", "next"); } })() : null; need(!from || Object.values(from).every((x) => typeof x === "string"), "asked_wrong", "next"); const boxes = (await k.co.mailboxesOf(k.who.person)).filter((b) => b.state !== "closed" && (!from || from[b.id])).slice(0, 200), got = await Promise.all(boxes.map(async (b) => ({ b, r: await k.w.mailbox(k.who.company, b.id).search(words, { now: k.now, limit: 50, next: from?.[b.id] ?? "", inside: has("search_inside_files", k.tier) }) }))), next = Object.fromEntries(got.filter((g) => g.r.next).map((g) => [g.b.id, g.r.next])); return { rows: got.flatMap((g) => g.r.rows.map((m) => ({ ...seen(m), box: g.b.id }))).sort((x, y) => y.at - x.at), next: Object.keys(next).length ? JSON.stringify(next) : "", wrong: got[0]?.r.wrong ?? [] }; } },
  "mail.open": { fn: "conversations", may: "read", run: async (k, a) => { const show = a.has("pictures") && a.b("pictures"); return opened(k, await message(k, a.s("id")), { show, light: !show && a.has("light") && a.b("light"), mark: true }); } },
  /** What a device keeps for use without internet: up to twenty conversations with their emails in full. Nothing is marked as read by it. What doesn't fit in one answer is asked for again. */
  "mail.keep": { fn: "no_internet", may: "read", run: async (k, a) => { const l: { thread: number; mails: unknown[] }[] = []; let bytes = 0; for (const t of a.o<number[]>("threads").filter(Number.isSafeInteger).slice(0, 20)) { const mails = (await k.box.thread(t)).slice(-KEEP_LAST), size = mails.reduce((n, m) => n + m.size, 0); if (l.length && bytes + size > KEEP_PAGE) break; bytes += size; const n = has("reactions_and_mentions", k.tier) ? await k.box.nods(mails.map((m) => m.id)) : [], open: unknown[] = []; for (const m of mails) { const own = n.filter((y) => y.id === m.id).map(({ id: _id, ...y }) => y); open.push({ ...await opened(k, m, { show: false, light: false, mark: false }), ...(own.length ? { nods: own } : {}) }); } l.push({ thread: t, mails: open }); } return l; } },
  /** How large the pictures from outside are, before a weak connection carries them. We fetch them ourselves, a few at a time, and stop counting at 30 MB. */
  "mail.weigh": { fn: "weak_internet_mode", may: "read", run: async (k, a) => { const m = await message(k, a.s("id")), all = clean(readMail(await rawOf(k, m)).html, { pictures: "ask" }).pictures.slice(0, 60); let bytes = 0, more = false; for (let i = 0; i < all.length; i += 4) { if (bytes > 30 * 1024 * 1024) { more = true; break; } for (const n of await Promise.all(all.slice(i, i + 4).map((u) => pictureFrom(u, k.w.fetcher).then((p) => p.bytes.length, () => 0)))) bytes += n; } return { n: all.length, bytes, more }; } },
  /** What is in a file, for the eye: words, lists and tables, without downloading it and without a program that could be tricked by it. */
  "mail.see": { fn: "preview", may: "read", run: async (k, a) => { const m = await message(k, a.s("id")), f = fileOf(await rawOf(k, m), a.s("path", 100)), hide = await k.box.unsure(m.id), h = (s: string): string => hidePays(s, hide); need(f, "file_unknown"); const v = await seeInto(f!.bytes, f!.name, f!.type); return { ...v, ...(hide.length ? { blocks: v.blocks.map((b) => b.t === "table" ? { ...b, rows: b.rows.map((r) => r.map(h)) } : { ...b, s: h(b.s) }) } : {}), size: f!.size }; } },
  /** A person asked the sender another way whether the new account is theirs. */
  "money.checked": { fn: "money_guard", may: "answer", run: (k, a) => k.box.payChecked(a.s("id"), a.b("right"), k.who.person, k.now) },
  /** One small picture as an answer. The words beside it are for mail programs that can't show it. */
  "mail.react": { fn: "reactions_and_mentions", may: "answer", run: async (k, a) => { const r = await k.box.react(a.s("id"), a.s("emoji", 40), { as: k.info.address, name: k.info.name, say: a.so("say", 300), now: k.now, free: await ours(k), limits: limits(k), mine: await mine(k) }); await k.w.wake(k.who.company, k.info.id); return r; } },
  "mail.unreact": { fn: "reactions_and_mentions", may: "answer", run: async (k, a) => ({ back: await k.box.unreact(a.s("id"), a.s("emoji", 40), k.info.address, k.now) }) },
  /** The reader says whether the sender may know. */
  "mail.seen": { fn: "read_receipt", may: "answer", run: async (k, a) => { const done = await k.box.saySeen(a.s("id"), a.b("yes"), k.info.address, k.now); if (done) await k.w.wake(k.who.company, k.info.id); return { done }; } },
  "mail.work": { fn: "email_becomes_work", may: "read", run: async (k, a) => {
    const m = await message(k, a.s("id")), h = await k.w.work?.(k.who.company) ?? null, made = await workMade(k, m.id), on = h ? await h.kinds(k.who.company).catch(() => { throw new MailError("work_away"); }) : { kinds: [] as Work[], currency: "" }; if (!a.has("kind")) return { kinds: on.kinds, made };
    const kind = a.one("kind", WORKS), zone = a.so("zone", 60) || "UTC"; need(on.kinds.includes(kind), "work_unknown"); need(zoneOk(zone), "zone_unknown", zone); const mail = readMail(await rawOf(k, m)), text = mail.text.trim() ? mail.text : htmlWords(mail.html); return { kinds: on.kinds, made, currency: on.currency, ...readWork(kind, { subject: m.subject, text, from: m.info.replyTo[0] ?? m.from }, wallOf(m.at, zone), on.currency) };
  } },
  "mail.work.make": { fn: "email_becomes_work", may: "answer", run: async (k, a) => {
    const m = await message(k, a.s("id")), d = checked(a.o<Partial<WorkDraft>>("draft", 20_000)), was = (await workMade(k, m.id)).find((x) => x.kind === d.kind); if (was) return { ...was, had: true }; need(m.place !== "spam" && m.place !== "held", "work_from_spam");
    const h = await k.w.work?.(k.who.company) ?? null; need(h, "work_unknown"); const got = await h!.make({ key: `${k.who.company}/${m.id}/${d.kind}`, company: k.who.company, mailbox: k.info.address, by: { name: (await k.co.person(k.who.person))?.name ?? "", address: k.info.address }, at: k.now, draft: d }).catch(() => { throw new MailError("work_away"); });
    const kept = await k.co.workKeep(m.id, { kind: d.kind, ...got, at: k.now, who: k.who.person }); return { ...kept, who: (await k.co.person(kept.who))?.name ?? "", had: false };
  } },
  "mail.lock.end": { fn: "locked_email", may: "answer", run: async (k, a) => { const id = a.s("id"), m = await message(k, id); need(m.mine, "message_unknown", id); await k.box.lockEnd(id, k.now); await k.w.wake(k.who.company, k.info.id); return k.box.lockOf(id, k.now).then(lockSeen); } },
  "mail.recall": { fn: "recall", may: "answer", run: async (k, a) => takeBack(k.w, k.who.company, k.info.id, a.s("id"), k.now) },
  "mail.act": { fn: "archive_trash_and_undo", may: "read", run: async (k, a) => { const what = a.one("action", ACTIONS), fn = FN_OF[what]; if (fn) allowed(fn, k.tier); if (what !== "read" && what !== "unread") need(await k.co.may(k.who.person, k.info.id, "answer"), "not_yours"); return k.box.act(pick(a, k), what, { now: k.now, who: k.who.person, ...(a.has("until") ? { until: a.n("until") } : {}), ...(a.has("label") ? { label: a.n("label") } : {}), mine: await mine(k) }); } },
  "mail.undo": { fn: "archive_trash_and_undo", may: "read", run: (k, a) => k.box.undo(a.s("undo"), k.now) },
  "mail.handle": { fn: "who_handled_it", may: "answer", run: (k, a) => k.box.handle(a.s("id"), a.one("what", ["closed", "reopened"]), k.who.person, k.now) },
  "mail.trips": { fn: "follow_an_email", may: "read", run: async (k, a) => (await k.box.trips(a.s("id"))).map((t) => ({ ...t, why: whyOf(t) })) },
  "labels": { fn: "labels_and_folders", may: "read", run: (k) => k.box.labels() },
  "labels.add": { fn: "labels_and_folders", may: "answer", run: (k, a) => k.box.addLabel(a.s("name", 200), { parent: a.has("parent") ? a.n("parent") : null, colour: a.so("colour", 30) }) },
  "labels.change": { fn: "labels_and_folders", may: "answer", run: (k, a) => k.box.changeLabel(a.n("id"), { ...(a.has("name") ? { name: a.s("name", 200) } : {}), ...(a.has("colour") ? { colour: a.s("colour", 30) } : {}), ...(a.has("parent") ? { parent: a.n("parent") || null } : {}) }) },
  // ---- the time machine
  "past": { fn: "time_machine", may: "read", run: (k, a) => { const l = a.o<number[]>("days", 4000); need(Array.isArray(l) && l.length <= 40 && l.every((x, i) => Number.isInteger(x) && (!i || x < l[i - 1]!)), "asked_wrong", "days"); return k.box.pastDays(l); } },
  "past.look": { fn: "time_machine", may: "manage", run: (k, a) => k.box.pastLook(quarter(a), k.now) },
  "past.back": { fn: "time_machine", may: "manage", run: async (k, a) => ({ id: await k.box.pastBack(quarter(a), k.now, k.who.person) }) },
  "past.undo": { fn: "time_machine", may: "manage", run: async (k, a) => ({ id: await k.box.pastUndo(a.s("id", 20), k.now, k.who.person) }) },
  "labels.drop": { fn: "labels_and_folders", may: "answer", run: (k, a) => k.box.dropLabel(a.n("id"), k.now) },
  "rules": { fn: "rules", may: "read", run: (k) => k.box.rules() },
  "rules.add": { fn: "rules", may: "manage", run: (k, a) => k.box.addRule(rule(a), k.most("rules")) },
  "rules.change": { fn: "rules", may: "manage", run: (k, a) => k.box.changeRule(a.n("id"), rule(a)) },
  "rules.drop": { fn: "rules", may: "manage", run: (k, a) => k.box.dropRule(a.n("id")) },
  "people.marked": { fn: "vip_people", may: "read", run: (k) => k.box.marked() },
  "people.one": { fn: "vip_people", may: "read", run: (k, a) => k.box.known(a.s("address")) },
  "people.vip": { fn: "vip_people", may: "answer", run: (k, a) => k.box.setVip(a.s("address"), a.b("on"), k.most("vip_people")) },
  "people.block": { fn: "block_and_report", may: "answer", run: (k, a) => k.box.person(a.s("address"), a.b("on") ? "blocked" : "") },
  "people.let_in": { fn: "new_senders_at_the_door", may: "answer", run: (k, a) => k.box.person(a.s("address"), "in") },

  // ---- the calendar beside the mail. A calendar lies in one mailbox and can be shown in others; `home` says where it lies.
  "cal": { fn: "calendar_beside_the_mail", may: "read", run: async (k) => { const [own, to, others] = await Promise.all([k.box.cals(k.now), has("shared_calendars", k.tier) ? k.co.calWith(k.info.id) : [], has("shared_calendars", k.tier) ? k.co.calFor(k.info.id) : []]), names = new Map<string, Map<string, { name: string; colour: string }>>(); for (const h of new Set(others.map((o) => o.home))) names.set(h, new Map((await k.w.mailbox(k.who.company, h).cals(k.now)).cals.map((c) => [c.id, c]))); return { zone: own.zone, takes: own.takes, cals: [...own.cals.map((c) => ({ ...c, home: k.info.id, may: "own", of: "", with: to.filter((t) => t.cal === c.id).map((t) => ({ mailbox: t.mailbox, name: t.name, address: t.address, may: t.may })) })), ...others.filter((o) => names.get(o.home)?.has(o.cal)).map((o) => ({ id: o.cal, name: names.get(o.home)!.get(o.cal)!.name, colour: names.get(o.home)!.get(o.cal)!.colour, main: false, home: o.home, may: o.may, of: o.name || o.address, with: [] }))] }; } },
  "cal.range": { fn: "calendar_beside_the_mail", may: "read", run: async (k, a) => { const from = a.n("from", -4e12), to = a.n("to", -4e12), own = (await k.box.calRange(from, to)).map((e) => ({ ...e, home: k.info.id, may: "own" as const })), by = new Map<string, Map<string, CalMay>>(); if (has("shared_calendars", k.tier)) for (const o of await k.co.calFor(k.info.id)) by.set(o.home, (by.get(o.home) ?? new Map<string, CalMay>()).set(o.cal, o.may)); const far = await Promise.all([...by].map(async ([home, cals]) => (await k.w.mailbox(k.who.company, home).calRange(from, to, [...cals.keys()])).filter((e) => e.state !== "off").map((e) => ({ ...shy(e, cals.get(e.cal)!), home, may: cals.get(e.cal)! })))); return [...own, ...far.flat()].sort((x, y) => x.start - y.start); } },
  "cal.open": { fn: "calendar_beside_the_mail", may: "read", run: async (k, a) => { const h = await homeOf(k, a, "see"), e = await h.box.calGet(a.s("id", 60), at(a)); await h.check(e.cal); need(h.own || !e.secret, "not_yours"); return { ...e, home: h.id, may: h.may(e.cal), family: h.own ? e.family : "" }; } },
  "cal.find": { fn: "calendar_beside_the_mail", may: "read", run: async (k, a) => (await k.box.calFind(a.s("words", 200), k.now)).map((e) => ({ ...e, home: k.info.id, may: "own" })) },
  "cal.add": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const h = await homeOf(k, a, "edit"), cal = a.so("cal", 60) || "main"; await h.check(cal, true); const r = await h.box.calAdd(a.o<Plan>("plan", 300_000), { ...await calHow(k, a, h.id), cal, family: h.own ? a.so("family", 100) : "" }); await k.w.wake(k.who.company, h.id); return r; } },
  "cal.change": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const h = await homeOf(k, a, "edit"), id = a.s("id", 60), e = await h.box.calGet(id); await h.check(e.cal, true); need(h.own || !e.secret, "not_yours"); const cal = a.so("cal", 60); if (cal) await h.check(cal, true); const r = await h.box.calChange(id, a.o<Plan>("plan", 300_000), { ...await calHow(k, a, h.id), ...(cal ? { cal } : {}), ...scope(a) }); await k.w.wake(k.who.company, h.id); return r; } },
  "cal.drop": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const h = await homeOf(k, a, "edit"), id = a.s("id", 60), e = await h.box.calGet(id); await h.check(e.cal, true); need(h.own || !e.secret, "not_yours"); const r = await h.box.calDrop(id, { ...await calHow(k, a, h.id), ...scope(a) }); await k.w.wake(k.who.company, h.id); return r; } },
  "cal.undo": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const h = await homeOf(k, a, "edit"); return h.box.calUndo(a.s("undo", 60), k.now); } },
  "cal.answer": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { let id = a.so("id", 60); if (a.has("email")) { const m = await message(k, a.s("email", 100)), f = inviteIn(await rawOf(k, m), await k.box.calHome("", k.now)); need(f, "event_unknown"); await k.box.calTake(m.id, f!, await mine(k), k.now, true); id = (await k.box.calLook(f!, look(m, await mine(k))))?.id ?? ""; } need(id, "event_unknown"); const r = await k.box.calAnswer(id, a.one("says", ["yes", "no", "maybe"]), { ...await calHow(k, a, k.info.id), at: at(a) }); await k.w.wake(k.who.company, k.info.id); return r; } },
  /** Puts what an email brought into the calendar because the person pressed it. */
  "cal.take": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const m = await message(k, a.s("email", 100)), f = inviteIn(await rawOf(k, m), await k.box.calHome("", k.now)); need(f, "event_unknown"); if (f!.method === "" || f!.method === "PUBLISH") return { ...await k.box.calBring(f!.events.map((e) => ({ ...e, guests: [], by: null })), "main", k.now), id: (await k.box.calLook(f!, look(m, await mine(k))))?.id ?? "" }; const did = await k.box.calTake(m.id, f!, await mine(k), k.now, true); await k.w.wake(k.who.company, k.info.id); return { did, id: (await k.box.calLook(f!, look(m, await mine(k))))?.id ?? "" }; } },
  "cal.home": { fn: "calendar_beside_the_mail", may: "read", run: (k, a) => k.box.calHome(a.s("zone", 60), k.now) },
  "cal.takes": { fn: "calendar_beside_the_mail", may: "manage", run: (k, a) => k.box.calTakes(a.one("takes", ["known", "all", "none"])) },
  "cal.save": { fn: "calendar_beside_the_mail", may: "answer", run: (k, a) => k.box.calSave({ ...(a.has("name") ? { name: a.s("name", 200) } : {}), ...(a.has("colour") ? { colour: a.s("colour", 20) } : {}) }, k.now, a.so("id", 60)) },
  "cal.remove": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const id = a.s("id", 60), undo = await k.box.calRemove(id, k.now); await k.co.endCal(k.info.id, id); return undo; } },
  "cal.bring": { fn: "calendar_beside_the_mail", may: "answer", run: async (k, a) => { const f = readIcs(a.s("text", 30_000_000), await k.box.calHome("", k.now)); need(f.events.length, "no_events_here"); let cal = a.so("cal", 60); if (!cal) { const { cals } = await k.box.cals(k.now), name = a.so("name", 100) || f.name; cal = !name ? "main" : cals.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? await k.box.calSave({ name }, k.now); } const r = await k.box.calBring(f.events.slice(0, MOST_EVENTS), cal, k.now); return { ...r, bad: f.bad, cal }; } },
  "cal.give": { fn: "calendar_beside_the_mail", may: "read", run: async (k, a) => { const cal = a.so("cal", 60), c = (await k.box.cals(k.now)).cals.find((x) => x.id === cal); return writeIcs({ name: c?.name || k.info.name, events: await k.box.calGive(cal), now: k.now }); } },
  "cal.share": { fn: "shared_calendars", may: "answer", run: async (k, a) => { const cal = a.s("cal", 60), to = plain(a.s("address", 320)), may = a.so("may", 10); need((await k.box.cals(k.now)).cals.some((c) => c.id === cal), "calendar_unknown", cal); const m = (await k.co.mailboxes()).find((x) => x.address === to && x.state !== "closed"); need(m, "not_a_colleague", to); await k.co.shareCal(k.info.id, cal, m!.id, may as CalMay | ""); } },
  "cal.leave": { fn: "shared_calendars", may: "answer", run: (k, a) => k.co.shareCal(a.s("home", 60), a.s("cal", 60), k.info.id, "") },

  // ---- tasks and notes
  // ---- promises in emails: what this mailbox said it would do, and what others said to it
  "promises": { fn: "promises_kept", may: "read", run: async (k, a) => ({ on: await k.box.vowsOn(), now: k.now, rows: await k.box.promises(k.now, a.has("thread") ? a.n("thread") : undefined) }) },
  "promises.say": { fn: "promises_kept", may: "answer", run: (k, a) => k.box.promiseSay(a.s("id", 60), a.one("state", ["open", "kept", "dropped"]), k.now) },
  "promises.move": { fn: "promises_kept", may: "answer", run: async (k, a) => { await k.box.promiseMove(a.s("id", 60), a.has("day") ? a.n("day") : null, k.now); await k.w.wake(k.who.company, k.info.id); } },
  "promises.look": { fn: "promises_kept", may: "manage", run: (k, a) => k.box.setVows(a.b("on")) },
  "clock": { fn: "who_is_on_duty", may: "read", run: async (k) => ({ ...await k.box.clock(k.now), zone: await k.box.zone(), now: k.now, may: await k.co.may(k.who.person, k.info.id, "manage"), people: await k.co.whoOpens(k.info.id), alone: k.info.kind === "person" }) },
  "clock.save": { fn: "answer_clock", may: "manage", run: async (k, a) => { const c = a.o<Clock>("clock", 60_000); for (const p of new Set((Array.isArray(c.shifts) ? c.shifts : []).map((s) => String(s?.person ?? "")))) await opens(k, p); if (a.has("zone")) await k.box.setZone(a.s("zone", 60)); await k.box.setClock(c, k.now); await k.w.wake(k.who.company, k.info.id); } },
  "clock.waiting": { fn: "answer_clock", may: "read", run: async (k, a) => a.has("thread") ? { on: (await k.box.clock(k.now)).clock.on, one: await k.box.waitOf(a.n("thread"), k.now) } : k.box.waitingList(k.now) },
  "today": { fn: "today_page", may: "read", run: (k) => k.box.today(k.now) },
  "today.at": { fn: "today_page", may: "manage", run: async (k, a) => { await k.box.setMorning(a.has("at") ? a.n("at", 0, 1439) : null, k.now); await k.w.wake(k.who.company, k.info.id); } },
  "todo": { fn: "tasks_and_notes", may: "read", run: async (k, a) => { const o = { ...(a.has("list") ? { list: a.s("list", 60) } : {}), ...(a.has("from") ? { from: a.n("from", -4e12), to: a.n("to", -4e12) } : {}), ...(a.has("thread") ? { thread: a.n("thread") } : {}) }, [lists, open, done] = await Promise.all([k.box.todoLists(), k.box.todos(o), a.has("done") && a.b("done") ? k.box.todos({ ...o, done: true }) : []]); return { lists, open, done }; } },
  "todo.save": { fn: "tasks_and_notes", may: "answer", run: async (k, a) => { const r = await k.box.todoSave(a.o<TaskIn>("task", 200_000), k.now, a.so("id", 60)); await k.w.wake(k.who.company, k.info.id); return r; } },
  "todo.done": { fn: "tasks_and_notes", may: "answer", run: async (k, a) => { const r = await k.box.todoDone(a.s("id", 60), a.b("on"), k.now); await k.w.wake(k.who.company, k.info.id); return r; } },
  "todo.move": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoMove(a.s("id", 60), a.so("after", 60)) },
  "todo.drop": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoDrop(a.l("ids", 5000, 60), k.now) },
  "todo.clear": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoClear(a.so("list", 60), k.now) },
  "todo.undo": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoUndo(a.s("undo", 60), k.now) },
  "todo.find": { fn: "tasks_and_notes", may: "read", run: (k, a) => k.box.todoFind(a.s("words", 200)) },
  "todo.list": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoList(a.s("name", 200), k.now, a.so("id", 60)) },
  "todo.list.drop": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.todoListDrop(a.s("id", 60), k.now) },
  "jots": { fn: "tasks_and_notes", may: "read", run: (k) => k.box.jots() },
  "jots.save": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.jotSave(a.o("note", 200_000), k.now, a.so("id", 60)) },
  "jots.drop": { fn: "tasks_and_notes", may: "answer", run: (k, a) => k.box.jotDrop(a.s("id", 60), k.now) },

  // ---- sorting the inbox
  "sort": { fn: "tabs", may: "read", run: (k) => sortedIn(k.box, k.info) },
  "sort.set": { fn: "tabs", may: "manage", run: async (k, a) => { if (a.has("how")) { const how = a.one("how", ["tabs", "first", "plain"]); if (how === "first") allowed("important_mail_first", k.tier); await k.box.setSorted(how); } if (a.has("tabs")) await k.box.setTabs(a.l("tabs", 10, 20)); } },
  "sort.tab": { fn: "tabs", may: "answer", run: (k, a) => k.box.setTab(a.s("address", 320), a.s("tab", 20)) },
  "sort.first": { fn: "important_mail_first", may: "answer", run: (k, a) => k.box.setFirst(a.s("address", 320), a.n("first", -1, 1) as 1 | 0 | -1) },

  // ---- newsletters and clearing out
  "news": { fn: "unsubscribe_page", may: "read", run: (k) => k.box.papersList() },
  /** Asks a sender to stop. We do it by ourselves when they name a way for programs or a mailbox; otherwise the answer is the address of their page. Nobody unproven is ever asked. */
  "news.stop": { fn: "unsubscribe_page", may: "answer", run: async (k, a) => {
    const address = a.s("address", 320), p = await k.box.paper(address); need(p, "sender_unknown", address); need(p!.way !== "block", "sender_unproven", address);
    if (p!.quiet && p!.page && await askToStop(p!.page, k.w.poster)) { await k.box.paperStopped(address, k.now); return { done: "asked" }; }
    if (p!.mail) { const own = await mine(k), at = (await k.box.senderWroteTo(address)).find((x) => own.includes(x)) ?? k.info.address, l = await k.box.saveLetter("", { from: at, name: k.info.name, to: [{ name: "", address: p!.mail.to }], subject: p!.mail.subject, text: p!.mail.body, plain: true, signature: "" }, k.now); await k.box.sendLetter(l.id, { now: k.now, who: k.who.person, mine: own, undo: 0, free: await ours(k), limits: limits(k) }); await k.w.wake(k.who.company, k.info.id); await k.box.paperStopped(address, k.now); return { done: "wrote" }; }
    need(p!.page, "sender_silent", address); return { done: "", page: p!.page };
  } },
  /** The person did it on the sender's own page, or wants to get them again. */
  "news.mark": { fn: "unsubscribe_page", may: "answer", run: (k, a) => k.box.paperStopped(a.s("address", 320), a.b("stopped") ? k.now : null) },
  "clear": { fn: "clean_up_by_sender", may: "read", run: (k, a) => k.box.senders(a.so("q", 200)) },
  "clear.do": { fn: "clean_up_by_sender", may: "answer", run: (k, a) => k.box.clearOut(a.s("address", 320), a.one("action", ["trash", "archive", "label"]), { now: k.now, newest: a.has("newest") && a.b("newest"), who: k.who.person, ...(a.has("label") ? { label: a.n("label") } : {}) }) },
  "files.all": { fn: "all_attachments", may: "read", run: (k, a) => k.box.allFiles({ q: a.so("q", 200), kind: a.so("kind", 20), next: a.so("next", 300) }) },

  // ---- when nobody answers, addresses for one use, and one email to many
  "remind": { fn: "follow_up_reminder", may: "answer", run: async (k, a) => { await k.box.remind(a.n("thread"), a.has("at") ? a.n("at") : null, k.now); await k.w.wake(k.who.company, k.info.id); } },
  "hidden": { fn: "hidden_addresses", may: "manage", run: async (k) => ({ all: await Promise.all((await k.co.hiddenOf(k.info.id)).map(async (h) => ({ ...h, used: await k.box.usedBy(h.address) }))), domains: (await k.co.domains()).filter((d) => d.state === "on").map((d) => d.name), most: k.most("hidden_addresses") }) },
  "hidden.new": { fn: "hidden_addresses", may: "manage", run: async (k, a) => { const on = (await k.co.domains()).filter((d) => d.state === "on").map((d) => d.name), d = a.so("domain", 253) || domainOf(k.info.address); need(on.includes(d), "domain_unknown", d); return k.co.hide(k.info.id, d, a.so("label", 200), k.now, k.most("hidden_addresses")); } },
  "hidden.set": { fn: "hidden_addresses", may: "manage", run: (k, a) => k.co.setHidden(k.info.id, a.s("address", 320), { ...(a.has("on") ? { on: a.b("on") } : {}), ...(a.has("label") ? { label: a.s("label", 200) } : {}) }) },
  /** A list of people from a file: Excel, CSV, or a table in Word. */
  "many.read": { fn: "mail_merge", may: "answer", run: async (k, a) => { const s = await seeInto(Uint8Array.from(atob(a.s("file", 7_000_000)), (c) => c.charCodeAt(0)), a.so("name", 200), ""), t = s.blocks.filter((x) => x.t === "table").sort((x, y) => y.rows.length - x.rows.length)[0]; need(t, "no_table_here"); return { ...readersIn((t as { rows: string[][] }).rows), cut: s.cut }; } },
  /** Who gets it and who doesn't, what stays empty, and the email as the first people will see it. Nothing is sent. */
  "many.look": { fn: "mail_merge", may: "answer", run: async (k, a) => { const people = readers(a), l = await k.box.letter(a.s("id", 60)); need(l, "letter_unknown"); const { good, bad } = sift(people, await mine(k), await stoppedIn(k.co, people.map((p) => plain(p.address)).filter(Boolean))), day = k.most("mail_merge_a_day"), left = await k.box.left(k.now, limits(k)), today = Math.min(day ?? Infinity, left.day ?? Infinity), show = good.slice(0, 5).map((r) => ({ name: r.name, address: r.address, subject: fill(l!.letter.subject, r), html: clean(l!.letter.html ? fill(l!.letter.html, r, true) : `<div>${escapeText(fill(l!.letter.text, r)).replace(/\n/g, "<br>")}</div>`, { pictures: "show" }).html })); return { good: good.length, bad: bad.slice(0, 500), wrong: bad.length, places: holesIn(l!.letter.subject, l!.letter.text, l!.letter.html), empty: emptyFor(l!.letter, good), show, days: Number.isFinite(today) && today > 0 ? Math.max(1, Math.ceil(good.length / today)) : 1, a_day: Number.isFinite(today) ? today : null }; } },
  "many.start": { fn: "mail_merge", may: "answer", run: async (k, a) => { need(k.info.state === "on", "mailbox_paused", k.info.address); const people = readers(a), own = await mine(k), { good } = sift(people, own, await stoppedIn(k.co, people.map((p) => plain(p.address)).filter(Boolean))), w = { stop: a.s("stop", 100).trim(), why: a.s("why", 300).trim() }; need(w.stop && w.why, "words_missing"); await k.box.massStart(a.s("id", 60), { people: good, links: good.map(() => randomName(16)), words: w, who: k.who.person, mine: own, limits: { per_day: k.most("mail_merge_a_day"), ...limits(k) }, now: k.now }); await k.w.wake(k.who.company, k.info.id); return { people: good.length }; } },
  "many": { fn: "mail_merge", may: "read", run: (k) => k.box.masses() },
  "many.end": { fn: "mail_merge", may: "answer", run: (k, a) => k.box.massEnd(a.s("id", 60), k.now) },
  /** A link of an email, looked at again at the moment it is pressed. Only a link that is really in the email: this is no way to ask about others. */
  "mail.link": { fn: "safe_links", may: "read", run: async (k, a) => {
    const m = await message(k, a.s("id")), url = a.s("url", 8000), mail = readMail(await rawOf(k, m)), c = clean(mail.html || `<div>${pressable(mail.text, escapeText)}</div>`, { pictures: "ask" }); need(linksIn(c.html, 5000).includes(url), "link_elsewhere"); const host = new URL(url).hostname, [known, own] = await Promise.all([k.box.knownPlaces(), k.co.domains()]);
    return lookAtLink(url, { ask: k.w.fetcher, dns: k.w.dns, lists: k.w.linkLists ?? [], said: (p) => k.co.placesSaid(p, k.now), knows: [...own.map((d) => d.name), ...known], lies: c.false_links.find((f) => f.real === host)?.shown ?? "", badMail: !m.mine && (m.place === "spam" || !!m.info.near || m.info.proof.dmarc === "fail") });
  } },
  /** The places people reported or the company decided about. */
  "run.places": { fn: "safe_links", may: "run", run: (k) => k.co.placeList(k.now) },
  "run.places.set": { fn: "safe_links", may: "run", run: async (k, a) => { const m = a.one("mark", ["", "stop", "fine"]); await k.co.markPlace(a.s("place", 2000), m, k.who.person, k.now); return k.co.placeList(k.now); } },
  "run.stops": { fn: "one_stop_list", may: "run", run: (k) => k.co.stops() },
  "run.stops.set": { fn: "one_stop_list", may: "run", run: async (k, a) => { const who = plain(a.s("address", 320)); need(who, "address_wrong"); if (a.b("on")) await k.co.stop(who, "", k.now); else await k.co.unstop(who, k.now); const at = (await k.co.ownBoxes(k.who.person))[0] ?? (await k.co.mailboxes())[0]?.id; if (at) { await k.w.mailbox(k.who.company, at).stopsGo(k.now); await k.w.wake(k.who.company, at); } } },
  "searches": { fn: "saved_searches", may: "read", run: (k) => k.box.searches() },
  "searches.save": { fn: "saved_searches", may: "answer", run: (k, a) => k.box.saveSearch(a.so("id", 60), a.s("name", 200), a.s("words"), k.now, k.most("saved_searches")) },
  "searches.drop": { fn: "saved_searches", may: "answer", run: (k, a) => k.box.dropSearch(a.s("id", 60)) },
  "steps": { fn: "one_tap_steps", may: "read", run: (k) => k.box.quicks() },
  "steps.save": { fn: "one_tap_steps", may: "answer", run: async (k, a) => { const does = a.o<QuickDo[]>("does", 5000); for (const d of Array.isArray(does) ? does : []) if (d?.do === "give") { allowed("give_it_to_someone", k.tier); await opens(k, d.person); } return k.box.saveQuick({ id: a.so("id", 60), name: a.s("name", 200), does }, k.now, k.most("one_tap_steps")); } },
  "steps.drop": { fn: "one_tap_steps", may: "answer", run: (k, a) => k.box.dropQuick(a.s("id", 60)) },
  "steps.run": { fn: "one_tap_steps", may: "answer", run: async (k, a) => { const until = a.o<Record<string, number>>("until", 500); need(["evening", "tomorrow", "monday"].every((x) => Number.isSafeInteger(until[x]) && until[x]! > k.now), "time_past"); const r = await k.box.runQuick(a.s("id", 60), pick(a, k), { now: k.now, who: k.who.person, until, mine: await mine(k) }); await k.w.wake(k.who.company, k.info.id); return r; } },

  // ---- working on it together
  "beside": { fn: "private_notes_on_an_email", may: "read", run: async (k, a) => ({ ...await k.box.beside(a.n("thread"), k.who.person, k.now), people: await k.co.whoOpens(k.info.id), me: k.who.person }) },
  "people.here": { fn: "give_it_to_someone", may: "read", run: (k) => k.co.whoOpens(k.info.id) },
  "note.add": { fn: "private_notes_on_an_email", may: "read", run: async (k, a) => { const own = a.b("own"), called = own || !a.has("called") ? [] : a.l("called", 50, 60); if (!own) { allowed("comments_inside", k.tier); need(await k.co.may(k.who.person, k.info.id, "answer"), "not_yours"); } for (const p of called) await opens(k, p); const id = await k.box.addNote(a.n("thread"), k.who.person, a.s("text", 10_000), own, called, k.now); if (called.length) await k.w.wake(k.who.company, k.info.id); return id; } },
  "note.change": { fn: "private_notes_on_an_email", may: "read", run: (k, a) => k.box.changeNote(a.s("id", 60), k.who.person, a.s("text", 10_000)) },
  "note.drop": { fn: "private_notes_on_an_email", may: "read", run: (k, a) => k.box.dropNote(a.s("id", 60), k.who.person) },
  "give": { fn: "give_it_to_someone", may: "answer", run: async (k, a) => { const p = a.so("person", 60) === "me" ? k.who.person : a.so("person", 60); if (p) await opens(k, p); await k.box.give(a.o<number[]>("threads").filter(Number.isSafeInteger), p, k.who.person, k.now); if (p) await k.w.wake(k.who.company, k.info.id); } },
  "give.state": { fn: "give_it_to_someone", may: "answer", run: (k, a) => k.box.setTask(a.n("thread"), a.one("state", ["open", "waiting", "done"]), k.now) },
  "writing": { fn: "give_it_to_someone", may: "answer", run: (k, a) => k.box.writes(a.n("thread"), k.who.person, a.b("on") ? k.now : null) },

  // ---- writing
  "letters": { fn: "drafts_save_themselves", may: "answer", run: async (k, a) => (await k.box.letters(a.one("state", ["draft", "waiting", "leaving"]))).map(toShow) },
  "letter": { fn: "drafts_save_themselves", may: "answer", run: async (k, a) => { const l = await k.box.letter(a.s("id")); return l && toShow(l); } },
  "letter.save": { fn: "drafts_save_themselves", may: "answer", run: async (k, a) => { const id = a.so("id"), l = letter(a), wish = a.o<{ lock?: unknown }>("letter", 1_900_000).lock; if (wish) allowed("locked_email", k.tier); return k.box.saveLetter(id, wish === undefined ? l : { ...l, lock: await lockWish(wish, id && wish ? (await k.box.letter(id))?.letter.lock : undefined) } as Partial<Letter>, k.now, a.has("version") ? a.n("version") : 0); } },
  "letter.drop": { fn: "drafts_save_themselves", may: "answer", run: (k, a) => k.box.dropLetter(a.s("id"), k.now) },
  "letter.ask": { fn: "forgotten_file_warning", may: "answer", run: async (k, a) => k.box.ask(a.s("id"), { ours: await ours(k), ...(a.has("words") ? { fileWords: a.l("words", 50, 60) } : {}) }) },
  "letter.send": { fn: "undo_send", may: "answer", run: async (k, a) => { if (a.has("at")) allowed("send_later", k.tier); need(k.info.state === "on", "mailbox_paused", k.info.address); await leaves(k, a.s("id")); const r = await k.box.sendLetter(a.s("id"), { now: k.now, who: k.who.person, mine: await mine(k), undo: a.has("undo") ? a.n("undo", 0, 60) : 10, ...(a.has("at") ? { at: a.n("at") } : {}), free: await ours(k), limits: limits(k) }); await k.w.wake(k.who.company, k.info.id); return r; } },
  // ---- several people write one email
  "with": { fn: "write_together", may: "answer", run: async (k, a) => { const id = a.s("id", 60); need(await k.box.letter(id), "letter_unknown", id); const w = new Set([await k.co.holder(k.info.id), ...(await k.co.helpers(k.info.id)).filter((h) => h.may !== "read").map((h) => h.person)]); return { most: MOST_WRITERS, people: (await k.co.people()).filter((p) => p.state === "on" && p.id !== k.who.person && p.login && !p.id.startsWith(GUEST)).map((p) => ({ id: p.id, name: p.name, address: p.login, ours: w.has(p.id) })) }; } },
  "with.ask": { fn: "write_together", may: "answer", run: async (k, a) => { const ids = a.l("people", MOST_WRITERS, 100), all = (await k.co.people()).filter((p) => p.state === "on" && p.login && !p.id.startsWith(GUEST)), l = ids.map((id) => { const p = all.find((x) => x.id === id); need(p && p.id !== k.who.person, "person_unknown", id); return { person: p!.id, name: p!.name, address: p!.login }; }); await k.box.withAsk(a.s("id", 60), l, (await writer(k)).name, k.now); await k.w.wake(k.who.company, k.info.id); } },
  "with.out": { fn: "write_together", may: "answer", run: (k, a) => k.box.withOut(a.s("id", 60), a.s("person", 100)) },
  "with.open": { fn: "write_together", may: "me", run: async (k, a) => { const w = await along(k, a); return { ...await w.box.withOpen(w.id, await writer(k), k.now), id: w.id, box: w.at, address: w.address, name: w.name, ours: w.ours, me: k.who.person }; } },
  "with.sync": { fn: "write_together", may: "me", run: async (k, a) => { const w = await along(k, a), h = a.has("head") ? headOf(a) : undefined; return w.box.withTake(w.id, await writer(k), { rev: a.n("rev"), turn: a.so("turn", 40), op: a.has("op") ? a.o<Piece>("op", 1_000_000) : null, pos: a.n("pos"), ...(h ? { head: h } : {}) }, k.now); } },
  "with.leave": { fn: "write_together", may: "me", run: async (k, a) => { const w = await along(k, a); await w.box.withLeave(w.id, k.who.person); } },
  "letter.call_back": { fn: "undo_send", may: "answer", run: (k, a) => k.box.callBack(a.s("id"), k.now) },
  "letter.left": { fn: "undo_send", may: "answer", run: (k) => k.box.left(k.now, limits(k)) },
  /** The mailbox's own, and the ones the company gives to everybody. */
  "templates": { fn: "templates", may: "answer", run: async (k) => { const [own, all] = await Promise.all([k.box.templates(), k.co.ready()]); return [...own, ...all.map((x) => ({ ...x, all: true }))].sort((x, y) => x.name.localeCompare(y.name)); } },
  "templates.save": { fn: "templates", may: "answer", run: async (k, a) => { const t = { subject: a.so("subject"), text: a.so("text", 500_000), html: clean(a.so("html", 500_000), { pictures: "show" }).html }, all = a.has("all") && a.b("all"); if (!all) return k.box.saveTemplate(a.so("id"), a.s("name", 200), t, k.most("templates")); need(await k.co.admin(k.who.person), "not_yours"); const id = a.so("id", 60) || randomName(12); await k.co.saveReady(id, a.s("name", 200), t); return id; } },
  "templates.drop": { fn: "templates", may: "answer", run: async (k, a) => { if (!a.has("all") || !a.b("all")) return k.box.dropTemplate(a.s("id")); need(await k.co.admin(k.who.person), "not_yours"); return k.co.dropReady(a.s("id")); } },
  "track": { fn: "follow_my_request", may: "read", run: (k) => k.box.track() },
  "move": { fn: "move_from_another_service", may: "manage", run: async (k) => ({ moves: await k.box.moveList(), sign_in: !!k.w.dial }) },
  "move.look": { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const address = a.s("address", 320).trim(), host = a.so("host", 255).trim().toLowerCase(); need(isAddress(plain(address)), "address_wrong", address); need(!host || /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) && !/^[\d.]+$/.test(host), "old_host_wrong"); const password = a.s("password", 500); need(password, "old_login"); return lookOld({ w: k.w, company: k.who.company, me: k.info, dial: k.w.dial, dns: k.w.dns, now: k.now }, address, password, host); } },
  "move.go": { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const r = await k.box.moveGo(a.s("id", 60), k.now, a.has("parts") ? a.o<number[]>("parts").filter((n) => Number.isSafeInteger(n)) : undefined); await k.w.wake(k.who.company, k.info.id); return r; } },
  "move.stop": { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const id = a.s("id", 60); need((await k.box.moveOne(id)).state === "going", "move_over"); await k.box.moveSet(id, "stopped", k.now); return k.box.moveOne(id); } },
  "move.undo": { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const id = a.s("id", 60); await k.box.moveBack(id, k.now); await k.co.dropKey(id); await k.w.wake(k.who.company, k.info.id); return k.box.moveOne(id); } },
  "move.file": { fn: "move_from_another_service", may: "manage", run: (k, a) => k.box.moveStart("file", a.s("name", 200), k.now, a.has("all") ? a.n("all", 0, 1e9) : 0) },
  "move.file.end": { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const id = a.s("id", 60), m = await k.box.moveOne(id); need(m.kind === "file" && m.state === "going", "move_over"); const bad = a.n("bad", 0, 1e9); if (bad) await k.box.moveCount(id, "bad", bad); await k.box.moveSet(id, "done", k.now); await k.w.wake(k.who.company, k.info.id); return k.box.moveOne(id); } },
  "track.save": { fn: "follow_my_request", may: "manage", run: (k, a) => { need(!a.b("on") || k.info.kind !== "machine", "mailbox_of_a_machine"); return k.box.setTrack({ on: a.b("on"), text: a.so("text", 2000) }); } },
  "auto_reply": { fn: "auto_reply", may: "read", run: (k) => k.box.autoReply() },
  "auto_reply.set": { fn: "auto_reply", may: "manage", run: (k, a) => k.box.setAutoReply({ on: a.b("on"), from: a.has("from") ? a.n("from") : null, until: a.has("until") ? a.n("until") : null, subject: a.so("subject"), text: a.so("text", 50_000), html: clean(a.so("html", 200_000), { pictures: "show" }).html, known_only: a.has("known_only") && a.b("known_only"), inside: a.so("inside", 50_000) }) },
  "signatures": { fn: "several_signatures", may: "answer", run: (k) => k.box.signatures() },
  "signatures.save": { fn: "several_signatures", may: "manage", run: (k, a) => k.box.saveSignature(a.so("id"), a.s("name", 200), a.o<Design>("design", 500_000), k.most("signatures")) },
  "signatures.use": { fn: "several_signatures", may: "manage", run: (k, a) => k.box.useSignature(a.s("address"), a.so("fresh"), a.so("answer")) },
  "signatures.look": { fn: "several_signatures", may: "answer", run: async (k, a) => { const at = a.has("address") ? a.s("address") : k.info.address, firm = await k.co.signatureFor(at, k.who.person), all = await k.box.signatures(), who = await signer(k, at); return { firm: firm ? await shown(k, firm.design, firm.who) : null, ...await k.box.signaturesUsed(at), all: await Promise.all(all.map(async (s) => ({ ...s, html: await shown(k, s.design, who) }))) }; } },
  "signatures.show": { fn: "preview_and_test", may: "answer", run: async (k, a) => ({ html: await shown(k, checkDesign(a.o<Design>("design", 500_000)), await signer(k, k.info.address)) }) },
  "signatures.picture": { fn: "several_signatures", may: "manage", run: (k, a) => picture(k, a) },
  "signatures.drop": { fn: "several_signatures", may: "manage", run: (k, a) => k.box.dropSignature(a.s("id")) },
  "settings": { fn: "new_senders_at_the_door", may: "read", run: async (k) => ({ door: await k.box.asksFirst(), codes: await k.box.clearsCodes(), seen: await k.box.seenWish(), photo: await photoOf(k), may: await k.co.may(k.who.person, k.info.id, "manage"), runs: !!(await k.co.duty(k.who.person)).kind }) },
  "settings.set": { fn: "new_senders_at_the_door", may: "manage", run: async (k, a) => { if (a.has("door")) await k.box.setDoor(a.b("door")); if (a.has("codes")) { allowed("codes_made_easy", k.tier); await k.box.setCodes(a.b("codes")); } if (a.has("seen")) { allowed("read_receipt", k.tier); await k.box.setSeenWish(a.one("seen", ["ask", "never", "always"])); } if (a.has("zone")) await k.box.setZone(a.s("zone", 60)); } },
  "photo": { fn: "profile_photo", may: "manage", run: async (k, a) => k.co.setPhoto("mailbox", k.info.id, await picture(k, a)) },

  // ---- the address book. The company's own people stand beside it, from the company's list, never copied into anyone's book.
  "contacts": { fn: "contacts", may: "read", run: (k, a) => k.box.contacts({ q: a.so("q", 200), group: a.so("group", 60), next: a.so("next", 600), limit: a.has("limit") ? a.n("limit", 1, 500) : 100 }) },
  /** One page about one person: the emails, files and promises of this mailbox, what came of the emails, and what the other services have. One of them being away never empties the page. */
  "person.about": { fn: "everything_about_this_person", may: "read", run: async (k, a) => {
    const at = plain(a.s("address", 320)); need(isAddress(at), "address_wrong", at); const p = await k.box.about(at), h = await k.w.work?.(k.who.company) ?? null; let away = false; const records = h?.about ? await h.about(k.who.company, p.addresses).catch(() => { away = true; return []; }) : [], had = new Set(records.map((r) => r.number));
    const made = k.w.work ? (await Promise.all(p.mails.filter((m) => !m.mine).map(async (m) => (await workMade(k, m.id)).map((w) => ({ ...w, family: m.id }))))).flat().filter((w) => !had.has(w.number)) : [];
    const cards = (await Promise.all((await Promise.all(p.mails.filter((m) => !m.mine).slice(0, 8).map((m) => k.box.message(m.id)))).filter((m) => m && m.info.proof.dmarc === "pass").map(async (m) => { const raw = await k.keep.read(m!.raw); return raw ? cardsIn(readMail(raw).html).slice(0, 3).map((c) => ({ ...c, family: m!.id, at: m!.at })) : []; }))).flat().slice(0, 12); return { ...p, colleague: (await colleagues(k)).some((c) => plain(c.address) === at), records, made, cards, away };
  } },
  "contacts.one": { fn: "contacts", may: "read", run: (k, a) => k.box.contact(a.s("id", 60)) },
  "contacts.about": { fn: "contacts", may: "read", run: async (k) => { const [groups, others, doubles, all, firm] = await Promise.all([k.box.contactGroups(), k.box.contactOthers(), k.box.contactDoubles(), k.box.contacts({ limit: 1 }), colleagues(k)]); return { groups, others, doubles, count: all.count, firm }; } },
  "contacts.hints": { fn: "contacts", may: "read", run: async (k, a) => { const q = a.s("q", 200), [own, firm] = await Promise.all([k.box.contactHints(q), colleagues(k)]), words = flat(q).split(" ").filter(Boolean), had = new Set(own.map((h) => h.address)); return [...own, ...(words.length ? firm.filter((p) => !had.has(p.address) && words.every((w) => flat(`${p.name} ${p.address}`).includes(w))) : [])].slice(0, 8); } },
  "contacts.save": { fn: "contacts", may: "answer", run: (k, a) => k.box.saveContact(a.o("card", 60_000), k.now, a.so("id", 60), a.has("groups") ? a.l("groups", 500, 60) : null) },
  "contacts.drop": { fn: "contacts", may: "answer", run: (k, a) => k.box.dropContacts(a.l("ids", 5000, 60), k.now) },
  "contacts.undo": { fn: "contacts", may: "answer", run: (k, a) => k.box.undoContacts(a.s("undo", 60), k.now) },
  "contacts.join": { fn: "contacts", may: "answer", run: (k, a) => k.box.joinContacts(a.l("ids", 50, 60), k.now) },
  "contacts.apart": { fn: "contacts", may: "answer", run: (k, a) => k.box.apartContacts(a.l("ids", 50, 60)) },
  "contacts.group.save": { fn: "contacts", may: "answer", run: (k, a) => k.box.saveGroup(a.s("name", 100), a.so("id", 60)) },
  "contacts.group.drop": { fn: "contacts", may: "answer", run: (k, a) => k.box.dropGroup(a.s("id", 60)) },
  "contacts.group.set": { fn: "contacts", may: "answer", run: (k, a) => k.box.inGroup(a.s("id", 60), a.l("ids", 5000, 60), a.b("on")) },
  "contacts.take": { fn: "contacts", may: "answer", run: (k, a) => { const l = a.o<Loose[]>("cards", 2_900_000); need(Array.isArray(l) && l.length <= 1000 && l.every((x) => x && typeof x.card === "object" && x.card && (x.groups === undefined || Array.isArray(x.groups))), "asked_wrong", "cards"); return k.box.takeBook(l, k.now, a.so("undo", 60)); } },
  "contacts.give": { fn: "contacts", may: "read", run: (k, a) => k.box.giveBook(a.has("ids") ? a.l("ids", 5000, 60) : null) },

  /** The person's own full copy. It asks once more who it is; the ticket it gives works for a day, for them alone. */
  "copy": { fn: "take_your_data", may: "manage", sure: "export", run: async (k) => { const ticket = randomName(24); await k.box.allowCopy(k.who.person, await sha256Hex(utf8(ticket)), k.now + COPY_FOR); return { ticket, parts: await k.box.copyParts(), until: k.now + COPY_FOR }; } },

  // ---- large files
  "files": { fn: "large_files", may: "read", run: (k, a) => big(k).files(a.has("came") ? a.one<"out" | "in">("came", ["out", "in"]) : undefined) },
  "files.begin": { fn: "large_files", may: "answer", run: (k, a) => big(k).begin({ name: a.s("name", 500), type: a.so("type", 200), size: a.n("size", 1) }, k.now) },
  "files.missing": { fn: "large_files", may: "answer", run: (k, a) => big(k).missing(a.s("id")) },
  "files.drop": { fn: "large_files", may: "answer", run: (k, a) => big(k).drop(a.s("id")) },
  "files.link": { fn: "large_files", may: "answer", run: (k, a) => led(k, big(k).link(a.l("files", 100), { now: k.now, days: a.n("days", 1, 365), ...(a.has("password") ? { password: a.s("password", 200) } : {}), ...(a.has("most") ? { most: a.n("most", 1) } : {}) })) },
  "files.door": { fn: "large_files", may: "manage", run: (k, a) => led(k, big(k).door({ now: k.now, days: a.n("days", 1, 365), ...(a.has("password") ? { password: a.s("password", 200) } : {}), note: a.so("note", 500) })) },
  "files.links": { fn: "large_files", may: "read", run: (k) => big(k).links() },
  "files.link.end": { fn: "large_files", may: "answer", run: (k, a) => big(k).cancel(a.s("id")) },
  "files.link.swap": { fn: "fix_after_sending", may: "answer", run: (k, a) => big(k).replace(a.s("link"), a.s("old"), a.s("next")) },
  "files.link.history": { fn: "large_files", may: "read", run: (k, a) => big(k).history(a.s("link")) },

  // ---- running the company's mail. It gives no right to read a mailbox.
  "run": { fn: "admin_page", may: "run", run: async (k) => {
    const [boxes, domains, steps, masters, people, given, teams, signs, duty, roles, held] = await Promise.all([k.co.mailboxes(), k.co.domains(), k.co.steps(), k.co.masters(), k.co.people(), k.co.given(), k.co.teams(), k.co.mastersGiven(), k.co.duty(k.who.person), k.co.roleList(), k.co.rolesGiven()]);
    const here = (at: string): boolean => !duty.only.length || duty.only.includes(domainOf(at)), mine = boxes.filter((b) => here(b.address)), ids = new Set(mine.map((b) => b.id)), staff = people.filter((p) => here(p.login) || p.id === k.who.person), who = new Set(staff.map((p) => p.id));       // a role for one office sees that office
    return { me: k.who.person, owner: duty.kind === "owner", areas: duty.kind === "role" ? duty.areas : AREAS, only: duty.only, boxes: await Promise.all(mine.map(async (b) => ({ ...ROW(b), addresses: await k.co.addressesOf(b.id) }))), domains: domains.filter((d) => here(`x@${d.name}`)), steps: steps.filter((x) => ids.has(x.from)), masters: masters.map((m) => ({ id: m.id, name: m.name })), sign_rules: has("rules_for_signatures", k.tier) ? await k.co.signRules() : [], people: staff, given: given.filter((g) => ids.has(g.mailbox) && who.has(g.person)), teams: teams.filter((t) => here(t.address)), signs, roles, held, /** Whether everybody here may use the smart help. */ smart: (await k.co.smartState("", k.now)).company, has: { roles: has("roles", k.tier), own_roles: maxed("roles", k.tier), flows: has("mail_flow_rules", k.tier), keeping: has("keeping_rules", k.tier), reports: has("reports", k.tier), devices: has("lost_device", k.tier), hand: has("handover", k.tier), must: has("must_read_notice", k.tier), ladder: has("ladder_map", k.tier), turns: (k.w.alertsFrom ?? []).length > 0 && has("alerts_to_the_right_mailbox", k.tier), shield: has("name_protection", k.tier), look: has("company_look", k.tier), signs: has("rules_for_signatures", k.tier) } };
  } },
  "run.domain.look": { fn: "delivery_doctor", may: "run", run: async (k, a) => { const d = (await k.co.domains()).find((x) => x.name === a.s("domain", 253)); need(d, "domain_unknown", a.s("domain", 253)); const lines = await lookAt(k.w.dns, d!.name, d!.proof, await k.w.home(d!.name)), mine = d!.state === "on" || lines.find((l) => l.what === "own")!.state === "right"; if (d!.state !== "on" && mine) { await k.w.registry().take(d!.name, k.who.company); await k.co.domainOn(d!.name); } return { on: mine, lines: d!.proof ? lines : lines.filter((l) => l.what !== "own") }; } },
  /** Who sends in the name of this domain, what other services do with it, and the one next step. */
  "run.shield": { fn: "name_protection", may: "run", run: async (k, a) => {
    const d = (await k.co.domains()).find((x) => x.name === asciiDomain(a.s("domain", 253))); need(d, "domain_unknown", a.s("domain", 253)); const home = await k.w.home(d!.name), sum = await k.co.nameSum(d!.name, a.has("days") ? a.n("days", 7, 365) : 30, k.now), line = await dmarcLine(k.w.dns, d!.name, home), live = liveOf(line.state, line.seen, home.reports); return { ...sum, on: d!.state === "on", live, next: nextStep(live, sum, home.reports, k.now), name: line.name };
  } },
  "run.shield.say": { fn: "name_protection", may: "run", run: (k, a) => k.co.nameSay(a.s("domain", 253), a.s("source", 253), a.has("ours") ? a.b("ours") : null, k.who.person, k.now) },
  "run.domain.drop": { fn: "several_domains", may: "run", run: async (k, a) => { const d = a.s("domain", 253); await k.co.dropDomain(d); const h = await k.co.hostBelow(d); if (h) { await k.w.registry().dropHost(h); await k.w.places?.gone(h); } } },
  /** A new colleague in one step: their mailbox, their login and the one link that opens it. The link is shown once. */
  /** Follow an email: where the last ones between one of our addresses and somebody else went, and why one failed. The person who runs the mail sees the way, never the words. */
  "run.follow": { fn: "follow_an_email", may: "run", run: async (k, a) => {
    const ours = plain(a.s("address", 320)), other = plain(a.s("other", 320)); need(ours && other, "address_wrong"); const to = await k.co.route(ours); need(to.found, "address_unknown", ours); const all = await k.co.mailboxes(), name = (id: string): string => all.find((b) => b.id === id)?.address ?? id, people = new Map((await k.co.people()).map((p) => [p.id, p.name])), had = new Set<string>(), out: unknown[] = [];
    for (const b of to.boxes.slice(0, 20)) for (const w of await k.w.mailbox(k.who.company, b.id).follow(other)) { if (had.has(w.family) || out.length >= 40) continue; had.add(w.family); const kin = await Promise.all(w.kin.filter((x) => x !== b.id).slice(0, 12).map(async (id) => ({ address: name(id), ...await k.w.mailbox(k.who.company, id).whereIs(w.family).then((x) => ({ place: x?.place ?? "", read: x?.read ?? false })) }))); out.push({ at: w.at, mine: w.mine, proven: w.proven, wroteTo: w.wroteTo, here: [{ address: b.address, place: w.place, read: w.read }, ...kin], marks: w.marks.map((m) => ({ at: m.at, what: m.what, who: people.get(m.who) ?? "" })), trips: w.trips.map((t) => ({ address: t.address, state: t.state, at: t.at, why: whyOf(t), words: t.words })) }); }
    return out;
  } },
  "run.person.new": { fn: "admin_page", may: "run", run: async (k, a) => { const address = await k.co.freeAddress(a.s("address", 320)), name = a.s("name", 200).trim(), shard = await shardOf(address), id = `${address.split("@")[0]!.replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") || "p"}-${randomName(3)}`; need(name, "name_missing"); const code = await k.w.signin(shard).add(`${shard}-${k.who.company}-${id}`, address, { company: k.who.company, person: id }, k.now); await k.co.addPerson(id, name, { role: a.so("role", 200), phone: a.so("phone", 60) }); await k.co.setLogin(id, address); await k.co.addMailbox(id, address, name, { kind: "person" }); await k.co.handOver(id, id); return { id, address: linkTo(await siteOf(k.w, k.who.company, has("company_look", k.tier)), `first=${shard}.${code}`) }; } },
  /** Reads a list of people from a table (Excel, Numbers saved as Excel, CSV, a table in Word), and says what is wrong with each line before anything is made. */
  "run.people.read": { fn: "admin_page", may: "run", run: async (k, a) => { const b = Uint8Array.from(atob(a.s("file", 7_000_000)), (c) => c.charCodeAt(0)), s = await seeInto(b, a.so("name", 200), ""), t = s.blocks.filter((x) => x.t === "table").sort((x, y) => y.rows.length - x.rows.length)[0]; need(t, "no_table_here"); const open = (await k.co.domains()).filter((d) => d.state === "on").map((d) => d.name).sort(), rows = (t as { rows: string[][] }).rows, first = newcomers(rows, open, () => false), taken = new Set(await k.co.taken(first.map((x) => x.address))); return { people: newcomers(rows, open, (x) => taken.has(x)), cut: s.cut }; } },
  "run.box.new": { fn: "admin_page", may: "run", run: async (k, a) => { const address = await k.co.freeAddress(a.s("address", 320)), id = `${address.split("@")[0]!.replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") || "box"}-${randomName(3)}`, name = a.s("name", 200).trim(); need(name, "name_missing"); await k.co.addMailbox(id, address, name, { kind: a.one<MailboxKind>("kind", ["shared", "desk", "machine"]) }); return id; } },
  "run.team.drop": { fn: "group_addresses", may: "run", run: (k, a) => k.co.dropTeam(a.s("id")) },
  "run.domain.add": { fn: "several_domains", may: "run", run: (k, a) => k.co.askDomain(a.s("name", 253), randomName(16)) },
  "run.catch_all": { fn: "catch_every_address", may: "run", run: (k, a) => k.co.setCatchAll(a.s("domain", 253), a.has("mailbox") ? a.s("mailbox") : null) },
  "run.box.add": { fn: "admin_page", may: "run", run: (k, a) => k.co.addMailbox(a.s("id", 60), a.s("address"), a.s("name", 200), { kind: a.one<MailboxKind>("kind", ["person", "shared", "desk", "machine"]) }) },
  "run.box.state": { fn: "admin_page", may: "run", run: (k, a) => k.co.setState(a.s("mailbox"), a.one("state", ["on", "paused", "closed"])) },
  "run.alias.add": { fn: "send_as_any_address", may: "run", run: (k, a) => k.co.addAlias(a.s("mailbox"), a.s("address")) },
  "run.alias.drop": { fn: "send_as_any_address", may: "run", run: (k, a) => k.co.dropAlias(a.s("address")) },
  "run.team.add": { fn: "group_addresses", may: "run", run: (k, a) => k.co.addTeam(a.s("id", 60), a.s("address"), a.s("name", 200), a.l("members")) },
  "run.team.members": { fn: "group_addresses", may: "run", run: (k, a) => k.co.setMembers(a.s("id"), a.l("members")) },
  "run.step.add": { fn: "forwarding_in_levels", may: "run", run: (k, a) => k.co.addStep(a.s("from"), a.s("to"), a.has("when") ? a.one<When>("when", ["all", "bills", "person"]) : "all", callsIn(k, a)) },
  "run.ladder": { fn: "ladder_map", may: "run", run: async (k) => { const only = (await k.co.duty(k.who.person)).only, name = new Map((await k.co.mailboxes()).map((b) => [b.id, b])), here = (id: string): boolean => !only.length || only.includes(domainOf(name.get(id)?.address ?? "")); return (await k.co.ladder()).filter((x) => here(x.from) || x.boxes.some(here)).map((x) => ({ ...x, from: name.get(x.from)?.address ?? "", id: x.from, boxes: x.boxes.map((b) => ({ id: b, address: name.get(b)?.address ?? "", name: name.get(b)?.name ?? "" })) })); } },
  "run.step.drop": { fn: "forwarding_in_levels", may: "run", run: (k, a) => k.co.dropStep(a.s("from"), a.s("to")) },
  "run.person.add": { fn: "admin_page", may: "run", run: async (k, a) => { const id = a.s("id", 60), name = plain(a.s("login")); need(!await k.co.person(id), "person_there", id); await k.co.addPerson(id, a.s("name", 200), { role: a.so("role", 200), phone: a.so("phone", 60) }); const shard = await shardOf(name); await k.co.setLogin(id, name); return { code: await k.w.signin(shard).add(`${shard}-${k.who.company}-${id}`, name, { company: k.who.company, person: id }, k.now) }; } },
  "run.person.left": { fn: "admin_page", may: "run", run: async (k, a) => { const id = a.s("person"); need(id !== k.who.person, "not_yourself"); need(await k.co.admin(id) !== "owner" || await k.co.admin(k.who.person) === "owner", "owner_only"); const to = a.so("to"); if (to) { allowed("handover", k.tier); need(to !== id && (await k.co.person(to))?.state === "on", "person_unknown", to); for (const b of await k.co.ownBoxes(id)) { await k.co.handOver(b, to); await k.co.noteHand(b, { from: id, to, at: k.now, until: null, note: a.so("note", 5000) }); } } for (const b of await k.co.ownBoxes(id)) await endTrust(k.w, k.who.company, k.co, b); for (const b of await k.co.mailboxesOf(id)) await k.w.mailbox(k.who.company, b.id).leftHere(id); await k.co.setPersonState(id, "left"); const login = a.so("login", 320) || await k.co.loginOf(id); if (!login) return; const shard = await shardOf(plain(login)); await k.w.signin(shard).setState(`${shard}-${k.who.company}-${id}`, "off"); } },
  "run.person.reopen": { fn: "getting_back_in", may: "run", run: async (k, a) => { const id = a.s("person"), login = a.so("login", 320) || await k.co.loginOf(id), shard = await shardOf(plain(login)); need(id !== k.who.person, "not_yourself"); need(login, "login_unknown"); const r = await k.w.signin(shard).reopen(`${shard}-${k.who.company}-${id}`, [k.who.person], k.now); return { ...r, address: linkTo(await siteOf(k.w, k.who.company, has("company_look", k.tier)), `back=${shard}.${r.code}`) }; } },
  "run.access.give": { fn: "shared_mailboxes", may: "run", run: (k, a) => k.co.give(a.s("person"), a.s("mailbox"), a.one<Right>("may", ["read", "answer", "manage"])) },
  // ---- roles
  "run.roles.save": { fn: "roles", may: "own", run: async (k, a) => { need(maxed("roles", k.tier), "not_in_plan", "roles"); const id = a.so("id", 40) || `role${randomName(6)}`; await k.co.saveRole(id, a.s("name", 80), a.l("areas", 20, 20)); return { id }; } },
  "run.roles.drop": { fn: "roles", may: "own", run: (k, a) => k.co.dropRole(a.s("id", 40)) },
  "run.roles.give": { fn: "roles", may: "own", run: (k, a) => k.co.giveRole(a.s("person"), a.so("role", 40), a.has("only") ? a.l("only", 100, 253) : []) },
  // ---- a lost device
  "run.devices": { fn: "lost_device", may: "run", run: async (k, a) => { const l = await loginAt(k, a.s("person")); return l ? (await l.si.sessions(l.id)).map((d) => ({ id: d.id, device: d.device, made: d.made, seen: d.seen })) : []; } },
  /** Takes the company's mail off one device of a person, or off all of them. The app there forgets everything the next time it opens, and gets no alert any more. */
  "run.device.out": { fn: "lost_device", may: "run", run: async (k, a) => { const person = a.s("person"), l = await loginAt(k, person), id = a.so("id", 100); need(l, "login_unknown", person); if (id) { await k.co.dropPush(person, { session: id }); await l!.si.end(l!.id, id, k.now); } else { await k.co.dropPush(person, { but: "" }); await l!.si.endAll(l!.id, k.now, "", k.who.device); } } },
  // ---- who did what
  "run.record": { fn: "record_of_actions", may: "run", run: async (k, a) => ({ ...await k.co.record({ ...(a.has("who") ? { who: a.s("who", 100) } : {}), ...(a.has("what") ? { what: a.l("what", 100, 60) } : {}), ...(a.has("from") ? { from: a.n("from") } : {}), ...(a.has("to") ? { to: a.n("to") } : {}), ...(a.has("q") ? { q: a.s("q", 100) } : {}), ...(a.has("before") ? { before: a.n("before") } : {}), limit: 50 }), days: k.most("record_of_actions_days") }) },
  "run.record.check": { fn: "record_of_actions", may: "run", run: (k) => k.co.recordWhole() },
  "run.record.file": { fn: "record_of_actions", may: "run", run: async (k, a) => { const rows: string[][] = [["Number", "Date and time (UTC)", "Person", "Action", "About", "Device", "Seal"]]; for (let before = 0; ;) { const l = await k.co.record({ from: a.n("from"), to: a.n("to"), ...(before ? { before } : {}), limit: 1000 }); for (const d of l.rows) rows.push([String(d.n), new Date(d.at).toISOString(), d.name, d.what, Object.entries(d.about).map(([x, y]) => `${x}: ${y}`).join("; "), d.device, d.seal]); if (!l.next || rows.length > 100_000) break; before = l.next; } return { name: `Record of actions ${new Date(a.n("from")).toISOString().slice(0, 10)} to ${new Date(a.n("to")).toISOString().slice(0, 10)}.csv`, text: csv(rows), count: rows.length - 1 }; } },
  "run.record.onward": { fn: "record_of_actions", may: "run", run: (k) => k.co.onward() },
  "run.record.onward.set": { fn: "record_of_actions", may: "own", run: async (k, a) => { const url = a.so("url", 1000).trim(); if (!url) { await k.co.setOnward("", ""); return { secret: "" }; } need(/^https:/i.test(url) && mayAsk(url), "address_wrong", url); const secret = randomName(32); await k.co.setOnward(url, secret); return { secret }; } },
  // ---- mail on its way in and out of the company
  "run.smart": { fn: "off_switch", may: "run", run: async (k) => ({ ready: usable(k.w.smart), on: (await k.co.smartState("", k.now)).company }) },
  "run.smart.set": { fn: "off_switch", may: "run", run: (k, a) => k.co.setSmart("", a.b("on")) },
  "run.turns": { fn: "alerts_to_the_right_mailbox", may: "run", run: async (k) => { const l = await k.co.turns(); return TURN_KINDS.map((kind) => ({ kind, mailbox: l[kind] ?? "" })); } },
  "run.turns.set": { fn: "alerts_to_the_right_mailbox", may: "run", run: async (k, a) => { const kind = a.one("kind", TURN_KINDS), to = a.so("mailbox", 60); await k.co.setTurn(kind, to); } },
  "run.flows": { fn: "mail_flow_rules", may: "run", run: async (k) => ({ flows: await k.co.flows(), risky: RISKY }) },
  "run.flows.save": { fn: "mail_flow_rules", may: "run", run: async (k, a) => { const f = a.o<Flow>("flow", 100_000), id = f.id || `flow${randomName(6)}`; need(typeof f.name === "string" && Array.isArray(f.when) && Array.isArray(f.then) && Array.isArray(f.endings), "asked_wrong", "flow"); if (f.then.some((d) => d.do === "copy" || d.do === "route")) need((await k.co.duty(k.who.person)).kind === "owner", "owner_only"); await k.co.saveFlow({ id, name: f.name, way: f.way, all: f.all !== false, when: f.when, outside: f.outside === true, endings: f.endings.map(String), then: f.then, on: f.on !== false }); return { id }; } },
  "run.flows.drop": { fn: "mail_flow_rules", may: "run", run: (k, a) => k.co.dropFlow(a.s("id", 40)) },
  // ---- how long mail stays
  "run.keeping": { fn: "keeping_rules", may: "run", run: (k) => k.co.keeping() },
  "run.keeping.save": { fn: "keeping_rules", may: "run", run: async (k, a) => { const id = a.so("id", 40) || `keep${randomName(6)}`; await k.co.saveKeep({ id, what: a.one("what", KEPT), value: a.so("value", 320), days: a.n("days", 1, 36_500), boxes: a.has("boxes") ? a.l("boxes", 5000, 100) : [], stars: !a.has("stars") || a.b("stars") }); return { id }; } },
  "run.keeping.drop": { fn: "keeping_rules", may: "run", run: (k, a) => k.co.dropKeep(a.s("id", 40)) },
  /** Use, storage, spam and delivery. A smaller plan sees the sums, a larger one every mailbox and every day. */
  "run.report": { fn: "reports", may: "run", run: async (k, a) => { const r = await k.co.report(a.n("days", 1, 730), k.now), full = k.tier === null || k.tier >= 2, d = await k.co.duty(k.who.person), all = new Map((await k.co.mailboxes()).map((b) => [b.id, b])), rows = r.boxes.flatMap((b) => { const m = all.get(b.mailbox); return m && (!d.only.length || d.only.includes(domainOf(m.address))) ? [{ ...b, address: m.address, name: m.name, state: m.state }] : []; }); return { full, from: r.from, to: r.to, total: d.only.length ? rows.reduce((t, b) => ({ came: t.came + b.came, went: t.went + b.went, spam: t.spam + b.spam, failed: t.failed + b.failed, size: t.size + b.size, count: t.count + b.count }), { came: 0, went: 0, spam: 0, failed: 0, size: 0, count: 0 }): r.total, days: full && !d.only.length ? r.days : [], boxes: full ? rows : [], mailboxes: rows.length }; } },
  // ---- a bad email, out of every mailbox again. The person who runs the mail sees how many there are, never the words.
  "run.pull.look": { fn: "pull_back_bad_mail", may: "run", run: async (k, a) => { const x = pullOf(k, a), out: { address: string; count: number; opened: number; last: number }[] = []; await overBoxes(k, async (b, box) => { const r = await box.pullLook(x); if (r.count) out.push({ address: b.address, ...r }); }); return out.sort((p, q) => q.count - p.count || (p.address < q.address ? -1 : 1)); } },
  "must.read": { fn: "must_read_notice", may: "me", run: (k, a) => k.co.mustRead(a.s("id", 60), k.who.person, k.now) },
  "run.must": { fn: "must_read_notice", may: "run", run: async (k) => ({ rows: (await k.co.musts()).map(({ text: _t, ...m }) => m), teams: (await k.co.teams()).map((t) => ({ id: t.id, name: t.name, address: t.address })), from: (await k.co.ownBoxes(k.who.person)).length > 0 }) },
  "run.must.one": { fn: "must_read_notice", may: "run", run: async (k, a) => { const id = a.s("id", 60), one = await k.co.mustGet(id); need(one, "message_unknown", id); return { one, list: await k.co.mustReaders(id, a.has("read") && a.b("read"), a.so("after", 400)) }; } },
  "run.must.send": { fn: "must_read_notice", may: "run", run: async (k, a) => { const from = (await k.co.ownBoxes(k.who.person))[0]; need(from, "own_mailbox_missing"); const id = randomName(8), count = await k.co.mustStart(id, from!, k.who.person, { subject: a.s("subject", 300), text: a.s("text", 100_000), to: a.l("to", 500, 60), morning: a.has("morning") && a.b("morning"), every: a.has("every") ? a.n("every", 0, 30) : 0 }, k.now); await k.w.mailbox(k.who.company, from!).mustGo(id, 0, k.now); await k.w.wake(k.who.company, from!); return { id, count }; } },
  "run.must.remind": { fn: "must_read_notice", may: "run", run: async (k, a) => { const m = await k.co.mustGet(a.s("id", 60)); need(m && !m.over, "message_unknown"); const l = await k.co.mustLate(m!.id, k.now); await k.w.mailbox(k.who.company, m!.mailbox).mustAgain(m!.id, k.now, k.now, true); await k.w.wake(k.who.company, m!.mailbox); return l.length; } },
  "run.must.over": { fn: "must_read_notice", may: "run", run: (k, a) => k.co.mustOver(a.s("id", 60)) },
  "run.must.file": { fn: "must_read_notice", may: "run", run: async (k, a) => { const id = a.s("id", 60), m = await k.co.mustGet(id); need(m, "message_unknown", id); const out: string[][] = [["Name", "Arrived (UTC)", "Read (UTC)"]], when = (t: number | null): string => t === null ? "" : new Date(t).toISOString(); for (const read of [false, true]) for (let after = "", more = true; more;) { const l = await k.co.mustReaders(id, read, after, 1000); for (const r of l.rows) out.push([r.name, when(r.came), when(r.read)]); after = l.next; more = !!after; } return { name: `${safeName(m!.subject)}.csv`, text: csv(out), count: out.length - 1 }; } },
  "run.pull": { fn: "pull_back_bad_mail", may: "run", run: async (k, a) => { const x = pullOf(k, a); let count = 0, boxes = 0; await overBoxes(k, async (_b, box) => { const n = await box.pull(x, k.now); count += n; if (n) boxes++; }); return { count, boxes }; } },
  "run.pull.back": { fn: "pull_back_bad_mail", may: "run", run: async (k, a) => { const x = pullOf(k, a); let count = 0; await overBoxes(k, async (_b, box) => { const n = await box.pullBack(x, k.now); count += n; }); return { count }; } },
  // ---- somebody who helps in one's own mailbox, and handing it on
  "help": { fn: "delegate", may: "manage", run: async (k) => ({ mine: await k.co.holder(k.info.id) === k.who.person || k.info.kind !== "person", helpers: await k.co.helpers(k.info.id), people: (await k.co.people()).filter((p) => p.state === "on" && p.id !== k.who.person).map((p) => ({ id: p.id, name: p.name, role: p.role })) }) },
  "help.give": { fn: "delegate", may: "manage", run: async (k, a) => { await mineToGive(k); const person = a.s("person", 100), until = a.has("until") ? a.n("until") : null; await k.co.help(k.info.id, person, a.one<Right>("may", ["read", "answer"]), k.who.person, until, k.now); if (a.has("note") && until !== null) await k.co.noteHand(k.info.id, { from: k.who.person, to: person, at: k.now, until, note: a.s("note", 5000) }); } },
  "help.take": { fn: "delegate", may: "manage", run: async (k, a) => { await mineToGive(k); need(a.s("person", 100) !== await k.co.holder(k.info.id), "not_yourself"); await k.co.take(a.s("person", 100), k.info.id); } },
  /** What is still open in a mailbox, and what the person before left written for the next one. */
  "hand": { fn: "handover", may: "read", run: async (k) => ({ hand: await k.co.hand(k.info.id), open: await k.box.unfinished(k.now) }) },
  "hand.seen": { fn: "handover", may: "read", run: (k) => k.co.handSeen(k.info.id, k.who.person) },
  "run.access.take": { fn: "shared_mailboxes", may: "run", run: (k, a) => k.co.take(a.s("person"), a.s("mailbox")) },
  "run.admin": { fn: "admin_page", may: "own", run: (k, a) => k.co.setAdmin(a.s("person"), a.one("kind", ["", "admin", "owner"])) },
  "run.master.save": { fn: "master_signature", may: "run", run: (k, a) => k.co.saveMaster(a.s("id", 60), a.s("name", 200), a.o<Design>("design", 500_000)) },
  "run.master.look": { fn: "master_signature", may: "run", run: async (k, a) => { const m = (await k.co.masters()).find((x) => x.id === a.s("id")); need(m, "master_unknown", a.s("id")); return { ...m!, html: await shown(k, m!.design, await k.co.seenAs(k.who.person)) }; } },
  "run.master.show": { fn: "preview_and_test", may: "run", run: async (k, a) => { const p = a.so("person") || k.who.person; need(await k.co.person(p), "person_unknown", p); return { html: await shown(k, checkDesign(a.o<Design>("design", 500_000)), await k.co.seenAs(p)) }; } },
  "run.master.picture": { fn: "master_signature", may: "run", run: (k, a) => picture(k, a) },
  "run.master.drop": { fn: "master_signature", may: "run", run: (k, a) => k.co.dropMaster(a.s("id")) },
  "run.sign_rules": { fn: "rules_for_signatures", may: "run", run: async (k, a) => { await k.co.setSignRules(a.o<{ list: SignRule[] }>("rules", 60_000).list); return k.co.signRules(); } },
  "run.person.land": { fn: "rules_for_signatures", may: "run", run: (k, a) => k.co.setLand(a.s("person"), a.so("land", 2).toUpperCase()) },
  "run.master.give": { fn: "assigned_to_staff", may: "run", run: (k, a) => k.co.giveMaster(a.s("address"), a.has("master") ? a.s("master") : null, a.has("person") ? a.s("person") : null) },
  "run.details": { fn: "assigned_to_staff", may: "run", run: async (k, a) => { const p = a.s("person"); need(await k.co.person(p), "person_unknown", p); const { photo: _p, ...d } = await k.co.seenAs(p); return d; } },
  "run.details.set": { fn: "assigned_to_staff", may: "run", run: (k, a) => k.co.setDetails(a.s("person"), a.o("details", 20_000), "company") },
};
/** Writes down where the link leads and gives its whole address. The code stands after the #, which no server ever sees. */
const led = async (k: Kit, made: Promise<{ id: string; code: string; ends: number }>): Promise<{ id: string; code: string; ends: number; address: string }> => { const l = await made; await k.w.registry().putLink(l.id, `${k.who.company}/${k.info.id}`, l.ends, k.now); return { ...l, address: linkTo(await siteOf(k.w, k.who.company, has("company_look", k.tier)), `file=${l.id}.${l.code}`) }; };
const inside = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return `data:${readPicture(b, PHOTO_MOST).type};base64,${btoa(s)}`; };
const photoOf = async (k: Kit): Promise<string> => { const key = await k.co.photo("mailbox", k.info.id), b = key ? await k.keep.readPicture(key) : null; return b ? inside(b) : ""; };
const countsFor = async (k: Kit): Promise<object> => { const { given, ...c } = await k.box.counts(); return { ...c, given: given.find((g) => g.person === k.who.person)?.c ?? 0 }; };
/** The inbox of one person starts with tabs; one that several people read, or a program, as a plain list. */
const sortedIn = async (box: Far<Mailbox>, m: MailboxInfo): Promise<{ how: Sorted; tabs: string[] }> => { const [how, tabs] = await Promise.all([box.sorted(), box.tabs()]); return { how: how || (m.kind === "person" ? "tabs" : "plain"), tabs }; };
/** Only someone who may open this mailbox can be called into it or be given something from it. */
const opens = async (k: Kit, person: string): Promise<void> => need(await k.co.may(person, k.info.id, "read"), "person_outside", person);
const rule = (a: Read): NewRule => ({ name: a.s("name", 200), when: a.o<Condition[]>("when"), then: a.o<Doing[]>("then"), all: a.has("all") && a.b("all"), stop: a.has("stop") && a.b("stop"), on: !a.has("on") || a.b("on") });
const signer = async (k: Kit, at: string): Promise<Details> => ({ name: k.info.name, email: at, photo: await k.co.photo("mailbox", k.info.id) ?? "" });
/** A signature as the reader will see it, with its pictures inside, so nothing has to be fetched to show it. */
async function shown(k: Kit, d: Design, who: Details): Promise<string> { const m = makeSignature(d, who); let html = m.html; for (const p of m.pictures) { const b = await k.keep.readPicture(p.key); const to = b ? inside(b) : ""; html = to ? html.replaceAll(`src="cid:${p.cid}"`, `src="${to}"`) : html.replace(new RegExp(`<img src="cid:${p.cid}"[^>]*>`, "g"), ""); } return html; }
/** Everybody in the company one can write to: mailboxes of people and desks that are open, and the group addresses. */
const at = (a: Read): number | null => a.has("at") ? a.n("at", -4e12) : null, scope = (a: Read): { scope: Scope; at: number | null } => ({ scope: a.has("scope") ? a.one<Scope>("scope", ["one", "on", "all"]) : "all", at: at(a) });
/** The login of a person of this company, and the place it lies in. */
async function loginAt(k: Kit, person: string): Promise<{ si: Far<SignIn>; id: string } | null> { const login = await k.co.loginOf(person); if (!login) return null; const shard = await shardOf(plain(login)); return { si: k.w.signin(shard), id: `${shard}-${k.who.company}-${person}` }; }
const mineToGive = async (k: Kit): Promise<void> => need(k.info.kind !== "person" || await k.co.holder(k.info.id) === k.who.person, "not_your_own", k.info.address);
/** Stops here, with the company's own words, when one of its rules doesn't let this email leave. */
async function leaves(k: Kit, id: string): Promise<void> { const l = (await k.box.letter(id))?.letter; if (!l) return; const stop = (await wayOut(k.co, { from: plain(l.from) || k.info.address, name: k.info.name, to: l.to, cc: l.cc, subject: l.subject, words: l.text || htmlWords(l.html), files: l.files.map((f) => ({ name: f.name, inline: f.cid !== undefined, size: f.size })), all: addressesIn(l) })).find((d) => d.do === "refuse"); if (stop && stop.do === "refuse") throw new MailError("company_rule", stop.text); }
const pullOf = (k: Kit, a: Read): PullAsk => { const t = a.s("address", 320).trim(), from = t.startsWith("@") ? `@${asciiDomain(t.slice(1))}` : plain(t); need(from.startsWith("@") ? from.includes(".") : isAddress(from), "address_wrong", t); return { from, subject: a.so("subject", 200).trim(), since: k.now - a.n("days", 1, 365) * 86_400_000 }; };
/** Every mailbox the person who asks may look after, twenty at a time. */
async function overBoxes(k: Kit, f: (b: MailboxInfo, box: Far<Mailbox>) => Promise<void>): Promise<void> { const d = await k.co.duty(k.who.person), l = (await k.co.mailboxes()).filter((b) => b.state !== "closed" && (!d.only.length || d.only.includes(domainOf(b.address)))); for (let i = 0; i < l.length; i += 20) await Promise.all(l.slice(i, i + 20).map((b) => f(b, k.w.mailbox(k.who.company, b.id)))); }
/** What someone else may see of an event: that the time is taken, and more only when it is not private and they were given more. */
const shy = (e: Show, may: CalMay): Show => may === "busy" || e.secret ? { ...e, id: "", uid: "", title: "", place: "", link: "", by: null, guests: 0, remind: [], family: "" } : { ...e, family: "" };
/** Where an event lies, and whether this mailbox may look or write there. */
async function homeOf(k: Kit, a: Read, need_: "see" | "edit"): Promise<{ id: string; own: boolean; box: Far<Mailbox>; may(cal: string): string; check(cal: string, edit?: boolean): Promise<void> }> {
  const id = a.so("home", 100) || k.info.id; if (id === k.info.id) return { id, own: true, box: k.box, may: () => "own", check: async () => {} }; allowed("shared_calendars", k.tier); const l = (await k.co.calFor(k.info.id)).filter((s) => s.home === id), may = (cal: string): string => l.find((s) => s.cal === cal)?.may ?? ""; need(l.some((s) => s.may === "edit" || need_ === "see" && s.may === "see"), "not_yours"); return { id, own: false, box: k.w.mailbox(k.who.company, id), may, check: async (cal, edit) => need(may(cal) === "edit" || !edit && may(cal) === "see", "not_yours") };
}
const SAYS = ["REQUEST", "CANCEL", "REPLY"] as const satisfies readonly Method[];
async function calHow(k: Kit, a: Read, home: string): Promise<CalHow> {
  const info = home === k.info.id ? k.info : await k.co.mailbox(home), own = [info.address, ...await k.co.addressesOf(home)], as = a.has("as") ? plain(a.s("as", 320)) : info.address, say: CalHow["say"] = {}; need(own.includes(as), "from_not_yours", as); if (a.has("say")) { const o = a.o<Record<string, { subject?: unknown; text?: unknown }>>("say", 200_000); for (const m of SAYS) if (typeof o[m]?.subject === "string" && typeof o[m]!.text === "string") say[m] = { subject: o[m]!.subject as string, text: o[m]!.text as string }; }
  return { me: { address: as, name: info.name }, mine: own, who: k.who.person, now: k.now, free: await ours(k), limits: limits(k), quiet: a.has("quiet") && a.b("quiet"), note: a.so("note", 5000), say };
}
const look = (m: MessageRow, own: string[]): { mine: string[]; from: { address: string; reply: string; proven: boolean } } => ({ mine: own, from: { address: plain(m.from.address), reply: plain(m.info.replyTo[0]?.address ?? ""), proven: m.info.proof.dmarc === "pass" } });
/** The invitation in an email, as the card above it shows it. Nothing from an email that is spam. */
async function invited(k: Kit, m: MessageRow, raw: Uint8Array | null): Promise<unknown> { if (!raw || m.place === "spam") return null; const f = inviteIn(raw, await k.box.calHome("", k.now)); if (!f) return null; const i = await k.box.calLook(f, look(m, await mine(k))); return i && m.mine && !i.id ? null : i; }
const colleagues = async (k: Kit): Promise<{ name: string; address: string }[]> => { const [boxes, teams] = await Promise.all([k.co.mailboxes(), k.co.teams()]); return [...boxes.filter((b) => b.kind !== "machine" && b.state === "on" && b.id !== k.info.id), ...teams].map((b) => ({ name: b.name, address: b.address })).sort((a, b) => a.name.localeCompare(b.name)); };
const gb = (n: number | null): number | null => n === null ? null : n * 1024 ** 3, big = (k: Kit): Far<Shares> => k.w.shares(k.who.company, k.info.id), fileLink = (k: Kit, id: string, path: string): string => `${k.where.place ?? ""}/api/file?box=${encodeURIComponent(k.info.id)}&id=${encodeURIComponent(id)}&path=${encodeURIComponent(path)}`;
async function picture(k: Kit, a: Read): Promise<string | null> { if (!a.has("picture")) return null; const b = Uint8Array.from(atob(a.s("picture", 7_000_000)), (c) => c.charCodeAt(0)); return k.keep.savePicture(readPicture(b, PHOTO_MOST).bytes); }
/** What goes into the record of actions: everything that changes how the company's mail is run, and what a person does to their own sign-in, or to who and what else gets their mail. */
/** The accounts made for trusted persons from outside carry this at the front of their name. */
const GUEST = "trusted-";
/** The person's own mailbox, the one their sign-in name belongs to. */
const writer = async (k: Kit): Promise<{ person: string; name: string; address: string }> => { const p = await k.co.seenAs(k.who.person), login = plain(await k.co.loginOf(k.who.person)); return { person: k.who.person, name: (await k.co.people()).find((x) => x.id === k.who.person)?.name || p.name || login, address: login }; };
/** One draft that somebody may write in: it is of a mailbox they answer for, or they were asked to this one. Anything else is simply not there. */
async function along(k: Kit, a: Read): Promise<{ box: Far<Mailbox>; at: string; id: string; address: string; name: string; ours: boolean }> {
  const [at = "", id = ""] = a.s("at", 130).split("."); let i: MailboxInfo; try { i = await k.co.mailbox(at); } catch { throw new MailError("with_over", ""); }
  const box = k.w.mailbox(k.who.company, at), ours = await k.co.may(k.who.person, at, "answer"); need(id && (ours || await box.withAsked(id, k.who.person)), "with_over"); return { box, at, id, address: i.address, name: i.name, ours };
}
function headOf(a: Read): Partial<Head> {
  const h = a.o<Record<string, unknown>>("head", 200_000), out: Partial<Head> = {}, s = h["subject"]; if (s !== undefined) { need(typeof s === "string" && s.length <= 2000, "asked_wrong", "head"); out.subject = s as string; }
  for (const f of ["to", "cc", "bcc"] as const) { const l = h[f]; if (l === undefined) continue; need(Array.isArray(l) && l.length <= MOST_PEOPLE, "asked_wrong", f); out[f] = (l as { name?: unknown; address?: unknown }[]).map((x) => { need(x && typeof x.address === "string" && x.address.length <= 320 && (x.name === undefined || typeof x.name === "string" && x.name.length <= 200), "asked_wrong", f); return { name: (x.name as string | undefined) ?? "", address: x.address as string }; }); } return out;
}
const myBox = async (k: Kit): Promise<string> => { const l = await k.co.ownBoxes(k.who.person); if (l.length < 2) return l[0] ?? ""; const login = plain(await k.co.loginOf(k.who.person)); for (const b of l) if ((await k.co.mailbox(b)).address === login) return b; return l[0]!; };
const tellTrust = async (k: { w: ApiWorld; who: { company: string } }, box: string, l: { id: string; what: string; asked: number; at: number; also?: string; n?: number }[]): Promise<void> => { await k.w.mailbox(k.who.company, box).trustTell(l); await k.w.wake(k.who.company, box); };
/** Ends it: the account made for somebody outside is closed, and a colleague can't read here any more. */
async function endTrust(w: ApiWorld, company: string, co: Far<Company>, box: string): Promise<void> { const t = await co.trustDrop(box); if (!t?.guest?.startsWith(GUEST)) return; const login = await co.loginOf(t.guest), shard = await shardOf(plain(login)); await co.setPersonState(t.guest, "left"); await w.signin(shard).setState(`${shard}-${company}-${t.guest}`, "off"); }
/** Somebody they trust asked to read their mailbox, or reads it by now. The mail app shows it on top until they answer. */
const knocks = async (k: Kit): Promise<{ name: string; opens: number; open: boolean } | null> => { const b = await myBox(k), t = b ? await k.co.trustOf(b) : null; return t && (t.state === "asked" || t.state === "open") ? { name: t.name || t.address, opens: t.opens, open: t.state === "open" } : null; };
const WATCHED = ["mail.work.make", "me.device.out", "me.out.everywhere", "me.password", "me.codes", "me.way.remove", "me.back", "me.back.stop", "me.trust.set", "me.trust.stop", "me.trust.drop", "me.totp.finish", "me.key.finish", "rules.add", "rules.change", "rules.drop", "cal.share", "files.door", "files.link", "copy", "many.start", "help.give", "help.take", "move.go", "move.undo", "past.back", "past.undo", "with.ask"];
export const noted = (name: string): boolean => name.startsWith("run.") ? RUNS[name]?.look !== true : WATCHED.includes(name);
/** The name of what an action made, when it says so itself. */
const madeOf = (v: unknown): Record<string, string> => { const id = v && typeof v === "object" && !Array.isArray(v) ? (v as { id?: unknown }).id : undefined; return typeof id === "string" ? { id: id.slice(0, 100) } : {}; };
/** Logins lie in 256 places, by the letters of their name, so no single one ever has to serve everybody. */
export const shardOf = async (name: string): Promise<string> => (await sha256Hex(utf8(name))).slice(0, 2);
/** What a tier has, by the plan. The group's own app has no tiers. */
export const has = (fn: string, tier: Tier): boolean => tier === null ? FUNCTIONS[fn]?.for !== "sold" : !!FUNCTIONS[fn]?.tiers[tier];
export function allowed(fn: string, tier: Tier): void { if (tier !== null) need(FUNCTIONS[fn]?.tiers[tier], "not_in_plan", fn); }
export const limitsOf = (t: Tier): Limits => { const m = (k: keyof typeof TIER_LIMITS): number | null => t === null ? null : TIER_LIMITS[k][t]!; return { mailboxes: m("mailboxes"), domains: m("own_domains_most"), levels: m("forwarding_levels"), teams: m("group_addresses"), catch_all: t !== 0, masters: m("master_signatures") }; };

export interface Asked { name: string; args: Args; /** The secret this device holds while signed in: place and token. */ token: string; where: Where }
export interface Given { status: number; body: unknown; /** A new secret to hold, or "" to let go of it. */ token?: string; known?: string }
/** Calls that open the door itself; nobody is signed in yet. */
/** What a visitor with a file link may ask, without a login. */
const VISIT = ["look.link", "lock.look", "lock.code", "lock.open", "trust.look", "trust.yes", "trust.code", "trust.ask", "trust.enter", "ask.open", "link.open", "link.begin", "stop.open", "stop.do", "stop.back"];
const DOOR = ["in.password", "in.second", "in.question", "in.passkey", "in.first", "in.lost", "in.back"], SETUP = ["me", "me.ways", "me.out", "me.totp.start", "me.totp.finish", "me.key.start", "me.key.finish"];

export class Api {
  private calls: Record<string, Call>;
  /** Refuses to be born when a call has no place in this app: a sold app can't be built with something of the group's own. */
  constructor(private w: ApiWorld, readonly kind: AppKind, extra: Record<string, Call> = {}) {
    this.calls = { ...CALLS }; for (const [n, c] of Object.entries(extra)) { if (this.calls[n]) throw new Error(`${n} is there already`); this.calls[n] = c; }
    for (const [n, c] of Object.entries(this.calls)) { const f = FUNCTIONS[c.fn]; if (kind === "sold" ? !f : f?.for === "sold") throw new Error(`${n} (${c.fn}) has no place in this app`); }
  }
  /** Calls of this app that run a company, for the tests: each one must have its place in the roles. */ get running(): string[] { return Object.entries(this.calls).filter(([, c]) => c.may === "run" || c.may === "own").map(([n]) => n); }
  names(): string[] { return [...DOOR, ...Object.keys(this.calls), "me.totp.start", "me.totp.finish", "me.key.start", "me.key.finish"].sort(); }
  async ask(q: Asked, own?: Call): Promise<Given> {
    if (!own && VISIT.includes(q.name)) return this.visit(q.name, q.args, q.where); try { return await this.answer(q, own); } catch (e) { return this.refused(e); }
  }
  /** A refusal by its own short name; anything that broke is told by a number only, and its words stay in our log. */
  private refused(e: unknown): Given {
    const m = e instanceof Error ? /^([a-z][a-z_]{1,40})(?:: ([\s\S]*))?$/.exec(e.message) : null; if (!m) { const ref = randomName(4).toUpperCase(); this.w.broke(ref, e); return { status: 500, body: { error: "our_side", detail: ref } }; }
    const code = m[1]!; return { status: code === "signed_out" ? 401 : ["not_yours", "owner_only", "not_there", "not_in_plan"].includes(code) ? 403 : code === "please_wait" ? 429 : 400, body: { error: code, detail: (m[2] ?? "").slice(0, 300) } };
  }
  private async answer(q: Asked, own?: Call): Promise<Given> {
    const a = new Read(q.args), now = this.w.now(); if (!own && DOOR.includes(q.name)) return this.door(q.name, a, q.where, now);
    const shard = q.token.slice(0, 2), si = this.w.signin(/^[0-9a-f]{2}$/.test(shard) ? shard : "00"), who = /^[0-9a-f]{2}\.[0-9a-f]{64}$/.test(q.token) ? await si.session(q.token.slice(3), now, q.where.place) : null; need(who, "signed_out", !who && /^[0-9a-f]{2}\.[0-9a-f]{64}$/.test(q.token) && await si.emptied(q.token.slice(3)) ? "empty" : ""); const s = who!; need(!s.setup || SETUP.includes(q.name), "second_step_first");
    if (q.name.startsWith("me.totp.") || q.name.startsWith("me.key.")) { const v = await this.ways(q.name, si, s, a, now, q.where.own?.host); if (noted(q.name)) await this.note(this.w.company(s.company), { who: s.person, what: q.name, about: {}, device: s.device }, now); await this.warnings(si); return { status: 200, body: { v: v ?? null } }; }
    const c = own ?? (Object.prototype.hasOwnProperty.call(this.calls, q.name) ? this.calls[q.name] : undefined); need(c, "not_there", q.name); const co = this.w.company(s.company), tier = this.kind === "own" ? null : await this.w.tier(s.company); allowed(c!.fn, tier);
    let info: MailboxInfo | null = null; if (c!.may === "read" || c!.may === "answer" || c!.may === "manage") { const id = a.s("box", 100); need(await co.mayNow(s.person, id, c!.may, now), "not_yours"); info = await co.mailbox(id); need(info.state !== "closed", "not_yours"); } else if (c!.may !== "me") { const no = c!.may === "own" ? await co.admin(s.person) === "owner" ? "" : "owner_only" : await co.whyNot(s.person, q.name, touchOf(q.name, q.args)); if (no) { await this.note(co, { who: s.person, what: "refused", about: { ...factsOf(q.args), call: q.name }, device: s.device }, now); throw new MailError(no); } }
    const most = (k: keyof typeof TIER_LIMITS): number | null => tier === null ? null : TIER_LIMITS[k][tier]!, k: Kit = { w: this.w, who: s, si, co, info: info as MailboxInfo, box: (info ? this.w.mailbox(s.company, info.id) : null) as Far<Mailbox>, keep: this.w.keeper(s.company, info?.branch ?? "main"), now, tier, where: q.where, most };
    if (c!.sure) await si.usePass(s, c!.sure, now); const v = await c!.run(k, a); if (noted(q.name)) await this.note(co, { who: s.person, what: q.name, about: { ...factsOf(q.args), ...madeOf(v) }, device: s.device }, now); if (q.name.startsWith("me.") || q.name.startsWith("run.person")) await this.warnings(si); return { status: 200, body: { v: v ?? null }, ...(q.name === "me.out" || (q.name === "me.out.everywhere" && a.b("here_too")) ? { token: "" } : {}) };
  }
  private async ways(name: string, si: Far<SignIn>, s: Session, a: Read, now: number, host = ""): Promise<unknown> { allowed("two_step_sign_in", null); if (name === "me.totp.start") return si.startTotp(s, now); if (name === "me.totp.finish") return { codes: await si.finishTotp(s, a.s("code", 20), now) }; if (name === "me.key.start") return si.startKey(s, now, host); if (name === "me.key.finish") return { codes: await si.finishKey(s, a.o("key", 50_000), a.so("name", 60), now, host) }; throw new MailError("not_there", name); }
  private async door(name: string, a: Read, w: Where, now: number): Promise<Given> {
    const at = ["in.second", "in.first", "in.back", "in.passkey"].includes(name) ? a.s("place", 2) : name === "in.question" && !a.so("name", 320) ? randomName(1) : await shardOf(plain(a.s("name", 320))); need(/^[0-9a-f]{2}$/.test(at), "code_over"); const si = this.w.signin(at), into = (o: { token: string; device: string; setup: boolean }): Given => ({ status: 200, body: { v: { next: "in", setup: o.setup } }, token: `${at}.${o.token}`, known: o.device }); let g: Given;
    switch (name) {
      case "in.password": { const r = await si.password(a.s("name", 320), a.s("password", 2000), w, now); g = r.next === "in" ? into(r.open) : { status: 200, body: { v: { next: "second", ticket: r.ticket, ways: r.ways, place: at } } }; break; }
      case "in.second": g = into(await si.second(a.s("ticket", 100), a.o<Second>("how", 20_000), w, now)); break;
      case "in.question": g = { status: 200, body: { v: { ...await si.question(now, "", "get", w.own?.host), place: at } } }; break;       // never says which keys a name has
      case "in.passkey": {                                                            // one touch, no name typed: the key says whose login it is, and only that login's place can check it
        const key = a.o<Proof & { user?: string }>("key", 20_000), home = /^([0-9a-f]{2})-/.exec(typeof key.user === "string" ? key.user : "")?.[1]; need(home, "key_wrong"); let c = ""; try { c = (JSON.parse(atob(key.clientData.replace(/-/g, "+").replace(/_/g, "/"))) as { challenge: string }).challenge; } catch { need(false, "key_wrong"); } need(typeof c === "string" && await si.spend(c, now), "key_wrong"); const there = this.w.signin(home!), o = await there.passkey({ id: key.id, clientData: key.clientData, auth: key.auth, sign: key.sign }, w, now, c); await this.warnings(there); return { ...into(o), token: `${home}.${o.token}` }; }
      case "in.first": g = into(await si.first(a.s("code", 100), a.s("password", 2000), w, now)); break;
      case "in.lost": { const r = await si.lost(a.s("name", 320), a.has("backup") ? { backup: a.s("backup", 40) } : "address", w, now); if (r.send) await this.w.wayBack(r.send.to, `${at}.${r.send.code}`, r.opens); g = { status: 200, body: { v: { place: at, code: r.code, opens: r.opens } } }; break; }
      default: { const r = await si.back(a.s("code", 100), a.s("password", 2000), w, now); g = r.next === "in" ? into(r.open) : { status: 200, body: { v: { ...r, ways: ["passkey", "totp", "backup"], place: at } } }; }
    }
    if (g.token) { const d = this.w.signin(g.token.slice(0, 2)), who = await d.session(g.token.slice(3), now, w.place); if (who && w.own && who.company !== w.own.company) { await d.end(who.login, who.id); need(false, "other_company", w.own.host); } if (who) await this.note(this.w.company(who.company), { who: who.person, what: name, about: {}, device: who.device }, now); }
    await this.warnings(si); return g;
  }
  /** One line in the company's record of actions, and on to its own security system when it has one. That never holds up the person: what can't be handed on now goes with the next line. */
  private async note(co: Far<Company>, d: Doneness, now: number): Promise<void> {
    await co.note(d, now); try { const l = await co.toHand(now); if (l) await this.hand(co, l, now); } catch (e) { this.w.broke("onward", e); }
  }
  private async hand(co: Far<Company>, l: { url: string; secret: string; upto: number; body: string }, now: number): Promise<boolean> { let n = 0; try { n = mayAsk(l.url) ? await this.w.poster(l.url, "application/json", l.body, { "x-mail-signature": `sha256=${await signedWith(l.secret, l.body)}` }) : 0; } catch { /* the other side did not answer */ } const ok = n >= 200 && n < 300; await co.handed(l.upto, ok, ok ? "" : n ? `answer_${n}` : "no_answer", now); return ok; }
  /** Every warning goes to each mailbox that is the person's own, never to one they share. One that can't be put away now stays and is tried again at the next call and by the clock. */
  async warnings(si: Far<SignIn>): Promise<number> { let n = 0; for (const t of await si.toTell()) { try { for (const id of await this.w.company(t.company).ownBoxes(t.person)) await this.w.warn(t.company, id, `${t.login}-${t.n}`, t); await si.told(t.n); n++; } catch (e) { this.w.broke("warning", e); break; } } return n; }

  /** Has the plan of this company this function? */
  private async may(company: string, fn: string): Promise<boolean> { return has(fn, this.kind === "own" ? null : await this.w.tier(company)); }
  private async home(company: string): Promise<string> { return siteOf(this.w, company, await this.may(company, "company_look")); }
  /** What a company calls itself, and its logo, for the pages its people and customers see. */
  async lookOf(company: string): Promise<{ name: string; light: string; dark: string; both: boolean } | null> { if (!await this.may(company, "company_look")) return null; const co = this.w.company(company), l = await co.logo(); return l ? { name: await co.named(), ...l } : null; }
  /** Whose web address this is, or null: then we don't answer under that name. */
  async ownHost(host: string): Promise<{ host: string; company: string } | null> { if (this.kind !== "sold") return null; const c = await this.w.registry().hostOf(host); if (!c || !await this.may(c, "company_look")) return null; const h = await this.w.company(c).webHost(); return h?.host === host && h.state === "on" ? { host, company: c } : null; }

  // ---- over the network
  /** The same door as a web address. A page of another site can't use it: the answer needs our own origin, and the secret is a cookie no script can read. */
  async handle(r: Request, o: { site: string; ip: string; device: string; own?: { host: string; company: string } }): Promise<Response> {
    const u = new URL(r.url), path = pathOf(o.site), hold1 = holds(path), at = u.pathname.slice(path.length), sent = r.headers.get("cookie"), token = held(sent, hold1.token), where: Where = { device: o.device, known: held(sent, hold1.device), net: o.ip, place: o.own ? `@${o.own.host}` : path, ...(o.own ? { own: o.own } : {}) }, head = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-resource-policy": "same-origin" }, say = (g: Given): Response => { const h = new Headers({ ...head, "content-type": "application/json; charset=utf-8" }), hold = (n: string, v: string, age: number): void => h.append("set-cookie", `${n}=${v}; Path=${hold1.path}; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`); if (g.token !== undefined) hold(hold1.token, g.token, g.token ? 180 * 86_400 : 0); if (g.known) hold(hold1.device, g.known, 400 * 86_400); return new Response(JSON.stringify(g.body), { status: g.status, headers: h }); };
    const wrong = (status: number, error: string): Response => say({ status, body: { error, detail: "" } });
    if (r.method === "GET" && at === "/api/file") { const g = await this.file(token, where, u.searchParams); return g instanceof Response ? g : say(g); }
    if (r.method === "GET" && at === "/api/copy") { const g = await this.copy(token, where, u.searchParams); return g instanceof Response ? g : say(g); }
    if (r.method === "GET" && at === "/api/locked") { const g = await this.locked(u.searchParams); return g instanceof Response ? g : say(g); }
    if (r.method === "GET" && at === "/api/get") { const g = await this.get(u.searchParams, r.headers.get("range")); return g instanceof Response ? g : say(g); }
    if (r.method === "GET" && at === "/api/picture") { const g = await this.picture(token, where, u.searchParams); return g instanceof Response ? g : say(g); }
    if (at === "/api/stop") {                                              // from an email: a person gets our page, their mail program may say it for them in one step
      const l = u.searchParams.get("l") ?? ""; if (r.method === "GET" || r.method === "HEAD") return new Response(null, { status: 303, headers: { location: `${path || "/"}#stop=${/^[0-9a-f]{32}$/.test(l) ? l : ""}`, ...head } });
      if (r.method === "POST") { const g = await this.visit("stop.do", { link: l }, where); return new Response("", { status: g.status, headers: head }); }
    }
    if (r.method !== "POST" || !at.startsWith("/api/")) return wrong(405, "not_there"); if (r.headers.get("origin") !== new URL(o.site).origin) return wrong(403, "not_from_here"); const name = at.slice(5);
    if (name === "link.piece") { const most = PIECE; if (Number(r.headers.get("content-length") ?? 0) > most) return wrong(413, "too_large"); const p = u.searchParams; return say(await this.visitor(p.get("link") ?? "", async (s, now) => { const b = new Uint8Array(await r.arrayBuffer()); need(b.length && b.length <= most, "too_large"); return s.bringPiece(p.get("pass") ?? "", p.get("file") ?? "", Number(p.get("n") ?? -1), b, now); })); }
    if (name === "bring") return this.bring(token, where, u.searchParams, r, say);
    if (name === "upload" || name === "piece") return this.take(name, token, where, u.searchParams, r, say);
    if (!(r.headers.get("content-type") ?? "").startsWith("application/json")) return wrong(415, "asked_wrong"); if (Number(r.headers.get("content-length") ?? 0) > MOST_ASKED) return wrong(413, "too_large"); const text = await r.text(); if (text.length > MOST_ASKED) return wrong(413, "too_large"); let args: unknown; try { args = JSON.parse(text || "{}"); } catch { return wrong(400, "asked_wrong"); } if (!args || typeof args !== "object" || Array.isArray(args)) return wrong(400, "asked_wrong"); return say(await this.ask({ name, args: args as Args, token, where }));
  }
  /** What a visitor with a file link may ask. No login; the link alone says which mailbox it belongs to, and a wrong one always sounds the same. */
  private async visitor(id: string, run: (s: Far<Shares>, now: number, place: { company: string; box: string }) => Promise<unknown>): Promise<Given> {
    try { const place = /^[0-9a-f]{32}$/.test(id) ? await this.w.registry().linkAt(id) : null; need(place, "link_unknown"); const [company, box] = place!.split("/") as [string, string]; return { status: 200, body: { v: await run(this.w.shares(company, box), this.w.now(), { company, box }) ?? null } }; } catch (e) { return this.refused(e); }
  }
  private visit(name: string, args: Args, where: Where): Promise<Given> {
    const a = new Read(args); let id = ""; try { id = a.s("link", 40); } catch (e) { return Promise.resolve(this.refused(e)); }
    if (name === "look.link") return this.visitor(id, (_s, _now, at) => this.lookOf(at.company));                 // whose logo stands on the page a stranger opened
    if (name.startsWith("stop.")) return this.visitor(id, async (_s, now, at) => {
      const who = await this.w.mailbox(at.company, at.box).massBehind(id), co = this.w.company(at.company), m = await co.mailbox(at.box); need(who, "link_unknown"); if (name === "stop.do") await co.stop(who, at.box, now); if (name === "stop.back") await co.unstop(who, now); if (name !== "stop.open") { await this.w.mailbox(at.company, at.box).stopsGo(now); await this.w.wake(at.company, at.box); }
      return { from: { name: m.name, address: m.address }, to: who.replace(/^(.{1,2}).*(?=@)/, "$1•••"), stopped: (await co.stopped([who])).length > 0 };
    });
    if (name.startsWith("trust.")) return this.visitor(id, async (_s, now, at) => {
      const co = this.w.company(at.company), code = a.s("code", 60), me = await co.mailbox(at.box), kit = { w: this.w, who: { company: at.company } }, digits = a.so("digits", 20), l = await co.trustLook(id, code, now);
      if (name === "trust.code") { await tellTrust(kit, at.box, [{ id, what: "code", asked: 0, at: now, n: now }]); return { sent: true }; } if (name === "trust.yes") await co.trustYes(id, code);
      if (name === "trust.ask") {
        const x = await co.trustAsk(id, code, digits, now), owner = await co.holder(at.box), login = owner ? await co.loginOf(owner) : "", shard = await shardOf(plain(login)), also = login ? (await this.w.signin(shard).ways(`${shard}-${at.company}-${owner}`).catch(() => ({ back: "" }))).back : "", day = 86_400_000, times = [...new Set([now, now + (x.days * day) / 2, x.opens - day])].filter((t) => t < x.opens);
        await tellTrust(kit, at.box, [...times.map((t, n) => ({ id, what: "soon", asked: x.asked, at: t, also, n })), { id, what: "asked", asked: x.asked, at: now }, { id, what: "over", asked: x.asked, at: x.opens }]); await this.note(co, { who: "", what: "trust.ask", about: { address: l.address, mailbox: at.box }, device: "" }, now);
      }
      if (name === "trust.enter") {
        const x = await co.trustEnter(id, code, digits, now), known = (await co.people()).find((p) => p.state === "on" && p.login && plain(p.login) === x.address); await this.note(co, { who: "", what: "trust.enter", about: { address: x.address, mailbox: at.box }, device: "" }, now); if (known && !known.id.startsWith(GUEST)) { await co.trustGuest(id, known.id, at.box); return { how: "yours", login: known.login }; }
        if (x.guest) { const login = await co.loginOf(x.guest), shard = await shardOf(plain(login)), again = (await this.w.signin(shard).ways(`${shard}-${at.company}-${x.guest}`)).password; if (again) return { how: "sign_in", login }; await this.w.signin(shard).setState(`${shard}-${at.company}-${x.guest}`, "off"); await co.setPersonState(x.guest, "left"); }
        const person = `${GUEST}${randomName(6)}`, make = async (login: string): Promise<{ login: string; first: string }> => { const shard = await shardOf(login); return { login, first: `${shard}.${await this.w.signin(shard).add(`${shard}-${at.company}-${person}`, login, { company: at.company, person }, now)}` }; };
        const g = await make(x.address).catch(() => make(`${person}@${domainOf(me.address)}`)); await co.addPerson(person, x.name || x.address, {}); await co.setLogin(person, g.login); await co.trustGuest(id, person, at.box); return { how: "new", login: g.login, address: linkTo(await this.home(at.company), `first=${g.first}`) };
      }
      const s = await co.trustLook(id, code, now); return { from: { name: me.name, address: me.address }, to: s.to, name: s.name, days: s.days, state: s.state, opens: s.opens, now: s.now };
    });
    if (name.startsWith("lock.")) return this.visitor(id, async (_s, now, at) => {
      const box = this.w.mailbox(at.company, at.box), code = a.s("code", 60), o = await box.lockLook(id, code, now); if (name === "lock.look") return o; const to = a.so("to", 320);
      if (name === "lock.code") { if (await box.lockCode(id, code, to, now)) await this.w.wake(at.company, at.box); return { sent: true }; }
      const u = await box.lockOpen(id, code, { to, digits: a.so("digits", 40), password: a.so("password", 200) }, now), raw = await this.w.blob(u.key); need(raw, "link_over"); const m = readMail(raw!), way = (path: string): string => `${where.own ? "" : where.place ?? pathOf(this.w.site)}/api/locked?link=${id}&pass=${u.pass}&path=${encodeURIComponent(path)}`;
      const c = clean(m.html || `<div>${pressable(m.text, escapeText).replace(/\r?\n/g, "<br>")}</div>`, { pictures: "ask", inside: (cid) => { const f = m.files.find((x) => x.cid === cid); return f ? way(f.path) : null; } });
      return { from: o.from, subject: m.subject, at: m.date ?? u.at, ends: u.ends, to: m.to, cc: m.cc, html: c.html, designed: false, files: m.files.filter((f) => !f.cid || !m.html.includes(f.cid)).map((f) => ({ name: f.name, size: f.bytes.length, type: f.type, link: way(f.path) })) };
    });
    if (name === "ask.open") return this.visitor(id, async (_s, now, at) => { const x = await this.w.mailbox(at.company, at.box).askOpen(id, a.s("code", 60), now), m = await this.w.company(at.company).mailbox(at.box); return { ...x, now, from: { name: m.name, address: m.address } }; });
    if (name === "link.open") return this.visitor(id, async (s, now, at) => { const v = await s.visit(id, a.s("code", 60), a.so("password", 200), now), m = await this.w.company(at.company).mailbox(at.box); return { kind: v.link.kind, note: v.link.note, ends: v.link.ends, pass: v.pass, files: v.files, most: v.most, from: { name: m.name, address: m.address } }; });
    return this.visitor(id, (s, now) => s.bring(a.s("pass", 60), { name: a.s("name", 500), type: a.so("type", 200), size: a.n("size", 1) }, a.so("from", 320), now));
  }
  /** A picture or a file inside a locked email, for whoever opened it. Only pictures of a known kind show in the page. */
  private async locked(p: URLSearchParams): Promise<Response | Given> {
    const id = p.get("link") ?? ""; let got: { name: string; bytes: Uint8Array } | null = null; const g = await this.visitor(id, async (_s, now, at) => { const raw = await this.w.blob(await this.w.mailbox(at.company, at.box).lockPassed(id, p.get("pass") ?? "", now)); need(raw, "link_over"); const f = fileOf(raw!, p.get("path") ?? ""); need(f, "file_unknown"); got = f; }); if (g.status !== 200 || !got) return g;
    const f = got as { name: string; bytes: Uint8Array }; let shown = "application/octet-stream"; try { shown = readPicture(f.bytes, 30 * 1024 * 1024).type; } catch { /* not a picture */ }
    return new Response(f.bytes as Uint8Array<ArrayBuffer>, { headers: { "content-type": shown, "content-disposition": saveAs(f.name, shown.startsWith("image/")), "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "cross-origin-resource-policy": "same-origin", "referrer-policy": "no-referrer" } });
  }
  /** A file behind a link, whole or from the middle on, so a broken download goes on where it stopped. It is always saved, never opened in our page. */
  private async get(p: URLSearchParams, range: string | null): Promise<Response | Given> {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range ?? ""), from = m ? Number(m[1]) : 0; let f: (BigFile & { home: string }) | null = null; const g = await this.visitor(p.get("link") ?? "", async (s, now) => { f = await s.fetching(p.get("pass") ?? "", p.get("file") ?? "", from === 0, now); }); if (g.status !== 200 || !f) return g;
    const x = f as BigFile & { home: string }, to = m?.[2] ? Math.min(Number(m[2]), x.size - 1) : x.size - 1; if (from > to) return new Response(null, { status: 416, headers: { "content-range": `bytes */${x.size}` } }); let n = Math.floor(from / PIECE); const w = this.w;
    const body = new ReadableStream<Uint8Array>({ async pull(c) { if (n * PIECE > to) { c.close(); return; } const b = await w.blob(`${x.home}/${String(n).padStart(5, "0")}`); if (!b) { c.error(new Error("file_missing")); return; } c.enqueue(b.subarray(Math.max(0, from - n * PIECE), Math.min(b.length, to - n * PIECE + 1))); n++; } });
    return new Response(body, { status: m ? 206 : 200, headers: { "content-type": "application/octet-stream", "content-length": String(to - from + 1), "accept-ranges": "bytes", ...(m ? { "content-range": `bytes ${from}-${to}/${x.size}` } : {}), "content-disposition": saveAs(x.name), "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
  }
  /** A picture from outside: only one that this very email shows, fetched by us, so the sender learns nothing about the reader. */
  private async picture(token: string, where: Where, p: URLSearchParams): Promise<Response | Given> {
    let url = ""; const call: Call = { fn: "tracker_blocking", may: "read", run: async (k, a) => { const mail = readMail(await rawOf(k, await message(k, a.s("id")))), want = a.s("url", 4000); need(clean(mail.html, { pictures: "ask" }).pictures.includes(want), "picture_unknown"); url = want; } }, g = await this.ask({ name: "picture", token, where, args: { box: p.get("box") ?? "", id: p.get("id") ?? "", url: p.get("url") ?? "" } }, call); if (g.status !== 200) return g;
    try { const f = await pictureFrom(url, this.w.fetcher); return new Response(f.bytes as Uint8Array<ArrayBuffer>, { headers: { "content-type": f.type, "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400", "cross-origin-resource-policy": "same-origin" } }); } catch { return { status: 404, body: { error: "picture_gone", detail: "" } }; }
  }
  /** A file inside an email, or the whole email as a file, just as it arrived. Only pictures of a known kind open in the page; everything else is saved, and none of it can run. */
  private async file(token: string, where: Where, p: URLSearchParams): Promise<Response | Given> {
    let got: { name: string; type: string; bytes: Uint8Array } | null = null; const whole = p.get("path") === WHOLE, mine = p.get("key"), call: Call = mine ? { fn: "rich_text", may: "answer", run: async (k, a) => { const b = await k.keep.readFile(a.s("key", 300)); need(b, "file_unknown"); got = { name: "picture", type: "", bytes: b! }; } } : { fn: whole ? "print_and_save" : "preview", may: "read", run: async (k, a) => { const m = await message(k, a.s("id")); if (whole) { got = { name: `${m.subject.trim().slice(0, 120) || "email"}.eml`, type: "message/rfc822", bytes: await rawOf(k, m) }; return; } const f = fileOf(await rawOf(k, m), a.s("path", 100)); need(f, "file_unknown"); got = f; } }, g = await this.ask({ name: "file", token, where, args: { box: p.get("box") ?? "", id: p.get("id") ?? "", path: p.get("path") ?? "", ...(mine ? { key: mine } : {}) } }, call); if (g.status !== 200 || !got) return g; const f = got as { name: string; type: string; bytes: Uint8Array }; let shown = "application/octet-stream"; if (whole) shown = "message/rfc822"; else try { shown = readPicture(f.bytes, 30 * 1024 * 1024).type; } catch { /* not a picture */ }
    return new Response(f.bytes as Uint8Array<ArrayBuffer>, { headers: { "content-type": shown, "content-disposition": saveAs(f.name, shown.startsWith("image/")), "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600", "cross-origin-resource-policy": "same-origin" } });
  }
  /** One part of the full copy, written while it is sent. */
  private async copy(token: string, where: Where, p: URLSearchParams): Promise<Response | Given> {
    let got: { name: string; entries: Entry[] } | null = null; const call: Call = { fn: "take_your_data", may: "manage", run: async (k, a) => {
      const part = a.n("part", 1, 100_000); need(await k.box.mayCopy(k.who.person, await sha256Hex(utf8(a.s("ticket", 100))), k.now), "prove_it_is_you", "export"); const l = await k.box.copyPart(part), all = (await k.box.copyParts()).length, day = (n: number): string => new Date(n).toISOString().slice(0, 10), text = (name: string, s: string): Entry => ({ name, at: k.now, bytes: async () => utf8(s) }), json = (v: unknown): string => JSON.stringify(v, null, 2);
      const mails: Entry[] = l.map((m) => ({ name: `Emails/${COPY_PLACES[m.place] ?? "Archive"}/${day(m.date)} ${safeName(m.subject || "No subject", 70)}.eml`, at: m.date, bytes: () => k.keep.read(m.raw) }));
      const side: Entry[] = part > 1 ? [] : await Promise.all([k.box.giveBook(), k.box.labels(), k.box.rules(), k.box.templates(), k.box.signatures(), k.box.autoReply(), k.box.marked()]).then(([book, labels, rules, templates, signatures, auto_reply, people]) => [text("Contacts.vcf", book), text("Settings.json", json({ mailbox: k.info.address, name: k.info.name, labels, rules, ready_answers: templates, signatures, automatic_answer: auto_reply, important_and_blocked: people }))]);
      got = { name: `${k.info.address} ${day(k.now)}${all > 1 ? ` part ${part} of ${all}` : ""}.zip`, entries: [text("Read me.txt", `This is the full copy of ${k.info.address}, made on ${day(k.now)}${all > 1 ? `, part ${part} of ${all}` : ""}.\r\n\r\nEmails: every email as it came, in its folder. A mail program such as Apple Mail, Outlook or Thunderbird opens them.\r\nEmails.csv: a list of them for a spreadsheet.\r\nContacts.vcf: your address book for any phone or mail service.\r\nSettings.json: labels, rules, ready answers and signatures.\r\nFiles larger than an email are not in it: save them from the page with your large files.\r\n`), text(all > 1 ? `Emails part ${part}.csv` : "Emails.csv", csv([["Date", "Folder", "From", "To", "Subject", "Labels", "Read", "Star"], ...l.map((m) => [new Date(m.date).toISOString(), COPY_PLACES[m.place] ?? "Archive", m.from, m.to, m.subject, m.labels, m.read ? "yes" : "no", m.star ? "yes" : "no"])])), ...side, ...mails] }; } };
    const g = await this.ask({ name: "copy.part", token, where, args: { box: p.get("box") ?? "", part: Number(p.get("part") ?? 0), ticket: p.get("ticket") ?? "" } }, call); if (g.status !== 200 || !got) return g; const f = got as { name: string; entries: Entry[] }, z = zip(f.entries, (names) => utf8(`These emails could not be read just now. Please make the copy again.\r\n\r\n${names.join("\r\n")}\r\n`));
    return new Response(new ReadableStream<Uint8Array>({ async pull(c) { const n = await z.next(); if (n.done) c.close(); else c.enqueue(n.value); }, async cancel() { await z.return(undefined); } }), { headers: { "content-type": "application/zip", "content-disposition": saveAs(f.name), "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
  }
  /** Emails out of a saved file, a few at a time, as the person's own device cut them. */
  private async bring(token: string, where: Where, p: URLSearchParams, r: Request, say: (g: Given) => Response): Promise<Response> {
    const most = BRING_MOST + 1_000_000; if (Number(r.headers.get("content-length") ?? 0) > most) return say({ status: 413, body: { error: "too_large", detail: "" } });
    const call: Call = { fn: "move_from_another_service", may: "manage", run: async (k, a) => { const id = a.s("id", 60), m = await k.box.moveOne(id); need(m.kind === "file" && m.state === "going", "move_over"); const b = new Uint8Array(await r.arrayBuffer()); need(b.length <= most, "too_large"); const l = unpacked(b); need(l, "asked_wrong", "emails"); const mine = [k.info.address, ...await k.co.addressesOf(k.info.id)]; let bad = 0; for (const x of l!) if (await bringOne(k.w, k.who.company, k.info, id, x.raw, x.marks, mine, k.now) === "bad") bad++; if (bad) await k.box.moveCount(id, "bad", bad); if (a.has("n")) await k.box.moveUp(id, a.n("n", 0, 1e9)); return k.box.moveOne(id); } };
    return say(await this.ask({ name: "file", token, where, args: { box: p.get("box") ?? "", id: p.get("id") ?? "", ...(/^\d{1,9}$/.test(p.get("n") ?? "") ? { n: Number(p.get("n")) } : {}) } }, call));
  }
  private async take(name: "upload" | "piece", token: string, where: Where, p: URLSearchParams, r: Request, say: (g: Given) => Response): Promise<Response> {
    const most = name === "piece" ? 8 * 1024 * 1024 : MOST_FILE; if (Number(r.headers.get("content-length") ?? 0) > most) return say({ status: 413, body: { error: "too_large", detail: "" } });
    const call: Call = { fn: name === "piece" ? "large_files" : "rich_text", may: "answer", run: async (k, a) => { const b = new Uint8Array(await r.arrayBuffer()); need(b.length && b.length <= most, "too_large"); return name === "piece" ? big(k).piece(a.s("id"), a.n("n"), b, k.now) : { key: await k.keep.saveFile(b), size: b.length }; } }; return say(await this.ask({ name: "file", token, where, args: { box: p.get("box") ?? "", id: p.get("id") ?? "", n: Number(p.get("n") ?? 0) } }, call));
  }
}
/** The name a file is saved under, in any script. */
const saveAs = (name: string, open = false): string => `${open ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}`;
const COPY_PLACES: Record<string, string> = { inbox: "Inbox", archive: "Archive", snoozed: "Snoozed", sent: "Sent", drafts: "Drafts", scheduled: "Scheduled", trash: "Trash", spam: "Spam", door: "New senders" };
/** The path of an email itself among its files. */
export const WHOLE = "whole";
export const MOST_ASKED = 3_000_000, MOST_FILE = 25 * 1024 * 1024;
