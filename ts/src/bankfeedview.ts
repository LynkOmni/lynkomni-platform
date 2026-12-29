/** LynkAcc's bank feeds on screen (enterprise step 11; catalog/gl.v1.json bank_feeds; Johnny's ERP-11C): each bank account with its
 *  consent, connecting, renewing and ending a feed, bringing lines in, and what was held back. Drawn only here from
 *  ts/src/bankfeedlive.ts. Words live in web/office (prefix bf_). The host binds data-act (of:bf:...) and data-in (of:bf:...). */
import { LiveBankFeeds, SandboxBankFeed } from "./bankfeedlive.js";
import type { BfConsent } from "./bankfeedlive.js";
import type { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { glDecimals } from "./glcore.js";

export interface BfCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; country?: () => string; /** A provider is signed in the business's country. */ signed?: () => boolean }
export const BF_PAGES = ["acc_feeds"] as const;
/** The sample's senior accountant keeps the bank; the owner and the manager may too. */
const BF_PEOPLE = ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role === "staff" ? "accountant" : p.role }));
const bfEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class BfView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; sampleOn = false; jump: string | null = null;
  private bank = new SandboxBankFeed(); private E: LiveBankFeeds | null = null; private of: LiveBooks | null = null;
  constructor(private c: BfCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  /** The feeds of the books open now. Until a provider is signed, only the labelled sample runs, on the sandbox. */
  get X(): LiveBankFeeds {
    const b = this.c.books();
    if (!this.E || this.of !== b) { this.of = b; this.E = new LiveBankFeeds(b, BF_PEOPLE, this.bank, () => this.c.today, () => this.c.country?.() || b.gl.entity?.jurisdiction || "", () => this.sampleOn || !!this.c.signed?.()); }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:bf:${bfEsc(act)}">${bfEsc(this.t(word))}</button>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${bfEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${bfEsc(this.t(head[i]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private money(n: number, acct: string): string { const ccy = this.c.books().bankCurrency(acct), d = glDecimals(ccy) ?? 2, per = 10 ** d, a = Math.abs(n); return `<bdi class="of-nowrap">${bfEsc(`${n < 0 ? "-" : ""}${ccy} ${Math.trunc(a / per).toLocaleString("en")}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`)}</bdi>`; }
  private name(acct: string): string { const b = this.c.books(); return b.banks.account(acct, b.gl.entity?.currency ?? "").name || this.t("of_acct_1020"); }
  private state(c: BfConsent | null): string {
    const st = this.X.stateOf(c), day = st === "live" || st === "expired" ? c!.until : "";
    return `${bfEsc(this.t(`bf_st_${st}`, { day }))}${c?.renewing ? `<br><span class="note">${bfEsc(this.t("bf_renewing"))}</span>` : c && this.X.endsSoon(c) ? `<br><span class="note">${bfEsc(this.t("sc_renew_soon"))}</span>` : ""}`;
  }

  draw(page: string): string {
    const X = this.X, B = this.c.books(), on = X.available();
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const top = `<h1>${bfEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${bfEsc(this.t("bf_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="bfWho"><span>${bfEsc(this.t("acl_working_as"))}</span><select id="bfWho" data-in="of:bf:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${bfEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}
      <p class="note">${bfEsc(this.t("bf_rule"))}</p>`;
    if (!on) return `${top}<div class="of-empty"><p>${bfEsc(this.t("bf_soon"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${this.btn("go:acc_banks", "of_page_acc_banks")}</div></div>`;
    const rows = B.banks.codes().map((acct) => {
      const c = X.consent(acct), st = X.stateOf(c), a: string[] = [];
      if (st === "none" || st === "revoked" || st === "refused") a.push(this.btn(`ask:${acct}`, "bf_connect", "primary"));
      if (st === "asked" || c?.renewing) { if (this.sampleOn) a.push(this.btn(`yes:${c!.id}`, "bf_sample_yes")); }
      else if (st === "expired" || (st === "live" && X.endsSoon(c!))) a.push(this.btn(`ask:${acct}`, "bf_renew", "primary"));
      if (st === "live") a.push(this.btn(`pull:${acct}`, "bf_pull", X.endsSoon(c!) ? "secondary" : "primary"));
      if (st === "live" || st === "asked" || st === "expired") a.push(this.btn(`end:${acct}`, "bf_end", "link"));
      return [`${bfEsc(this.name(acct))} <bdi class="note">${bfEsc(acct)}</bdi>`, this.state(c), `<span class="acl-acts">${a.join("")}</span>`];
    });
    const pulls = X.pulls.slice().reverse().slice(0, 12).map((p) => [`<bdi>${bfEsc(p.day)}</bdi>`, bfEsc(this.name(p.acct)), bfEsc(this.t("bf_pulled", { added: p.added.length, already: p.already, held: p.held.length }))]);
    const held = X.held().map(({ acct, line: l }) => [`<bdi>${bfEsc(l.date)}</bdi>`, bfEsc(this.name(acct)), bfEsc(l.ref || l.desc || ""), l.amount === null ? "–" : this.money(l.amount, acct)]);
    return `${top}${this.table(["gl_f_bank_account", "bf_col_consent", "of_col_action"], rows)}
      ${pulls.length ? `<h2>${bfEsc(this.t("bf_pulls"))}</h2>${this.table(["of_col_date", "gl_f_bank_account", "of_col_what"], pulls)}` : ""}
      ${held.length ? `<h2>${bfEsc(this.t("bf_held"))}</h2>${this.table(["of_col_date", "gl_f_bank_account", "acl_f_ref", "of_col_amount"], held, [3])}` : ""}
      <div class="acl-acts">${this.btn("go:acc_banks", "of_page_acc_banks")}</div>`;
  }
  /** The sample: the main bank account asks for a feed; the bank's yes and three lines are made up and labelled. */
  private loadSample(): void {
    this.sampleOn = true; this.E = null;
    const X = this.X, d = (n: number): string => fromDayNumber(dayNumber(this.c.today) - n), acct = this.c.books().banks.codes()[0]!, r = X.ask(acct, "u-amina"); if (!r.ok) return;
    this.sampleYes(r.id!);
    this.bank.sample[`sample-${r.id}`] = [{ id: "s1", date: d(3), amount: 125_000, ref: "INV-1001", desc: this.t("bf_s_receipt") }, { id: "s2", date: d(2), amount: -42_000, ref: "RENT" }, { id: "s3", date: d(1), amount: -1_500, ref: "FEE" }];
  }
  private sampleYes(id: string): void { this.X.answer(id, { granted: true, ref: `sample-${id}`, until: fromDayNumber(dayNumber(this.c.today) + 90) }); }

  act(a: string): boolean {
    if (!a.startsWith("of:bf:")) return false;
    const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X; this.note = null;
    const said = (r: { ok: boolean; why?: string }, ok: string, vars?: Record<string, string | number>): void => { this.note = r.ok ? { ok: true, text: this.t(ok, vars) } : { ok: false, text: this.t(r.why ?? "fa_why_state") }; };
    if (k === "sample") { if (!this.sampleOn && !X.consents.length) this.loadSample(); }
    else if (k === "go") this.jump = v;
    else if (k === "ask") said(X.ask(v, this.who), "bf_ok_asked");
    else if (k === "yes") { if (this.sampleOn) this.sampleYes(v); }
    else if (k === "end") said(X.revoke(v, this.who), "bf_ok_ended");
    else if (k === "pull") { const r = X.pull(v, this.who); said(r, "bf_pulled", { added: r.added ?? 0, already: r.already ?? 0, held: r.held ?? 0 }); }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:bf:")) return false;
    if (key === "of:bf:who" && ACC_PEOPLE.some((p) => p.id === value)) this.who = value;
    return true;
  }
}
