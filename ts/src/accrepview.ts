/** LynkAcc's month-by-month reports on screen (claude/lynkomni-options-lynkacc.md piece 2): periods beside each other in both ways of
 *  counting, a person's own reports, key figures with what they mean, everything about one customer or supplier, and the year's total for each
 *  supplier. Figures: ts/src/accrep.ts; what is kept: GlReports. Words ak_ (web/office). Acts of:ak:…. Drawn only here. */
import { AdDesk, adEsc } from "./accdayview.js";
import type { AdCtx } from "./accdayview.js";
import { akFigures, akOwn, akParties, akParty, akPeriods, akTable, akYear } from "./accrep.js";
import type { AkBasis, AkFigure, AkPeriod, AkSide, AkTable } from "./accrep.js";
import type { OwnReport } from "./glreport.js";
import { parseAmount } from "./enterprise.js";

export const AK_PAGES = ["acc_months", "acc_own", "acc_keys", "acc_party", "acc_year"] as const;
export interface AkCtx extends AdCtx { seek: (o: { account?: string; from?: string; to?: string; entry?: string }) => void; taxNo: (supplier: string) => string | null }
type AkLine = OwnReport["rows"][number];
const AK_KINDS = ["accounts", "head", "sum", "all", "share"] as const, AK_STEPS = [["1", "ak_step_1"], ["3", "ak_step_3"], ["12", "ak_step_12"]] as const, AK_BASES = [["books", "ak_b_books"], ["cash", "ak_b_cash"]] as const;
const AK_AIM: readonly string[] = ["days_in", "days_stock", "debt", "biggest"];

