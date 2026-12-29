/** One sheet with lists and forms, the same for the tools of a mailbox and for running a company: fields, choices, ticks, rows and the question before something is deleted. */
import { esc } from "./app.js";
import type { Notice } from "../../ts/src/errorbox.js";
import type { Answer } from "./door.js";
import { Page, type Proof } from "./gate.js";
import { EN, type Word } from "./words.js";

export abstract class Sheet extends Page {
  protected sure = "";
  /** The name of the open page, what stands over it, the page before it, what stands under the title, and the page itself. */
  protected abstract mark: string; protected abstract head(): string; protected abstract before(): string | null; protected abstract top(): string; protected abstract body(): string;
  protected override wrong(a: Answer, field: string): Notice { const w = `x_${a.error}`; return w in EN && !["x_offline", "x_our_side", "x_please_wait"].includes(w) ? { level: "error", ...(field ? { field } : {}), text: this.t(w as Word, { x: esc(a.detail ?? "") }), how: this.t("tl_how") } : super.wrong(a, field); }
  /** A step that can't be taken back in a moment asks once more who it is, then goes on by itself. */ private proof: Proof | null = null;
  protected proves(action: string, run: () => void): void { if (this.busy) return; this.busy = "proves"; this.note = null; this.draw(); void this.ask("me.ways").then((r) => { this.busy = ""; if (r.error) { this.note = this.wrong(r, ""); this.draw(); return; } const ways = r.v as Proof["ways"]; this.proof = { action, run, ways, by: ways.password ? "password" : "totp" }; this.draw(); const el = this.root.querySelector(".in"); if (el) el.scrollTop = 0; this.root.querySelector<HTMLElement>(".in input")?.focus(); }); }
  protected override answers(a: string, v: string): boolean {
    const p = this.proof; if (!p) return false; if (a === "by") { p.by = v as Proof["by"]; this.note = null; this.draw(); return true; } if (a === "to" || a === "cancel") { this.proof = null; this.note = null; for (const k of ["pass", "code"]) delete this.v[k]; this.draw(); return true; } if (a === "shut") { this.proof = null; return false; } if (a !== "prove") return true;
    this.prove(p, () => { this.proof = null; p.run(); }); return true;
  }
  protected need(field: string, w: Word): void { this.note = { level: "error", ...(field ? { field } : {}), text: this.t(w), how: this.t("tl_how") }; this.draw(); this.root.querySelector<HTMLElement>(field ? `#${field}` : ".notice, [role=alert]")?.focus(); }
  protected line(id: string, label: string, hint = "", x = ""): string { return `<div class="lf-field"><label for="${id}">${label}</label><input id="${id}" class="text lf-in" data-in="${id}" autocomplete="off" maxlength="200" placeholder="${esc(hint)}" value="${esc(this.v[id] ?? "")}" ${x}></div>`; }
  protected many(id: string, label: string, hint = "", rows = 5): string { return `<div class="lf-field"><label for="${id}">${label}</label><textarea id="${id}" data-in="${id}" rows="${rows}" placeholder="${esc(hint)}">${esc(this.v[id] ?? "")}</textarea></div>`; }
  protected pick(name: string, label: string, all: [string, string][], now: string, fixed = false): string { return `<label class="choice"><span>${label}</span><select data-pick="${name}" ${fixed ? `data-order="fixed" data-why="time_size"` : ""}>${all.map(([v, w]) => `<option value="${esc(v)}" ${v === now ? "selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`; }
  protected tick(act: string, on: boolean, label: string, v = ""): string { return `<button type="button" class="tickb" role="checkbox" aria-checked="${on}" data-act="${act}" data-v="${v}"><span class="tk">${on ? this.i("check") : ""}</span><span>${label}</span></button>`; }
  protected row(icon: string, title: string, small: string, act: string, v: string, x = ""): string { return `<li>${icon}<button type="button" class="goto" data-act="${act}" data-v="${esc(v)}"><b>${title}</b>${small ? `<small>${small}</small>` : ""}</button>${x}</li>`; }
  /** Asked once more on the same line, so nothing disappears by one wrong tap. */
  protected bin(kind: string, id: string | number, name: string, say: Word = "tl_drop"): string { const v = `${kind}:${id}`; return this.sure === v ? `<span class="asks"><button type="button" class="btn" data-act="keep">${this.t("cancel")}</button><button type="button" class="btn danger" data-act="drop" data-v="${esc(v)}">${this.t(say)}</button></span>` : `<button type="button" class="ib" data-act="ask_drop" data-v="${esc(v)}" aria-label="${esc(this.t("tl_drop_x", { x: name }))}">${this.i("trash")}</button>`; }
  protected none(w: Word): string { return `<p class="hint none">${this.t(w)}</p>`; }
  draw(): void {
    const had = document.activeElement as HTMLElement | null, inside = !!had && this.root.contains(had), mark = inside ? (had!.id && !had!.classList.contains("lo-selbtn") ? `#${CSS.escape(had!.id)}` : had!.dataset["act"] ? `[data-act="${had!.dataset["act"]}"][data-v="${CSS.escape(had!.dataset["v"] ?? "")}"]` : had!.dataset["pick"] ? `[data-pick="${had!.dataset["pick"]}"]` : "") : "", old = this.root.querySelector(".in")?.scrollTop ?? 0;
    this.root.innerHTML = `<div class="sheet settings tools2 v-${this.mark}" role="dialog" aria-label="${this.head()}"><header>${this.before() === null && !this.proof ? "" : `<button type="button" class="ib" data-act="to" data-v="${this.before() ?? ""}" aria-label="${this.t("back")}">${this.i("arrow-left")}</button>`}<h2>${this.head()}</h2><button type="button" class="ib" data-act="shut" aria-label="${this.t("close")}">${this.i("close")}</button></header><div class="in">${this.top()}${this.proof ? this.proofHtml(this.proof) : `${this.notice()}${this.body()}`}</div></div>`; this.wire(); const at = this.root.querySelector(".in"); if (at) at.scrollTop = old; if (mark) this.root.querySelector<HTMLElement>(mark)?.focus({ preventScroll: true });
  }
}
