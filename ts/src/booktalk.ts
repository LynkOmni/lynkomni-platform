/** Messages between a guest and the business about one booking, at a desk (section 8; blueprint 64 and 74; services/booking_talk.py). Drawn by the one chat part (ts/src/chatview.ts).
 *  The desk writes in the business's name. LynkAssist only drafts, from this booking's own facts, and a person reads, changes and sends it. */
import type { Bk, LiveBooking } from "./booklive.js";
import { CHAT } from "./chat.generated.js";
import type { BtTalk } from "./bookplus.js";
import type { ChatRegister } from "./chat.js";
import { prepareSend, threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";

export interface BtHost { t: (k: string, v?: Record<string, string | number>) => string; e: (s: unknown) => string; icon: (id: string) => string; chip?: (s: "queued") => string; clock: (t: number) => string; online: () => boolean; money: (n: number, c: string) => string; when: (b: Bk) => string; name: (service: string) => string; now: () => number; btn: (act: string, word: string, kind?: "primary" | "secondary" | "link") => string }
const BT_REG = CHAT as unknown as ChatRegister;
/** What LynkAssist can answer from a booking alone. */
export const BT_ASKS = ["when", "price", "cancel"] as const;
export type BtAsk = (typeof BT_ASKS)[number];
const BT_WORD: Record<BtAsk, string> = { when: "gl_col_when", price: "of_price", cancel: "bo_cancelling" };

/** Only what the booking itself says, with the same figures the guest sees on the ticket. */
export function btDraft(h: Pick<BtHost, "t" | "money" | "when" | "name" | "now">, B: LiveBooking, b: Bk, ask: BtAsk): string {
  const { t } = h, m = (n: number): string => h.money(n, b.quote.currency), in_ = b.paid.reduce((n, p) => n + p.amount, 0) - b.back.reduce((n, p) => n + p.amount, 0);
  if (ask === "when") return `${h.name(b.service)}: ${h.when(b)}`; if (ask === "price") return `${t("of_total")}: ${m(b.quote.total)}. ${t("bo_paid")}: ${m(in_)}.${b.quote.total > in_ ? ` ${t("bo_to_pay")}: ${m(b.quote.total - in_)}.` : ""}`;
  const free = b.quote.free_until; return free !== null && h.now() <= free ? t("bo_free_until", { time: h.when({ ...b, from: free, to: free }) }) : b.quote.late_fee ? `${t("bo_late_fee")}: ${m(b.quote.late_fee)}` : t("bo_never_free");
}
export class BookTalk {
  draft = ""; warn: readonly string[] = []; private details = ""; constructor(private h: BtHost) {}
  /** The whole conversation of one booking, with its writing line. */
  html(id: string, x: BtTalk, title: string, open: boolean): string {
    const { t, e } = this.h, look: ChatLook = { t, icon: this.h.icon, chip: (s) => (s === "queued" && this.h.chip ? this.h.chip("queued") : e(t(`ch_state_${s}`))), clock: (at) => this.h.clock(at / 1000) } as ChatLook, on = this.h.online();
    const msgs = x.list.map((l): ChatMsg => ({ id: l.key, author: l.from === "desk" ? "business" : "customer", out: l.from === "desk", text: l.words, at: l.t * 1000, state: l.waits ? "queued" : "accepted", times: { written: l.t * 1000 } }));
    const help = `<p class="note">${e(t("bo_t_how"))}</p><div class="acl-acts">${BT_ASKS.map((a) => this.h.btn(`talkask:${id}~${a}`, BT_WORD[a])).join("")}</div>`, all = threadHtml(BT_REG, look, { id, kind: "customer_business", title, side: "internal", msgs, online: on, queued: x.list.filter((l) => l.waits).length, teamView: true, draft: this.draft, draftHint: t("bo_t_hint"), warning: this.warn, act: "of:bo:tk", beforeCompose: open ? help : "", ...(this.details ? { details: this.details } : {}) });
    // a booking's messages are words only: no file and no voice; writing ends a while after the visit
    const only = all.replace(/<button[^>]*data-act="of:bo:tk:(?:record|attach)"[^]*?<\/button>/g, "").replace('id="chIn" data-in="chat"', 'id="bo_tk" data-in="of:bo:f:tk"'); return open ? only : `${only.replace(/<div class="ch-compose"[^]*?<\/div>/, "")}<p class="note">${e(t("bo_t_over"))}</p>`;
  }
  /** What may be sent now; card numbers and codes are hidden first, and the writer is told. */
  send(what: string): string | null { const r = prepareSend(BT_REG, this.h.t, this.draft); if (!r.text) return null; if (r.found.length && what !== "sendmasked") { this.warn = r.found; return null; } this.warn = []; this.draft = ""; return r.text; }
  act(what: string, v: string): void { if (what === "details") this.details = this.details === v ? "" : v; else if (what === "closedetails") this.details = ""; else if (what === "edit") this.warn = []; }
}