export class AkView extends AdDesk {
  private shown = ""; private cell = ""; private draft: { id: string; rows: AkLine[] } | null = null; private open = "";
  constructor(private k: AkCtx) { super(k, "ak"); }
  private span(p: AkPeriod): string { const a = p.from.slice(0, 7), b = p.to.slice(0, 7); return a === b ? a : p.from.endsWith("-01-01") && p.to.endsWith("-12-31") && a.slice(0, 4) === b.slice(0, 4) ? a.slice(0, 4) : `${a} – ${b}`; }
  private day(): string { const d = this.f["day"] ?? ""; return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : this.k.today(); }
  private pick<T extends string>(key: string, list: readonly (readonly [T, string])[]): T { const v = this.f[key]; return list.some(([x]) => x === v) ? v as T : list[0]![0]; }
  private words(list: readonly (readonly [string, string])[]): [string, string][] { return list.map(([v, w]) => [v, this.t(w)]); }
  private count(key: string, first: string): number { const v = this.f[key] ?? first; return ["1", "2", "3", "4", "6", "12"].includes(v) ? Number(v) : Number(first); }
  private counts(key: string, first: string): string { return this.select(key, "ak_f_count", String(this.count(key, first)), ["2", "3", "4", "6", "12"].map((x) => [x, x] as const)); }
  /** A table with a column for each period: the name of the line stays in place while the periods scroll. */
  private grid(P: readonly AkPeriod[], rows: { name: string; cls?: string; vals: string[]; end?: string }[], total: boolean, about: string): string {
    return `<div class="ak-wrap" tabindex="0" role="region" aria-label="${adEsc(about)}"><table class="of-table ak-grid"><thead><tr><th>${adEsc(this.t("acl_f_account"))}</th>${P.map((p) => `<th class="of-num"><bdi>${adEsc(this.span(p))}</bdi></th>`).join("")}${total ? `<th class="of-num">${adEsc(this.t("of_total"))}</th>` : ""}</tr></thead><tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ""}><th scope="row">${r.name}</th>${r.cls === "ak-head" ? `<td colspan="${P.length + (total ? 1 : 0)}"></td>` : `${r.vals.map((v) => `<td class="of-num">${v}</td>`).join("")}${total ? `<td class="of-num">${r.end ?? ""}</td>` : ""}`}</tr>`).join("")}</tbody></table></div>`;
  }

  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; this.cell = ""; }
    if (!this.k.books().entries.length) return `${this.head(page)}${this.empty()}`;
    return `${this.head(page)}${page === "acc_months" ? this.months() : page === "acc_own" ? this.own() : page === "acc_keys" ? this.keys() : page === "acc_party" ? this.party() : this.year()}`;
  }

  // ---- periods beside each other -----------------------------------------------------------------------------------------------------
  private months(): string {
    const B = this.k.books(), kind = this.pick("kind", [["profit", ""], ["balance", ""]]), basis = this.pick("basis", AK_BASES), P = akPeriods(this.day(), Number(this.pick("step", AK_STEPS)), this.count("n", "3")), T = akTable(B, { kind, basis, periods: P }), m = (n: number): string => adEsc(this.k.money(n));
    const key = (code: string, i: number): string => `${kind}.${basis}.${P[i]!.from}.${P[i]!.to}.${code}`, N = B.reps.figNotes, mark = (k: string): string => ((L) => L.length ? `<sup>${L.join(",")}</sup>` : "")(N.map((n, i) => ({ n, i })).filter(({ n }) => n.key === k).map(({ n }) => seen.indexOf(n) + 1)), seen = N.filter((n) => n.key.startsWith(`${kind}.${basis}.`) && P.some((p) => n.key.startsWith(`${kind}.${basis}.${p.from}.${p.to}.`)));
    const cells = (code: string, vals: number[], name: string): string[] => vals.map((v, i) => `<button class="link" data-act="of:ak:cell:${adEsc(key(code, i))}" aria-label="${adEsc(`${name}, ${this.span(P[i]!)}: ${this.k.money(v)}`)}">${m(v)}</button>${mark(key(code, i))}`), sum = (word: string, vals: number[], code: string): { name: string; cls: string; vals: string[]; end: string } => ({ name: adEsc(this.t(word)), cls: "ak-sum", vals: vals.map((v, i) => `${m(v)}${mark(key(code, i))}`), end: m(vals.reduce((s, v) => s + v, 0)) });
    const part = (type: string, word: string, end: string, vals: number[]) => { const L = T.rows.filter((x) => x.type === type); return L.length ? [{ name: adEsc(this.t(word)), cls: "ak-head", vals: [] }, ...L.map((x) => ({ name: adEsc(this.name(x.code)), vals: cells(x.code, x.vals, this.name(x.code)), end: m(x.total) })), sum(end, vals, `sum_${type}`)] : []; };
    const rows = kind === "profit" ? [...part("income", "of_income", "ak_all_income", T.income), ...part("expense", "fa_col_costs", "ak_all_costs", T.cost), sum("of_col_profit", T.profit, "profit")]
      : [...part("asset", "of_assets", "of_total", T.assets), ...part("liability", "ak_owes", "of_total", T.owes), ...part("equity", "ad_ty_equity", "of_total", T.equity), sum("ak_profit_kept", T.profit, "profit")];
    return `<div class="acl-form">${this.select("kind", "ak_f_what", kind, [["profit", this.t("of_profit_loss")], ["balance", this.t("of_balance_sheet")]])}${this.select("basis", "ak_f_basis", basis, this.words(AK_BASES))}${this.select("step", "gl_col_period", this.pick("step", AK_STEPS), this.words(AK_STEPS))}${this.counts("n", "3")}${this.field("day", "ak_f_day", "of_hint_date", "numeric", "date")}</div>
      ${basis === "cash" ? `<p class="note">${adEsc(this.t("ak_cash_how"))}</p>` : ""}${this.cell ? this.cellCard() : ""}${this.grid(P, rows, kind === "profit", this.t("of_page_acc_months"))}<p class="note">${adEsc(this.t("ak_press"))}</p>
      ${seen.length ? `<h2>${adEsc(this.t("ad_notes"))}</h2><ol class="ak-notes">${seen.map((n) => `<li><span>${adEsc(n.text)}</span> <span class="note">${adEsc(`${this.cellName(n.key)} · ${this.person(n.by)} · ${n.at}`)}</span></li>`).join("")}</ol>` : ""}${basis === "cash" && kind === "profit" ? this.bridge(P, T) : ""}`;
  }
  /** Why the two ways of counting differ, period by period; the lines add up exactly. */
  private bridge(P: AkPeriod[], T: AkTable): string {
    const m = (n: number): string => adEsc(this.k.money(n)), all = (L: number[]): number => L.reduce((s, v) => s + v, 0), row = (word: string, L: number[], cls = "") => ({ name: adEsc(this.t(word)), cls, vals: L.map(m), end: m(all(L)) }), c = T.wait.customers.map((n) => -n || 0), s = T.wait.suppliers.map((n) => -n || 0);
    return `<h2>${adEsc(this.t("ak_bridge"))}</h2>${this.grid(P, [row("ak_br_books", T.profit.map((n, i) => n - c[i]! - s[i]!)), row("ak_br_customers", c), row("ak_br_suppliers", s), row("ak_br_cash", T.profit, "ak-sum")], true, this.t("ak_bridge"))}`;
  }
  private cellParts(k = this.cell): { from: string; to: string; code: string; basis: string } { const [, basis = "", from = "", to = "", code = ""] = k.split("."); return { basis, from, to, code: [code, ...k.split(".").slice(5)].filter(Boolean).join(".") }; }
  private cellName(k: string): string { const c = this.cellParts(k); return `${c.code === "profit" ? this.t("of_col_profit") : this.name(c.code)} · ${this.span({ from: c.from, to: c.to })}`; }
  private cellCard(): string {
    const N = this.k.books().reps.figNotes, me = this.k.who();
    return `<div class="card"><h3>${adEsc(this.cellName(this.cell))}</h3>${N.some((n) => n.key === this.cell) ? `<ul class="rows">${N.map((n, i) => n.key === this.cell ? `<li><span>${adEsc(n.text)}</span><span class="note">${adEsc(`${this.person(n.by)} · ${n.at}`)}</span>${n.by === me ? this.btn(`unnote:${i}`, "ad_note_back", "link") : ""}</li>` : "").join("")}</ul>` : ""}
      <label class="of-field" for="ak_text"><span>${adEsc(this.t("ad_note_new"))}</span><textarea id="ak_text" rows="2" maxlength="500" data-draft="acc-figure" data-in="of:ak:text" placeholder="${adEsc(this.t("of_grid_eg", { x: this.t("ad_note_eg") }))}">${adEsc(this.f["text"] ?? "")}</textarea></label>
      <div class="acl-acts">${this.btn("notefig", "ad_note_save", "primary")}${this.btn("behind", "ak_behind")}${this.btn("cell:", "ad_close")}</div></div>`;
  }

  // ---- a person's own reports ----------------------------------------------------------------------------------------------------------
  private show(k: AkLine["kind"], v: number | null): string { return v === null ? "" : adEsc(k === "share" ? this.percent(v) : this.k.money(v)); }
  private percent(bp: number): string { const a = Math.abs(Math.trunc((bp + (bp < 0 ? -5 : 5)) / 10)); return `${bp < 0 && a ? "-" : ""}${Math.trunc(a / 10).toLocaleString("en")}.${a % 10}%`; }
  private ownTable(r: OwnReport): string { const T = akOwn(this.k.books(), r, this.k.today()); return this.grid(T.periods, T.rows.map((x) => ({ name: adEsc(x.label || "–"), cls: x.kind === "head" ? "ak-head" : x.kind === "accounts" ? "" : "ak-sum", vals: x.vals.map((v) => this.show(x.kind, v) || "–") })), false, r.name || this.t("of_page_acc_own")); }
  private own(): string {
    const R = this.k.books().reps.own, me = this.k.who(); if (this.draft) return this.editor(this.draft);
    const top = `<p class="note">${adEsc(this.t("ak_own_how"))}</p><div class="acl-acts">${this.btn("new", "ak_own_new", "primary")}${this.btn("ready", "ak_own_ready")}</div>`; if (!R.length) return `${top}<div class="of-empty"><p>${adEsc(this.t("ak_own_none"))}</p></div>`;
    return `${top}${R.map((r) => `<div class="card"><h2>${adEsc(r.name)}</h2><p class="note">${adEsc([this.t(r.basis === "cash" ? "ak_b_cash" : "ak_b_books"), this.person(r.by)].join(" · "))}</p>${this.open === r.id ? this.ownTable(r) : ""}<div class="acl-acts">${this.btn(`own:${r.id}`, this.open === r.id ? "ad_close" : "ad_open", this.open === r.id ? "secondary" : "primary", r.name)}${r.by === me ? this.btn(`edit:${r.id}`, "bu_change", "secondary", r.name) : ""}${this.btn(`twin:${r.id}`, "dp_copy", "secondary", r.name)}${r.by === me ? this.btn(`drop:${r.id}`, "gl_delete_record", "secondary", r.name) : ""}</div></div>`).join("")}`;
  }
  private made(d: { id: string; rows: AkLine[] }): Omit<OwnReport, "id" | "by" | "at"> { return { name: this.f["name"] ?? "", basis: this.pick("obasis", AK_BASES), step: Number(this.pick("ostep", AK_STEPS)), n: this.count("on", "3"), rows: d.rows }; }
  private editor(d: { id: string; rows: AkLine[] }): string {
    const all = this.choices(["income", "expense", "asset", "liability", "equity"]), said = (r: AkLine, i: number): string => r.label || this.t("ak_line_no", { n: i + 1 }), at = (i: number): string => this.t("ak_line_no", { n: i + 1 });
    const line = (r: AkLine, i: number): string => {
      const able = d.rows.map((x, k) => ({ x, k })).filter(({ x, k }) => k < i && ["accounts", "sum", "all"].includes(x.kind)).map(({ x, k }) => [String(k), said(x, k)] as const);
      return `<li class="card"><h3>${adEsc(at(i))}</h3><div class="acl-form">${this.select(`k${i}`, "ak_f_line", r.kind, AK_KINDS.map((x) => [x, this.t(`ak_k_${x}`)]))}<label class="of-field" for="ak_l${i}"><span>${adEsc(this.t("ak_f_label"))}</span><input id="ak_l${i}" type="text" maxlength="60" autocomplete="off" data-in="of:ak:l${i}" value="${adEsc(r.label)}" placeholder="${adEsc(this.t("of_grid_eg", { x: this.t("ak_label_eg") }))}"></label>
        ${r.kind === "accounts" ? this.select(`a${i}`, "ak_f_add", "", [["", "–"], ...all.filter(([c]) => !(r.codes ?? []).includes(c))]) : r.kind === "share" ? (able.length ? `${this.select(`x${i}`, "ak_f_part", String(r.a ?? able[0]![0]), able)}${this.select(`y${i}`, "ak_f_whole", String(r.b ?? able[0]![0]), able)}` : `<p class="note">${adEsc(this.t("ak_why_share"))}</p>`) : ""}</div>
        ${r.kind === "accounts" && r.codes?.length ? `<ul class="rows">${r.codes.map((c) => `<li><span>${adEsc(this.name(c))}</span>${this.btn(`out:${i}:${c}`, "of_grid_remove_short", "link", this.name(c))}</li>`).join("")}</ul>` : ""}<div class="acl-acts">${i ? this.btn(`up:${i}`, "fw_move_up", "secondary", at(i)) : ""}${this.btn(`del:${i}`, "of_grid_remove_short", "secondary", at(i))}</div></li>`;
    };
    return `<div class="acl-form">${this.field("name", "crl_f_name", "ak_own_first")}${this.select("obasis", "ak_f_basis", this.pick("obasis", AK_BASES), this.words(AK_BASES))}${this.select("ostep", "gl_col_period", this.pick("ostep", AK_STEPS), this.words(AK_STEPS))}${this.counts("on", "3")}</div>
      <ol class="ak-lines">${d.rows.map(line).join("")}</ol><div class="acl-acts">${this.btn("line", "ln_add_line")}</div><h2>${adEsc(this.t("cw_preview"))}</h2>${this.ownTable({ ...this.made(d), rows: d.rows.map((r, i) => (r.kind === "share" ? { ...r, a: r.a ?? this.firstSum(d.rows, i), b: r.b ?? this.firstSum(d.rows, i) } : r)), id: "", by: "", at: "" })}<div class="acl-acts">${this.btn("keep", "acl_save", "primary")}${this.btn("stop", "of_cancel")}</div>`;
  }
  private firstSum(R: AkLine[], i: number): number { return R.findIndex((x, k) => k < i && ["accounts", "sum", "all"].includes(x.kind)); }
  private begin(r: OwnReport | null, copy = false): void { this.draft = { id: r && !copy ? r.id : "", rows: r ? r.rows.map((x) => ({ ...x, ...(x.codes ? { codes: [...x.codes] } : {}) })) : [{ kind: "accounts", label: "", codes: [] }] }; this.f["name"] = r ? (copy ? `${r.name} 2` : r.name) : ""; this.f["obasis"] = r?.basis ?? "books"; this.f["ostep"] = String(r?.step ?? 1); this.f["on"] = String(r?.n ?? 3); }
  /** A first report from the accounts this business really uses. */
  private ready(): AkLine[] { const B = this.k.books(), ch = B.chart(), used = [...new Set(B.entries.flatMap((e) => e.lines.map(([a]) => a)))].sort(), of = (t: string): AkLine[] => used.filter((c) => ch[c]?.type === t).slice(0, 12).map((c) => ({ kind: "accounts", label: this.k.acct(c), codes: [c] })), inc = of("income"), cost = of("expense"), rows: AkLine[] = [{ kind: "head", label: this.t("of_income") }, ...inc, { kind: "sum", label: this.t("ak_all_income") }, { kind: "head", label: this.t("fa_col_costs") }, ...cost, { kind: "sum", label: this.t("ak_all_costs") }, { kind: "all", label: this.t("of_col_profit") }]; return [...rows, { kind: "share", label: this.t("ak_fig_profit"), a: rows.length - 1, b: inc.length + 1 }]; }

  // ---- key figures ------------------------------------------------------------------------------------------------------------------------
  private figure(f: AkFigure, v: number | null): string { if (v === null) return "–"; const ten = (n: number): string => `${Math.trunc(n / 10)}.${Math.abs(n % 10)}`; return f.unit === "bp" ? this.percent(v) : f.unit === "days" ? this.t("ak_days", { n: v }) : f.unit === "months10" ? this.t("ak_months", { n: ten(v) }) : f.unit === "x100" ? `${Math.trunc(v / 100)}.${String(Math.abs(v % 100)).padStart(2, "0")}` : this.k.money(v); }
  private aimText(f: AkFigure, n: number): string { return f.unit === "bp" || f.unit === "x100" ? String(n / 100) : f.unit === "months10" ? String(n / 10) : String(n); }
  private keys(): string {
    const B = this.k.books(), step = Number(this.pick("kstep", AK_STEPS)), P = akPeriods(this.day(), step, 4), S = P.map((p) => akFigures(B, p)), now = S[3]!;
    return `<div class="acl-form">${this.select("kstep", "gl_col_period", String(step), this.words(AK_STEPS))}${this.field("day", "ak_f_day", "of_hint_date", "numeric", "date")}</div><p class="note">${adEsc(this.t("ak_keys_how", { period: this.span(P[3]!) }))}</p><div class="ak-cards">${now.map((f, k) => {
      const aim = B.reps.aims[f.id], hit = aim && f.value !== null ? (aim.most ? f.value <= aim.value : f.value >= aim.value) : null;
      return `<div class="card"><h2>${adEsc(this.t(`ak_fig_${f.id}`))}</h2><p class="ak-big">${adEsc(this.figure(f, f.value))}</p><p>${adEsc(this.t(f.value !== null ? `ak_say_${f.id}` : f.id === "runway" && f.parts.some((x) => x.word === "ak_p_up") ? "ak_say_up" : "ak_not_yet"))}</p><ul class="rows">${f.parts.map((x) => `<li><span>${adEsc(this.t(x.word))}</span><strong class="of-nowrap">${adEsc(this.k.money(x.amount))}</strong></li>`).join("")}</ul>
        <p class="note">${P.slice(0, 3).map((p, i) => `<bdi>${adEsc(this.span(p))}</bdi>: ${adEsc(this.figure(f, S[i]![k]!.value))}`).join(" · ")}</p>${aim ? `<p><strong>${adEsc(this.t(aim.most ? "ak_aim_most" : "ak_aim_least", { x: this.figure(f, aim.value) }))}</strong>${hit === null ? "" : ` · ${adEsc(this.t(hit ? "ak_aim_hit" : "ak_aim_miss"))}`}</p>` : ""}
        ${this.open === `aim:${f.id}` ? `<div class="acl-form">${this.select("most", "ak_f_aim", this.f["most"] ?? "0", [["0", this.t("ts_cov_min")], ["1", this.t("ts_cov_max")]])}${this.field("aim", "ak_f_aim_value", "ak_aim_eg", "decimal")}</div><div class="acl-acts">${this.btn(`aimed:${f.id}`, "acl_save", "primary")}${aim ? this.btn(`noaim:${f.id}`, "of_grid_remove_short") : ""}${this.btn("aim:", "of_cancel")}</div>` : `<div class="acl-acts">${this.btn(`aim:${f.id}`, aim ? "bu_change" : "ak_aim_set", "secondary", this.t(`ak_fig_${f.id}`))}<button class="link" data-act="of:go:${f.page}">${adEsc(this.t(`of_page_${f.page}`))}</button></div>`}</div>`;
    }).join("")}</div>`;
  }

  // ---- one customer or supplier -------------------------------------------------------------------------------------------------------------
  private party(): string {
    const B = this.k.books(), side = this.pick("side", [["customers", ""], ["suppliers", ""]]) as AkSide, names = akParties(B, side), who = names.includes(this.f["party"] ?? "") ? this.f["party"]! : names[0] ?? "", m = (n: number): string => adEsc(this.k.money(n)), cust = side === "customers";
    const top = `<div class="acl-form">${this.select("side", "acl_col_journal_kind", side, [["customers", this.t("of_customer")], ["suppliers", this.t("of_kind_supplier")]])}${names.length ? this.select("party", "crl_f_name", who, names.map((x) => [x, x])) : ""}</div>`; if (!who) return `${top}<div class="of-empty"><p>${adEsc(this.t("ak_party_none"))}</p></div>`;
    const K = akParty(B, side, who, this.k.today()), fig = (word: string, v: string): string => `<li><span>${adEsc(this.t(word))}</span><strong class="of-nowrap">${v}</strong></li>`, moves = [...K.moves].reverse();
    return `${top}<h2>${adEsc(who)}</h2><ul class="rows">${fig(cust ? "ak_owes_us" : "ak_we_owe", m(K.owed))}${K.late ? fig("ak_late", m(K.late)) : ""}${K.early ? fig("ak_early", m(K.early)) : ""}${K.days === null ? "" : fig(cust ? "ak_pays_after" : "ak_paid_after", adEsc(this.t("ak_days", { n: K.days })))}${K.other ? fig(cust ? "ak_we_owe" : "ak_owes_us", m(K.other)) : ""}</ul>
      <h2>${adEsc(this.t("ak_by_year"))}</h2>${this.table(["of_col_year", cust ? "ak_sold" : "ak_bought", "of_page_acc_tax", "of_state_paid"], K.years.map((y) => [y.year, m(y.net), m(y.tax), m(y.settled)]), [1, 2, 3])}${K.accounts.length ? `<h2>${adEsc(this.t("ak_what_for"))}</h2>${this.table(["acl_f_account", "of_col_amount"], K.accounts.map((a) => [adEsc(this.name(a.code)), m(a.amount)]), [1])}` : ""}
      ${cust ? "" : this.usual(who)}<h2>${adEsc(this.t("ad_open_lines"))}</h2>${K.open.length ? this.table(["of_col_document", "of_col_date", "iv_col_due", "of_col_amount"], K.open.map((i) => [adEsc(i.no), `<bdi>${adEsc(i.date)}</bdi>`, `<bdi>${adEsc(i.due)}</bdi>${i.late > 0 ? ` · ${adEsc(this.t("ak_late_days", { n: i.late }))}` : ""}`, m(i.open)]), [3]) : `<p class="note">${adEsc(this.t("ad_open_none"))}</p>`}
      <h2>${adEsc(this.t("ak_history"))}</h2>${this.table(["of_col_date", "of_col_what", "of_col_amount", "acl_running", "of_col_action"], moves.slice(0, 50).map((x) => [`<bdi>${adEsc(x.date)}</bdi>`, adEsc([this.k.kind(x.kind), x.ref].filter(Boolean).join(" · ")), m(x.amount), m(x.balance), this.btn(`see:${x.id}`, "ad_open", "link", this.t("acl_entry_no", { n: x.no }))]), [2, 3])}`;
  }

  /** The account and tax this supplier's bills usually have; a new bill starts with them. */
  private usual(who: string): string {
    const B = this.k.books(), u = B.usualFor(who); if (this.f["ufor"] !== who) { this.f["ufor"] = who; this.f["uacct"] = u?.account ?? "6000"; this.f["utax"] = u ? String(u.taxBp / 100) : ""; }
    return `<h2>${adEsc(this.t("cq_usual"))}</h2><p class="note">${adEsc(this.t(u?.set ? "cq_usual_set" : u ? "cq_usual_last" : "cq_usual_how"))}</p><div class="acl-form">${this.select("uacct", "acl_f_account", this.f["uacct"]!, this.choices(["expense", "asset"]))}${this.field("utax", "acl_f_tax", "of_hint_percent", "decimal")}</div><div class="acl-acts">${this.btn("usual", "acl_save", "primary")}${u?.set ? this.btn("unusual", "of_grid_remove_short") : ""}</div>`;
  }

  // ---- the year's total for each supplier ------------------------------------------------------------------------------------------------------
  private year(): string {
    const B = this.k.books(), Y = B.reps.year, y0 = this.k.today().slice(0, 4), from = this.f["yfrom"] || `${y0}-01-01`, to = this.f["yto"] || `${y0}-12-31`, L = akYear(B, from, to, Y.limit, Y.out, Y.count), m = (n: number): string => adEsc(this.k.money(n)), ways = [["cash", "acl_way_cash"], ["bank", "of_acct_1020"], ["mobile", "acl_mobile"], ["electronic", "acl_way_card"]] as const;
    if (!("limit" in this.f)) this.f["limit"] = Y.limit === null ? "" : String(Y.limit / 10 ** this.k.decimals()); if (!this.f["yfrom"]) this.f["yfrom"] = from; if (!this.f["yto"]) this.f["yto"] = to;
    const asked = L.filter((x) => x.over && !x.out), bare = asked.filter((x) => !this.k.taxNo(x.party));
    return `<p class="note">${adEsc(this.t("ak_year_how"))}</p><div class="acl-form">${this.field("yfrom", "acl_f_from", "of_hint_date", "numeric", "date")}${this.field("yto", "acl_f_to", "of_hint_date", "numeric", "date")}${this.field("limit", "ak_f_limit", "of_hint_price", "decimal")}${this.select("count", "ak_f_counted", Y.count, [["paid", this.t("ak_c_paid")], ["billed", this.t("ak_c_billed")]])}</div><div class="acl-acts">${this.btn("yearset", "sc_show", "primary")}</div>
      ${Y.limit !== null ? `<p role="status">${adEsc(this.t("ak_year_n", { n: asked.length, amount: this.k.money(Y.limit) }))}</p>` : ""}${bare.length ? `<p>${adEsc(this.t("ak_year_bare", { names: bare.map((x) => x.party).join(", ") }))} <button class="link" data-act="of:go:ap_suppliers">${adEsc(this.t("of_page_ap_suppliers"))}</button></p>` : ""}
      ${L.length ? this.table(["of_kind_supplier", "so_f_taxno", "acl_col_billed", "of_page_acc_tax", "ak_notes_c", "of_state_paid", "of_col_state", "of_col_action"], L.map((x) => [adEsc(x.party), adEsc(this.k.taxNo(x.party) ?? "–"), m(x.net), m(x.tax), x.notes ? m(x.notes) : "", `${m(x.paid)}${ways.filter(([w]) => x.ways[w] && x.ways[w] !== x.paid).map(([w, k]) => `<br><span class="note">${adEsc(this.t(k))} ${m(x.ways[w])}</span>`).join("")}`, adEsc(this.t(x.out ? "gp_left" : Y.limit === null ? "ak_y_all" : x.over ? "ak_y_all" : "ak_y_under")), this.btn(`skip:${x.party}`, x.out ? "ad_put_back" : "ad_out", "link", x.party)]), [2, 3, 4, 5]) : `<div class="of-empty"><p>${adEsc(this.t("ak_year_none"))}</p></div>`}`;
  }

  // ---- presses and typing ----------------------------------------------------------------------------------------------------------------------
  private told(r: { ok: boolean; why: string | null }, good = "ak_ok_saved"): boolean { this.note = { ok: r.ok, text: this.t(r.ok ? good : r.why ?? "acl_why_state") }; return r.ok; }
  act(a: string): boolean {
    if (!a.startsWith("of:ak:")) return false; const [, , k = "", v = "", w = ""] = a.split(":"), rest = a.slice(6 + k.length + 1), B = this.k.books(), R = B.reps, me = this.k.who(), d = this.draft; B.actor = me; this.note = null;
    if (k === "cell") { this.cell = this.cell === rest ? "" : rest; delete this.f["text"]; } else if (k === "notefig") { if (this.told(R.noteFigure(this.cell, this.f["text"] ?? "", me), "ad_ok_note")) delete this.f["text"]; } else if (k === "unnote") this.told(R.dropFigNote(Number(v), me), "ad_ok_note_back");
    else if (k === "behind") { const c = this.cellParts(); this.k.seek({ account: c.code, from: this.pick("kind", [["profit", ""], ["balance", ""]]) === "profit" ? c.from : "", to: c.to }); this.jump = "acc_find"; } else if (k === "see") { this.k.seek({ entry: v }); this.jump = "acc_find"; }
    else if (k === "new") this.begin(null); else if (k === "ready") { this.begin(null); this.draft!.rows = this.ready(); this.f["name"] = this.t("ak_own_first"); } else if (k === "edit" || k === "twin") this.begin(R.own.find((x) => x.id === v) ?? null, k === "twin"); else if (k === "own") this.open = this.open === v ? "" : v; else if (k === "drop") this.told(R.dropOwn(v, me), "gl_ok_deleted");
    else if (k === "stop") this.draft = null; else if (k === "line" && d) d.rows.push({ kind: "accounts", label: "", codes: [] });
    else if (k === "del" && d) this.shift(d, Number(v), null); else if (k === "up" && d) this.shift(d, Number(v), Number(v) - 1); else if (k === "out" && d) { const r = d.rows[Number(v)]; if (r) r.codes = (r.codes ?? []).filter((c) => c !== w); }
    else if (k === "keep" && d) { const o = this.made(d), r = R.saveOwn({ ...o, rows: o.rows.map((x, i) => (x.kind === "share" ? { ...x, a: x.a ?? this.firstSum(d.rows, i), b: x.b ?? this.firstSum(d.rows, i) } : x)) }, me, d.id); if (this.told(r)) { this.draft = null; this.open = r.id ?? ""; } }
    else if (k === "aim") { this.open = v ? `aim:${v}` : ""; const x = R.aims[v], f = v ? akFigures(B, akPeriods(this.day(), 1, 1)[0]!).find((y) => y.id === v) : undefined; this.f["most"] = x ? (x.most ? "1" : "0") : AK_AIM.includes(v) ? "1" : "0"; this.f["aim"] = x && f ? this.aimText(f, x.value) : ""; }
    else if (k === "aimed") { const f = akFigures(B, akPeriods(this.day(), 1, 1)[0]!).find((y) => y.id === v)!, n = parseAmount(this.f["aim"] ?? "", f.unit === "days" ? 0 : f.unit === "months10" ? 1 : 2); if (n === null || n < 0) this.note = { ok: false, text: this.t("acl_why_amount") }; else { R.aims[v] = { most: this.f["most"] === "1", value: n }; this.open = ""; this.told({ ok: true, why: null }); } }
    else if (k === "noaim") { delete R.aims[v]; this.open = ""; this.told({ ok: true, why: null }); }
    else if (k === "yearset") { const raw = (this.f["limit"] ?? "").trim(), n = raw ? parseAmount(raw, this.k.decimals()) : null; if (raw && (n === null || n < 0)) this.note = { ok: false, text: this.t("acl_why_amount") }; else R.year.limit = n; }
    else if (k === "usual") { const n = parseAmount((this.f["utax"] ?? "").trim() || "0", 2); this.told(B.setUsual(this.f["ufor"] ?? "", { account: this.f["uacct"] ?? "", taxBp: n ?? -1 })); } else if (k === "unusual") { this.told(B.setUsual(this.f["ufor"] ?? "", null)); delete this.f["ufor"]; }
    else if (k === "skip") R.year.out = R.year.out.includes(rest) ? R.year.out.filter((x) => x !== rest) : [...R.year.out, rest];
    this.k.saved(); return true;
  }
  /** Takes a line away or moves it; a share keeps pointing at the lines it meant. */
  private shift(d: { rows: AkLine[] }, i: number, to: number | null): void {
    const was = d.rows.map((r) => r), L = was.filter((_, k) => k !== i); if (to !== null) L.splice(to, 0, was[i]!); const now = (x?: number): number | undefined => { if (x === undefined) return undefined; const y = L.indexOf(was[x]!); return y < 0 ? undefined : y; };
    d.rows = L.map((r, k) => { if (r.kind !== "share") return r; const a = now(r.a), b = now(r.b); return { ...r, a: a !== undefined && a < k ? a : undefined, b: b !== undefined && b < k ? b : undefined }; });
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ak:")) return false; const k = key.slice(6), row = /^([klaxy])(\d+)$/.exec(k), d = this.draft;
    if (k === "who") { this.k.setWho(value); this.note = null; } else if (k === "count") { this.k.books().reps.year.count = value === "billed" ? "billed" : "paid"; this.k.saved(); }
    else if (row && d) { const r = d.rows[Number(row[2])]; if (r) { if (row[1] === "k") { r.kind = value as AkLine["kind"]; if (value === "accounts") r.codes ??= []; } else if (row[1] === "l") r.label = value.slice(0, 60); else if (row[1] === "a") { if (value) { r.codes = [...new Set([...(r.codes ?? []), value])]; if (!r.label) r.label = this.k.acct(value); } } else if (row[1] === "x") r.a = Number(value); else r.b = Number(value); } }
    else { this.f[k] = value.slice(0, 500); if (["kind", "basis", "step", "n", "day", "side", "party"].includes(k)) this.cell = ""; }
    return true;
  }
}
