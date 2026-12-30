/** LynkAcc's paper and cards on screen (claude/lynkomni-options-lynkacc.md piece 3): the business's own cheques, taking cash and customers'
 *  cheques to the bank, its credit cards, and the businesses an accountant looks after. Rules: ts/src/acclive.ts and accclients.ts. Words ac_
 *  (web/office). Acts of:cq:…. Drawn only here. */
import { cqAnswer, cqEnd, cqInvite, cqMay, cqOpen, cqRows } from "./accclients.js";
import type { CqClient } from "./accclients.js";
import { AdDesk, adEsc } from "./accdayview.js";
import type { AdCtx } from "./accdayview.js";
import { ACC_CHEQUE_SPOTS } from "./acclive.js";
import type { Cheque, ChequeSpots, Deposit, Result } from "./acclive.js";
import { parseAmount } from "./enterprise.js";
import { handleFieldHtml } from "./usernames.js";
import { deliverOutput, printPage } from "./outputs.js";

export const CQ_PAGES = ["acc_cheques", "acc_deposit", "acc_cards", "acc_clients"] as const;
export interface CqCtx extends AdCtx { clients: () => CqClient[]; handle: () => string; lang: () => string; dir: () => "ltr" | "rtl"; plus: (day: string, days: number) => string }
const CQ_SPOT_KEYS = ["date", "payee", "words", "amount"] as const;

