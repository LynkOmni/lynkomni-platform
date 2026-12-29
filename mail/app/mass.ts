/** One email to many: who gets it, how it arrives at each of them, and how far it has come. The email itself is written in the ordinary window. */
import { esc, type Bag } from "./app.js";
import type { Notice } from "../../ts/src/errorbox.js";
import type { Ask, Box, Crowd } from "./door.js";
import type { Mass as Way, Reader, Wrong } from "../src/merge.js";
import { deviceKeys } from "./gate.js"; import { Sheet } from "./sheet.js"; import type { Word } from "./words.js";

interface Look { good: number; bad: { address: string; name: string; wrong: Wrong }[]; wrong: number; places: string[]; empty: { place: string; n: number }[]; show: { name: string; address: string; subject: string; html: string }[]; days: number; a_day: number | null }
export interface MassHost { /** The list is chosen, or taken away again. */ chosen(c: Crowd): void; /** The email left for all of them. */ went(n: number): void; done(): void; when(at: number): string; name(box: string): string }
type View = "ways" | "list" | "look";
/** A list as people type it: a name and an address in each line, in any order. */
export const typedRows = (s: string): string => { const q = (x: string): string => `"${x.replace(/"/g, '""')}"`; return s.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => { const at = /[^\s<>,;"()]+@[^\s<>,;"()]+/.exec(l)?.[0] ?? ""; return [l.replace(at, "").replace(/[<>()"]/g, " ").replace(/^[\s,;]+|[\s,;]+$/g, "").replace(/\s+/g, " "), at || l].map(q).join(","); }).join("\n"); };
export const based = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

export class Mass extends Sheet {
  private view: View; private ways: Way[] | null = null; private look: Look | null = null; private at = 0; private late = 0;
  /** `mail` is the email that waits to go and the people it goes to; without it only the way of earlier ones is shown. */
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private box: Box, private host: MassHost, view: View = "ways", private mail: { id: string; crowd: Crowd } | null = null) { super(root, bag, ask, deviceKeys()); this.view = view; this.listen(); root.addEventListener("change", (e) => this.chosen(e)); this.draw(); void this.load(); }
  private async load(): Promise<void> {
    if (this.view === "ways") { const a = await this.ask("many", { box: this.box.id }); if (a.error) this.note ??= this.wrong(a, ""); else this.ways = a.v as Way[]; clearTimeout(this.late); if (this.ways?.some((w) => w.state === "going")) this.late = setTimeout(() => { if (this.root.isConnected && this.view === "ways" && !this.sure) void this.load(); }, 20_000) as unknown as number; }
    if (this.view === "look" && this.mail) { const a = await this.ask("many.look", { box: this.box.id, id: this.mail.id, people: this.mail.crowd.people }); if (a.error) this.note = this.wrong(a, ""); else this.look = a.v as Look; } this.draw();
  }
  private chosen(e: Event): void { const i = e.target as HTMLInputElement, f = i.dataset["pick"] === "crowd" ? i.files?.[0] : null; if (!f) return; if (f.size > 5_000_000) { this.note = this.wrong({ error: "file_too_large" }, ""); this.draw(); return; } void f.arrayBuffer().then((b) => this.read(new Uint8Array(b), f.name)); }
  private read(b: Uint8Array, name: string, from = name): Promise<void> { return this.go("read", "many.read", { box: this.box.id, file: based(b), name }, from ? "" : "ma_typed", (r: { people: Reader[]; columns: string[] }) => { if (!r.people.length) { this.note = this.wrong({ error: "no_table_here" }, ""); return; } this.host.chosen({ from, people: r.people, columns: r.columns }); }); }
  protected act(a: string, v: string): void {
    if (a !== "drop") this.sure = ""; switch (a) {
      case "shut": clearTimeout(this.late); this.host.done(); return; case "to": this.view = v as View; this.note = null; this.draw(); void this.load(); return; case "ask_drop": this.sure = v; this.draw(); this.root.querySelector<HTMLElement>("[data-act=drop]")?.focus(); return; case "keep": this.draw(); return;
      case "drop": void this.go(a, "many.end", { box: this.box.id, id: v.slice(5) }, "", async () => { this.sure = ""; await this.load(); this.note = { level: "success", text: this.t("ma_over") }; }); return;
      case "use": { const s = this.v["ma_typed"] ?? ""; if (!/@/.test(s)) { this.need("ma_typed", "ma_need"); return; } void this.read(new TextEncoder().encode(`name,email\n${typedRows(s)}`), "list.csv", ""); return; }
      case "next": this.at = (this.at + Number(v) + this.look!.show.length) % this.look!.show.length; this.draw(); return;
      case "start": void this.go(a, "many.start", { box: this.box.id, id: this.mail!.id, people: this.mail!.crowd.people, stop: this.t("ma_stop"), why: this.t("ma_why", { x: this.host.name(this.box.id) }) }, "", (r: { people: number }) => { this.host.went(r.people); }); return;
    }
  }
  protected get mark(): string { return `m-${this.view}`; } protected head(): string { return this.t(this.view === "list" ? "ma_list" : this.view === "look" ? "ma_ready" : "ma_title"); } protected before(): string | null { return null; } protected top(): string { return `<p class="whose">${esc(this.box.email)}</p>`; }
  protected override wrong(a: { error?: string; detail?: string }, field: string): Notice { return super.wrong(a, field); }
  protected body(): string {
    const t = this.t, one = (n: number, w: Word, single: Word): string => t(n === 1 ? single : w, { n: n.toLocaleString() });
    if (this.view === "list") return `<p>${t("ma_how")}</p><label class="btn main pickup">${this.i("plus")}${t("ma_file")}<input type="file" data-pick="crowd" class="off" accept=".xlsx,.xls,.csv,.ods,.docx,.txt,text/csv"></label><p class="hint">${t("ma_file_say")}</p>${this.many("ma_typed", t("ma_type"), t("ma_type_hint"), 4)}<div class="two">${this.btn("use", t("ma_use"))}<button type="button" class="btn" data-act="shut">${t("cancel")}</button></div>`;
    if (this.view === "look") {
      const l = this.look, n = l?.good ?? 0; if (!l) return this.note ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const x = l.show[this.at], place = l.empty[0];
      return `${place ? `<p class="note bad" role="alert">${this.i("warning")}<span>${l.empty.map((e) => t("ma_empty", { n: e.n, x: `<b>${esc(e.place)}</b>`, w: `<bdi dir="ltr">{{${esc(e.place)}|…}}</bdi>` })).join("<br>")}</span></p>` : ""}${x ? `<article class="arrives"><header><span><b>${esc(x.name || x.address)}</b><small dir="ltr">${esc(x.address)}</small></span>${l.show.length > 1 ? `<span class="turns"><button type="button" class="ib" data-act="next" data-v="-1" aria-label="${t("ra_back")}">${this.i("arrow-left")}</button><small>${t("ma_which", { a: this.at + 1, b: l.show.length })}</small><button type="button" class="ib" data-act="next" data-v="1" aria-label="${t("ra_next")}">${this.i("chevron-right")}</button></span>` : ""}</header><h3>${esc(x.subject)}</h3><div class="paper">${x.html}<p class="under">${esc(t("ma_why", { x: this.host.name(this.box.id) }))} <u>${t("ma_stop")}</u></p></div></article>` : ""}${l.days > 1 ? `<p class="hint">${t("ma_days", { n: l.days, x: (l.a_day ?? 0).toLocaleString() })}</p>` : ""}${l.wrong ? `<details><summary>${t("ma_not", { n: l.wrong.toLocaleString() })}</summary><ul class="lines" data-order="fixed" data-why="numbered">${l.bad.map((b) => `<li>${this.i("close")}<span class="goto"><b>${esc(b.address || b.name)}</b><small>${t(`ma_w_${b.wrong}`)}</small></span></li>`).join("")}</ul></details>` : ""}<div class="two">${n && !place ? this.btn("start", one(n, "ma_go", "ma_go_one"), true) : ""}<button type="button" class="btn" data-act="shut">${t("ask_back")}</button></div>`;
    }
    const l = this.ways; if (!l) return this.note ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; if (!l.length) return this.none("ma_none");
    return `<ul class="lines crowds" data-order="fixed" data-why="time_size">${l.map((w) => `<li><div class="goto"><b>${esc(w.subject)}</b><small>${this.host.when(w.at)}. ${[t("ma_n_sent", { a: w.sent.toLocaleString(), b: w.all.toLocaleString() }), w.answered ? t("ma_n_answered", { n: w.answered }) : "", w.failed ? t("ma_n_failed", { n: w.failed }) : "", w.skipped ? t("ma_n_skipped", { n: w.skipped }) : "", w.state === "going" && w.left && w.next > Date.now() + 300_000 ? t("ma_next", { x: this.host.when(w.next) }) : ""].filter(Boolean).join(", ")}</small>${w.state === "going" ? `<progress max="${w.all}" value="${w.all - w.left}" aria-label="${esc(w.subject)}"></progress>` : ""}</div><span class="chip ${w.state === "done" ? "good" : "soft"}">${t(w.state === "going" ? "ma_going" : w.state === "done" ? "ma_done" : "ma_ended")}</span>${w.state === "going" ? this.bin("mass", w.id, w.subject, "ma_end") : ""}</li>`).join("")}</ul>`;
  }
}
