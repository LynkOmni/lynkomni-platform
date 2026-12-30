/** LynkRewards' members for whoever runs it (Business app and browser at /loyalty): finding a member, one member's page with every look
 *  written down, a level by hand, somebody left out, two memberships joined, points from an older programme, shops together, messages, and
 *  the months and branches of the results. The rules are ts/src/rewardrun.ts. Words: web/rewards (prefix rw_pp_ to rw_be_); acts: of:rw:p:… */
import { deliverOutput } from "./outputs.js";
import { rwEsc, rwLines, rwPts, RW_LINE } from "./myrewards.js";
import { RW, rwAddDays, rwBalance, rwDayOk, rwExpiring } from "./rewardslive.js";
import type { RwMember, RwRes } from "./rewardslive.js";
import type { LiveRewardRun } from "./rewardrun.js";
import type { RmHost } from "./rewardsmore.js";

const RP_PAGE = 50;
export const RP_OUT: Record<string, string> = { staff: "rw_pp_out_staff", reseller: "rw_pp_out_reseller", other: "rw_pp_out_other" };
const RP_KIND: Record<string, string> = { birthday_reward: "rw_f_gift", friend_points_given: "rw_friends", points_expiring: "rw_pp_soon", reward_level_changed: "rw_ms_level", reward_nearly: "rw_nearly" };
export class RewardsPeople {
  /** The member whose page is open. */
  open = ""; private shown = RP_PAGE; private bad: (string | null)[] = []; private seen: { from: string; to: string; out: { members: number; others: number } | null } | null = null;
  constructor(private readonly h: RmHost, private readonly U: () => LiveRewardRun) {}
  private e = rwEsc;
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private form(...x: string[]): string { return `<div class="acl-form">${x.join("")}</div>`; }
  private name(m: RwMember): string { return `<strong data-names="off"><bdi>${this.e(m.name)}</bdi></strong> <bdi class="rw-code">${this.e(m.id)}</bdi>`; }
  private level(m: RwMember): string { const at = this.U().R.levelOf(m, this.h.today); return at >= 0 ? this.h.say(this.U().R.programme.levels![at]!.name) : "—"; }
  private staff(id: string): string { return this.h.staff.find(([x]) => x === id)?.[1] ?? id; }
  private f = (k: string): string => (this.h.f[`p-${k}`] ?? "").trim();
  private clear(...k: string[]): void { for (const x of k) delete this.h.f[`p-${x}`]; }

  /** The list: found by name or number, only some of them, in the order asked for. */
  private found(): RwMember[] {
    const R = this.U().R, d = this.h.today, q = this.f("find").toLocaleLowerCase(), show = this.f("show"), sort = this.f("sort"), has = (m: RwMember): number => rwBalance(m.lots, d);
    return [...R.members.values()].filter((m) => (!q || m.name.toLocaleLowerCase().includes(q) || m.id.toLowerCase().includes(q)) && (!show || (show === "out" ? !!m.out : show === "club" ? R.inClub(m.person, d) : show === "soon" ? Object.keys(rwExpiring(m.lots, d)).length > 0 : R.levelOf(m, d) === Number(show))))
      .sort((a, b) => (sort === "points" ? has(b) - has(a) : sort === "since" ? (a.since < b.since ? 1 : a.since > b.since ? -1 : 0) : 0) || a.name.localeCompare(b.name, this.h.lang()));
  }
  listHtml(): string {
    const h = this.h, R = this.U().R, d = h.today; if (!R.members.size) return `<p class="note">${this.e(this.t("rw_no_members"))}</p>`; const all = this.found(), lv = R.programme.levels ?? [];
    const rows = all.slice(0, this.shown).map((m) => [this.name(m) + (m.out ? ` <span class="note">${this.e(this.t("rw_pp_out"))}</span>` : ""), String(rwBalance(m.lots, d)), this.e(this.level(m)), this.e(h.day(m.since)), ...(h.leads ? [h.btn(`p:open:${m.id}`, "rw_pp_open", "link", `${m.name} ${m.id}`)] : [])]);
    const find = this.form(h.field("p-find", "rw_pp_find", "M0002", "text"), h.select("p-show", "rw_pp_show", [["", this.t("rw_all_members")], ...lv.map((l, i): [string, string] => [String(i), h.say(l.name)]), ["soon", this.t("rw_pp_soon")], ["club", this.t("rw_club")], ["out", this.t("rw_pp_out")]]), h.select("p-sort", "rw_pp_sort", [["name", this.t("crl_f_name")], ["points", this.t("rw_col_points")], ["since", this.t("rw_col_since")]])) + this.acts(h.btn("p:find", "rw_tl_open"));
    return `${find}${rows.length ? h.table(["crl_f_name", "rw_col_points", "rw_f_level", "rw_col_since", ...(h.leads ? ["of_col_action"] : [])], rows, [1]) : `<p class="note">${this.e(this.t("rw_pp_none"))}</p>`}${all.length > this.shown ? this.acts(h.btn("p:more", "rw_pp_more"), h.leads ? `<button type="button" class="secondary" data-act="of:rw:p:file"><span>${this.e(`${this.t("rw_all_members")} · CSV`)}</span></button>` : "") : ""}`;
  }

