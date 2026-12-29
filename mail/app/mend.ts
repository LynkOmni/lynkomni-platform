/** Putting right a file that has already gone: another one behind the same link, or nothing at all. It works for files sent as a link, because those stay with us; a file inside an email is with the other person. */
import { esc } from "./app.js";
import type { Answer, Ask, Door, Msg } from "./door.js";
import type { Word } from "./words.js";
interface Link { id: string; kind: "file" | "door"; ends: number; used: number; over: boolean; files: string[] }
interface Kept { id: string; name: string; size: number }
export interface MendHost { t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; ask: Ask | undefined; door: Door; real(box: string): string; when(at: number): string; bytes(n: number): string; pop(html: string | null): void; toast(text: string): void; trouble(a: Answer): void }
const LINK = /#file=([0-9a-f]{32})\.[0-9a-f]{48}$/;
export const linkOf = (to = ""): string => LINK.exec(to)?.[1] ?? "";

export class Mend {
  private box = ""; private link: Link | null = null; private files: Kept[] = []; private old = ""; private going: number | null = null; private sure = false;
  constructor(private h: MendHost) {}
  /** Under the files of an email of one's own that went as a link. */
  html(m: Msg, box: string): string { return this.h.ask && this.h.door.bring && (m.from.email === this.h.door.me.email || this.h.door.boxes().some((b) => b.email === m.from.email)) && m.files.some((f) => linkOf(f.link)) ? `<p class="adds">${[...new Set(m.files.map((f) => linkOf(f.link)).filter(Boolean))].map((id) => `<button class="btn" data-act="mend" data-v="${esc(`${box} ${id}`)}">${this.h.i("edit")}${this.h.t("fx_open")}</button>`).join("")}</p>` : ""; }
  private get(name: string, args: Record<string, unknown> = {}): Promise<Answer> { return this.h.ask!(name, { box: this.box, ...args }); }
  async open(box: string, id: string): Promise<void> {
    this.box = this.h.real(box); this.sure = false; this.going = null; const [l, f] = await Promise.all([this.get("files.links"), this.get("files")]), bad = l.error ? l : f.error ? f : null; if (bad) { this.h.trouble(bad); return; }
    this.link = (l.v as Link[]).find((x) => x.id === id) ?? null; this.files = f.v as Kept[]; this.draw();
  }
  private draw(): void {
    const l = this.link, t = this.h.t, over = !l || l.over || l.ends <= Date.now(), mine = l ? l.files.map((id) => this.files.find((x) => x.id === id)).filter((x): x is Kept => !!x) : [], busy = this.going !== null;
    const body = over || !l ? `<p>${t("fx_over")}</p>` : this.sure ? `<p>${t("fx_sure")}</p>` : `<p>${t(l.used ? "fx_took" : "fx_none", { n: l.used })} ${t("v_until", { t: this.h.when(l.ends) })}</p><ul class="lines" data-order="fixed" data-why="time_size">${mine.map((f) => `<li>${this.h.i("doc")}<span class="goto"><b>${esc(f.name)}</b><small>${this.h.bytes(f.size)}</small></span>${busy ? "" : `<label class="btn pickup">${t("fx_other")}<input type="file" class="off" data-mend="${esc(f.id)}" aria-label="${esc(`${t("fx_other")}: ${f.name}`)}"></label>`}</li>`).join("")}</ul>${busy ? `<p class="note" role="status"><span class="spin" aria-hidden="true"></span><span id="fx-at">${t("fx_up", { n: Math.round(this.going! * 100) })}</span></p>` : `<p class="hint">${t("fx_say")}</p>`}`;
    this.h.pop(`<div class="menu sheet mend" role="dialog" aria-label="${t("fx_title")}"><h2>${t("fx_title")}</h2>${body}<div class="feet">${over ? `<button class="btn main" data-act="shut">${t("close")}</button>` : this.sure ? `<button class="btn" data-act="mend_keep">${t("cancel")}</button><button class="btn danger" data-act="mend_go">${t("fx_back")}</button>` : `<button class="btn" data-act="shut">${t("close")}</button>${busy ? "" : `<button class="btn danger" data-act="mend_back">${t("fx_back")}</button>`}`}</div></div>`);
  }
  /** Closes only its own window: somebody may have gone on with something else while the file went up. */
  private shut(): void { if (document.querySelector(".pop .mend")) this.h.pop(null); }
  act(a: string, v: string): boolean {
    if (a === "mend") { const [box = "", id = ""] = v.split(" "); void this.open(box, id); return true; } if (a === "mend_back") { this.sure = true; this.draw(); return true; } if (a === "mend_keep") { this.sure = false; this.draw(); return true; }
    if (a !== "mend_go" || !this.link) return false; const id = this.link.id; void this.get("files.link.end", { id }).then((r) => { this.h.pop(null); if (r.error) this.h.trouble(r); else this.h.toast(this.h.t("fx_gone")); }); return true;
  }
  /** Another file was chosen: it goes up first, and only then the wrong one leaves the link. */
  async took(i: HTMLInputElement): Promise<boolean> {
    const old = i.dataset["mend"], f = i.files?.[0], l = this.link; if (!old || !l) return false; if (!f) return true; if (!f.size) { this.h.toast(this.h.t("fx_empty")); return true; } this.going = 0; this.draw();
    const id = await this.h.door.bring!(this.box, f, (n) => { this.going = n; const at = document.getElementById("fx-at"); if (at) at.textContent = this.h.t("fx_up", { n: Math.round(n * 100) }); }); this.going = null; if (!id) { this.shut(); return true; }
    const r = await this.get("files.link.swap", { link: l.id, old, next: id }); if (r.error) { this.shut(); this.h.trouble(r); return true; } this.shut(); this.h.toast(this.h.t("fx_done", { x: esc(f.name) })); return true;
  }
}
