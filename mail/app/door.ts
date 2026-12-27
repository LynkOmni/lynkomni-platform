/** What a mail screen needs from the engine, and nothing more. The real app reaches it over the network; the sample keeps it in the page. */
export interface Who { name: string; email: string }
export interface FileChip { name: string; size: number; kind: "doc" | "picture" | "sheet" | "film" | "program"; link?: string }
export interface Msg { id: string; from: Who; to: Who[]; cc: Who[]; at: number; html: string; designed: boolean; pictures: number; files: FileChip[]; proven: "yes" | "no" | "own"; warn: "" | "false_link" | "not_who"; auto: boolean }
export type Place = "inbox" | "snoozed" | "sent" | "drafts" | "scheduled" | "spam" | "trash" | "archive";
export interface Conv { id: string; box: string; subject: string; place: Place; labels: string[]; star: boolean; unread: boolean; muted: boolean; until: number; msgs: Msg[]; way: string[]; holder: string; answered: string; draft: string }
export interface Box { id: string; name: string; email: string; shared: boolean }
export interface Draft { id: string; box: string; to: string[]; cc: string[]; bcc: string[]; subject: string; html: string; files: FileChip[]; reply: string; at: number }
/** Something the engine tells the screen while it is open. */
export interface News { kind: "mail" | "failed" | "seen" | "sign_in"; conv: string; who: Who; title: string; at: number }
export type Act = "archive" | "trash" | "spam" | "inbox" | "read" | "unread" | "star" | "unstar" | "mute" | "unmute" | "take" | "leave" | { snooze: number } | { label: string; on: boolean };
export interface Door {
  me: Who; boxes(): Box[]; labels(): string[]; people(): Who[];
  list(box: string, place: string, query: string): Conv[]; one(id: string): Conv | null; unread(box: string, place: string): number; space(): { used: number; all: number };
  /** Does something to many conversations at once and gives back how to undo it. */
  act(ids: string[], a: Act): () => void;
  vip(email: string): boolean; setVip(email: string, on: boolean): void; news(tell: (n: News) => void): void;
  save(d: Draft): void; draft(id: string): Draft | null; drop(id: string): void;
  /** Sends now or later; what comes back takes the email back while it still waits. */
  send(d: Draft, at: number, wait: number): () => Draft;
}
