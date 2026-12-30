/** One mailbox: one database, on Cloudflare or on a server. Every change happens whole or not at all, and everything that must happen
 * next (a copy up the ladder, an automatic answer, an alert) is written down in the same moment as the email itself, as a job. So a
 * machine that stops half way loses nothing and does nothing twice. */
import type { LeakSeen } from "./leaks.js"; import type { Secrecy } from "./secrecy.js"; import type { RoomUse } from "./meet.js"; import { openTimes, type Hours, type Side as Free, type Taken as Busy } from "./suits.js"; import { bookLetter, Books, bookWho, soonAt, type Booked, type BookNews, type BookPage, type BookRow, type BookSeen } from "./booking.js";
import type { CameBack } from "./doctor.js"; import type { OnPaper } from "./paper.js";
import type { Turn } from "./turn.js";
import { htmlWords } from "./mime.js"; import { Joints, JOINT_STEP, type Taken } from "./joint.js"; import type { Change as Piece, Writer } from "./together.js"; import { notHeld, type Found, type Hunt, type Span } from "./cases.js"; import { Past, PAST_STEP, type Back, type Change, type Lost, type Was } from "./past.js"; import { FOLLOW, FOLLOW_EACH, Moves, type Move, type MoveState, type OldHome } from "./moves.js"; import { folderMarks, type Marks } from "./bring.js"; import { cutParts, type CopyPart } from "./copy.js"; import { show as showPerson } from "./address.js";
import { codeIn } from "./code.js";
import { Contacts, type Hint } from "./contacts.js";
import { Papers, type Paper, type Sender } from "./papers.js";
import type { Lent, Put } from "./doors.js"; import { Asks, type Standing, type Track } from "./ask.js"; import { Locks, type LockWish } from "./lock.js"; import { LearntBook, type Fits, type Learnt } from "./learnt.js"; import { outsideOf, SealBook, type ProofSeen, type SentFacts } from "./sealed.js"; import { Polls, pollReady, type PollAsked, type PollSeen, type PollWish } from "./poll.js";
import { dueAfter, NO_CLOCK, Rota, type Clock, type Kept, type Waiter } from "./rota.js"; import { Talk, type Given, type Side, type TaskState } from "./talk.js";
import { comesFirst, tabOf, TABS, type Tab } from "./sort.js";
import type { Card, Contact, Group, Loose } from "./book.js";
import { FREE_MAIL, like, marksOf, weigh, type Sign } from "./spam.js";
import { twinAmong } from "./twin.js";
import { momentOf, wallOf } from "./when.js";
import { marks, one, ordered, pieces, shape, type Row, type Sql, type Value } from "./store.js";
import { oneEmoji, REACT_MOST, REACT_WAIT, whoGets, type Small } from "./small.js";
import { compile, INSIDE_TABLE, ofGone, spaced, WORDS_TABLE } from "./search.js";
import { emptyFor, letterFor, Masses, PACE, AT_ONCE, type Going, type Limited, type Mass, type Reader } from "./merge.js";
import { Aids } from "./smart.js"; import { Vows, type Promised } from "./promise.js";
import { Todo, type Jot, type List, type Task, type TaskIn } from "./todo.js"; import { Diary, type Cal, type Changed, type Invited, type Plan, type Scope, type Show, type Whole } from "./diary.js"; import { writeIcs, type Happening, type IcsFile, type Method } from "./ics.js";
import { Pays, paysIn, type Money, type PayTo } from "./money.js";
import { decide, DOINGS, FIELDS, type Condition, type Doing, type Rule } from "./rules.js";
import { MailError, type Step } from "./company.js"; import type { Figures, Keep } from "./house.js";
import { domainOf, plain, type Person } from "./address.js";
import { randomName, utf8 } from "./bytes.js";
import { checkDesign, type Design, type Signature } from "./signature.js";
import { languageOf } from "./language.js"; import { Chats } from "./chats.js"; import { addressesIn, checkLetter, nextTime, noLetter, questions, type Question, type Head, type Letter, type LetterFile, type LetterRow, type LetterState, type SendLimits, type Trip } from "./letter.js";
import type { FileNote, Parcel, Proof } from "./parcel.js"; import { trapIn } from "./target.js";

export const DAY = 86_400_000, TRASH_DAYS = 30, THREAD_MAX = 300, UNDO_MS = 30 * 60_000;
export type Place = "inbox" | "archive" | "snoozed" | "sent" | "drafts" | "scheduled" | "trash" | "spam" | "held" | "door";
export type What = "opened" | "answered" | "closed" | "reopened" | /** Nobody opened it in time, so this mailbox was called. */ "called";
/** Someone did something with an email, told to every mailbox that holds a copy of it. */
export interface Mark { event: string; family: string; at: number; who: string; mailbox: string; what: What }
export interface Arrival {
  place?: "inbox" | "spam" | "held"; why?: string;                 // what the guard says
  wroteTo: string; steps: Step[]; path: string[]; up: string;       // the address the sender used; who gets it next; the mailboxes it passed; the one it came from
  /** Addresses of people here who have the name the sender uses. */ namesakes?: string[]; /** An alert of another service that the company sends to this mailbox. */ turn?: Turn; /** It belongs to somebody under Attack mode. */ tight?: boolean; /** And the sender is a colleague. */ home?: boolean; /** A help mailbox: its help desk gives each email from a person a ticket number. */ desk?: boolean; /** The plan looks for promises in emails. */ vows?: boolean; /** A message of the company that has to be read: nothing keeps it out of the inbox. */ must?: string; /** Something the mail itself has to say to this person: no rule, no list and no spam sign keeps it back, or whoever got in once could hide it with a rule. A loud one is about the sign-in, and rings in quiet hours too. */ warning?: "loud" | "plain"; /** A practice scam of the company: it reaches the inbox and goes nowhere else. */ drill?: string; /** It asks to look at an email before it leaves, or brings one back: the same. */ check?: string; answered: boolean; bill: boolean; mine: string[]; now: number;    // an automatic answer was given already; it is a bill; the addresses of this mailbox
}
export interface Delivered { fresh: boolean; place: Place; id: string; jobs: number }
export type JobKind = "seal" | "climb" | "answer" | "mark" | "alert" | "drop" | "post" | "files" | "ticket" | "chat" | "came" | "bell" | "learn" | "read" | "mass" | "invite" | "ring" | "day" | "small" | "must" | "must_mine" | "must_again" | "drill" | "drill_mine" | "alike" | "lock_code" | "stops" | "unopened" | "bring" | "unbring" | "trust" | "past" | "with" | "back" | "poll_over" | "poll_again" | "check_again" | "check_back" | "booked";
/** Who changes the calendar, and what the invited read in their own words. */
export interface CalHow { me: Person; mine: string[]; who: string; now: number; free?: string[]; limits?: SendLimits; /** Nobody is told. */ quiet?: boolean; note?: string; say?: Partial<Record<Method, { subject: string; text: string }>> }
/** Jobs that need another service which may be away for hours. */
export const LINES: JobKind[] = ["ticket", "chat"];
export interface Job { n: number; key: string; kind: JobKind; data: Record<string, unknown>; tries: number }
/** Which emails are taken back: of one address or a whole domain (as @name), since a moment, perhaps only with these words in the subject. */
export interface PullAsk { from: string; subject: string; since: number }
interface OpenRow { id: string; thread: number; at: number; from: Person; subject: string }
/** What is still open in a mailbox. */
export interface Unfinished { waiting: { count: number; rows: OpenRow[] }; later: { id: string; due: number; subject: string; to: string[] }[]; reminders: OpenRow[]; promises: { id: string; thread: number; family: string; mine: boolean; name: string; words: string; due: number | null }[]; tasks: { id: string; title: string; due: number | null }[]; events: { id: string; title: string; start: number; day: boolean }[] }
/** One short page for one day: who needs an answer, what is due, and what can wait. */
export interface Today { day: number; waiting: Unfinished["waiting"]; /** Nobody answered these in the time the person set. */ quiet: OpenRow[]; promises: (Promised & { subject: string })[]; tasks: { id: string; title: string; due: number; zone: string; late: boolean }[]; events: Show[]; later: { id: string; due: number; subject: string; to: string[] }[]; /** Unread emails that can wait: offers, news and the like. */ calm: number; /** The minute of the day the page is announced, or null. */ at: number | null; /** Whether promises are looked for in emails. */ vows: boolean }
export interface NewRule { name: string; when: Condition[]; then: Doing[]; all?: boolean; stop?: boolean; on?: boolean }
export interface AutoReply { on: boolean; from: number | null; until: number | null; subject: string; text: string; html: string; again_days: number; known_only: boolean; /** Other words for people of the same company. */ inside: string }
export interface MessageRow { code: string; ticket: string; /** The file the words were found in. */ file?: string;
  id: string; thread: number; at: number; date: number; place: Place; mine: boolean; read: boolean; star: boolean; pin: boolean; answered: boolean; closed: boolean; wake: number | null;
  size: number; from: Person; subject: string; preview: string; raw: string; wrote_to: string[]; labels: number[]; info: MessageInfo;
}
export interface MessageInfo { mid: string; refs: string[]; to: Person[]; cc: Person[]; replyTo: Person[]; people: number; files: FileNote[]; machine: string; list: string; unsubscribe: string; quiet: boolean; proof: Proof; problems: string[]; path: string[]; up: string; why: string; bill: boolean; rules: number[]; /** What looked wrong about it. */ signs?: Sign[]; /** The address it could be mistaken for, or the usual one of the person whose name it uses. */ near?: { address: string; by: "name" | "look" }; /** Where it asks to be paid, and whether that is what this sender always used. */ money?: Money; /** Fully locked: it opens only in its reader's browser. */ full?: "pgp" | "smime"; /** The domain whose server handed it over. */ by?: string; /** An order, a bill or a parcel stands in it. */ buys?: boolean; /** The question of a colleague in it: the mailbox that asks, and its name there. */ poll?: string; /** Internal or secret, as the colleague who wrote it said. */ secrecy?: Secrecy; /** An email somebody looks at before it leaves: this one asks for that, or brings it back. */ check?: string; /** Who asks to be told when it is read, and what the reader said to that. */ asks?: string; asked?: "yes" | "no"; /** An alert of another service, here because the company chose this mailbox for its kind. */ turn?: Turn; /** Somebody called this mailbox in by name. */ called?: boolean; /** Brought from another mail service, by this move. */ move?: string; /** A letter on paper, photographed by somebody here. */ paper?: OnPaper; /** The company asks everybody to confirm that they have read it. */ must?: string; /** A practice scam of the company, by its number. */ drill?: string }
export interface ThreadRow { /** How secret its newest email is. */ secrecy?: Secrecy; /** The sign-in code in it, while it may still work. */ code: string; /** The number the help desk gave this conversation. */ ticket: string; thread: number; at: number; count: number; unread: number; star: boolean; /** Where it lies: the inbox when a part of it is there, otherwise where the newest email from somebody else is. */ lies: string; pin: boolean; muted: boolean; files: number; people: string[]; subject: string; preview: string; labels: number[]; /** Who takes care of it. */ given: Given | null; notes: number; /** Asked to come back when nobody answers: when, and whether that moment has come. */ waits: { since: number; due: number; late: boolean } | null }
export interface Pick { ids?: string[]; threads?: number[]; search?: string; /** The search also looked inside files. */ inside?: boolean }
export type Action = "read" | "unread" | "star" | "unstar" | "pin" | "unpin" | "archive" | "inbox" | "trash" | "spam" | "not_spam" | "snooze" | "label" | "unlabel" | "mute" | "unmute" | "delete";
export interface Label { id: number; name: string; parent: number | null; colour: string }

const SHAPE = [[
  "CREATE TABLE about (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE threads (n INTEGER PRIMARY KEY, key TEXT NOT NULL, muted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0, people TEXT NOT NULL DEFAULT '[]', subject TEXT NOT NULL DEFAULT '', preview TEXT NOT NULL DEFAULT '', files INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX threads_key ON threads (key, at)",
  "CREATE TABLE messages (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, thread INTEGER NOT NULL, at INTEGER NOT NULL, date INTEGER NOT NULL, place TEXT NOT NULL, mine INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0, star INTEGER NOT NULL DEFAULT 0, pin INTEGER NOT NULL DEFAULT 0, answered INTEGER NOT NULL DEFAULT 0, closed INTEGER NOT NULL DEFAULT 0, wake INTEGER, gone_at INTEGER, size INTEGER NOT NULL, files INTEGER NOT NULL, from_name TEXT NOT NULL, from_address TEXT NOT NULL, subject TEXT NOT NULL, preview TEXT NOT NULL, raw TEXT NOT NULL, wrote_to TEXT NOT NULL, info TEXT NOT NULL)",
  "CREATE INDEX messages_thread ON messages (thread, n)",
  "CREATE INDEX messages_place ON messages (place, n)",
  "CREATE INDEX messages_wake ON messages (wake) WHERE wake IS NOT NULL",
  "CREATE INDEX messages_gone ON messages (gone_at) WHERE gone_at IS NOT NULL",
  "CREATE INDEX messages_from ON messages (from_address, n)",
  "CREATE TABLE lists (place TEXT NOT NULL, thread INTEGER NOT NULL, pin INTEGER NOT NULL, at INTEGER NOT NULL, unread INTEGER NOT NULL, PRIMARY KEY (place, thread)) WITHOUT ROWID",
  "CREATE INDEX lists_order ON lists (place, pin DESC, at DESC)",
  "CREATE INDEX lists_unread ON lists (place) WHERE unread > 0",
  "CREATE INDEX lists_thread ON lists (thread)",
  "CREATE TABLE mids (mid TEXT NOT NULL, thread INTEGER NOT NULL, PRIMARY KEY (mid, thread)) WITHOUT ROWID",
  "CREATE INDEX mids_thread ON mids (thread)",
  "CREATE TABLE files (message INTEGER NOT NULL, path TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY (message, path)) WITHOUT ROWID",
  "CREATE TABLE labels (id INTEGER PRIMARY KEY, name TEXT NOT NULL, parent INTEGER, colour TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE message_labels (label INTEGER NOT NULL, message INTEGER NOT NULL, PRIMARY KEY (message, label)) WITHOUT ROWID",
  "CREATE INDEX message_labels_label ON message_labels (label, message)",
  WORDS_TABLE,
  "CREATE TABLE jobs (n INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, data TEXT NOT NULL, due INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'open', error TEXT NOT NULL DEFAULT '')",
  "CREATE INDEX jobs_due ON jobs (due) WHERE state = 'open'",
  "CREATE TABLE marks (event TEXT PRIMARY KEY, family TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, mailbox TEXT NOT NULL, what TEXT NOT NULL)",
  "CREATE INDEX marks_family ON marks (family, at)",
  "CREATE TABLE kin (family TEXT NOT NULL, mailbox TEXT NOT NULL, PRIMARY KEY (family, mailbox)) WITHOUT ROWID",
  "CREATE TABLE known (address TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', came INTEGER NOT NULL DEFAULT 0, went INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, vip INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT '', auto_at INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE rules (id INTEGER PRIMARY KEY, sort INTEGER NOT NULL, data TEXT NOT NULL)",
  "CREATE TABLE undo (token TEXT NOT NULL, part INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (token, part)) WITHOUT ROWID",
], [
  "CREATE TABLE letters (id TEXT PRIMARY KEY, state TEXT NOT NULL, version INTEGER NOT NULL, made INTEGER NOT NULL, changed INTEGER NOT NULL, due INTEGER, later INTEGER NOT NULL DEFAULT 0, who TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)",
  "CREATE INDEX letters_state ON letters (state, changed)",
  "CREATE TABLE trips (family TEXT NOT NULL, address TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, code INTEGER NOT NULL DEFAULT 0, words TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, PRIMARY KEY (family, address)) WITHOUT ROWID",
  "CREATE TABLE went (day INTEGER PRIMARY KEY, n INTEGER NOT NULL)",
  "CREATE TABLE signatures (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)",
  "CREATE TABLE templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)",
], ["CREATE TABLE codes (n INTEGER PRIMARY KEY, code TEXT NOT NULL, due INTEGER NOT NULL)", "CREATE INDEX codes_due ON codes (due)"], ["CREATE INDEX trips_address ON trips (address, at)"], ["CREATE TABLE tickets (thread INTEGER PRIMARY KEY, number TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX tickets_number ON tickets (number)"], ["CREATE TABLE lore (word TEXT PRIMARY KEY, bad INTEGER NOT NULL DEFAULT 0, good INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID", "CREATE TABLE lessons (family TEXT PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID"], [
  "ALTER TABLE messages ADD COLUMN tab TEXT NOT NULL DEFAULT 'main'", "ALTER TABLE known ADD COLUMN opened INTEGER NOT NULL DEFAULT 0", "ALTER TABLE known ADD COLUMN liked INTEGER NOT NULL DEFAULT 0", "ALTER TABLE known ADD COLUMN first INTEGER NOT NULL DEFAULT 0", "ALTER TABLE known ADD COLUMN tab TEXT NOT NULL DEFAULT ''",
  "UPDATE messages SET tab = 'updates' WHERE mine = 0 AND json_extract(info, '$.machine') IN ('auto', 'bulk', 'list')", "INSERT INTO lists (place, thread, pin, at, unread) SELECT 't:' || (SELECT m.tab FROM messages m WHERE m.thread = l.thread AND m.place = 'inbox' ORDER BY m.n DESC LIMIT 1), thread, pin, at, unread FROM lists l WHERE place = 'inbox'",
  "CREATE TABLE searches (id TEXT PRIMARY KEY, name TEXT NOT NULL, q TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE TABLE quick (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX files_name ON files (name)",
 ], [INSIDE_TABLE], ["CREATE TABLE waits (thread INTEGER PRIMARY KEY, family TEXT NOT NULL, since INTEGER NOT NULL, due INTEGER NOT NULL, late INTEGER NOT NULL DEFAULT 0)", "CREATE INDEX waits_due ON waits (due) WHERE late = 0", "CREATE INDEX trips_under_way ON trips (family) WHERE state IN ('going', 'late')", "CREATE TABLE nods (family TEXT NOT NULL, address TEXT NOT NULL, emoji TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (family, address, emoji)) WITHOUT ROWID", "CREATE TABLE taken (id TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL) WITHOUT ROWID", "ALTER TABLE trips ADD COLUMN seen INTEGER NOT NULL DEFAULT 0", "ALTER TABLE trips ADD COLUMN back INTEGER NOT NULL DEFAULT 0", "CREATE TABLE used (address TEXT NOT NULL, domain TEXT NOT NULL, came INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (address, domain)) WITHOUT ROWID"], ["ALTER TABLE threads ADD COLUMN tongue TEXT NOT NULL DEFAULT ''"], PAST_STEP, JOINT_STEP, ["ALTER TABLE trips ADD COLUMN line INTEGER"], ["CREATE TABLE answers (letter TEXT PRIMARY KEY, thread INTEGER NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID", "CREATE INDEX answers_thread ON answers (thread, at)"], ["CREATE TABLE gone (letter TEXT PRIMARY KEY, apart TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL) WITHOUT ROWID", "CREATE INDEX gone_apart ON gone (apart) WHERE apart != ''"], [
  // how many emails there are and how large, kept as they come and go: nobody counts five million of them each time the mailbox opens
  "CREATE TABLE sums (one INTEGER PRIMARY KEY CHECK (one = 1), emails INTEGER NOT NULL, bytes INTEGER NOT NULL)", "INSERT INTO sums (one, emails, bytes) SELECT 1, count(*), coalesce(sum(size), 0) FROM messages", "CREATE INDEX messages_new ON messages (n) WHERE place = 'inbox' AND read = 0 AND mine = 0",
  "CREATE TABLE news (place TEXT PRIMARY KEY, c INTEGER NOT NULL) WITHOUT ROWID", "INSERT INTO news (place, c) SELECT place, count(*) FROM lists WHERE unread > 0 GROUP BY place"],
  // the first and the last day of every 4,096 emails: a search for an old year goes straight there and leaves the millions after it alone
  ["CREATE TABLE stretches (b INTEGER PRIMARY KEY, lo INTEGER NOT NULL, hi INTEGER NOT NULL)", "INSERT INTO stretches (b, lo, hi) SELECT n / 4096, min(at), max(at) FROM messages GROUP BY 1"], ["CREATE TABLE inside_text (row INTEGER PRIMARY KEY, body TEXT NOT NULL)"]];
/** How an inbox is laid out: in tabs, with the people who matter first, or as one plain list. */
export type Sorted = "tabs" | "first" | "plain";
export interface Quick { id: string; name: string; /** What it does, one after the other. */ does: QuickDo[] }
export type QuickDo = { do: "read" | "star" | "pin" | "archive" | "trash" | "mute" | "unread" | "inbox" } | { do: "label" | "unlabel"; label: number } | { do: "snooze"; when: "evening" | "tomorrow" | "monday" } | { do: "give"; person: string } | { do: "close" };
export interface FileRow { id: string; thread: number; path: string; name: string; type: string; size: number; at: number; from: Person; subject: string }
/** What a mailbox knows about one person. */
export interface About { name: string; address: string; addresses: string[]; card: { company: string; role: string; phones: string[]; birthday: string; note: string } | null; vip: boolean; blocked: boolean; came: number; went: number; first: number; last: number; mails: { id: string; thread: number; at: number; mine: boolean; subject: string; files: number }[]; files: { id: string; thread: number; at: number; mine: boolean; path: string; name: string; type: string; size: number }[]; promises: { mine: boolean; words: string; due: number | null; family: string }[] }
/** One email on its way, without its subject or words: enough to say where it is. */
export interface Way { family: string; at: number; mine: boolean; from: string; wroteTo: string; place: string; read: boolean; proven: boolean; kin: string[]; marks: Mark[]; trips: Trip[] }
const COLS = "m.n, m.id, m.thread, m.at, m.date, m.place, m.mine, m.read, m.star, m.pin, m.answered, m.closed, m.wake, m.size, m.from_name, m.from_address, m.subject, m.preview, m.raw, m.wrote_to, m.info";
const CODE_DAYS = 1, QUICK = ["read", "unread", "star", "pin", "archive", "inbox", "trash", "mute", "label", "unlabel", "snooze", "give", "close"];
const KINDS: Record<string, string[]> = { pdf: ["pdf"], picture: ["jpg", "jpeg", "png", "gif", "webp", "heic", "svg", "bmp", "tif", "tiff"], words: ["doc", "docx", "odt", "rtf", "txt", "md", "pages"], table: ["xls", "xlsx", "ods", "csv", "numbers"], slides: ["ppt", "pptx", "odp", "key"], sound: ["mp3", "wav", "m4a", "ogg", "aac", "opus", "mp4", "mov", "webm", "mkv", "avi"], packed: ["zip", "rar", "7z", "gz", "tar"] };
/** Files that are read for their words. */ export const READS = ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "md", "csv", "tsv", "rtf", "html", "htm"];
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };
/** The subject without Re:, Fwd: and what other languages write there, to find the rest of a conversation. */
export const subjectKey = (s: string): string => { let t = s.trim(); for (let i = 0; i < 20; i++) { const n = t.replace(/^\s*(\[[^\]]{1,40}\]\s*)?(re|fwd?|aw|wg|sv|vs|tr|rv|enc|ref|odp|ynt|antw|vl|vb|doorst|rif|i|r|回复|答复|转发|返信|転送|رد|إعادة توجيه|ответ|на)\s*(\[\d+\]|\(\d+\))?\s*[:：]\s*/iu, "$1"); if (n === t) break; t = n; } return t.toLocaleLowerCase().replace(/\s+/g, " ").trim().slice(0, 200); };
const RE = /^\s*(\[[^\]]{1,40}\]\s*)?(re|fwd?|aw|wg|sv|vs|tr|rv|antw|回复|答复|返信|رد|ответ)\s*(\[\d+\])?\s*[:：]/iu;

/** Which emails a keeping rule speaks about, in the table of emails and in the time machine alike. */
const ruled = (k: Keep): { sql: string; v: Value[] } => {
  switch (k.what) {
    case "sent": return { sql: "mine = 1", v: [] }; case "received": return { sql: "mine = 0", v: [] }; case "bills": return { sql: "coalesce(json_extract(info, '$.bill'), 0) = 1", v: [] };
    case "news": return { sql: "mine = 0 AND (coalesce(json_extract(info, '$.list'), '') != '' OR json_extract(info, '$.machine') IN ('bulk', 'list'))", v: [] };
    case "from": return k.value.startsWith("@") ? { sql: "substr(from_address, -length(?)) = ?", v: [k.value, k.value] } : { sql: "from_address = ?", v: [k.value] }; default: return { sql: "1 = 1", v: [] };
  }
};

export class Mailbox {
  private asks: Asks; private chats: Chats; private learnt: LearntBook; private moves: Moves; private past: Past; private joint: Joints; private folk: Contacts; private papers: Papers; private talk: Talk; private pays: Pays; private many: Masses; private dates: Diary; private todo: Todo; private vow: Vows; private rota: Rota; private aids: Aids; private locks: Locks; private polls: Polls; private seals: SealBook; private books: Books;
  constructor(private s: Sql, readonly id: string) { shape(s, "mailbox", SHAPE); this.chats = new Chats(s); this.moves = new Moves(s); this.past = new Past(s); this.joint = new Joints(s); this.folk = new Contacts(s); this.papers = new Papers(s); this.talk = new Talk(s); this.pays = new Pays(s); this.many = new Masses(s); this.dates = new Diary(s); this.todo = new Todo(s); this.asks = new Asks(s); this.learnt = new LearntBook(s); this.locks = new Locks(s); this.polls = new Polls(s); this.seals = new SealBook(s); this.books = new Books(s); this.vow = new Vows(s); this.aids = new Aids(s); this.rota = new Rota(s, () => this.zone(), () => this.get("clock", null as Clock | null), (c) => this.set("clock", c)); }

  // ---- the address book -------------------------------------------------------------------------------------------------------------
  contacts(o: { q?: string; group?: string; next?: string; limit?: number } = {}): { rows: Contact[]; next: string; count: number } { return this.folk.list(o); }
  contact(id: string): Contact | null { return this.folk.get(id); }
  contactGroups(): Group[] { return this.folk.groups(); }
  saveContact(c: Partial<Card>, now: number, id = "", groups: string[] | null = null): { undo: string; v: string } { return this.folk.save(c, now, id, groups); }
  dropContacts(ids: string[], now: number): { undo: string; v: number } { return this.folk.drop(ids, now); }
  undoContacts(token: string, now: number): number { return this.folk.undo(token, now); }
  saveGroup(name: string, id = ""): string { return this.folk.saveGroup(name, id); }
  dropGroup(id: string): void { this.folk.dropGroup(id); }
  inGroup(group: string, ids: string[], on: boolean): void { this.folk.inGroup(group, ids, on); }
  contactDoubles(): Contact[][] { return this.folk.doubles(); }
  joinContacts(ids: string[], now: number): { undo: string; v: string } { return this.folk.join(ids, now); }
  apartContacts(ids: string[]): void { this.folk.apart(ids); }
  takeBook(cards: Loose[], now: number, undo = ""): { undo: string; v: { added: number; joined: number; same: number; bad: number } } { return this.folk.take(cards, now, undo); }
  giveBook(ids: string[] | null = null): string { return this.folk.give(ids); }
  contactHints(q: string): Hint[] { return this.folk.hints(q); }
  contactOthers(): Person[] { return this.folk.others(); }

