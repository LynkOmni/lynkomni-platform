/** Payments that did not go through (LynkRecover, blueprint 67.9, section 14), in LynkInv and the Business app: what waits and what is tried
 *  next, who to call, what came back, and the shop's own rules. The rules are ts/src/recoverylive.ts; only the provider's answer pays or
 *  fails. Words: web/office (prefix rc_); acts and typing: of:rc:… */
import { asciiDigits } from "./codefield.js";
import { noticeHtml } from "./errorbox.js";
import { RECOVERY } from "./recovery.generated.js";
import { LiveRecovery, rcFigures } from "./recoverylive.js";
import type { RcCase, RcEnd, RcPolicy, RcState } from "./recoverylive.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface RcCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; money: (n: number) => string; currency: () => string; unit: () => number }
export const RC_PAGES = ["iv_failed"] as const;
const RC_STAFF = [["marie", "Marie", "owner"], ["jean", "Jean", "manager"], ["sofia", "Sofia", "support"]] as const, RC_DAY = 86400;
const RC_STATE: Record<RcState, string> = { trying: "rc_s_trying", waiting_customer: "rc_s_waiting", held: "rc_s_held", won: "rc_s_won", lost: "rc_s_lost", stopped: "rc_s_stopped" };
const RC_REASON: Record<string, string> = { insufficient_funds: "rc_r_money", limit: "rc_r_limit", declined: "rc_r_declined", network: "rc_r_network", unknown: "rc_r_unknown", cancelled: "rc_r_cancelled", needs_yes: "rc_r_yes", expired: "rc_r_expired", way_closed: "rc_r_expired", instruction_ended: "rc_r_ended", stopped_for_safety: "rc_r_safety", disputed: "rc_r_disputed" };
const RC_BY: Record<string, string> = { try_again: "rc_b_again", other_way: "rc_b_other", new_way: "rc_b_new", customer: "rc_b_customer" }, RC_ENDS: Record<RcEnd, string> = { pause: "rc_e_pause", end: "rc_e_end", keep_and_owe: "rc_e_owe" };
const rcEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The sample: nine customers with their invoices, some brought back, one held for the staff to call. `now` is seconds, `unit` one step of money. */
export function rcSample(now: number, unit: number, currency: string): LiveRecovery {
  const E = new LiveRecovery(), at = (d: number): number => now - d * RC_DAY, who = ["Amina", "Ben", "Chloé", "Daniel", "Esther", "Farid", "Grace", "Hugo", "Ines"]; for (const n of who) E.agree(n, `${n}-1`, "a"); E.agree("Chloé", "Chloé-2", "b", { kind: "wallet" });
  const f = (n: string, ref: string, a: number, why: string, d: number): string => E.failed(n, ref, a * unit, currency, why, at(d), { way: `${n}-1`, provider: "a", lastOk: at(d + 30) }), yes = (d: number, k: string, ok: boolean, why: string | null = null): void => { for (const q of E.due(at(d))) if (E.cases.get(q.case)!.ref === k) E.answer(q.id, ok, why, at(d)); else { const c = E.cases.get(q.case)!; c.asked = null; E.requests.delete(q.id); } };
  f("Amina", "INV-1041", 49, "insufficient_funds", 12); yes(8, "INV-1041", true); f("Ben", "INV-1042", 120, "declined", 11); E.paidElsewhere("INV-1042", at(9)); f("Chloé", "INV-1043", 49, "expired", 10); yes(9, "INV-1043", true); f("Daniel", "INV-1050", 780, "expired", 6); f("Esther", "INV-1051", 49, "insufficient_funds", 5); yes(1, "INV-1051", false, "insufficient_funds");
  f("Farid", "INV-1052", 230, "needs_yes", 4); f("Grace", "INV-1053", 49, "network", 0); f("Hugo", "INV-1031", 99, "stopped_for_safety", 14); f("Ines", "INV-1054", 1450, "limit", 1); return E;
}

