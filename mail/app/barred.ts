/** The mail is closed here and now, because of the company's limits: which one, when it opens again, and what this person can do. */
import { esc, type Bag } from "./app.js"; import type { Ask } from "./door.js"; import { deviceKeys, Page } from "./gate.js"; import type { Word } from "./words.js"; import { hoursText } from "./hourtext.js"; import type { Shut } from "./guard.js";
export class Barred extends Page {
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private o: Shut, private back: () => void, private out: () => void) { super(root, bag, ask, deviceKeys()); this.root.classList.add("mail", "gate"); this.root.classList.toggle("dark", bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches); this.listen(); this.draw(); void this.look(); }
  /** At opening time the page opens by itself. */
  private readonly clock = setInterval(() => { if (!this.root.isConnected) clearInterval(this.clock); else if (!this.busy && document.visibilityState === "visible") void this.look(true); }, 60_000);
  /** Open again? Then straight back to the mail. */
  private async look(quiet = false): Promise<void> { const a = await this.ask("here"); if (quiet && (a.error && a.error !== "signed_out" || JSON.stringify(a.v) === JSON.stringify(this.o))) return; this.busy = ""; if (a.error === "signed_out") { this.out(); return; } if (a.error) this.note = this.wrong(a, ""); else if (!a.v) { this.back(); return; } else this.o = a.v as Shut; this.draw(); }
  protected act(a: string): void {
    if (a === "again") { this.busy = a; this.note = null; this.draw(); void this.look(); } if (a === "out") void this.go(a, "me.out", {}, "", () => this.out());
    if (a === "askfor") void this.go(a, "here.ask", {}, "", async () => { this.note = { level: "success", text: this.t("fr_b_asked") }; await this.look(); });
  }
  draw(): void {
    const b = this.bag.brand, o = this.o, t = this.t, ask = o.why === "device" && !o.asked, line = o.why === "hours" && o.hours ? t("fr_b_open", { x: hoursText(o.hours, t) }) : o.why === "device" && o.device ? t("fr_b_name", { x: `<b>${esc(o.device)}</b>` }) : "";
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="barred"><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${t(`fr_b_${o.why}` as Word)}</h1></div><div class="fill"><div class="form2">${this.notice()}<p>${t(`fr_b_${o.why}_say` as Word)}</p>${line ? `<p>${line}</p>` : ""}${o.asked === "asked" ? `<p>${t("fr_b_waits")}</p>` : o.asked === "no" ? `<p>${t("fr_b_no")}</p>` : ""}<div class="two">${ask ? this.btn("askfor", t("fr_b_ask"), true) : ""}${this.btn("again", t("again"), !ask)}${this.btn("out", t("sx_out"))}</div></div></div></main></div>`; this.wire();
  }
}
