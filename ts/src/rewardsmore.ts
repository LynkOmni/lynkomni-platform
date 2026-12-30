/** LynkRewards for the shop that wants more (section 14; Business app and browser at /loyalty): bonus offers, challenges, bringing friends,
 *  points for other things, limits on rewards, what points cost, trying a change first, whether an offer works, staff who put something
 *  right, and causes. The rules are ts/src/rewardoffers.ts. Words: web/rewards (prefix rw_); acts and typing: of:rw:m:… */
import type { DataGrid } from "./datagrid.js";
import { rwEsc } from "./myrewards.js";
import { dayNumber } from "./books.js";
import { RW, rwAddDays } from "./rewardslive.js";
import type { RwProgramme, RwRes } from "./rewardslive.js";
import { LiveOffers, roWorth } from "./rewardoffers.js";
import type { RoChallenge, RoKind, RoOffer } from "./rewardoffers.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** What this part needs of the LynkRewards desk (ts/src/rewardsview.ts). */
export interface RmHost {
  t: Tf; say: (s: string) => string; grid: (id: string) => DataGrid; gridHtml: (id: string) => string; day: (d: string) => string; money: (n: number) => string; amount: (x: string | undefined) => number | null; int: (x: string | undefined) => number; plain: (n: number) => string; readonly unit: number; readonly today: string; lang: () => string;
  f: Record<string, string>; who: string; readonly role: string; readonly leads: boolean; readonly staff: readonly (readonly [string, string, string])[]; note: { ok: boolean; text: string } | null;
  btn: (act: string, word: string, cls?: string, name?: string) => string; field: (key: string, word: string, eg: string, mode?: string) => string; select: (key: string, word: string, opts: readonly (readonly [string, string])[]) => string;
  table: (head: readonly string[], rows: readonly (readonly string[])[], num?: readonly number[]) => string; part: (title: string, body: string, rule?: string) => string; said: (r: RwRes, word: string, v?: Record<string, string | number>) => boolean; people: () => [string, string][];
}
const RM_KINDS: Record<RoKind, string> = { times: "rw_o_times", extra: "rw_o_extra", voucher: "rw_f_reward" };
const RM_GOALS: Record<RoChallenge["kind"], string> = { sales: "rw_c_sales", spend: "rw_c_spend", items: "rw_c_items", places: "rw_c_places", weeks: "rw_c_weeks" };
const RM_ACTS: Record<string, string> = { review: "rw_d_review", survey: "rw_d_survey", visit: "rw_d_visit", profile: "rw_d_profile", event: "rw_d_event" };
const RM_CARE: Record<string, string> = { missing_points: "rw_r_missing", wrong_amount: "rw_r_amount", goodwill: "rw_r_goodwill", complaint: "rw_r_complaint", mistake: "rw_r_mistake" };

const RM_READY: Record<string, string> = { quiet: "rw_of_quiet", holiday: "rw_of_holiday", thing: "rw_of_thing", group: "rw_of_group" };
const RM_WHY: Record<string, string> = { kind: "empty", need: "number", each: "number", value: "number" };

