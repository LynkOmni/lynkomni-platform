/** The ladder map: who passes emails on to whom, from the last stop down, and after how long the next ones are called. */
import { esc } from "./app.js"; import { Shutting } from "./shutting.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { Standing } from "./door.js"; import { spanText } from "./watch.js"; import type { Say } from "./dates.js";
interface Place { id: string; address: string; name: string } interface Rung { id: string; from: string; to: string; when: "all" | "bills" | "person"; within: number; boxes: Place[]; outside: string[] }
/** After how many minutes the next ones may be called. */
export const CALLS = [0, 15, 30, 60, 120, 240, 480, 1440, 2880];
export abstract class Rungs extends Shutting {
  private rungs: Rung[] | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["ladder"] && this.may("ways") ? [...super.lawLines(), ["ladder", "layers", "ld_title", this.t("ld_say")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "ladder") { this.rungs = null; void this.gets<Rung[]>("run.ladder", {}, (x) => { this.rungs = x; }); } }
  protected override lawBody(): string | null {
    if (this.view !== "ladder") return super.lawBody(); const l = this.rungs; if (!l) return `<p class="hint" role="status">${this.t("sx_loading")}</p>`; if (!l.length) return `<p class="hint">${this.t("ld_how")}</p>${this.none("ld_none")}<p class="adds"><button type="button" class="btn main" data-act="to" data-v="boxes">${this.t("fm_boxes")}</button></p>`;
    // Every step that ends in a place, seen from that place; the places that pass nothing on stand on top.
    const into = new Map<string, Rung[]>(), named = new Map<string, Place>(), up = new Set(l.map((r) => r.id)); for (const r of l) { const own = this.run!.boxes.find((b) => b.id === r.id); named.set(r.id, { id: r.id, address: r.from, name: own?.name ?? "" }); for (const p of [...r.boxes, ...r.outside.map((o): Place => ({ id: `@${o}`, address: o, name: "" }))]) { named.set(p.id, p); into.set(p.id, [...into.get(p.id) ?? [], r]); } }
    const drawn = new Set<string>(), name = (id: string): string => named.get(id)!.address, tops = [...into.keys()].filter((id) => !up.has(id)).sort((a, b) => name(a).localeCompare(name(b)));
    const place = (id: string, path: string[], r?: Rung): string => {
      const p = named.get(id)!, far = id.startsWith("@"), round = path.includes(id); drawn.add(id); const below = round || path.length > 11 ? [] : [...into.get(id) ?? []].sort((a, b) => a.from.localeCompare(b.from)), known = !far && this.run!.boxes.some((b) => b.id === id);
      const text = `<b>${esc(p.name || p.address)}</b>${p.name ? `<small>${esc(p.address)}</small>` : ""}${far ? `<small>${this.t("ld_outside")}</small>` : ""}`;
      return `<li><div class="rung">${this.i(far ? "forward" : "inbox")}${known ? `<button type="button" class="goto" data-act="box" data-v="${esc(id)}">${text}</button>` : `<span class="goto">${text}</span>`}${r ? `<span class="tags2"><span class="chip soft">${this.t(`wh_${r.when}`)}</span>${r.within ? `<span class="chip soon">${this.i("bell")}${this.t("ld_after", { x: spanText(r.within, (w, x) => this.t(w, x)) })}</span>` : ""}</span>` : `<span class="tags2"><span class="chip">${this.t("ld_top")}</span></span>`}</div>${round ? `<p class="hint">${this.t("ld_round")}</p>` : below.length ? `<ul data-order="alpha">${below.map((b) => place(b.id, [...path, id], b)).join("")}</ul>` : ""}</li>`;
    };
    let html = tops.map((id) => place(id, [])).join(""); for (const id of into.keys()) if (!drawn.has(id)) html += place(id, []);
    return `<p class="hint">${this.t("ld_how")}</p><ul class="ladder" data-order="alpha">${html}</ul><p class="hint">${this.t("ld_change")}</p>`;
  }
}
const time = (at: number): string => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** Where this email stands now: each mailbox that has it, who did something with it, and whom the clock calls next. */
export function standingHtml(s: Standing, t: Say, i: (n: string) => string): string {
  const last = [...s.rows].filter((r) => r.did).sort((a, b) => b.did!.at - a.did!.at)[0], me = s.rows.find((r) => r.here), called = !!me?.called && !s.rows.some((r) => r.did && (!r.here || r.did.what !== "opened")), did = (d: NonNullable<Standing["rows"][number]["did"]>): string => t(`ld_${d.what === "reopened" ? "opened" : d.what}` as Word, { x: esc(d.who || t("ld_someone")), t: time(d.at) });
  const head = called ? t("ld_called_you") : last ? did(last.did!) : s.next[0] ? t("ld_next", { x: esc(s.next[0].to), t: time(s.next[0].at) }) : t("ld_nobody");
  return `<details class="note stands${called ? " calls" : ""}"${called ? " open" : ""}><summary>${i(called ? "bell" : "layers")}<span><b>${head}</b><small>${t(s.rows.length === 1 ? "ld_place" : "ld_places", { n: s.rows.length })}</small></span>${i("chevron-down")}</summary><ol data-order="fixed" data-why="steps">${s.rows.map((r) => `<li${r.here ? ' aria-current="true"' : ""}>${i(r.did ? "check" : r.called ? "bell" : "clock")}<span><b>${esc(r.name || r.address)}</b>${r.here ? ` <span class="chip soft">${t("ld_here")}</span>` : ""}<small>${r.did ? did(r.did) : r.called ? t("ld_was_called", { t: time(r.called) }) : t("ld_unopened")}</small></span></li>`).join("")}${s.next.map((n) => `<li class="next">${i("clock")}<span><b>${esc(n.to)}</b><small>${t("ld_calls_at", { t: time(n.at) })}</small></span></li>`).join("")}</ol></details>`;
}