  // ---- small settings -----------------------------------------------------------------------------------------------------------
  private get<T>(k: string, other: T): T { const r = one<{ v: string }>(this.s, "SELECT v FROM about WHERE k = ?", k); return r ? JSON.parse(r.v) as T : other; }
  private set(k: string, v: unknown): void { this.s.run("INSERT INTO about (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", k, JSON.stringify(v)); }
  setDoor(on: boolean): void { this.set("door", on); }
  setZone(zone: string): void { try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { throw new MailError("zone_unknown", zone); } this.set("zone", zone); if (this.rota?.clock.on) this.setClock(this.rota.clock, this.get("clock_now", 0)); }
  // ---- the calendar -------------------------------------------------------------------------------------------------------------------
  calHome(zone: string, now: number): string { if (zone) { this.dates.setHome(zone, now); if (!this.get("zone", "")) this.setZone(zone); } return this.dates.home; }
  cals(now: number): { cals: Cal[]; takes: string; zone: string } { return { cals: this.dates.cals(now), takes: this.dates.takes, zone: this.dates.home }; }
  calTakes(v: "known" | "all" | "none"): void { this.dates.setTakes(v); }
  calSave(x: { name?: string; colour?: string }, now: number, id = ""): string { return this.dates.saveCal(x, now, id); }
  calRemove(id: string, now: number): string { return this.dates.dropCal(id, now); }
  calRange(from: number, to: number, cals: string[] | null = null): Show[] { return this.dates.range(from, to, cals ? { cals } : {}); }
  calGet(id: string, at: number | null = null): Whole { return this.dates.get(id, at); }
  calFind(q: string, now: number): Show[] { return this.dates.find(q, now); }
  /** Writes a change into the calendar and hands the letters it needs to the way out, both or neither. */
  private calTell(c: Changed, o: CalHow, me: Person): { id: string; undo: string; told: number } {
    const ids: string[] = []; let told = 0; for (const w of o.quiet ? [] : c.words) { const e = w.events[0]!, say = o.say?.[w.method], id = randomName(12), more = o.note?.trim() ? `${o.note.trim().slice(0, 5000)}\n\n` : ""; this.saveLetter(id, { from: me.address, name: me.name, to: w.to.map((p) => ({ address: p.address, name: p.name })), subject: (say?.subject || `${w.method === "CANCEL" ? "Called off" : w.method === "REPLY" ? "Answer" : "Invitation"}: ${e.title || "-"}`).slice(0, 500), text: `${more}${(say?.text || [e.title, e.place, e.link].filter(Boolean).join("\n") || "-").slice(0, 30_000)}`, calendar: { method: w.method, text: writeIcs({ method: w.method, events: w.events, now: o.now }) } }, o.now); this.sendLetter(id, { now: o.now, who: o.who, mine: o.mine, undo: 10, ...(o.free ? { free: o.free } : {}), ...(o.limits ? { limits: o.limits } : {}) }); ids.push(id); told += w.to.length; }
    if (c.undo) this.dates.went(c.undo, ids, o.now); return { id: c.id, undo: c.undo, told };
  }
  calAdd(p: Plan, o: CalHow & { cal?: string; family?: string }): { id: string; undo: string; told: number } { return this.s.tx(() => this.calTell(this.dates.add(p, { ...o, host: domainOf(o.me.address) }), o, o.me)); }
  calChange(id: string, p: Plan, o: CalHow & { cal?: string; scope?: Scope; at?: number | null }): { id: string; undo: string; told: number } { return this.s.tx(() => { const r = this.calTell(this.dates.change(id, p, { ...o, host: domainOf(o.me.address) }), o, this.calGet(id).by ?? o.me), b = this.books.ofEvent(id, this.stands); if (b) this.bookSoon(b, o.now); return r; }); }
  calDrop(id: string, o: CalHow & { scope?: Scope; at?: number | null }): { id: string; undo: string; told: number } { return this.s.tx(() => { const by = this.dates.get(id).by; return this.calTell(this.dates.drop(id, o), o, by && o.mine.includes(by.address) ? by : o.me); }); }
  calAnswer(id: string, says: "yes" | "no" | "maybe", o: CalHow & { at?: number | null }): { id: string; undo: string; told: number } { return this.s.tx(() => { const e = this.dates.get(id), as = e.people.find((g) => o.mine.includes(g.address)), me = as ? { address: as.address, name: as.name || o.me.name } : o.me; return this.calTell(this.dates.answer(id, says, { ...o, me }), o, me); }); }
  /** Takes the last change back; an email about it that hasn't left yet doesn't leave. */
  calHours(): { hours: Hours; seen: boolean; zone: string } { return { ...this.dates.hours, zone: this.dates.home }; }
  calSetHours(hours: unknown, seen: boolean): void { this.dates.setHours(hours, seen); }
  /** When this mailbox is taken, for a colleague who looks for a time: nothing when it doesn't want to be seen. */
  calTaken(from: number, to: number, own: boolean, but = ""): { zone: string; hours: Hours; seen: boolean; taken: Busy[] } { const h = this.calHours(), seen = own || h.seen; return { zone: h.zone, hours: h.hours, seen, taken: seen ? this.dates.taken(from, to, but) : [] }; }
  calTouched(token: string): string[] { return token ? this.dates.touched(token) : []; }
  calRooms(uids: string[]): { uid: string; uses: RoomUse[] }[] { return uids.map((uid) => ({ uid, uses: this.dates.roomsOf(uid) })); }
  calNoRoom(uid: string, now: number, room = ""): string { return this.s.tx(() => this.dates.noRoom(uid, now, room)); }
  calUndo(token: string, now: number): { back: number; gone: number } { return this.s.tx(() => { const l = this.dates.wentWith(token); let gone = 0; for (const id of l) if (this.callBack(id, now)) this.dropLetter(id, now); else gone++; return { back: this.dates.undo(token, now), gone }; }); }
  // ---- booking pages -------------------------------------------------------------------------------------------------------------------
  /** Where an event stands in the calendar now, or null when it is gone. */
  private stands = (event: string): { start: number; end: number } | null => { try { const e = this.dates.get(event), z = this.dates.home; return e.state === "off" ? null : e.day ? { start: momentOf(e.start, z), end: momentOf(e.end, z) } : { start: e.start, end: e.end }; } catch { return null; } };
  bookPages(now: number): BookRow[] { return this.books.pages(this.stands, now); }
  bookSave(p: BookPage, x: { id: string; who: string; now: number; most: number | null }): { id: string; link: string } { if (!this.dates.cals(x.now).some((c) => c.id === p.cal)) throw new MailError("calendar_unknown", p.cal); return this.s.tx(() => this.books.save(p, x)); }
  bookDrop(id: string): void { this.books.drop(id); }
  bookComing(id: string, now: number): Booked[] { return this.books.coming(id, this.stands, now); }
  /** What somebody answered who booked this event themselves. */
  bookOf(event: string): Booked | null { return this.books.ofEvent(event, this.stands); }
  /** The page behind a link: its own, or the one a booking was made on. */
  bookBehind(link: string, most: number | null): { page: (BookPage & { id: string; link: string; who: string }) | null; booked: Booked | null } { const b = this.books.one(link, this.stands); if (!b) return { page: this.books.at(link, most), booked: null }; const p = this.books.pageOf(b); return { page: this.books.at(p.link, most), booked: b }; }
  bookMine(link: string): { booked: Booked; page: BookPage; open: string } | null { const b = this.books.one(link, this.stands); if (!b) return null; const { gone, link: at, ...p } = this.books.pageOf(b); return { booked: b, page: p, open: !gone && p.on ? at : "" }; }
  private bookFree(p: BookPage & { id: string }, x: { from: number; to: number; now: number; sides: Omit<Free, "address" | "may">[] }, but: Booked | null): number[] { return openTimes(p, { ...x, taken: this.dates.taken(x.from - DAY, x.to + DAY, but?.uid ?? ""), days: this.books.days(p.id, p.zone, this.stands, x.now, but?.link ?? "") }); }
  bookTimes(link: string, x: { from: number; to: number; now: number; most: number | null; sides: Omit<Free, "address" | "may">[] }): number[] { const { page, booked } = this.bookBehind(link, x.most); if (!page) throw new MailError("book_closed"); return this.bookFree(page, x, booked); }
  private bookSay(what: BookNews, p: BookPage, b: Booked, o: CalHow, site: { booked: string; book: string }): { subject: string; text: string } { return bookLetter(what, p, b, o.me.name || o.me.address, (k) => site[k].replaceAll("*", k === "booked" ? b.link : (p as BookPage & { link: string }).link)); }
  private bookSoon(b: Booked, now: number): void { const p = this.books.pageOf(b), at = soonAt(p, b.start, now); if (at) this.job("booked", `booked:soon:${b.link}:${b.start}`, { what: "soon", booked: b.link, start: b.start }, at); }
  private bookTell(what: BookNews, b: Booked, now: number): void { if (this.books.pageOf(b).tell) this.job("booked", `booked:${what}:${b.link}:${b.start}:${now}`, { what, booked: b.link, start: b.start }, now); }
  /** Takes a time: into the calendar, the invitation on its way, word to the owner, all in one moment or not at all. Two who press at once: the first has it, the second hears it. */
  bookTake(link: string, asked: unknown, x: { start: number; key: string; net: string; zone: string; now: number; most: number | null; sides: Omit<Free, "address" | "may">[]; guests: Person[]; how: CalHow; site: { booked: string; book: string } }): Booked {
    return this.s.tx(() => {
      const p = this.books.at(link, x.most); if (!p) throw new MailError("book_closed"); const old = this.books.same(p.id, x.key, this.stands); if (old) return old; const w = bookWho(p, asked); if (this.known(w.address)?.state === "blocked") throw new MailError("book_busy"); this.books.mayBook(p.id, w.address, x.net, this.stands, x.now);
      if (!this.bookFree(p, { from: x.start, to: x.start + 1, now: x.now, sides: x.sides }, null).includes(x.start)) throw new MailError("book_taken"); const end = x.start + p.minutes * 60_000, b = this.books.put({ page: p.id, event: "", uid: "", start: x.start, end, ...w, asks: p.asks.map((a) => a.text), at: x.now, zone: x.zone }, { key: x.key, net: x.net }), say = this.bookSay("fixed", p, b, x.how, x.site);
      const e = this.dates.add({ title: `${p.name} (${w.name})`, place: p.where === "place" ? p.place : p.where === "phone" ? w.phone : "", notes: [p.words, say.text.split("\n\n").at(-1)!].filter(Boolean).join("\n\n"), link: p.where === "link" ? p.place : "", day: false, start: wallOf(x.start, p.zone), end: wallOf(end, p.zone), zone: p.zone, repeat: "", free: false, secret: false, remind: [10], guests: [{ address: w.address, name: w.name }, ...x.guests.map((g) => ({ address: g.address, name: g.name }))] }, { ...x.how, cal: this.dates.cals(x.now).some((c) => c.id === p.cal) ? p.cal : "main", host: domainOf(x.how.me.address) });
      this.calTell(e, { ...x.how, say: { REQUEST: say } }, x.how.me); this.books.move(b.link, e.id, x.start, end); this.books.uid(b.link, this.dates.get(e.id).uid); const done = this.books.one(b.link, this.stands)!; this.bookTell("fixed", done, x.now); this.bookSoon(done, x.now); return done;
    });
  }
  bookMove(link: string, start: number, x: { now: number; most: number | null; sides: Omit<Free, "address" | "may">[]; how: CalHow; site: { booked: string; book: string } }): Booked {
    return this.s.tx(() => {
      const { page: p, booked: b } = this.bookBehind(link, x.most); if (!b || b.off || b.start <= x.now) throw new MailError("book_over"); if (!p) throw new MailError("book_closed"); if (b.start === start) return b; if (!this.bookFree(p, { from: start, to: start + 1, now: x.now, sides: x.sides }, b).includes(start)) throw new MailError("book_taken");
      const e = this.dates.get(b.event), end = start + b.end - b.start, zone = e.zone || p.zone, at = { ...b, start, end }; this.calTell(this.dates.change(b.event, { title: e.title, place: e.place, notes: e.notes, link: e.link, day: false, start: wallOf(start, zone), end: wallOf(end, zone), zone, repeat: "", free: e.free, secret: e.secret, remind: e.remind, guests: e.people.filter((g) => g.address !== e.by?.address), rooms: e.rooms ?? [] }, { ...x.how, host: domainOf(x.how.me.address) }), { ...x.how, say: { REQUEST: this.bookSay("moved", p, at, x.how, x.site) } }, e.by ?? x.how.me);
      this.books.move(link, b.event, start, end); this.bookTell("moved", at, x.now); this.bookSoon(at, x.now); return at;
    });
  }
  bookOff(link: string, x: { now: number; how: CalHow; site: { booked: string; book: string } }): Booked {
    return this.s.tx(() => { const m = this.books.one(link, this.stands); if (!m) throw new MailError("link_unknown"); if (m.off) return m; if (m.start <= x.now) throw new MailError("book_over"); const p = this.books.pageOf(m), by = this.dates.get(m.event).by; this.bookTell("off", m, x.now); this.calTell(this.dates.drop(m.event, x.how), { ...x.how, say: { CANCEL: this.bookSay("off", p, m, x.how, x.site) } }, by ?? x.how.me); this.books.off(link); return { ...m, off: true }; });
  }
  calLook(f: IcsFile, x: { mine: string[]; from: { address: string; reply: string; proven: boolean } }): Invited | null { return this.dates.look(f, x); }
  /** What an email brought for the calendar. By itself only from people we know; `asked` when the person pressed it. */
  calTake(family: string, f: IcsFile, mine: string[], now: number, asked = false): string { const m = this.message(family); if (!m || !asked && !["inbox", "archive", "snoozed"].includes(m.place)) return ""; const from = plain(m.from.address), k = this.known(from), by = f.events[0]?.by?.address ?? ""; return this.dates.take(family, f, { mine, from: { address: from, reply: plain(m.info.replyTo[0]?.address ?? ""), proven: m.info.proof.dmarc === "pass" }, known: !!(k && (k.went > 0 || k.vip || k.state === "in")) || this.folk.has(from) || !!by && (this.folk.has(by) || (this.known(by)?.went ?? 0) > 0) || mine.some((a) => domainOf(a) === domainOf(from)), now, asked }); }
  calBring(events: Happening[], cal: string, now: number): { undo: string; v: { added: number; same: number } } { return this.dates.bring(events, cal, now); }
  calGive(cal = ""): Happening[] { return this.dates.give(cal); }
  // ---- tasks and notes ----------------------------------------------------------------------------------------------------------------
  /** The conversation an email of this mailbox is in, so a task or a note leads back to it. */
  private from(x: { family?: string; thread?: number | null }): { family?: string; thread?: number | null } { if (!x.family) return {}; const m = this.message(x.family); return m ? { family: x.family, thread: m.thread } : {}; }
  todoLists(): List[] { return this.todo.lists(); }
  todoList(name: string, now: number, id = ""): string { return this.todo.saveList(name, now, id); }
  todoListDrop(id: string, now: number): string { return this.todo.dropList(id, now); }
  todos(o: { list?: string; done?: boolean; from?: number; to?: number; thread?: number } = {}): Task[] { return this.todo.tasks(o); }
  todoOne(id: string): Task { return this.todo.one(id); }
  todoSave(x: TaskIn, now: number, id = ""): { id: string; undo: string } { const { family: _f, thread: _t, ...y } = x; return this.todo.save({ ...y, ...this.from(x) }, { now, home: this.dates.home }, id); }
  todoDone(id: string, on: boolean, now: number): { undo: string; next: number | null } { return this.todo.done(id, on, { now, home: this.dates.home }); }
  todoMove(id: string, after: string): void { this.todo.move(id, after); }
  todoDrop(ids: string[], now: number): string { return this.todo.drop(ids, now); }
  todoClear(list: string, now: number): { undo: string; count: number } { return this.todo.clear(list, now); }
  todoFind(q: string): { tasks: Task[]; jots: Jot[] } { return this.todo.find(q); }
  todoUndo(token: string, now: number): number { return this.todo.undo(token, now); }
  jots(): Jot[] { return this.todo.jots(); }
  jotSave(x: { title?: string; text?: string; colour?: string; pin?: boolean; family?: string }, now: number, id = ""): { id: string; undo: string } { const { family: _f, ...y } = x; return this.todo.saveJot({ ...y, ...this.from(x) }, now, id); }
  jotDrop(id: string, now: number): string { return this.todo.dropJot(id, now); }
  zone(): string { return this.get("zone", "UTC"); }
  setAutoReply(a: Partial<AutoReply>): AutoReply { const v = { ...this.autoReply(), ...a }; need(!v.on || v.text.trim(), "words_missing"); this.s.tx(() => { this.set("auto", v); this.s.run("UPDATE known SET auto_at = 0 WHERE auto_at > 0"); }); return v; }
  /** Whether people who write here can follow their request, and what stands above the link. */
  track(): Track { return this.get<Track>("track", { on: false, text: "" }); }
  setTrack(t: Track): Track { const v = { on: !!t.on, text: t.text.trim().slice(0, 2000) }; need(!v.on || v.text, "words_missing"); this.set("track", v); return v; }
  /** The link for the email that goes back; the code is told only here. */
  async askLink(family: string, now: number): Promise<{ id: string; code: string; ends: number } | null> { const m = this.message(family); return m ? this.asks.link(m.thread, now) : null; }
  /** What stands behind the link: how far the request is, and nothing of what was written or who works on it. */
  async askOpen(id: string, code: string, now: number): Promise<Standing> {
    const thread = await this.asks.open(id, code, now), l = this.s.all<{ id: string; at: number; mine: number; subject: string; closed: number; place: string }>("SELECT id, at, mine, subject, closed, place FROM messages WHERE thread = ? AND place != 'drafts' ORDER BY at, n", thread), theirs = l.filter((m) => !m.mine); if (!theirs.length) throw new MailError("link_over", "");
    const first = theirs[0]!, last = theirs[theirs.length - 1]!, marks = theirs.flatMap((m) => this.handled(m.id)).filter((m) => m.at >= last.at), least = (n: number[]): number | null => n.length ? Math.min(...n) : null, answered = least([...l.filter((m) => m.mine && m.at >= last.at).map((m) => m.at), ...marks.filter((m) => m.what === "answered").map((m) => m.at)]), given = this.talk.given(thread);
    return { subject: first.subject, first: first.at, came: last.at, handled: least([...marks.filter((m) => m.what === "opened" || m.what === "closed").map((m) => m.at), ...(given ? [Math.max(given.at, last.at)] : []), ...(answered === null ? [] : [answered])]), answered, closed: last.closed === 1, ticket: this.ticket(thread) };
  }
  // ---- locked emails: what stays here when only a notice travels
  // ---- a question inside an email
  pollMake(letter: string, w: PollWish, x: { sender: Person; subject: string; people: { address: string; name: string; inside: boolean }[] }, now: number): PollAsked { return this.s.tx(() => { const p = this.polls.make(letter, w, x, now); this.job("poll_over", `poll:${p.id}`, { poll: p.id }, p.ends); return p; }); }
  pollSent(letter: string, family: string): void { this.polls.sent(letter, family); }
  pollSee(id: string, addresses: string[], own: boolean, now: number): PollSeen | null { return this.polls.see(id, addresses, own, now); }
  /** The sending of an email is written into the sealed record; at the end of the day the newest seal goes to the company's record of actions. */
  sealSent(family: string, f: SentFacts, now: number): void { this.s.tx(() => { this.seals.sent(family, f, now); const day = Math.floor(now / DAY); this.job("seal", `seal:${day}`, {}, (day + 1) * DAY); }); }
  sealCheck(known: { n: number; seal: string }[]): { n: number; seal: string; wrong: number } { const e = this.seals.end(); return { ...e, wrong: this.seals.whole(known, (known.at(-1)?.n ?? 0) + 1).wrong }; }
  proofOf(family: string, known: { n: number; seal: string }[], now: number): { proof: ReturnType<SealBook["of"]>; link: { id: string; ends: number } | null } { return { proof: this.seals.of(family, known), link: this.seals.link(family, now) }; }
  proofLink(family: string, now: number): { id: string; ends: number } { need(this.seals.has(family), "proof_none"); return this.seals.open(family, now); }
  proofShut(family: string): void { this.seals.shut(family); }
  proofBehind(link: string, known: { n: number; seal: string }[], now: number): ProofSeen { const f = this.seals.behind(link, now), p = f ? this.seals.of(f, known) : null; need(p, "link_unknown"); return outsideOf(p!); }
  pollBehind(link: string, now: number): ReturnType<Polls["behind"]> { return this.polls.behind(link, now); }
  pollFamily(id: string): string { return this.polls.familyOf(id); }
  pollLetter(id: string, address: string): ReturnType<Polls["letterTo"]> { return this.polls.letterTo(id, address); }
  /** An answer. With the last one missing, or when the time is over, the email of the writer comes back to the top with the result. */
  pollVote(id: string, addresses: string[], choices: number[], now: number): PollSeen { return this.s.tx(() => { const r = this.polls.vote(id, addresses, choices, now); if (r.all) this.pollDone(id, now); return r.seen; }); }
  pollSay(link: string, choices: number[], now: number): void { this.s.tx(() => { const r = this.polls.say(link, choices, now); if (r.all) this.pollDone(r.poll, now); }); }
  pollEnd(id: string, now: number): void { this.s.tx(() => { this.polls.end(id, now); this.s.run("DELETE FROM jobs WHERE key = ?", `poll:${id}`); }); }
  /** Those who haven't answered are asked again. Gives how many. */
  pollAgain(id: string, now: number): number { return this.s.tx(() => { const l = this.polls.missing(id); this.polls.again(id, now); for (const w of l) this.job("poll_again", `poll:again:${id}:${w.address}:${now}`, { poll: id, to: w.address }, now); return l.length; }); }
  pollDone(id: string, now: number): void { const family = this.polls.familyOf(id), m = one<{ n: number; thread: number }>(this.s, "SELECT n, thread FROM messages WHERE id = ? AND place IN ('inbox', 'archive')", family); if (!m) return; this.s.run("UPDATE messages SET place = 'inbox', read = 0 WHERE n = ?", m.n); this.settle([m.thread]); this.job("alert", `alert:poll:${id}:${now}`, { family, vip: false }, now); }
  lockMake(letter: string, w: LockWish, from: Person, people: string[], now: number): ReturnType<Locks["make"]> { return this.locks.make(letter, w, from, people, now); }
  lockHolds(id: string, key: string): void { this.locks.holds(id, key); }
  lockOf(family: string, now: number): ReturnType<Locks["of"]> { return this.locks.of(family, now); }
  /** The messages about a trusted person: each at its time, each once. */
  trustTell(l: { id: string; what: string; asked: number; at: number; also?: string; n?: number }[]): void { this.s.tx(() => { for (const x of l) this.job("trust", `trust:${x.id}:${x.what}:${x.asked}:${x.n ?? 0}`, { trust: x.id, what: x.what, asked: x.asked, also: x.also ?? "" }, x.at); }); }
  lockLook(id: string, code: string, now: number): ReturnType<Locks["look"]> { return this.locks.look(id, code, now); }
  async lockCode(id: string, code: string, to: string, now: number): Promise<boolean> { const go = await this.locks.wants(id, code, to, now); if (go) this.job("lock_code", `lock:${id}:${plain(to)}:${now}`, { lock: id, to: plain(to) }, now); return go; }
  lockDigits(id: string, to: string, now: number): ReturnType<Locks["digits"]> { return this.locks.digits(id, to, now); }
  lockOpen(id: string, code: string, by: { to?: string; digits?: string; password?: string }, now: number): ReturnType<Locks["open"]> { return this.locks.open(id, code, by, now); }
  lockAnswer(id: string, pass: string, x: { key: string; as: string }, now: number): ReturnType<Locks["answers"]> { return this.locks.answers(id, pass, x, now); }
  lockPassed(id: string, pass: string, now: number): Promise<string> { return this.locks.passed(id, pass, now); }
  /** Ends it at once: the link opens nothing any more, and the email behind it is deleted. The writer's own copy stays. */
  lockEnd(family: string, now: number): boolean { const l = this.locks.of(family, now); if (!l || l.over) return false; const key = this.locks.end(l.id, true); if (key) this.job("files", `files:${key}:${now}`, { key }, now); return true; }
  autoReply(): AutoReply { return this.get<AutoReply>("auto", { on: false, from: null, until: null, subject: "", text: "", html: "", again_days: 4, known_only: false, inside: "" }); }

