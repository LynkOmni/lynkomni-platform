/** What a person outside sees behind a file link: the files to save, or a door to put files in. No login, no app, no tracking. */
import { under as below } from "./base.js";
import { esc, type Bag } from "./app.js";
import type { Answer, Ask } from "./door.js";
import { inPieces, sizeOf } from "./pieces.js";
import { deviceKeys, Page } from "./gate.js";
import type { Word } from "./words.js";
interface Open { kind: "file" | "door"; note: string; ends: number; pass: string; files: { id: string; name: string; size: number; risk: string }[]; most: { file: number } | null; from: { name: string; address: string } }
interface Up { name: string; size: number; done: number; state: "going" | "done" | "failed"; why: string; file: File; id: string }
export class Visit extends Page {
  private id: string; private secretPart: string; private state: "opening" | "password" | "open" | "over" = "opening"; private o: Open | null = null; private ups: Up[] = [];
  /** `link` is the part of the address after #file=. It stays there, so the page can be opened again. */
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private put: (path: string, b: Blob) => Promise<Answer>, link: string) { super(root, bag, ask, deviceKeys()); [this.id = "", this.secretPart = ""] = link.split("."); this.root.classList.add("mail", "gate"); this.root.classList.toggle("dark", bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches); this.listen(); root.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (i.type === "file" && i.files) this.bring([...i.files]); }); this.draw(); void this.enter(); }
  private async enter(): Promise<void> {
    this.busy = "enter"; const a = await this.ask("link.open", { link: this.id, code: this.secretPart, ...(this.v["pass"] ? { password: this.v["pass"] } : {}) }); this.busy = ""; this.note = null;
    if (a.error === "password_needed") this.state = "password"; else if (a.error === "password_wrong") { this.state = "password"; this.note = { level: "error", field: "pass", text: this.t("v_wrong"), how: this.s("fd_type_again") }; } else if (a.error === "link_unknown" || a.error === "link_over" || a.error === "asked_wrong") this.state = "over"; else if (a.error) this.note = this.wrong(a, "pass"); else { this.o = a.v as Open; this.state = "open"; delete this.v["pass"]; document.title = `${this.head()} - ${this.bag.brand.name}`; } this.draw();
  }
  private head(): string { return this.o ? this.t(this.o.kind === "door" ? "v_door" : this.o.files.length === 1 ? "v_file" : "v_files", { x: this.o.from.name, n: this.o.files.length }) : this.t("loading"); }
  protected act(a: string, v: string): void { if (a === "enter") { if (this.v["pass"] || this.state !== "password") { this.busy = a; this.draw(); void this.enter(); } } else if (a === "demo") { this.note = { level: "info", text: this.t("file_demo") }; this.draw(); } else if (a === "more") { const u = this.ups[Number(v)]; if (u) void this.up(u); } }
  private bring(l: File[]): void { for (const f of l) { const u: Up = { name: f.name, size: f.size, done: 0, state: "going", why: "", file: f, id: "" }; this.ups.push(u); void this.up(u); } this.draw(); }
  private async up(u: Up): Promise<void> {
    u.state = "going"; u.why = ""; this.draw(); const o = this.o!, fail = (a: Answer): void => { u.state = "failed"; u.why = this.t((a.error === "file_too_large" ? "x_file_too_large" : a.error === "door_full" ? "v_full" : a.error === "link_over" ? "v_over" : a.error === "offline" ? "x_offline" : "x_our_side") as Word); this.draw(); };
    if (o.most && u.size > o.most.file) { fail({ error: "file_too_large" }); return; } const b = await this.ask("link.begin", { link: this.id, pass: o.pass, name: u.name, type: u.file.type, size: u.size, from: (this.v["from"] ?? "").trim() }); if (b.error) { fail(b); return; } const g = b.v as { id: string; missing: number[] }; u.id = g.id;
    const a = await inPieces(u.file, g.missing, (n, x) => this.put(`link.piece?link=${this.id}&pass=${o.pass}&file=${g.id}&n=${n}`, x), (d) => { u.done = d; const p = this.root.querySelector<HTMLProgressElement>(`[data-up="${this.ups.indexOf(u)}"]`); if (p) p.value = d; }); if (a.error) { fail(a); return; } u.state = "done"; this.draw();
  }
  draw(): void {
    const b = this.bag.brand, o = this.o, until = o ? `<p class="hint">${this.t("v_until", { t: new Date(o.ends).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }) })}</p>` : ""; let head = "", under = "", body = "";
    if (this.state === "opening") head = this.t("loading"); else if (this.state === "over") { head = this.t("v_over"); under = `<p>${this.t("v_over_say")}</p>`; } else if (this.state === "password") { head = this.t("v_locked"); under = `<p>${this.t("v_locked_say")}</p>`; body = `${this.secret("pass", this.t("v_pass"))}${this.btn("enter", this.t("v_open"), true)}`; }
    else if (o) {
      head = esc(this.head()); under = `<p class="from" dir="ltr">${esc(o.from.address)}</p>${o.note ? `<blockquote class="said">${esc(o.note)}</blockquote>` : ""}`;
      body = o.kind === "file" ? `<ul class="lines">${o.files.map((f) => `<li>${this.i(f.risk ? "warning" : "doc")}<span><b>${esc(f.name)}</b><small>${sizeOf(f.size)}${f.risk ? `. ${this.t("v_program")}` : ""}</small></span>${this.bag.live ? "" : `<button type="button" class="btn ${o.files.length === 1 ? "main" : ""}" data-act="demo">${this.t("download")}</button>`}${!this.bag.live ? "" : `<a class="btn ${o.files.length === 1 ? "main" : ""}" href="${below("/api/get")}?link=${this.id}&amp;file=${f.id}&amp;pass=${o.pass}" download="${esc(f.name)}">${this.t("download")}</a>`}</li>`).join("")}</ul>${until}`
        : `<div class="lf-field"><label for="from">${this.t("v_from")}</label><input id="from" class="text lf-in" data-in="from" type="email" autocomplete="email" maxlength="320" placeholder="${this.t("v_from_hint")}" value="${esc(this.v["from"] ?? "")}"></div><label class="btn main pickup">${this.i("plus")}${this.t("v_choose")}<input type="file" multiple class="off"></label>${this.ups.length ? `<ul class="lines">${this.ups.map((u, k) => `<li>${this.i(u.state === "done" ? "check" : u.state === "failed" ? "warning" : "clock")}<span><b>${esc(u.name)}</b><small role="status">${u.state === "done" ? this.t("v_there") : u.state === "failed" ? esc(u.why) : sizeOf(u.size)}</small>${u.state === "going" ? `<progress data-up="${k}" max="${u.size}" value="${u.done}" aria-label="${esc(u.name)}"></progress>` : ""}</span>${u.state === "failed" ? `<button type="button" class="btn" data-act="more" data-v="${k}">${this.t("again")}</button>` : ""}</li>`).join("")}</ul>` : ""}${o.most ? `<p class="hint">${this.t("v_most", { x: sizeOf(o.most.file) })}</p>` : ""}${until}`;
    }
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="visit-${this.state}"><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${head}</h1>${under}</div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
