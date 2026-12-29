/** Closing the account for good, in the app that is sold: what goes, a week to think again, and one press that keeps everything. */
import type { Bag } from "./app.js"; import type { Ask } from "./door.js"; import { deviceKeys } from "./gate.js"; import { Sheet } from "./sheet.js"; import type { Word } from "./words.js";
interface Seen { here: boolean; address: string; days: number; at: number; phase: "" | "wait" | "held" | "going"; case: boolean; boxes: number; people: number; paid: boolean; plan?: string }
const day = (n: number): string => new Date(n).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export class Leaving extends Sheet {
  private seen: Seen | null = null;
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private done: () => void, private back: () => void, private data: () => void, private tells: (at: number) => void) { super(root, bag, ask, deviceKeys()); this.listen(); this.draw(); void this.load(); }
  private async load(): Promise<void> { const a = await this.ask("bye"); if (a.error) this.note = this.wrong(a, ""); else this.take(a.v as Seen); this.draw(); }
  private take(s: Seen): void { this.seen = s; this.tells(s.at); }
  protected act(a: string): void {
    const s = this.seen; switch (a) {
      case "shut": this.done(); return; case "to": this.back(); return; case "data": this.data(); return; case "again": this.note = null; this.draw(); void this.load(); return;
      case "close": {
        const typed = (this.v["by_addr"] ?? "").trim().toLowerCase(); if (typed !== s!.address) { this.need("by_addr", typed ? "x_bye_address" : "by_type_first"); return; }
        this.proves("bye", () => void this.go(a, "bye.ask", { address: typed }, "by_addr", (x: Seen) => { delete this.v["by_addr"]; this.take(x); this.note = { level: "success", text: this.t("by_started", { d: day(x.at) }) }; })); return;
      }
      case "keep_it": void this.go(a, "bye.stop", {}, "", (x: Seen) => { this.take(x); this.note = x.plan === "choose" ? { level: "info", text: this.t("by_kept_plan") } : { level: "success", text: this.t("by_kept") }; }); return;
    }
  }
  protected get mark(): string { return "by"; } protected head(): string { return this.t("by_title"); } protected before(): string | null { return "plan"; } protected top(): string { return ""; }
  protected body(): string {
    const t = this.t, s = this.seen; if (!s) return this.note ? `<div class="two">${this.btn("again", t("again"), true)}</div>` : `<p class="hint" role="status">${t("sx_loading")}</p>`;
    const says = (l: Word[], x: Record<string, string | number> = {}): string => `<ul class="says4" data-order="fixed" data-why="safety">${l.map((w) => `<li>${t(w, x)}</li>`).join("")}</ul>`;
    if (s.phase === "going") return `<div class="note">${this.i("trash")}<span>${t("by_going")}</span></div>`;
    if (s.phase) return `<div class="note">${this.i("clock")}<span>${s.phase === "held" ? t("by_held") : `<b>${t("by_waits", { d: day(s.at) })}</b> ${t("by_waits_say")}`}</span></div>${s.case && s.phase === "wait" ? `<div class="note">${this.i("warning")}<span>${t("by_case")}</span></div>` : ""}<div class="two">${this.btn("keep_it", t("by_keep"), true)}${this.btn("data", t("by_copy"))}</div>`;
    if (!s.here) return `<p class="hint none">${t("by_none")}</p>`;
    return `<p>${t("by_say")}</p>${says(["by_what", ...(s.boxes > 1 || s.people > 1 ? ["by_all" as Word] : []), "by_week", "by_name", ...(s.paid ? ["by_paid" as Word] : []), "by_house"], { n: s.boxes, p: s.people, d: s.days })}${s.case ? `<div class="note">${this.i("warning")}<span>${t("by_case")}</span></div>` : ""}<div class="two">${this.btn("data", t("by_copy"), true)}</div>
<h3>${t("by_sure")}</h3>${this.line("by_addr", t("by_type"), s.address, `dir="ltr" inputmode="email" autocapitalize="none" spellcheck="false"`)}<div class="two"><button type="button" class="btn danger" data-act="close">${t("by_go")}</button></div>`;
  }
}
/** On top of the mail while the week goes by, for everybody in it. */
export const byeNote = (t: (w: Word, x?: Record<string, string | number>) => string, i: (n: string) => string, at: number, own: boolean): string => at ? `<div class="note hush knock" role="status">${i("clock")}<span>${t("by_banner", { d: new Date(at).toLocaleDateString([], { day: "numeric", month: "long" }) })}</span>${own ? `<button class="btn" data-act="leave">${t("by_look")}</button>` : ""}</div>` : "";
export type { Seen as ByeSeen };
