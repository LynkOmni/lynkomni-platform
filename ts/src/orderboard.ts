/** The order board of LynkPOS (build section 13, rows 72.9 and 73.9): which orders are being prepared and which are ready to
 *  collect, by number only. Rules only in catalog/order-board.v1.json. The till and the kitchen say what happened (ObFact, over the
 *  shop's own network, so no internet is needed); the board never decides anything itself. A fact may come twice or in the wrong
 *  order: the outcome is the same. Never a name, a phone number, an item or a price. */
import { ORDER_BOARD } from "./orderboard.generated.js";

export type ObWhat = "placed" | "ready" | "not_ready" | "collected" | "cancelled" | "call" | "back";
/** One fact from a till or the kitchen: its own number (id) makes a repeat harmless. */
export interface ObFact { id: string; order: string; what: ObWhat; at: number; number?: string }
export interface ObOrder { order: string; number: string; at: number; readyAt: number | null; state: "preparing" | "ready"; calls: number; calledAt: number | null }
export interface ObView { preparing: string[]; ready: string[]; missed: string[]; pages: number; page: number; wait: number | null; fresh: boolean; call: { number: string; key: string } | null }

const OB = ORDER_BOARD, OBMIN = 60_000;
/** The next number of one till: its letter and the count, never one that is still on the board. */
export function obNext(letter: string, last: number, taken: ReadonlySet<string>): { number: string; count: number } {
  if (!OB.number.letters.includes(letter) || letter.length !== 1) throw new Error("a till has one letter of the register");
  for (let i = 1; i <= OB.number.highest; i++) { const n = ((last + i - 1) % OB.number.highest) + 1, number = `${letter}${n}`; if (!taken.has(number)) return { number, count: n }; }
  throw new Error("every number of this till is on the board");
}
/** The middle one of the last orders' minutes, rounded up; null when there are too few to go by or it would be a guess. */
export function obWait(done: readonly { ready: number; took: number }[], now: number): number | null {
  const l = done.filter((d) => now - d.ready <= OB.wait.within_minutes * OBMIN && d.took >= 0).sort((a, b) => b.ready - a.ready).slice(0, OB.wait.from_last).map((d) => d.took).sort((a, b) => a - b);
  if (l.length < OB.wait.at_least) return null;
  const step = OB.wait.round_up_to_minutes * OBMIN, w = Math.max(1, Math.ceil(l[Math.floor((l.length - 1) / 2)]! / step)) * OB.wait.round_up_to_minutes;
  return w > OB.wait.longest_shown_minutes ? null : w;
}