export class RewardsMore {
  private tried: ReturnType<LiveOffers["trial"]> = null; /** The offer or challenge being changed. */ private changing = "";
  constructor(private readonly h: RmHost, private readonly O: () => LiveOffers, private readonly figures: () => string) {}
  private pc = (bp: number): string => new Intl.NumberFormat(this.h.lang(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10_000);
  private words = (x: string | undefined): string[] => (x ?? "").split(/[,،、;]/).map((s) => s.trim()).filter(Boolean);
  private weekday = (i: number): string => new Intl.DateTimeFormat(this.h.lang(), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)));
  private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private form(...x: string[]): string { return `<div class="acl-form">${x.join("")}</div>`; }
  private said(r: RwRes, word: string): boolean { return this.h.said(r.ok ? r : { ...r, why: RM_WHY[r.why ?? ""] ?? r.why! }, word); }
  private none(word: string): string { return `<p class="note">${rwEsc(this.h.t(word))}</p>`; }
  private dates(key: string): string { return this.h.field(`${key}from`, "rw_f_starts", this.h.today, "text") + this.h.field(`${key}to`, "rw_f_ends", this.h.today, "text"); }

  gives(o: RoOffer): string { const { t, say } = this.h; return o.kind === "times" ? t("rw_o_times_n", { n: o.value! }) : o.kind === "extra" ? t("rw_o_extra_n", { n: o.value! }) : say(o.reward!); }
  private goal(c: RoChallenge): string { return `${this.h.t(RM_GOALS[c.kind])}: ${c.kind === "spend" ? this.h.money(c.need) : c.need}`; }

  offersPage(): string {
    const h = this.h, O = this.O(), e = rwEsc, t = h.t, d = h.today; if (!h.leads) return `<p>${e(t("rw_why_role"))}</p>`;
    const span = (x: { from: string; to: string }): string => e(new Intl.DateTimeFormat(h.lang(), { dateStyle: "medium", timeZone: "UTC" }).formatRange(new Date(`${x.from}T12:00:00Z`), new Date(`${x.to}T12:00:00Z`))), levels = O.R.programme.levels ?? [];
    const offers = [...O.offers.values()].map((o) => [`<strong>${e(h.say(o.name))}</strong>`, e([this.gives(o), ...(o.hours ? [`${o.hours[0]}:00–${o.hours[1]}:00`] : []), ...(o.places ?? []).map(h.say)].join(" · ")), span(o), e(o.pot && o.kind !== "voucher" ? t("rw_of_all", { n: O.given.get(o.id) ?? 0, all: o.pot }) : String(O.given.get(o.id) ?? 0)), `${o.ended || o.to < d ? `<span>${e(t("rw_over"))}</span> ` : `${O.given.get(o.id) ? "" : h.btn(`m:edit:${o.id}`, "rw_of_change", "link", h.say(o.name))}${h.btn(`m:end:${o.id}`, "rw_end", "link", h.say(o.name))}`}${h.btn(`m:copy:${o.id}`, "rw_of_copy", "link", h.say(o.name))}`]);
    const goals = [...O.challenges.values()].map((c) => [`<strong>${e(h.say(c.name))}</strong>`, e([...(c.steps ?? []).map((x) => t("rw_ch_step", { n: c.kind === "spend" ? h.money(x.need) : x.need, what: x.points ? t("rw_points_n", { n: x.points }) : h.say(x.reward!) })), this.goal(c), ...(c.monthly ? [t("rw_ch_month")] : [])].join(" · ")), span(c), e(c.points ? t("rw_points_n", { n: c.points }) : h.say(c.reward!)), String(O.joined.get(c.id)?.size ?? 0)]);
    const stock = (O.R.programme.rewards ?? []).map((r) => { const q = O.stock.get(r.id); return [e(h.say(r.name)), e(q?.left === null || !q ? t("rw_no_limit") : String(q.left)), e(q?.each === null || !q ? t("rw_no_limit") : String(q.each)), e(q?.level === null || !q ? t("rw_all_members") : h.say(levels[q.level]?.name ?? ""))]; });
    const any: [string, string] = ["", t("rw_all_members")], lv = levels.map((l, i): [string, string] => [String(i), h.say(l.name)]);
    return `${h.part("rw_offers", `${offers.length ? h.table(["crl_f_name", "rw_col_gives", "rw_col_days", "rw_col_given", "of_col_action"], offers) : ""}
      ${this.form(h.select("m-oready", "rw_of_ready", Object.keys(RM_READY).map((k) => [k, t(RM_READY[k]!)])))}${this.acts(h.btn("m:ready", "rw_of_fill"))}${this.changing.startsWith("o") ? `<p><strong>${e(`${t("rw_of_change")}: ${h.say(O.offers.get(this.changing)?.name ?? "")}`)}</strong></p>` : ""}${this.form(h.field("m-oname", "crl_f_name", "rw_s_tuesday", "text"), h.select("m-okind", "rw_col_gives", (Object.keys(RM_KINDS) as RoKind[]).map((k) => [k, t(RM_KINDS[k])])), h.f["m-okind"] === "voucher" ? h.field("m-oreward", "rw_f_reward", "rw_s_coffee", "text") : h.field("m-ovalue", h.f["m-okind"] === "extra" ? "rw_o_extra" : "rw_o_times", h.f["m-okind"] === "extra" ? "25" : "2", "numeric"), this.dates("m-o"), h.select("m-oweek", "rw_f_weekday", [["", t("rw_every_day")], ...[0, 1, 2, 3, 4, 5, 6].map((i): [string, string] => [String(i), this.weekday(i)])]), h.field("m-ohfrom", "rw_of_hfrom", "14", "numeric"), h.field("m-ohto", "rw_of_hto", "16", "numeric"), h.field("m-oplaces", "rw_of_places", "rw_s_main", "text"), h.field("m-oleast", "rw_f_least", h.plain(5 * h.unit)), h.field("m-oitems", "rw_f_goods", "rw_s_kettle", "text"), h.select("m-olevel", "rw_f_for", [any, ["first", t("rw_first_buy")], ...lv]), h.f["m-okind"] === "voucher" ? "" : h.field("m-opot", "rw_f_pot", "5000", "numeric"), h.field("m-oeach", "rw_f_each", "3", "numeric"), h.field("m-ohold", "rw_f_hold", "10"))}${this.acts(h.btn("m:offer", this.changing.startsWith("o") ? "rw_save" : "rw_add", "primary", t("rw_offers")), this.changing.startsWith("o") ? h.btn("m:stop", "rw_family_no") : "")}`, "rw_offers_rule")}
      ${h.part("rw_challenges", `${goals.length ? h.table(["crl_f_name", "rw_col_goal", "rw_col_days", "rw_f_reward", "rw_col_joined"], goals, [4]) : ""}
      ${this.form(h.field("m-cname", "crl_f_name", "rw_s_five", "text"), h.select("m-ckind", "rw_col_goal", (Object.keys(RM_GOALS) as RoChallenge["kind"][]).map((k) => [k, t(RM_GOALS[k])])), h.field("m-cneed", h.f["m-ckind"] === "spend" ? "rw_f_total" : "rw_f_how_many", h.f["m-ckind"] === "spend" ? h.plain(100 * h.unit) : "5", "decimal"), h.f["m-ckind"] === "items" ? h.field("m-citems", "rw_f_goods", "rw_s_kettle", "text") : "", this.dates("m-c"), h.field("m-cpoints", "rw_col_points", "50", "numeric"), h.field("m-creward", "rw_f_reward", "rw_s_coffee", "text"), h.f["m-ckind"] === "weeks" ? "" : h.select("m-cmonth", "rw_ch_how", [["", t("rw_ch_once")], ["1", t("rw_ch_month")]]))}<h3>${e(t("rw_ch_steps"))}</h3>${h.gridHtml("cs")}${this.acts(h.btn("m:challenge", "rw_add", "primary", t("rw_challenges")))}`, "rw_challenges_rule")}
      ${h.part("rw_friends", `<p class="note">${e(t("rw_friends_wait", { n: RW.referral.wait_days }))}</p>${O.referral ? `<ul class="rows"><li>${e(`${t("rw_f_mine")}: ${O.referral.mine}`)}</li><li>${e(`${t("rw_f_friend")}: ${O.referral.present ? h.say(O.referral.present) : O.referral.friend}`)}</li></ul>` : ""}${this.form(h.field("m-rmine", "rw_f_mine", "50", "numeric"), h.field("m-rfriend", "rw_f_friend", "25", "numeric"), h.field("m-rpresent", "rw_fr_present", "rw_s_coffee", "text"), h.field("m-rleast", "rw_f_least", h.plain(5 * h.unit)))}${this.acts(h.btn("m:friends", "rw_save", "primary"))}`)}
      ${h.part("rw_other", `${this.form(...RW.actions.kinds.map((k) => h.field(`m-a${k}`, RM_ACTS[k]!, "10", "numeric")))}${this.acts(h.btn("m:actions", "rw_save", "primary"))}`, "rw_other_rule")}
      ${stock.length ? h.part("rw_limits", `${h.table(["rw_f_reward", "rw_f_left", "rw_f_each", "rw_f_for"], stock)}${this.form(h.select("m-sid", "rw_f_reward", O.R.programme.rewards!.map((r) => [r.id, h.say(r.name)])), h.field("m-sleft", "rw_f_left", "20", "numeric"), h.field("m-seach", "rw_f_each", "1", "numeric"), h.select("m-slevel", "rw_f_for", [any, ...lv]))}${this.acts(h.btn("m:stock", "rw_save", "primary"))}`) : ""}`;
  }

  resultsPage(): string {
    const h = this.h, O = this.O(), e = rwEsc, t = h.t, d = h.today, name = (id: string): string => { const m = O.R.members.get(id); return m ? `<bdi data-names="off">${e(m.name)}</bdi>` : "—"; };
    const care = h.part("rw_care", `${O.careLog.length ? h.table(["crl_f_name", "rw_col_points", "acl_f_reason", "rw_f_by", "of_col_action"], O.careLog.slice(-8).reverse().map((c) => [name(c.member), e(String(c.points)), e(t(RM_CARE[c.reason]!)), e(h.staff.find(([id]) => id === c.by)?.[1] ?? c.by), c.state === "done" ? e(t("rw_done")) : h.leads ? h.btn(`m:yes:${c.id}`, "rw_agree", "link", c.id) : e(t("rw_waits_second"))]), [1]) : ""}
      ${h.people().length ? `${this.form(h.select("m-kwho", "rw_f_who", h.people()), h.field("m-kn", "rw_f_points_off", "50", "text"), h.select("m-kwhy", "acl_f_reason", RW.care.reasons.map((r) => [r, t(RM_CARE[r]!)])))}${this.acts(h.btn("m:care", "rw_save", "primary"))}` : this.none("rw_no_members")}`, "rw_care_rule");
    if (!h.leads) return care;
    const L = O.worth ? O.liability(d) : null, T = this.tried, near = O.closeBy(d, false), held = [...O.offers.values()].filter((o) => o.hold_bp);
    const cost = `${L ? `<ul class="rows"><li>${e(t("rw_fig_points", { n: L.points }))}</li><li>${e(`${t("rw_t_worth")}: ${h.money(L.worth)}`)}</li><li><strong>${e(t("rw_l_owed", { money: h.money(L.expected) }))}</strong></li></ul>${L.too_little_history ? this.none("rw_l_few") : ""}` : ""}${this.form(h.field("m-worth", "rw_f_worth", h.plain(h.unit)))}${this.acts(h.btn("m:worth", "rw_save", L ? "secondary" : "primary"))}`;
    const row = (word: string, a: string, b: string): string[] => [e(t(word)), e(a), e(b)], trial = `${this.form(h.field("m-tevery", "rw_f_every", h.plain(h.unit)), h.field("m-tgive", "rw_f_give", "2", "numeric"), h.field("m-tback", "rw_f_back", "1"), h.select("m-tdays", "rw_f_past", [30, 90, 365].map((n) => [String(n), t("rw_days_n", { n })])))}${this.acts(h.btn("m:trial", "rw_trial_do", "primary"))}
      ${T ? `${h.table(["rw_t_what", "rw_t_now", "rw_t_new"], [row("rw_col_points", String(T.now.points), String(T.new.points)), row("rw_t_worth", h.money(T.now.worth), h.money(T.new.worth)), row("rw_t_credit", h.money(T.now.store_credit), h.money(T.new.store_credit)), row("rw_t_cost", this.pc(T.cost_now_bp), this.pc(T.cost_new_bp))], [1, 2])}` : ""}`;
    const proof = held.length ? h.table(["crl_f_name", "rw_p_with", "rw_p_without", "rw_p_diff"], held.map((o) => { const p = O.proof(h.role, o.id); return [e(h.say(o.name)), ...(p ? [h.money(p.with), h.money(p.without), h.money(p.difference)].map(e) : ["—", "—", "—"])]; })) : "";
    const causes = `${O.causes.size ? h.table(["crl_f_name", "rw_col_points", "rw_u_owed"], [...O.causes.values()].map((c) => [e(h.say(c.name)), String(c.points), e(h.money(roWorth(c.points, c.per_100)))]), [1]) : ""}${this.form(h.field("m-uname", "crl_f_name", "rw_s_trees", "text"), h.field("m-uworth", "rw_f_worth", h.plain(h.unit)))}${this.acts(h.btn("m:cause", "rw_add", "primary", t("rw_causes")))}`;
    return `${this.figures()}${h.part("rw_cost", cost, "rw_cost_rule")}${O.worth ? h.part("rw_trial", trial, "rw_trial_rule") : ""}${proof ? h.part("rw_proof", `${proof}${this.none("rw_few_members")}`, "rw_proof_rule") : ""}${near.length ? h.part("rw_nearly", `<ul class="rows">${near.slice(0, 20).map((n) => `<li>${name(n.member)}: ${e(n.what === "challenge" ? `${h.say(n.name)} (${n.need - n.left}/${n.need})` : t("rw_n_points", { n: n.left, name: h.say(n.name) }))}</li>`).join("")}</ul>`, "rw_nearly_rule") : ""}${care}${h.part("rw_causes", causes, "rw_causes_rule")}`;
  }

  /** An offer put into the boxes, to be changed, copied or begun from a ready one. */
  private fill(o: RoOffer): void {
    const h = this.h, put = (k: string, v: string | number | undefined): void => { h.f[`m-o${k}`] = v === undefined ? "" : String(v); }; put("name", h.say(o.name)); put("kind", o.kind); put("value", o.value); put("reward", o.reward && h.say(o.reward)); put("from", o.from); put("to", o.to); put("week", o.weekdays?.[0]); put("least", o.least ? h.plain(o.least) : ""); put("items", o.items?.map(h.say).join(", "));
    put("places", o.places?.map(h.say).join(", ")); put("hfrom", o.hours?.[0]); put("hto", o.hours?.[1]); put("level", o.first ? "first" : o.levels?.[0]); put("pot", o.pot || ""); put("each", o.each); put("hold", o.hold_bp ? o.hold_bp / 100 : "");
  }
  act(a: string): void {
    const h = this.h, O = this.O(), t = h.t, [k = "", v = ""] = a.split(":"), d = h.today, f = (x: string): string => (h.f[`m-${x}`] ?? "").trim(), whole = (x: string): number => (f(x) ? h.int(f(x)) : 0), clear = (p: string): void => { for (const x of Object.keys(h.f)) if (x.startsWith(`m-${p}`)) delete h.f[x]; };
    const id = (p: string, has: (x: string) => boolean): string => { let i = 1; while (has(`${p}${i}`)) i += 1; return `${p}${i}`; }, bp = (x: string): number => { const n = h.int(f(x)); return f(x) ? n * 100 : 0; };
    switch (k) {
      case "offer": {
        const kind = f("okind") as RoKind, lv = f("olevel"), was = O.offers.get(this.changing), back = (l: string[], had: readonly string[] | undefined): string[] => l.map((x) => had?.find((y) => h.say(y) === x) ?? O.placeList().find((y) => h.say(y) === x) ?? x), items = back(this.words(f("oitems")), was?.items), places = back(this.words(f("oplaces")), was?.places), hrs = f("ohfrom") || f("ohto"), o: RoOffer = { id: was?.id ?? id("o", (x) => O.offers.has(x)), name: f("oname"), kind, from: f("ofrom") || d, to: f("oto"), least: h.amount(f("oleast") || "0") ?? NaN, ...(kind === "voucher" ? { reward: f("oreward") } : { value: whole("ovalue"), pot: whole("opot") }), ...(f("oweek") ? { weekdays: [Number(f("oweek"))] } : {}), ...(items.length ? { items } : {}), ...(lv === "first" ? { first: true } : lv ? { levels: [Number(lv)] } : {}), ...(f("oeach") ? { each: whole("oeach") } : {}), ...(f("ohold") ? { hold_bp: bp("ohold") } : {}), ...(hrs ? { hours: [whole("ohfrom"), f("ohto") ? whole("ohto") : 24] as [number, number] } : {}), ...(places.length ? { places } : {}) };
        if (this.said(O.setOffer(h.role, o), "rw_saved")) { clear("o"); this.changing = ""; } break;
      }
      case "stop": this.changing = ""; clear("o"); break;
      case "ready": { const r = RW.run.ready[(f("oready") || "quiet") as keyof typeof RW.run.ready], x = r as { hours?: readonly number[]; items?: number }; clear("o"); this.changing = ""; this.fill({ id: "", name: t(RM_READY[f("oready") || Object.keys(RW.run.ready).find((q) => RW.run.ready[q as keyof typeof RW.run.ready] === r)!]!), kind: r.kind as RoKind, value: r.value, from: d, to: rwAddDays(d, r.days - 1), pot: r.pot, ...(x.hours ? { hours: [x.hours[0]!, x.hours[1]!] as [number, number] } : {}), ...(x.items ? { items: ["rw_s_coffee", "rw_s_cake"].slice(0, x.items) } : {}) }); break; }
      case "edit": case "copy": { const o = O.offers.get(v); if (!o) break; if (k === "edit" && O.given.get(v)) { this.said({ ok: false, why: "started" }, ""); break; } this.changing = k === "edit" ? v : ""; const long = dayNumber(o.to) - dayNumber(o.from); this.fill(k === "edit" ? o : { ...o, from: o.from < d ? d : o.from, to: o.from < d ? rwAddDays(d, long) : o.to }); break; }
      case "end": this.said(O.endOffer(h.role, v), "rw_saved"); break;
      case "challenge": {
        const kind = f("ckind") as RoChallenge["kind"], items = this.words(f("citems")), c: RoChallenge = { id: id("c", (x) => O.challenges.has(x)), name: f("cname"), kind, need: kind === "spend" ? h.amount(f("cneed")) ?? NaN : whole("cneed"), from: f("cfrom") || d, to: f("cto"), ...(kind === "items" && items.length ? { items } : {}), ...(f("cpoints") ? { points: whole("cpoints") } : {}), ...(f("creward") ? { reward: f("creward") } : {}), ...(kind !== "weeks" && f("cmonth") ? { monthly: true } : {}) };
        const steps = h.grid("cs").filled().map((r) => ({ need: (kind === "spend" ? h.amount(r["need"]) : h.int(r["need"])) ?? NaN, ...((r["points"] ?? "").trim() ? { points: h.int(r["points"]) } : {}), ...((r["reward"] ?? "").trim() ? { reward: r["reward"]!.trim() } : {}) })); if (steps.length) c.steps = steps;
        if (this.said(O.setChallenge(h.role, c), "rw_saved")) { clear("c"); h.grid("cs").reset(1); } break;
      }
      case "friends": if (this.said(O.setReferral(h.role, whole("rmine"), whole("rfriend"), h.amount(f("rleast") || "0") ?? NaN, f("rpresent")), "rw_saved")) clear("r"); break;
      case "actions": this.said(O.setActions(h.role, Object.fromEntries(RW.actions.kinds.filter((x) => f(`a${x}`)).map((x) => [x, whole(`a${x}`)]))), "rw_saved"); break;
      case "stock": { const n = (x: string): number | null => (f(x) ? whole(x) : null), a1 = n("sleft"), b = n("seach"); if ([a1, b].some((x) => x !== null && !(x >= 0))) { this.said({ ok: false, why: "number" }, ""); break; } if (this.said(O.setStock(h.role, f("sid"), a1, f("slevel") ? Number(f("slevel")) : null, b), "rw_saved")) clear("s"); break; }
      case "worth": if (this.said(O.setWorth(h.role, h.amount(f("worth")) ?? 0), "rw_saved")) clear("worth"); break;
      case "trial": {
        const every = h.amount(f("tevery")), give = whole("tgive"), back = bp("tback"), now = O.R.programme, p: RwProgramme = { ...now, ...(every && give > 0 ? { points: { every, give, months: now.points?.months ?? null } } : {}), cashback_bp: back || 0 };
        if (!every || !(give > 0)) { this.said({ ok: false, why: "points" }, ""); break; } this.tried = O.trial(h.role, p, Number(f("tdays") || 90), d); if (!this.tried) this.said({ ok: false, why: "cashback" }, ""); break;
      }
      case "care": { const s = f("kn").replace(/^[−–]/, "-"), n = h.int(s.replace(/^-/, "")) * (s.startsWith("-") ? -1 : 1), m = O.R.of(f("kwho")), r = O.care(h.who, h.role, m?.id ?? "", n, f("kwhy"), d); if (this.said(r, O.careLog.at(-1)?.state === "waiting" ? "rw_waits_second" : "rw_saved")) clear("kn"); break; }
      case "yes": this.said(O.careYes(v, h.who, h.role, d), "rw_saved"); break;
      case "cause": if (this.said(O.setCause(h.role, id("u", (x) => O.causes.has(x)), f("uname"), h.amount(f("uworth")) ?? 0), "rw_saved")) clear("u"); break;
    }
  }
}