  /** Everybody found, not only those shown on the page. */
  private file(): void {
    const h = this.h, t = this.t, d = h.today; if (!h.leads) return; const head = ["rw_f_member", "crl_f_name", "rw_col_points", "rw_f_level", "rw_col_since"].map((k) => t(k)), rows = this.found().map((m) => [m.id, m.name, String(rwBalance(m.lots, d)), this.level(m), m.since]);
    deliverOutput({ title: t("rw_all_members"), about: [h.day(d)], sections: [{ heading: "", table: { head, rows } }], lang: h.lang(), dir: "ltr", file: t("rw_all_members") }, "csv");
  }

  /** One member's page. Opening it wrote the look down. */
  pageHtml(): string {
    const h = this.h, U = this.U(), R = U.R, d = h.today, m = R.members.get(this.open), e = this.e, t = this.t; if (!m) { this.open = ""; return ""; } const p = R.programme, lv = p.levels ?? [], vs = R.mine(m.person, d), lines = rwLines(m, d).slice(0, 50), two = U.askedTwo(m.id), li = (x: string[]): string => `<ul class="rows">${x.map((q) => `<li>${q}</li>`).join("")}</ul>`;
    const facts = [`${e(t("rw_f_level"))}: ${e(this.level(m))}`, `${e(t("rw_col_since"))}: ${e(h.day(m.since))}`, ...(R.inClub(m.person, d) ? [e(t("rw_club_until", { day: h.day(m.club!.until) }))] : []), ...(m.family ? [e(t("rw_family_in", { n: R.families.get(m.family)!.members.length, most: RW.family.most }))] : []), ...(p.stamps ?? []).map((c) => e(t("rw_stamps_of", { n: m.stamps[c.id] ?? 0, all: c.need, reward: h.say(c.reward) }))), ...vs.map((v) => `${e(h.say(v.what))} · ${e(t("rw_until", { day: h.day(v.until) }))}`)];
    const hand = !lv.length ? "" : h.part("rw_pp_hand", `${m.hand && d <= m.hand.until ? `<p>${e(t("rw_pp_hand_is", { level: h.say(lv[m.hand.level]?.name ?? ""), day: h.day(m.hand.until), why: m.hand.why }))} · ${e(this.staff(m.hand.by))}</p>${this.acts(h.btn("p:unhand", "rw_pp_hand_off"))}` : ""}${this.form(h.select("p-hlevel", "rw_f_level", lv.map((l, i) => [String(i), h.say(l.name)])), h.field("p-huntil", "rw_f_ends", rwAddDays(d, 90), "text"), h.field("p-hwhy", "acl_f_reason", "rw_pp_why_eg", "text"))}${this.acts(h.btn("p:hand", "rw_save", "primary", t("rw_pp_hand")))}`, "rw_pp_hand_rule");
    const out = h.part("rw_pp_out_h", m.out ? `<p><strong>${e(t(RP_OUT[m.out.kind]!))}</strong> · ${e(h.day(m.out.day))}</p>${this.acts(h.btn("p:in", "rw_pp_out_back"))}` : `${this.form(h.select("p-owhy", "acl_f_reason", RW.run.out.map((k) => [k, t(RP_OUT[k]!)])))}${this.acts(h.btn("p:out", "rw_pp_out_do"))}`, "rw_pp_out_rule");
    const join = h.part("rw_pp_two_h", two ? `<p>${e(t("rw_pp_two_wait", { a: two.keep, b: two.gone }))}</p>${this.acts(...[two.keep, two.gone].filter((x) => !U.two.get(two.gone)!.yes.has(x)).map((x) => h.btn(`p:twoyes:${x}`, "rw_said_yes", "secondary", x)), h.btn("p:twono", "rw_family_no"))}` : `${this.form(h.field("p-two", "rw_f_member", "M0002", "text"))}${this.acts(h.btn("p:two", "rw_family_ask"))}`, "rw_pp_two_rule");
    return `${this.acts(h.btn("p:close", "rw_pp_back"))}<section class="of-form"><h2 data-names="off"><bdi>${e(m.name)}</bdi> <bdi class="rw-code">${e(m.id)}</bdi></h2><p><strong>${e(rwPts(h.t, p, rwBalance(m.lots, d)))}</strong></p>${li(facts)}<p class="note">${e(t("rw_pp_rule"))}</p></section>
      ${lines.length ? h.part("rw_lg_h", h.table(["of_col_date", "of_col_what", "rw_col_points"], lines.map((l) => [e(h.day(l.day)), e(`${t(RW_LINE[l.what] ?? "rw_lg_sale")}${l.name ? `: ${h.say(l.name)}` : ""}`), `<bdi>${l.n > 0 ? "+" : "−"}${Math.abs(l.n)}</bdi>`]), [2])) : ""}${hand}${out}${join}${h.part("rw_pp_looks", li([...(m.looks ?? [])].reverse().slice(0, 20).map((x) => `<bdi data-names="off">${e(this.staff(x.by))}</bdi> · ${e(h.day(x.day))}`)))}`;
  }