  // ---- arriving -------------------------------------------------------------------------------------------------------------------
  deliver(p: Parcel, how: Arrival): Delivered {
    return this.s.tx(() => {
      if (how.desk !== undefined && how.desk !== this.get("desk", false)) this.set("desk", how.desk);
      const before = one<{ n: number; wrote_to: string; place: Place; mine: number }>(this.s, "SELECT n, wrote_to, place, mine FROM messages WHERE id = ?", p.family);
      if (before) {                                                 // the same email again, for another of its addresses or after a broken line
        const w = JSON.parse(before.wrote_to) as string[];
        if (how.wroteTo && !w.includes(how.wroteTo) && w.length < 50) this.s.run("UPDATE messages SET wrote_to = ? WHERE n = ?", JSON.stringify([...w, how.wroteTo]), before.n);
        if (before.mine && before.place === "archive" && !how.up) { this.s.run("UPDATE messages SET place = 'inbox' WHERE n = ?", before.n); this.settle([this.threadOf(before.n)]); }   // an email to oneself
        const made = this.made; if (how.up) this.join(p.family, how.up, how.now);
        return { fresh: false, place: before.place, id: p.family, jobs: this.made - made };
      }
      if (one(this.s, "SELECT 1 FROM taken WHERE id = ?", p.family) || p.small && !how.up && (how.place ?? "inbox") === "inbox" && this.took(p.small, p, how.now)) { this.job("drop", `drop:${p.raw}`, { raw: p.raw }, how.now); return { fresh: false, place: "archive", id: p.family, jobs: 1 }; }
      const gone = p.back && !how.up ? this.returned(p.back, how.now) : false;
      const from = plain(p.from.address), k = from ? one<{ vip: number; state: string; auto_at: number; came: number; went: number }>(this.s, "SELECT vip, state, auto_at, came, went FROM known WHERE address = ?", from) : undefined;
      const { doings, used } = decide(how.warning ? [] : this.rules(), p), ask = (d: Doing["do"]): boolean => doings.some((x) => x.do === d);
      let place: Place = gone ? "archive" : how.place ?? "inbox", why = gone ? "" : how.why ?? "";      // the email itself says that it came back, so the notice about it lies behind it
      if (place === "spam" && (ask("never_spam") || k?.state === "in") && !why.startsWith("fake")) { place = "inbox"; why = ""; }
      if (k?.state === "blocked" && place === "inbox") { place = "spam"; why = "blocked"; }
      const door = place === "inbox" && !how.up && this.get("door", false) && p.machine === "" && !k?.vip && k?.state !== "in" && !k?.went && !this.folk.has(from) && !this.answers(p);
      if (door) { place = "door"; why = "first_time"; }
      if (place === "inbox") { if (ask("trash")) place = "trash"; else if (ask("archive")) place = "archive"; }
      let signs: Sign[] = [], near: MessageInfo["near"]; const stranger = !k?.vip && k?.state !== "in" && !k?.went && !!from && p.machine !== "bounce" && !how.mine.includes(from) && !this.folk.has(from);
      if (stranger) {
        const named = how.namesakes?.find((a) => a !== from), like_ = named ? "" : twinAmong(from, this.s.all<{ address: string }>("SELECT address FROM known WHERE went > 0 ORDER BY last DESC LIMIT 5000").map((x) => x.address), p.machine === "" ? 5 : 0) || twinAmong(from, how.mine, 3); if (named || like_) near = { address: named ?? like_, by: named ? "name" : "look" };
        if ((place === "inbox" || place === "door") && !how.up && !this.answers(p) && !ask("never_spam")) { const seen = [...p.signs, ...(p.proof.dmarc !== "pass" && p.proof.spf !== "pass" && p.proof.dkim !== "pass" ? ["no_proof" as const] : []), ...(p.machine === "" && how.wroteTo && ![...p.to, ...p.cc].some((t) => how.mine.includes(t.address) || t.address === how.wroteTo) ? ["not_to_you" as const] : [])], w = weigh(seen, this.sayOf(p.subject, p.words)); signs = w.signs; if (w.spam) { place = "spam"; why = "looks_like_spam"; } }
      }
      const asks = !how.mine.includes(from) && p.machine !== "bounce" ? [...new Map([...paysIn(`${p.subject}\n${p.words}`), ...(p.pays ?? [])].map((x) => [x.id, x])).values()] : []; if (asks.length && place !== "held" && this.pays.isBad(asks)) { place = "spam"; why = "bad_account"; }
      const money = asks.length && (place !== "spam" && place !== "held" || why === "bad_account") ? this.pays.came(p.family, p.from, asks, how.now, undefined, near?.by === "look" ? near.address : "") : undefined; if (how.must || how.check || how.drill || how.warning) { place = "inbox"; why = ""; }
      else if (how.tight && !how.home && (place === "inbox" || place === "door" || place === "archive") && !gone && stranger && !ask("never_spam")) { const trap = trapIn({ near: !!near, pays: asks.length > 0, files: p.files, proof: p.proof }); if (trap) { place = "held"; why = trap; } }
      const thread = this.findThread(p), muted = one<{ muted: number }>(this.s, "SELECT muted FROM threads WHERE n = ?", thread)!.muted === 1;
      const called = !!p.calls?.some((a) => how.mine.includes(a) || a === how.wroteTo) && !how.mine.includes(from);
      if (muted && !called && place === "inbox" && !how.mine.some((a) => p.to.some((t) => t.address === a))) { place = "archive"; }
      const path = [...how.path, this.id], n = this.nextNumber(how.now);
      const info: MessageInfo = { mid: p.mid, refs: p.refs, to: p.to, cc: p.cc, replyTo: p.replyTo, people: p.people, files: p.files, machine: p.machine, list: p.list, unsubscribe: p.unsubscribe, quiet: p.quiet, proof: p.proof, problems: p.problems, path, up: how.up, why, bill: how.bill, rules: used, ...(signs.length ? { signs } : {}), ...(near ? { near } : {}), ...(money ? { money } : {}), ...(p.bounce.includes("@") ? { by: domainOf(p.bounce) } : {}), ...(p.poll ? { poll: p.poll } : {}), ...(p.full ? { full: p.full } : {}), ...(p.secrecy ? { secrecy: p.secrecy } : {}), ...(p.buys ? { buys: true } : {}), ...(p.asks && p.proof.dmarc === "pass" && p.machine === "" ? { asks: p.asks } : {}), ...(called ? { called: true } : {}), ...(how.drill ? { drill: how.drill } : {}), ...(how.must ? { must: how.must } : {}), ...(how.check ? { check: how.check } : {}), ...(how.turn ? { turn: how.turn } : {}) };
      this.insert(n, p, info, { thread, place, mine: 0, read: ask("read") ? 1 : 0, star: ask("star") ? 1 : 0, pin: ask("pin") ? 1 : 0, gone: place === "trash" || place === "spam" ? how.now : null, wroteTo: how.wroteTo, at: how.now, tab: one<{ tab: string }>(this.s, "SELECT tab FROM known WHERE address = ? AND tab != ''", from)?.tab ?? (!p.refs.length && codeIn(p.subject, p.words) ? "main" : tabOf(p)) });
      if (place !== "spam" && place !== "held") this.papers.came(p, how.now); if (p.machine !== "auto" && p.machine !== "bounce") { this.talk.came(thread, how.now); if (place !== "spam" && place !== "held" && !how.mine.includes(from)) this.s.run("DELETE FROM waits WHERE thread = ?", thread); }
      if (how.vows !== false && this.vowsOn() && (place === "inbox" || place === "archive") && p.machine === "" && !p.list && from && !how.mine.includes(from)) this.vow.met({ thread, family: p.family, mine: false, name: p.from.name || from, address: from, words: p.words, files: p.files.some((f) => !f.inline), now: how.now, zone: this.zone() });
      if (place === "inbox" && p.machine === "" && !p.list && from && !how.mine.includes(from)) this.rota.came(thread, p.family, how.now);
      if (how.wroteTo && from && !how.up && place !== "held") this.s.run("INSERT INTO used (address, domain, came, last) VALUES (?, ?, 1, ?) ON CONFLICT (address, domain) DO UPDATE SET came = came + 1, last = excluded.last", plain(how.wroteTo), domainOf(from), how.now);
      for (const d of doings) if (d.do === "label" && one(this.s, "SELECT 1 FROM labels WHERE id = ?", d.label)) this.s.run("INSERT OR IGNORE INTO message_labels (label, message) VALUES (?, ?)", d.label, n);
      if (from) this.s.run("INSERT INTO known (address, name, came, last) VALUES (?, ?, 1, ?) ON CONFLICT (address) DO UPDATE SET came = came + 1, last = excluded.last, name = CASE WHEN excluded.name != '' THEN excluded.name ELSE name END", from, p.from.name, how.now);
      if (how.up) this.join(p.family, how.up, how.now);
      if (place === "inbox" && !p.refs.length && (p.machine !== "" || !k?.went)) { const code = codeIn(p.subject, p.words); if (code) this.s.run("INSERT OR REPLACE INTO codes (n, code, due) VALUES (?, ?, ?)", n, code, how.now + CODE_DAYS * DAY); }
      let jobs = 0;
      if (place !== "spam" && place !== "held" && place !== "door") jobs = this.after(p.family, p, { how, path, doings, from, auto_at: k?.auto_at ?? 0, known: (k?.went ?? 0) > 0, vip: k?.vip === 1 || how.warning === "loud", quiet: !how.warning && (muted && !called || ask("quiet") || place !== "inbox") });
      this.settle([thread]);
      return { fresh: true, place, id: p.family, jobs };
    });
  }
  /** What must happen after an email was let in: copies up the ladder, the one automatic answer, the alert. */
  private after(family: string, p: { machine: string; from: Person; list?: unknown }, x: { how: Arrival; path: string[]; doings: Doing[]; from: string; auto_at: number; known: boolean; vip: boolean; quiet: boolean }): number {
    const { how } = x, before = this.made; let answered = how.answered;
    const a = this.autoReply(), text = x.doings.find((d): d is { do: "answer"; text: string } => d.do === "answer")?.text ?? (a.inside && how.mine.some((m) => domainOf(m) === domainOf(x.from)) ? a.inside : "");
    const due = a.on && (a.from === null || how.now >= a.from) && (a.until === null || how.now < a.until) && (!a.known_only || x.known);
    const talk = one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE id = ?", family)!.thread, auto = due || x.doings.some((d) => d.do === "answer"), theirs = p.machine === "" && !!x.from && !how.mine.includes(x.from), ask = theirs && !answered && !p.list && this.track().on && !how.mine.some((m) => domainOf(m) === domainOf(x.from)) && this.asks.may(talk, x.from, how.now);
    if (theirs) this.asks.alive(talk, how.now);
    if (!answered && (auto || ask) && theirs) {
      answered = true;                                                // also when this sender was answered lately: then nobody further up answers instead
      const now = auto && how.now - x.auto_at >= a.again_days * DAY; if (ask) this.asks.hold(talk, x.from, how.now);
      if (now || ask) this.job("answer", `answer:${family}`, { family, to: x.from, as: how.wroteTo, text, auto: now, ...(ask ? { ask: true } : {}) }, how.now);
      if (now) this.s.run("UPDATE known SET auto_at = ? WHERE address = ?", how.now, x.from);
    }
    for (const s of how.steps) if (s.when === "all" || (s.when === "bills" && how.bill)) this.climb(family, s.to, x.path, how.wroteTo, answered, how.now);
    if (!how.up && !x.quiet) this.watches(family, how.steps, how.bill, how.now);
    for (const d of x.doings) if (d.do === "forward" && !how.drill) this.climb(family, d.to, x.path, how.wroteTo, answered, how.now, how.tight);
    if (this.get("desk", false) && p.machine === "" && x.from && !how.mine.includes(x.from)) this.job("ticket", `ticket:${family}`, { family, to: how.wroteTo }, how.now);
    if (this.get("chat", false) && theirs && !p.list && !how.drill && !this.colleague(x.from, how.mine)) this.job("chat", `chat:${family}`, { family }, how.now);
    if (this.get("flow", false) && theirs && !p.list && !how.drill && !this.colleague(x.from, how.mine)) this.job("came", `came:${family}`, { family, first: !x.known && one<{ came: number }>(this.s, "SELECT came FROM known WHERE address = ?", x.from)?.came === 1 }, how.now);
    this.toRead(family, how.now); if (one(this.s, "SELECT 1 FROM files f JOIN messages m ON m.n = f.message WHERE m.id = ? AND (f.type = 'text/calendar' OR lower(f.name) LIKE '%.ics') LIMIT 1", family)) this.job("invite", `invite:${family}`, { family }, how.now);
    const thread = one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE id = ?", family)!.thread; if (p.machine === "" && !x.quiet) this.handOut(how.now);
    if (!x.quiet || x.vip) { const c = x.vip ? null : this.callers(thread, how.now); this.job("alert", `alert:${family}`, { family, vip: x.vip, ...(c?.people ? { people: c.people, fresh: true } : {}) }, c?.at ?? how.now); }
    return this.made - before;
  }
  private climb(family: string, to: string, path: string[], wroteTo: string, answered: boolean, now: number, tight = false): void { const a = plain(to); if (a) this.job("climb", `climb:${family}:${a}`, { family, to: a, path, wroteTo, answered, ...(tight ? { tight } : {}) }, now); }
  /** For each step with a time limit: when nobody has opened the email by then, the next ones are called. The time runs only while the mailbox is open. A copy that climbed waits for nothing until its mailbox is called itself. */
  private watches(family: string, steps: Step[], bill: boolean, now: number): void { const c = this.rota.clock; for (const s of steps) if (s.within && (s.when !== "bills" || bill)) this.job("unopened", `unopened:${family}:${s.to}`, { family, to: s.to }, c.on ? dueAfter(c, now, s.within, this.zone()) : now + s.within * 60_000); }
  /** Nobody below opened it in time: it lies unread at the top here, somebody is called, and from now on this mailbox has its own time. */
  called(family: string, steps: Step[], now: number): boolean {
    const m = one<{ n: number; thread: number; place: string }>(this.s, "SELECT n, thread, place FROM messages WHERE id = ?", family); if (!m || one(this.s, "SELECT 1 FROM marks WHERE family = ? AND what = 'called' AND mailbox = ?", family, this.id)) return false;
    return this.s.tx(() => {
      if (m.place !== "trash" && m.place !== "spam") this.s.run("UPDATE messages SET place = 'inbox', wake = NULL, read = 0 WHERE n = ?", m.n); this.settle([m.thread]); this.did(family, "called", "", now); this.watches(family, steps, this.message(family)!.info.bill, now);
      const c = this.callers(m.thread, now); this.job("alert", `alert:called:${family}`, { family, vip: true, ...(c.people && c.at === now ? { people: c.people } : {}) }, now); return true;
    });
  }
  /** True when its copy went up this step already. */
  climbed(family: string, to: string): boolean { return !!one(this.s, "SELECT 1 FROM jobs WHERE key = ?", `climb:${family}:${plain(to)}`); }
  /** True when a person did something with it, here or in any mailbox that holds a copy. */
  touched(family: string): boolean { return !!one(this.s, "SELECT 1 FROM marks WHERE family = ? AND what IN ('opened', 'answered', 'closed') LIMIT 1", family) || !!one(this.s, "SELECT 1 FROM messages WHERE id = ? AND (answered = 1 OR closed = 1)", family); }
  /** Where an email stands on the ladder: the mailboxes with a copy, what was done with it, and who is called when. */
  standing(family: string): { kin: string[]; marks: Mark[]; next: { to: string; at: number }[] } { return { kin: this.s.all<{ mailbox: string }>("SELECT mailbox FROM kin WHERE family = ?", family).map((x) => x.mailbox), marks: this.handled(family), next: this.touched(family) ? [] : this.s.all<{ data: string; due: number }>("SELECT data, due FROM jobs WHERE key >= ? AND key < ? AND state = 'open' ORDER BY due", `unopened:${family}:`, `unopened:${family};`).map((r) => ({ to: (JSON.parse(r.data) as { to: string }).to, at: r.due })) }; }
  /** A person sends an email up themselves, for a step that never climbs alone. */
  sendUp(id: string, to: string, now: number): void { const m = this.message(id); need(m, "message_unknown", id); this.s.tx(() => this.climb(id, to, m!.info.path, m!.wrote_to[0] ?? "", true, now)); }

