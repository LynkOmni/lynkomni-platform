/** What a mail screen needs from the engine, and nothing more. The real app reaches it over the network; the sample keeps it in the page. */
import type { Invited } from "../src/diary.js";
import type { FactCard } from "../src/card.js"; import type { Question } from "../src/letter.js"; import type { Money } from "../src/money.js"; import type { Reader } from "../src/merge.js";
export interface Who { name: string; email: string }
/** Where a sent email is for one person, and why it did not arrive. */
export interface Trip { address: string; state: "going" | "late" | "there" | "refused"; why: "" | "nobody" | "full" | "large" | "blocked" | "late" | "other" | "proof" | "spam" | "fast" | "rule"; at?: number; /** When they said they read it, and when it was taken back from them. */ seen?: number; back?: number; hidden?: boolean; words?: string }
export interface FileChip { name: string; size: number; kind: "doc" | "picture" | "sheet" | "film" | "sound" | "program"; link?: string; type?: string; /** A picture that stands in the words has a name there. */ cid?: string; /** On its way up. */ going?: boolean; done?: number }
export interface Way { locked: boolean | null; by: string; seals: string[]; spf: string; dkim: string; dmarc: string }
/** Where an email stands on the ladder: the mailboxes that hold it from the bottom up, who did something with it, and whom the clock calls next. */
export interface Standing { rows: { address: string; name: string; here: boolean; place: string; did: { what: string; who: string; at: number } | null; called: number | null }[]; next: { to: string; at: number }[] }
/** A lock as it is chosen for an email. The password is here only until it is saved. */
export interface LockSet { how: "code" | "password"; days: number; hint: string; set: boolean; password?: string; /** The words of the notice, in the language of the app. */ say?: Record<string, string> }
/** A question to everybody an email goes to, while it is written. */
export interface PollSet { question: string; choices: string[]; several: boolean; secret: boolean; open: boolean; days: number; /** The words that travel with it, in the language of the app. */ say?: Record<string, string>; tongue?: string }
/** What became of a locked email that was sent. */
export interface LockSeen { how: "code" | "password"; hint: string; at: number; ends: number; over: boolean; called: boolean; used: number; last: number | null; people: { address: string; first: number | null; last: number | null }[] }
/** What an email became in another service of the business. */
export interface Made { kind: string; number: string; link: string; at: number; who: string }
export interface Msg { made?: Made[]; /** The person blocked this sender. */ blocked?: boolean; /** A letter on paper: who put it in, and when. */ paper?: { by: string; at: number }; /** An alert of another service, here because the company sends its kind to this mailbox. */ turn?: string; /** Sent locked: only a notice travelled. */ lock?: LockSeen; /** A question to answer in the email itself, or the result under one's own. */ poll?: import("../src/poll.js").PollSeen; standing?: Standing; /** The company asks to confirm that this was read: whether it is for me, and when I said so. */ must?: { id: string; mine: boolean; read: number | null; over: boolean }; /** One small picture as an answer, and who sent it. */ nods?: { emoji: string; address: string; name: string }[]; /** The sender asks to know when it is read, and nobody has answered that yet. */ seen_ask?: boolean; /** The reader is called in by name. */ called?: boolean; id: string; from: Who; to: Who[]; cc: Who[]; at: number; html: string; designed: boolean; pictures: number; files: FileChip[]; proven: "yes" | "no" | "own"; warn: "" | "false_link" | "not_who" | "pulled" | "by_rule"; auto: boolean; /** The address this sender could be mistaken for, or the usual one of the person whose name they use. */ near?: { address: string; by: "name" | "look" }; /** An invitation in it, held against the calendar. */ invite?: Invited | null; /** Why it went to spam. */ signs?: string[]; /** Orders, bills, parcels and bookings in it, from a proven sender. */ cards?: FactCard[]; /** Where an answer goes, when the sender asked for another place. */ reply?: Who[]; /** A newsletter from a proven sender, which one tap stops. */ stops?: boolean; /** How it came: over a locked line or not (null when nobody can say), which domain handed it over, which signed it, and the three checks. */ way?: Way; /** A sign-in code found in it, while it may still work. */ code?: string; /** Where it asks to be paid, and whether that changed. */ money?: Money; /** Pictures inside the email that wait on a weak connection. */ waits?: { n: number; bytes: number }; /** How large all its pictures are, once the person asked. */ weight?: { n: number; bytes: number; more: boolean } }
export type Place = "inbox" | "snoozed" | "sent" | "drafts" | "scheduled" | "spam" | "trash" | "archive" | "door";
export interface Conv { /** They read and write another language: every answer in this talk goes out in it, with the original below. */ tongue?: string; /** Kept at the top of its list. */ pin?: boolean; /** Whoever takes care of it: waiting for somebody, or done. */ state?: "open" | "waiting" | "done"; /** Asked to come back when nobody answers. */ waits?: { since: number; due: number; late: boolean } | null; /** The file the searched words stood in. */ found?: string; /** How many notes lie beside it. */ notes?: number; /** The number the help desk gave it. */ ticket?: string; id: string; box: string; subject: string; place: Place; labels: string[]; star: boolean; unread: boolean; muted: boolean; until: number; msgs: Msg[]; way: string[]; holder: string; answered: string; draft: string }
export interface Box { id: string; name: string; email: string; shared: boolean; /** Who handed it over lately, while its list of open things is still new. */ hand?: string }
/** The name of every mailbox at once, in one list. */
export const EVERY = "*";
/** The people one email goes to, each alone. */
export interface Crowd { /** The name of the file it came from, or nothing. */ from: string; people: Reader[]; /** The headings that can stand in the email. */ columns: string[] }
/** What is known about a draft that others write in too. Not `ours`: it belongs to somebody else's mailbox, and they send it. */
export interface Along { at: string; ours: boolean; name: string; address: string }
/** What a company calls itself, with its logo for a light and a dark screen. Not `both`: one logo stands for the two. */
export interface Worn { name: string; light: string; dark: string; both: boolean }
export interface Draft { /** Written along in somebody else's mailbox: they send it. */ with?: Along; /** Already put into the reader's language (or left as it is on purpose), and the words from before. */ spoken?: string; before?: string; /** Only a notice with a link travels. */ lock?: LockSet; /** A question to everybody it goes to. */ poll?: PollSet; /** Asks the readers to say when they have read it. */ receipt?: boolean; id: string; box: string; to: string[]; cc: string[]; bcc: string[]; subject: string; html: string; files: FileChip[]; reply: string; at: number; /** The signature chosen for this email; left out means the one the address always uses, empty means none. */ sign?: string; /** Sent again and again, until it is called back. */ every?: "day" | "week" | "month"; /** Comes back when nobody answered this long after it left. */ remind?: number; /** One email to each of these people, instead of to. */ crowd?: Crowd }
/** Something the engine tells the screen while it is open. */
export interface News { kind: "mail" | "failed" | "seen" | "sign_in"; conv: string; who: Who; title: string; at: number }
export type Act = "archive" | "trash" | "spam" | "inbox" | "read" | "unread" | "star" | "unstar" | "mute" | "unmute" | "delete" | "pin" | "unpin" | "take" | "leave" | { snooze: number } | { label: string; on: boolean };
export interface Knock { name: string; opens: number; open: boolean }
export interface Door {
  /** The language the other side of this talk reads and writes; empty ends it. */ tongue?(conv: string, to: string): Promise<Answer>;
  /** One file into the store, before anything is made of it. */ up?(box: string, b: Blob): Promise<Answer>;
  /** The bytes of a sound, to be played here. */ sound?(href: string): Promise<Uint8Array | null>; /** What is said in a sound of this device, as words. */ hear?(d: Draft, f: File, lang: string): Promise<Answer>;
  /** Somebody they trust asked to read this mailbox, or reads it by now. */ knock?(): Knock | null; /** Ends such a request. */ calm?(): Promise<Answer>;
  /** An email can become an order, a bill, a booking, a ticket or a task here. */ works?(): boolean;
  /** Answers the question in an email. */ vote?(msg: string, choices: number[]): Promise<Answer>; /** Ends one's own question now. */ pollEnd?(msg: string): Promise<Answer>; /** Asks the ones who haven't answered once more. */ pollAgain?(msg: string): Promise<Answer>;
  /** Ends the lock of a sent email at once. */ unlock?(msg: string): Promise<Answer>;
  /** Only over a real connection: still on its way, how many lines are wanted, the pictures of one email, and a file for a draft (what comes back is its key). */
  loading?(box: string, place: string, query: string): boolean; want?(n: number): void; pictures?(msg: string): Promise<void>; attach?(d: Draft, b: File, step: (part: number) => void): Promise<string>; /** Puts one file into the store of a mailbox (by its name on the server), without an email around it. */ bring?(box: string, b: File, step: (part: number) => void): Promise<string>; /** Emails out of a saved file, a few at a time; `n`: so many of the file are up with these. */ pour?(box: string, id: string, b: Uint8Array, n: number): Promise<Answer>; opening?(id: string): boolean; look?(): Promise<void>; /** The mailbox's name on the server, and fetching its labels again after they changed. */ real?(box: string): string; relabel?(): Promise<void>; /** Whether this person may run the company's mail. */ runs?(): boolean;
  /** How pictures are liked and whether the connection is weak; whether it proved slow by itself; and how large the pictures of one email are. */ like?(x: { pictures: boolean; light: boolean }): void; slow?(): boolean; weigh?(msg: string): Promise<void>;
  /** Where an email this person sent is now, person by person. */ way?(msg: string): Promise<Trip[]>;
  /** What is in one file of an email: its words, lists and tables. */ peek?(f: FileChip): Promise<Answer>;
  /** Opens the way to one email by the mailbox and name an alert carries, and says its conversation. */ reach?(at: string): Promise<string>; /** Looks for new mail now. */ look?(): Promise<void>;
  /** Does what one saved step says, and gives back how to undo it. */ step?(ids: string[], s: Quick): () => void; /** How the inbox of a mailbox is laid out, known from the start so nothing moves while the page opens. */ sorted?(box: string): { how: "tabs" | "first" | "plain"; tabs: string[] } | undefined; /** Fetches the lists again: something about how they are sorted changed. */ again?(): void; /** Asks now whether new email has come. */ look?(): Promise<void>; /** How a mailbox knows this conversation. */ thread?(id: string): number;
  /** Where one email can be fetched as a file. */ whole?(msg: string): string;
  /** What is asked before an email leaves; the answer may take a moment. */ check?(d: Draft): Question[] | Promise<Question[]>; /** Keeps a draft now and says its name on the server; and forgets it here, once it has become something else. */ letter?(d: Draft): Promise<string>; forget?(id: string): void;
  /** Comes back at that time when nobody answers; null ends the waiting. */ remind?(id: string, at: number | null): Promise<void>; /** A person checked the account an email names, or found that it is a trick. */ money?(msg: string, right: boolean): Promise<boolean>;
  me: Who; boxes(): Box[]; labels(): string[]; people(): Who[];
  list(box: string, place: string, query: string): Conv[]; one(id: string): Conv | null; unread(box: string, place: string): number; space(): { used: number; all: number };
  /** Does something to many conversations at once and gives back how to undo it. */
  act(ids: string[], a: Act): () => void;
  vip(email: string): boolean; setVip(email: string, on: boolean): void; block(box: string, email: string, on: boolean): void; news(tell: (n: News) => void): void;
  /** The name of a draft on the server, or "" before it was saved. */ sid?(id: string): string;
  save(d: Draft): void; draft(id: string): Draft | null; drop(id: string): void;
  /** Opens a draft by its name on the server. */ drafted?(box: string, id: string): Promise<Draft | null>;
  /** Puts one small picture under an email, or takes it away while it has not left. */ nod?(msg: string, emoji: string, on: boolean, say: string): Promise<Answer>; /** Says that a message of the company was read. */ confirm?(id: string): Promise<Answer>; /** Tells the sender that it was read, or not. */ saw?(msg: string, yes: boolean): Promise<Answer>; /** Takes a sent email out of the mailboxes where nobody opened it yet. */ recall?(msg: string): Promise<Answer>;
  /** Stops an email that was to go out later, and gives it back as a draft. */ unplan?(id: string): Promise<Draft | null>;
  /** Sends now or later; what comes back takes the email back while it still waits. */
  send(d: Draft, at: number, wait: number): () => Draft;
}
export interface Answer { v?: unknown; error?: string; detail?: string }
export interface Quick { id: string; name: string; does: { do: string; label?: number; when?: string; person?: string }[] }
export type Ask = (name: string, args?: Record<string, unknown>) => Promise<Answer>;
/** The words of an email without its styling, for the one line in a list. */
export const clean = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
export const snippet = (c: Conv): string => clean(c.msgs.at(-1)?.html ?? "");