  /** Under the list, for the owner and managers: an older programme, shops together and the messages. */
  sidesHtml(): string {
    const h = this.h, U = this.U(), e = this.e, t = this.t, w = U.oldWaiting(), S: Record<string, string> = { asked: "rw_sh_asked", asks: "rw_sh_asks", on: "rw_sh_on" };
    const old = h.part("rw_ol_h", `${w.cards ? `<p>${e(t("rw_ol_wait", { cards: w.cards, points: w.points }))}</p>` : ""}${h.gridHtml("ol")}${this.acts(h.btn("p:old", "rw_add", "primary", t("rw_ol_h")))}`, "rw_ol_rule");
    const shops = [...U.shops].map(([k, v]) => [`<bdi data-names="off">${e(h.say(k))}</bdi> <span class="note">${e(t(S[v]!))}</span>`, v === "asks" ? h.btn(`p:shopyes:${k}`, "rw_agree", "link", h.say(k)) + h.btn(`p:shopno:${k}`, "rw_family_no", "link", h.say(k)) : h.btn(`p:shopend:${k}`, "rw_sh_stop", "link", h.say(k))]);
    const share = h.part("rw_sh_h", `${shops.length ? h.table(["rw_sh_name", "of_col_action"], shops) : ""}${this.form(h.field("p-shop", "rw_sh_name", "cafe.lune", "text"))}${this.acts(h.btn("p:shop", "rw_sh_ask", "primary"))}`, "rw_sh_rule");
    const told = h.part("rw_ms_h", h.table(["of_col_what", "of_col_action"], RW.run.messages.map((k) => { const off = U.quiet.has(k), what = t(RP_KIND[k]!); return [`${e(what)} <span class="note">${e(t(off ? "rw_ms_off" : "rw_ms_on"))}</span>`, h.btn(`p:msg:${k}`, off ? "rw_ms_turn_on" : "rw_ms_turn_off", "link", what)]; })), "rw_ms_rule");
    return old + share + told;
  }

  /** At the till: the paper card of an older programme, handed in once. */
  oldHtml(): string { return this.U().old.size ? this.h.part("rw_ol_take", `${this.form(this.h.field("p-card", "rw_ol_card", "A-1204", "text"))}${this.acts(this.h.btn("p:take", "rw_ol_take_do"))}`, "rw_ol_take_rule") : ""; }