export class LiveOrderBoard {
  /** Everything said about an order, in the order it happened; the state is always worked out from all of it. */
  private facts = new Map<string, ObFact[]>();
  private seen = new Set<string>();
  private heardAt: number | null = null;
  /** A word from the till without news: it is still there. */
  heard(now: number): void { this.heardAt = Math.max(this.heardAt ?? 0, now); }
  /** Takes a fact once. False: it was here already. */
  take(f: ObFact, now: number): boolean {
    this.heard(now); if (this.seen.has(f.id)) return false;
    if (f.what === "placed" && !/^[A-Z][1-9]\d{0,2}$/.test(f.number ?? "")) throw new Error("an order comes with the number on its receipt");
    this.seen.add(f.id); const l = this.facts.get(f.order) ?? []; l.push(f); l.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); this.facts.set(f.order, l); return true;
  }
  /** One order as it stands; null when it is not placed yet, collected or cancelled. */
  private now1(l: readonly ObFact[]): (ObOrder & { took: number | null }) | null {
    const p = l.find((f) => f.what === "placed"); if (!p) return null;
    const o: ObOrder & { took: number | null } = { order: p.order, number: p.number!, at: p.at, readyAt: null, state: "preparing", calls: 0, calledAt: null, took: null };
    for (const f of l) {
      if (f.what === "ready" && o.state === "preparing") { o.state = "ready"; o.readyAt = f.at; o.calls = 1; o.calledAt = f.at; }
      else if (f.what === "not_ready" && o.state === "ready") { o.state = "preparing"; o.readyAt = null; o.calls = 0; o.calledAt = null; }
      else if (f.what === "call" && o.state === "ready") { o.calls += 1; o.calledAt = f.at; }
    }
    return o;
  }
  private gone(l: readonly ObFact[]): ObFact | null { let g: ObFact | null = null; for (const f of l) { if (f.what === "collected" || f.what === "cancelled") g = f; else if (f.what === "back" && g?.what === "collected") g = null; } return g; }
  orders(now: number): ObOrder[] {
    const out: ObOrder[] = [];
    for (const l of this.facts.values()) {
      if (this.gone(l) !== null) continue; const o = this.now1(l); if (!o) continue;
      if (o.state === "ready" ? now - o.readyAt! > OB.ready.off_after_minutes * OBMIN : now - o.at > OB.preparing.off_after_minutes * OBMIN) continue;
      const { took: _took, ...rest } = o; out.push(rest);
    }
    return out;
  }
  taken(now: number): Set<string> { return new Set(this.orders(now).map((o) => o.number)); }
  /** Calls again by itself those who did not come yet: at most the register's number of calls. The facts go to every screen. */
  due(now: number): ObOrder[] { return this.orders(now).filter((o) => o.state === "ready" && o.calls < OB.ready.calls && now - o.calledAt! >= OB.ready.call_again_after_seconds * 1000 && now - o.readyAt! < OB.ready.missed_after_minutes * OBMIN); }
  /** The fact for the next call: its id is the same on every screen that works it out, so the order is called once. */
  again(o: ObOrder, now: number): ObFact { return { id: `${o.order}:call:${o.calls + 1}`, order: o.order, what: "call", at: now }; }
  /** A tap on Collected by mistake can be taken back for a short time (the fact "back"): the last one that still can. */
  undoable(now: number): { order: string; number: string } | null {
    let out: { order: string; number: string; at: number } | null = null;
    for (const l of this.facts.values()) { const g = this.gone(l), o = this.now1(l); if (g?.what === "collected" && o && now - g.at <= OB.ready.undo_seconds * 1000 && g.at >= (out?.at ?? 0)) out = { order: o.order, number: o.number, at: g.at }; }
    return out && { order: out.order, number: out.number };
  }
  wait(now: number): number | null {
    const done: { ready: number; took: number }[] = [];
    for (const l of this.facts.values()) { const o = this.now1(l); if (o?.readyAt) done.push({ ready: o.readyAt, took: o.readyAt - o.at }); }
    return obWait(done, now);
  }
  fresh(now: number): boolean { return this.heardAt !== null && now - this.heardAt <= OB.fresh.silent_after_seconds * 1000; }
  /** What the screen shows now. Ready ones newest first, so a new call is always at the top; the long list turns its pages. */
  view(now: number, shape: "upright" | "sideways"): ObView {
    const all = this.orders(now), fresh = this.fresh(now), size = OB.page[shape], late = (o: ObOrder): boolean => now - o.readyAt! >= OB.ready.missed_after_minutes * OBMIN;
    const ready = all.filter((o) => o.state === "ready" && !late(o)).sort((a, b) => b.readyAt! - a.readyAt! || (a.number < b.number ? -1 : 1)), missed = all.filter((o) => o.state === "ready" && late(o)).sort((a, b) => a.readyAt! - b.readyAt!);
    const preparing = all.filter((o) => o.state === "preparing").sort((a, b) => a.at - b.at || (a.number < b.number ? -1 : 1));
    const pages = Math.max(1, Math.ceil(preparing.length / size), Math.ceil(ready.length / size)), page = Math.floor(now / (OB.page.seconds * 1000)) % pages;
    /* a list shorter than the other one stays on screen while the other turns */
    const cut = (l: readonly ObOrder[]): string[] => { const own = Math.max(1, Math.ceil(l.length / size)); return l.slice((page % own) * size, ((page % own) + 1) * size).map((o) => o.number); };
    const last = [...ready].sort((a, b) => b.calledAt! - a.calledAt!)[0];
    return { preparing: cut(preparing), ready: cut(ready), missed: missed.map((o) => o.number), pages, page, wait: this.wait(now), fresh, call: fresh && last ? { number: last.number, key: `${last.order}:${last.calls}:${last.calledAt}` } : null };
  }
}

