/** LynkRewards for the business (SERVICES UPDATE 67.4, build section 7; Business app and browser at /loyalty): the shop's own programme,
 *  points at the till, and the members. The rules are ts/src/rewardslive.ts; a member joins only with their own yes, so members are never
 *  brought in from a list. Words: web/rewards (prefix rw_); acts and typing: of:rw:… */
import { rwOff } from "./rewardoff.js";
import { copyFieldHtml, copyIconHtml } from "./copyfield.js";
import { deliverOutput } from "./outputs.js";
import { qrSvg } from "./qr.js";
import { asciiDigits } from "./codefield.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { RW_TILL_CODE, rwDay, rwEsc, rwJoinAt, rwLang, rwOpen, rwPts, rwSample, rwSay, rwTakes, rwWhy } from "./myrewards.js";
import { REWARDS_MOST } from "./rewards.generated.js";
import { LiveRewards, RW, rwBalance, rwExpiring } from "./rewardslive.js";
import type { RwMember, RwProgramme, RwRes } from "./rewardslive.js";
import { LiveOffers } from "./rewardoffers.js";
import { RP_OUT, RewardsPeople } from "./rewardspeople.js";
import { LiveRewardRun } from "./rewardrun.js";
import { RewardsMore } from "./rewardsmore.js";
import { RewardsSetup } from "./rewardssetup.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface RvCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; money: (minor: number, currency: string) => string; currency: () => string; tier?: () => string; /** The shop's own username, for the address on its poster. */ handle?: () => string; /** Read from right to left. */ rtl?: () => boolean; redraw?: () => void; }
export const RW_PAGES = ["rw_programme", "rw_till", "rw_members", "rw_offers", "rw_results"] as const;
const RV_STAFF = [["marie", "Marie", "owner"], ["jean", "Jean", "manager"], ["tom", "Tom", "cashier"]] as const;
type RvRow = Record<string, string>;

export class RewardsView {
  who = "marie"; sampleOn = false; note: { ok: boolean; text: string } | null = null; private E: LiveRewards | null = null; private X: LiveOffers | null = null; f: Record<string, string> = {}; private g: Record<string, DataGrid> = {}; private shown = ""; private why: Record<string, (string | null)[]> = {}; private filled = false; private no = 0;
  private readonly folk: RewardsPeople; private V: LiveRewardRun | null = null; private readonly more: RewardsMore; private readonly setup: RewardsSetup;
  constructor(private readonly c: RvCtx) { this.more = new RewardsMore(this, () => this.O, () => this.folk.figuresHtml()); this.setup = new RewardsSetup(this); this.folk = new RewardsPeople(this, () => this.U); }
  t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  say = (s: string): string => rwSay(this.c.t, s);
  readonly staff = RV_STAFF; get today(): string { return this.c.today; } lang = (): string => rwLang(this.c.lang());
  get O(): LiveOffers { return (this.X = this.X?.R === this.R ? this.X : new LiveOffers(this.R)); }
  get U(): LiveRewardRun { return (this.V = this.V?.R === this.R && this.V.O === this.O ? this.V : new LiveRewardRun(this.R, this.O)); }
  get R(): LiveRewards { return (this.E ??= new LiveRewards(REWARDS_MOST[this.c.tier?.() ?? "pro"] ?? null)); }
  private get dec(): number { return new Intl.NumberFormat("en", { style: "currency", currency: this.c.currency() }).resolvedOptions().maximumFractionDigits ?? 2; }
  get unit(): number { return this.dec ? 10 ** this.dec : 100; }
  get role(): string { return RV_STAFF.find(([id]) => id === this.who)![2]; }
  get leads(): boolean { return this.role !== "cashier"; }
  day = (d: string): string => rwDay(this.c.lang(), d);
  money = (n: number): string => this.c.money(n, this.c.currency());
  amount(text: string | undefined): number | null { return parseAmount(asciiDigits(text ?? ""), this.dec); }
  int(text: string | undefined): number { return parseAmount(asciiDigits(text ?? ""), 0) ?? NaN; }
  plain(minor: number): string { return this.dec ? (minor / 10 ** this.dec).toFixed(minor % 10 ** this.dec ? this.dec : 0) : String(minor); }
  percent(text: string | undefined): number { return parseAmount(asciiDigits(text ?? ""), 2) ?? NaN; }
  icon = (id: string): string => this.c.icon(id); redraw = (): void => this.c.redraw?.();
  gridHtml(id: string): string { return this.grid(id).html(this.c.t, rwEsc, "of:rw:grid", id === "ol" ? this.folk.why : this.why[id] ?? []); }
  refill(): void { this.filled = false; this.why = {}; }
  long(key: string, word: string, eg: string, most: number, titled = false): string { return `<label class="of-field rw-long" for="rv-${key}">${titled ? "" : `<span>${rwEsc(this.t(word))}</span>`}<textarea id="rv-${key}"${titled ? ` aria-label="${rwEsc(this.t(word))}"` : ""} class="of-note" rows="3" maxlength="${most}" data-in="of:rw:f:${key}" data-draft placeholder="${rwEsc(this.t("rw_eg", { x: this.t(eg) }))}">${rwEsc(this.f[key] ?? "")}</textarea></label>`; }
  reset(): void { this.note = null; this.f = {}; this.g = {}; this.why = {}; this.filled = false; }
  loadSample(): void { const s = rwSample(this.c.today, this.unit)[0]!; this.E = s.R; this.X = s.O ?? null; this.V = s.U ?? null; this.folk.open = ""; this.reset(); this.sampleOn = true; }