  figuresHtml(): string {
    const h = this.h, U = this.U(), e = this.e, t = this.t, d = h.today, few = e(t("rw_mo_few")), month = (m: string): string => new Intl.DateTimeFormat(h.lang(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`)), from = this.f("from") || rwAddDays(d, -89), to = this.f("to") || d, days = this.form(h.field("p-from", "rw_f_starts", from, "text"), h.field("p-to", "rw_f_ends", to, "text"));
    const all = U.months(d), thin = all.filter((x) => x.few).map((x) => month(x.month)), mo = all.flatMap((x) => (x.few ? [] : [[e(month(x.month)), String(x.came), String(x.again), String(x.joined), String(x.given), String(x.used), e(x.top.map(([n, k]) => `${h.say(n)} (${k})`).join(", ") || "—")]]));
    const br = U.branches(from, to).map((x) => (x.few ? [e(h.say(x.place)), few, "—", "—"] : [e(h.say(x.place)), String(x.members), String(x.sales), e(h.money(x.total))])), b = this.seen;
    const beside = `${this.form(h.field("p-alln", "rw_be_sales", "420", "numeric"), h.field("p-allt", "rw_be_total", h.plain(9000 * h.unit)))}${this.acts(h.btn("p:beside", "rw_be_do", "primary"))}${b ? (b.out ? `<ul class="rows"><li>${e(t("rw_be_members"))}: <strong>${e(h.money(b.out.members))}</strong></li><li>${e(t("rw_be_others"))}: <strong>${e(h.money(b.out.others))}</strong></li><li class="note">${e(`${h.day(b.from)} – ${h.day(b.to)}`)}</li></ul>` : `<p class="note">${e(t("rw_be_few"))}</p>`) : ""}`;
    return `${all.length ? h.part("rw_mo_h", `${mo.length ? h.table(["rw_mo_month", "rw_mo_came", "rw_mo_again", "rw_mo_joined", "rw_mo_given", "rw_mo_used", "rw_mo_top"], mo, [1, 2, 3, 4, 5]) : ""}${thin.length ? `<p class="note">${few}: ${e(thin.join(", "))}</p>` : ""}`, "rw_mo_rule") : ""}${h.part("rw_br_h", `${days}${this.acts(h.btn("p:days", "rw_br_do"))}${br.length ? h.table(["rw_br_name", "rw_mo_came", "rw_c_sales", "rw_f_total"], br, [1, 2, 3]) : `<p class="note">${e(t("rw_br_none"))}</p>`}`)}${h.part("rw_be_h", beside, "rw_be_rule")}`;
  }

  act(a: string): void {
    const h = this.h, U = this.U(), [k = "", ...r] = a.split(":"), v = r.join(":"), d = h.today, id = this.open, said = (x: RwRes, word = "rw_saved", n?: Record<string, string | number>): boolean => h.said(x, word, n);
    switch (k) {
      case "find": this.shown = RP_PAGE; break; case "more": this.shown += RP_PAGE; break; case "close": this.open = ""; break; case "file": this.file(); break; case "days": if (!this.daysOk()) said({ ok: false, why: "days" }); break;
      case "open": { const x = U.look(h.role, h.who, v, d); if (x.ok) this.open = v; else said(x); break; }
      case "hand": if (said(U.hand(h.role, h.who, id, Number(this.f("hlevel")), this.f("huntil"), this.f("hwhy"), d))) this.clear("huntil", "hwhy"); break; case "unhand": said(U.hand(h.role, h.who, id, null, "", "", d)); break;
      case "out": said(U.leaveOut(h.role, id, this.f("owhy") || RW.run.out[0], d)); break; case "in": said(U.leaveOut(h.role, id, null, d)); break;
      case "two": if (said(U.askTwo(h.role, id, this.f("two").toUpperCase()))) this.clear("two"); break; case "twono": said(U.sayTwo(id, false, d)); break;
      case "twoyes": { const x = U.sayTwo(v, true, d); if (said(x) && x.id) this.open = x.id; break; }
      case "old": {
        const g = h.grid("ol"), rows = g.filled(); this.bad = []; const x = U.bringOld(h.role, rows.map((q) => ({ card: q["card"] ?? "", points: h.int(q["points"]) }))); if (said(x, "rw_ol_done", { n: x.n ?? 0 })) g.reset(1); else if (x.row !== undefined) this.bad[g.rows.indexOf(rows[x.row]!)] = this.t(x.why === "old" ? "rw_why_old" : "rw_why_number"); break;
      }
      case "take": { const x = U.takeOld(h.who, U.R.of(h.f["who"] ?? "")?.id ?? "", this.f("card"), d); if (said(x, "rw_sold", { n: x.n ?? 0 })) this.clear("card"); break; }
      case "shop": if (said(U.askShop(h.role, this.f("shop").replace(/^@/, "").toLowerCase()))) this.clear("shop"); break; case "shopyes": case "shopno": said(U.answerShop(h.role, v, k === "shopyes")); break; case "shopend": said(U.stopShop(h.role, v)); break;
      case "msg": said(U.setMessages(h.role, U.quiet.has(v) ? [...U.quiet].filter((x) => x !== v) : [...U.quiet, v])); break;
      case "beside": { if (!this.daysOk()) { said({ ok: false, why: "days" }); break; } const from = this.f("from") || rwAddDays(d, -89), to = this.f("to") || d, out = U.beside(from, to, h.int(this.f("alln")), h.amount(this.f("allt")) ?? NaN); if (out === "number") said({ ok: false, why: "beside" }); else this.seen = { from, to, out }; break; }
    }
  }
  /** Why a pasted line was refused, beside that line. */
  get why(): (string | null)[] { return this.bad; }
  private daysOk(): boolean { return [this.f("from"), this.f("to")].every((x) => !x || rwDayOk(x)) && (this.f("from") || rwAddDays(this.h.today, -89)) <= (this.f("to") || this.h.today); }
}
