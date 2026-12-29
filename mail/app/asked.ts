/** What a customer sees behind the link in the email that came back: how far their request is. No login, no name of a colleague, not a word of what was written. */
import { esc, type Bag } from "./app.js";
import type { Ask } from "./door.js"; import type { Say } from "./dates.js";
import { deviceKeys, Page } from "./gate.js";
export interface Far { first: number; came: number; handled: number | null; answered: number | null; closed: boolean }
interface Seen extends Far { subject: string; ticket: string; now: number; from: { name: string; address: string } }
const time = (at: number): string => new Date(at).toLocaleString([], { weekday: "short", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
/** Received, being handled, answered, one under the other. The settings show the same three. */
export function farHtml(x: Far, t: Say, i: (n: string) => string): string {
  const done = x.answered !== null, on = done || x.handled !== null, step = (state: "done" | "now" | "next", name: string, small: string): string => `<li class="${state}"${state === "now" ? ' aria-current="step"' : ""}><span class="spot">${state === "done" ? i("check") : state === "now" ? i("clock") : ""}</span><span><b>${name}</b><small>${small}</small></span></li>`;
  return `<ol class="far" data-order="fixed" data-why="steps">${step("done", t("aq_received"), time(x.came))}${step(done ? "done" : on ? "now" : "next", t("aq_handled"), x.handled !== null ? t("aq_since", { t: time(x.handled) }) : t("aq_not_yet"))}${step(done ? "done" : "next", t("aq_answered"), x.answered !== null ? time(x.answered) : t("aq_by_mail"))}</ol>`;
}
export class Asked extends Page {
  private o: Seen | null = null; private over = false; private id: string; private secretPart: string; private late: unknown = 0;
  /** `link` is the part of the address after #ask=. It stays there, so the page can be opened again. */
  constructor(root: HTMLElement, bag: Bag, ask: Ask, link: string) { super(root, bag, ask, deviceKeys()); [this.id = "", this.secretPart = ""] = link.split("."); this.root.classList.add("mail", "gate"); this.root.classList.toggle("dark", bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches); this.listen(); this.draw(); void this.look(""); }
  private async look(act: string): Promise<void> {
    clearTimeout(this.late as number); this.busy = act; this.note = null; if (act) this.draw(); const a = await this.ask("ask.open", { link: this.id, code: this.secretPart }); if (!this.root.isConnected) return; this.busy = "";
    if (a.error === "link_unknown" || a.error === "link_over" || a.error === "asked_wrong") { this.over = true; this.o = null; } else if (a.error) this.note = this.wrong(a, ""); else { this.o = a.v as Seen; document.title = `${this.word()} · ${this.o.from.name || this.o.from.address}`; } this.draw(); if (act) this.root.querySelector<HTMLElement>("h1")?.focus();
    if (this.o && this.o.answered === null) this.late = setTimeout(() => { if (document.visibilityState === "visible") void this.look(""); }, 60_000);
  }
  private word(): string { const o = this.o!; return this.t(o.answered !== null ? "aq_is_answered" : o.handled !== null ? "aq_is_handled" : "aq_is_received"); }
  protected act(a: string): void { if (a === "again") void this.look(a); }
  draw(): void {
    const b = this.bag.brand, o = this.o, head = this.over ? this.t("v_over") : o ? this.word() : this.note ? "" : this.t("loading");
    const body = this.over ? `<p>${this.t("aq_over_say")}</p>` : !o ? this.note ? this.btn("again", this.t("again"), true) : "" : `${farHtml(o, (w, x) => this.t(w, x), (n) => this.i(n))}<p class="hint">${this.t(o.answered !== null ? "aq_look_mail" : "aq_comes_mail")}</p>${this.btn("again", this.t("aq_again"))}`;
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="asked"><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${head}</h1>${o ? `<p class="about"><b dir="auto">${esc(o.subject || this.t("ln_no_subject"))}</b></p><p class="from">${esc(o.from.name)}${o.from.name ? ", " : ""}<bdi dir="ltr">${esc(o.from.address)}</bdi></p>${o.ticket ? `<p class="from"><bdi dir="ltr">${esc(o.ticket)}</bdi></p>` : ""}` : ""}</div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
