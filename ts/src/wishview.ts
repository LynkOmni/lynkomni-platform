/** What people want from a place to hire before they book (LynkBooking section 8; blueprint 64.12.12), on the day page of BookView: a price of its own, and a look at the place first. The usual
 *  price stands beside it, a time that is taken meanwhile says so, and nothing is held before the yes. Words bo_ws_ (web/office). The cloud's side is services/booking_wishes.py. */
import type { BdWish } from "./bookcloud.js";
import type { BookView } from "./bookview.js";

/** What a sample customer asks for. */
export const WS_EG = "bc_wi_eg";
const wsEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export class WishView {
  constructor(private v: BookView) {}
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  /** Nothing when nobody waits. */
  html(): string {
    const v = this.v, l = v.more.wishes.filter((w) => ["asked", "offered"].includes(w.state) && w.start > v.booking.now()); return l.length ? v.section(this.t("bo_ws_title"), `<ul class="rows">${l.map((w) => this.one(w)).join("")}</ul>`) : "";
  }
  private one(w: BdWish): string {
    const v = this.v, B = v.booking, s = B.service(w.service), look = w.kind === "visit", cur = s?.currency ?? "", q = s && !look ? B.quote(s.id, { start: w.start, minutes: w.minutes, guests: w.guests }) : "", facts = [s?.name ?? "", v.when(w.start), this.t("bo_ws_minutes", { n: v.digits(w.minutes) }), `${this.t("bo_guests")}: ${v.digits(w.guests)}`].join(" · "), note = (x: string, own = false): string => `<br><span class="note"${own ? ' data-names="off"' : ""}>${wsEsc(x)}</span>`;
    const head = `<li><span><strong data-names="off">${wsEsc(w.customer ?? "")}</strong> · ${wsEsc(this.t(look ? "bo_ws_look" : "bo_ws_ask"))}${note(facts)}${w.words ? note(w.words, true) : ""}${typeof q === "object" ? note(this.t("bo_ws_usual", { amount: v.money(q.total, cur) })) : ""}${w.state === "offered" ? note(w.until ? this.t("bo_ws_held", { amount: v.money(w.total, cur), time: v.when(w.until) }) : v.money(w.total, cur)) : ""}</span></li>`; if (w.state !== "asked") return head;
    return `${head}<li><div class="acl-form">${w.free && !look ? v.field(`wsn_${w.id}`, "bo_ws_total", "200") : ""}${v.field(`wsw_${w.id}`, "bo_ws_word", this.t(look ? "bo_ws_eg_look" : "bo_ws_eg_price"))}</div>${w.free ? "" : `<p class="note">${wsEsc(this.t("bo_ws_taken"))}</p>`}${v.acts(w.free ? v.btn(`wsyes:${w.id}`, look ? "bo_ws_yes" : "bo_sr_offer", "primary") : "", v.btn(`wsno:${w.id}`, "bo_ws_no"))}</li>`;
  }
  act(k: string, x: string[]): boolean {
    if (k !== "wsyes" && k !== "wsno") return false; const v = this.v, id = x[0] ?? "", w = v.more.wishes.find((y) => y.id === id), word = v.f[`wsw_${id}`] ?? ""; if (!w) return true;
    if (v.said(k === "wsno" ? v.more.wishNo(id, word, v.who) : v.more.wishYes(id, w.kind === "visit" ? 0 : v.minor(v.f[`wsn_${id}`] ?? "") ?? 0, word, v.who), "bo_ws_sent")) { delete v.f[`wsw_${id}`]; delete v.f[`wsn_${id}`]; } return true;
  }
}