export class CqView extends AdDesk {
  private shown = ""; private picked = new Set<string>(); private open = "";
  constructor(private k: CqCtx) { super(k, "cq"); }
  private day(key: string): string { return this.f[key] ??= this.k.today(); }
  private sum(raw: string | undefined): number | null { const t = (raw ?? "").trim(); return t ? parseAmount(t, this.k.decimals()) : 0; }
  private bankAcct(key: string): string { const L = this.k.books().banks.codes(); return L.includes(this.f[key] ?? "") ? this.f[key]! : L[0]!; }
  private bankPick(key: string): string { const L = this.k.books().banks.codes(); return L.length > 1 ? this.select(key, "gl_mk_bank_account", this.bankAcct(key), L.map((c) => [c, this.name(c)])) : ""; }

  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; this.open = ""; }
    if (!this.k.books().entries.length && page !== "acc_clients") return `${this.head(page)}${this.empty()}`;
    return `${this.head(page)}${page === "acc_cheques" ? this.cheques() : page === "acc_deposit" ? this.deposit() : page === "acc_cards" ? this.cards() : this.clients()}`;
  }

  // ---- the business's own cheques -----------------------------------------------------------------------------------------------------
  private cheques(): string {
    const B = this.k.books(), acct = this.bankAcct("acct"), me = this.k.who(), owed = [...new Set(B.openItems("suppliers", this.k.today()).items.map((i) => i.party))], kind = this.f["for"] === "cost" ? "cost" : "owed", who = kind === "owed" ? (owed.includes(this.f["payee"] ?? "") ? this.f["payee"]! : owed[0] ?? "") : this.f["payee"] ?? "", m = (n: number): string => adEsc(this.k.money(n)), L = B.cheques.filter((c) => c.acct === acct).slice().reverse();
    this.day("date"); this.f["no"] ??= String(B.nextCheque(acct)); const form = `<section class="of-form"><h2>${adEsc(this.t("cq_write"))}</h2><p class="note">${adEsc(this.t("cq_cheque_how"))}</p><div class="acl-form">${this.bankPick("acct")}${this.select("for", "cq_f_for", kind, [["owed", this.t("cq_for_owed")], ["cost", this.t("cq_for_cost")]])}${kind === "cost" ? `${this.field("payee", "cq_f_payee", "of_hint_customer")}${this.select("account", "acl_f_account", this.f["account"] ?? "6000", this.choices(["expense"]))}` : owed.length ? this.select("payee", "cq_f_payee", who, owed.map((x) => [x, `${x} · ${this.k.money(B.owedTo(x))}`])) : ""}
      ${this.field("no", "cq_f_no", "of_hint_qty", "numeric")}${this.field("date", "acl_f_date", "of_hint_date", "numeric", "date")}${this.field("amount", "of_col_amount", "of_hint_price", "decimal")}${this.field("words", "cq_f_words", "cq_words_eg")}${this.field("what", "acl_f_ref", "of_hint_invoice")}</div>${kind === "owed" && !owed.length ? `<p class="note">${adEsc(this.t("cq_owed_none"))}</p>` : ""}<div class="acl-acts">${this.btn("write", "cq_write", "primary")}</div></section>`;
    const state = (c: Cheque): string => { const day = B.cleared(c); return adEsc(c.state === "to_sign" ? this.t("cq_s_to_sign") : c.state === "stopped" ? `${this.t("ag_state_stopped")} · ${c.why}` : day ? this.t("cq_s_paid", { date: day }) : this.t("cq_s_out")); };
    const acts = (c: Cheque): string => `${c.state === "to_sign" && c.by !== me ? this.btn(`sign:${c.id}`, "cq_sign", "primary", String(c.no)) : ""}${c.state === "signed" ? this.btn(`print:${c.id}`, "of_out_print", "secondary", String(c.no)) : ""}${c.state !== "stopped" && !B.cleared(c) ? this.btn(`stop:${c.id}`, "ag_stop", "secondary", String(c.no)) : ""}`;
    const stop = this.open.startsWith("stop:") ? B.cheques.find((c) => c.id === this.open.slice(5)) : undefined;
    return `${form}${stop ? `<div class="card"><h3>${adEsc(this.t("cq_stop_no", { n: stop.no }))}</h3><p class="note">${adEsc(this.t("cq_stop_how"))}</p>${this.field("why", "acl_f_reason", "cq_stop_eg")}<div class="acl-acts">${this.btn(`stopped:${stop.id}`, "ag_stop", "primary")}${this.btn("shut", "of_cancel")}</div></div>` : ""}<h2>${adEsc(this.t("cq_list"))}</h2>${L.length ? this.table(["cq_f_no", "cq_f_payee", "acl_f_date", "of_col_amount", "of_col_state", "of_col_action"], L.map((c) => [String(c.no), `${adEsc(c.payee)}${c.what ? `<br><span class="note">${adEsc(c.what)}</span>` : ""}`, `<bdi>${adEsc(c.date)}</bdi>`, m(c.amount), state(c), acts(c)]), [3]) : `<p class="note">${adEsc(this.t("cq_none"))}</p>`}${this.spots(acct)}`;
  }
  /** Where the bank's own cheque paper wants each word. */
  private spots(acct: string): string {
    const S = this.k.books().spots[acct] ?? ACC_CHEQUE_SPOTS, W: Record<string, string> = { date: "acl_f_date", payee: "cq_f_payee", words: "cq_f_words", amount: "of_col_amount" };
    return `<details class="card"${this.open === "spots" ? " open" : ""}><summary>${adEsc(this.t("cq_paper"))}</summary><p class="note">${adEsc(this.t("cq_paper_how"))}</p>${CQ_SPOT_KEYS.map((x) => `<fieldset class="acl-form"><legend>${adEsc(this.t(W[x]!))}</legend>${([["x", "cq_from_left"], ["y", "cq_from_top"]] as const).map(([d, w], i) => { const id = `s${d}_${x}`; this.f[id] ??= String(S[x][i as 0 | 1]); return this.field(id, w, "cq_mm_eg", "numeric"); }).join("")}</fieldset>`).join("")}<div class="acl-acts">${this.btn("spots", "acl_save", "primary")}${this.btn("test", "cq_test")}</div></details>`;
  }
  private paper(c: { date: string; payee: string; words: string; amount: number }, S: ChequeSpots): void {
    const at = (k: typeof CQ_SPOT_KEYS[number], text: string): string => `<div style="position:absolute;left:${S[k][0]}mm;top:${S[k][1]}mm;white-space:nowrap">${adEsc(text)}</div>`;
    printPage(`<!DOCTYPE html><html lang="${adEsc(this.k.lang())}"><head><meta charset="utf-8"><title>${adEsc(this.t("acl_bk_cheque"))}</title><style>@page{margin:0}body{margin:0;font:12pt sans-serif}</style></head><body>${at("date", c.date)}${at("payee", c.payee)}${at("words", c.words)}${at("amount", this.k.money(c.amount))}</body></html>`);
  }

  // ---- cash and cheques to the bank -----------------------------------------------------------------------------------------------------
  private total(): number { return this.k.books().chequesHeld().filter((h) => this.picked.has(h.entry)).reduce((s, h) => s + h.amount, 0) + Math.max(0, this.sum(this.f["cash"]) ?? 0); }
  private deposit(): string {
    const B = this.k.books(), H = B.chequesHeld(), m = (n: number): string => adEsc(this.k.money(n)), D = B.deposits.slice().reverse(); this.day("ddate");
    return `<section class="of-form"><h2>${adEsc(this.t("cq_take"))}</h2><p class="note">${adEsc(this.t("cq_take_how"))}</p>${H.length ? this.table(["cq_f_no", "of_customer", "acl_f_date", "of_col_amount"], H.map((h) => [`<label class="of-check"><input type="checkbox" data-act="of:cq:pick:${adEsc(h.entry)}"${this.picked.has(h.entry) ? " checked" : ""} aria-label="${adEsc(`${h.party} ${this.k.money(h.amount)}`)}"><span>${adEsc(h.ref || "–")}</span></label>`, adEsc(h.party), `<bdi>${adEsc(h.date)}</bdi>`, m(h.amount)]), [3]) : `<p class="note">${adEsc(this.t("cq_held_none"))}</p>`}
      <div class="acl-form">${this.bankPick("dacct")}${this.field("ddate", "acl_f_date", "of_hint_date", "numeric", "date")}${this.field("cash", "acl_way_cash", "of_hint_price", "decimal")}${this.field("slip", "acl_f_ref", "of_hint_invoice")}</div><p role="status" id="cqTotal">${adEsc(this.t("cq_total", { amount: this.k.money(this.total()) }))}</p><div class="acl-acts">${this.btn("take", "cq_take", "primary")}</div></section>
      <h2>${adEsc(this.t("cq_taken"))}</h2>${D.length ? this.table(["acl_f_date", "acl_f_ref", "acl_way_cash", "cq_cheques", "of_col_amount", "of_col_action"], D.map((d) => { const e = B.entries.find((x) => x.id === d.entry)!; return [`<bdi>${adEsc(e.date)}</bdi>`, adEsc(e.ref), m(d.cash), String(d.cheques.length), m(e.lines[0]![1]), e.reversedBy ? adEsc(this.t("cq_undone")) : this.btn(`slip:${d.entry}`, "cq_slip", "secondary", e.ref || e.date)]; }), [2, 3, 4]) : `<p class="note">${adEsc(this.t("cq_taken_none"))}</p>`}`;
  }
  private slip(d: Deposit): void {
    const B = this.k.books(), e = B.entries.find((x) => x.id === d.entry)!, rows = d.cheques.map((id) => B.entries.find((x) => x.id === id)!), m = this.k.money, one = (x: (typeof rows)[number]): number => x.lines.reduce((s, [a, p, q]) => (a === "1040" ? s + p - q : s), 0);
    deliverOutput({ title: this.t("cq_slip"), about: [e.date, this.name(d.acct), e.ref].filter(Boolean), lang: this.k.lang(), dir: this.k.dir(), file: `${this.t("cq_slip")} ${e.date}`, sections: [{ heading: this.t("cq_cheques"), table: { head: [this.t("cq_f_no"), this.t("of_customer"), this.t("of_col_amount")], rows: [...rows.map((x) => [x.ref || "–", x.party, m(one(x))]), ["", this.t("acl_way_cash"), m(d.cash)], ["", this.t("of_total"), m(e.lines[0]![1])]], num: [2] } }] }, "print");
  }

  // ---- credit cards -----------------------------------------------------------------------------------------------------------------------
  private cards(): string {
    const B = this.k.books(), C = B.banks.cards(), m = (n: number): string => adEsc(this.k.money(n)), P = B.moneyPlaces().map((c) => [c, this.name(c)] as [string, string]);
    const pay = (code: string, owed: number): string => { this.day("pdate"); return `<div class="acl-form">${this.select("pfrom", "ad_move_from", this.f["pfrom"] ?? (P.find(([c]) => c === "1020") ?? P[0]!)[0], P)}${this.field("pdate", "acl_f_date", "of_hint_date", "numeric", "date")}${this.field("pamount", "of_col_amount", "of_hint_price", "decimal")}</div><div class="acl-acts">${this.btn(`paid:${code}`, "of_do_pay_all", "primary")}${this.btn("shut", "of_cancel")}</div>${owed <= 0 ? `<p class="note">${adEsc(this.t("cq_card_clear"))}</p>` : ""}`; };
    return `${C.map((c) => { const owed = B.balance(c.code), left = c.card!.limit === null ? null : c.card!.limit - owed, open = B.bank.filter((l) => B.acctOf(l) === c.code && B.lineOpen(l)).length; return `<div class="card"><h2>${adEsc(c.name)}</h2><p class="note">${adEsc(`${c.bank} · ${c.code}`)}</p><ul class="rows"><li><span>${adEsc(this.t("cq_card_owed"))}</span><strong class="of-nowrap">${m(owed)}</strong></li>${left === null ? "" : `<li><span>${adEsc(this.t("cq_card_left"))}</span><strong class="of-nowrap">${m(left)}</strong></li>`}<li><span>${adEsc(this.t("cq_card_lines"))}</span><strong>${open}</strong></li></ul>${this.open === `pay:${c.code}` ? pay(c.code, owed) : `<div class="acl-acts">${this.btn(`stmt:${c.code}`, "cq_card_stmt", "primary", c.name)}${this.btn(`pay:${c.code}`, "cq_card_pay", "secondary", c.name)}</div>`}</div>`; }).join("")}
      <section class="of-form"><h2>${adEsc(this.t("cq_card_new"))}</h2><p class="note">${adEsc(this.t("cq_card_how"))}</p><div class="acl-form">${this.field("cname", "crl_f_name", "cq_card_eg")}${this.field("cbank", "cq_f_issuer", "gl_hint_bank")}${this.field("climit", "ex_f_limit", "of_hint_price", "decimal")}${this.select("cplus", "cq_f_plus", this.f["cplus"] ?? "1", [["1", this.t("cq_plus")], ["0", this.t("cq_minus")]])}</div><div class="acl-acts">${this.btn("card", "cq_card_new", "primary")}</div></section>`;
  }

  // ---- the businesses an accountant looks after --------------------------------------------------------------------------------------------
  private clients(): string {
    const B = this.k.books(), today = this.k.today(), me = this.k.handle(), R = cqRows(this.k.clients(), me, today), asked = R.filter((r) => !r.ok), on = R.filter((r) => r.ok), sel = on.find((r) => r.id === this.open); this.day("hfrom"); this.f["huntil"] ??= this.k.plus(today, 365);
    const row = (r: (typeof R)[number]): string[] => [adEsc(r.name), String(r.bank), String(r.approve), String(r.owedLate + r.payLate), r.reconciled ? `<bdi>${adEsc(r.reconciled)}</bdi>` : adEsc(this.t("cq_never")), r.last ? `<bdi>${adEsc(r.last)}</bdi>` : "–", this.btn(`look:${r.id}`, this.open === r.id ? "ad_close" : "ad_open", "secondary", r.name)];
    const more = sel ? `<div class="card"><h3>${adEsc(sel.name)}</h3><ul class="rows">${([["cq_c_bank", sel.bank], ["cq_c_approve", sel.approve], ["cq_c_late_in", sel.owedLate], ["cq_c_late_out", sel.payLate]] as const).map(([w, n]) => `<li><span>${adEsc(this.t(w))}</span><strong>${n}</strong></li>`).join("")}<li><span>${adEsc(this.t("cq_c_locked"))}</span><strong>${sel.locked ? `<bdi>${adEsc(sel.locked)}</bdi>` : adEsc(this.t("cq_never"))}</strong></li></ul>${sel.suspense ? `<p>${adEsc(this.t("cq_c_suspense"))}</p>` : ""}<p class="note">${adEsc(this.t("cq_c_until", { date: sel.until }))}</p></div>` : "";
    return `<h2>${adEsc(this.t("cq_look_after"))}</h2><p class="note">${adEsc(this.t("cq_look_how"))}</p>${asked.map((r) => `<div class="card"><p>${adEsc(this.t("cq_asks", { name: r.name }))}</p><div class="acl-acts">${this.btn(`yes:${r.id}`, "cm_accept", "primary", r.name)}${this.btn(`no:${r.id}`, "wh_n_refuse", "secondary", r.name)}</div></div>`).join("")}${more}${on.length ? this.table(["cq_business", "cq_c_bank", "cq_c_approve", "cq_c_late", "cq_c_reconciled", "cq_c_last", "of_col_action"], on.map(row), [1, 2, 3]) : `<p class="note">${adEsc(this.t("cq_look_none"))}</p>`}
      <h2>${adEsc(this.t("cq_helpers"))}</h2><p class="note">${adEsc(this.t("cq_helpers_how"))}</p>${B.helpers.length ? this.table(["crl_f_name", "dp_username", "gl_f_until", "of_col_state", "of_col_action"], B.helpers.map((h) => [adEsc(h.name), `<bdi>@${adEsc(h.handle)}</bdi>`, `<bdi>${adEsc(h.until)}</bdi>`, adEsc(this.t(h.state === "asked" ? "cq_h_asked" : h.state === "on" && cqMay(B, h.handle, today) ? "cq_h_on" : "cq_h_ended")), h.state === "ended" ? "" : this.btn(`end:${h.handle}`, "cq_h_end", "secondary", h.name)])) : ""}
      ${this.k.who() === "u-owner" ? `<div class="acl-form">${this.field("hname", "crl_f_name", "of_hint_customer")}${handleFieldHtml({ id: "cq_hhandle", kind: "user", value: this.f["hhandle"] ?? "", label: this.t("dp_username"), attrs: 'data-in="of:cq:hhandle"' })}${this.field("hfrom", "acl_f_from", "of_hint_date", "numeric", "date")}${this.field("huntil", "gl_f_until", "of_hint_date", "numeric", "date")}</div><div class="acl-acts">${this.btn("invite", "sc_invite", "primary")}</div>` : `<p class="note">${adEsc(this.t("cq_why_owner"))}</p>`}`;
  }

  // ---- presses and typing ----------------------------------------------------------------------------------------------------------------------
  private told(r: Result, good: string, v?: Record<string, string | number>): boolean { this.note = { ok: r.ok, text: this.t(r.ok ? good : r.why ?? "acl_why_state", r.ok ? v : undefined) }; return r.ok; }
  private readSpots(): ChequeSpots | null { const out = {} as ChequeSpots; for (const x of CQ_SPOT_KEYS) { const p = (["x", "y"] as const).map((d) => Number((this.f[`s${d}_${x}`] ?? "").trim())); if (p.some((n) => !Number.isInteger(n) || n < 0 || n > 300)) return null; out[x] = [p[0]!, p[1]!]; } return out; }
  act(a: string): boolean {
    if (!a.startsWith("of:cq:")) return false; const [, , k = "", v = ""] = a.split(":"), B = this.k.books(), me = this.k.who(), wipe = (...x: string[]): void => { for (const y of x) delete this.f[y]; }, C = this.k.clients(); B.actor = me; if (k !== "pick") this.note = null;
    if (k === "write") {
      const acct = this.bankAcct("acct"), cost = this.f["for"] === "cost", n = this.sum(this.f["amount"]), owed = [...new Set(B.openItems("suppliers", this.k.today()).items.map((i) => i.party))], payee = cost ? this.f["payee"] ?? "" : owed.includes(this.f["payee"] ?? "") ? this.f["payee"]! : owed[0] ?? "";
      if (this.told(B.writeCheque({ acct, no: Number((this.f["no"] ?? "").trim() || B.nextCheque(acct)), payee, date: this.f["date"] ?? "", amount: n ?? 0, words: this.f["words"] ?? "", what: this.f["what"] ?? "", ...(cost ? { account: this.f["account"] ?? "6000" } : {}), by: me }), "cq_ok_written")) wipe("amount", "words", "what", "payee", "no");
    } else if (k === "sign") this.told(B.signCheque(v, me), "cq_ok_signed"); else if (k === "print") { const c = B.cheques.find((x) => x.id === v); if (c) this.paper(c, B.spots[c.acct] ?? ACC_CHEQUE_SPOTS); return true; }
    else if (k === "stop") { this.open = `stop:${v}`; wipe("why"); } else if (k === "stopped") { if (this.told(B.stopCheque(v, { date: this.k.today(), why: this.f["why"] ?? "", by: me }), "cq_ok_stopped")) this.open = ""; } else if (k === "shut") this.open = "";
    else if (k === "spots" || k === "test") { const S = this.readSpots(); this.open = "spots"; if (!S) this.note = { ok: false, text: this.t("cq_why_mm") }; else if (k === "spots") { B.spots[this.bankAcct("acct")] = S; this.told({ ok: true, why: null, id: null } as Result, "ak_ok_saved"); } else { this.paper({ date: this.k.today(), payee: this.t("cq_f_payee"), words: this.t("cq_f_words"), amount: 123456 }, S); return true; } }
    else if (k === "pick") { if (!this.picked.delete(v)) this.picked.add(v); }
    else if (k === "take") { const n = this.sum(this.f["cash"]), ids = B.chequesHeld().map((h) => h.entry).filter((x) => this.picked.has(x)); if (this.told(n === null ? { ok: false, why: "acl_why_amount", id: null } as Result : B.makeDeposit({ date: this.f["ddate"] ?? "", acct: this.bankAcct("dacct"), cash: n, cheques: ids, ref: this.f["slip"] ?? "", by: me }), "cq_ok_taken")) { this.picked.clear(); wipe("cash", "slip"); } }
    else if (k === "slip") { const d = B.deposits.find((x) => x.entry === v); if (d) this.slip(d); return true; }
    else if (k === "card") { const raw = (this.f["climit"] ?? "").trim(), n = raw ? this.sum(raw) : null; if (this.told(raw && n === null ? { ok: false, why: "acl_why_amount", id: null } as Result : B.addCard({ name: this.f["cname"] ?? "", issuer: this.f["cbank"] ?? "", limit: n, plus: (this.f["cplus"] ?? "1") === "1", by: me }), "ak_ok_saved")) wipe("cname", "cbank", "climit"); }
    else if (k === "stmt") { B.useBank(v); this.jump = "acc_bank"; } else if (k === "pay") { this.open = `pay:${v}`; const n = B.balance(v), d = this.k.decimals(); this.f["pamount"] = n > 0 ? (n / 10 ** d).toFixed(d) : ""; }
    else if (k === "paid") { const n = this.sum(this.f["pamount"]); if (this.told(B.moveMoney({ date: this.f["pdate"] ?? "", from: this.f["pfrom"] ?? "1020", to: v, amount: n ?? 0, ref: B.banks.account(v, "").name, by: me }), "cq_ok_card_paid")) this.open = ""; }
    else if (k === "yes" || k === "no") { const c = C.find((x) => x.id === v); if (c) this.told(cqAnswer(c.books, this.k.handle(), k === "yes"), "ak_ok_saved"); }
    else if (k === "look") { if (this.open === v) this.open = ""; else { const c = C.find((x) => x.id === v), r = c ? cqOpen(c, this.k.handle(), this.k.today()) : null; if (r?.ok) this.open = v; else if (r) this.told(r, ""); } }
    else if (k === "invite") { if (this.told(cqInvite(B, { name: this.f["hname"] ?? "", handle: this.f["hhandle"] ?? "", from: this.f["hfrom"] ?? "", until: this.f["huntil"] ?? "", by: me }), "cq_ok_invited")) wipe("hname", "hhandle"); } else if (k === "end") this.told(cqEnd(B, v), "ak_ok_saved");
    this.k.saved(); return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:cq:")) return false; const k = key.slice(6); if (k === "who") { this.k.setWho(value); this.note = null; return true; } this.f[k] = value.slice(0, 200);
    if (k === "acct") delete this.f["no"]; if (k === "acct") for (const x of CQ_SPOT_KEYS) { delete this.f[`sx_${x}`]; delete this.f[`sy_${x}`]; } if (k === "cash") { const el = document.getElementById("cqTotal"); if (el) el.textContent = this.t("cq_total", { amount: this.k.money(this.total()) }); }
    return true;
  }
}