export type ObT = (k: string, vars?: Record<string, string | number>) => string;
const obE = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** The number as people read it: the letter and the count kept together, left to right in every language. */
const obNum = (n: string, cls = ""): string => `<li class="ob-num${cls}"><bdi dir="ltr">${obE(n)}</bdi></li>`;
/** The words for the voice: the number is read letter by letter, digit by digit. */
export const obVoice = (number: string, t: ObT): string => t("ob_say", { n: number.split("").join(" ") });
/** The board: what is ready beside what is being prepared. `flash` marks the call on its way, never by colour alone: it also carries the bell. */
export function obBoardHtml(v: ObView, o: { t: ObT; place: string; clock: string; flash: boolean; bell: string; digits: (n: number) => string; footer: string }): string {
  const { t } = o, list = (l: readonly string[], none: string, ready: boolean): string => l.length ? `<ul class="ob-list${l.length <= 4 ? " few" : ""}">${l.map((n) => (ready && o.flash && v.call?.number === n ? `<li class="ob-num on"><span class="ic" aria-hidden="true">${o.bell}</span><bdi dir="ltr">${obE(n)}</bdi></li>` : obNum(n))).join("")}</ul>` : `<p class="ob-none">${obE(t(none))}</p>`;
  return `<header class="ob-head"><h2>${obE(o.place)}</h2><span class="ob-clock">${obE(o.clock)}</span></header>
    ${v.fresh ? "" : `<p class="notice ob-stale" role="status">${obE(t("ob_stale"))}</p>`}
    <div class="ob-cols${v.fresh ? "" : " old"}" data-wait-area data-shape="cards" data-wait-area data-shape="text" data-wait-area data-shape="list"><section class="ob-ready" aria-live="polite"><h3>${obE(t("ob_ready"))}</h3>${list(v.ready, "ob_ready_none", true)}${v.missed.length ? `<p class="ob-missed"><strong>${v.missed.map((n) => `<bdi dir="ltr">${obE(n)}</bdi>`).join(" · ")}</strong> <span>${obE(t("ob_missed"))}</span></p>` : ""}</section>
    <section class="ob-prep"><div class="ob-top"><h3>${obE(t("ob_preparing"))}</h3>${v.wait !== null && v.fresh ? `<p class="ob-wait">${obE(t("ob_wait", { n: o.digits(v.wait) }))}</p>` : ""}</div>${list(v.preparing, "ob_prep_none", false)}</section></div>
    <footer class="ob-foot"><span>${obE(t("ob_look"))}</span>${v.pages > 1 ? `<span class="ob-page">${obE(t("ob_page", { n: o.digits(v.page + 1), total: o.digits(v.pages) }))}</span>` : ""}${o.footer}</footer>`;
}
/** The staff's side: every order to collect with its next step, or only the ready ones where the tickets show the rest. Used on the
 *  kitchen screen and beside the board. */
export function obStaffHtml(b: LiveOrderBoard, now: number, t: ObT, only?: "ready"): string {
  const l = b.orders(now).filter((o) => !only || o.state === only).sort((x, y) => (x.state === y.state ? x.at - y.at : x.state === "ready" ? -1 : 1));
  const u = b.undoable(now), back = u ? `<p class="ob-undo"><bdi dir="ltr">${obE(u.number)}</bdi> ${obE(t("ob_collected"))} <button type="button" data-act="ob:back:${obE(u.order)}">${obE(t("ob_undo"))}</button></p>` : "";
  if (!l.length) return only ? back : `${back}<p class="ob-none">${obE(t("ob_prep_none"))}</p>`;
  return `${back}<ul class="ob-staff">${l.map((o) => `<li><strong><bdi dir="ltr">${obE(o.number)}</bdi></strong>${o.state === "ready" ? `<button type="button" data-act="ob:collected:${obE(o.order)}">${obE(t("ob_collected"))}</button><button type="button" data-act="ob:call:${obE(o.order)}">${obE(t("ob_call"))}</button><button type="button" data-act="ob:not_ready:${obE(o.order)}">${obE(t("ob_not_ready"))}</button>` : `<button type="button" data-act="ob:ready:${obE(o.order)}">${obE(t("ob_mark_ready"))}</button><button type="button" data-act="ob:cancelled:${obE(o.order)}">${obE(t("ob_cancel"))}</button>`}</li>`).join("")}</ul>`;
}
