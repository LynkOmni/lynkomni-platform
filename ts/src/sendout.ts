/** Sending a finished result (owner rule 2026-12-02): by email to anyone the business chooses, or as a card in a LynkChat
 *  conversation with one of its customers. A device only asks: the file is kept in LynkFiles under its record (DocumentFiled may
 *  come from a device) and the message goes through the message system as the register's "document" kind (email) or the chat
 *  register's card for that result (statement or report), carrying a link that ends, never the file itself. States are the five:
 *  the device writes queued (offline) and sent; accepted, confirmed and failed come only from the cloud. Words: of_send_* in web/office. */
import type { OutputKind } from "./outputs.js";

export type SendWay = "email" | "chat";
export type SendState = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export const SEND_FILES: readonly Exclude<OutputKind, "print">[] = ["pdf", "docx", "xlsx", "csv"];
export interface SendItem { id: string; page: string; file: Exclude<OutputKind, "print">; way: SendWay; to: string; card: "statement" | "report" | null; state: SendState }
export interface SendAsk { page: string; file: string; way: SendWay; to: string; card?: "statement" | "report" | null; online: boolean }

/** A plain first check of an email address (the shared email field checks it further while it is typed). */
export const sendEmailOk = (s: string): boolean => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s.trim());

export class SendOut {
  items: SendItem[] = [];
  private seq = 0;
  /** Asks to send; returns a word key saying why not, or null. Nothing is sent before the person presses Send. */
  ask(a: SendAsk): string | null {
    if (!(SEND_FILES as readonly string[]).includes(a.file)) return "of_send_why_file";
    const to = a.to.trim();
    if (a.way === "email" && !sendEmailOk(to)) return "of_send_why_email";
    if (a.way === "chat" && (!to || !a.card)) return "of_send_why_chat";
    this.items.unshift({ id: `s${++this.seq}`, page: a.page, file: a.file as SendItem["file"], way: a.way, to, card: a.way === "chat" ? a.card ?? null : null, state: a.online ? "sent" : "queued" });
    return null;
  }
  /** The connection came back: what waited is sent now (the cloud then writes accepted, confirmed or failed). */
  online(): number { let n = 0; for (const i of this.items) if (i.state === "queued") { i.state = "sent"; n++; } return n; }
  /** The cloud's answer for one item (sandbox cloud in the emulators; never written by the device itself). */
  cloudAnswer(id: string, state: Extract<SendState, "accepted" | "confirmed" | "failed">): void {
    const i = this.items.find((x) => x.id === id);
    if (i && i.state !== "queued") i.state = state;
  }
}
