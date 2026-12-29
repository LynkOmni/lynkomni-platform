/** What a trusted person sees behind their link: say yes, ask to read the mailbox, how long it still takes, and the way in when the time is over. No login until then. */
import { esc, type Bag } from "./app.js";
import type { Answer, Ask } from "./door.js";
import { deviceKeys, Page } from "./gate.js";
import { codeFieldHtml } from "../../ts/src/codefield.js";
import type { TrustPage } from "../src/trust.js";
type State = "opening" | "over" | "page" | "digits" | "in";
export class Trusting extends Page {
  private id: string; private secretPart: string; private state: State = "opening"; private p: TrustPage | null = null; private sent: number[] = []; private wants: "trust.ask" | "trust.enter" = "trust.ask"; private way: { how: "yours" | "sign_in" | "new"; login: string; address?: string } | null = null;
  /** `link` is the part of the address after #trust=. It stays there, so the page can be opened again. */
  constructor(root: HTMLElement, bag: Bag, ask: Ask, link: string, private leave: (to: string) => void) { super(root, bag, ask, deviceKeys()); [this.id = "", this.secretPart = ""] = link.split("."); this.root.classList.add("mail", "gate"); const dark = bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches; this.root.classList.toggle("dark", dark); this.root.classList.toggle("light", !dark); this.listen(); this.draw(); void this.look("", "trust.look"); }
  private call(name: string, more: Record<string, unknown> = {}): Promise<Answer> { return this.ask(name, { link: this.id, code: this.secretPart, ...more }); }
  private over(a: Answer): boolean { if (a.error !== "link_unknown" && a.error !== "link_over" && a.error !== "asked_wrong") return false; this.state = "over"; this.p = null; this.busy = ""; this.note = null; this.draw(); this.focus("h1"); return true; }
  private focus(s: string): void { this.root.querySelector<HTMLElement>(s)?.focus(); }
  private async look(act: string, name: string): Promise<void> { if (this.busy) return; this.busy = act; this.note = null; if (act) this.draw(); const a = await this.call(name); this.busy = ""; if (this.over(a)) return; if (a.error) this.note = this.wrong(a, ""); else { this.p = a.v as TrustPage; this.state = "page"; } this.draw(); if (act) this.focus("h1"); }
  protected act(a: string): void {
    if (a === "again") void this.look(a, "trust.look"); else if (a === "yes") void this.look(a, "trust.yes"); else if (a === "ask" || a === "open") { this.wants = a === "ask" ? "trust.ask" : "trust.enter"; void this.send(a); } else if (a === "code" || a === "resend") void this.send(a); else if (a === "enter") void this.enter(); else if (a === "stay") { this.state = "page"; this.note = null; delete this.v["code"]; this.draw(); this.focus("h1"); } else if (a === "in") this.leave(this.way!.address ?? "");
  }
  private async send(act: string): Promise<void> { if (this.busy) return; this.busy = act; this.note = null; this.draw(); const a = await this.call("trust.code"); this.busy = ""; if (this.over(a)) return; if (a.error) this.note = this.wrong(a, ""); else { this.sent.push(Date.now() / 1000); this.state = "digits"; delete this.v["code"]; } this.draw(); this.focus("#code"); }
  private async enter(): Promise<void> {
    if (this.busy) return; const digits = (this.v["code"] ?? "").replace(/\D/g, ""); if (digits.length !== 6) { this.note = { level: "error", field: "code", text: this.t("lx_v_six"), how: this.s("fd_type_again") }; this.draw(); return; }
    this.busy = "enter"; this.note = null; this.draw(); const a = await this.call(this.wants, { digits }); this.busy = ""; if (this.over(a)) return; if (a.error === "code_wrong") this.note = { level: "error", field: "code", text: this.t("lx_v_code_wrong"), how: this.t("lx_v_code_how") }; else if (a.error === "trust_waits" || a.error === "trust_runs") { this.v = {}; await this.look("again", "trust.look"); return; } else if (a.error) this.note = this.wrong(a, "code"); else { this.v = {}; if (this.wants === "trust.ask") { this.p = a.v as TrustPage; this.state = "page"; } else { this.way = a.v as NonNullable<Trusting["way"]>; this.state = "in"; } } this.draw(); this.focus(this.note ? "#code" : "h1");
  }
  draw(): void {
    const b = this.bag.brand, p = this.p, day = (at: number): string => new Date(at).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }), x = p ? `<bdi>${esc(p.from.name || p.from.address)}</bdi>` : "", bold = `<b>${x}</b>`; let head = "", under = "", body = "";
    switch (this.state) {
      case "opening": head = this.note ? "" : this.t("loading"); body = this.note ? this.btn("again", this.t("again"), true) : ""; break;
      case "over": head = this.t("tp_over"); under = `<p>${this.t("tp_over_say")}</p>`; break;
      case "digits": head = this.t(this.wants === "trust.ask" ? "tp_ask" : "tp_open"); under = `<p>${this.t("tp_code", { x: `<bdi dir="ltr"><b>${esc(p!.to)}</b></bdi>` })}</p>`; body = `${codeFieldHtml({ t: this.s, lang: document.documentElement.lang || "en" }, { id: "code", label: this.t("g_code"), value: this.v["code"] ?? "", act: "code", resendAct: "resend", sent: this.sent })}${this.btn("enter", this.t(this.wants === "trust.ask" ? "tp_ask_go" : "tp_open"), true)}<p class="foot">${this.link("stay", this.t("back"))}</p>`; break;
      case "in": { const w = this.way!, at = `<bdi dir="ltr"><b>${esc(w.login)}</b></bdi>`; head = this.t("tp_in"); under = `<p>${this.t(w.how === "yours" ? "tp_in_yours" : w.how === "sign_in" ? "tp_in_again" : "tp_in_new", { x: bold, a: at })}</p><p>${this.t("tp_only_read")}</p>`; body = this.btn("in", this.t(w.how === "new" ? "tp_in_make" : "tp_in_go"), true); break; }
      default: {
        const rule = `<ul class="says"><li>${this.t("tp_rule_ask")}</li><li>${this.t("tp_rule_no", { x, n: p!.days })}</li><li>${this.t("tp_rule_read")}</li></ul>`; if (p!.state === "invited") { head = this.t("tp_trusts", { x }); under = `<p>${this.t("tp_trusts_say", { x: bold })}</p>`; body = `${rule}${this.btn("yes", this.t("tp_yes"), true)}`; }
        else if (p!.state === "ready") { head = this.t("tp_ready", { x }); under = `<p>${this.t("tp_ready_say", { x: bold, n: p!.days })}</p>`; body = `<p class="note ask">${this.i("info")}<span>${this.t("tp_keep")}</span></p>${this.btn("ask", this.t("tp_ask"))}`; }
        else if (p!.state === "asked" && !p!.now) { head = this.t("tp_waits"); under = `<p>${this.t("tp_waits_say", { x: bold, d: `<b>${day(p!.opens)}</b>` })}</p>`; body = this.btn("again", this.t("dm_again")); }
        else { head = this.t("tp_now", { x }); under = `<p>${this.t("tp_now_say", { x: bold })}</p><p>${this.t("tp_only_read")}</p>`; body = this.btn("open", this.t("tp_open"), true); }
      }
    }
    this.root.innerHTML = `<div class="frame"><main class="card" data-step="trust-${this.state === "page" ? p!.now ? "now" : p!.state : this.state}"${this.busy ? ` aria-busy="true"` : ""}><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${head}</h1>${under}</div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
