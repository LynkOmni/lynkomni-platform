/** The Money pages (LynkMPay, blueprint 67.8, section 14) in LynkAcc and the Business app: payments with what is held and given back, the
 *  disputes desk, payouts and the provider's own list, and paying many people. The rules are ts/src/mpaylive.ts; only the provider's answer
 *  makes anything paid, given back or won. Words: web/office (prefix mq_ and shared ones); acts and typing: of:mq:… */
import { ckParseAmount } from "./checkout.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { MPAY } from "./mpay.generated.js";
import { LivePayments, mpLeft } from "./mpaylive.js";
import type { MpDay, MpLine, MpPay, MpRow } from "./mpaylive.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface MqCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; money: (n: number) => string; currency: () => string; decimals: () => number }
export const MQ_PAGES = ["mq_payments", "mq_disputes", "mq_payouts", "mq_sending"] as const;
export type MqPage = (typeof MQ_PAGES)[number];
const MQ_STAFF = [["marie", "Marie", "owner"], ["jean", "Jean", "manager"], ["sofia", "Sofia", "cashier"]] as const, MQ_DAY = 86400;
const MQ_STATE: Record<MpPay["state"], string> = { asked: "mq_s_asked", unknown: "mq_s_unknown", held: "mq_s_held", confirmed: "of_state_paid", failed: "bu_p_failed", released: "mq_s_released", refund_due: "mq_s_owed" };
const MQ_BACK = { waiting: "acl_pending", asked: "mq_s_asked", confirmed: "mq_given_back", failed: "bu_p_failed" } as const, MQ_LINE = { ready: "mq_l_ready", asked: "mq_s_asked", confirmed: "of_state_paid", failed: "bu_p_failed" } as const;
const MQ_WHY: Record<string, string> = { customer_asked: "mq_y_asked", wrong_amount: "mq_y_amount", not_delivered: "mq_y_delivered", damaged: "wh_r_damaged", paid_twice: "mq_y_twice", cancelled: "so_o_cancelled" };
const MQ_REASON: Record<string, string> = { not_received: "mq_d_received", not_as_described: "mq_d_described", not_mine: "mq_d_mine", charged_twice: "mq_d_twice", cancelled: "mq_d_cancelled", refund_missing: "mq_d_refund", other: "mq_d_other" };
const MQ_WAY: Record<string, string> = { card: "mq_w_card", momo: "mq_w_momo", cash: "mq_w_cash" }, MQ_KIND: Record<MpLine["kind"], string> = { payment: "mq_k_payment", refund: "mq_k_refund", dispute: "mq_k_dispute", fee: "mq_k_fee", dispute_won: "mq_won" };
const MQ_NO: Record<string, string> = { role: "mq_n_role", same_person: "mq_n_same", above_left: "mq_n_left", above_held: "mq_n_held", not_held: "mq_n_over", no_more_charges: "mq_n_charges", missing: "mq_n_missing", too_late: "mq_n_late", problems: "mq_n_problems" };
const mqEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The sample: a small hotel with a shop. Providers are A and B, never a real name. `u` is one whole unit of the currency. */
export function mqSample(now: number, u: number, cur: string): LivePayments {
  const E = new LivePayments(), at = (d: number): number => now - d * MQ_DAY; E.connect("owner", { id: "A", ways: ["card"], currencies: [cur], fee: { bp: 290, fixed: Math.round(u * .3) }, hold_days: 7, over_bp: 1500, can_raise: true, most_charges: 5, dispute_fee: 15 * u }); E.connect("owner", { id: "B", ways: ["card", "momo"], currencies: [cur], fee: { bp: 250, fixed: Math.round(u * .25) }, dispute_fee: 10 * u }); E.setLimits("owner", 200 * u, null);
  const go = (ref: string, n: number, way: string, d: number, who: string, x: { hold?: boolean; country?: string; home?: string } = {}): string => { const r = E.pay(ref, n * u, cur, way, at(d), { customer: who, ...x }); return "id" in r ? r.id : ""; }, yes = (id: string, d: number): void => { E.answer(id, "confirmed", at(d), { outside: `T-${E.pays.get(id)!.ref}` }); };
  for (const [ref, n, way, d, who] of [["S-201", 64, "momo", 9, "Amina"], ["S-202", 480, "card", 8, "Ben"], ["S-203", 9, "card", 6, "Chloé"], ["S-204", 250, "card", 5, "Daniel"], ["S-205", 35, "cash", 3, "Esther"]] as const) { const i = go(ref, n, way, d, who); if (way !== "cash") yes(i, d); }
  yes(go("R-31", 600, "card", 5.5, "Farid", { hold: true }), 5.5); yes(go("R-32", 420, "card", 1, "Grace", { hold: true }), 1); E.answer(go("S-206", 75, "card", .2, "Hugo"), "unknown", at(.2)); const l = [...E.pays.values()], of = (r: string): string => l.find((p) => p.ref === r)!.id;
  E.giveBack(of("S-202"), 220 * u, "not_delivered", "jean", "manager", at(2)); const b = E.giveBack(of("S-201"), 14 * u, "damaged", "sofia", "cashier", at(4)); if ("id" in b) E.backAnswer(b.id, true);
  const d = E.dispute(of("S-204"), "C-1", 250 * u, "not_received", now + 6 * MQ_DAY, at(3)); E.evidence(d, "delivery", "1"); E.evidence(d, "receipt", "1"); E.dispute(of("S-203"), "C-2", 9 * u, "charged_twice", now + 2 * MQ_DAY - 3600, at(4)); return E;
}