export class RecoveryView {
  who = "marie"; sampleOn = false; private E = new LiveRecovery(); private shown: "open" | "over" = "open"; private note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private sure = "";
  constructor(private readonly c: RcCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get now(): number { return Date.parse(`${this.c.today}T12:00:00Z`) / 1000; }
  private get role(): string { return RC_STAFF.find(([id]) => id === this.who)![2]; }
  private get leads(): boolean { return this.role !== "support"; }
  private day = (t: number, time = false): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "medium", ...(time ? { timeStyle: "short" as const } : {}), timeZone: "UTC" }).format(t * 1000);
  private pc = (bp: number): string => new Intl.NumberFormat(this.c.lang(), { style: "percent" }).format(bp / 10_000);
  get live(): LiveRecovery { return this.E; }
  loadSample(): void { this.E = rcSample(this.now, this.c.unit(), this.c.currency()); this.sampleOn = true; this.note = null; this.f = {}; }
  reset(): void { this.note = null; this.f = {}; this.sure = ""; this.shown = "open"; }

  private btn(act: string, word: string, cls = "secondary", name = ""): string { return `<button type="button" class="${cls}" data-act="of:rc:${rcEsc(act)}"${name ? ` aria-label="${rcEsc(`${this.t(word)}: ${name}`)}"` : ""}>${rcEsc(this.t(word))}</button>`; }
  private part(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${rcEsc(this.t(title))}</h2>${rule ? `<p class="note">${rcEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private table(head: readonly string[], rows: readonly (readonly string[])[], num: readonly number[] = []): string { const h = head.map((x) => this.t(x)), n = (i: number): string => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${n(i)}>${rcEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${n(i)} data-label="${rcEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }

  draw(): string {
    const e = rcEsc, t = this.t, n = this.note, top = `<h1>${e(t("of_page_iv_failed"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${e(t("rc_sample_on"))}</span></p>` : ""}`; if (!this.E.cases.size) return `${top}<div class="of-empty"><p>${e(t("rc_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    const staff = `<div class="acl-form"><label class="of-field acl-who" for="rcWho"><span>${e(t("acl_working_as"))}</span><select id="rcWho" data-in="of:rc:who">${RC_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${e(`${name} · ${t(`rc_role_${role}`)}`)}</option>`).join("")}</select></label></div>`;
    return `${top}${staff}${n ? noticeHtml(t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: t("rc_fix") }) : ""}${this.E.faults.length ? noticeHtml(t, { level: "warning", text: t("rc_fault") }) : ""}${this.leads ? this.figures() : ""}${this.list()}${this.leads ? this.rules() : ""}`;
  }
  private figures(): string {
    const f = rcFigures([...this.E.cases.values()])[this.c.currency()], t = this.t, row = (a: string, b: string): string => `<div><dt>${rcEsc(t(a))}</dt><dd>${rcEsc(b)}</dd></div>`; if (!f) return this.part("rc_f_won", `<p class="note">${rcEsc(t("rc_few"))}</p>`);
    return this.part("rc_f_won", `<dl class="es-sums">${row("rc_f_won", `${this.c.money(f.won_amount)} · ${f.won}`)}${row("rc_f_rate", `${this.pc(f.rate_bp)} · ${this.pc(f.amount_rate_bp)}`)}${row("rc_f_open", String(f.open))}${row("rc_f_days", String(f.days))}${Object.entries(f.by).map(([k, x]) => row(RC_BY[k] ?? "rc_b_again", String(x))).join("")}</dl>`, "rc_figures_rule");
  }
  private list(): string {
    const e = rcEsc, t = this.t, E = this.E, open = E.callList(), rest = E.open().filter((c) => !open.includes(c)), all = this.shown === "open" ? [...open, ...rest] : [...E.cases.values()].filter((c) => !["trying", "waiting_customer", "held"].includes(c.state)).reverse();
    const next = (c: RcCase): string => c.state === "won" ? t(RC_BY[c.wonBy!] ?? "rc_b_again") : c.next !== null ? t("rc_next", { day: this.day(c.next, true) }) : c.state === "waiting_customer" ? t("rc_call") : c.state === "lost" ? t(RC_ENDS[c.end ?? "pause"]) : "—";
    const acts = (c: RcCase): string => !this.leads || this.shown === "over" ? "" : this.sure === c.id ? `${this.btn(`stop:${c.id}`, "rc_stop", "link", c.ref)} ${this.btn("keep", "rc_keep", "link", c.ref)}` : `${this.btn(`paid:${c.id}`, "rc_paid", "link", c.ref)} ${this.btn(`stop:${c.id}`, "rc_stop", "link", c.ref)}`;
    const chip = (k: "open" | "over", w: string): string => `<button type="button" class="secondary${this.shown === k ? " on" : ""}" aria-pressed="${this.shown === k}" data-act="of:rc:show:${k}">${e(t(w))}</button>`;
    return this.part("of_page_iv_failed", `<div class="kd-pick" role="group" aria-label="${e(t("of_page_iv_failed"))}" data-order="fixed" data-why="steps">${chip("open", "rc_f_open")}${chip("over", "rc_over")}</div>${all.length ? this.table(["rc_c_customer", "rc_c_invoice", "rc_c_amount", "rc_c_reason", "rc_c_state", "rc_c_next", ...(this.leads && this.shown === "open" ? ["of_col_action"] : [])], all.map((c) => [`<strong data-names="off"><bdi>${e(c.customer)}</bdi></strong>`, `<bdi class="rw-code" dir="ltr">${e(c.ref)}</bdi>`, e(this.c.money(c.amount)), e(t(RC_REASON[c.reason] ?? "rc_r_unknown")), e(t(RC_STATE[c.state])), e(next(c)), ...(this.leads && this.shown === "open" ? [acts(c)] : [])]), [2]) : `<p class="note">${e(t("rc_none"))}</p>`}`, "rc_list_rule");
  }
  private rules(): string {
    const e = rcEsc, t = this.t, now = this.E.policies[0] ?? RECOVERY.policy.default, val = (k: string, v: string): string => this.f[k] ?? v, box = (k: string, w: string, v: string, eg: string): string => `<label class="of-field" for="rc-${k}"><span>${e(t(w))}</span><input id="rc-${k}" data-in="of:rc:f:${k}" inputmode="numeric" autocomplete="off" data-draft value="${e(val(k, v))}" placeholder="${e(eg)}"></label>`, at = val("at", now.at_end);
    return this.part("rc_rules", `<div class="acl-form">${box("window", "rc_p_window", String(now.window_days), "21")}${box("grace", "rc_p_grace", String(now.grace_days), "7")}${box("days", "rc_p_days", now.messages_on_days.join(", "), "0, 3, 7, 14")}<label class="of-field" for="rc-at"><span>${e(t("rc_p_end"))}</span><select id="rc-at" data-in="of:rc:f:at">${RECOVERY.policy.at_end.map((x) => `<option value="${x}"${x === at ? " selected" : ""}>${e(t(RC_ENDS[x]))}</option>`).join("")}</select></label></div><div class="acl-acts">${this.btn("save", "rc_save", "primary")}</div>`, "rc_rules_rule");
  }

  act(a: string): boolean {
    if (!a.startsWith("of:rc:")) return false; const [k = "", v = ""] = a.slice(6).split(":"), sure = this.sure; this.note = null; this.sure = ""; const c = this.E.cases.get(v), int = (x: string): number => { const s = asciiDigits(x).trim(); return /^\d{1,3}$/.test(s) ? Number(s) : NaN; };
    if (k === "sample") this.loadSample(); else if (k === "show") this.shown = v === "over" ? "over" : "open"; else if (!this.leads && k !== "keep") this.note = { ok: false, text: this.t("rc_w_role") };
    else if (k === "paid" && c) { this.E.paidElsewhere(c.ref, this.now); this.note = { ok: true, text: this.t("rc_ok_paid", { ref: c.ref }) }; }
    else if (k === "stop" && c) { if (sure !== v) this.sure = v; else { this.E.choose(c.id, c.customer, "stop", this.now); this.note = { ok: true, text: this.t("rc_ok_stop", { ref: c.ref }) }; } }
    else if (k === "save") {
      const now = this.E.policies[0] ?? RECOVERY.policy.default, days = (this.f["days"] ?? now.messages_on_days.join(",")).split(/[,،、;\s]+/).filter(Boolean).map(int), p: RcPolicy = { window_days: int(this.f["window"] ?? String(now.window_days)), grace_days: int(this.f["grace"] ?? String(now.grace_days)), at_end: (this.f["at"] ?? now.at_end) as RcEnd, messages_on_days: days }, bad = this.E.setPolicy(this.role, [p, ...this.E.policies.slice(1)]);
      this.note = bad ? { ok: false, text: this.t(bad === "messages" ? "rc_w_messages" : bad === "grace" ? "rc_w_grace" : "rc_w_window") } : { ok: true, text: this.t("rc_ok_saved") }; if (!bad) this.f = {};
    } return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("of:rc:")) return false; const k = key.slice(6); if (k === "who") { if (RC_STAFF.some(([id]) => id === value)) { this.who = value; this.note = null; } } else if (k.startsWith("f:")) this.f[k.slice(2)] = value; return true; }
}
