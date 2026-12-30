/** Somebody on stage, followed by name (LynkBooking section 8; blueprint 64.12.12): the page's side of services/booking_person.py, for the page of events and that of the organisers' own seats.
 *  The person is told once for each new event with that name, whoever sells it. PracticeFans answers the same calls without a server. Words bc_fn_ (web/bookcust). */
import type { BdAnswer } from "./bookcloud.js";

export interface FnNext { what: string; by: string; at: number; id: string; in: "listing" | "show" }
export interface FnRow { name: string; next: FnNext[] }
interface FnLook { t: (k: string, v?: Record<string, string>) => string; e: (s: string) => string; when: (t: number) => string; btn: (act: string, word: string) => string; /** Opens an event of this page; "" when another page has it. */ open: (x: FnNext) => string }

export class FanCloud {
  rows: FnRow[] = []; private asked = false;
  constructor(private tell: (op: string, a: Record<string, unknown>) => Promise<BdAnswer | null>, private after: () => void) {}
  /** Read once, when a page first needs it. */
  need(): void { if (this.asked) return; this.asked = true; void this.tell("fans", {}).then((r) => { if (r) this.rows = r["fans"] as FnRow[]; else this.asked = false; if (this.rows.length) this.after(); }); }
  on(name: string): boolean { return this.rows.some((r) => r.name.toLowerCase() === name.toLowerCase()); }
  async set(name: string, on: boolean): Promise<void> { const r = await this.tell("fan", { name, on }); if (r) this.rows = r["fans"] as FnRow[]; this.after(); }
}
/** Who is on stage, each with a button to follow. */
export function fnStage(F: FanCloud, names: readonly string[], x: FnLook): string { F.need(); return names.length ? `<h2 class="bc-g">${x.e(x.t("bc_fn_title"))}</h2><p class="bc-sub">${x.e(x.t("bc_fn_how"))}</p><ul class="bc-list" data-order="fixed" data-why="law">${names.map((n) => `<li class="bc-card"><strong data-names="off">${x.e(n)}</strong>${F.on(n) ? `<span class="bc-sub">${x.e(x.t("bc_fn_on", { name: n }))}</span>${x.btn(`fan:0:${n}`, x.t("bc_fn_stop", { name: n }))}` : x.btn(`fan:1:${n}`, x.t("bc_fn_follow", { name: n }))}</li>`).join("")}</ul>` : ""; }
/** Everybody this person follows, and what is on sale with them now. */
export function fnList(F: FanCloud, x: FnLook): string { F.need(); return F.rows.length ? `<h2 class="bc-g">${x.e(x.t("bc_fn_list"))}</h2><ul class="bc-list" data-order="fixed" data-why="most_used">${F.rows.map((r) => `<li class="bc-card"><strong data-names="off">${x.e(r.name)}</strong>${r.next.length ? r.next.map((n) => { const w = `<span data-names="off">${x.e(n.what)}</span> · <span data-names="off">${x.e(n.by)}</span> · ${x.e(x.when(n.at))}`, a = x.open(n); return a ? `<button type="button" class="bc-link-row" data-act="${x.e(a)}">${w}</button>` : `<span class="bc-sub">${w}</span>`; }).join("") : `<span class="bc-sub">${x.e(x.t("bc_fn_none"))}</span>`}${x.btn(`fan:0:${r.name}`, x.t("bc_fn_stop", { name: r.name }))}</li>`).join("")}</ul>` : ""; }
export class PracticeFans {
  private l = new Map<string, string>();
  /** What is on sale with somebody on stage. */
  constructor(private on: () => (FnNext & { with: readonly string[] })[]) {}
  /** null: not one of these calls. */
  answer(op: string, a: Record<string, unknown>): BdAnswer | null {
    if (op === "fan") { const n = String(a["name"]).trim().split(/\s+/).join(" ").slice(0, 80); if (!n) return { ok: false, why: "name" }; if (a["on"] === false) this.l.delete(n.toLowerCase()); else if (!this.l.has(n.toLowerCase())) this.l.set(n.toLowerCase(), n); } else if (op !== "fans") return null;
    const on = this.on(); return { ok: true, fans: [...this.l].map(([k, name]): FnRow => ({ name, next: on.filter((x) => x.with.some((w) => w.toLowerCase() === k)).sort((x, y) => x.at - y.at).slice(0, 3).map(({ with: _w, ...x }) => x) })) };
  }
}