  // ---- parts ------------------------------------------------------------------------------------------------------------------------
  btn(act: string, word: string, cls = "secondary", name = ""): string { return `<button class="${cls}" data-act="of:rw:${rwEsc(act)}"${name ? ` aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"` : ""}>${rwEsc(this.t(word))}</button>`; }
  field(key: string, word: string, eg: string, mode = "decimal"): string { const cur = ["every", "total", "month", "year", "backpart", "bill", "s-least", "s-off", "s-most", "s-basket"].includes(key) || key.startsWith("part") ? ` (${this.c.currency()})` : ""; return `<label class="of-field" for="rv-${key}"><span>${rwEsc(this.t(word) + cur)}</span><input id="rv-${key}" data-in="of:rw:f:${key}" inputmode="${mode}" autocomplete="off" data-draft value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(this.t("rw_eg", { x: /^rw_/.test(eg) ? this.t(eg) : eg }))}"></label>`; }
  select(key: string, word: string, opts: readonly (readonly [string, string])[]): string { const v = (this.f[key] = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""); return `<label class="of-field" for="rv-${key}"><span>${rwEsc(this.t(word))}</span><select id="rv-${key}" data-in="of:rw:f:${key}">${opts.map(([a, b]) => `<option value="${rwEsc(a)}"${a === v ? " selected" : ""}>${rwEsc(b)}</option>`).join("")}</select></label>`; }
  table(head: readonly string[], rows: readonly (readonly string[])[], num: readonly number[] = []): string { const h = head.map((x) => this.t(x)), n = (i: number): string => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap${h.length > 2 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length > 2 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${n(i)}>${rwEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${n(i)} data-label="${rwEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  part(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${rwEsc(this.t(title))}</h2>${rule ? `<p class="note">${rwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  said(r: RwRes, word: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(rwWhy(r.why)) }; return r.ok; }
  private top(page: string): string {
    const n = this.note; return `<h1>${rwEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${rwEsc(this.t("rw_sample_on"))}</span></p>` : ""}<div class="acl-form"><label class="of-field acl-who" for="rvWho"><span>${rwEsc(this.t("acl_working_as"))}</span><select id="rvWho" data-in="of:rw:who">${RV_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${rwEsc(`${name} · ${this.t(`rw_role_${role}`)}`)}</option>`).join("")}</select></label></div>${!n ? "" : noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("rw_fix") })}${page === "rw_offers" || page === "rw_results" ? "" : `<p class="note">${rwEsc(this.t(`rw_rule_${page.slice(3)}`))}</p>`}`;
  }
  draw(page: string): string { return page === "rw_programme" ? this.programmePage() : page === "rw_till" ? this.tillPage()  : page === "rw_members" ? this.membersPage() : !this.started ? this.empty(page) : `${this.top(page)}${page === "rw_offers" ? this.more.offersPage() : this.more.resultsPage()}`; }
  private get started(): boolean { return Object.keys(this.R.programme).length > 0; }
  private empty(page: string): string { return `${this.top(page)}<div class="of-empty"><p>${rwEsc(this.t("rw_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`; }

  // ---- the programme ----------------------------------------------------------------------------------------------------------------
  grid(id: string): DataGrid {
    const COLS: Record<string, GridCol[]> = {
      lv: [{ key: "name", label: "rw_f_level", kind: "text", hint: "rw_s_silver" }, { key: "from", label: "rw_f_from", kind: "amount", eg: "100" }, { key: "bonus", label: "rw_f_bonus", kind: "amount", eg: "10" }, { key: "gift", label: "rw_f_lgift", kind: "text", hint: "rw_s_cake" }, { key: "perk", label: "rw_f_perk", kind: "text", hint: "rw_f_perk_eg" }],
      cs: [{ key: "need", label: "rw_f_how_many", kind: "amount", eg: "3" }, { key: "points", label: "rw_col_points", kind: "amount", eg: "10" }, { key: "reward", label: "rw_f_reward", kind: "text", hint: "rw_s_coffee" }],
      ol: [{ key: "card", label: "rw_ol_card", kind: "text", eg: "A-1204" }, { key: "points", label: "rw_col_points", kind: "amount", eg: "120" }],
      ow: [{ key: "name", label: "rw_e_goods", kind: "text", hint: "rw_s_coffee" }, { key: "give", label: "rw_e_each", kind: "amount", eg: "5" }],
      st: [{ key: "reward", label: "rw_f_reward", kind: "text", hint: "rw_s_coffee" }, { key: "need", label: "rw_f_need", kind: "amount", eg: "10" }, { key: "least", label: "rw_f_least", kind: "amount", eg: this.plain(3 * this.unit) }],
      re: [{ key: "name", label: "rw_f_reward", kind: "text", hint: "rw_s_cake" }, { key: "cost", label: "rw_f_cost", kind: "amount", eg: "200" }] };
    return (this.g[id] ??= new DataGrid(id, COLS[id]!, 1));
  }
  /** What is saved now, in the boxes, once. A sample's own words are shown in the reader's language and kept as they were unless changed. */
  private fill(): void {
    if (this.filled) return; this.filled = true; const p = this.R.programme, pc = (bp: number): string => String(bp / 100), put = (id: string, rows: RvRow[]): void => { const g = this.grid(id); if (rows.length) g.rows = rows; else g.reset(1); };
    this.f = { ...this.f, every: p.points ? this.plain(p.points.every) : "", give: p.points ? String(p.points.give) : "", months: String(p.points?.months ?? "none"), back: p.cashback_bp ? pc(p.cashback_bp) : "", gift: p.birthday_reward ? this.say(p.birthday_reward) : "", month: p.club?.month ? this.plain(p.club.month) : "", year: p.club?.year ? this.plain(p.club.year) : "" };
    put("lv", (p.levels ?? []).map((x) => ({ name: this.say(x.name), from: String(x.from), bonus: pc(x.bonus_bp), gift: x.gift ? this.say(x.gift) : "", perk: x.perk ? this.say(x.perk) : "" }))); put("st", (p.stamps ?? []).map((x) => ({ reward: this.say(x.reward), need: String(x.need), least: this.plain(x.least), id: x.id }))); put("re", (p.rewards ?? []).map((x) => ({ name: this.say(x.name), cost: String(x.cost), id: x.id })));
  }
  private programmePage(): string {
    this.fill(); const grid = (id: string): string => this.grid(id).html(this.c.t, rwEsc, "of:rw:grid", this.why[id] ?? []);
    if (!this.leads) return `${this.top("rw_programme")}<p>${rwEsc(this.t("rw_why_role"))}</p>`;
    const now = this.started ? "" : `${this.setup.starters()}<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`;
    return `${this.top("rw_programme")}${now}${this.part("rw_points", `<div class="acl-form">${this.field("every", "rw_f_every", this.plain(this.unit))}${this.field("give", "rw_f_give", "1", "numeric")}${this.select("months", "rw_f_months", [["none", this.t("rw_never")], ...RW.points.expire_months.map((n): [string, string] => [String(n), this.t("rw_months_n", { n })])])}</div>`, "rw_points_rule")}
      ${this.part("rw_levels", grid("lv"), "rw_levels_rule")}${this.part("rw_stamps", grid("st"), "rw_stamps_rule")}${this.part("rw_rewards", grid("re"), "rw_rewards_rule")}
      ${this.part("rw_more", `<div class="acl-form">${this.field("back", "rw_f_back", "1")}${this.field("gift", "rw_f_gift", "rw_s_cake", "text")}${this.field("month", "rw_f_month_price", this.plain(5 * this.unit))}${this.field("year", "rw_f_year_price", this.plain(50 * this.unit))}</div>`, "rw_more_rule")}<div class="acl-acts">${this.btn("save", "rw_save_programme", "primary")}</div>${this.setup.html()}`;
  }
  /** Every row that is wrong keeps its reason beside it; nothing is saved until the whole programme is right. */
  private save(): void {
    if (!this.leads) { this.said({ ok: false, why: "role" }, ""); return; }
    const old = this.R.programme, f = (k: string): string => (this.f[k] ?? "").trim(), keep = (text: string, was: readonly string[]): string => was.find((x) => this.say(x) === text) ?? text, slug = (used: string[], n: string): string => { let i = 1; while (used.includes(`${n}${i}`)) i += 1; used.push(`${n}${i}`); return `${n}${i}`; };
    const rows = <T>(id: string, make: (r: RvRow) => T | string): T[] => { const out: T[] = [], why: (string | null)[] = [], g = this.grid(id); const all = g.filled(); for (const r of all) { const x = make(r); why.push(typeof x === "string" ? this.t(x) : null); if (typeof x !== "string") out.push(x); } if (all.length) g.rows = all; else g.reset(1); this.why[id] = why; return out; };
    const bad = (s: string): string => `rw_why_${s}`, bp = (x: string | undefined): number => { const t = (x ?? "").trim(); return t ? parseAmount(asciiDigits(t), 2) ?? NaN : 0; }, [lo, hi] = RW.stamps.need;
    const levels = rows("lv", (r) => { const from = this.int(r["from"]), b = bp(r["bonus"]), name = (r["name"] ?? "").trim(); return !name ? bad("empty") : !(from > 0) ? bad("number") : !(b >= 0 && b <= RW.levels.most_bonus_bp) ? bad("percent") : { name: keep(name, (old.levels ?? []).map((x) => x.name)), from, bonus_bp: b, ...((r["gift"] ?? "").trim() ? { gift: keep(r["gift"]!.trim(), (old.levels ?? []).map((x) => x.gift ?? "")) } : {}), ...((r["perk"] ?? "").trim() ? { perk: keep(r["perk"]!.trim(), (old.levels ?? []).map((x) => x.perk ?? "")) } : {}) }; }).sort((a, b) => a.from - b.from);
    const ids = [...(old.stamps ?? []), ...(old.rewards ?? [])].map((x) => x.id), stamps = rows("st", (r) => { const need = this.int(r["need"]), least = (r["least"] ?? "").trim() ? this.amount(r["least"]) : 0, reward = (r["reward"] ?? "").trim(); return !reward ? bad("empty") : !(need >= lo && need <= hi) ? bad("need") : least === null || least < 0 ? bad("amount") : { id: r["id"] ?? slug(ids, "s"), need, least, reward: keep(reward, (old.stamps ?? []).map((x) => x.reward)) }; });
    const rewards = rows("re", (r) => { const cost = this.int(r["cost"]), name = (r["name"] ?? "").trim(); return !name ? bad("empty") : !(cost > 0) ? bad("number") : { ...((old.rewards ?? []).find((x) => x.id === r["id"]) ?? {}), id: r["id"] ?? slug(ids, "r"), name: keep(name, (old.rewards ?? []).map((x) => x.name)), cost }; }); const wrong = Object.values(this.why).flat().filter(Boolean).length;
    if (wrong) { this.note = { ok: false, text: this.t("crl_rows_to_fix", { n: wrong }) }; return; }
    const { points: _p, levels: _l, stamps: _s, rewards: _r, cashback_bp: _b, birthday_reward: _g, club: _c, ...plus } = old;
    const p: RwProgramme = { ...plus, ...(levels.length ? { levels } : {}), ...(stamps.length ? { stamps } : {}), ...(rewards.length ? { rewards } : {}) }, months = f("months"), back = bp(this.f["back"]), club: { month?: number; year?: number } = {};
    if (f("every") || f("give")) { const every = this.amount(f("every")), give = this.int(f("give")); if (!every || !(give > 0 || (give === 0 && (old.visit || old.own)))) { this.said({ ok: false, why: "points" }, ""); return; } p.points = { every, give, months: months === "none" ? null : Number(months), ...(old.points?.stay && months !== "none" ? { stay: true } : {}) }; }
    if (!(back >= 0)) { this.said({ ok: false, why: "cashback" }, ""); return; } if (back) p.cashback_bp = back; if (f("gift")) p.birthday_reward = keep(f("gift"), old.birthday_reward ? [old.birthday_reward] : []);
    for (const k of ["month", "year"] as const) if (f(k)) { const n = this.amount(f(k)); if (!n || n < 0) { this.said({ ok: false, why: "amount" }, ""); return; } club[k] = n; } if (club.month || club.year) p.club = club;
    if (!Object.keys(p).length) { this.said({ ok: false, why: "nothing" }, ""); return; } if ((levels.length || rewards.length) && !p.points) { this.said({ ok: false, why: "points_first" }, ""); return; }
    if (this.said(this.R.setProgramme(this.role, p), "rw_saved")) { this.why = {}; this.filled = false; }
  }

  // ---- at the till ------------------------------------------------------------------------------------------------------------------
  people(): [string, string][] { return [...this.R.members.values()].map((m): [string, string] => [m.person, `${m.name} · ${m.id}`]).sort((a, b) => a[1].localeCompare(b[1], "en")); }
  private tillPage(): string {
    const R = this.R; if (!this.started) return this.empty("rw_till"); const ps = this.people(), join = this.joinPart(); if (!ps.length) return `${this.top("rw_till")}<p class="note">${rwEsc(this.t("rw_no_members"))}</p>${join}`;
    const pick = this.select("who", "rw_f_who", ps), m = R.of(this.f["who"]!)!, d = this.c.today, have = R.balance(m.person, d), lv = R.programme.levels ?? [], vs = R.mine(m.person, d), can = (R.programme.rewards ?? []).filter((r) => r.cost <= have && rwOpen(r, d)), st = (R.programme.stamps ?? []).map((c) => this.t("rw_stamps_of", { n: m.stamps[c.id] ?? 0, all: c.need, reward: this.say(c.reward) }));
    const sales = [...R.sales].filter(([, v]) => v.member === m.id).slice(-8).reverse().map(([k, v]) => [`<bdi>${rwEsc(k)}</bdi>`, rwEsc(this.day(v.day)), rwEsc(this.money(v.total)), String(v.points), v.back >= v.total ? rwEsc(this.t("rw_refunded")) : this.btn(`refund:${k}`, "rw_refund", "link", k)]);
    return `${this.top("rw_till")}<div class="acl-form">${pick}${this.field("find", "rw_tl_find", "M0002", "text")}${this.field("vcode", "rw_tl_code", "ABCD-EFGH-JKMN", "text")}</div><div class="acl-acts">${this.btn("find", "rw_tl_open")}</div>${this.coded()}<section class="of-form"><h2 data-names="off"><bdi>${rwEsc(m.name)}</bdi></h2><p><strong>${rwEsc(rwPts(this.t, R.programme, have))}</strong>${R.closed(d) ? ` · ${rwEsc(R.pausedOn ? this.t("rw_z_on") : this.t("rw_starts", { day: this.day(R.programme.start!) }))}` : ""}${R.levelOf(m, d) >= 0 ? ` · ${rwEsc(this.say(lv[R.levelOf(m, d)]!.name))}` : ""}</p>${m.out ? `<p class="note">${rwEsc(`${this.t("rw_pp_out")}: ${this.t(RP_OUT[m.out.kind]!)}`)}</p>` : ""}${st.map((x) => `<p class="note">${rwEsc(x)}</p>`).join("")}</section>
      ${this.part("rw_sale", `<div class="acl-form">${this.field("total", "rw_f_total", this.plain(25 * this.unit))}${this.field("ref", "rw_f_ref", "R-1204", "text")}${this.O.placeList().length > 1 ? this.select("place", "rw_br_name", this.O.placeList().map((x) => [x, this.say(x)])) : ""}${Object.keys(R.programme.own ?? {}).map((k, i) => this.goods(`piece${i}`, "rw_f_how_many", k, "2")).join("")}${(R.programme.none ?? []).map((k, i) => this.goods(`part${i}`, "rw_f_total", k, this.plain(5 * this.unit))).join("")}</div><div class="acl-acts">${this.btn("sale", "rw_sale_do", "primary")}</div>`, "rw_sale_rule")}
      ${vs.length ? this.part("rw_vouchers", `${this.table(["rw_f_reward", "rw_until_col", "of_col_action"], vs.map((v) => [`<strong>${rwEsc(this.say(v.what))}</strong>${rwTakes(this.t, this.money, this.lang(), v).map((x) => ` <span class="note">${rwEsc(x)}</span>`).join("")} <bdi class="rw-code">${rwEsc(v.id)}</bdi>${copyIconHtml(this.t, { name: this.say(v.what), value: v.id })}`, rwEsc(this.day(v.until)), this.btn(`use:${v.id}`, "rw_use", "link", `${this.say(v.what)} ${v.id}`)]))}${vs.some((v) => v.kind || v.basket) ? `<div class="acl-form">${this.field("bill", "rw_l_bill", this.plain(25 * this.unit))}</div>` : ""}`, "rw_use_rule") : ""}
      ${can.length ? this.part("rw_can", this.table(["rw_f_reward", "rw_f_cost", "of_col_action"], can.map((r) => [rwEsc(this.say(r.name)), String(r.cost), this.btn(`redeem:${r.id}`, "rw_get", "link", this.say(r.name))]), [1])) : ""}
      ${sales.length ? this.part("rw_sales", `${this.table(["rw_f_ref", "of_col_date", "of_col_amount", "rw_col_points", "of_col_action"], sales, [2, 3])}<div class="acl-form">${this.field("backpart", "rw_f_backpart", this.plain(5 * this.unit))}</div>`, "rw_refund_rule") : ""}${this.folk.oldHtml()}${join}`;
  }
  /** A voucher shown by its code, whoever it belongs to. */
  private coded(): string {
    const v = this.shown ? this.R.vouchers.get(this.shown) : undefined; if (!v || v.used) return "";
    return `<section class="of-form"><h2>${rwEsc(this.say(v.what))}</h2><p class="note">${rwEsc([...rwTakes(this.t, this.money, this.lang(), v), this.t("rw_until", { day: this.day(v.until) }), ...(v.how ? [this.say(v.how)] : [])].join(" · "))}</p>${v.kind || v.basket ? `<div class="acl-form">${this.field("bill", "rw_l_bill", this.plain(25 * this.unit))}</div>` : ""}<div class="acl-acts">${this.btn(`use:${v.id}`, "rw_use", "primary", this.say(v.what))}</div></section>`;
  }
  /** Joining without asking anybody: a poster to print and a link to send; each person says yes in their own account. */
  private poster(): string {
    const at = rwJoinAt(RW.join.letters, this.c.handle?.() ?? "cafe"); return this.part("rw_po_h", `<div class="ol-qr">${qrSvg(at, this.t("rw_po_scan"), rwEsc)}</div>${copyFieldHtml(this.t, { name: this.t("rw_po_h"), value: at })}<div class="acl-acts">${this.btn("poster", "rw_po_print", "primary")}</div>`, "rw_po_how");
  }
  private printPoster(): void {
    const at = rwJoinAt(RW.join.letters, this.c.handle?.() ?? "cafe"), p = this.R.programme, lines = [...(p.hello ? [`${this.t("rw_e_hello")}: ${p.hello.points ? rwPts(this.t, p, p.hello.points) : this.say(p.hello.reward!)}`] : []), ...(p.rewards ?? []).slice(0, 4).map((r) => `${this.say(r.name)} · ${rwPts(this.t, p, r.cost)}`)];
    deliverOutput({ title: this.t("rw_po_title"), about: lines, sections: [], lang: this.lang(), dir: this.c.rtl?.() ? "rtl" : "ltr", file: this.t("rw_po_h"), code: { svg: qrSvg(at, this.t("rw_po_scan"), rwEsc), label: this.t("rw_po_scan"), address: at.replace("https://", "") } }, "print");
  }
  private goods(key: string, word: string, goods: string, eg: string): string { return this.field(key, word, eg, key.startsWith("part") ? "decimal" : "numeric").replace(rwEsc(this.t(word)), rwEsc(`${this.t(word)}: ${this.say(goods)}`)); }
  private joinPart(): string { return this.part("rw_join", `<div class="acl-form">${this.field("name", "crl_f_name", "Grace", "text")}${this.select("yes", "rw_f_yes", [["no", this.t("rw_not_yet")], ["yes", this.t("rw_said_yes")]])}</div><div class="acl-acts">${this.btn("join", "rw_join", "primary")}</div>`, "rw_join_rule"); }

  // ---- members ----------------------------------------------------------------------------------------------------------------------
  private membersPage(): string {
    const R = this.R; if (!this.started) return this.empty("rw_members"); const d = this.c.today, all = [...R.members.values()], sum = (g: (m: RwMember) => number): number => all.reduce((n, m) => n + g(m), 0), soon = sum((m) => Object.values(rwExpiring(m.lots, d)).reduce((a, b) => a + b, 0)), checks = R.checks.filter((c) => !c.settled);
    if (this.folk.open && this.leads) { const page = this.folk.pageHtml(); if (page) return `${this.top("rw_members")}${page}`; }
    return `${this.top("rw_members")}${this.folk.listHtml()}
      ${this.leads ? this.poster() + this.folk.sidesHtml() : ""}
      ${this.leads && checks.length ? this.part("rw_checks", this.table(["crl_f_name", "acl_f_reason", "rw_f_ref", "of_col_action"], checks.map((c) => [`<bdi>${rwEsc(R.members.get(c.member)?.name ?? "—")}</bdi>`, rwEsc(this.t(`rw_check_${c.why}`, { n: c.why === "many_friends" ? RW.referral.most_a_month : RW.watch.sales_a_day })), `<bdi>${rwEsc(c.sale)}</bdi>`, this.btn(`fine:${R.checks.indexOf(c)}`, "rw_fine", "link", c.sale)])), "rw_checks_rule") : ""}
      ${this.leads ? this.part("rw_figures", all.length < 5 ? `<p class="note">${rwEsc(this.t("rw_few_members"))}</p>` : `<ul class="rows"><li>${rwEsc(this.t("rw_fig_members", { n: all.length }))}</li><li>${rwEsc(this.t("rw_fig_points", { n: sum((m) => rwBalance(m.lots, d)) }))}</li><li>${rwEsc(this.t("rw_fig_soon", { n: soon, days: RW.points.tell_days }))}</li><li>${rwEsc(this.t("rw_fig_vouchers", { n: [...R.vouchers.values()].filter((v) => !v.used && v.until >= d).length }))}</li></ul>`) : ""}${this.joinPart()}`;
  }

  // ---- presses and typing -----------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:rw:")) return false; const [k = "", ...rest] = a.slice(6).split(":"), v = rest.join(":"), R = this.R, d = this.c.today, who = this.f["who"] ?? ""; if (k === "grid") { for (const g of Object.values(this.g)) g.act(v); return true; } this.note = null; if (k === "m") { this.more.act(v); return true; } if (k === "s") { this.setup.act(v); return true; } if (k === "p") { this.folk.act(v); return true; }
    switch (k) {
      case "find": {
        const text = (this.f["find"] ?? "").trim().toUpperCase().replace(RW_TILL_CODE, ""), code = (this.f["vcode"] ?? "").trim(), m = text ? R.members.get(text) : undefined, x = code ? R.byCode(code) : undefined; this.shown = "";
        if ((text && !m) || (code && (!x || x.used)) || (!text && !code)) { this.said({ ok: false, why: text || code ? "code" : "empty" }, ""); break; } if (m) this.f["who"] = m.person; if (x) this.shown = x.id; delete this.f["find"]; delete this.f["vcode"]; break;
      }
      case "poster": this.printPoster(); break;
      case "sample": this.loadSample(); break; case "save": this.save(); break;
      case "join": { const n = (this.f["name"] ?? "").trim(); if (!n) { this.said({ ok: false, why: "empty" }, ""); break; } const r = R.join(`p${R.members.size + 1}-${n}`, n, this.f["yes"] === "yes", d); if (this.said(r, "rw_joined", { name: n, id: r.id ?? "" })) { this.f["who"] = R.members.get(r.id!)!.person; delete this.f["name"]; delete this.f["yes"]; } break; }
      case "sale": {
        const n = this.amount(this.f["total"]); let ref = (this.f["ref"] ?? "").trim(); if (!n || n < 0) { this.said({ ok: false, why: "amount" }, ""); break; } if (!ref) do ref = `T-${String(++this.no).padStart(4, "0")}`; while (R.sales.has(ref)); if (R.sales.has(ref)) { this.said({ ok: false, why: "twice" }, ""); break; }
        const items: Record<string, number> = {}, parts: Record<string, number> = {}, bad = [...Object.keys(R.programme.own ?? {}).map((g, i): boolean => { const t = (this.f[`piece${i}`] ?? "").trim(), q = t ? this.int(t) : 0; if (q) items[g] = q; return !(q >= 0); }), ...(R.programme.none ?? []).map((g, i): boolean => { const t = (this.f[`part${i}`] ?? "").trim(), q = t ? this.amount(t) : 0; if (q) parts[g] = q; return q === null || q < 0 || q > n; })].some(Boolean);
        if (bad) { this.said({ ok: false, why: "number" }, ""); break; } const g = this.O.sale(ref, who, n, d, { hour: new Date().getHours(), items, parts, ...(this.O.placeList().length > 1 && this.f["place"] ? { place: this.f["place"] } : {}) }); if (!g) break; for (const x of Object.keys(this.f)) if (x === "total" || x === "ref" || /^(piece|part)\d+$/.test(x)) delete this.f[x];
        this.note = { ok: true, text: [this.t("rw_sold", { n: g.points }), g.offer ? this.t("rw_offer_used", { name: this.say(g.offer) }) : "", ...g.vouchers.map((x) => { const v = R.vouchers.get(x)!; return this.t(v.source === "stamps" ? "rw_full" : "rw_new_voucher", { reward: this.say(v.what) }); }), g.store_credit ? this.t("rw_credit", { money: this.money(g.store_credit) }) : ""].filter(Boolean).join(" ") }; break;
      }
      case "refund": { const s = R.sales.get(v), part = (this.f["backpart"] ?? "").trim(), n = !s ? null : part ? this.amount(part) : s.total - s.back; if (!s || !n || n < 0 || n > s.total - s.back) { this.said({ ok: false, why: "back" }, ""); break; } this.note = { ok: true, text: this.t("rw_took_back", { n: this.O.refund(v, n, d), sale: v }) }; delete this.f["backpart"]; break; }
      case "redeem": this.said(this.O.redeem(who, v, d), "rw_got"); break; case "use": {
        const x = R.vouchers.get(v), bill = (this.f["bill"] ?? "").trim() ? this.amount(this.f["bill"]) : null, off: { off?: number; why?: string } = x && (x.kind || x.basket) ? (bill ? rwOff(x, bill) : { why: "bill" }) : {}; if (off.why) { this.said({ ok: false, why: off.why }, ""); break; }
        const r = R.use(v, `till-${++this.no}`, d, bill); if (this.said(r === "used" ? { ok: true } : { ok: false, why: r === "basket" ? "basket" : "voucher" }, off.off ? "rw_take_off" : "rw_used", { money: this.money(off.off ?? 0) })) delete this.f["bill"]; break;
      }
      case "fine": { const c = R.checks[Number(v)]; if (!this.leads) this.said({ ok: false, why: "role" }, ""); else if (c) { c.settled = true; this.note = { ok: true, text: this.t("rw_saved") }; } break; }
    }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:rw:")) return false; const k = key.slice(6);
    if (k === "who") { if (RV_STAFF.some(([id]) => id === value)) { this.who = value; this.note = null; } } else if (k.startsWith("f:")) this.f[k.slice(2)] = value; else if (k.startsWith("grid:")) for (const g of Object.values(this.g)) if (g.input(k.slice(5), value)) break;
    return true;
  }
}
