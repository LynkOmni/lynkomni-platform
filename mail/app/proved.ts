/** Proof of sending: the sheet that shows the sealed record of one email to its sender, and the page behind the link for whoever has to check it. */
import { esc, type Bag } from "./app.js"; import { deviceKeys, Page } from "./gate.js"; import { Sheet } from "./sheet.js"; import { sizeOf } from "./pieces.js"; import type { Ask } from "./door.js"; import type { Word } from "./words.js";
import type { ProofSeen, SentStep } from "../src/sealed.js"; import { printOf } from "../src/print.js"; import { readMail } from "../src/mime.js";
import { qrSvg } from "../../ts/src/qr.js";
type T = (w: Word, x?: Record<string, string | number>) => string; type I = (n: string) => string; type Name = { name: string; address: string };
const DID: Record<SentStep["what"], [string, Word]> = { there: ["check", "ys_there"], late: ["clock", "tr_late"], going: ["clock", "tr_going"], refused: ["warning", "tr_refused"], seen: ["read", "ys_seen"], back: ["undo", "ys_back"] };
const at = (n: number): string => new Date(n).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" }), who = (p: Name): string => `${p.name ? `${esc(p.name)} ` : ""}<span dir="ltr">${esc(p.address)}</span>`, four = (s: string): string => s.replace(/(.{8})(?=.)/g, "$1 ");
/** The record itself: the same on the screen, behind the link and on paper. */
export function proofHtml(p: ProofSeen, t: T, i: I): string {
  const row = (w: Word, v: string): string => `<dt>${t(w)}</dt><dd>${v}</dd>`, hidden = typeof p.hidden === "number" ? p.hidden : p.hidden.length, all = [...p.to, ...p.cc, ...(typeof p.hidden === "number" ? [] : p.hidden)];
  const steps = (a: string): string => p.steps.filter((s) => s.address.toLowerCase() === a.toLowerCase()).map((s) => `<small class="${s.what === "refused" ? "bad" : ""}">${i(DID[s.what][0])}<span><b>${t(DID[s.what][1])}</b> ${esc(at(s.at))}${s.line === undefined ? "" : `. ${t(s.line ? "rd_locked" : "rd_open")}`}${s.code || s.words && !s.words.startsWith("company_rule") ? `<br>${t("ys_answer", { x: `<q dir="ltr">${esc([s.code || "", s.words].filter(Boolean).join(" "))}</q>` })}` : ""}</span></small>`).join("") || `<small>${i("clock")}<span>${t("ys_no_word")}</span></small>`;
  return `<p class="note ${p.whole ? "sealed" : "bad"}">${i(p.whole ? "shield" : "warning")}<span>${t(p.whole ? "ys_whole" : "ys_broken")}</span></p><dl class="proof">${row("ys_sent", esc(at(p.at)))}${row("from", who(p.from))}${row("rf_subject", `<bdi>${esc(p.subject) || t("ys_no_subject")}</bdi>`)}${p.files.length ? row("pr_files", p.files.map((f) => `<bdi>${esc(f.name)}</bdi> (${sizeOf(f.size)})`).join("<br>")) : ""}</dl><h3>${t("ys_people")}</h3><ul class="lines arrived">${all.map((a) => `<li>${i("user")}<span><b>${who(a)}</b>${steps(a.address)}</span></li>`).join("")}</ul>${hidden ? `<p class="hint">${t(typeof p.hidden === "number" ? "ys_hidden" : "ys_hidden_own", { n: hidden })}</p>` : ""}${p.apart ? `<p class="hint">${t(p.apart === "lock" ? "ys_lock" : "ys_poll")}</p>` : ""}<h3>${t("ys_marks")}</h3><dl class="proof small">${row("ys_number", String(p.number))}${row("ys_mid", `<span dir="ltr">${esc(p.mid)}</span>`)}${row("ys_print", `<span dir="ltr" class="code">${four(p.print)}</span>`)}${row("ys_seal", `<span dir="ltr" class="code">${four(p.seal)}</span>`)}</dl>`;
}
/** On paper, or as a PDF from the same window. With a link there is also a square to scan, which opens the live record. */
export function printProof(p: ProofSeen, link: string, t: T, i: I): void {
  const out = document.createElement("div"); out.className = "printout"; out.lang = document.documentElement.lang; out.innerHTML = `<h1>${t("ys_title")}</h1>${proofHtml(p, t, i)}<p>${t("ys_means")}</p>${link ? `<div class="scan">${qrSvg(link, t("ys_scan"), esc)}<p>${t("ys_scan")}<br><span dir="ltr">${esc(link)}</span></p></div>` : ""}`;
  document.querySelector(".printout")?.remove(); document.body.append(out); const was = document.title; document.title = `${t("ys_title")} ${p.number}`; addEventListener("afterprint", () => { out.remove(); document.title = was; }, { once: true }); window.print();
}

