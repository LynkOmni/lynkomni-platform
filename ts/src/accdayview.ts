/** LynkAcc's everyday tools on screen (claude/lynkomni-options-lynkacc.md piece 1): finding, copying and sorting entries again, notes,
 *  the page of accounts, and bank lines to sort out. Rules: ts/src/acclive.ts and accday.ts. Words ad_ (web/office). Acts of:ad:…,
 *  typing data-in of:ad:…. Drawn only here. */
import type { BankLine, LiveBooks, Posted, Result } from "./acclive.js";
import { adAccounts, adFind, adNone, adTotal } from "./accday.js";
import type { AdAccount, AdSearch } from "./accday.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";

export const AD_PAGES = ["acc_find", "acc_accounts", "acc_sort"] as const;
export interface AdCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; money: (n: number) => string; decimals: () => number; today: () => string; books: () => LiveBooks; acct: (code: string) => string; kind: (k: string) => string; who: () => string; setWho: (id: string) => void; copy: (entry: string) => void; saved: () => void }
export const adEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const AD_TYPES = ["asset", "liability", "equity", "income", "expense"] as const, AD_STEP = 25;

/** What every one of these pages shares: the heading with who is working, fields, choices, tables and the line that says what happened. */
export class AdDesk {
  note: { ok: boolean; text: string } | null = null; jump: string | null = null;
  protected f: Record<string, string> = {};
  constructor(protected c: AdCtx, protected pre: string) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  protected typed(key: string): string { return this.f[key] ?? ""; }
  protected t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  protected btn(act: string, word: string, cls = "secondary", about = "", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:${this.pre}:${adEsc(act)}"${about ? ` aria-label="${adEsc(`${this.t(word, vars)}: ${about}`)}"` : ""}>${adEsc(this.t(word, vars))}</button>`; }
  protected field(key: string, label: string, hint: string, mode = "text", type = "text"): string { return `<label class="of-field" for="${this.pre}_${key}"><span>${adEsc(this.t(label))}</span><input id="${this.pre}_${key}" type="${type}" data-in="of:${this.pre}:${key}" inputmode="${mode}" autocomplete="off" value="${adEsc(this.typed(key))}" placeholder="${adEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`; }
  protected select(key: string, label: string, value: string, opts: readonly (readonly [string, string])[]): string { return `<label class="of-field" for="${this.pre}_${key}"><span>${adEsc(this.t(label))}</span><select id="${this.pre}_${key}" data-in="of:${this.pre}:${key}">${opts.map(([v, w]) => `<option value="${adEsc(v)}"${v === value ? " selected" : ""}>${adEsc(w)}</option>`).join("")}</select></label>`; }
  protected name = (code: string): string => `${code} ${this.c.acct(code)}`;
  protected person = (id: string): string => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
  protected choices(types: readonly string[], keep = ""): [string, string][] { const B = this.c.books(), ch = B.chart(); return Object.keys(ch).filter((k) => types.includes(ch[k]!.type) && (!B.closedAccts.includes(k) || k === keep)).sort().map((k) => [k, this.name(k)]); }
  protected plainTo(): [string, string][] { const B = this.c.books(); return [...this.choices(["income", "expense"]).filter(([k]) => B.plain(k)), ["3050", this.name("3050")]]; }
  protected table(head: string[], rows: string[][], num: number[] = []): string { return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${adEsc(h ? this.t(h) : "")}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${adEsc(head[i] ? this.t(head[i]!) : "")}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  protected head(page: string): string {
    return `<h1>${adEsc(this.t(`of_page_${page}`))}</h1><label class="of-field acl-who" for="${this.pre}Who"><span>${adEsc(this.t("acl_working_as"))}</span><select id="${this.pre}Who" data-in="of:${this.pre}:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.c.who() ? " selected" : ""}>${adEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""}`;
  }
  protected empty(): string { return `<div class="of-empty"><p>${adEsc(this.t("acl_empty"))}</p><div class="acl-acts"><button class="primary" data-act="of:go:acc_record">${adEsc(this.t("acl_first"))}</button><button class="secondary" data-act="of:acc:sample">${adEsc(this.t("acl_load_sample"))}</button></div></div>`; }
}

export class AdView extends AdDesk {
  private q: AdSearch = adNone(); private raw: Record<string, string> = {}; private picked = new Set<string>(); private open = ""; private many = false; private most = AD_STEP; private all = false; private edit = ""; private joining = ""; private split = ""; private shown = ""; private of: LiveBooks | null = null;
  constructor(c: AdCtx) { super(c, "ad"); }
  protected override typed(key: string): string { return this.f[key] ?? this.raw[key] ?? ""; }
  draw(page: string): string {
    const B = this.c.books(); if (B !== this.of) { this.of = B; this.picked.clear(); this.open = this.edit = this.joining = this.split = ""; } if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; }
    if (!B.entries.length && !B.bank.length && page !== "acc_accounts") return `${this.head(page)}${this.empty()}`;
    return `${this.head(page)}${page === "acc_find" ? this.find() : page === "acc_accounts" ? this.accounts() : this.sort()}`;
  }

  /** From a figure in a report down to the entries behind it, or to one entry. */
  seek(o: { account?: string; from?: string; to?: string; entry?: string }): void { this.q = { ...adNone(), account: o.account ?? "", from: o.from ?? "", to: o.to ?? "" }; this.raw = { from: o.from ?? "", to: o.to ?? "" }; this.open = o.entry ?? ""; this.most = o.entry ? Math.max(AD_STEP, this.found().findIndex((e) => e.id === o.entry) + 1) : AD_STEP; }
  // ---- finding ---------------------------------------------------------------------------------------------------------------
  private found(): Posted[] { return adFind(this.c.books(), this.q, { kind: this.c.kind, acct: this.c.acct }); }
  private lines(e: Posted): string { return this.table(["acl_f_account", "acl_f_debit", "acl_f_credit"], e.lines.map(([a, d, k], i) => [`${adEsc(this.name(a))}${e.lp?.[i] ? ` · ${adEsc(e.lp[i])}` : ""}`, d ? adEsc(this.c.money(d)) : "", k ? adEsc(this.c.money(k)) : ""]), [1, 2]); }
  private entry(e: Posted): string {
    const B = this.c.books(), N = B.notes[e.id] ?? [], me = this.c.who(), moved = B.entries.filter((x) => x.recode?.of === e.id && !x.reversedBy);
    return `<div class="card"><h3>${adEsc(this.t("acl_entry_no", { n: e.no }))}</h3><p class="note">${adEsc([e.date, this.c.kind(e.kind), e.ref, e.party, this.person(e.by), e.approvedBy ? this.t("acl_approved_by", { who: this.person(e.approvedBy) }) : ""].filter(Boolean).join(" · "))}</p>${this.lines(e)}
      ${moved.map((x) => `<p class="note">${adEsc(this.t("ad_moved_to", { amount: this.c.money(Math.abs(x.recode!.amount)), account: this.name(x.recode!.to), n: x.no }))}</p>`).join("")}
      <h4>${adEsc(this.t("ad_notes"))}</h4>${N.length ? `<ul class="rows">${N.map((n, i) => `<li><span>${adEsc(n.text)}</span><span class="note">${adEsc(`${this.person(n.by)} · ${n.at}`)}</span>${n.by === me ? this.btn(`unnote:${e.id}:${i}`, "ad_note_back", "link") : ""}</li>`).join("")}</ul>` : `<p class="note">${adEsc(this.t("ad_no_notes"))}</p>`}
      <label class="of-field" for="ad_text"><span>${adEsc(this.t("ad_note_new"))}</span><textarea id="ad_text" rows="2" maxlength="500" data-draft="acc-note" data-in="of:ad:text" placeholder="${adEsc(this.t("of_grid_eg", { x: this.t("ad_note_eg") }))}">${adEsc(this.f["text"] ?? "")}</textarea></label>
      <div class="acl-acts">${this.btn(`note:${e.id}`, "ad_note_save", "primary")}${this.btn(`copy:${e.id}`, "ad_copy")}${this.btn(`open:${e.id}`, "ad_close")}</div></div>`;
  }
  private find(): string {
    const B = this.c.books(), F = this.found(), L = F.slice(0, this.most), used = [...new Set(B.entries.flatMap((e) => e.lines.map(([a]) => a)))].sort(), sum = F.reduce((s, e) => s + (this.q.account ? e.lines.filter(([a]) => a === this.q.account).reduce((x, [, d, c]) => x + d - c, 0) : 0), 0), any = Object.values(this.raw).some(Boolean) || !!this.q.account || !!this.q.by;
    const form = `<div class="acl-form">${this.field("words", "ad_words", "ad_words_eg")}${this.field("min", "ad_min", "of_hint_price", "decimal")}${this.field("max", "ad_max", "of_hint_price", "decimal")}${this.field("from", "acl_f_from", "of_hint_date", "numeric", "date")}${this.field("to", "acl_f_to", "of_hint_date", "numeric", "date")}${this.select("account", "acl_f_account", this.q.account, [["", this.t("ad_any")], ...used.map((a) => [a, this.name(a)] as const)])}${this.select("by", "ad_by", this.q.by, [["", this.t("ad_anybody")], ...ACC_PEOPLE.map((p) => [p.id, this.t(p.name)] as const)])}</div><div class="acl-acts">${this.btn("find", "ad_find", "primary")}${any ? this.btn("clear", "ad_clear") : ""}</div>`;
    const rows = L.map((e) => [`<label class="of-check"><input type="checkbox" data-act="of:ad:pick:${adEsc(e.id)}"${this.picked.has(e.id) ? " checked" : ""} aria-label="${adEsc(this.t("acl_entry_no", { n: e.no }))}"><span>${adEsc(e.no)}</span></label>`, `<bdi>${adEsc(e.date)}</bdi>`, `${adEsc(this.c.kind(e.kind))}${e.ref ? ` · ${adEsc(e.ref)}` : ""}${e.party ? ` · ${adEsc(e.party)}` : ""}${B.notes[e.id]?.length ? ` <span class="of-tag">${adEsc(this.t("ad_has_notes", { n: B.notes[e.id]!.length }))}</span>` : ""}`, adEsc(this.c.money(adTotal(e))), this.btn(`open:${e.id}`, this.open === e.id ? "ad_close" : "ad_open", "secondary", this.t("acl_entry_no", { n: e.no }))]);
    const at = this.open ? L.findIndex((e) => e.id === this.open) : -1;
    return `${form}<p role="status">${adEsc(this.t("ad_found", { n: F.length }))}${this.q.account ? ` · ${adEsc(this.t("ad_sum", { amount: this.c.money(sum) }))}` : ""}</p>${at >= 0 ? this.entry(L[at]!) : ""}${this.picked.size ? this.manyHtml() : ""}
      ${rows.length ? this.table(["of_col_record", "of_col_date", "of_col_what", "of_col_amount", "of_col_action"], rows, [3]) : `<div class="of-empty"><p>${adEsc(this.t("ad_none"))}</p></div>`}${F.length > L.length ? `<div class="acl-acts">${this.btn("more", "ad_more")}</div>` : ""}`;
  }
  /** What the ticked entries have on an account goes to another; shown before anything is written. */
  private manyHtml(): string {
    const B = this.c.books(), ids = [...this.picked], from = [...new Set(ids.flatMap((id) => B.entries.find((e) => e.id === id)?.lines.map(([a]) => a) ?? []))].filter((a) => B.plain(a) && ids.some((id) => B.standsOn(id, a))).sort(), top = `<div class="card"><h3>${adEsc(this.t("ad_chosen", { n: ids.length }))}</h3>`;
    if (!from.length) return `${top}<p class="note">${adEsc(this.t("ad_many_none"))}</p><div class="acl-acts">${this.btn("unpick", "ad_unpick")}</div></div>`;
    const a = from.includes(this.f["mfrom"] ?? "") ? this.f["mfrom"]! : from[0]!, to = this.plainTo().filter(([k]) => k !== a), b = to.some(([k]) => k === this.f["mto"]) ? this.f["mto"]! : to[0]![0], dry = B.recodeMany(ids, a, b, { reason: "", by: this.c.who(), today: this.c.today(), dry: true }), cost = B.chart()[a]!.type;
    return `${top}${this.many ? `<div class="acl-form">${this.select("mfrom", "ad_many_from", a, from.map((x) => [x, this.name(x)]))}${this.select("mto", "ad_many_to", b, to)}${this.field("why", "acl_f_reason", "ad_why_eg")}</div>
      <p>${adEsc(this.t("ad_many_what", { n: dry.made.length, amount: this.c.money(Math.abs(dry.amount)) }))}</p>${dry.left.length ? `<p class="note">${adEsc(this.t("ad_many_left", { n: dry.left.length }))}</p>` : ""}${B.chart()[b]!.type !== cost ? `<p class="note">${adEsc(this.t("ad_many_profit"))}</p>` : ""}<p class="note">${adEsc(this.t("ad_many_how"))}</p><div class="acl-acts">${this.btn(`recode:${a}:${b}`, "acl_prepare", "primary")}${this.btn("many", "of_cancel")}</div>` : `<div class="acl-acts">${this.btn("many", "ad_many", "primary")}${this.btn("unpick", "ad_unpick")}</div>`}</div>`;
  }

  // ---- accounts ----------------------------------------------------------------------------------------------------------------
  private accounts(): string {
    const B = this.c.books(), A = adAccounts(B, this.all), acts = (x: AdAccount): string => x.closed ? this.btn(`reopen:${x.code}`, "ad_reopen", "secondary", this.name(x.code)) : `${x.own ? this.btn(`rename:${x.code}`, "ad_rename", "secondary", this.name(x.code)) : ""}${!x.kept && (x.own || B.plain(x.code)) ? this.btn(`join:${x.code}`, "ad_join", "secondary", this.name(x.code)) : ""}${!x.kept && !x.balance ? this.btn(`shut:${x.code}`, "ad_shut", "secondary", this.name(x.code)) : ""}${x.uses ? this.btn(`see:${x.code}`, "ad_see", "secondary", this.name(x.code)) : ""}`;
    const box = (x: AdAccount): string => this.edit === x.code ? `<div class="acl-form">${this.field("name", "acl_f_name", "of_hint_item")}</div><div class="acl-acts">${this.btn(`named:${x.code}`, "acl_save", "primary")}${this.btn("edit:", "of_cancel")}</div>` : this.joining === x.code ? ((O) => O.length ? `<div class="acl-form">${this.select("into", "ad_join_into", this.f["into"] ?? O[0]![0], O)}</div><p class="note">${adEsc(this.t("ad_join_how", { amount: this.c.money(Math.abs(x.balance)) }))}</p><div class="acl-acts">${this.btn(`joined:${x.code}`, x.balance ? "acl_prepare" : "ad_join", "primary")}${this.btn("edit:", "of_cancel")}</div>` : `<p class="note">${adEsc(this.t("ad_join_none"))}</p>`)(this.joinTo(x.code)) : "";
    return `<p class="note">${adEsc(this.t("ad_accounts_how"))}</p><div class="acl-acts"><button class="primary" data-act="of:acc:new:account">${adEsc(this.t("acl_k_account"))}</button>${this.btn("all", this.all ? "ad_used" : "ad_all")}</div>${AD_TYPES.map((ty) => { const L = A.filter((x) => x.type === ty); return L.length ? `<h2>${adEsc(this.t(`ad_ty_${ty}`))}</h2>${this.table(["acl_f_account", "acl_col_balance", "ad_used_n", "of_col_action"], L.map((x) => [`${adEsc(this.name(x.code))}${x.closed ? ` <span class="of-tag">${adEsc(this.t("ad_closed"))}</span>` : ""}${box(x)}`, adEsc(this.c.money(x.balance)), x.uses ? `${x.uses}<br><span class="note"><bdi>${adEsc(x.last)}</bdi></span>` : "0", `<span class="acl-acts">${acts(x)}</span>`]), [1, 2])}` : ""; }).join("")}`;
  }
  private joinTo(code: string): [string, string][] { const B = this.c.books(), ty = B.chart()[code]?.type ?? ""; return this.choices([ty]).filter(([k]) => k !== code && !B.keptAccount(k)); }

  // ---- bank lines to sort out -----------------------------------------------------------------------------------------------------
  private bankMoney(n: number, l: BankLine): string { const B = this.c.books(), ccy = B.bankCurrency(B.acctOf(l)); if (ccy === B.gl.entity.currency) return this.c.money(n); const d = glDecimals(ccy) ?? 2, per = 10 ** d, a = Math.abs(n); return `${n < 0 ? "-" : ""}${ccy} ${Math.trunc(a / per).toLocaleString("en")}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`; }
  private lineWords(l: BankLine): string { return `<bdi>${adEsc(l.date)}</bdi> · ${adEsc([l.ref, l.desc].filter(Boolean).join(" · ") || "–")} · <strong class="of-nowrap">${adEsc(this.bankMoney(l.amount, l))}</strong><br><span class="note">${adEsc(this.name(this.c.books().acctOf(l)))}</span>`; }
  private parts(): { account: string; raw: string }[] { return Array.from({ length: Number(this.f["parts"] ?? 2) }, (_, i) => ({ account: this.f[`pa${i}`] ?? "6000", raw: this.f[`pn${i}`] ?? "" })); }
  private sort(): string {
    const B = this.c.books(), by = (id: string): BankLine => B.bank.find((l) => l.id === id)!, here = B.bankCode, codes = B.banks.all(), M = B.ownMoves(), T: [string, string][] = [], left = new Set<string>(); for (const c of codes) { B.useBank(c); T.push(...B.twins()); for (const id of B.suggestions().unmatched) left.add(id); } B.useBank(here); const fit = B.bank.filter((l) => B.lineOpen(l) && !left.has(l.id)).length; const inPair = new Set([...M.flatMap((m) => [m.out, m.in]), ...T.map(([, b]) => b)]);
    const open = B.bank.filter((l) => B.lineOpen(l) && left.has(l.id) && !inPair.has(l.id) && B.bankCurrency(B.acctOf(l)) === B.gl.entity.currency).sort((a, b) => (a.date < b.date ? 1 : -1)), gone = B.bank.filter((l) => l.out);
    const splitBox = (l: BankLine): string => { const P = this.parts(), n = Math.abs(l.amount), got = P.reduce((s, p) => s + Math.max(0, parseAmount(p.raw || "0", this.c.decimals()) ?? 0), 0); return `<div class="card"><p class="note">${adEsc(this.t("ad_split_how"))}</p>${P.map((p, i) => `<div class="acl-form">${this.select(`pa${i}`, "acl_f_account", p.account, this.choices(["expense", "income", "asset", "liability", "equity"]).filter(([k]) => !codes.includes(k) && !["1100", "2000", "2510"].includes(k)))}${this.field(`pn${i}`, "acl_f_amount_plain", "of_hint_price", "decimal")}</div>`).join("")}<p id="adLeft" role="status">${adEsc(this.t("ad_split_left", { amount: this.c.money(n - got) }))}</p><div class="acl-acts">${this.btn(`parts:${P.length + 1}`, "ad_split_more")}${this.btn(`splitgo:${l.id}`, B.recordDirect ? "acl_save" : "acl_prepare", "primary")}${this.btn("split:", "of_cancel")}</div></div>`; };
    return `<p class="note">${adEsc(this.t("ad_sort_how"))}</p><h2>${adEsc(this.t("ad_moves"))}</h2>${M.length ? `<ul class="rows">${M.map((m) => `<li><span>${this.lineWords(by(m.out))}</span><span>${this.lineWords(by(m.in))}</span>${this.btn(`move:${m.out}:${m.in}`, "ad_move_yes", "primary")}</li>`).join("")}</ul>` : `<p class="note">${adEsc(this.t("ad_moves_none"))}</p>`}
      <h2>${adEsc(this.t("ad_twins"))}</h2>${T.length ? `<ul class="rows">${T.map(([a, b]) => `<li><span>${this.lineWords(by(a))}</span><span>${this.lineWords(by(b))}</span>${this.btn(`out:${b}`, "ad_out", "primary")}</li>`).join("")}</ul>` : `<p class="note">${adEsc(this.t("ad_twins_none"))}</p>`}
      <h2>${adEsc(this.t("ad_open_lines"))}</h2>${open.length ? `<ul class="rows">${open.map((l) => `<li><span>${this.lineWords(l)}</span><span class="acl-acts">${this.btn(`split:${l.id}`, "ad_split", "secondary", l.ref)}${this.btn(`out:${l.id}`, "ad_out", "secondary", l.ref)}</span>${this.split === l.id ? splitBox(l) : ""}</li>`).join("")}</ul>` : `<p class="note">${adEsc(this.t("ad_open_none"))}</p>`}
      ${fit ? `<p class="note">${adEsc(this.t("ad_fit", { n: fit, page: this.t("of_page_acc_bank") }))}</p>` : ""}${gone.length ? `<h2>${adEsc(this.t("ad_gone"))}</h2><ul class="rows">${gone.map((l) => `<li><span>${this.lineWords(l)}<br><span class="note">${adEsc(`${this.person(l.out!.by)} · ${l.out!.at}`)}</span></span>${this.btn(`back:${l.id}`, "ad_put_back", "secondary", l.ref)}</li>`).join("")}</ul>` : ""}<div class="acl-acts"><button class="secondary" data-act="of:go:acc_bank">${adEsc(this.t("of_page_acc_bank"))}</button></div>`;
  }

  // ---- presses and typing ---------------------------------------------------------------------------------------------------------
  private said(r: Result, good: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(good, v) } : { ok: false, text: this.t(r.why ?? "acl_why_state", { page: this.t("of_page_acc_bank") }) }; return r.ok; }
  act(a: string): boolean {
    if (!a.startsWith("of:ad:")) return false; const [, , k = "", v = "", w = ""] = a.split(":"), B = this.c.books(), me = this.c.who(), wipe = (...x: string[]): void => { for (const y of x) delete this.f[y]; }; B.actor = me; if (k !== "pick") this.note = null;
    if (k === "find") { const n = (x: string): number | null | undefined => (this.raw[x]?.trim() ? parseAmount(this.raw[x]!, this.c.decimals()) ?? undefined : null), min = n("min"), max = n("max"); if (min === undefined || max === undefined) this.note = { ok: false, text: this.t("acl_why_amount") }; else { this.q = { ...this.q, words: this.raw["words"] ?? "", min, max, from: this.raw["from"] ?? "", to: this.raw["to"] ?? "" }; this.most = AD_STEP; this.open = ""; } }
    else if (k === "clear") { this.q = adNone(); this.raw = {}; this.open = ""; this.most = AD_STEP; } else if (k === "more") this.most += AD_STEP;
    else if (k === "open") { this.open = this.open === v ? "" : v; wipe("text"); } else if (k === "pick") { if (!this.picked.delete(v)) this.picked.add(v); } else if (k === "unpick") { this.picked.clear(); this.many = false; } else if (k === "many") this.many = !this.many;
    else if (k === "note") { if (this.said(B.addNote(v, this.f["text"] ?? "", me), "ad_ok_note")) wipe("text"); } else if (k === "unnote") this.said(B.dropNote(v, Number(w), me), "ad_ok_note_back");
    else if (k === "copy") { this.c.copy(v); this.jump = "acc_record"; }
    else if (k === "recode") { const r = B.recodeMany([...this.picked], v, w, { reason: this.f["why"] ?? "", by: me, today: this.c.today() }); this.note = r.ok ? { ok: true, text: this.t("ad_ok_many", { n: r.made.length, page: this.t("of_page_acc_journal") }) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; if (r.ok) { this.picked.clear(); this.many = false; wipe("why", "mfrom", "mto"); } }
    else if (k === "all") this.all = !this.all; else if (k === "edit") { this.edit = this.joining = ""; } else if (k === "rename") { this.edit = v; this.joining = ""; this.f["name"] = this.c.acct(v); } else if (k === "join") { this.joining = v; this.edit = ""; wipe("into"); }
    else if (k === "named") { if (this.said(B.renameAccount(v, this.f["name"] ?? ""), "acl_ok_saved")) this.edit = ""; } else if (k === "shut") this.said(B.closeAccount(v), "ad_ok_shut"); else if (k === "reopen") this.said(B.openAccount(v), "acl_ok_saved");
    else if (k === "joined") { const into = this.f["into"] ?? this.joinTo(v)[0]?.[0] ?? "", empty = !B.balance(v); if (this.said(B.joinAccounts(v, into, { date: this.c.today(), by: me }), empty ? "ad_ok_shut" : "acl_ok_waits")) this.joining = ""; }
    else if (k === "see") { this.q = { ...adNone(), account: v }; this.raw = {}; this.open = ""; this.most = AD_STEP; this.jump = "acc_find"; }
    else if (k === "move") this.said(B.confirmMove(v, w, me), "ad_ok_move"); else if (k === "out") this.said(B.leaveOut(v, "twice", me), "ad_ok_out"); else if (k === "back") this.said(B.putBack(v), "acl_ok_saved");
    else if (k === "split") { this.split = this.split === v ? "" : v; for (const x of Object.keys(this.f)) if (/^p(a|n)\d+$|^parts$/.test(x)) delete this.f[x]; } else if (k === "parts") this.f["parts"] = String(Math.min(12, Number(v) || 2));
    else if (k === "splitgo") { const P = this.parts().filter((p) => p.raw.trim()).map((p) => ({ account: p.account, amount: parseAmount(p.raw, this.c.decimals()) ?? -1 })); if (this.said(B.splitFromBank(v, P, me), B.recordDirect ? "acl_ok_saved" : "acl_ok_waits")) { this.split = ""; } }
    this.c.saved(); return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ad:")) return false; const k = key.slice(6);
    if (k === "who") { this.c.setWho(value); this.note = null; } else if (["words", "min", "max", "from", "to"].includes(k)) this.raw[k] = value; else if (k === "account" || k === "by") { this.q = { ...this.q, [k]: value }; this.most = AD_STEP; } else this.f[k] = value.slice(0, 500);
    if (/^pn\d+$/.test(k)) { const l = this.c.books().bank.find((x) => x.id === this.split), el = document.getElementById("adLeft"); if (l && el) el.textContent = this.t("ad_split_left", { amount: this.c.money(Math.abs(l.amount) - this.parts().reduce((s, p) => s + Math.max(0, parseAmount(p.raw || "0", this.c.decimals()) ?? 0), 0)) }); }
    return true;
  }
}
