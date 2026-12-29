/** What the reader of a locked email sees behind its link: how it opens, then the email itself. No login. It can't be printed or passed on from here, and the page says honestly that a photo of the screen still can be. */
import { esc, type Bag } from "./app.js";
import type { Answer, Ask } from "./door.js";
import { deviceKeys, Page } from "./gate.js";
import { sizeOf } from "./pieces.js";
import { emailFieldHtml } from "../../ts/src/emailfield.js";
import { codeFieldHtml } from "../../ts/src/codefield.js";
interface Look { how: "code" | "password"; hint: string; ends: number; from: { name: string; address: string } }
interface Mail { from: { name: string; address: string }; subject: string; at: number; ends: number; to: { name: string; address: string }[]; cc: { name: string; address: string }[]; html: string; files: { name: string; size: number; type: string; link: string }[] }
type State = "opening" | "address" | "digits" | "password" | "open" | "over";
export class Locked extends Page {
  private id: string; private secretPart: string; private state: State = "opening"; private look: Look | null = null; private mail: Mail | null = null; private sent: number[] = [];
  /** `link` is the part of the address after #locked=. It stays there, so the page can be opened again. */
  constructor(root: HTMLElement, bag: Bag, ask: Ask, link: string) { super(root, bag, ask, deviceKeys()); [this.id = "", this.secretPart = ""] = link.split("."); this.root.classList.add("mail", "gate", "lockedpage"); const dark = bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches; this.root.classList.toggle("dark", dark); this.root.classList.toggle("light", !dark); this.listen(); this.draw(); void this.begin(""); }
  private call(name: string, more: Record<string, unknown> = {}): Promise<Answer> { return this.ask(name, { link: this.id, code: this.secretPart, ...more }); }
  private async begin(act: string): Promise<void> { this.busy = act; this.note = null; if (act) this.draw(); const a = await this.call("lock.look"); this.busy = ""; if (this.over(a)) return; if (a.error) this.note = this.wrong(a, ""); else { this.look = a.v as Look; this.state = this.look.how === "code" ? "address" : "password"; } this.draw(); }
  /** One answer for a link that ended, was taken back or never was. */
  private over(a: Answer): boolean { if (a.error !== "link_unknown" && a.error !== "link_over" && a.error !== "asked_wrong") return false; this.state = "over"; this.look = null; this.mail = null; this.busy = ""; this.note = null; this.draw(); this.root.querySelector<HTMLElement>("h1")?.focus(); return true; }
  private address(): string { return (this.v["name"] ?? "").trim(); }
  protected act(a: string): void { if (a === "again") void this.begin(a); else if (a === "code" || a === "resend") void this.send(a); else if (a === "enter") void this.enter(); else if (a === "other") { this.state = "address"; this.note = null; delete this.v["code"]; this.draw(); this.root.querySelector<HTMLElement>("#name")?.focus(); } }
  private async send(act: string): Promise<void> {
    if (this.busy) return; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.address())) { this.note = { level: "error", field: "name", text: this.t("lx_v_address"), how: this.s("fd_type_again") }; this.draw(); return; }
    this.busy = act; this.note = null; this.draw(); const a = await this.call("lock.code", { to: this.address() }); this.busy = ""; if (this.over(a)) return; if (a.error) this.note = this.wrong(a, "name"); else { this.sent.push(Date.now() / 1000); this.state = "digits"; delete this.v["code"]; } this.draw(); this.root.querySelector<HTMLElement>("#code")?.focus();
  }
  private async enter(): Promise<void> {
    if (this.busy) return; const digits = this.state === "digits", what = digits ? (this.v["code"] ?? "").replace(/\D/g, "") : this.v["pass"] ?? "", field = digits ? "code" : "pass"; if (digits ? what.length !== 6 : !what) { this.note = { level: "error", field, text: this.t(digits ? "lx_v_six" : "lx_v_need"), how: this.s("fd_type_again") }; this.draw(); return; }
    this.busy = "enter"; this.note = null; this.draw(); const a = await this.call("lock.open", digits ? { to: this.address(), digits: what } : { password: what }); this.busy = ""; if (this.over(a)) return;
    if (a.error === "code_wrong") this.note = { level: "error", field, text: this.t("lx_v_code_wrong"), how: this.t("lx_v_code_how") }; else if (a.error === "password_wrong") this.note = { level: "error", field, text: this.t("v_wrong"), how: this.s("fd_type_again") }; else if (a.error) this.note = this.wrong(a, field); else { this.mail = a.v as Mail; this.state = "open"; this.v = {}; document.title = `${this.mail.subject || this.t("ln_no_subject")} · ${this.mail.from.name || this.mail.from.address}`; } this.draw(); this.root.querySelector<HTMLElement>(this.mail ? "h1" : `#${field}`)?.focus();
  }
  draw(): void {
    const b = this.bag.brand, l = this.look, m = this.mail, day = (at: number): string => new Date(at).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }), from = l ? `<b>${esc(l.from.name || l.from.address)}</b>` : "", logo = `<img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}">`;
    if (m) {
      const who = (p: { name: string; address: string }): string => `<bdi>${esc(p.name || p.address)}</bdi>`;
      this.root.innerHTML = `<div class="frame"><main class="card wide" data-step="locked-open"><div class="ask">${logo}<h1 tabindex="-1" dir="auto">${esc(m.subject || this.t("ln_no_subject"))}</h1><p class="from"><b>${esc(m.from.name)}</b> <bdi dir="ltr">${esc(m.from.address)}</bdi><br>${this.t("to_x", { x: [...m.to, ...m.cc].map(who).join(", ") })}<br>${day(m.at)}</p></div><div class="fill"><div class="text">${m.html}</div>${m.files.length ? `<ul class="lines">${m.files.map((f) => `<li>${this.i("doc")}<span><b>${esc(f.name)}</b><small>${sizeOf(f.size)}</small></span>${this.bag.live ? `<a class="btn" href="${esc(f.link)}" download="${esc(f.name)}">${this.t("download")}</a>` : ""}</li>`).join("")}</ul>` : ""}<p class="hint">${this.t("lx_v_until", { t: day(m.ends) })} ${this.t("lx_v_only")}</p></div></main><p class="noprint">${this.t("lx_v_no_print")}</p></div>`; this.wire(); return;
    }
    let head = "", under = "", body = ""; const until = l ? `<p class="hint">${this.t("lx_v_until", { t: day(l.ends) })}</p>` : "";
    switch (this.state) {
      case "opening": head = this.note ? "" : this.t("loading"); body = this.note ? this.btn("again", this.t("again"), true) : ""; break;
      case "over": head = this.t("lx_v_over"); under = `<p>${this.t("lx_v_over_say")}</p>`; break;
      case "address": head = this.t("lx_v_title"); under = `<p>${this.t("lx_v_say", { x: from })}</p>`; body = `${emailFieldHtml({ t: this.s }, { id: "name", label: this.t("g_email"), text: this.v["name"] ?? "" })}${this.btn("code", this.t("lx_v_send"), true)}${until}`; break;
      case "digits": head = this.t("lx_v_title"); under = `<p>${this.t("lx_v_sent", { x: `<bdi dir="ltr"><b>${esc(this.address())}</b></bdi>` })}</p>`; body = `${codeFieldHtml({ t: this.s, lang: document.documentElement.lang || "en" }, { id: "code", label: this.t("g_code"), value: this.v["code"] ?? "", act: "code", resendAct: "resend", sent: this.sent })}${this.btn("enter", this.t("lx_open_mail"), true)}<p class="foot">${this.link("other", this.t("lx_v_other"))}</p>`; break;
      default: head = this.t("lx_v_title"); under = `<p>${this.t("lx_v_pass", { x: from })}</p>${l?.hint ? `<blockquote class="said">${this.t("lx_v_hint", { h: `<bdi>${esc(l.hint)}</bdi>` })}</blockquote>` : ""}`; body = `${this.secret("pass", this.t("lx_pass"), "off")}${this.btn("enter", this.t("lx_open_mail"), true)}${until}`;
    }
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="locked-${this.state}"><div class="ask">${logo}<h1 tabindex="-1">${head}</h1>${under}</div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