export class MoneyView {
  who = "marie"; sampleOn = false; private E = new LivePayments(); private open = ""; private note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private day: MpDay | null = null; private paid: { expected: number; paid: number; difference: number } | null = null; private told: string[] = [];
  private bank = new DataGrid("mqb", [{ key: "kind", label: "mq_c_kind", kind: "choice", options: [] }, { key: "ref", label: "acl_f_ref", kind: "text", eg: "T-S-201" }, { key: "amount", label: "of_col_amount", kind: "amount", eg: "64" }], 2, { kind: "payment" }); private to = this.toGrid();
  constructor(private readonly c: MqCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private toGrid(): DataGrid { return new DataGrid("mqt", [{ key: "name", label: "crl_f_name", kind: "text", eg: "Aline" }, { key: "to", label: "mq_c_to", kind: "text", eg: "250788000001" }, { key: "amount", label: "of_col_amount", kind: "amount", eg: "150" }], 2); }
  private get now(): number { return Date.parse(`${this.c.today}T12:00:00Z`) / 1000; }
  private get role(): string { return MQ_STAFF.find(([id]) => id === this.who)![2]; }
  private get leads(): boolean { return this.role !== "cashier"; }
  private date = (t: number): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "medium", timeZone: "UTC" }).format(t * 1000);
  private read = (s: string | undefined): number | null => ckParseAmount(s ?? "", this.c.decimals());
  get live(): LivePayments { return this.E; }
  loadSample(): void {
    const u = 10 ** this.c.decimals() * (this.c.decimals() ? 1 : 100), show = (n: number): string => String((n * u) / 10 ** this.c.decimals()); this.E = mqSample(this.now, u, this.c.currency()); this.sampleOn = true; this.note = null; this.f = {}; this.day = null; this.paid = null; this.told = this.E.tick(this.now).map((x) => `${x.what}|${x.id}`);
    this.bank.rows = [["payment", "T-S-201", 64], ["payment", "T-S-202", 480], ["payment", "T-S-203", 9], ["refund", "", 14], ["fee", "", 14.6]].map(([kind, ref, n]) => ({ kind: String(kind), ref: String(ref), amount: show(Number(n)) })); this.f["paid"] = show(524.3);
    this.to = this.toGrid(); this.to.rows = [["Aline", "250788000001", 150], ["Bosco", "250788000002", 150], ["Carine", "250788000003", 95]].map(([name, to, n]) => ({ name: String(name), to: String(to), amount: show(Number(n)) }));
  }
  /** What was typed on one payment goes; the payout typed on its own page stays. */
  private clear(): void { const paid = this.f["paid"]; this.f = paid === undefined ? {} : { paid }; }
  reset(): void { this.note = null; this.clear(); this.open = ""; }

  private btn(act: string, word: string, cls = "secondary", name = "", off = false): string { return `<button type="button" class="${cls}"${/^(charge:|back:|compare$)/.test(act) ? " data-send" : ""} data-act="of:mq:${mqEsc(act)}"${off ? " disabled" : ""}${name ? ` aria-label="${mqEsc(`${this.t(word)}: ${name}`)}"` : ""}>${mqEsc(this.t(word))}</button>`; }
  private part(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${mqEsc(this.t(title))}</h2>${rule ? `<p class="note">${mqEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private table(head: readonly string[], rows: readonly (readonly string[])[], num: readonly number[] = []): string { const h = head.map((x) => this.t(x)), n = (i: number): string => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${n(i)}>${mqEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${n(i)} data-label="${mqEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private sums(rows: readonly (readonly [string, string])[]): string { return `<dl class="es-sums">${rows.map(([a, b]) => `<div><dt>${mqEsc(this.t(a))}</dt><dd>${mqEsc(b)}</dd></div>`).join("")}</dl>`; }
  private box(k: string, w: string, v: string, eg: string): string { return `<label class="of-field" for="mq-${k}"><span>${mqEsc(this.t(w))}</span><input id="mq-${k}"${/^(charge|back|paid)$/.test(k) ? " data-must" : ""} data-in="of:mq:f:${k}" inputmode="decimal" autocomplete="off" data-draft value="${mqEsc(this.f[k] ?? v)}" placeholder="${mqEsc(eg)}"></label>`; }
  private pick(k: string, w: string, all: readonly (readonly [string, string])[]): string { const on = this.f[k] ?? all[0]![0]; return `<label class="of-field" for="mq-${k}"><span>${mqEsc(this.t(w))}</span><select id="mq-${k}" data-in="of:mq:f:${k}">${all.map(([v, x]) => `<option value="${v}"${v === on ? " selected" : ""}>${mqEsc(this.t(x))}</option>`).join("")}</select></label>`; }
  private who_ = (n: string | null): string => `<strong data-names="off"><bdi>${mqEsc(n ?? "—")}</bdi></strong>`;
  private code = (s: string): string => `<bdi class="rw-code" dir="ltr">${mqEsc(s)}</bdi>`;

  draw(page: string): string {
    const e = mqEsc, t = this.t, n = this.note, top = `<h1>${e(t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${e(t("rc_sample_on"))}</span></p>` : ""}`; if (!this.E.pays.size && !this.E.lists.size && (page === "mq_payments" || page === "mq_disputes")) return `${top}<div class="of-empty"><p>${e(t("mq_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    const staff = `<div class="acl-form"><label class="of-field acl-who" for="mqWho"><span>${e(t("acl_working_as"))}</span><select id="mqWho" data-in="of:mq:who">${MQ_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${e(`${name} · ${t(role === "cashier" ? "mq_role_cashier" : `rc_role_${role}`)}`)}</option>`).join("")}</select></label></div>`;
    const body = page === "mq_disputes" ? this.desk() : page === "mq_payouts" ? this.payouts() : page === "mq_sending" ? this.sending() : this.payments(); return `${top}${staff}${n ? noticeHtml(t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: t("rc_fix") }) : ""}${body}`;
  }

  // ---- payments: figures, what needs a person, the list, and one payment opened
  private payments(): string {
    const t = this.t, m = this.c.money, E = this.E, f = E.figures()[this.c.currency()], all = [...E.pays.values()].reverse(), tell = this.told.flatMap((x) => { const [what, id] = x.split("|") as [string, string], p = E.pays.get(id); return !p || what === "dispute_ends_soon" ? [] : [noticeHtml(t, { level: "warning", text: t(what === "nobody_knows" ? "mq_t_unknown" : what === "hold_over" ? "mq_t_over" : "mq_t_soon", { ref: p.ref, day: p.until ? this.date(p.until) : "" }) })]; }).join("");
    const waits = [...E.backs.values()].filter((b) => b.state === "waiting" || b.state === "asked"), figs = f && this.leads ? this.part("of_page_mq_payments", this.sums([["mq_f_charged", m(f.charged)], ["mq_given_back", m(f.given_back)], ["mq_f_disputed", m(f.disputed)], ["mq_f_cost", m(f.cost)], ["mq_f_left", m(f.left)], ["mq_f_held", m(f.held)], ...(f.unknown ? [["mq_s_unknown", m(f.unknown)] as const] : [])]), "mq_figures_rule") : "";
    const back = waits.length ? this.part("of_fig_refunds", this.table(["of_customer", "acl_f_ref", "of_col_amount", "acl_f_reason", "mq_c_by", "of_col_state", "of_col_action"], waits.map((b) => { const p = E.pays.get(b.payment)!; return [this.who_(p.customer), this.code(p.ref), mqEsc(m(b.amount)), mqEsc(t(MQ_WHY[b.reason]!)), mqEsc(MQ_STAFF.find(([i]) => i === b.by)?.[1] ?? "LynkOmni"), mqEsc(t(MQ_BACK[b.state])), b.state === "waiting" ? this.btn(`approve:${b.id}`, "of_do_approve", "link", p.ref) : this.btn("ask", "mq_look", "link", p.ref)]; }), [2])) : "";
    const list = this.part("mq_each", this.table(["of_customer", "acl_f_ref", "of_col_amount", "mq_c_way", "of_col_state", "of_col_action"], all.map((p) => [this.who_(p.customer), this.code(p.ref), mqEsc(m(p.state === "held" ? p.held : p.amount)), mqEsc(t(MQ_WAY[p.way] ?? "mq_w_card")), `${mqEsc(t(MQ_STATE[p.state]))}${p.look === "please_check" ? ` · ${mqEsc(t("mq_check"))}` : ""}`, this.btn(`open:${p.id}`, "mq_open", "link", p.ref)]), [2]));
    return `${tell}${this.open && E.pays.has(this.open) ? this.one(E.pays.get(this.open)!) : ""}${figs}${back}${list}${this.leads ? this.part("ex_limits", `<div class="acl-form">${this.box("second", "mq_r_second", E.limits.second === null ? "" : String(E.limits.second / 10 ** this.c.decimals()), "200")}${this.box("confirm", "mq_r_confirm", E.limits.confirm === null ? "" : String(E.limits.confirm / 10 ** this.c.decimals()), "500")}</div><div class="acl-acts">${this.btn("limits", "rc_save", "primary")}</div>`, "mq_limits_rule") : ""}`;
  }
  private one(p: MpPay): string {
    const t = this.t, m = this.c.money, left = mpLeft(p), held = p.state === "held", facts: (readonly [string, string])[] = [["of_col_state", t(MQ_STATE[p.state])], ["of_col_date", this.date(p.opened)]]; if (p.hold) facts.push(["mq_f_held", m(p.held)]); if (p.until) facts.push(["mq_f_until", this.date(p.until)]); if (p.charged) facts.push(["mq_f_charged", m(p.charged)], ["mq_f_cost", m(p.cost)]); if (p.givenBack) facts.push(["mq_given_back", m(p.givenBack)]); if (p.disputed) facts.push(["mq_f_disputed", m(p.disputed)]); if (p.freed) facts.push(["mq_s_released", m(p.freed)]);
    const charge = held ? `<div data-form><div class="acl-form">${this.box("charge", "of_col_amount", "", "200")}</div><p class="note">${mqEsc(t("mq_most", { amount: m(this.E.mostCharge(p.id)) }))}</p><div class="acl-acts">${this.btn(`charge:${p.id}`, "mq_charge", "primary")}${this.btn(`last:${p.id}`, "mq_charge_last")}${this.btn(`release:${p.id}`, "mq_release")}</div></div>` : "";
    const back = left > 0 ? `<div data-form><div class="acl-form">${this.box("back", "of_col_amount", "", "20")}${this.pick("why", "acl_f_reason", MPAY.refunds.reasons.map((x) => [x, MQ_WHY[x]!] as const))}</div><p class="note">${mqEsc(t("mq_most", { amount: m(left) }))}</p><div class="acl-acts">${this.btn(`back:${p.id}`, "mq_back", held ? "secondary" : "primary")}</div></div>` : "";
    const ask = p.state === "unknown" ? `<p class="note">${mqEsc(t("mq_unknown_rule"))}</p><div class="acl-acts">${this.btn("ask", "mq_look", "primary")}</div>` : "", signs = p.signals.length ? `<p class="note">${mqEsc(t("mq_check_rule"))}</p>` : "";
    return `<section class="of-form"><h2><bdi>${mqEsc(p.ref)}</bdi> · ${mqEsc(m(p.amount))}</h2>${this.sums(facts)}${signs}${ask}${charge}${back}<div class="acl-acts">${this.btn("shut", "gr_close")}</div></section>`;
  }

  // ---- the disputes desk: the one that ends first is first
  private desk(): string {
    const t = this.t, m = this.c.money, E = this.E; if (!this.leads) return `<p class="note">${mqEsc(t("mq_n_role"))}</p>`; const open = E.desk(this.now), over = [...E.disputes.values()].filter((d) => d.state !== "open");
    const card = (d: (typeof open)[number]): string => {
      const x = E.disputes.get(d.id)!, p = E.pays.get(x.payment)!, need = (MPAY.disputes.evidence as Record<string, readonly string[]>)[x.reason] ?? MPAY.disputes.evidence.other;
      return `<section class="of-form"><h2><bdi>${mqEsc(p.ref)}</bdi> · ${mqEsc(m(d.amount))}</h2><p>${mqEsc(t(MQ_REASON[x.reason] ?? "mq_d_other"))}</p>${this.sums([["of_customer", p.customer ?? "—"], ["so_f_promo_to", this.date(x.due)]])}<h3>${mqEsc(t("mq_proof"))}</h3><ul class="mq-proof" role="list" data-order="fixed" data-why="steps">${need.map((k) => `<li><span>${this.c.icon(k in x.have ? "ui-check" : "ui-info")}<span>${mqEsc(t(`mq_e_${k}`))}</span></span>${k in x.have ? `<span class="note">${mqEsc(t("mq_c_ours"))}</span>` : this.btn(`proof:${d.id}:${k}`, "mq_add_proof", "link", t(`mq_e_${k}`))}</li>`).join("")}</ul>${d.missing.length ? `<div class="acl-form">${`<label class="of-field" for="mq-m-${d.id}"><span>${mqEsc(t("mq_why_missing"))}</span><input id="mq-m-${d.id}" data-in="of:mq:f:m-${d.id}" autocomplete="off" data-draft value="${mqEsc(this.f[`m-${d.id}`] ?? "")}" placeholder="${mqEsc(t("mq_h_missing"))}"></label>`}</div>` : ""}${d.give_in_costs_less ? `<p class="note">${mqEsc(t("mq_cheaper", { fee: m(x.fee) }))}</p>` : ""}<div class="acl-acts">${this.btn(`reply:${d.id}`, "mq_reply", "primary", p.ref)}${this.btn(`givein:${d.id}`, "mq_give_in", "secondary", p.ref)}</div></section>`;
    };
    return `<p class="note">${mqEsc(t("mq_desk_rule"))}</p>${open.map(card).join("") || `<p class="note">${mqEsc(t("rc_none"))}</p>`}${over.length ? this.part("rc_over", this.table(["acl_f_ref", "of_col_amount", "acl_f_reason", "of_col_state", "of_col_action"], over.map((d) => [this.code(E.pays.get(d.payment)!.ref), mqEsc(m(d.amount)), mqEsc(t(MQ_REASON[d.reason] ?? "mq_d_other")), mqEsc(t(d.state === "answered" ? "mq_s_asked" : d.state === "won" ? "mq_won" : d.state === "lost" ? "mq_lost" : "mq_gave_in")), d.state === "answered" ? this.btn("ask", "mq_look", "link", E.pays.get(d.payment)!.ref) : "—"]), [1])) : ""}`;
  }

  // ---- a payout and the provider's own list
  private payouts(): string {
    const t = this.t, m = this.c.money, d = this.day, p = this.paid; if (!this.leads) return `<p class="note">${mqEsc(t("mq_n_role"))}</p>`; this.bank.cols[0]!.options = (Object.keys(MQ_KIND) as MpLine["kind"][]).map((k) => [k, t(MQ_KIND[k])] as [string, string]);
    const rows = d ? [...d.differ.map(([r, a, b]) => [this.code(r), mqEsc(t("mq_o_differ")), mqEsc(m(a)), mqEsc(m(b))]), ...d.not_theirs.map((r) => [this.code(r), mqEsc(t("mq_o_not_theirs")), "—", "—"]), ...d.not_ours.map((r) => [this.code(r), mqEsc(t("mq_o_not_ours")), "—", "—"]), ...d.twice.map((r) => [this.code(r), mqEsc(t("mq_o_twice")), "—", "—"])] : [];
    const got = p ? this.part("mq_result", `${p.difference === 0 && !rows.length ? noticeHtml(t, { level: "success", text: t("mq_agrees") }) : ""}${this.sums([["mq_x_expected", m(p.expected)], ["mq_x_paid", m(p.paid)], ["of_col_difference", m(p.difference)], ["mq_x_agree", String(d?.agree.length ?? 0)]])}${rows.length ? this.table(["acl_f_ref", "mq_c_found", "mq_c_ours", "mq_list"], rows, [2, 3]) : ""}`, "mq_result_rule") : "";
    return `${this.part("mq_list", `${this.bank.html(t, mqEsc, "of:mq", [])}<div data-form><div class="acl-form">${this.box("paid", "mq_x_paid", "", "524.30")}</div><div class="acl-acts">${this.btn("compare", "bi_check", "primary")}</div></div>`, "mq_list_rule")}${got}`;
  }

  // ---- paying many people at once
  private sending(): string {
    const t = this.t, m = this.c.money, E = this.E; if (!this.leads) return `<p class="note">${mqEsc(t("mq_n_role"))}</p>`; const last = [...E.lists.values()].at(-1), why = (i: number): string | null => { const n = last?.state === "draft" ? last.problems.find(([k]) => k === i + 1) : undefined; return n ? t(n[1] === "to" ? "mq_p_to" : n[1] === "amount" ? "mq_p_amount" : "mq_p_same", { n: n[2] ?? 0 }) : null; };
    const sums = last ? E.listSums(last.id) : null, sent = last?.state === "sent" ? this.part("mq_list_sent", `${this.sums([["of_state_paid", m(sums!["confirmed"]!)], ["mq_s_asked", m(sums!["asked"]!)], ["bu_p_failed", m(sums!["failed"]!)]])}${this.table(["crl_f_name", "mq_c_to", "of_col_amount", "of_col_state"], last.lines.map((l) => [this.who_(l.name), this.code(l.to), mqEsc(m(l.amount)), mqEsc(t(MQ_LINE[l.state]))]), [2])}<div class="acl-acts">${sums!["asked"] ? this.btn("ask", "mq_look", "primary") : ""}${sums!["failed"] ? this.btn("resend", "mq_resend", "primary") : ""}${this.btn("fresh", "mq_new_list")}</div>`) : "";
    const ready = last?.state === "draft" && !last.problems.length ? this.part("mq_ready", `${this.sums([["mq_people", String(last.lines.length)], ["of_col_amount", m(last.lines.reduce((a, l) => a + l.amount, 0))], ["mq_c_by", MQ_STAFF.find(([i]) => i === last.by)![1]]])}<div class="acl-acts">${this.btn("send", "mq_send", "primary")}</div>`, "mq_ready_rule") : "";
    return sent || `${ready}${this.part("mq_people", `${this.to.html(t, mqEsc, "of:mq", this.to.rows.map((_, i) => why(i)))}<div class="acl-acts">${this.btn("prepare", "bi_check", ready ? "secondary" : "primary")}</div>`, "mq_sending_rule")}`;
  }

  /** The sandbox provider answers when someone looks for answers: what was sent goes through, except the last line of a first list. */
  private answers(): void {
    const E = this.E; for (const p of E.pays.values()) if (p.state === "unknown") E.answer(p.id, "confirmed", this.now, { outside: `T-${p.ref}` }); for (const b of E.backs.values()) E.backAnswer(b.id, true); for (const d of E.disputes.values()) if (d.state === "answered") E.disputeAnswer(d.id, true);
    for (const l of E.lists.values()) for (const x of l.lines) E.lineAnswer(l.id, x.n, !(x.turn === 0 && l.lines.length > 1 && x.n === l.lines.length));
  }
  /** What waits for the shared step-up card (large_payment): the host shows the card and calls passed(). */
  pending: (() => void) | null = null;
  passed(): void { const go = this.pending; this.pending = null; go?.(); }
  private step(no: string | null, go: () => void): void { if (no) this.say(no, ""); else this.pending = go; }
  private say(why: string | null, ok: string, v: Record<string, string | number> = {}): void { this.note = why ? { ok: false, text: this.t(MQ_NO[why] ?? "mq_n_amount") } : { ok: true, text: this.t(ok, v) }; }
  act(a: string): boolean {
    if (!a.startsWith("of:mq:")) return false; const rest = a.slice(6), [k = "", v = "", x = ""] = rest.split(":"), E = this.E, now = this.now; this.note = null; if (this.bank.act(rest) >= 0 || this.to.act(rest) >= 0) return true; const p = E.pays.get(v);
    if (k === "sample") this.loadSample(); else if (k === "open" && p) { this.open = v; this.clear(); } else if (k === "shut") this.open = ""; else if (k === "ask") { this.answers(); this.told = this.told.filter((y) => !y.startsWith("nobody")); }
    else if (k === "back" && p) { const n = this.read(this.f["back"]), r = n === null ? { why: "amount" } : E.giveBack(v, n, this.f["why"] ?? MPAY.refunds.reasons[0], this.who, this.role, now); this.say("why" in r ? r.why : null, "id" in r && E.backs.get(r.id)!.state === "waiting" ? "acl_ok_waits" : "mq_ok_sent"); if ("id" in r) delete this.f["back"]; }
    else if ((k === "charge" || k === "last") && p) { const n = this.read(this.f["charge"]), bad = !this.leads ? "role" : n === null ? "amount" : E.charge(v, n, now, k === "last"); this.say(bad, "mq_ok_charge"); if (!bad) delete this.f["charge"]; } else if (k === "release" && p) this.say(!this.leads ? "role" : E.release(v) === null ? "not_held" : null, "mq_s_released");
    else if (k === "approve") this.step(E.backNo(v, this.who, this.role), () => this.say(E.approveBack(v, this.who, this.role), "mq_ok_sent"));
    else if (k === "limits") { const s = this.f["second"], c = this.f["confirm"], n = (y: string | undefined, was: number | null): number | null | "bad" => (y === undefined ? was : y.trim() === "" ? null : this.read(y) ?? "bad"), a1 = n(s, E.limits.second), b1 = n(c, E.limits.confirm); this.say(a1 === "bad" || b1 === "bad" ? "amount" : E.setLimits(this.role, a1, b1), "rc_ok_saved"); }
    else if (k === "proof") { E.evidence(v, x, "1"); } else if (k === "reply") this.say(E.answerDispute(v, this.who, this.role, now, this.f[`m-${v}`]?.trim() || null), "mq_ok_sent"); else if (k === "givein") this.say(E.giveIn(v, this.role), "mq_gave_in");
    else if (k === "compare") {
      const rows = this.bank.filled(), ls = rows.map((r) => ({ kind: r["kind"] as MpLine["kind"], ref: (r["ref"] ?? "").trim(), amount: this.read(r["amount"]) })), paid = this.read(this.f["paid"]); if (!ls.length || ls.some((l) => l.amount === null) || paid === null) this.say("amount", ""); else { this.paid = E.payoutCheck(paid, ls as MpLine[]); const theirs: MpRow[] = ls.filter((l) => l.kind === "payment").map((l) => ({ ref: l.ref, amount: l.amount!, currency: this.c.currency() })), refs = new Set(theirs.map((l) => l.ref)), prov = [...E.pays.values()].find((y) => y.outside && refs.has(y.outside))?.provider ?? "B", days = [...E.pays.values()].filter((y) => y.outside && refs.has(y.outside)).map((y) => y.last); this.day = E.dayCheck(prov, theirs, days.length ? Math.min(...days) : 0, (days.length ? Math.max(...days) : 0) + 1); }
    }
    else if (k === "prepare") { const rows = this.to.filled(); if (rows.length) this.to.rows = rows; const id = E.prepareList(this.who, rows.map((r) => ({ name: r["name"] ?? "", to: (r["to"] ?? "").replace(/\s/g, ""), amount: this.read(r["amount"]) ?? 0 })), this.c.currency()); if (E.lists.get(id)!.problems.length) this.say("problems", ""); }
    else if (k === "send") { const l = [...E.lists.values()].at(-1); if (l) this.step(E.listNo(l.id, this.who, this.role), () => this.say(E.approveList(l.id, this.who, this.role), "mq_ok_sent")); } else if (k === "resend") { const l = [...E.lists.values()].at(-1); if (l) this.say(E.sendFailedAgain(l.id, this.role) === null ? "role" : null, "mq_ok_sent"); } else if (k === "fresh") { this.E.lists.clear(); this.to = this.toGrid(); }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("of:mq:")) return false; const k = key.slice(6); if (k === "who") { if (MQ_STAFF.some(([id]) => id === value)) { this.who = value; this.note = null; } } else if (k.startsWith("f:")) this.f[k.slice(2)] = value; else if (!this.bank.input(k, value)) this.to.input(k, value); return true; }
}
