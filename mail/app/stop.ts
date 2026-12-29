/** What somebody outside sees behind the link under an email that went to many: one tap stops them, and one tap brings them back. No login, and nothing is remembered but the wish. */
import { esc, type Bag } from "./app.js";
import type { Ask } from "./door.js";
import { deviceKeys, Page } from "./gate.js";
interface Told { from: { name: string; address: string }; to: string; stopped: boolean }
export class Stop extends Page {
  private o: Told | null = null; private over = false;
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private at: string) { super(root, bag, ask, deviceKeys()); this.root.classList.add("mail", "gate"); this.root.classList.toggle("dark", bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches); this.listen(); this.draw(); void this.say("stop.open", ""); }
  private async say(name: string, act: string): Promise<void> { this.busy = act; this.note = null; if (act) this.draw(); const a = await this.ask(name, { link: this.at }); this.busy = ""; if (a.error === "link_unknown" || a.error === "asked_wrong") this.over = true; else if (a.error) this.note = this.wrong(a, ""); else { this.o = a.v as Told; if (name === "stop.back") this.note = { level: "success", text: this.t("so_again") }; } this.draw(); if (act) this.root.querySelector<HTMLElement>("h1")?.focus(); }
  protected act(a: string): void { if (a === "stop") void this.say("stop.do", a); if (a === "back") void this.say("stop.back", a); if (a === "again") void this.say("stop.open", a); }
  draw(): void {
    const b = this.bag.brand, o = this.o, x = o ? { x: `<b>${esc(o.from.name || o.from.address)}</b>`, y: `<bdi dir="ltr">${esc(o.to)}</bdi>` } : { x: "", y: "" }, head = this.over ? this.t("v_over") : !o ? this.note ? "" : this.t("loading") : this.t(o.stopped ? "so_done" : "so_title");
    const body = this.over ? `<p>${this.t("v_over_say")}</p>` : !o ? this.note ? this.btn("again", this.t("again"), true) : "" : o.stopped ? `<p>${this.t("so_done_say", x)}</p>${this.btn("back", this.t("so_back"))}` : `<p>${this.t("so_say", x)}</p>${this.btn("stop", this.t("so_go"), true)}`;
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="stop"><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${head}</h1></div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
