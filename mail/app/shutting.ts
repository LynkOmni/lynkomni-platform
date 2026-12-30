/** Mailboxes that are closed: opening them again, one or all at once, and who wrote to them meanwhile. */
import { esc } from "./app.js"; import { Notices } from "./notices.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { Missed, ShutBox } from "../src/shut.js";
interface Again { id: string; address: string; name: string; missed: number; came: number } interface Names { rows: Missed[]; next: number; missed: number; came: number }
/** So many lines stand on the page at first. */ const SHOWN = 100;
export abstract class Shutting extends Notices {
  private closed: { rows: ShutBox[]; again: Again[] } | null = null; private ticks = new Set<string>(); private upto = SHOWN; private wrote: Names | null = null;
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "shut") { this.closed = null; this.ticks.clear(); this.upto = SHOWN; this.shuts(); } if (v === "missed") { this.wrote = null; this.writers(); } }
  private shuts(): void { void this.gets<NonNullable<Shutting["closed"]>>("run.shut", {}, (x) => { this.closed = x; }); }
  private writers(after = 0): void { void this.gets<Names>("run.shut.names", { mailbox: this.at, ...(after ? { after } : {}) }, (x) => { this.wrote = after && this.wrote ? { ...x, rows: [...this.wrote.rows, ...x.rows] } : x; }); }
  protected override lawAct(a: string, v: string): boolean {
    const l = this.closed?.rows ?? []; switch (a) {
      case "shut_tick": if (!this.ticks.delete(v)) this.ticks.add(v); break; case "shut_all": this.ticks = new Set(l.every((b) => this.ticks.has(b.id)) ? [] : l.map((b) => b.id)); break; case "shut_more": this.upto += 500; break;
      case "shut_back": { const boxes = v ? [v] : [...this.ticks]; if (!boxes.length) { this.need("", "cb_choose"); return true; }
        this.does(a, "run.shut.back", { boxes: boxes.slice(0, 1000) }, "", (x: { count: number; rooms: number }) => this.to("shut", "", { level: "success", text: `${this.t(x.count === 1 ? "cb_opened_one" : "cb_opened", { n: x.count.toLocaleString() })}${x.rooms ? ` ${this.t(x.rooms === 1 ? "cb_rooms_one" : "cb_rooms", { n: x.rooms })}` : ""}` })); return true; }
      case "missed": this.to("missed", v); return true; case "missed_more": this.writers(this.wrote!.next); return true;
      default: return super.lawAct(a, v);
    }
    this.draw(); this.root.querySelector<HTMLElement>(`[data-act=${a}][data-v="${CSS.escape(v)}"]`)?.focus(); return true;
  }
  protected override lawDrop(kind: string, id: string): boolean { if (kind !== "shutbox") return super.lawDrop(kind, id); this.does("drop", "run.box.state", { mailbox: id, state: "closed" }, "", () => this.to("boxes", "", { level: "success", text: this.t("cb_closed") })); return true; }
  protected abstract does(act: string, name: string, args: Record<string, unknown>, field: string, then?: (v: never) => void): void;
  /** The last line on the page of a mailbox. */
  protected shutLine(id: string, name: string): string { return `<ul class="lines"><li>${this.i("close")}<span class="goto"><b>${this.t("cb_close")}</b><small>${this.t("cb_close_say")}</small></span>${this.bin("shutbox", id, name, "cb_close_do")}</li></ul>`; }
  protected override lawBody(): string | null {
    const loading = `<p class="hint" role="status">${this.t("sx_loading")}</p>`, when = (t: number): string => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), left = (n: number): string => n ? this.t(n === 1 ? "cb_left_one" : "cb_left", { n: n.toLocaleString() }) : "";
    if (this.view === "shut") {
      const c = this.closed; if (!c) return loading; const l = c.rows, all = l.length > 0 && l.every((b) => this.ticks.has(b.id)), names = (b: { id: string; missed: number }, say: string): string => `<button type="button" class="link" data-act="missed" data-v="${esc(b.id)}">${say}</button>`;
      return `<p class="hint">${this.t("cb_how")}</p>${l.length ? `${l.length > 1 ? this.tick("shut_all", all, this.t("cb_all", { n: l.length.toLocaleString() })) : ""}<ul class="lines" data-order="fixed" data-why="time_size">${l.slice(0, this.upto).map((b) => `<li class="shutrow">${this.tick("shut_tick", this.ticks.has(b.id), `${esc(b.name)}<small>${esc(b.address)}</small><small>${b.at ? this.t("cb_since", { t: when(b.at) }) : this.t("fm_closed")}</small>`, b.id)}${b.missed ? names(b, left(b.missed)) : ""}</li>`).join("")}</ul>${l.length > this.upto ? `<p class="adds"><button type="button" class="btn" data-act="shut_more">${this.t("ln_more")}</button></p>` : ""}<p class="adds">${this.btn("shut_back", `${this.i("undo")}${this.t("cb_open")}${this.ticks.size ? ` (${this.ticks.size.toLocaleString()})` : ""}`, true)}</p>` : this.none("cb_none")}${c.again.length ? `<h3>${this.t("cb_again")}</h3><ul class="lines" data-order="alpha">${c.again.map((b) => this.item("user", esc(b.name), b.missed ? left(b.missed) : this.t("cb_came_all"), "missed", b.id)).join("")}</ul>` : ""}`;
    }
    if (this.view !== "missed") return super.lawBody(); const w = this.wrote, b = [...this.closed?.rows ?? [], ...this.closed?.again ?? []].find((x) => x.id === this.at); if (!w) return loading;
    return `<p class="whose"><b>${esc(b?.name ?? "")}</b>, ${esc(b?.address ?? "")}</p><p class="hint">${this.t(w.missed ? "cb_names" : "cb_came_all")}</p>${w.rows.length ? `<ul class="lines" data-order="fixed" data-why="time_size">${w.rows.map((r) => `<li>${this.i(r.came ? "check" : "unread")}<span class="goto"><b>${esc(r.from)}</b><small>${when(r.at)}. ${r.came ? this.t("cb_came", { t: when(r.came) }) : this.t("cb_not")}</small></span></li>`).join("")}</ul>${w.next ? `<p class="adds"><button type="button" class="btn" data-act="missed_more">${this.t("ln_more")}</button></p>` : ""}` : this.none("cb_nobody")}`;
  }
}