export class Proved extends Sheet {
  private p: (ProofSeen & { link: { address: string; ends: number } | null }) | null = null; private missing = false; private stops = false;
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private box: string, private id: string, private shuts: () => void, private may = true) { super(root, bag, ask, deviceKeys()); this.listen(); this.draw(); void this.read(); }
  private async read(): Promise<void> { const a = await this.ask("proof.see", { box: this.box, id: this.id }); if (a.error === "proof_none") this.missing = true; else if (a.error) this.note = this.wrong(a, ""); else this.p = a.v as Proved["p"]; this.draw(); }
  protected act(a: string): void {
    const p = this.p; switch (a) {
      case "shut": this.shuts(); return; case "ys_paper": if (p) printProof(p, p.link?.address ?? "", this.t, (n) => this.i(n)); return;
      case "ys_link": void this.go(a, "proof.link", { box: this.box, id: this.id }, "", (l: { address: string; ends: number }) => { p!.link = l; this.copy(l.address); }); return; case "ys_copy": this.copy(p!.link!.address); return;
      case "ys_stop": if (!this.stops) { this.stops = true; this.draw(); return; } void this.go(a, "proof.unlink", { box: this.box, id: this.id }, "", () => { p!.link = null; this.stops = false; this.note = { level: "success", text: this.t("ys_stopped") }; }); return; case "ys_not": this.stops = false; this.draw(); return;
    }
  }
  private copy(x: string): void { void navigator.clipboard?.writeText(x).then(() => { this.note = { level: "success", text: this.t("lk_copied") }; this.draw(); }, () => undefined); }
  protected get mark(): string { return "proof"; } protected head(): string { return this.t("ys_title"); } protected before(): string | null { return null; } protected top(): string { return ""; }
  protected body(): string {
    const p = this.p, t = this.t; if (this.missing) return `<p>${t("ys_none")}</p>`; if (!p) return this.note ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const l = p.link;
    return `${proofHtml(p, t, (n) => this.i(n))}<p class="hint">${t("ys_means")}</p>${this.may ? `<h3>${t("ys_share")}</h3><p class="hint">${t("ys_share_say")}</p>${l ? `<p class="made" dir="ltr">${esc(l.address)}</p><p class="hint">${t("ys_ends", { d: new Date(l.ends).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }) })}</p>` : ""}` : ""}<div class="adds">${this.btn("ys_paper", t("ys_paper"), !l)}${!this.may ? "" : !l ? this.btn("ys_link", t("ys_link")) : this.stops ? `${this.btn("ys_not", t("cancel"))}${this.btn("ys_stop", t("ys_stop_sure"))}` : `${this.btn("ys_copy", t("g_copy"), true)}${this.btn("ys_stop", t("ys_stop"))}`}</div>`;
  }
}

/** Behind the link: the record, and a place to check a copy of the email. The copy is read in this browser and goes nowhere. */
export class Proven extends Page {
  private p: ProofSeen | null = null; private over = false; private same: "" | "same" | "other" | "none" = "";
  constructor(root: HTMLElement, bag: Bag, ask: Ask, private which: string) { super(root, bag, ask, deviceKeys()); this.root.classList.add("mail", "gate"); this.root.classList.toggle("dark", bag.dark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches); this.listen(); this.draw(); void this.read(); }
  private async read(): Promise<void> { this.note = null; const a = await this.ask("proof.open", { link: this.which }); if (a.error === "link_unknown" || a.error === "asked_wrong") this.over = true; else if (a.error) this.note = this.wrong(a, ""); else { this.p = a.v as ProofSeen; document.title = `${this.t("ys_title")} ${this.p.number}`; } this.draw(); }
  protected act(a: string): void { if (a === "again") void this.read(); if (a === "ys_paper" && this.p) printProof(this.p, location.href.includes("#proof=") ? location.href : "", this.t, (n) => this.i(n)); }
  protected override took(_id: string, f: File | undefined): void { if (!f || !this.p) return; void f.arrayBuffer().then(async (b) => { let print = ""; try { const m = readMail(new Uint8Array(b)); if (m.from.length && m.mid) print = await printOf(m); } catch { /* not an email */ } this.same = !print ? "none" : print === this.p!.print ? "same" : "other"; this.draw(); this.root.querySelector<HTMLElement>(".said")?.focus(); }); }
  draw(): void {
    const b = this.bag.brand, p = this.p, t = this.t, i = (n: string): string => this.i(n), head = this.over ? t("v_over") : p || this.note ? t("ys_title") : t("loading");
    const body = this.over ? `<p>${t("v_over_say")}</p>` : !p ? this.note ? this.btn("again", t("again"), true) : "" : `${proofHtml(p, t, i)}<p class="hint">${t("ys_means")}</p>${p.apart ? "" : `<h3>${t("ys_check")}</h3><p class="hint">${t("ys_check_say")}</p><label class="btn pickup">${i("doc")}${t("ys_choose")}<input id="copy" type="file" accept=".eml,message/rfc822" class="off"></label>${this.same ? `<p class="note said ${this.same === "same" ? "sealed" : "bad"}" tabindex="-1" role="status">${i(this.same === "same" ? "check" : "warning")}<span>${t(this.same === "same" ? "ys_same" : this.same === "other" ? "ys_other" : "ys_no_email")}</span></p>` : ""}`}<div class="two">${this.btn("ys_paper", t("ys_paper"), true)}</div>`;
    this.root.innerHTML = `<div class="frame"><main class="card wide" data-step="proof${this.over ? "-over" : p ? "" : "-wait"}"><div class="ask"><img class="l" alt="${esc(b.name)}" src="${b.full.light}"><img class="d" alt="${esc(b.name)}" src="${b.full.dark}"><h1 tabindex="-1">${head}</h1></div><div class="fill"><div class="form2">${this.notice()}${body}</div></div></main></div>`; this.wire();
  }
}