  /** An email a person of this mailbox wrote and sent: it is read, it is theirs, and the people in it are known from now on. */
  keepOwn(p: Parcel, now: number, answers?: { id: string; who: string; /** The inbox of LynkChat knows it already: it was written there. */ told?: boolean }, vows = true): string {
    return this.s.tx(() => {
      if (one(this.s, "SELECT 1 FROM messages WHERE id = ?", p.family)) return p.family;
      const thread = this.findThread(p), n = this.nextNumber(now);
      const info: MessageInfo = { mid: p.mid, refs: p.refs, to: p.to, cc: p.cc, replyTo: p.replyTo, people: p.people, files: p.files, machine: "", list: "", unsubscribe: "", quiet: false, proof: p.proof, problems: [], path: [this.id], up: "", why: "", bill: false, rules: [], ...(p.poll ? { poll: p.poll } : {}), ...(p.full ? { full: p.full } : {}), ...(p.secrecy ? { secrecy: p.secrecy } : {}), ...(p.asks ? { asks: p.asks } : {}) };
      this.insert(n, p, info, { thread, place: "archive", mine: 1, read: 1, star: 0, pin: 0, gone: null, wroteTo: p.from.address, at: now }); this.pays.own(p.words, now); this.toRead(p.family, now);
      if (vows && this.vowsOn() && p.to.length) this.vow.met({ thread, family: p.family, mine: true, name: p.to[0]!.name || p.to[0]!.address, address: plain(p.to[0]!.address), words: p.words, files: p.files.some((f) => !f.inline), now, zone: this.zone() });
      if (this.rota.runs(thread) && [...p.to, ...p.cc].some((x) => one(this.s, "SELECT 1 FROM messages WHERE thread = ? AND mine = 0 AND from_address = ?", thread, plain(x.address)))) this.rota.answered(thread, now);
      const met: string[] = []; for (const x of [...p.to, ...p.cc].slice(0, 200)) { const a = plain(x.address); if (a && !one(this.s, "SELECT 1 FROM known WHERE address = ? AND went > 0", a)) met.push(a); if (a) this.s.run("INSERT INTO known (address, name, went, last) VALUES (?, ?, 1, ?) ON CONFLICT (address) DO UPDATE SET went = went + 1, last = excluded.last, name = CASE WHEN name = '' THEN excluded.name ELSE name END", a, x.name, now); }
      if (answers) { this.did(answers.id, "answered", answers.who, now); this.job("learn", `learn:${answers.id}`, { family: answers.id, as: "good" }, now); if (this.get("desk", false)) this.job("ticket", `ticket:${p.family}`, { family: p.family, to: "", mine: answers.who || "?" }, now); if (this.get("chat", false) && !answers.told) this.job("chat", `chat:${p.family}`, { family: p.family, mine: answers.who }, now); }
      this.settle([thread, ...met.slice(0, 20).flatMap((a) => this.inboxOf(a))]); return p.family;
    });
  }
  // ---- brought from another mail service ----------------------------------------------------------------------------------------------
  /** An email from the old mailbox. It keeps its date and its place, and nothing else happens: no rule, no answer, no alert. The same email twice is one, with the labels of both. */
  bring(p: Parcel, o: Marks & { mine: boolean; move: string; now: number; paper?: OnPaper; /** It arrived at the old place only now: whoever works here hears of it like of any other. */ fresh?: boolean }): "got" | "same" {
    return this.s.tx(() => {
      const before = one<{ n: number; thread: number }>(this.s, "SELECT n, thread FROM messages WHERE id = ?", p.family), tag = (n: number): boolean => { let any = false; for (const way of o.labels) any = this.s.run("INSERT OR IGNORE INTO message_labels (label, message) VALUES (?, ?)", this.labelWay(way), n) > 0 || any; return any; };
      if (before) { if (tag(before.n)) this.settle([before.thread]); if (o.move) this.moves.count(o.move, "same"); return "same"; }
      const at = o.paper ? o.now : Math.min(Math.max(p.date, 0), o.now), thread = this.findThread(p), n = this.nextNumber(at, o.now), from = plain(p.from.address), trash = o.place === "trash" || o.place === "spam", place: Place = trash ? o.place as Place : /* also what somebody wrote to themselves */ o.place === "inbox" ? "inbox" : "archive", mine = o.mine && !trash;
      const info: MessageInfo = { mid: p.mid, refs: p.refs, to: p.to, cc: p.cc, replyTo: p.replyTo, people: p.people, files: p.files, machine: p.machine, list: p.list, unsubscribe: p.unsubscribe, quiet: p.quiet, proof: p.proof, problems: p.problems, path: [this.id], up: "", why: "", bill: false, rules: [], ...(o.move ? { move: o.move } : {}), ...(o.paper ? { paper: o.paper } : {}) };
      this.insert(n, p, info, { thread, place, mine: mine ? 1 : 0, read: o.read || mine ? 1 : 0, star: o.star ? 1 : 0, pin: 0, gone: trash ? o.now : null, wroteTo: "", at, day: o.now, tab: mine ? "main" : one<{ tab: string }>(this.s, "SELECT tab FROM known WHERE address = ? AND tab != ''", from)?.tab ?? tabOf(p) }); tag(n); if (o.move) { this.moves.mark(o.move, n); this.moves.count(o.move, "got"); }
      if (!trash) {
        const met = (a: string, name: string, went: number): void => { if (a.includes("@")) this.s.run("INSERT INTO known (address, name, came, went, last) VALUES (?, ?, ?, ?, ?) ON CONFLICT (address) DO UPDATE SET came = came + excluded.came, went = went + excluded.went, last = max(last, excluded.last), name = CASE WHEN name = '' THEN excluded.name ELSE name END", a, name, went ? 0 : 1, went, at); };
        if (mine) for (const x of [...p.to, ...p.cc].slice(0, 50)) met(plain(x.address), x.name, 1); else met(from, p.from.name, 0); if (!mine && at > o.now - 90 * DAY) this.papers.came(p, at); this.toRead(p.family, o.now);
      }
      this.settle([thread]); if (o.fresh && place === "inbox" && !o.read && !mine) { const c = this.callers(thread, o.now); this.job("alert", `alert:${p.family}`, { family: p.family, vip: false, ...(c?.people ? { people: c.people, fresh: true } : {}) }, c?.at ?? o.now); } return "got";
    });
  }
  byMid(mid: string): { id: string; thread: number } | null { return one<{ id: string; thread: number }>(this.s, "SELECT m.id, m.thread FROM mids x JOIN messages m ON m.thread = x.thread WHERE x.mid = ? AND json_extract(m.info, '$.mid') = ? LIMIT 1", mid, mid) ?? null; }
  /** A label by its way through the folders; what is missing is made. */
  private labelWay(way: string): number { const all = this.labels(); let up: number | null = null; for (const name of way.split("/")) { const n = name.normalize("NFC").trim(), had = all.find((l) => l.parent === up && l.name.toLocaleLowerCase() === n.toLocaleLowerCase()); up = had ? had.id : this.addLabel(n, { parent: up }); } return up!; }
  moveLook(now: number): void { this.moves.look(now); }
  moveStart(kind: Move["kind"], name: string, now: number, all = 0, old: OldHome | null = null): string { return this.moves.start(kind, name, now, all, old); }
  /** The admin moves the whole company in: this mailbox takes over its old one. Told twice, it goes on as it was. */
  moveFirm(address: string, follow: boolean, now: number): void { this.s.tx(() => { const m = this.moves.firm(address); if (m && (m.state === "going" || m.state === "follows")) return; const id = m?.state === "stopped" && this.moves.old(m.id) ? m.id : this.moves.start("firm", address, now, 0, { host: "", user: address, box: "", parts: [], firm: true, follow }); this.moves.set(id, "going", now); this.job("bring", `bring:${id}:${this.moves.round(id)}`, { move: id }, now); }); }
  /** The folders over there, once they are known. */
  moveParts(id: string, old: OldHome, all: number): void { if (this.moves.old(id)) { this.moves.setOld(id, old); this.moves.all(id, all); } }
  moveList(): Move[] { return this.moves.list(); }
  moveOne(id: string): Move { return this.moves.one(id); }
  moveOld(id: string): OldHome | null { return this.moves.old(id); }
  moveNote(id: string, why: string): void { this.moves.note(id, why); }
  moveCount(id: string, how: "same" | "bad", n: number): void { this.moves.count(id, how, n); }
  moveUp(id: string, n: number): void { this.moves.up(id, n); }
  moveSet(id: string, state: MoveState, now: number, why = ""): void { this.moves.set(id, state, now, why); }
  /** Starts, or goes on where it stopped. `parts`: only these folders. */
  moveGo(id: string, now: number, parts?: number[], follow = false): Move { const m = this.moves.one(id), old = this.moves.old(id); need(m.state === "ready" || m.state === "stopped", "move_over"); if (m.kind !== "file") { need(old, "move_over"); if (parts) { old!.parts = old!.parts.filter((_p, n) => parts.includes(n)); need(old!.parts.length, "choose_folder"); } if (m.state === "ready") { if (follow) old!.follow = true; this.moves.setOld(id, old!); this.moves.all(id, old!.parts.reduce((n, p) => n + p.count, 0)); } this.moves.set(id, "going", now); this.job("bring", `bring:${id}:${this.moves.round(id)}`, { move: id }, now); } else this.moves.set(id, "going", now); return this.moves.one(id); }
  /** After one round: how far each folder is, and the next round when something is left. */
  moveOn(id: string, old: OldHome, now: number): void { this.s.tx(() => { if (this.moves.one(id).state !== "going") { if (this.moves.old(id)) this.moves.setOld(id, old); return; } this.moves.note(id, ""); if (old.parts.every((p) => p.over)) { old.parts = old.follow ? old.parts.filter((p) => ["inbox", "archive"].includes(folderMarks(p.way, p.use).place)) : []; if (!old.parts.length) { this.moves.set(id, "done", now); return; } this.moves.set(id, "follows", now); this.moves.setOld(id, { ...old, until: now + FOLLOW }); this.job("bring", `bring:${id}:${this.moves.round(id)}`, { move: id }, now + FOLLOW_EACH); return; } this.moves.setOld(id, old); this.job("bring", `bring:${id}:${this.moves.round(id)}`, { move: id }, now + 1000); }); }
  /** Takes out again what came with this move. It lies in the trash for 30 days, so also this can be taken back. */
  /** The line broke: how far it came is kept. */ moveKept(id: string, old: OldHome): void { if (this.moves.old(id)) this.moves.setOld(id, old); }
  /** A look at the old mailbox for what still arrives there. The next one is planned until the two weeks are over. */
  moveLooked(id: string, old: OldHome, now: number): void { this.s.tx(() => { if (this.moves.one(id).state !== "follows") return; if (now >= (old.until ?? 0)) { this.moves.set(id, "done", now); return; } this.moves.note(id, ""); this.moves.setOld(id, old); this.job("bring", `bring:${id}:${this.moves.round(id)}`, { move: id }, now + FOLLOW_EACH); }); }
  moveBack(id: string, now: number): void { const m = this.moves.one(id); need(m.state !== "ready" && m.state !== "undone", "move_over"); this.s.tx(() => { this.moves.set(id, "undone", now); this.job("unbring", `unbring:${id}:${this.moves.round(id)}`, { move: id }, now); }); }
  moveOut(id: string, now: number): void { this.s.tx(() => { this.past.now(now); const l = this.moves.brought(id), t = new Set<number>(); for (const n of l) { const m = one<{ thread: number; place: Place }>(this.s, "SELECT thread, place FROM messages WHERE n = ?", n); if (m && m.place !== "trash") { this.s.run("UPDATE messages SET place = 'trash', gone_at = ?, wake = NULL WHERE n = ?", now, n); t.add(m.thread); } } this.settle(t); this.moves.unmark(id, l); if (l.length >= 1000) this.job("unbring", `unbring:${id}:${this.moves.round(id)}`, { move: id }, now); }); }
  private insert(n: number, p: Parcel, info: MessageInfo, x: { thread: number; place: Place; mine: number; read: number; star: number; pin: number; gone: number | null; wroteTo: string; at: number; day?: number; tab?: string }): void { this.daily(x.day ?? x.at); this.past.found(p.family);
    const files = p.files.filter((f) => !f.inline || !f.type.startsWith("image/"));
    this.s.run("INSERT INTO messages (n, id, thread, at, date, place, mine, read, star, pin, gone_at, size, files, from_name, from_address, subject, preview, raw, wrote_to, info, tab) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      n, p.family, x.thread, x.at, p.date, x.place, x.mine, x.read, x.star, x.pin, x.gone, p.size, files.length, p.from.name, p.from.address, p.subject, p.preview, p.raw, JSON.stringify(x.wroteTo ? [x.wroteTo] : []), JSON.stringify(info), x.tab ?? "main"); this.sum(1, p.size); this.stretch(n, x.at);
    for (const f of p.files.slice(0, 200)) this.s.run("INSERT OR IGNORE INTO files (message, path, name, type, size) VALUES (?, ?, ?, ?, ?)", n, f.path, f.name, f.type, f.size);
    for (const mid of new Set([p.mid, ...p.refs])) this.s.run("INSERT OR IGNORE INTO mids (mid, thread) VALUES (?, ?)", mid, x.thread);
    const who = [...p.to, ...p.cc].slice(0, 300).map((y) => `${y.name} ${y.address}`).join(" ");
    this.s.run("INSERT INTO words (rowid, subject, sender, people, body, files) VALUES (?, ?, ?, ?, ?, ?)", n, spaced(p.subject), spaced(`${p.from.name} ${p.from.address}`), spaced(who), spaced(p.words), spaced(p.files.map((f) => f.name).join(" ")));
  }
  /** Files with words in them are read a moment later, for the search and for the money guard. */
  private toRead(family: string, now: number): void { if (one(this.s, `SELECT 1 FROM files f JOIN messages m ON m.n = f.message WHERE m.id = ? AND (${READS.map(() => "lower(f.name) LIKE ?").join(" OR ")}) LIMIT 1`, family, ...READS.map((x) => `%.${x}`))) this.job("read", `read:${family}`, { family }, now); }
  /** What the files of an email say. Asked twice, it is kept once. */
  keepInside(family: string, files: { name: string; text: string }[], now: number): void {
    this.s.tx(() => {
      const m = one<{ n: number; mine: number; info: string; from_name: string; from_address: string; place: string }>(this.s, "SELECT n, mine, info, from_name, from_address, place FROM messages WHERE id = ?", family); if (!m) return; this.s.run("DELETE FROM inside WHERE rowid >= ? AND rowid < ?", m.n * 20, m.n * 20 + 20); this.s.run("DELETE FROM inside_text WHERE row >= ? AND row < ?", m.n * 20, m.n * 20 + 20);
      files.slice(0, 20).forEach((f, i) => { if (!f.text.trim()) return; const text = spaced(f.text.slice(0, 200_000)); this.s.run("INSERT INTO inside (rowid, name, body) VALUES (?, ?, ?)", m.n * 20 + i, f.name.slice(0, 300), text); if (this.s.hushed) this.s.run("INSERT INTO inside_text (row, body) VALUES (?, ?)", m.n * 20 + i, text); });
      const text = files.map((f) => f.text).join("\n"); if (m.mine) { this.pays.own(text, now); return; } const asks = paysIn(text); if (!asks.length) return;
      const info = JSON.parse(m.info) as MessageInfo, money = this.pays.came(family, { name: m.from_name, address: m.from_address }, asks, now, info.money, info.near?.by === "look" ? info.near.address : ""); if (money && money !== info.money) this.s.run("UPDATE messages SET info = ? WHERE n = ?", JSON.stringify({ ...info, money }), m.n);
    });
  }
  /** The accounts in an email that a person still has to check before they are shown. */
  /** An answer of the smart help that was made from an email before, or nothing. */
  aid(family: string, what: string): unknown { return this.aids.get(family, what); }
  keepAid(family: string, what: string, thread: number | null, data: unknown, now: number): void { if (this.message(family)) this.aids.put(family, what, thread, data, now); }
  unsure(family: string): PayTo[] { const m = this.message(family)?.info.money; return m?.state === "changed" || m?.state === "bad" ? this.pays.open(family) : []; }
  /** A person checked the account with the sender another way, or found out that it is a trick: then the email goes to spam, and so does every later one with that account. */
  payChecked(family: string, ok: boolean, by: string, now: number): { undo: string } {
    return this.s.tx(() => {
      const m = this.message(family); need(m?.info.money && m.info.money.state !== "first", "message_unknown", family); this.pays.say(family, ok, by, now);
      this.s.run("UPDATE messages SET info = ? WHERE id = ?", JSON.stringify({ ...m!.info, money: { ...m!.info.money!, state: ok ? "sure" : "bad", by, at: now } }), family); return { undo: ok ? "" : this.act({ ids: [family] }, "spam", { now, who: by }).undo };
    });
  }
  /** Emails are numbered by the second they came in, so the newest is always first without sorting. */
  private nextNumber(at: number, now = at): number { this.past.now(now);
    for (let base = Math.floor(at / 1000) * 1000; ; base += 1000) {
      const last = one<{ n: number | null }>(this.s, "SELECT max(n) n FROM (SELECT n FROM messages WHERE n >= ? AND n < ? UNION ALL SELECT n FROM lost WHERE n >= ? AND n < ?)", base, base + 1000, base, base + 1000)!.n;
      if (last === null) return base; if (last < base + 999) return last + 1;
    }
  }

  // ---- conversations -------------------------------------------------------------------------------------------------------------
  /** Does this email answer one that was sent from here? Then its writer is no stranger. */
  private answers(p: Parcel): boolean { return [...pieces(p.refs)].some((r) => one(this.s, `SELECT 1 FROM mids x JOIN messages m ON m.thread = x.thread AND m.mine = 1 WHERE x.mid IN (${marks(r.length)})`, ...r) !== undefined); }
  private findThread(p: Parcel): number {
    const key = subjectKey(p.subject), ids = [p.mid, ...p.refs], found = new Set<number>();
    for (const r of pieces(ids)) for (const t of this.s.all<{ thread: number }>(`SELECT DISTINCT x.thread FROM mids x JOIN threads t ON t.n = x.thread WHERE x.mid IN (${marks(r.length)}) AND t.count < ${THREAD_MAX}`, ...r)) found.add(t.thread);
    if (!found.size && !p.refs.length && RE.test(p.subject) && key) {                  // some programs forget to say what they answer: same subject, same person, two weeks
      const t = one<{ n: number }>(this.s, `SELECT t.n FROM threads t WHERE t.key = ? AND t.at > ? AND t.count < ${THREAD_MAX} AND EXISTS (SELECT 1 FROM messages m WHERE m.thread = t.n AND (m.from_address = ? OR (m.mine = 1 AND instr(m.info, ?) > 0))) ORDER BY t.at DESC LIMIT 1`, key, p.at - 14 * DAY, p.from.address, JSON.stringify(p.from.address));
      if (t) found.add(t.n);
    }
    const all = [...found].sort((a, b) => a - b);
    if (all.length) {
      const keep = all[0]!; if (all.length > 1) this.aids.join(all);
      for (const t of all.slice(1)) {                                 // the email in the middle arrived last and joins the two halves
        this.s.run("UPDATE messages SET thread = ? WHERE thread = ?", keep, t); this.s.run("UPDATE OR IGNORE mids SET thread = ? WHERE thread = ?", keep, t); this.s.run("DELETE FROM mids WHERE thread = ?", t);
        if (one<{ muted: number }>(this.s, "SELECT muted FROM threads WHERE n = ?", t)?.muted) this.s.run("UPDATE threads SET muted = 1 WHERE n = ?", keep);
        this.unlist(t, []); this.s.run("DELETE FROM threads WHERE n = ?", t); this.talk.join(keep, t); this.todo.join(keep, t); this.asks.join(keep, t); this.vow.join(keep, t); this.rota.join(keep, t); this.chats.join(keep, t); this.s.run("UPDATE OR IGNORE waits SET thread = ? WHERE thread = ?", keep, t); this.s.run("DELETE FROM waits WHERE thread = ?", t);
      }
      return keep;
    }
    return one<{ n: number }>(this.s, "INSERT INTO threads (key, at, subject) VALUES (?, ?, ?) RETURNING n", key, p.at, p.subject)!.n;
  }
  private threadOf(n: number): number { return one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE n = ?", n)!.thread; }
  /** Takes a conversation out of all lists. `next`: where it stands unread right after; how many wait unread in each list is kept beside them. */
  private unlist(t: number, next: string[]): void {
    const was = this.s.all<{ place: string }>("SELECT place FROM lists WHERE thread = ? AND unread > 0", t).map((x) => x.place); this.s.run("DELETE FROM lists WHERE thread = ?", t);
    for (const p of was) if (!next.includes(p)) this.s.run("UPDATE news SET c = c - 1 WHERE place = ?", p); for (const p of next) if (!was.includes(p)) this.s.run("INSERT INTO news (place, c) VALUES (?, 1) ON CONFLICT (place) DO UPDATE SET c = c + 1", p);
  }
  /** Works out again in which lists these conversations stand. Lists are read from here, so opening one never counts emails. */
  private settle(threads: Iterable<number>): void {
    for (const t of new Set(threads)) {
      const rows = this.s.all<{ n: number; at: number; place: Place; mine: number; read: number; star: number; pin: number; files: number; from_name: string; from_address: string; subject: string; preview: string; tab: string; buys: number | null }>("SELECT n, at, place, mine, read, star, pin, files, from_name, from_address, subject, preview, tab, json_extract(info, '$.buys') buys FROM messages WHERE thread = ? ORDER BY n", t);
      if (!rows.length) { this.unlist(t, []); this.s.run("DELETE FROM threads WHERE n = ?", t); this.s.run("DELETE FROM mids WHERE thread = ?", t); this.s.run("DELETE FROM waits WHERE thread = ?", t); this.talk.gone(t); this.rota.over(t); continue; }
      if (this.rota.runs(t)) { const last = rows.filter((r) => !r.mine).pop(); if (!last || last.place !== "inbox" && last.place !== "snoozed" || one(this.s, "SELECT 1 FROM messages WHERE n = ? AND closed = 1", last.n)) this.rota.over(t); }
      const tabs = this.tabs(), fresh = rows.filter((r) => r.place === "inbox"), newest = fresh.filter((r) => !r.mine).pop(), own = rows.some((r) => r.mine && r.place === "archive"), tab = own || !newest || !(tabs as string[]).includes(newest.tab) ? "main" : newest.tab, first = fresh.some((r) => !r.mine && this.matters(r.from_address, r.tab));
      const lists = new Map<string, { pin: number; at: number; unread: number }>(), put = (place: string, r: typeof rows[number]): void => { const l = lists.get(place) ?? { pin: 0, at: 0, unread: 0 }; l.at = Math.max(l.at, r.at); l.pin = Math.max(l.pin, r.pin); if (!r.read) l.unread++; lists.set(place, l); };
      const labels = new Map<number, number[]>(); for (const l of this.s.all<{ label: number; message: number }>("SELECT l.label, l.message FROM message_labels l JOIN messages m ON m.n = l.message WHERE m.thread = ?", t)) labels.set(l.message, [...(labels.get(l.message) ?? []), l.label]);
      for (const r of rows) {
        if (!(r.mine && r.place === "archive")) put(r.place, r);
        if (r.place === "inbox") { put(`t:${tab}`, r); if (first) put("first", r); }
        if (r.place === "trash" || r.place === "spam" || r.place === "held" || r.place === "door") continue;
        if (r.mine && r.place !== "drafts" && r.place !== "scheduled") put("sent", r);
        if (r.place !== "drafts" && r.place !== "scheduled") put("all", r);
        if (r.star) put("starred", r); if (r.buys) put("buys", r);
        for (const l of labels.get(r.n) ?? []) put(`l:${l}`, r);
      }
      const waits = one<{ late: number }>(this.s, "SELECT late FROM waits WHERE thread = ?", t); if (waits) put("waits", rows[rows.length - 1]!);
      this.unlist(t, [...lists].filter(([, l]) => l.unread > 0).map(([place]) => place)); for (const [place, l] of lists) this.s.run("INSERT INTO lists (place, thread, pin, at, unread) VALUES (?, ?, ?, ?, ?)", place, t, l.pin, l.at, l.unread);
      const shown = rows.filter((r) => r.place !== "trash" && r.place !== "spam"), use = shown.length ? shown : rows, last = use[use.length - 1]!, people: string[] = [];
      for (const r of use) { const w = r.mine ? "" : r.from_name || r.from_address; const i = people.indexOf(w); if (i >= 0) people.splice(i, 1); people.push(w); }   // "" is me, in the reader's language
      this.s.run("UPDATE threads SET at = ?, count = ?, people = ?, subject = ?, preview = ?, files = ? WHERE n = ?", last.at, rows.length, JSON.stringify(people.slice(-4)), use[0]!.subject, last.preview, use.reduce((x, r) => x + r.files, 0), t);
    }
  }

  // ---- reading -------------------------------------------------------------------------------------------------------------------
  /** One screen of a list: "inbox", "sent", "all", "starred", another place, "l:7" for a label, "t:offers" for a tab, "first" for the people who matter, or "g:ama" for what was given to Ama
   * ("g:" for everything given to anybody). `but` leaves out what stands in another list, and `next` continues. */
  list(place: string, opt: { limit?: number; next?: string; unread?: boolean; but?: string; who?: string } = {}): { rows: ThreadRow[]; next: string } {
    const limit = Math.min(Math.max(1, opt.limit ?? 50), 200), c = opt.next ? opt.next.split("_").map(Number) : null, given = place.startsWith("g:"), person = given ? place.slice(2) : "";
    const more = c && c.length === 3 && c.every(Number.isFinite) ? c : null;
    const from = given ? `(SELECT g.thread, 0 pin, y.at, coalesce((SELECT z.unread FROM lists z WHERE z.place = 'all' AND z.thread = g.thread), 0) unread FROM given g JOIN threads y ON y.n = g.thread WHERE g.state != 'done' ${person ? "AND g.person = ?" : ""})` : place === "out" ? "(SELECT m.thread, 0 pin, max(m.at) at, 0 unread FROM messages m WHERE m.id IN (SELECT family FROM trips WHERE state IN ('going', 'late')) GROUP BY m.thread)" : "lists";
    const rows = this.s.all<Row>(`SELECT l.thread, l.pin, l.at, l.unread, t.count, t.muted, t.people, t.subject, t.preview, t.files, EXISTS (SELECT 1 FROM lists x WHERE x.thread = l.thread AND x.place = 'starred') star, (SELECT m.place FROM messages m WHERE m.thread = l.thread ORDER BY m.place = 'inbox' DESC, m.mine, m.n DESC LIMIT 1) lies, (SELECT json_extract(m.info, '$.secrecy') FROM messages m WHERE m.thread = l.thread ORDER BY m.n DESC LIMIT 1) secrecy FROM ${from} l JOIN threads t ON t.n = l.thread WHERE ${given || place === "out" ? "1" : "l.place = ?"} ${opt.unread ? "AND l.unread > 0" : ""} ${opt.but ? "AND NOT EXISTS (SELECT 1 FROM lists o WHERE o.place = ? AND o.thread = l.thread)" : ""} ${more ? "AND (l.pin, l.at, l.thread) < (?, ?, ?)" : ""} ORDER BY l.pin DESC, l.at DESC, l.thread DESC LIMIT ?`, ...(given ? person ? [person] : [] : place === "out" ? [] : [place]), ...(opt.but ? [opt.but] : []), ...(more ?? []), limit + 1);
    const cut = rows.slice(0, limit), last = cut[cut.length - 1], ts = cut.map((r) => r["thread"] as number), who = this.talk.onThreads(ts), notes = this.talk.counts(ts, opt.who ?? "");
    return { rows: cut.map((r) => ({ thread: r["thread"] as number, at: r["at"] as number, count: r["count"] as number, unread: r["unread"] as number, star: r["star"] === 1, lies: r["lies"] as string, pin: r["pin"] === 1, muted: r["muted"] === 1, files: r["files"] as number, people: JSON.parse(r["people"] as string) as string[], subject: r["subject"] as string, preview: r["preview"] as string, code: one<{ code: string }>(this.s, "SELECT c.code FROM codes c JOIN messages m ON m.n = c.n WHERE m.thread = ? ORDER BY c.n DESC LIMIT 1", r["thread"]!)?.code ?? "", waits: this.waits(r["thread"] as number), ...(r["secrecy"] ? { secrecy: r["secrecy"] as Secrecy } : {}), ticket: this.ticket(r["thread"] as number),
      given: who.get(r["thread"] as number) ?? null, notes: notes.get(r["thread"] as number) ?? 0, labels: this.s.all<{ place: string }>("SELECT place FROM lists WHERE thread = ? AND place >= 'l:' AND place < 'l;'", r["thread"]!).map((x) => Number(x.place.slice(2))) })), next: rows.length > limit && last ? `${last["pin"]}_${last["at"]}_${last["thread"]}` : "" };
  }
  private row = (r: Row): MessageRow => ({ id: r["id"] as string, thread: r["thread"] as number, at: r["at"] as number, date: r["date"] as number, place: r["place"] as Place, mine: r["mine"] === 1, read: r["read"] === 1, star: r["star"] === 1, pin: r["pin"] === 1, answered: r["answered"] === 1, closed: r["closed"] === 1, wake: r["wake"] as number | null,
    size: r["size"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string }, subject: r["subject"] as string, preview: r["preview"] as string, code: one<{ code: string }>(this.s, "SELECT code FROM codes WHERE n = ?", r["n"]!)?.code ?? "", ticket: this.ticket(r["thread"] as number), raw: r["raw"] as string, wrote_to: JSON.parse(r["wrote_to"] as string) as string[], info: JSON.parse(r["info"] as string) as MessageInfo,
    labels: this.s.all<{ label: number }>("SELECT label FROM message_labels WHERE message = ? ORDER BY label", r["n"]!).map((x) => x.label) });
  thread(t: number): MessageRow[] { return this.s.all(`SELECT ${COLS} FROM messages m WHERE m.thread = ? ORDER BY m.n`, t).map(this.row); }
  message(id: string): MessageRow | null { const r = one(this.s, `SELECT ${COLS} FROM messages m WHERE m.id = ?`, id); return r ? this.row(r) : null; }
  /** How many conversations wait unread in each list, and how many emails there are. */
  counts(): { given: { person: string; c: number }[]; unread: Record<string, number>; emails: number; bytes: number } {
    const t = one<{ c: number; b: number }>(this.s, "SELECT emails c, bytes b FROM sums")!;
    return { given: this.s.all<{ person: string; c: number }>("SELECT person, count(*) c FROM given WHERE state = 'open' GROUP BY person").map((r) => ({ ...r })), unread: { ...Object.fromEntries(this.s.all<{ place: string; c: number }>("SELECT place, c FROM news WHERE c > 0").map((r) => [r.place, r.c])), out: one<{ c: number }>(this.s, "SELECT count(DISTINCT family) c FROM trips WHERE state IN ('going', 'late')")!.c }, emails: t.c, bytes: t.b };
  }
  private sum(emails: number, bytes: number): void { this.s.run("UPDATE sums SET emails = emails + ?, bytes = bytes + ?", emails, bytes); }
  private stretch(n: number, at: number): void { this.s.run("INSERT INTO stretches (b, lo, hi) VALUES (?, ?, ?) ON CONFLICT (b) DO UPDATE SET lo = min(lo, excluded.lo), hi = max(hi, excluded.hi)", Math.floor(n / 4096), at, at); }
  search(q: string, opt: { now: number; limit?: number; next?: string; /** Also the words in the files. */ inside?: boolean }): { rows: MessageRow[]; next: string; wrong: string[] } {
    const limit = Math.min(Math.max(1, opt.limit ?? 50), 200), c = compile(q, opt.now, this.zone(), (n) => this.labelNamed(n), opt.inside); if (c.empty) return { rows: [], next: "", wrong: c.wrong };
    const last = c.to === null ? null : one<{ b: number | null }>(this.s, "SELECT max(b) b FROM stretches WHERE lo < ?", c.to)!.b, first = c.from === null ? null : one<{ b: number | null }>(this.s, "SELECT min(b) b FROM stretches WHERE hi >= ?", c.from)!.b; if (c.to !== null && last === null || c.from !== null && first === null) return { rows: [], next: "", wrong: c.wrong };
    const under = Math.min(last === null ? Infinity : (last + 1) * 4096, opt.next ? Number(opt.next) : Infinity), rows = this.s.all(`SELECT ${COLS} FROM messages m WHERE ${c.sql} ${under < Infinity ? "AND m.n < ?" : ""} ${first === null ? "" : "AND m.n >= ?"} ORDER BY m.n DESC LIMIT ?`, ...c.values, ...(under < Infinity ? [under] : []), ...(first === null ? [] : [first * 4096]), limit + 1), cut = rows.slice(0, limit);
    const found = new Map<number, string>(); if (c.files && cut.length) for (const g of pieces(cut.map((r) => r["n"] as number))) for (const r of this.s.all<{ message: number; name: string }>(`SELECT rowid / 20 message, name FROM inside WHERE inside MATCH ? AND rowid / 20 IN (${marks(g.length)})`, c.files, ...g)) if (!found.has(r.message)) found.set(r.message, r.name);
    return { rows: cut.map((r) => { const f = found.get(r["n"] as number); return { ...this.row(r), ...(f ? { file: f } : {}) }; }), next: rows.length > limit ? String(cut[cut.length - 1]!["n"]) : "", wrong: c.wrong };
  }

  /** The emails a question is most likely about, the best first: by their words, their names and the words in their files. What may be a trap, and what isn't sent or was thrown away, never helps to answer. */
  near(match: string, opt: { after?: number; before?: number; limit?: number } = {}): { id: string; thread: number; at: number; mine: boolean; who: string; subject: string; raw: string; code: string; file: string; part: string }[] {
    if (!match) return []; const where = `m.place NOT IN ('spam', 'trash', 'held', 'door', 'drafts', 'scheduled') AND m.at >= ? AND m.at < ?`, span = [opt.after ?? 0, opt.before ?? Number.MAX_SAFE_INTEGER], score = new Map<number, number>(), files = new Map<number, { name: string; row: number }>(), limit = Math.min(opt.limit ?? 12, 40);
    this.s.all<{ n: number }>(`SELECT m.n FROM words JOIN messages m ON m.n = words.rowid WHERE words MATCH ? AND ${where} ORDER BY bm25(words, 5.0, 3.0, 1.0, 1.0, 3.0), m.at DESC LIMIT 60`, match, ...span).forEach((r, i) => score.set(r.n, 1 / (8 + i)));
    this.s.all<{ n: number; row: number; name: string }>(`SELECT m.n, inside.rowid row, inside.name name FROM inside JOIN messages m ON m.n = inside.rowid / 20 WHERE inside MATCH ? AND ${where} ORDER BY bm25(inside), m.at DESC LIMIT 60`, match, ...span).forEach((r, i) => { if (files.has(r.n)) return; files.set(r.n, { name: r.name, row: r.row }); score.set(r.n, (score.get(r.n) ?? 0) + 1 / (8 + i)); });
    const out: ReturnType<Mailbox["near"]> = []; for (const [n] of [...score].sort((a, b) => b[1] - a[1] || b[0] - a[0])) { if (out.length >= limit) break; const r = one(this.s, `SELECT ${COLS} FROM messages m WHERE m.n = ?`, n); if (!r) continue; const m = this.row(r), f = files.get(n); if (this.unsure(m.id).length) continue; out.push({ id: m.id, thread: m.thread, at: m.at, mine: m.mine, who: m.from.name || m.from.address, subject: m.subject, raw: m.raw, code: m.code, file: f?.name ?? "", part: f ? one<{ body: string }>(this.s, this.s.hushed ? "SELECT body FROM inside_text WHERE row = ?" : "SELECT body FROM inside WHERE rowid = ?", f.row)?.body ?? "" : "" }); }
    return out;
  }
  /** The languages the newest emails are written in, so a question in one finds an email in another. */
  tongues(): string[] { const c = new Map<string, number>(); for (const r of this.s.all<{ preview: string }>("SELECT preview FROM messages WHERE mine = 0 AND place NOT IN ('spam', 'trash', 'held', 'door') ORDER BY n DESC LIMIT 60")) { const l = languageOf(r.preview, ""); if (l) c.set(l, (c.get(l) ?? 0) + 1); } return [...c].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([l]) => l); }

  // ---- sorting the inbox ------------------------------------------------------------------------------------------------------------
  /** How the inbox is laid out; empty until the person chose. */
  sorted(): Sorted | "" { return this.get<Sorted | "">("sorted", ""); }
  setSorted(how: Sorted): void { this.set("sorted", how); }
  /** The tabs that are shown. What belongs to a tab that is switched off stands in Main. */
  tabs(): Tab[] { return this.get<Tab[]>("tabs", [...TABS]); }
  setTabs(on: string[]): void { this.s.tx(() => { const next = TABS.filter((t) => t === "main" || on.includes(t)); this.set("tabs", next); this.settle(this.s.all<{ thread: number }>("SELECT DISTINCT thread FROM messages WHERE place = 'inbox' AND tab != 'main' LIMIT 100000").map((r) => r.thread)); }); }
  private inboxOf(address: string): number[] { return this.s.all<{ thread: number }>("SELECT DISTINCT thread FROM messages WHERE from_address = ? AND place = 'inbox' LIMIT 2000", address).map((r) => r.thread); }
  /** From now on, and for what lies here already, this sender's emails stand under that tab. */
  setTab(address: string, tab: string): void { const a = plain(address); need(a && (TABS as readonly string[]).includes(tab), "asked_wrong", "tab"); this.s.tx(() => { this.s.run("INSERT INTO known (address, tab) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET tab = excluded.tab", a, tab); this.s.run("UPDATE messages SET tab = ? WHERE from_address = ? AND place IN ('inbox', 'snoozed', 'archive')", tab, a); this.settle(this.inboxOf(a)); }); }
  /** The person says whose email comes first, or never does; "" leaves it to what they do. */
  setFirst(address: string, first: 1 | 0 | -1): void { const a = plain(address); need(a, "address_wrong", address); this.s.tx(() => { this.s.run("INSERT INTO known (address, first) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET first = excluded.first", a, first); this.settle(this.inboxOf(a)); }); }
  private matters(address: string, tab: string): boolean { const k = one<{ vip: number; went: number; came: number; opened: number; liked: number; first: number }>(this.s, "SELECT vip, went, came, opened, liked, first FROM known WHERE address = ?", address); return !!k && comesFirst({ vip: k.vip === 1, went: k.went, came: k.came, opened: k.opened, liked: k.liked, first: k.first, known: this.folk.has(address) }, tab); }

  // ---- newsletters and clearing out ------------------------------------------------------------------------------------------------
  papersList(): Paper[] { return this.papers.list(); }
  paper(address: string): ReturnType<Papers["one"]> { return this.papers.one(address); }
  /** Our addresses this sender writes to, the latest first. */
  senderWroteTo(address: string): string[] { return [...new Set(this.s.all<{ w: string }>("SELECT wrote_to w FROM messages WHERE from_address = ? AND mine = 0 ORDER BY n DESC LIMIT 5", plain(address)).flatMap((r) => JSON.parse(r.w) as string[]))]; }
  paperStopped(address: string, now: number | null): void { this.papers.stopped(address, now); }
  senders(q = ""): Sender[] { return this.papers.senders(q); }
  /** Clears out one sender. A star or a pin keeps an email here, and it can all be undone. */
  clearOut(address: string, action: "trash" | "archive" | "label", o: { now: number; newest: boolean; label?: number; who?: string }): { count: number; undo: string } { return this.act({ ids: this.papers.left(address, o.newest) }, action, { now: o.now, ...(o.label ? { label: o.label } : {}), ...(o.who ? { who: o.who } : {}) }); }

  // ---- every file in one place ------------------------------------------------------------------------------------------------------
  /** Every file that ever came in or went out, the newest first. */
  allFiles(o: { q?: string; kind?: string; next?: string; limit?: number }): { rows: FileRow[]; next: string } {
    const limit = Math.min(o.limit ?? 60, 200), at = (o.next ?? "").split("|"), words = (o.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6), like = KINDS[o.kind ?? ""];
    const where = ["m.place NOT IN ('trash', 'spam', 'held', 'door', 'drafts', 'scheduled')", "NOT (f.type LIKE 'image/%' AND EXISTS (SELECT 1 FROM json_each(m.info, '$.files') j WHERE json_extract(j.value, '$.path') = f.path AND json_extract(j.value, '$.inline') = 1))", ...words.map(() => this.s.hushed ? "m.n IN (SELECT rowid FROM words WHERE words MATCH ?)" : "(instr(lower(f.name), ?) > 0 OR instr(lower(m.from_name || ' ' || m.from_address || ' ' || m.subject), ?) > 0)"), ...(like ? [`(${like.map(() => "lower(f.name) LIKE ?").join(" OR ")})`] : []), ...(o.next ? ["(m.n, f.path) < (?, ?)"] : [])];
    const rows = this.s.all(`SELECT m.n, m.id, m.thread, m.at, m.from_name, m.from_address, m.subject, f.path, f.name, f.type, f.size FROM messages m JOIN files f ON f.message = m.n WHERE m.files > 0 AND ${where.join(" AND ")} ORDER BY m.n DESC, f.path DESC LIMIT ?`, ...words.flatMap((w) => this.s.hushed ? [this.begins("subject sender files", w)] : [w, w]), ...(like ? like.map((x) => `%.${x}`) : []), ...(o.next ? [Number(at[0]), at.slice(1).join("|")] : []), limit + 1), cut = rows.slice(0, limit), last = cut[cut.length - 1];
    return { rows: cut.map((r) => ({ id: r["id"] as string, thread: r["thread"] as number, path: r["path"] as string, name: r["name"] as string, type: r["type"] as string, size: r["size"] as number, at: r["at"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string }, subject: r["subject"] as string })), next: rows.length > limit && last ? `${last["n"]}|${last["path"]}` : "" };
  }

  // ---- saved searches and one tap steps ------------------------------------------------------------------------------------------------
  searches(): { id: string; name: string; q: string }[] { return this.s.all<{ id: string; name: string; q: string }>("SELECT id, name, q FROM searches ORDER BY at, id").map((r) => ({ ...r })); }
  saveSearch(id: string, name: string, q: string, now: number, max: number | null = null): string {
    const n = name.trim().slice(0, 100); need(n, "name_missing"); const c = compile(q, now, this.zone(), (l) => this.labelNamed(l)); need(!c.empty, "search_empty"); need(!c.wrong.length, "search_wrong", c.wrong[0]); const old = !!id && !!one(this.s, "SELECT 1 FROM searches WHERE id = ?", id);
    need(old || max === null || one<{ n: number }>(this.s, "SELECT count(*) n FROM searches")!.n < max, "searches_full", String(max)); const to = old ? id : randomName(8); this.s.run("INSERT INTO searches (id, name, q, at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, q = excluded.q", to, n, q.trim(), now); return to;
  }
  dropSearch(id: string): void { this.s.run("DELETE FROM searches WHERE id = ?", id); }
  quicks(): Quick[] { return this.s.all("SELECT id, name, data FROM quick ORDER BY at, id").map((r) => ({ id: r["id"] as string, name: r["name"] as string, does: JSON.parse(r["data"] as string) as QuickDo[] })); }
  saveQuick(q: { id?: string; name: string; does: QuickDo[] }, now: number, max: number | null = null): string {
    const n = q.name.trim().slice(0, 60); need(n, "name_missing"); need(Array.isArray(q.does) && q.does.length > 0 && q.does.length <= 8 && q.does.every((d) => QUICK.includes(d?.do)), "step_empty"); for (const d of q.does) if (d.do === "label" || d.do === "unlabel") need(one(this.s, "SELECT 1 FROM labels WHERE id = ?", d.label), "label_unknown", String(d.label)); else if (d.do === "snooze") need(["evening", "tomorrow", "monday"].includes(d.when), "asked_wrong", "when"); else if (d.do === "give") need(typeof d.person === "string" && d.person, "person_unknown");
    const old = !!q.id && !!one(this.s, "SELECT 1 FROM quick WHERE id = ?", q.id); need(old || max === null || one<{ n: number }>(this.s, "SELECT count(*) n FROM quick")!.n < max, "steps_full", String(max));
    const id = old ? q.id! : randomName(8); this.s.run("INSERT INTO quick (id, name, data, at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, data = excluded.data", id, n, JSON.stringify(q.does), now); return id;
  }
  dropQuick(id: string): void { this.s.run("DELETE FROM quick WHERE id = ?", id); }
  /** Does all of it, in order. `until` says when each time of day comes next where the person is. */
  runQuick(id: string, pick: Pick, o: { now: number; who: string; until: Record<string, number>; mine?: string[] }): { count: number; undo: string[] } {
    const q = this.quicks().find((x) => x.id === id); need(q, "step_unknown", id);
    return this.s.tx(() => {
      const ns = this.chosen(pick, o.now, 20_000), ids: string[] = [], threads = new Set<number>(), undo: string[] = []; for (const g of pieces(ns)) for (const r of this.s.all<{ id: string; thread: number }>(`SELECT id, thread FROM messages WHERE n IN (${marks(g.length)})`, ...g)) { ids.push(r.id); threads.add(r.thread); }
      for (const d of q!.does) {
        if (d.do === "give") { for (const t of threads) this.talk.give(t, d.person, o.who, o.now); continue; } if (d.do === "close") { for (const i of ids) if (!this.message(i)!.mine) this.did(i, "closed", o.who, o.now); continue; }
        if ((d.do === "label" || d.do === "unlabel") && !one(this.s, "SELECT 1 FROM labels WHERE id = ?", d.label)) continue;
        const r = this.act({ ids }, d.do, { now: o.now, who: o.who, ...(o.mine ? { mine: o.mine } : {}), ...(d.do === "label" || d.do === "unlabel" ? { label: d.label } : {}), ...(d.do === "snooze" ? { until: o.until[d.when]! } : {}) }); if (r.undo) undo.unshift(r.undo);
      }
      return { count: threads.size, undo };
    });
  }

  // ---- working on it together ----------------------------------------------------------------------------------------------------------
  beside(thread: number, who: string, now: number): Side { return this.talk.side(thread, who, now); }
  addNote(thread: number, who: string, text: string, own: boolean, called: string[], now: number): string { return this.s.tx(() => { const id = this.talk.add(thread, who, text, own, called, now), to = own ? [] : called.filter((p) => p !== who); if (to.length) this.job("alert", `call:${id}`, { family: this.newest(thread), people: to }, now); return id; }); }
  changeNote(id: string, who: string, text: string): void { this.talk.change(id, who, text); }
  dropNote(id: string, who: string): void { this.talk.drop(id, who); }
  /** Someone takes care of these conversations from now on; an empty name gives them back to everybody. */
  give(threads: number[], person: string, by: string, now: number): void { this.s.tx(() => { for (const t of threads.slice(0, 5000)) { this.talk.give(t, person, by, now); if (person && person !== by) this.job("alert", `give:${t}:${person}:${now}`, { family: this.newest(t), people: [person] }, now); } }); }
  // ---- when nobody answers ------------------------------------------------------------------------------------------------------------
  /** What was promised in emails and is still open: by this mailbox, and to it. A promise is only what the words say; a person says that it is kept, or that it was none. */
  vowsOn(): boolean { return this.get("vows", true); }
  setVows(on: boolean): void { this.set("vows", on); if (!on) this.vow.clear(); }
  promises(now: number, thread?: number): (Promised & { subject: string })[] { return (thread === undefined ? this.vow.open(now) : this.vow.of(thread, now)).map((v) => ({ ...v, subject: one<{ subject: string }>(this.s, "SELECT subject FROM threads WHERE n = ?", v.thread)?.subject ?? "" })); }
  promiseSay(id: string, state: Promised["state"], now: number): void { need(this.vow.set(id, state, now), "promise_unknown", id); }
  promiseMove(id: string, day: number | null, now: number): void { need(day === null || day > now - 2 * DAY && day < now + 400 * DAY, "time_past"); need(this.vow.move(id, day, this.zone(), now), "promise_unknown", id); }
  private waits(thread: number): ThreadRow["waits"] { const r = one<{ since: number; due: number; late: number }>(this.s, "SELECT since, due, late FROM waits WHERE thread = ?", thread); return r ? { since: r.since, due: r.due, late: r.late === 1 } : null; }
  /** Comes back to the inbox at that time when nobody has answered by then; null forgets it. An answer from outside ends it by itself, an automatic one doesn't. */
  remind(thread: number, due: number | null, now: number): void {
    this.s.tx(() => { if (due === null) this.s.run("DELETE FROM waits WHERE thread = ?", thread); else { need(due > now && due < now + 400 * DAY, "time_past"); const m = one<{ id: string; at: number }>(this.s, "SELECT id, at FROM messages WHERE thread = ? AND mine = 1 ORDER BY n DESC LIMIT 1", thread) ?? one<{ id: string; at: number }>(this.s, "SELECT id, at FROM messages WHERE thread = ? ORDER BY n DESC LIMIT 1", thread); need(m, "message_unknown", String(thread)); this.s.run("INSERT INTO waits (thread, family, since, due) VALUES (?, ?, ?, ?) ON CONFLICT (thread) DO UPDATE SET family = excluded.family, since = excluded.since, due = excluded.due, late = 0", thread, m!.id, m!.at, due); } this.settle([thread]); });
  }

  // ---- one email to many --------------------------------------------------------------------------------------------------------------
  /** `id` is a draft: it stays beside the list until the last one is made, so its files stay too. */
  massStart(id: string, x: { people: Reader[]; links: string[]; words: { stop: string; why: string }; who: string; mine: string[]; limits: Limited; now: number }): void {
    this.s.tx(() => { const l = this.letter(id); need(l && l.state === "draft", "letter_unknown", id); const e = l!.letter; need(!e.lock, "lock_many"); need(!e.poll, "poll_many"); need(e.subject.trim(), "subject_missing"); need(e.text.trim() || e.html.trim(), "words_missing"); need(x.mine.includes(plain(e.from)), "from_not_yours", e.from); const empty = emptyFor(e, x.people); need(!empty.length, "places_empty", empty[0]?.place); this.many.start(id, { subject: e.subject, words: x.words, people: x.people, links: x.links }, x.who, x.limits, x.now); this.s.run("UPDATE letters SET state = 'many', changed = ? WHERE id = ?", x.now, id); this.job("mass", `mass:${id}:0`, { id, step: 0 }, x.now); });
  }
  /** Somebody stopped or came back: the other services of the business hear of it now. */
  stopsGo(now: number): void { this.job("stops", `stops:${now}:${randomName(6)}`, {}, now); }
  massNext(id: string): Going[] { return this.many.about(id)?.state === "going" ? this.many.waiting(id, AT_ONCE) : []; }
  /** Makes the letters for these people. What the day still allows goes now; the rest waits for tomorrow by itself. */
  massGo(id: string, step: number, l: { go: { n: number; link: string }[]; stopped: number[] }, o: { mine: string[]; free: string[]; now: number }): void {
    this.s.tx(() => {
      const a = this.many.about(id), e = this.letter(id), day = (Math.floor(o.now / DAY) + 1) * DAY; if (!a || a.state !== "going" || !e) return; for (const n of l.stopped) this.many.mark(id, n, "stopped", o.now);
      let room = a.lim.per_day === null ? Infinity : a.lim.per_day - this.many.today(o.now), later = 0; const by = new Map(this.many.waiting(id, AT_ONCE).map((g) => [g.n, g]));
      for (const { n, link } of l.go) {
        const g = by.get(n); if (!g) continue; if (room <= 0) { later = day; break; } const free = o.free.includes(domainOf(g.reader.address)), left = this.left(o.now, a.lim); if (!free && (left.day === 0 || left.month === 0)) { later = day; break; }
        try { const lid = `${id}-${n}`; this.saveLetter(lid, letterFor(e.letter, g.reader, { link, ...a.words }), o.now); this.sendLetter(lid, { now: o.now, who: a.who, mine: o.mine, undo: 0, free: o.free, limits: a.lim, many: true }); this.many.mark(id, n, "sent", o.now); room--; } catch (x) { if (!(x instanceof MailError)) throw x; this.s.run("DELETE FROM letters WHERE id = ? AND state = 'draft'", `${id}-${n}`); this.many.mark(id, n, "wrong", o.now); }
      }
      if (this.many.waiting(id, 1).length) { const at = later || o.now + PACE; this.many.next(id, at); this.job("mass", `mass:${id}:${step + 1}`, { id, step: step + 1 }, at); } else this.massOver(id, "done", o.now);
    });
  }
  private massOver(id: string, how: "done" | "ended", now: number): void { this.many.over(id, how); const l = this.letter(id); if (l?.state === "many") { this.s.run("DELETE FROM letters WHERE id = ?", id); this.letGoFiles(l.letter.files, now); } }
  /** Whoever hasn't got it yet doesn't get it any more. */
  massEnd(id: string, now: number): void { this.s.tx(() => this.massOver(id, "ended", now)); }
  masses(): Mass[] { return this.many.all(); }
  massBehind(link: string): string { return this.many.behind(link); }
  /** Which companies and shops write to an address of this mailbox, by the end of their address: so a person sees who passed it on. */
  usedBy(address: string): { domain: string; came: number; last: number }[] { return this.s.all<{ domain: string; came: number; last: number }>("SELECT domain, came, last FROM used WHERE address = ? ORDER BY last DESC LIMIT 50", plain(address)).map((r) => ({ ...r })); }
  setTask(thread: number, state: TaskState, now: number): void { this.talk.state(thread, state, now); }
  writes(thread: number, who: string, now: number | null): void { this.talk.writes(thread, who, now); }
  leftHere(person: string): void { this.s.tx(() => { this.talk.left(person); this.rota.left(person); }); }
  private newest(thread: number): string { return one<{ id: string }>(this.s, "SELECT id FROM messages WHERE thread = ? ORDER BY n DESC LIMIT 1", thread)?.id ?? ""; }

  // ---- acting --------------------------------------------------------------------------------------------------------------------
  private chosen(p: Pick, now: number, max: number): number[] {
    const out = new Set<number>();
    for (const ids of pieces(p.ids ?? [])) for (const r of this.s.all<{ n: number }>(`SELECT n FROM messages WHERE id IN (${marks(ids.length)})`, ...ids)) out.add(r.n);
    for (const ts of pieces(p.threads ?? [])) for (const r of this.s.all<{ n: number }>(`SELECT n FROM messages WHERE thread IN (${marks(ts.length)})`, ...ts)) out.add(r.n);
    if (p.search !== undefined) { const c = compile(p.search, now, this.zone(), (n) => this.labelNamed(n), p.inside); need(!c.empty, "search_empty"); need(!c.wrong.length, "search_wrong", c.wrong[0]); for (const r of this.s.all<{ n: number }>(`SELECT m.n FROM messages m WHERE ${c.sql} ORDER BY m.n DESC LIMIT ?`, ...c.values, max)) out.add(r.n); }
    return [...out];
  }
  /** One action on emails, conversations, or everything a search finds. The answer holds a name that undoes it for half an hour. */
  act(pick: Pick, action: Action, opt: { now: number; who?: string; until?: number; label?: number; steps?: Step[]; mine?: string[] }): { count: number; undo: string; /** Practice scams among them that were called spam. */ drills?: string[] } {
    const now = opt.now; this.past.now(now);
    if (action === "snooze") need(opt.until !== undefined && opt.until > now, "time_past");
    if (action === "label" || action === "unlabel") need(one(this.s, "SELECT 1 FROM labels WHERE id = ?", opt.label ?? -1), "label_unknown", String(opt.label));
    return this.s.tx(() => {
      const ns = this.chosen(pick, now, 20_000), threads = new Set<number>(), was: Value[][] = [], tags: number[] = []; let count = 0; const drills = action === "spam" ? [...pieces(ns)].flatMap((g) => this.s.all<{ d: string }>(`SELECT json_extract(info, '$.drill') d FROM messages WHERE n IN (${marks(g.length)}) AND json_extract(info, '$.drill') IS NOT NULL`, ...g).map((r) => r.d)) : [];
      for (const group of pieces(ns)) for (const r of this.s.all<{ n: number; id: string; thread: number; place: Place; mine: number; read: number; star: number; pin: number; wake: number | null; gone_at: number | null; from_address: string }>(`SELECT n, id, thread, place, mine, read, star, pin, wake, gone_at, from_address FROM messages WHERE n IN (${marks(group.length)})`, ...group)) {
        const old: Value[] = [r.n, r.place, r.read, r.star, r.pin, r.wake, r.gone_at], away = r.place === "trash" || r.place === "spam" || r.place === "held" || r.place === "door", n = r.n;
        const put = (sql: string, ...v: Value[]): void => { if (this.s.run(`UPDATE messages SET ${sql} WHERE n = ?`, ...v, n)) { was.push(old); threads.add(r.thread); count++; } };
        switch (action) {
          case "read": if (!r.read) { put("read = 1"); this.s.run("UPDATE known SET opened = opened + 1 WHERE address = ?", r.from_address); if (opt.who) this.did(r.id, "opened", opt.who, now, true); } break;
          case "unread": if (r.read) put("read = 0"); break;
          case "star": if (!r.star) { put("star = 1"); this.s.run("UPDATE known SET liked = liked + 1 WHERE address = ?", r.from_address); } break;
          case "unstar": if (r.star) { put("star = 0"); this.s.run("UPDATE known SET liked = max(0, liked - 1) WHERE address = ?", r.from_address); } break;
          case "pin": if (!r.pin) put("pin = 1"); break;
          case "unpin": if (r.pin) put("pin = 0"); break;
          case "archive": if (r.place === "inbox" || r.place === "snoozed") put("place = 'archive', wake = NULL"); break;
          case "inbox": case "not_spam":
            if (action === "not_spam" && r.place !== "spam" && r.place !== "held" && r.place !== "door") break;
            if (r.place !== "inbox" && r.place !== "drafts" && r.place !== "scheduled") {
              const waited = r.place === "spam" || r.place === "held" || r.place === "door";
              put(`place = ?, wake = NULL, gone_at = NULL`, r.mine && r.place === "trash" ? "archive" : "inbox");
              if (waited) { if (r.place !== "held") this.person(r.from_address, "in"); if (r.place === "spam") this.job("learn", `learn:${r.id}:${now}`, { family: r.id, as: "good" }, now); this.release(r.id, opt.steps ?? [], opt.mine ?? [], now); }
            } break;
          case "trash": if (r.place !== "trash") put("place = 'trash', wake = NULL, gone_at = ?", now); break;
          case "spam": if (r.place !== "spam" && !r.mine) { put("place = 'spam', wake = NULL, gone_at = ?", now); this.job("learn", `learn:${r.id}:${now}`, { family: r.id, as: "bad" }, now); } break;
          case "snooze": if (!away && r.place !== "drafts" && r.place !== "scheduled") put("place = 'snoozed', wake = ?", opt.until!); break;
          case "label": if (this.s.run("INSERT OR IGNORE INTO message_labels (label, message) VALUES (?, ?)", opt.label!, n)) { tags.push(n); threads.add(r.thread); count++; } break;
          case "unlabel": if (this.s.run("DELETE FROM message_labels WHERE label = ? AND message = ?", opt.label!, n)) { tags.push(n); threads.add(r.thread); count++; } break;
          case "mute": case "unmute": { const to = action === "mute" ? 1 : 0; if (this.s.run("UPDATE threads SET muted = ? WHERE n = ? AND muted != ?", to, r.thread, to)) count++; if (to && r.place === "inbox") put("place = 'archive'"); break; }
          case "delete": if (away) { this.forget(n, now); threads.add(r.thread); count++; } break;                  // only from the trash and what never came in; this has no undo
        }
      }
      if (action === "archive" || action === "trash" || action === "spam") for (const t of threads) this.s.run("DELETE FROM waits WHERE thread = ? AND late = 1", t);
      this.settle(threads);
      if (!count || action === "delete") return { count, undo: "" };
      const token = randomName(8); let part = 0;
      const keep = (x: unknown): void => { this.s.run("INSERT INTO undo (token, part, at, data) VALUES (?, ?, ?, ?)", token, part++, now, JSON.stringify(x)); };
      for (let i = 0; i < was.length; i += 5000) keep({ was: was.slice(i, i + 5000) });
      for (let i = 0; i < tags.length; i += 5000) keep({ tags: tags.slice(i, i + 5000), label: opt.label, put: action === "unlabel" });
      if (action === "mute" || action === "unmute") keep({ threads: [...threads], muted: action === "mute" ? 0 : 1 });
      return { count, undo: token, ...(drills.length ? { drills } : {}) };
    });
  }
  undo(token: string, now: number): number {
    return this.s.tx(() => { this.past.now(now);
      const rows = this.s.all<{ at: number; data: string }>("SELECT at, data FROM undo WHERE token = ? ORDER BY part", token); need(rows.length && now - rows[0]!.at <= UNDO_MS, "undo_late");
      const threads = new Set<number>(); let count = 0; const back: { n: number }[] = [];
      for (const r of rows) {
        const d = JSON.parse(r.data) as { was?: Value[][]; tags?: number[]; label?: number; put?: boolean; threads?: number[]; muted?: number };
        for (const w of d.was ?? []) if (w[1] !== "spam" && one<{ place: string }>(this.s, "SELECT place FROM messages WHERE n = ?", w[0]!)?.place === "spam") back.push({ n: w[0] as number });
        for (const w of d.was ?? []) if (this.s.run("UPDATE messages SET place = ?, read = ?, star = ?, pin = ?, wake = ?, gone_at = ? WHERE n = ?", ...w.slice(1), w[0]!)) { count++; threads.add(this.threadOf(w[0] as number)); }
        for (const n of d.tags ?? []) { if (!one(this.s, "SELECT 1 FROM messages WHERE n = ?", n)) continue; count++; threads.add(this.threadOf(n)); if (d.put) this.s.run("INSERT OR IGNORE INTO message_labels (label, message) VALUES (?, ?)", d.label!, n); else this.s.run("DELETE FROM message_labels WHERE label = ? AND message = ?", d.label!, n); }
        for (const t of d.threads ?? []) this.s.run("UPDATE threads SET muted = ? WHERE n = ?", d.muted!, t);
      }
      this.s.run("DELETE FROM undo WHERE token = ?", token); this.lesson(back, "none", now); this.settle(threads); return count;
    });
  }
  /** An email a person let in from the holding area, the spam list or the door goes on as if it had just arrived. */
  private release(id: string, steps: Step[], mine: string[], now: number): void {
    const m = this.message(id)!; if (m.info.up) return;
    const from = plain(m.from.address), k = one<{ vip: number; auto_at: number; went: number }>(this.s, "SELECT vip, auto_at, went FROM known WHERE address = ?", from);
    this.after(id, { machine: m.info.machine, from: m.from }, { how: { wroteTo: m.wrote_to[0] ?? "", steps, path: [], up: "", answered: false, bill: m.info.bill, mine, now }, path: m.info.path, doings: [], from, auto_at: k?.auto_at ?? 0, known: (k?.went ?? 0) > 0, vip: k?.vip === 1, quiet: true });
  }
  /** `never`: it must not come back by any way. */
  private forget(n: number, now: number, never = false): void { this.past.now(now); const kept = this.past.lose(n, never);
    const r = one<{ raw: string; id: string; thread: number; size: number }>(this.s, "SELECT raw, id, thread, size FROM messages WHERE n = ?", n); if (!r) return;
    for (const t of ["message_labels", "files"]) this.s.run(`DELETE FROM ${t} WHERE message = ?`, n);
    this.pays.gone(r.id); this.vow.gone(r.id); this.aids.gone(r.id, r.thread); this.s.run("DELETE FROM messages WHERE n = ?", n); this.sum(-1, -r.size);
    this.s.run("DELETE FROM kin WHERE family = ?", r.id); this.s.run("DELETE FROM nods WHERE family = ?", r.id); this.s.run("DELETE FROM marks WHERE family = ?", r.id);
    if (!kept && !one(this.s, "SELECT 1 FROM messages WHERE raw = ? LIMIT 1", r.raw)) this.job("drop", `drop:${r.raw}`, { raw: r.raw }, now);
  }

  // ---- labels, rules, people -------------------------------------------------------------------------------------------------------
  addLabel(name: string, opt: { parent?: number | null; colour?: string } = {}): number {
    const n = name.normalize("NFC").replace(/\s+/g, " ").trim(), parent = opt.parent ?? null; need(n && n.length <= 100 && !n.includes("/"), "label_wrong", name);
    if (parent !== null) need(one(this.s, "SELECT 1 FROM labels WHERE id = ?", parent), "label_unknown", String(parent));
    need(!this.labels().some((l) => l.parent === parent && l.name.toLocaleLowerCase() === n.toLocaleLowerCase()), "label_taken", n);
    return one<{ id: number }>(this.s, "INSERT INTO labels (id, name, parent, colour) VALUES (?, ?, ?, ?) RETURNING id", this.past.topName() + 1, n, parent, opt.colour ?? "")!.id;
  }
  changeLabel(id: number, to: { name?: string; parent?: number | null; colour?: string }): void {
    const all = this.labels(), l = all.find((x) => x.id === id); need(l, "label_unknown", String(id));
    const parent = to.parent === undefined ? l!.parent : to.parent;
    for (let p = parent, i = 0; p !== null && i < 100; i++) { need(p !== id, "label_circle"); p = all.find((x) => x.id === p)?.parent ?? null; }
    this.s.run("UPDATE labels SET name = ?, parent = ?, colour = ? WHERE id = ?", to.name?.trim() || l!.name, parent, to.colour ?? l!.colour, id);
  }
  dropLabel(id: number, now: number): void { this.s.tx(() => { this.past.now(now); const l = this.labels().find((x) => x.id === id); need(l, "label_unknown", String(id)); this.s.run("UPDATE labels SET parent = ? WHERE parent = ?", l!.parent, id); this.s.run("DELETE FROM message_labels WHERE label = ?", id); this.s.run("DELETE FROM lists WHERE place = ?", `l:${id}`); this.s.run("DELETE FROM news WHERE place = ?", `l:${id}`); this.s.run("DELETE FROM labels WHERE id = ?", id); }); }
  labels(): Label[] { return this.s.all<Row>("SELECT id, name, parent, colour FROM labels ORDER BY id").map((r) => ({ ...r }) as unknown as Label); }
  /** A label by its name, or by its way through the folders: clients/orders. */
  labelNamed(name: string): number | null {
    const all = this.labels(), way = (l: Label): string => { const up = l.parent === null ? undefined : all.find((x) => x.id === l.parent); return (up ? way(up) + "/" : "") + l.name.toLocaleLowerCase(); }, q = name.toLocaleLowerCase().trim();
    return (all.find((l) => way(l) === q) ?? all.find((l) => l.name.toLocaleLowerCase() === q) ?? all.find((l) => l.name.toLocaleLowerCase().replace(/\s+/g, "-") === q))?.id ?? null;
  }
  rules(): Rule[] { return this.s.all<{ id: number; data: string }>("SELECT id, data FROM rules ORDER BY sort, id").map((r) => ({ ...(JSON.parse(r.data) as Omit<Rule, "id">), id: r.id })); }
  addRule(r: NewRule, max: number | null = null): number {
    need(max === null || this.rules().length < max, "rules_full", String(max)); return one<{ id: number }>(this.s, "INSERT INTO rules (sort, data) VALUES ((SELECT coalesce(max(sort), 0) + 1 FROM rules), ?) RETURNING id", this.ruleData(r))!.id;
  }
  /** The same rule in new words; it keeps its place among the others. */
  changeRule(id: number, r: NewRule): void { need(one(this.s, "SELECT 1 FROM rules WHERE id = ?", id), "rule_unknown", String(id)); this.s.run("UPDATE rules SET data = ? WHERE id = ?", this.ruleData(r), id); }
  private ruleData(r: NewRule): string {
    need(Array.isArray(r.when) && Array.isArray(r.then), "rule_empty"); need(r.when.length && r.then.length && r.when.length <= 50 && r.then.length <= 20, "rule_empty");
    for (const c of r.when) need(FIELDS.includes(c?.field) && (c.value === undefined ? c.field === "has_file" || c.field === "machine" : typeof c.value === "string" && c.value.length <= 1000), "asked_wrong", "when"); for (const d of r.then) need(DOINGS.includes(d?.do) && (d.do !== "answer" || typeof d.text === "string") && (d.do !== "forward" || typeof d.to === "string"), "asked_wrong", "then");   // a rule that makes no sense would stop every email that comes in
    for (const d of r.then) { if (d.do === "label") need(one(this.s, "SELECT 1 FROM labels WHERE id = ?", d.label), "label_unknown"); if (d.do === "forward") need(plain(d.to), "address_wrong", d.to); }
    return JSON.stringify({ name: r.name, when: r.when, then: r.then, all: r.all ?? true, stop: r.stop ?? false, on: r.on ?? true });
  }
  dropRule(id: number): void { this.s.run("DELETE FROM rules WHERE id = ?", id); }
  person(address: string, state: "in" | "blocked" | ""): void { const a = plain(address); if (a) this.s.run("INSERT INTO known (address, state) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET state = excluded.state", a, state); }
  /** The people someone marked: important, blocked or let in, newest names first by address. */
  marked(): { address: string; name: string; vip: boolean; blocked: boolean }[] { return this.s.all("SELECT address, name, vip, state FROM known WHERE vip = 1 OR state = 'blocked' ORDER BY address LIMIT 2000").map((r) => ({ address: r["address"] as string, name: r["name"] as string, vip: r["vip"] === 1, blocked: r["state"] === "blocked" })); }
  /** Emails with a sign-in code go to Trash by themselves a day later, unless the person switched it off or kept the email. */
  clearsCodes(): boolean { return this.get("codes", true); }
  setCodes(on: boolean): void { this.set("codes", on); }
  // ---- the person's own copy
  copyParts(): CopyPart[] { return this.cuts().map(({ first: _f, last: _l, ...p }) => p); }
  private cuts(): ReturnType<typeof cutParts> { return cutParts(this.s.all<{ n: number; size: number; at: number }>("SELECT n, size, date at FROM messages WHERE place != 'held' ORDER BY n")); }
  copyPart(part: number): { id: string; raw: string; date: number; subject: string; from: string; to: string; place: string; labels: string; mine: boolean; read: boolean; star: boolean }[] { const c = this.cuts()[part - 1]; need(c, "part_unknown", String(part)); const l = new Map(this.labels().map((x) => [x.id, x.name])); return this.s.all(`SELECT ${COLS} FROM messages m WHERE m.n >= ? AND m.n <= ? AND m.place != 'held' ORDER BY m.n`, c!.first, c!.last).map(this.row).map((m) => ({ id: m.id, raw: m.raw, date: m.date, subject: m.subject, from: showPerson(m.from), to: m.info.to.map(showPerson).join(", "), place: m.place, labels: m.labels.map((x) => l.get(x) ?? "").filter(Boolean).join(", "), mine: m.mine, read: m.read, star: m.star })); }
  /** One person may fetch the copy for a day, with a ticket that only they were given. */
  allowCopy(who: string, ticket: string, until: number): void { this.set("copy", { who, ticket, until }); }
  mayCopy(who: string, ticket: string, now: number): boolean { const c = this.get<{ who: string; ticket: string; until: number } | null>("copy", null); return !!c && c.who === who && c.ticket === ticket && c.until > now; }
  asksFirst(): boolean { return this.get("door", false); }
  setVip(address: string, on: boolean, max: number | null = null): void { const a = plain(address); need(a, "address_wrong", address); need(!on || max === null || one<{ n: number }>(this.s, "SELECT count(*) n FROM known WHERE vip = 1 AND address != ?", a)!.n < max, "vips_full", String(max)); this.s.run("INSERT INTO known (address, vip) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET vip = excluded.vip", a, on ? 1 : 0); }
  known(address: string): { came: number; went: number; vip: boolean; state: string; name: string } | null { const r = one(this.s, "SELECT * FROM known WHERE address = ?", plain(address)); return r ? { came: r["came"] as number, went: r["went"] as number, vip: r["vip"] === 1, state: r["state"] as string, name: r["name"] as string } : null; }

  // ---- who handled it ------------------------------------------------------------------------------------------------------------
  /** Notes what a person did with an email here, and tells the mailboxes that hold the other copies. */
  private did(id: string, what: What, who: string, now: number, once = false): void {
    if (once && one(this.s, "SELECT 1 FROM marks WHERE family = ? AND what = ? AND who = ?", id, what, who)) return;
    this.takeMark({ event: `${this.id}:${now}:${what}:${id}:${who}`, family: id, at: now, who, mailbox: this.id, what }, "", now);
  }
  handle(id: string, what: "closed" | "reopened" | "answered", who: string, now: number): void { need(this.message(id), "message_unknown", id); this.s.tx(() => this.did(id, what, who, now)); }
  /** Takes a note from this mailbox or a neighbour, once, and passes it on to the others. */
  takeMark(m: Mark, from: string, now: number): boolean {
    return this.s.tx(() => {
      if (!this.s.run("INSERT OR IGNORE INTO marks (event, family, at, who, mailbox, what) VALUES (?, ?, ?, ?, ?, ?)", m.event, m.family, m.at, m.who, m.mailbox, m.what)) return false;
      const last = one<{ what: What }>(this.s, "SELECT what FROM marks WHERE family = ? AND what IN ('closed','reopened') ORDER BY at DESC, event DESC LIMIT 1", m.family)?.what;
      this.s.run("UPDATE messages SET answered = CASE WHEN ? THEN 1 ELSE answered END, closed = ? WHERE id = ?", m.what === "answered" ? 1 : 0, last === "closed" ? 1 : 0, m.family);
      for (const k of this.s.all<{ mailbox: string }>("SELECT mailbox FROM kin WHERE family = ? AND mailbox != ?", m.family, from)) this.tell(m, k.mailbox, now);
      return true;
    });
  }
  /** Another mailbox holds the same email: it hears what was done with it so far, and from now on. */
  private join(family: string, mailbox: string, now: number): void { if (mailbox !== this.id && this.s.run("INSERT OR IGNORE INTO kin (family, mailbox) VALUES (?, ?)", family, mailbox)) for (const m of this.handled(family)) if (m.mailbox !== mailbox) this.tell(m, mailbox, now); }
  private tell(m: Mark, to: string, now: number): void { this.job("mark", `mark:${m.event}:${to}`, { mark: m, to }, now); }
  handled(id: string): Mark[] { return this.s.all<Row>("SELECT event, family, at, who, mailbox, what FROM marks WHERE family = ? ORDER BY at, event", id).map((r) => ({ ...r }) as unknown as Mark); }

  // ---- writing and sending ---------------------------------------------------------------------------------------------------------
  private letterRow = (r: Row): LetterRow => ({ id: r["id"] as string, state: r["state"] as LetterState, version: r["version"] as number, made: r["made"] as number, changed: r["changed"] as number, due: r["due"] as number | null, later: r["later"] === 1, letter: JSON.parse(r["data"] as string) as Letter });
  letter(id: string): LetterRow | null { const r = one(this.s, "SELECT * FROM letters WHERE id = ?", id); return r ? this.letterRow(r) : null; }
  /** The drafts, the emails that wait for their time, or the ones on their way out. */
  letters(state: LetterState, limit = 100): LetterRow[] { return this.s.all(`SELECT * FROM letters WHERE state ${state === "waiting" ? "IN ('asking', ?)" : "= ?"} ORDER BY ${state === "waiting" ? "due" : "changed DESC"}, id LIMIT ?`, state, Math.min(limit, 500)).map(this.letterRow); }
  /** Saves what a person is writing. `version` is the one they started from: when another device saved a newer one meanwhile, nothing is
   * written over it, and what was typed here becomes a draft of its own. */
  /** `copy` is the name for a draft of its own, chosen by the device: asked a second time because an answer got lost, it is the same draft and never one more. `sent` says that the email had gone out from another device. */
  saveLetter(id: string, l: Partial<Letter>, now: number, version = 0, copy = ""): { id: string; version: number; split: boolean; sent?: boolean } {
    return this.s.tx(() => {
      let old = id ? this.letter(id) : null, split = false; const sent = !!id && (old ? old.state !== "draft" : !!one(this.s, "SELECT 1 FROM gone WHERE letter = ?", id));
      if (sent) { need(copy || version > 0 && version !== old?.version, "letter_on_its_way", id); return { ...this.saveLetter(copy, { ...(old ? this.fresh(old.letter) : {}), ...l, apart: id }, now, copy ? this.letter(copy)?.version ?? 0 : 0), split: true, sent }; } if (old && this.joint.has(id)) { const { html: _h, text: _t, subject: _s, to: _o, cc: _c, bcc: _b, ...rest } = l; l = rest; version = old.version; }   // what several people write together is saved by the way of withTake alone
      if (copy) { if (old?.letter.hand === copy) version = old.version; l = { ...l, hand: copy }; }
      if (old && version !== old.version) { split = true; l = { ...l, apart: id }; id = copy; const own = copy ? this.letter(copy) : null; if (own?.state === "draft") { old = own; version = own.version; } else { l = { ...this.fresh(old.letter), ...l }; old = null; if (own) id = ""; } }
      const next: Letter = { ...noLetter(), ...(old?.letter ?? {}), ...l }; if (next.answers && !next.refs.length) { const m = this.message(next.answers); if (m) next.refs = [...m.info.refs, m.info.mid].filter((x) => x && !x.endsWith("@none")).slice(-20); } need(utf8(JSON.stringify(next)).length < 1_900_000, "letter_too_long"); const dropped = old ? old.letter.files.filter((f) => !next.files.some((g) => g.key === f.key)) : [];
      if (!id) { id = randomName(12); this.s.run("INSERT INTO letters (id, state, version, made, changed, data) VALUES (?, 'draft', 1, ?, ?, ?)", id, now, now, JSON.stringify(next)); return { id, version: 1, split }; }
      if (!old) { this.s.run("INSERT INTO letters (id, state, version, made, changed, data) VALUES (?, 'draft', 1, ?, ?, ?)", id, now, now, JSON.stringify(next)); return { id, version: 1, split }; }
      this.s.run("UPDATE letters SET version = version + 1, changed = ?, data = ? WHERE id = ?", now, JSON.stringify(next), id); this.letGoFiles(dropped, now); return { id, version: old.version + 1, split };
    });
  }
  /** Without what only the engine writes about one sending. */
  private fresh(l: Letter): Letter { const { counted: _c, sent: _s, check: _k, asks: _a, passed: _p, back: _b, waits: _w, leak: _l, hand: _h, ...rest } = l; return rest; }
  /** The same draft, written on two devices, went out from the other one already. */
  wentApart(id: string, l: { apart?: string }): boolean { return !!one(this.s, "SELECT 1 FROM gone WHERE apart = ? OR letter = ? OR apart = ?", id, l.apart ?? "", l.apart ?? id); }
  /** A draft an automation made: once, also when a person sent it or threw it away since. */
  prepared(id: string, l: Letter, now: number): boolean { return this.s.tx(() => { const had = this.get<string[]>("flowed", []); if (had.includes(id)) return false; this.set("flowed", [...had, id].slice(-5000)); this.saveLetter(id, l, now); return true; }); }
  dropLetter(id: string, now: number): void { this.s.tx(() => { const l = this.letter(id); if (!l) return; need(l.state === "draft", "letter_on_its_way", id); if (this.joint.has(id)) this.joint.end(id, "dropped", "", now); this.s.run("DELETE FROM letters WHERE id = ?", id); this.letGoFiles(l.letter.files, now); }); }
  /** A file goes when no draft uses it any more. */
  private letGoFiles(files: LetterFile[], now: number): void { const all = this.s.hushed && files.length ? this.s.all<{ data: string }>("SELECT data FROM letters") : null; for (const f of files) if (all ? !all.some((l) => l.data.includes(JSON.stringify(f.key))) : !one(this.s, "SELECT 1 FROM letters WHERE instr(data, ?) > 0", JSON.stringify(f.key))) this.job("files", `files:${f.key}:${now}`, { key: f.key }, now); }
  /** How many more people this mailbox may write to today and this month. Null means no limit. */
  left(now: number, lim: SendLimits): { day: number | null; month: number | null } {
    const d = Math.floor(now / DAY), sum = (from: number): number => one<{ n: number | null }>(this.s, "SELECT sum(n) n FROM went WHERE day >= ? AND day <= ?", from, d)!.n ?? 0;
    return { day: lim.day === null ? null : Math.max(0, lim.day - sum(d)), month: lim.month === null ? null : Math.max(0, lim.month - sum(d - 29)) };
  }
  /** Sends a draft: after a short time in which it can be called back, or at the time the person chose. `free` are the domains of the
   * company itself, which cost nothing. Asked twice, it is sent once. */
  sendLetter(id: string, how: { now: number; who: string; mine: string[]; undo?: number; at?: number; free?: string[]; limits?: SendLimits; /** One of many: its name is made by us, and no device can have it open. */ many?: boolean; /** Somebody looks at it first: they are asked now, not at the hour it leaves. */ check?: boolean; /** One answer for each email: a second one by somebody else stays here, unless they were told and want it. */ once?: boolean }): { id: string; due: number } {
    return this.s.tx(() => {
      const l = this.letter(id); need(l, "letter_unknown", id); if (l!.state !== "draft") return { id, due: l!.due ?? how.now }; need(!how.once || !this.wentApart(id, l!.letter), "letter_went"); const other = this.doubled(l!.letter, how.who); if (how.once && other) need(false, other.did === "answered" ? "answered_meanwhile" : "given_to_other", other.who); const to = l!.letter.answers ? this.message(l!.letter.answers) : null;
      const { now } = how, letter = l!.letter, at = how.at ?? 0; if (how.at !== undefined) need(at > now && at < now + 400 * DAY, "time_past"); checkLetter(letter, how.mine); need(letter.lock?.how !== "password" || letter.lock.pass, "lock_password_missing"); if (letter.poll) { need(!letter.lock, "poll_locked"); pollReady(letter.poll, addressesIn(letter).length); }
      const first = now + Math.min(60, Math.max(0, how.undo ?? 10)) * 1000, due = Math.max(at, first), out = addressesIn(letter).filter((a) => !(how.free ?? []).includes(a.slice(a.lastIndexOf("@") + 1))).length;
      if (out && how.limits) { const left = this.left(now, how.limits); need(left.day === null || left.day >= out, "day_full", String(left.day)); need(left.month === null || left.month >= out, "month_full", String(left.month)); }
      if (out) this.s.run("INSERT INTO went (day, n) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = n + excluded.n", Math.floor(now / DAY), out);
      this.s.run("UPDATE letters SET state = 'waiting', due = ?, later = ?, who = ?, changed = ?, data = ? WHERE id = ?", due, how.at === undefined ? 0 : 1, how.who, now, JSON.stringify({ ...letter, back: undefined, waits: undefined, counted: out, sent: now }), id);
      this.s.run("DELETE FROM jobs WHERE key = ?", `post:${id}`); this.job("post", `post:${id}`, { id }, how.check ? first : due); if (!how.many) this.s.run("INSERT OR REPLACE INTO gone (letter, apart, at) VALUES (?, ?, ?)", id, letter.apart ?? "", due); if (this.joint.has(id)) this.joint.end(id, "sent", how.who, now); if (to && how.who) this.s.run("INSERT INTO answers (letter, thread, who, at) VALUES (?, ?, ?, ?) ON CONFLICT (letter) DO UPDATE SET who = excluded.who, at = excluded.at", id, to.thread, how.who, now); return { id, due };
    });
  }
  /** Who else has answered this email already, or has it in their hands. An answer that is still on its way counts too; one that was taken back doesn't. */
  doubled(l: { answers: string }, who: string): { did: "answered" | "given"; who: string; at: number } | null {
    const m = l.answers ? this.message(l.answers) : null; if (!m) return null; const a = one<{ who: string; at: number }>(this.s, "SELECT who, at FROM answers WHERE thread = ? AND at >= ? AND who != ? ORDER BY at DESC LIMIT 1", m.thread, m.at, who); if (a) return { did: "answered", who: a.who, at: a.at };
    const g = this.talk.given(m.thread); return g && g.state === "open" && g.person !== who ? { did: "given", who: g.person, at: g.at } : null;
  }
  // ---- several people write one email -----------------------------------------------------------------------------------------------------
  /** Begins it, or adds people to it. Each of them is told once, and has a link that opens this one draft and nothing else. */
  withAsk(id: string, l: { person: string; name: string; address: string }[], by: string, now: number): void {
    this.s.tx(() => { const w = this.letter(id); need(w, "letter_unknown", id); need(w!.state === "draft", "letter_on_its_way", id); need(!w!.letter.lock, "with_locked"); this.joint.begin(id, w!.letter.html, now); for (const p of l) if (this.joint.ask(id, p)) this.job("with", `with:${id}:${p.person}:${now}`, { letter: id, to: p.address, name: p.name, by }, now); });
  }
  withAsked(id: string, person: string): boolean { return this.joint.asked(id, person); }
  withOut(id: string, person: string): void { this.joint.out(id, person); }
  withLeave(id: string, person: string): void { this.joint.gone(id, person); }
  /** What somebody who comes in sees first. */
  withOpen(id: string, who: { person: string; name: string; address: string }, now: number): { rev: number; doc: string; letter: Head & { files: LetterFile[]; quote?: { text: string; html: string }; from: string; name: string }; people: Writer[]; over: { how: string; by: string } | null } {
    return this.s.tx(() => { const d = this.joint.doc(id), over = this.joint.over(id), w = this.letter(id); need(d && (over || w), "with_over"); if (!over) this.joint.here(id, who, -1, now); const l = w?.letter ?? noLetter(); return { rev: d!.rev, doc: over ? "" : d!.doc, letter: { subject: l.subject, to: l.to, cc: l.cc, bcc: l.bcc, files: l.files, from: l.from, name: l.name, ...(l.quote ? { quote: l.quote } : {}) }, people: this.joint.people(id, now), over }; });
  }
  /** One round: my change goes in, the others' come back. The lines above the words are one value each; the last one who changes a line wins. */
  withTake(id: string, who: { person: string; name: string; address: string }, x: { rev: number; turn: string; op: Piece | null; pos: number; head?: Partial<Head> }, now: number): Omit<Taken, "doc"> & { head: Head; files: LetterFile[]; people: Writer[]; over: { how: string; by: string } | null } {
    return this.s.tx(() => {
      const none = { subject: "", to: [], cc: [], bcc: [] }, over = this.joint.over(id), w = this.letter(id); if (over || !w) return { rev: x.rev, ops: [], then: [], head: none, files: [], people: this.joint.people(id, now), over: over ?? { how: "dropped", by: "" } };
      const t = this.joint.take(id, who.person, x.turn, x.rev, x.op, now), l = w.letter, h = x.head ?? {}, head = { subject: h.subject ?? l.subject, to: h.to ?? l.to, cc: h.cc ?? l.cc, bcc: h.bcc ?? l.bcc }; this.joint.here(id, who, x.pos, now);
      if (x.op || x.head) { const next = { ...l, ...head, html: t.doc, text: htmlWords(t.doc) }; need(utf8(JSON.stringify(next)).length < 1_900_000, "letter_too_long"); this.s.run("UPDATE letters SET version = version + 1, changed = ?, data = ? WHERE id = ?", now, JSON.stringify(next), id); }
      return { rev: t.rev, ops: t.ops, then: t.then, head, files: l.files, people: this.joint.people(id, now), over: null };
    });
  }
  /** Calls an email back before it leaves: it is a draft again. False when it has left already. */
  callBack(id: string, now: number): boolean {
    return this.s.tx(() => {
      const l = this.letter(id); if (!l || l.state === "draft") return l !== null; if (l.state !== "waiting" && l.state !== "asking") return false; const { counted = 0, sent = now, check: _c, asks: _a, passed: _p, ...letter } = l.letter;
      this.s.run("UPDATE letters SET state = 'draft', due = NULL, later = 0, version = version + 1, changed = ?, data = ? WHERE id = ?", now, JSON.stringify(letter), id); this.s.run("DELETE FROM jobs WHERE key = ?", `post:${id}`);
      this.joint.again(id); this.s.run("DELETE FROM answers WHERE letter = ?", id); this.s.run("DELETE FROM gone WHERE letter = ?", id); if (counted) this.s.run("UPDATE went SET n = max(0, n - ?) WHERE day = ?", counted, Math.floor(sent / DAY)); return true;
    });
  }
  // ---- somebody looks at it before it leaves
  /** What the look for leaks found; the letter itself stays the version it is. */
  /** The mark an email leaves with. */
  secrecyKeep(id: string, secrecy: Secrecy): void { this.s.tx(() => { const l = this.letter(id); if (l && l.letter.secrecy !== secrecy) this.s.run("UPDATE letters SET data = ? WHERE id = ?", JSON.stringify({ ...l.letter, secrecy }), id); }); }
  leakKeep(id: string, seen: LeakSeen): void { this.s.tx(() => { const l = this.letter(id); if (l && l.version === seen.v) this.s.run("UPDATE letters SET data = ? WHERE id = ?", JSON.stringify({ ...l.letter, leak: seen }), id); }); }
  writerOf(id: string): string { return one<{ who: string }>(this.s, "SELECT who FROM letters WHERE id = ?", id)?.who ?? ""; }
  private relet(id: string, state: LetterState, letter: Letter, now: number, due: number | null): void { this.s.run("UPDATE letters SET state = ?, due = ?, changed = ?, data = ? WHERE id = ?", state, due, now, JSON.stringify(letter), id); }
  /** It waits until somebody has looked. False when the writer took it back in this moment. */
  asking(id: string, check: string, names: string[], now: number): boolean { return this.s.tx(() => { const l = this.letter(id); if (!l || l.state !== "waiting") return l?.letter.check === check; this.relet(id, "asking", { ...l.letter, check, asks: names }, now, l.due); this.job("check_again", `check:${check}:1`, { check, n: 1 }, now + DAY); return true; }); }
  /** Nobody has to look at this one. It leaves at its hour. */
  /** It was sent and has to wait: it stands among the planned ones, can be stopped and changed there, and asks again by itself. */
  letterWaits(id: string, why: "grow" | "look" | "busy", at: number): void { this.s.tx(() => { const l = this.letter(id); if (l?.state !== "waiting") return; this.s.run("UPDATE letters SET due = ?, later = 1, data = ? WHERE id = ?", at, JSON.stringify({ ...l.letter, waits: why }), id); this.job("post", `post:${id}:g${at}`, { id }, at); }); }
  goesFree(id: string, by: string, now: number): boolean { return this.s.tx(() => { const l = this.letter(id); if (!l || l.state !== "waiting") return false; this.relet(id, "waiting", { ...l.letter, passed: { by, at: now } }, now, l.due); if ((l.due ?? now) > now) { this.job("post", `post:${id}:due`, { id }, l.due!); return false; } return true; }); }
  private asked(check: string): LetterRow[] { return this.s.all("SELECT * FROM letters WHERE state = 'asking'").map(this.letterRow).filter((l) => l.letter.check === check); }
  /** They said yes: it leaves now, or at the hour the writer chose. Gives how many. */
  checkYes(check: string, by: string, now: number): number { return this.s.tx(() => { const l = this.asked(check); for (const x of l) { const { asks: _a, check: _c, ...letter } = x.letter, due = Math.max(x.due ?? now, now); this.relet(x.id, "waiting", { ...letter, passed: { by, at: now } }, now, due); this.job("post", `post:${x.id}:${now}`, { id: x.id }, due); } return l.length; }); }
  /** They sent it back: it is a draft again, with their words on it. Letters to many end here. */
  checkNo(check: string, by: string, words: string, now: number): number {
    return this.s.tx(() => {
      const l = this.asked(check); for (const x of l) { this.callBack(x.id, now); if (x.letter.stop) { this.s.run("DELETE FROM letters WHERE id = ?", x.id); continue; } const d = this.letter(x.id)!; this.relet(x.id, "draft", { ...d.letter, back: { by, words, at: now } }, now, null); }
      const run = l[0]?.letter.stop ? l[0].id.slice(0, l[0].id.lastIndexOf("-")) : ""; if (run && this.many.about(run)?.state === "going") this.massOver(run, "ended", now); this.job("check_back", `check:${check}:back`, { check }, now); return l.length;
    });
  }
  checkAgain(check: string, n: number, now: number): void { this.job("check_again", `check:${check}:${n}`, { check, n }, now + DAY); }
  /** From this moment the email can't be called back. Asked again after a stop, it gives the same letter, so the same email is made. */
  leaves(id: string, now: number): (LetterRow & { who: string }) | null {
    return this.s.tx(() => { const l = this.letter(id); if (!l || l.state === "draft" || l.state === "asking") return null; if (l.state === "waiting") this.s.run("UPDATE letters SET state = 'leaving', due = ? WHERE id = ?", l.due ?? now, id); return { ...this.letter(id)!, who: one<{ who: string }>(this.s, "SELECT who FROM letters WHERE id = ?", id)!.who }; });
  }
  /** The email is kept among the sent ones and handed to the way out: the letter itself is no longer needed. */
  leftNow(id: string, family: string, trips: Trip[], now: number, who = "", notice = ""): void {
    this.s.tx(() => { for (const t of trips) this.trip(family, t, now); const l = this.letter(id); if (!l) return; if (notice) this.locks.sent(id, family, notice); this.polls.sent(id, family); this.s.run("DELETE FROM letters WHERE id = ?", id); if (l.letter.stop) this.many.became(id, family); const th = one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE id = ?", family)?.thread; if (th !== undefined) { if (l.letter.remind) this.remind(th, now + l.letter.remind, now); else if (this.s.run("DELETE FROM waits WHERE thread = ? AND late = 1", th)) this.settle([th]); }
      const { every, counted = 0 } = l.letter; if (!every) { this.letGoFiles(l.letter.files, now); return; }                       // it goes again: the next one is written down now
      let due = nextTime(l.due ?? now, every, this.zone()); while (due <= now) due = nextTime(due, every, this.zone()); const again = randomName(12); if (counted) this.s.run("INSERT INTO went (day, n) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = n + excluded.n", Math.floor(due / DAY), counted);
      this.s.run("INSERT INTO letters (id, state, version, made, changed, due, later, who, data) VALUES (?, 'waiting', 1, ?, ?, ?, 1, ?, ?)", again, l.made, now, due, who, JSON.stringify({ ...l.letter, answers: "", sent: due })); this.job("post", `post:${again}`, { id: again }, due);
    });
  }
  private trip(family: string, t: Trip, now: number): boolean {
    const old = one<{ state: string }>(this.s, "SELECT state FROM trips WHERE family = ? AND address = ?", family, t.address); if (old && (old.state === "there" && t.state !== "refused" || old.state === "refused" || t.state === "going" && old.state !== "going")) return false;
    this.s.run("INSERT INTO trips (family, address, hidden, state, code, words, at, line) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (family, address) DO UPDATE SET state = excluded.state, code = excluded.code, words = excluded.words, at = excluded.at, line = coalesce(excluded.line, line)", family, t.address, t.hidden ? 1 : 0, t.state, t.code ?? 0, (t.words ?? "").slice(0, 500), now, t.locked === undefined ? null : t.locked ? 1 : 0); const fresh = old?.state !== t.state; if (fresh && t.state !== "going") this.seals.step(family, { address: t.address, what: t.state, code: t.code ?? 0, words: (t.words ?? "").slice(0, 500), ...(t.locked === undefined ? {} : { line: t.locked }) }, now); return fresh;
  }
  /** The questions to ask before this draft goes. The words for "attached" come from the app, in the reader's languages. */
  ask(id: string, x: { ours: string[]; fileWords?: string[] }): Question[] {
    const l = this.letter(id); need(l, "letter_unknown", id); const people = this.s.all<{ address: string; went: number; name: string }>("SELECT address, went, name FROM known WHERE went > 0 ORDER BY last DESC LIMIT 5000"), q = l!.letter.answers ? this.message(l!.letter.answers) : null;
    return questions(l!.letter, { ...x, people, answersFake: q !== null && (q.place === "spam" || q.info.proof.dmarc === "fail"), money: q?.info.money?.state === "changed" ? q.info.money.now[0] ?? "" : "" });
  }
  // ---- answers that learn
  answersKept(): Learnt[] { return this.learnt.all(); }
  answersFor(family: string, words: string[], now: number): Fits[] { return this.s.tx(() => this.learnt.for(family, words, now)); }
  answerKept(id: string): Learnt | null { return this.learnt.get(id); }
  answerKeep(id: string, x: { name: string; text: string; html: string }, by: string, now: number, from?: { family: string; words: string[] }): string { return this.s.tx(() => { const at = id || randomName(8); need(!id || this.learnt.get(id), "learnt_unknown", id); this.learnt.save(at, x, by, now); if (from) this.learnt.teach(at, from.family, from.words, true, now); return at; }); }
  answerTeach(id: string, from: { family: string; words: string[] }, fits: boolean, now: number): void { this.s.tx(() => this.learnt.teach(id, from.family, from.words, fits, now)); }
  answerDrop(id: string): void { this.s.tx(() => this.learnt.drop(id)); }
  answerSent(family: string, words: string[], now: number): void { this.s.tx(() => this.learnt.sent(family, words, now)); }
  answerAgain(family: string, now: number): number { return this.learnt.again(family, now); }
  /** The email of somebody else that this one answers. */
  askedBefore(family: string): MessageRow | null { const m = one<{ n: number; thread: number }>(this.s, "SELECT n, thread FROM messages WHERE id = ?", family), r = m ? one<{ id: string }>(this.s, "SELECT id FROM messages WHERE thread = ? AND n < ? AND mine = 0 ORDER BY n DESC LIMIT 1", m.thread, m.n) : null; return r ? this.message(r.id) : null; }
  // ---- signatures and templates ----------------------------------------------------------------------------------------------------
  private saveNamed(table: "signatures" | "templates", id: string, name: string, data: string, max: number | null): string {
    const old = id && one(this.s, `SELECT 1 FROM ${table} WHERE id = ?`, id); need(old || max === null || one<{ n: number }>(this.s, `SELECT count(*) n FROM ${table}`)!.n < max, `${table}_full`, String(max)); need(name.trim(), "name_missing"); const key = id || randomName(8);
    this.s.run(`INSERT INTO ${table} (id, name, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, data = excluded.data`, key, name.trim().slice(0, 200), data); return key;
  }
  saveSignature(id: string, name: string, design: Design, max: number | null = null): string { return this.saveNamed("signatures", id, name, JSON.stringify(checkDesign(design)), max); }
  signatures(): Signature[] { return this.s.all<{ id: string; name: string; data: string }>("SELECT id, name, data FROM signatures ORDER BY id").sort(ordered("name")).map((r) => ({ id: r.id, name: r.name, design: JSON.parse(r.data) as Design })); }
  dropSignature(id: string): void { this.s.run("DELETE FROM signatures WHERE id = ?", id); }
  /** Which signature an address uses, for new emails and for answers. "" means none. */
  useSignature(address: string, fresh: string, answer: string): void { const m = this.get<Record<string, { fresh: string; answer: string }>>("signs", {}); m[plain(address)] = { fresh, answer }; this.set("signs", m); }
  signaturesUsed(address: string): { fresh: string; answer: string } { return this.get<Record<string, { fresh: string; answer: string }>>("signs", {})[plain(address)] ?? { fresh: "", answer: "" }; }
  signatureFor(address: string, answer: boolean, chosen?: string): Signature | null { const u = this.get<Record<string, { fresh: string; answer: string }>>("signs", {})[plain(address)], id = chosen ?? (answer ? u?.answer : u?.fresh) ?? ""; return id ? this.signatures().find((x) => x.id === id) ?? null : null; }
  saveTemplate(id: string, name: string, t: { subject: string; text: string; html: string }, max: number | null = null): string { need(utf8(JSON.stringify(t)).length < 1_000_000, "letter_too_long"); return this.saveNamed("templates", id, name, JSON.stringify(t), max); }
  templates(): { id: string; name: string; subject: string; text: string; html: string }[] { return this.s.all<{ id: string; name: string; data: string }>("SELECT id, name, data FROM templates ORDER BY id").sort(ordered("name")).map((r) => ({ id: r.id, name: r.name, ...(JSON.parse(r.data) as { subject: string; text: string; html: string }) })); }
  dropTemplate(id: string): void { this.s.run("DELETE FROM templates WHERE id = ?", id); }

  /** What the way out says about an email: there, late, or refused. When somebody will not get it, the conversation comes back to the
   * inbox and the person is told, with the reason: a failed email never disappears quietly. */
  news(family: string, trips: Trip[], now: number): void {
    this.s.tx(() => {
      let bad = false; for (const t of trips) if (this.trip(family, t, now) && t.state === "refused") bad = true;
      const m = bad ? one<{ n: number; thread: number; mine: number }>(this.s, "SELECT n, thread, mine FROM messages WHERE id = ?", family) : undefined; if (!m) return;
      if (this.many.has(family)) return;                                          // the page about that list says how many failed
      if (m.mine) { this.s.run("UPDATE messages SET place = 'inbox', read = 0 WHERE n = ? AND place = 'archive'", m.n); this.settle([m.thread]); }
      this.job("alert", `alert:refused:${family}:${now}`, { family, vip: false, refused: true }, now);
    });
  }
  /** Where an email went, person by person. Hidden people (Bcc) are only ever shown here, to its sender. */
  trips(family: string): Trip[] { return this.s.all<Row>("SELECT address, hidden, state, code, words, at, seen, back, line FROM trips WHERE family = ? ORDER BY hidden, address", family).map((r) => ({ address: r["address"] as string, hidden: r["hidden"] === 1, state: r["state"] as Trip["state"], code: r["code"] as number, words: r["words"] as string, at: r["at"] as number, ...(r["seen"] ? { seen: r["seen"] as number } : {}), ...(r["back"] ? { back: r["back"] as number } : {}), ...(r["line"] === null ? {} : { locked: r["line"] === 1 }) })); }

  // ---- reactions, "I have read it", and taking an email back ------------------------------------------------------------------------------------
  /** A small answer from outside or from a colleague. Only from a proven sender, and only for an email that is here; anything else stays an ordinary email. */
  private took(x: Small, p: Parcel, now: number): boolean {
    if (p.proof.dmarc !== "pass") return false; const m = one<{ id: string; mine: number }>(this.s, "SELECT m.id, m.mine FROM mids x JOIN messages m ON m.thread = x.thread WHERE x.mid = ? AND json_extract(m.info, '$.mid') = ? LIMIT 1", x.mid, x.mid); if (!m) return false; const from = plain(p.from.address);
    if (x.kind === "seen" && m.mine === 1) for (const r of this.s.all<{ address: string }>("SELECT address FROM trips WHERE family = ? AND address IN (?, ?) AND seen = 0", m.id, x.who, from)) this.seals.step(m.id, { address: r.address, what: "seen", code: 0, words: "" }, now);
    if (x.kind === "seen") return m.mine === 1 && (this.s.run("UPDATE trips SET seen = ? WHERE family = ? AND address IN (?, ?) AND seen = 0", now, m.id, x.who, from) > 0 || one(this.s, "SELECT 1 FROM trips WHERE family = ? AND address IN (?, ?)", m.id, x.who, from) !== undefined);
    this.nod(m.id, from, p.from.name, x.emoji, now); return true;
  }
  /** Another service took an email of ours and sent it back later. Only what we wrote to that person counts. */
  private returned(b: CameBack, now: number): boolean {
    const m = one<{ id: string }>(this.s, "SELECT m.id FROM mids x JOIN messages m ON m.thread = x.thread WHERE x.mid = ? AND m.mine = 1 AND json_extract(m.info, '$.mid') = ? LIMIT 1", b.mid, b.mid); if (!m) return false; const to = this.s.all<{ address: string }>("SELECT address FROM trips WHERE family = ?", m.id).map((t) => t.address);
    const gone = b.gone.flatMap((g) => to.includes(g.address) ? [g] : to.length === 1 && b.gone.length === 1 ? [{ ...g, address: to[0]! }] : []); if (!gone.length) return false; this.job("back", `back:${m.id}:${gone.map((g) => g.address).join(",").slice(0, 200)}:${now}`, { family: m.id, gone }, now); return true;
  }
  private nod(id: string, address: string, name: string, emoji: string, now: number): boolean { if (one<{ c: number }>(this.s, "SELECT count(*) c FROM nods WHERE family = ? AND address = ?", id, address)!.c >= 20 || one<{ c: number }>(this.s, "SELECT count(*) c FROM nods WHERE family = ?", id)!.c >= 500) return false; return this.s.run("INSERT OR IGNORE INTO nods (family, address, emoji, name, at) VALUES (?, ?, ?, ?, ?)", id, address, emoji, name.slice(0, 200), now) > 0; }
  nods(ids: string[]): { id: string; emoji: string; address: string; name: string; at: number }[] { return [...pieces(ids)].flatMap((p) => this.s.all<{ id: string; emoji: string; address: string; name: string; at: number }>(`SELECT family AS id, emoji, address, name, at FROM nods WHERE family IN (${marks(p.length)}) ORDER BY at, address`, ...p)); }
  /** A reaction of this mailbox. It leaves after a few seconds, so a slip of the finger can still be taken back. */
  react(id: string, emoji: string, o: { as: string; name: string; say: string; now: number; free: string[]; limits: SendLimits; mine: string[] }): { due: number } {
    return this.s.tx(() => {
      const m = this.message(id); need(m && m.place !== "spam" && m.place !== "held" && m.place !== "trash", "message_unknown", id); need(oneEmoji(emoji), "emoji_wrong"); need(!m!.mine && m!.info.machine === "" && !m!.info.list, "react_not_here"); const to = whoGets(m!, o.mine); need(to.length && to.length <= REACT_MOST, "react_too_many", String(REACT_MOST));
      need(!one(this.s, "SELECT 1 FROM nods WHERE family = ? AND address = ? AND emoji = ?", id, o.as, emoji), "react_twice"); const out = to.filter((p) => !o.free.includes(domainOf(plain(p.address)))).length; this.room(out, o.now, o.limits); need(this.nod(id, o.as, o.name, emoji, o.now), "react_too_many", "20");
      const due = o.now + REACT_WAIT; this.job("small", `nod:${id}:${o.as}:${emoji}`, { family: id, kind: "reaction", emoji, as: o.as, say: o.say.slice(0, 300), out }, due); return { due };
    });
  }
  /** Takes a reaction back before it has left. False: it is on its way to the others already. */
  unreact(id: string, emoji: string, as: string, now: number): boolean {
    return this.s.tx(() => { const key = `nod:${id}:${as}:${emoji}`, j = one<{ data: string; due: number }>(this.s, "SELECT data, due FROM jobs WHERE key = ? AND state = 'open'", key); if (!j || j.due <= now) return false; const n = (JSON.parse(j.data) as { out: number }).out; this.s.run("DELETE FROM jobs WHERE key = ?", key); this.s.run("DELETE FROM nods WHERE family = ? AND address = ? AND emoji = ?", id, as, emoji); if (n) this.s.run("UPDATE went SET n = max(0, n - ?) WHERE day = ?", n, Math.floor((j.due - REACT_WAIT) / DAY)); return true; });
  }
  /** Counts emails that go outside against what this mailbox may send today and this month. */
  private room(out: number, now: number, lim: SendLimits): void { if (!out) return; const left = this.left(now, lim); need(left.day === null || left.day >= out, "day_full", String(left.day)); need(left.month === null || left.month >= out, "month_full", String(left.month)); this.s.run("INSERT INTO went (day, n) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = n + excluded.n", Math.floor(now / DAY), out); }
  /** What this mailbox does when somebody asks to be told that their email was read. */
  isBlocked(address: string): boolean { return one<{ state: string }>(this.s, "SELECT state FROM known WHERE address = ?", plain(address))?.state === "blocked"; }
  seenWish(): "ask" | "never" | "always" { return this.get<"ask" | "never" | "always">("seen", "ask"); }
  setSeenWish(w: "ask" | "never" | "always"): void { this.set("seen", w); }
  /** The reader's own word on it, once for each email. Nothing leaves without a yes. */
  saySeen(id: string, yes: boolean, as: string, now: number): boolean {
    return this.s.tx(() => { const m = this.message(id); if (!m || m.mine || !m.info.asks || m.info.asked || m.place === "spam" || m.place === "held") return false; this.s.run("UPDATE messages SET info = json_set(info, '$.asked', ?) WHERE id = ?", yes ? "yes" : "no", id); if (yes) this.job("small", `seen:${id}`, { family: id, kind: "seen", as, to: m.info.asks }, now); return true; });
  }
  /** The sender takes an email back. What nobody opened here goes, as if it had never come; what was read stays, and the sender is told so. */
  takenBack(id: string, from: string, now: number): { how: "back" | "read" | "none"; on: string[] } {
    return this.s.tx(() => {
      const on = this.s.all<{ mailbox: string }>("SELECT mailbox FROM kin WHERE family = ?", id).map((x) => x.mailbox), r = one<{ n: number; thread: number; mine: number; read: number; from_address: string; from_name: string }>(this.s, "SELECT n, thread, mine, read, from_address, from_name FROM messages WHERE id = ?", id);
      if (!r) return { how: one(this.s, "SELECT 1 FROM taken WHERE id = ?", id) ? "back" : "none", on }; if (r.mine || plain(r.from_address) !== plain(from)) return { how: "none", on }; if (r.read) return { how: "read", on };
      this.forget(r.n, now, true); for (const j of this.s.all<{ n: number; data: string }>("SELECT n, data FROM jobs WHERE state = 'open' AND kind != 'drop'")) if ((JSON.parse(j.data) as { family?: string }).family === id) this.s.run("DELETE FROM jobs WHERE n = ?", j.n); this.s.run("INSERT OR IGNORE INTO taken (id, at, name, address) VALUES (?, ?, ?, ?)", id, now, r.from_name, plain(from)); this.settle([r.thread]); return { how: "back", on };
    });
  }
  /** Whether an email was taken back by its sender, for whoever still holds an alert of it. */
  wasTaken(id: string): { name: string; at: number } | null { return one<{ name: string; at: number }>(this.s, "SELECT CASE WHEN name = '' THEN address ELSE name END name, at FROM taken WHERE id = ?", id) ?? null; }
  cameBack(id: string, addresses: string[], now: number): void { for (const a of addresses) if (this.s.run("UPDATE trips SET back = ? WHERE family = ? AND address = ?", now, id, a)) this.seals.step(id, { address: a, what: "back", code: 0, words: "" }, now); }

  /** The last emails between this mailbox and one address, both ways. Never a subject or a word of them: this is for the person who runs the mail. */
  follow(other: string, limit = 20): Way[] {
    const a = plain(other), l = this.s.all<Row>(`SELECT ${COLS} FROM messages m WHERE m.from_address = ? AND m.mine = 0 ORDER BY m.n DESC LIMIT ?`, a, limit), went = this.s.all<{ family: string }>("SELECT family FROM trips WHERE address = ? ORDER BY at DESC LIMIT ?", a, limit), sent = [...pieces(went.map((x) => x.family))].flatMap((p) => this.s.all<Row>(`SELECT ${COLS} FROM messages m WHERE m.id IN (${marks(p.length)})`, ...p));
    return [...l, ...sent].map((r) => { const m = this.row(r); return { family: m.id, at: m.at, mine: m.mine, from: m.from.address, wroteTo: m.wrote_to[0] ?? "", place: m.place, read: m.read, proven: m.info.proof.dmarc === "pass", kin: this.s.all<{ mailbox: string }>("SELECT mailbox FROM kin WHERE family = ?", m.id).map((x) => x.mailbox), marks: this.handled(m.id), trips: m.mine ? this.trips(m.id) : [] }; }).sort((x, y) => y.at - x.at).slice(0, limit);
  }
  /** The emails with these addresses since a day, for the customer's page in LynkCRM: when, which way and the subject. One that is marked internal or secret, locked, held back, in the spam or in the trash is never among them. */
  onPage(addresses: string[], since: number, most: number): { id: string; at: number; mine: boolean; subject: string }[] {
    const l = [...new Set(addresses.map(plain))].slice(0, 20); if (!l.length) return []; const at = marks(l.length);
    return this.s.all<Row>(`SELECT m.id, m.at, m.mine, m.subject FROM messages m WHERE m.at > ? AND ((m.mine = 0 AND m.from_address IN (${at})) OR (m.mine = 1 AND m.id IN (SELECT family FROM trips WHERE address IN (${at}) AND hidden = 0))) AND m.place NOT IN ('spam', 'trash', 'held', 'door', 'drafts', 'scheduled') AND coalesce(json_extract(m.info, '$.secrecy'), '') = '' AND json_extract(m.info, '$.full') IS NULL AND NOT EXISTS (SELECT 1 FROM locks k WHERE k.family = m.id) ORDER BY m.n DESC LIMIT ?`, since, ...l, ...l, most).map((r) => ({ id: r["id"] as string, at: r["at"] as number, mine: r["mine"] === 1, subject: r["subject"] as string }));
  }
  /** The emails with somebody outside since a moment, for the deal room of the person whose mailbox this is. A newsletter, an automatic one, a marked or a locked one stays here. */
  lentMail(since: number, ours: string[], most: number): Lent[] {
    return this.s.all<Row>(`SELECT m.id, m.at, m.subject, m.from_address, m.info FROM messages m WHERE m.at > ? AND m.place NOT IN ('spam', 'trash', 'held', 'door', 'drafts', 'scheduled') AND coalesce(json_extract(m.info, '$.secrecy'), '') = '' AND coalesce(json_extract(m.info, '$.machine'), '') = '' AND coalesce(json_extract(m.info, '$.list'), '') = '' AND json_extract(m.info, '$.full') IS NULL AND json_extract(m.info, '$.turn') IS NULL AND NOT EXISTS (SELECT 1 FROM locks k WHERE k.family = m.id) ORDER BY m.n DESC LIMIT ?`, since, most * 4).flatMap((r) => {
      const i = JSON.parse(r["info"] as string) as MessageInfo, people = [...new Set([r["from_address"] as string, ...i.to.map((p) => p.address), ...i.cc.map((p) => p.address)].map(plain))].filter((a) => a.includes("@") && !ours.includes(domainOf(a))).slice(0, 50); return people.length ? [{ uid: i.mid || (r["id"] as string), seq: 0, subject: r["subject"] as string, at: r["at"] as number, minutes: 0, people, cancelled: false }] : [];
    }).slice(0, most);
  }
  lentDays(from: number, to: number, ours: string[], most: number): Lent[] { return this.dates.lent(from, to, ours, most); }
  /** Puts a task or a meeting of the deal room into a calendar of its own, once however often it comes. Nobody is invited or told. */
  lentPut(e: Put, name: string, me: Person, now: number): void {
    const had = this.get<Record<string, string>>("lent", {}), id = had[e.uid] ?? "", how: CalHow = { me, mine: [me.address], who: "", now, quiet: true }, here = !!id && ((): boolean => { try { this.dates.get(id); return true; } catch { return false; } })();
    if (e.cancelled) { if (here) this.calDrop(id, how); if (id) { delete had[e.uid]; this.set("lent", had); } return; }
    let cal = this.get("lent_cal", ""); if (!this.dates.cals(now).some((c) => c.id === cal)) { cal = this.dates.saveCal({ name, colour: "teal" }, now, ""); this.set("lent_cal", cal); }
    const zone = this.dates.home, day = !e.minutes, start = day ? Math.floor(e.at / DAY) * DAY : e.at, was = here ? this.dates.get(id) : null, p: Plan = { title: e.title, place: was?.place ?? "", notes: was?.notes ?? "", link: was?.link ?? "", day, start, end: day ? start + DAY : start + e.minutes * 60_000, zone: day ? "" : zone, repeat: "", free: day, secret: was?.secret ?? false, remind: was?.remind ?? (day ? [] : [10]), guests: [] };
    if (here) this.calChange(id, p, how); else { had[e.uid] = this.calAdd(p, { ...how, cal }).id; const l = Object.entries(had); this.set("lent", l.length > 2000 ? Object.fromEntries(l.slice(-2000)) : had); }
  }
  /** Everything this mailbox knows about one person outside or inside: how much was written, the newest emails and files both ways, and what was promised. Never anything out of the spam or the trash. */
  about(address: string, most = 12): About {
    const a = plain(address), OUT = "('spam', 'trash', 'held', 'door', 'drafts', 'scheduled')", k = one<{ name: string; vip: number; state: string }>(this.s, "SELECT name, vip, state FROM known WHERE address = ?", a), card = this.folk.at(a);
    const all = [...new Set([a, ...(card?.emails.map((e) => plain(e.v)) ?? [])])].slice(0, 20), at = marks(all.length), WHERE = `((m.mine = 0 AND m.from_address IN (${at})) OR (m.mine = 1 AND m.id IN (SELECT family FROM trips WHERE address IN (${at}) AND hidden = 0))) AND m.place NOT IN ${OUT}`, v = [...all, ...all];
    const n = one<{ came: number; went: number; first: number; last: number }>(this.s, `SELECT coalesce(sum(m.mine = 0), 0) came, coalesce(sum(m.mine), 0) went, coalesce(min(m.at), 0) first, coalesce(max(m.at), 0) last FROM messages m WHERE ${WHERE}`, ...v)!, mails = this.s.all<Row>(`SELECT m.id, m.thread, m.at, m.mine, m.subject, m.files FROM messages m WHERE ${WHERE} ORDER BY m.n DESC LIMIT ?`, ...v, most);
    const files = this.s.all<Row>(`SELECT m.id, m.thread, m.at, m.mine, f.path, f.name, f.type, f.size FROM messages m JOIN files f ON f.message = m.n WHERE m.files > 0 AND ${WHERE} AND NOT (f.type LIKE 'image/%' AND EXISTS (SELECT 1 FROM json_each(m.info, '$.files') j WHERE json_extract(j.value, '$.path') = f.path AND json_extract(j.value, '$.inline') = 1)) ORDER BY m.n DESC, f.path LIMIT ?`, ...v, most);
    return { name: card?.name || k?.name || "", address: a, addresses: all, card: card ? { company: card.company, role: card.role, phones: card.phones.map((x) => x.v).slice(0, 5), birthday: card.birthday, note: card.note } : null, vip: k?.vip === 1, blocked: k?.state === "blocked", ...n,
      mails: mails.map((r) => ({ id: r["id"] as string, thread: r["thread"] as number, at: r["at"] as number, mine: r["mine"] === 1, subject: r["subject"] as string, files: r["files"] as number })), files: files.map((r) => ({ id: r["id"] as string, thread: r["thread"] as number, at: r["at"] as number, mine: r["mine"] === 1, path: r["path"] as string, name: r["name"] as string, type: r["type"] as string, size: r["size"] as number })), promises: this.vow.with(all) };
  }
  /** Where one email lies in this mailbox, or null when it never came here. */
  whereIs(family: string): { place: string; read: boolean; /** How many mailboxes it passed before this one. */ deep: number; /** The mailboxes next to it on the ladder that hold a copy. */ kin: string[] } | null { const r = one<{ place: string; read: number; info: string }>(this.s, "SELECT place, read, info FROM messages WHERE id = ?", family); return r ? { place: r.place, read: r.read === 1, deep: (JSON.parse(r.info) as MessageInfo).path.length - 1, kin: this.s.all<{ mailbox: string }>("SELECT mailbox FROM kin WHERE family = ?", family).map((x) => x.mailbox) } : null; }

  // ---- jobs and time -------------------------------------------------------------------------------------------------------------
  private made = 0;
  private job(kind: JobKind, key: string, data: Record<string, unknown>, due: number): void {
    if (LINES.includes(kind)) due = Math.max(due, one<{ due: number | null }>(this.s, "SELECT max(due) due FROM jobs WHERE state = 'open' AND kind = ? AND error = 'line'", kind)?.due ?? 0);      // the line to it is down: it stands behind those who wait already
    this.made += this.s.run("INSERT OR IGNORE INTO jobs (key, kind, data, due) VALUES (?, ?, ?, ?)", key, kind, JSON.stringify(data), due);
  }
  jobs(now: number, limit = 50): Job[] { return this.s.all<Row>("SELECT n, key, kind, data, tries FROM jobs WHERE state = 'open' AND due <= ? ORDER BY due, n LIMIT ?", now, limit).map((r) => ({ n: r["n"] as number, key: r["key"] as string, kind: r["kind"] as JobKind, data: JSON.parse(r["data"] as string) as Record<string, unknown>, tries: r["tries"] as number })); }
  /** A job that is done stays written down for a month, so the same thing is never done again. `children` are mailboxes that now have a copy. */
  done(n: number, now: number, children: { family: string; mailbox: string }[] = []): void {
    this.s.tx(() => {
      this.s.run("UPDATE jobs SET state = 'done', due = ?, data = '{}' WHERE n = ?", now, n);
      for (const c of children) this.join(c.family, c.mailbox, now);
    });
  }
  /** Tries again after 1, 2, 4... minutes, at most 6 hours apart, for five days; then a person has to look (state 'stuck'). Nothing is thrown away. What waits for the help desk or for LynkChat is tried every 15 minutes, for as long as it takes. */
  failed(n: number, error: string, now: number): void {
    const j = one<{ tries: number; kind: JobKind }>(this.s, "SELECT tries, kind FROM jobs WHERE n = ?", n)!, t = j.tries + 1, most = LINES.includes(j.kind) ? 900_000 : 6 * 3_600_000;
    this.s.run("UPDATE jobs SET tries = ?, error = ?, due = ?, state = CASE WHEN ? >= 28 AND kind NOT IN ('ticket', 'chat') THEN 'stuck' ELSE 'open' END WHERE n = ?", t, error.slice(0, 300), now + Math.min(most, 60_000 * 2 ** (t - 1)), t, n);
  }
  /** Another email that waits for the same service: when it can't get through either, the trouble is the line and not the email. First the next one, and from the third time on the newest, so two emails that never get through can't stop the rest. */
  lineOther(n: number, kind: JobKind, tries: number): Job | null { const r = one<Row>(this.s, "SELECT n, key, kind, data, tries FROM jobs WHERE state = 'open' AND kind = ? AND n != ? ORDER BY n * ? LIMIT 1", kind, n, tries < 3 ? 1 : -1); return r ? { n: r["n"] as number, key: r["key"] as string, kind, data: JSON.parse(r["data"] as string) as Record<string, unknown>, tries: r["tries"] as number } : null; }
  /** The service can't be reached: everything for it waits together, and later it goes in the order it came. */
  lineDown(kind: JobKind): void { this.s.run("UPDATE jobs SET error = 'line', due = (SELECT max(due) FROM jobs WHERE state = 'open' AND kind = ?) WHERE state = 'open' AND kind = ?", kind, kind); }
  lineUp(kind: JobKind, now: number): void { this.s.run("UPDATE jobs SET error = '', due = ? WHERE state = 'open' AND kind = ? AND error = 'line'", now, kind); }
  /** What the words say, from what the owner of this mailbox called spam or good before. */
  private sayOf(subject: string, words: string): number { const n = this.taught(); if (n.bad < 5 || n.good < 5) return 0; return like([...pieces(marksOf(subject, words))].flatMap((g) => this.s.all<{ bad: number; good: number }>(`SELECT bad, good FROM lore WHERE word IN (${marks(g.length)})`, ...g)), n.bad, n.good); }
  private taught(): { bad: number; good: number } { const n = (k: string): number => one<{ n: number }>(this.s, "SELECT count(*) n FROM lessons WHERE kind = ?", k)!.n; return { bad: n("bad"), good: n("good") }; }
  /** One email counts once, as the last thing said about it; saying the other thing takes the first back. */
  learn(family: string, subject: string, words: string, as: "bad" | "good" | "none", now: number): void {
    this.s.tx(() => {
      const had = one<{ kind: "bad" | "good" }>(this.s, "SELECT kind FROM lessons WHERE family = ?", family)?.kind; if (had === as || (!had && as === "none")) return; const l = marksOf(subject, words);
      for (const w of l) { if (had) this.s.run(`UPDATE lore SET ${had} = max(0, ${had} - 1) WHERE word = ?`, w); if (as !== "none") this.s.run(`INSERT INTO lore (word, ${as}) VALUES (?, 1) ON CONFLICT (word) DO UPDATE SET ${as} = ${as} + 1`, w); }
      if (as === "none") { this.s.run("DELETE FROM lessons WHERE family = ?", family); return; }
      this.s.run("INSERT INTO lessons (family, kind, at) VALUES (?, ?, ?) ON CONFLICT (family) DO UPDATE SET kind = excluded.kind, at = excluded.at", family, as, now);
      if (one<{ n: number }>(this.s, "SELECT count(*) n FROM lore")!.n > 60_000) this.s.run("DELETE FROM lore WHERE bad + good <= 1");
    });
  }
  /** Forgets everything learned about spam. */
  unlearn(): void { this.s.tx(() => { this.s.run("DELETE FROM lore"); this.s.run("DELETE FROM lessons"); }); }
  /** The ticket of the conversation this email is in. */
  /** The language the other side of a talk reads and writes, when it goes on in two languages. */
  tongue(thread: number): string { return one<{ tongue: string }>(this.s, "SELECT tongue FROM threads WHERE n = ?", thread)?.tongue ?? ""; }
  setTongue(thread: number, lang: string): void { need(this.s.run("UPDATE threads SET tongue = ? WHERE n = ?", lang, thread), "message_unknown", String(thread)); }
  ticketOf(family: string): string { return one<{ number: string }>(this.s, "SELECT k.number FROM tickets k JOIN messages m ON m.thread = k.thread WHERE m.id = ?", family)?.number ?? ""; }
  /** An answer waits until the email before it has its number, so one conversation never becomes two tickets. */
  ticketTurn(family: string): boolean { return !one(this.s, "SELECT 1 FROM messages a JOIN messages b ON b.thread = a.thread AND b.n < a.n JOIN jobs j ON j.key = 'ticket:' || b.id AND j.state = 'open' WHERE a.id = ? LIMIT 1", family); }
  // ---- the inbox of LynkChat, where the emails of a mailbox several people share stand beside the chats
  private colleague(from: string, mine: string[]): boolean { return mine.some((m) => domainOf(m) === domainOf(from)); }
  setChat(on: boolean): void { this.set("chat", on); }
  setFlow(on: boolean): void { this.set("flow", on); }
  bellJob(ref: string, family: string, now: number): void { this.s.tx(() => this.job("bell", `bell:${ref}:${family}`, { ref, family }, now)); }
  unreadHere(): number { return one<{ c: number }>(this.s, "SELECT count(*) c FROM messages WHERE place = 'inbox' AND read = 0 AND mine = 0")!.c; }
  chatOf(family: string): string { const m = this.message(family); return m ? this.chats.of(m.thread) : ""; }
  /** One after the other, so a conversation begins over there with its first email. */
  chatTurn(family: string): boolean { return !one(this.s, "SELECT 1 FROM messages a JOIN messages b ON b.thread = a.thread AND b.n < a.n JOIN jobs j ON j.key = 'chat:' || b.id AND j.state = 'open' WHERE a.id = ? LIMIT 1", family); }
  setChatOf(family: string, conv: string, now: number): void { const m = this.message(family); if (m) this.chats.set(m.thread, conv, now); }
  /** An email that may stand there: not a marked or locked one, and not one that is in the spam, held back or thrown away. */
  chatMay(family: string): boolean { return !!one(this.s, "SELECT 1 FROM messages m WHERE m.id = ? AND m.place NOT IN ('spam', 'trash', 'held', 'door') AND coalesce(json_extract(m.info, '$.secrecy'), '') = '' AND json_extract(m.info, '$.full') IS NULL AND NOT EXISTS (SELECT 1 FROM locks k WHERE k.family = m.id)", family); }
  /** What an answer from over there answers: the last email of somebody outside in that conversation. */
  chatLast(conv: string): { family: string; to: Person; subject: string; wroteTo: string[] } | null {
    const t = this.chats.thread(conv), r = t === null ? undefined : one<{ id: string }>(this.s, "SELECT id FROM messages WHERE thread = ? AND mine = 0 AND coalesce(json_extract(info, '$.machine'), '') = '' AND place NOT IN ('spam', 'trash', 'held', 'door') ORDER BY n DESC LIMIT 1", t), m = r ? this.message(r.id) : null;
    return m ? { family: m.id, to: m.info.replyTo[0]?.address ? m.info.replyTo[0] : m.from, subject: m.subject, wroteTo: m.wrote_to } : null;
  }
  /** What the help desk answered. A conversation keeps one number, and a later answer of the help desk (two tickets joined) replaces it. */
  setTicket(family: string, number: string, now: number): void { const m = one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE id = ?", family); if (m) this.s.run("INSERT INTO tickets (thread, number, at) VALUES (?, ?, ?) ON CONFLICT (thread) DO UPDATE SET number = excluded.number, at = excluded.at", m.thread, number, now); }
  private ticket(thread: number): string { return one<{ number: string }>(this.s, "SELECT number FROM tickets WHERE thread = ?", thread)?.number ?? ""; }
  stuck(): { key: string; error: string }[] { return this.s.all("SELECT key, error FROM jobs WHERE state = 'stuck' ORDER BY n"); }
  // ---- once a day ------------------------------------------------------------------------------------------------------------------------
  /** Writes down tomorrow's round: the figures of the day and the company's keeping rules. Each mailbox has its own minute in the night, so a large company is not counted all at once. */
  private daily(now: number): void { const day = Math.floor(now / DAY); let x = 0; for (const c of this.id) x = (x * 31 + c.charCodeAt(0)) % 14_400_000; if (!one(this.s, "SELECT 1 FROM jobs WHERE key = ?", `day:${day + 1}`)) this.job("day", `day:${day + 1}`, {}, (day + 1) * DAY + x); }
  /** What happened on each day since the last time it was told, up to forty days back. Only numbers. */
  figures(now: number): ({ day: number } & Figures)[] {
    const today = Math.floor(now / DAY), first = one<{ n: number | null }>(this.s, "SELECT min(n) n FROM messages")!.n, from = first === null ? today : Math.max(today - 40, Math.floor(first / DAY), Math.min(today - 1, this.get("told_day", today - 40))), all = one<{ size: number | null; count: number }>(this.s, "SELECT sum(size) size, count(*) count FROM messages")!, out: ({ day: number } & Figures)[] = [];
    const n = new Map(this.s.all<{ day: number; came: number; went: number; spam: number }>("SELECT at / 86400000 day, sum(mine = 0) came, sum(mine) went, sum(place = 'spam') spam FROM messages WHERE n >= ? AND n < ? GROUP BY 1", from * DAY, today * DAY).map((r) => [Math.floor(r.day), r])), bad = new Map(this.s.all<{ day: number; n: number }>("SELECT at / 86400000 day, count(*) n FROM trips WHERE state = 'refused' AND at >= ? AND at < ? GROUP BY 1", from * DAY, today * DAY).map((r) => [Math.floor(r.day), r.n]));
    for (let d = from; d < today; d++) { const r = n.get(d); out.push({ day: d, came: r?.came ?? 0, went: r?.went ?? 0, spam: r?.spam ?? 0, failed: bad.get(d) ?? 0, size: all.size ?? 0, count: all.count }); } this.set("told_day", today - 1); return out;
  }
  dayDone(now: number, more = false): void { if (more) this.job("day", `day:more:${now}`, {}, now + 60_000); else if (one(this.s, "SELECT 1 FROM messages LIMIT 1") || one(this.s, "SELECT 1 FROM lost LIMIT 1")) this.daily(now); }
  /** Puts emails whose time is over into the trash, where they stay the usual days, so a rule made by mistake can be put right. The rule for everything speaks only about what no other rule speaks about; of several others the longest counts. */
  clearOld(rules: Keep[], now: number, most = 3000): number {
    if (!rules.length) return 0; const fit = ruled, own = rules.filter((k) => k.what !== "all"), cut = (k: Keep): number => now - k.days * DAY;
    return this.s.tx(() => {
      const threads = new Set<number>(); let count = 0;
      for (const k of rules) {
        const f = fit(k), others = own.filter((o) => o !== k), not = others.map((o) => { const x = fit(o); return k.what === "all" ? { sql: `AND NOT (${x.sql})`, v: x.v } : { sql: `AND NOT ((${x.sql}) AND n >= ?)`, v: [...x.v, cut(o)] }; });
        const rows = this.s.all<{ n: number; thread: number }>(`SELECT n, thread FROM messages WHERE n < ? AND place NOT IN ('trash', 'spam') AND (${f.sql}) ${k.stars ? "AND star = 0" : ""} ${not.map((x) => x.sql).join(" ")} ORDER BY n LIMIT ?`, cut(k), ...f.v, ...not.flatMap((x) => x.v), Math.max(0, most - count));
        for (const r of rows) { this.s.run("UPDATE messages SET place = 'trash', wake = NULL, gone_at = ? WHERE n = ?", now, r.n); threads.add(r.thread); count++; }
      }
      this.settle([...threads]); return count;
    });
  }
  // ---- the time machine: the mailbox as it was on an earlier day ---------------------------------------------------------------------------
  /** How many days it goes back, what changed on each of these days, and the times it was put back. */
  pastDays(starts: number[]): { days: number; list: { start: number; changed: number; lost: number }[]; backs: Back[]; going: boolean } { return { days: this.past.days, list: this.past.week(starts.slice(0, 40)), backs: this.past.backs(), going: this.past.going() !== null }; }
  private pastOk(at: number, now: number): void { need(this.past.days, "past_off"); need(Number.isInteger(at) && at < now && at >= now - (this.past.days + 1) * DAY, "past_far"); need(!this.past.going(), "past_going"); }
  /** What would change. Nothing changes yet. */
  pastLook(at: number, now: number): Change {
    this.pastOk(at, now); const c: Change = { moved: 0, out: 0, into: 0, marks: 0, tags: 0, again: 0, names: this.past.names(at).map((x) => x.name), later: one<{ c: number }>(this.s, "SELECT count(*) c FROM messages WHERE n >= ?", at)!.c }, away = (p: string): boolean => p === "trash" || p === "spam";
    for (let after = -1, l = this.past.touched(at, after, 2000); l.length; after = l[l.length - 1]!, l = this.past.touched(at, after, 2000)) for (const n of l) {
      const d = this.pastOf(n, at, now); if (!d) continue; if (d.lost) { c.again++; continue; }
      if (d.to && d.to.place !== d.is!.place) { c.moved++; if (away(d.is!.place) && !away(d.to.place)) c.out++; if (away(d.to.place) && !away(d.is!.place)) c.into++; } else if (d.to) c.marks++; else c.tags++;
    }
    return c;
  }
  /** What one email was at that time and is now; null when nothing is to be done about it. */
  private pastOf(n: number, at: number, now: number): { is: Was | null; to: Was | null; tags: Map<number, boolean>; lost: Lost | null } | null {
    const was = this.past.was(n, at); if (was === null) return null; const is = one<Was>(this.s, "SELECT place, read, star, pin, wake, gone_at FROM messages WHERE n = ?", n) ?? null, lost = is ? null : this.past.lostAt(n); if (!is && (!lost || one(this.s, "SELECT 1 FROM messages WHERE id = ?", lost.id))) return null;
    const from = was ?? (lost ? lost.row as unknown as Was : is!); if (this.past.passing(from.place) || is && this.past.passing(is.place)) return null;
    const away = from.place === "trash" || from.place === "spam", to: Was = { place: from.place, read: from.read, star: from.star, pin: from.pin, wake: from.wake, gone_at: away ? is && is.place === from.place ? is.gone_at : now : null };   // back in the trash, it gets its thirty days again
    if (to.place === "snoozed" && (to.wake ?? 0) <= now) { to.place = "inbox"; to.wake = null; }
    const tags = this.past.tags(n, at), have = new Set(this.s.all<{ label: number }>("SELECT label FROM message_labels WHERE message = ?", n).map((x) => x.label)); for (const [l, had] of tags) if (had === have.has(l)) tags.delete(l);
    const same = is !== null && is.place === to.place && is.read === to.read && is.star === to.star && is.pin === to.pin && is.wake === to.wake; if (same && !tags.size) return null; return { is, to: same ? null : to, tags, lost };
  }
  /** Puts the mailbox back as it was, in rounds, so a very large one is not held up. The name given back takes it all back again. */
  pastBack(at: number, now: number, who: string, undoes = ""): string {
    return this.s.tx(() => { if (!undoes) this.pastOk(at, now); const id = randomName(8); this.past.begin(id, at, who, now, undoes); this.s.run("DELETE FROM undo"); this.job("past", `past:${id}:0`, { id }, now); return id; });
  }
  pastUndo(id: string, now: number, who: string): string { const at = this.past.markOf(id); need(at !== null && !this.past.backs().find((b) => b.id === id)?.undone, "undo_late"); need(!this.past.going(), "past_going"); return this.pastBack(at!, now, who, id); }
  /** Whether this mailbox still needs the stored original of an email: it is here, or the time machine can bring it back. */
  holds(family: string): boolean { return one(this.s, "SELECT 1 FROM messages WHERE id = ?", family) !== undefined || this.past.has(family); }
  /** One round. */
  pastRound(now: number, size = 500): boolean {
    return this.s.tx(() => {
      const g = this.past.going(); if (!g) return false; if (!g.undoes) this.pastNames(g.day); const l = this.past.touched(g.day, g.done, size), threads = new Set<number>(); let moved = 0, again = 0;
      for (const n of l) {
        const d = this.pastOf(n, g.day, now); if (!d) continue;
        if (d.lost) { threads.add(this.remake(d.lost, d.to ?? d.lost.row as unknown as Was, now)); again++; } else { if (d.to) this.s.run("UPDATE messages SET place = ?, read = ?, star = ?, pin = ?, wake = ?, gone_at = ? WHERE n = ?", d.to.place, d.to.read, d.to.star, d.to.pin, d.to.wake, d.to.gone_at, n); threads.add(this.threadOf(n)); moved++; }
        for (const [label, had] of d.tags) if (!had) this.s.run("DELETE FROM message_labels WHERE label = ? AND message = ?", label, n); else { const to = this.pastName(label, g.day); if (to !== null) this.s.run("INSERT OR IGNORE INTO message_labels (label, message) VALUES (?, ?)", to, n); }
      }
      this.settle(threads); const over = l.length < size, done = l[l.length - 1] ?? g.done; this.past.step(g.id, done, moved, again, over); if (!over) this.job("past", `past:${g.id}:${done}`, { id: g.id }, now); return !over;
    });
  }
  /** Labels that were deleted since come back under their old number, unless one with the same name stands in the same place by now. */
  private pastNames(at: number): void { for (const x of this.past.names(at)) if (this.pastName(x.id, at) === null) this.s.run("INSERT INTO labels (id, name, parent, colour) VALUES (?, ?, ?, ?)", x.id, x.name, x.parent !== null && one(this.s, "SELECT 1 FROM labels WHERE id = ?", x.parent) ? x.parent : null, x.colour); }
  private pastName(id: number, at: number): number | null { const all = this.labels(); if (all.some((l) => l.id === id)) return id; const x = this.past.names(at).find((y) => y.id === id); return x ? all.find((l) => l.name.toLocaleLowerCase() === x.name.toLocaleLowerCase() && (l.parent ?? null) === (x.parent ?? null))?.id ?? null : null; }
  /** An email that was deleted for good is written down again as it was. Its stored original never left. */
  private remake(x: Lost, to: Was, now: number): number {
    const info = JSON.parse(x.info) as MessageInfo, r = x.row as Record<string, Value>, w = x.words as Record<string, Value>, thread = this.findThread({ mid: info.mid, refs: info.refs, subject: r["subject"] as string, at: r["at"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string } } as Parcel);
    const all: Record<string, Value> = { ...r, n: x.n, id: x.id, raw: x.raw, info: x.info, thread, place: to.place, read: to.read, star: to.star, pin: to.pin, wake: to.wake, gone_at: to.gone_at }, names = Object.keys(all); this.s.run(`INSERT INTO messages (${names.join(", ")}) VALUES (${marks(names.length)})`, ...names.map((k) => all[k]!)); this.sum(1, Number(r["size"])); this.stretch(x.n, Number(r["at"])); this.past.found(x.id); this.s.run("DELETE FROM words WHERE rowid = ?", x.n);
    for (const f of info.files.filter((y) => !y.inline || !y.type.startsWith("image/")).slice(0, 200)) this.s.run("INSERT OR IGNORE INTO files (message, path, name, type, size) VALUES (?, ?, ?, ?, ?)", x.n, f.path, f.name, f.type, f.size); for (const mid of new Set([info.mid, ...info.refs])) this.s.run("INSERT OR IGNORE INTO mids (mid, thread) VALUES (?, ?)", mid, thread);
    this.s.run("INSERT INTO words (rowid, subject, sender, people, body, files) VALUES (?, ?, ?, ?, ?, ?)", x.n, ...["subject", "sender", "people", "body", "files"].map((k) => w[k] ?? "")); this.s.run("DELETE FROM jobs WHERE key = ?", `read:${x.id}`); this.toRead(x.id, now); return thread;
  }
  /** Once a night: how many days this company's plan keeps, and what falls out. What the company's own keeping rules would have deleted is never kept longer here. */
  pastTidy(days: number, rules: Keep[], now: number, held: Span[] = []): void {
    this.s.tx(() => {
      this.past.now(now); this.past.keep(days); const own = rules.filter((k) => k.what !== "all"), over = rules.map((k) => { const f = ruled(k), not = k.what === "all" ? own.map((o) => { const x = ruled(o); return { sql: `AND NOT (${x.sql})`, v: x.v }; }) : []; return { sql: `n < ? AND (${f.sql}) ${k.stars ? "AND star = 0" : ""} ${not.map((x) => x.sql).join(" ")}`, v: [now - k.days * DAY, ...f.v, ...not.flatMap((x) => x.v)] }; });
      for (const raw of this.past.tidy(now, over, held)) if (!one(this.s, "SELECT 1 FROM messages WHERE raw = ? LIMIT 1", raw)) { this.s.run("DELETE FROM jobs WHERE key = ? AND state != 'open'", `drop:${raw}`); this.job("drop", `drop:${raw}`, { raw }, now); }
    });
  }
  // ---- a case: what is held here, and what somebody who was trusted with it finds
  /** The emails deleted for good that are still written down, in the shape of the others. */
  private gone(): string { return `(SELECT l.n n, l.id id, l.raw raw, l.info info, ${["thread", "at", "date", "place", "mine", "read", "star", "pin", "answered", "closed", "wake", "size", "from_name", "from_address", "subject", "preview", "wrote_to", "files"].map((c) => `json_extract(l.row, '$.${c}') ${c}`).join(", ")} FROM lost l)`; }
  notesTidy(held: Span[]): void { this.talk.tidy(held); }
  /** How many emails a case holds here, how many of them the person deleted, and how large they are. Never what is in them. */
  heldLook(h: Span): { here: number; gone: number; bytes: number } { const a = h.first ?? 0, b = h.last ?? Number.MAX_SAFE_INTEGER, r = one<{ c: number; b: number | null }>(this.s, "SELECT count(*) c, sum(size) b FROM messages WHERE n >= ? AND n < ?", a, b)!, g = one<{ c: number; b: number | null }>(this.s, `SELECT count(*) c, sum(m.size) b FROM ${this.gone()} m WHERE m.n >= ? AND m.n < ?`, a, b)!; return { here: r.c, gone: g.c, bytes: (r.b ?? 0) + (g.b ?? 0) }; }
  /** What fits a search in a case, newest first, up to and with the one named by `from`. `count` is all of it. */
  hunt(h: Span, q: Hunt, now: number, opt: { limit: number; upTo?: number; up?: boolean }): { rows: Found[]; count: number; bytes: number; wrong: string[] } {
    const c = compile(`${q.words} in:anywhere`, now, this.zone(), (n) => this.labelNamed(n), true), low = (s: string): string => s.trim().toLocaleLowerCase(), w: string[] = ["m.n >= ?", "m.n < ?"], v: Value[] = [h.first ?? 0, h.last ?? Number.MAX_SAFE_INTEGER];
    const also = this.s.hushed ? " OR m.n IN (SELECT rowid FROM words WHERE words MATCH ?)" : ""; if (q.from.trim()) { w.push(`(instr(lower(${this.s.hushed ? "" : "m.from_name || ' ' || "}m.from_address), ?) > 0${also})`); v.push(low(q.from), ...(this.s.hushed ? [this.begins("sender", q.from)] : [])); } if (q.to.trim()) { w.push(`(instr(lower(coalesce(json_extract(m.info, '$.to'), '') || coalesce(json_extract(m.info, '$.cc'), '') || coalesce(json_extract(m.info, '$.bcc'), '') || m.wrote_to), ?) > 0${also})`); v.push(low(q.to), ...(this.s.hushed ? [this.begins("people", q.to)] : [])); }
    if (q.since !== null) { w.push("m.at >= ?"); v.push(q.since); } if (q.until !== null) { w.push("m.at < ?"); v.push(q.until); } if (q.files) w.push("m.files > 0"); const all = [...v, ...c.values], tail = opt.upTo === undefined ? [] : [opt.upTo];
    const part = (from: string, sql: string, gone: boolean): { rows: Found[]; count: number; bytes: number } => {
      const where = `${from} m WHERE ${w.join(" AND ")} AND (${sql})`, sum = one<{ c: number; b: number | null }>(this.s, `SELECT count(*) c, sum(m.size) b FROM ${where}`, ...all)!;
      return { count: sum.c, bytes: sum.b ?? 0, rows: this.s.all(`SELECT ${COLS}, m.files FROM ${where} ${tail.length ? `AND m.n ${opt.up ? ">=" : "<="} ?` : ""} ORDER BY m.n ${opt.up ? "" : "DESC"} LIMIT ?`, ...all, ...tail, opt.limit).map((r) => { const info = JSON.parse(r["info"] as string) as MessageInfo; return { n: r["n"] as number, id: r["id"] as string, at: r["at"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string }, to: [...info.to, ...info.cc].map((p) => p.name || p.address).join(", ").slice(0, 500), subject: r["subject"] as string, preview: r["preview"] as string, size: r["size"] as number, files: r["files"] as number, mine: r["mine"] === 1, place: gone ? "gone" : r["place"] as string, raw: r["raw"] as string }; }) };
    }, a = part("messages", c.sql, false), b = part(this.gone(), ofGone(c.sql), true);
    return { rows: [...a.rows, ...b.rows].sort((x, y) => opt.up ? x.n - y.n : y.n - x.n).slice(0, opt.limit), count: a.count + b.count, bytes: a.bytes + b.bytes, wrong: c.wrong };
  }
  /** What was said beside these emails, for an export. */
  huntNotes(ids: string[]): { id: string; at: number; who: string; text: string; gone: boolean }[] { const seen = new Set<number>(); return ids.slice(0, 1000).flatMap((id) => { const t = one<{ t: number }>(this.s, `SELECT thread t FROM messages WHERE id = ? UNION ALL SELECT m.thread FROM ${this.gone()} m WHERE m.id = ? LIMIT 1`, id, id)?.t; if (t === undefined || seen.has(t)) return []; seen.add(t); return this.talk.forCase(t).map((x) => ({ id, ...x })); }); }
  /** One of them, with what was said beside it. */
  huntOne(h: Span, id: string): { mail: Found; to: Person[]; cc: Person[]; notes: { at: number; who: string; text: string; gone: boolean }[] } | null {
    const r = one<Row>(this.s, `SELECT ${COLS}, m.files, 0 lost FROM messages m WHERE m.id = ? UNION ALL SELECT ${COLS}, m.files, 1 FROM ${this.gone()} m WHERE m.id = ? LIMIT 1`, id, id); if (!r || (r["n"] as number) < (h.first ?? 0) || (r["n"] as number) >= (h.last ?? Number.MAX_SAFE_INTEGER)) return null; const info = JSON.parse(r["info"] as string) as MessageInfo;
    return { to: info.to, cc: info.cc, notes: this.talk.forCase(r["thread"] as number), mail: { n: r["n"] as number, id, at: r["at"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string }, to: "", subject: r["subject"] as string, preview: r["preview"] as string, size: r["size"] as number, files: r["files"] as number, mine: r["mine"] === 1, place: r["lost"] === 1 ? "gone" : r["place"] as string, raw: r["raw"] as string } };
  }
  // ---- taking a bad email back out of every mailbox ----------------------------------------------------------------------------------------
  private ofSender(x: PullAsk): { sql: string; v: Value[] } { const a = x.from.startsWith("@") ? { sql: "substr(from_address, -length(?)) = ?", v: [x.from, x.from] } : { sql: "from_address = ?", v: [x.from] }; return { sql: `mine = 0 AND n >= ? AND ${a.sql}${!x.subject ? "" : this.s.hushed ? " AND n IN (SELECT rowid FROM words WHERE words MATCH ?)" : " AND subject LIKE ? ESCAPE '!'"}`, v: [x.since, ...a.v, ...(!x.subject ? [] : this.s.hushed ? [this.begins("subject", x.subject)] : [`%${x.subject.replace(/[!%_]/g, "!$&")}%`])] }; }
  /** With the lists under lock a word is asked for by its beginning, not by any part of it. */
  private begins(cols: string, words: string): string { return `{${cols}} : "${spaced(words.replace(/"/g, " ")).trim() || "-"}"*`; }
  /** How many emails of this sender lie here and how many were opened. Never what is in them. */
  pullLook(x: PullAsk): { count: number; opened: number; last: number } { const f = this.ofSender(x), r = one<{ c: number; o: number | null; l: number | null }>(this.s, `SELECT count(*) c, sum(read) o, max(at) l FROM messages WHERE ${f.sql} AND place NOT IN ('trash', 'spam')`, ...f.v)!; return { count: r.c, opened: r.o ?? 0, last: r.l ?? 0 }; }
  pull(x: PullAsk, now: number): number { return this.s.tx(() => { this.past.now(now); const f = this.ofSender(x), l = this.s.all<{ n: number; thread: number }>(`SELECT n, thread FROM messages WHERE ${f.sql} AND place NOT IN ('trash', 'spam') LIMIT 5000`, ...f.v); for (const r of l) this.s.run("UPDATE messages SET place = 'spam', wake = NULL, gone_at = ?, info = json_set(info, '$.why', 'pulled') WHERE n = ?", now, r.n); this.lesson(l, "bad", now); this.settle(l.map((r) => r.thread)); return l.length; }); }
  pullBack(x: PullAsk, now: number): number { return this.s.tx(() => { this.past.now(now); const f = this.ofSender(x), l = this.s.all<{ n: number; thread: number }>(`SELECT n, thread FROM messages WHERE ${f.sql} AND place = 'spam' AND json_extract(info, '$.why') = 'pulled' LIMIT 5000`, ...f.v); for (const r of l) this.s.run("UPDATE messages SET place = 'inbox', gone_at = NULL, info = json_set(info, '$.why', '') WHERE n = ?", r.n); this.lesson(l, "good", now); this.settle(l.map((r) => r.thread)); return l.length; }); }
  /** What was pulled back teaches like a report does. Many emails of one sender say the same, so twenty are enough. */
  private lesson(l: { n: number }[], as: "bad" | "good" | "none", now: number): void { for (const r of l.slice(0, 20)) { const id = one<{ id: string }>(this.s, "SELECT id FROM messages WHERE n = ?", r.n)!.id; this.job("learn", `learn:${id}:${now}:${as}`, { family: id, as }, now); } }
  /** The web names of the people this mailbox writes to, newest first; free mail services say nothing about a place. */
  knownPlaces(): string[] { return [...new Set(this.s.all<{ address: string }>("SELECT address FROM known WHERE went > 0 ORDER BY last DESC LIMIT 2000").map((r) => domainOf(r.address)).filter((d) => d && !FREE_MAIL.has(d)))].slice(0, 500); }
  /** What is still open here, for whoever takes this mailbox over: who waits for an answer, what leaves later, which reminders run, and the tasks and dates ahead. */
  unfinished(now: number): Unfinished {
    const row = (r: Row): Unfinished["waiting"]["rows"][number] => ({ id: r["id"] as string, thread: r["thread"] as number, at: r["at"] as number, from: { name: r["from_name"] as string, address: r["from_address"] as string }, subject: r["subject"] as string });
    const OPEN = "FROM lists l JOIN messages m ON m.n = (SELECT max(x.n) FROM messages x WHERE x.thread = l.thread AND x.place NOT IN ('trash', 'spam')) WHERE l.place = 'inbox' AND m.mine = 0 AND m.answered = 0 AND m.closed = 0 AND coalesce(json_extract(m.info, '$.machine'), '') = ''";
    return { waiting: { count: one<{ c: number }>(this.s, `SELECT count(*) c ${OPEN}`)!.c, rows: this.s.all(`SELECT m.id, m.thread, m.at, m.from_name, m.from_address, m.subject ${OPEN} ORDER BY m.at LIMIT 20`).map(row) },
      later: this.letters("waiting", 20).map((l) => ({ id: l.id, due: l.due ?? now, subject: l.letter.subject, to: l.letter.to.map((p) => p.name || p.address).slice(0, 5) })), reminders: this.s.all("SELECT m.id, m.thread, w.due at, m.from_name, m.from_address, m.subject FROM waits w JOIN messages m ON m.id = w.family ORDER BY w.due LIMIT 20").map(row),
      promises: this.vow.open(now, 200).map((v) => ({ id: v.id, thread: v.thread, family: v.family, mine: v.mine, name: v.name, words: v.words, due: v.due })), tasks: this.todo.tasks({ limit: 20 }).map((t) => ({ id: t.id, title: t.title, due: t.due })), events: this.dates.range(now, now + 30 * DAY, {}).filter((e) => !e.secret).slice(0, 20).map((e) => ({ id: e.id, title: e.title, start: e.start, day: e.day })) };
  }

  today(now: number): Today {
    const zone = this.zone(), wall = Math.floor(wallOf(now, zone) / DAY) * DAY, from = momentOf(wall, zone), to = momentOf(wall + DAY, zone), all = this.unfinished(now);
    return { day: wall, waiting: { count: all.waiting.count, rows: all.waiting.rows.slice(0, 8) }, quiet: all.reminders.filter((r) => r.at < to).slice(0, 8), promises: this.promises(now).filter((v) => v.due !== null && v.due < to).slice(0, 12),
      tasks: this.todo.tasks({ from: 0, to: wall + DAY, limit: 40 }).map((t) => ({ id: t.id, title: t.title, due: t.due!, zone: t.zone, late: t.zone ? momentOf(t.due!, t.zone) < now : t.due! < wall })).sort((a, b) => a.due - b.due).slice(0, 12), events: this.dates.range(from, to).slice(0, 12), later: all.later.filter((l) => l.due < to).slice(0, 5),
      calm: one<{ c: number }>(this.s, "SELECT count(*) c FROM lists WHERE place IN ('t:offers', 't:social', 't:forums') AND unread > 0")!.c, at: this.get("morning", null as number | null), vows: this.vowsOn() };
  }
  /** Says the page every day at this minute, or never. A day with nothing on it is not said. */
  setMorning(at: number | null, now: number): void { need(at === null || Number.isInteger(at) && at >= 0 && at < 1440, "time_wrong"); this.set("morning", at); this.set("morning_next", at === null ? null : this.nextMorning(at, now)); }
  private nextMorning(at: number, now: number): number { const zone = this.zone(), wall = Math.floor(wallOf(now, zone) / DAY) * DAY + at * 60_000, t = momentOf(wall, zone); return t > now ? t : momentOf(wall + DAY, zone); }
  private morning(now: number): void {
    const next = this.get("morning_next", null as number | null), at = this.get("morning", null as number | null); if (next === null || at === null || next > now) return; this.set("morning_next", this.nextMorning(at, now)); if (now - next > 6 * 3_600_000) return;
    const t = this.today(now); if (t.waiting.count + t.quiet.length + t.promises.length + t.tasks.length + t.events.length) this.job("ring", `today:${t.day}`, { today: true }, now);
  }

  // ---- when the mailbox is open, who is on duty, and how long people wait --------------------------------------------------------------------
  clock(now: number): { clock: Clock; duty: string[]; next: number | null; off: { person: string; first: number; last: number }[] } { return { clock: this.rota.clock, duty: this.rota.onDuty(now), next: this.rota.nextDuty(now), off: this.rota.off.filter((o) => o.last >= Math.floor(wallOf(now, this.zone()) / DAY) * DAY) }; }
  /** Who is away from now on. What waits goes to somebody who is there. */
  setOff(l: { person: string; first: number; last: number }[], now: number): void { this.s.tx(() => { if (this.rota.setOff(l)) this.handOut(now); }); }
  setClock(c: Clock, now: number): void {
    const open = this.s.all<{ thread: number; family: string; since: number }>("SELECT m.thread, m.id family, (SELECT min(x.at) FROM messages x WHERE x.thread = m.thread AND x.mine = 0 AND x.n > coalesce((SELECT max(y.n) FROM messages y WHERE y.thread = m.thread AND y.mine = 1), 0)) since FROM lists l JOIN messages m ON m.n = (SELECT max(z.n) FROM messages z WHERE z.thread = l.thread AND z.place NOT IN ('trash', 'spam')) WHERE l.place = 'inbox' AND m.mine = 0 AND m.answered = 0 AND m.closed = 0 AND coalesce(json_extract(m.info, '$.machine'), '') = '' AND coalesce(json_extract(m.info, '$.list'), '') = '' LIMIT 5000");
    this.s.tx(() => { this.rota.set(c, open); this.handOut(now); });
  }
  /** Who waits for an answer, with the least time left first, and how well the word was kept in the last 30 days. */
  waitingList(now: number, limit = 50): { count: number; late: number; rows: (Waiter & { subject: string; from: Person; given: Given | null })[]; kept: Kept } {
    const w = this.rota.waiting(now, limit), given = this.talk.onThreads(w.rows.map((r) => r.thread)); return { count: w.count, late: w.late, kept: this.rota.report(30, now), rows: w.rows.map((r) => { const m = one<{ subject: string; from_name: string; from_address: string }>(this.s, "SELECT subject, from_name, from_address FROM messages WHERE id = ?", r.family); return { ...r, subject: m?.subject ?? "", from: { name: m?.from_name ?? "", address: m?.from_address ?? "" }, given: given.get(r.thread) ?? null }; }) };
  }
  /** A company message goes out from here: its people are asked for block by block. */
  mustGo(id: string, step: number, now: number, after = ""): void { this.s.tx(() => this.job("must", `must:${id}:${step}`, { id, step, after }, now)); }
  /** One is on its way to this mailbox: it comes at once, or in the morning on this person's own clock. */
  mustDue(id: string, morning: boolean, now: number): void { let at = now; if (morning) { const z = this.zone(), day = Math.floor(wallOf(now, z) / DAY) * DAY, hour = 3_600_000, eight = momentOf(day + 8 * hour, z); at = now < eight ? eight : now < momentOf(day + 17 * hour, z) ? now : momentOf(day + DAY + 8 * hour, z); } this.s.tx(() => this.job("must_mine", `must_mine:${id}`, { id }, at)); }
  /** One more look at the names that look like ours. */
  alikeGo(step: number, now: number): void { this.s.tx(() => this.job("alike", `alike:${Math.floor(now / DAY)}:${step}`, { step }, now)); }
  /** A practice of the company sets out from here, block by block. */
  drillGo(id: string, step: number, now: number, after = ""): void { this.s.tx(() => this.job("drill", `drill:${id}:${step}`, { id, step, after }, now)); }
  /** One comes to this mailbox on one of the next working days, at an hour people work, on this person's own clock. The day and the minute follow from the number, so asking twice gives the same. */
  drillDue(id: string, days: number, now: number): void {
    let h = 2166136261; for (const c of `${id}/${this.id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h = Math.imul(h ^ h >>> 15, 2246822507) >>> 0; h = (h ^ h >>> 13) >>> 0; const z = this.zone(), today = Math.floor(wallOf(now, z) / DAY) * DAY; let day = today, left = h % days; const minute = 540 + Math.floor(h / days) % 450, at = (): number => momentOf(day + minute * 60_000, z), free = (): boolean => { const w = new Date(day).getUTCDay(); return w === 0 || w === 6 || at() <= now; };
    while (free()) day += DAY; while (left-- > 0) { day += DAY; while (free()) day += DAY; } this.s.tx(() => this.job("drill_mine", `drill_mine:${id}`, { id }, at()));
  }
  /** Those who haven't read it are asked again at this time. */
  mustAgain(id: string, n: number, at: number, once = false, after = "", by = 0): void { this.s.tx(() => this.job("must_again", `must_again:${id}:${once ? "now" : "by"}:${n}${after ? `:${after}` : ""}`, { id, n, once, after, by }, at)); }
  /** It comes back to the top of the inbox, unread, and says so. */
  mustBack(family: string, now: number): void { const m = one<{ n: number; thread: number }>(this.s, "SELECT n, thread FROM messages WHERE id = ?", family); if (!m) return; this.s.tx(() => { this.past.now(now); this.s.run("UPDATE messages SET place = 'inbox', wake = NULL, gone_at = NULL, read = 0 WHERE n = ?", m.n); this.settle([m.thread]); this.job("alert", `alert:must:${family}:${Math.floor(now / 60_000)}`, { family, vip: true }, now); }); }
  waitOf(thread: number, now: number): Waiter | null { return this.rota.of(thread, now); }
  /** Who hears about this conversation: the one who holds it and works now, otherwise everybody on duty; when nobody works, the next ones when they come. */
  private callers(thread: number, now: number): { people?: string[]; at: number } {
    if (!this.rota.clock.shifts.length) return { at: now }; const g = this.talk.given(thread), duty = this.rota.onDuty(now); if (g && g.state !== "done" && duty.includes(g.person)) return { people: [g.person], at: now }; if (duty.length) return { people: duty, at: now };
    const next = this.rota.nextDuty(now); return next === null ? { at: now } : { people: this.rota.onDuty(next), at: next };
  }
  /** Gives each waiting conversation that nobody holds to the person on duty who has the fewest. */
  private handOut(now: number): void {
    const c = this.rota.clock; if (!c.on || !c.turns) return; const duty = this.rota.onDuty(now); if (!duty.length) return; const load = new Map(duty.map((p) => [p, this.talk.of(p, ["open"]).length]));
    for (const r of this.s.all<{ thread: number }>("SELECT c.thread FROM clocks c LEFT JOIN given g ON g.thread = c.thread WHERE g.thread IS NULL ORDER BY c.due LIMIT 500")) { const p = [...load].sort((a, b) => a[1] - b[1] || duty.indexOf(a[0]) - duty.indexOf(b[0]))[0]![0]; this.talk.give(r.thread, p, "", now); load.set(p, load.get(p)! + 1); }
  }
  private clockTurns(now: number): void {
    for (const r of this.rota.calls(now)) { const g = this.talk.given(r.thread), c = this.callers(r.thread, now), people = r.late ? undefined : c.at === now ? c.people : g ? [g.person] : undefined; this.job("ring", `clock:${r.thread}:${r.family}:${r.late ? "late" : "soon"}`, { mail: r.family, ...(people ? { people } : {}) }, now); }
    this.handOut(now); this.rota.tidy(now); this.asks.tidy(now); for (const key of this.locks.tidy(now)) this.job("files", `files:${key}:${now}`, { key }, now);
  }
  private nextTurn(): number | null { const c = this.rota.clock; return c.on && c.turns && one(this.s, "SELECT 1 FROM clocks c LEFT JOIN given g ON g.thread = c.thread WHERE g.thread IS NULL") ? this.rota.nextDuty(this.get("clock_now", 0)) : null; }

  /** What the clock does: snoozed emails come back, old trash and spam go, finished jobs are forgotten. */
  tick(now: number): { woke: number; gone: number } {
    return this.s.tx(() => { this.past.now(now);
      const wake = this.s.all<{ n: number; thread: number }>("SELECT n, thread FROM messages WHERE wake IS NOT NULL AND wake <= ? LIMIT 5000", now);
      for (const w of wake) this.s.run("UPDATE messages SET place = 'inbox', wake = NULL, read = 0 WHERE n = ?", w.n);
      const old = this.s.all<{ n: number; thread: number }>("SELECT n, thread FROM messages WHERE gone_at IS NOT NULL AND gone_at <= ? LIMIT 5000", now - TRASH_DAYS * DAY);
      for (const o of old) this.forget(o.n, now);
      const over = this.s.all<{ n: number }>("SELECT n FROM codes WHERE due <= ? LIMIT 5000", now), used: { n: number; thread: number }[] = [], clear = this.clearsCodes(); for (const { n } of over) { const m = clear ? one<{ thread: number }>(this.s, "SELECT thread FROM messages WHERE n = ? AND mine = 0 AND star = 0 AND pin = 0 AND place IN ('inbox', 'archive') AND NOT EXISTS (SELECT 1 FROM message_labels WHERE message = ?)", n, n) : undefined; if (m) { this.s.run("UPDATE messages SET place = 'trash', gone_at = ? WHERE n = ?", now, n); used.push({ n, thread: m.thread }); } this.s.run("DELETE FROM codes WHERE n = ?", n); }
      const quiet = this.s.all<{ thread: number; family: string }>("SELECT thread, family FROM waits WHERE late = 0 AND due <= ? LIMIT 5000", now); for (const q of quiet) { const m = one<{ n: number }>(this.s, "SELECT n FROM messages WHERE thread = ? AND place IN ('inbox', 'archive', 'snoozed') ORDER BY n DESC LIMIT 1", q.thread); if (!m) { this.s.run("DELETE FROM waits WHERE thread = ?", q.thread); continue; } this.s.run("UPDATE waits SET late = 1 WHERE thread = ?", q.thread); this.s.run("UPDATE messages SET place = 'inbox', wake = NULL, read = 0 WHERE n = ?", m.n); this.job("alert", `alert:quiet:${q.thread}:${now}`, { family: q.family, vip: false }, now); }
      for (const r of this.dates.rings(now)) this.job("ring", `ring:${r.id}:${r.start}:${r.minutes}`, { id: r.id, at: r.at, start: r.start }, now);
      this.set("clock_now", now); this.clockTurns(now); this.morning(now); for (const r of this.vow.rings(now)) this.job("ring", `vow:${r.id}:${now}`, { mail: r.family }, now); this.vow.tidy(now); this.moves.tidy(now); this.joint.tidy(now); this.books.tidy(now);
      for (const r of this.todo.rings(now)) this.job("ring", `task:${r.id}:${r.due}`, { task: r.id }, now);
      this.settle([...wake, ...old, ...used, ...quiet].map((x) => x.thread));
      this.s.run("DELETE FROM taken WHERE at < ?", now - 60 * DAY); this.s.run("DELETE FROM went WHERE day < ?", Math.floor(now / DAY) - 40); this.s.run("DELETE FROM answers WHERE at < ?", now - 90 * DAY); this.s.run("DELETE FROM gone WHERE at < ?", now - 90 * DAY); this.s.run("DELETE FROM undo WHERE at < ?", now - UNDO_MS); this.s.run("DELETE FROM jobs WHERE state = 'done' AND due < ?", now - 30 * DAY);
      return { woke: wake.length, gone: old.length };
    });
  }
  /** When this mailbox next has something to do, or null. */
  nextWake(): number | null { const t = [one<{ t: number | null }>(this.s, "SELECT min(due) t FROM jobs WHERE state = 'open'")!.t, one<{ t: number | null }>(this.s, "SELECT min(wake) t FROM messages WHERE wake IS NOT NULL")!.t, one<{ t: number | null }>(this.s, "SELECT min(due) t FROM codes")!.t, one<{ t: number | null }>(this.s, "SELECT min(due) t FROM waits WHERE late = 0")!.t, this.dates.nextRing(), this.todo.nextRing(), this.vow.nextRing(), this.rota.nextCall(), this.nextTurn(), this.get("morning_next", null as number | null), (one<{ t: number | null }>(this.s, "SELECT min(gone_at) t FROM messages WHERE gone_at IS NOT NULL")!.t ?? Infinity) + TRASH_DAYS * DAY].filter((x): x is number => x !== null && Number.isFinite(x)); return t.length ? Math.min(...t) : null; }
}
