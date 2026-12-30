/** My points, stamps, rewards, vouchers and clubs (SERVICES UPDATE 67.4, build section 7; account.lynkomni.com/memberships and the wallet):
 *  every shop's programme this person joined, with the person's own choices only. The rules are ts/src/rewardslive.ts; the cloud keeps
 *  the truth (services/rewards.py mine) and only the payment partner's answer starts a paid club. Words: web/rewards (prefix rw_); acts
 *  and typing carry the host's prefix; styles web/shell/rewards.css. */
import { copyFieldHtml, copyIconHtml } from "./copyfield.js";
import { rsClean } from "./rewardstand.js";
import { asciiDigits } from "./codefield.js";
import { noticeHtml } from "./errorbox.js";
import { pictureHtml } from "./placeholder.js";
import { LiveRewards, RW, rwAddDays, rwBalance, rwBirthdayOk, rwEarned, rwExpiring } from "./rewardslive.js";
import type { RwMember, RwProgramme, RwRes, RwTerms } from "./rewardslive.js";
import { LiveOffers, roHeld, roWorth } from "./rewardoffers.js";
import type { RoOffer } from "./rewardoffers.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface RwShop { id: string; name: string; R: LiveRewards; O?: LiveOffers }
export interface RwLook { t: Tf; icon: (id: string) => string; today: () => string; lang: () => string; prefix: string; online: () => boolean; money: (minor: number) => string; /** The yes for a stand's code, and a paper card put into the account: sent to the cloud (services/reward_stand.py). */ sayYes?: (code: string) => void; keepCard?: (shop: string, code: string) => RwRes; /** In use the cloud makes the friend's code. */ code?: () => string }
export const rwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A sample's text is a word name and reads in the reader's language; what people typed shows exactly as they typed it. */
export const rwSay = (t: Tf, s: string): string => (/^rw_s_\w+$/.test(s) ? t(s) : s);
const RW_WHY: Record<string, string> = { hello: "prize", expire: "points", family: "family", to: "to", reward: "state", reason: "state", club: "state", most: "state", stamps: "state", rewards: "state" };
export const rwWhy = (why: string | undefined): string => `rw_why_${RW_WHY[why ?? ""] ?? why ?? "state"}`;
export const rwLang = (l: string): string => (/^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en");
export const rwDay = (lang: string, day: string): string => new Intl.DateTimeFormat(rwLang(lang), { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** So many points, under the shop's own word for them where it has one. */
export const rwPts = (t: Tf, p: RwProgramme, n: number): string => (p.word ? `${rwSay(t, p.word)}: ${n}` : t("rw_points_n", { n }));
/** What a reward costs, and how many points are still missing. */
export const rwCosts = (t: Tf, p: RwProgramme, cost: number, have: number): string => (p.word ? `${rwPts(t, p, cost)}${have >= cost ? "" : ` · ${t("rw_more_n", { more: cost - have })}`}` : t(have >= cost ? "rw_costs" : "rw_costs_more", { n: cost, more: cost - have }));
/** Whether a reward can be taken on this day. */
export const rwOpen = (r: { from?: string; to?: string }, day: string): boolean => !(r.from && day < r.from) && !(r.to && day > r.to);
/** What a reward or voucher takes off a bill and from which bill on, in words. */
export function rwTakes(t: Tf, money: (n: number) => string, lang: string, v: RwTerms): string[] {
  const pc = (bp: number): string => new Intl.NumberFormat(rwLang(lang), { style: "percent", maximumFractionDigits: 2 }).format(bp / 10_000);
  return [...(v.kind === "amount" ? [t("rw_m_off", { money: money(v.off!) })] : v.kind === "percent" ? [t("rw_m_pct", { n: pc(v.bp!), money: money(v.most!) })] : []), ...(v.basket ? [`${t("rw_d_basket")}: ${money(v.basket)}`] : [])];
}
/** The sample: a café with a full programme and six members, and a pharmacy with points only. `unit` is one step of money in the page's currency. */
export function rwSample(day: string, unit: number): RwShop[] {
  const cafe: RwProgramme = { points: { every: unit, give: 1, months: 12 }, levels: [{ name: "rw_s_silver", from: 100, bonus_bp: 1000 }, { name: "rw_s_gold", from: 500, bonus_bp: 2500, gift: "rw_s_cake", perk: "rw_f_perk_eg" }], stamps: [{ id: "coffee", need: 8, least: 3 * unit, reward: "rw_s_coffee" }],
    rewards: [{ id: "coffee", name: "rw_s_coffee", cost: 50 }, { id: "breakfast", name: "rw_s_breakfast", cost: 200 }, { id: "cake", name: "rw_s_cake", cost: 400 }, { id: "five", name: "rw_s_five_off", cost: 250, kind: "amount", off: 5 * unit, basket: 20 * unit }], none: ["rw_s_giftcards"], cashback_bp: 100, birthday_reward: "rw_s_cake", club: { month: 5 * unit, year: 50 * unit } };
  const A = new LiveRewards(), B = new LiveRewards(), X = new LiveOffers(A), d = (n: number): string => rwAddDays(day, -n); A.setProgramme("owner", cafe); B.setProgramme("owner", { points: { every: unit, give: 2, months: 6 }, rewards: [{ id: "check", name: "rw_s_pressure", cost: 100 }] });
  for (const [i, n] of ["Amina", "Ben", "Chloé", "Daniel", "Esther", "Farid"].entries()) { A.join(n.toLowerCase(), n, true, d(360)); if (!i) X.sale("R-0001", "amina", 100 * unit, d(357)); X.sale(`R-09${i}0`, n.toLowerCase(), (20 + 25 * i) * unit, d(200 - i)); }
  X.sale("R-1101", "amina", 120 * unit, d(60)); X.sale("R-1102", "amina", 9 * unit, d(8)); X.sale("R-1103", "amina", 6 * unit, d(3)); A.redeem("amina", "coffee", d(3));
  for (let i = 0; i <= RW.watch.sales_a_day; i++) X.sale(`R-12${String(i).padStart(2, "0")}`, "ben", 2 * unit, d(1)); X.sale("R-1300", "daniel", 30 * unit, d(1), { servedBy: "daniel" }); A.startFamily("esther"); A.askFamily("esther", A.of("amina")!.id);
  X.setOffer("owner", { id: "double", name: "rw_s_tuesday", kind: "times", value: 2, from: d(20), to: d(-60), pot: 5000, hold_bp: 1000 }); X.setOffer("owner", { id: "o2", name: "rw_s_welcome", kind: "voucher", reward: "rw_s_cake", from: d(20), to: d(-60), first: true });
  X.setChallenge("owner", { id: "c1", name: "rw_s_five", kind: "sales", need: 5, from: d(20), to: d(-40), points: 50 }); X.joinChallenge("amina", "c1", d(5)); X.setReferral("owner", 50, 25, 5 * unit); X.setActions("owner", { review: 10 }); X.setWorth("owner", unit); X.setCause("owner", "u1", "rw_s_trees", unit); X.toCause("esther", "u1", 20, d(2));
  X.receipt("R-1290", "RC7KMNPQ", 14 * unit, d(2)); X.care("tom", "cashier", A.of("ben")!.id, RW.care.alone + 100, "missing_points", d(1)); B.join("amina", "Amina", true, d(90)); B.sale("P-20", "amina", 31 * unit, d(30)); return [{ id: "cafe", name: "rw_s_shop", R: A, O: X }, { id: "pharmacy", name: "rw_s_pharmacy", R: B }];
}

export class MyRewards {
  note: { ok: boolean; text: string } | null = null; private at = ""; private sure = ""; private f: Record<string, string> = {}; private code: Record<string, string> = {};
  constructor(private readonly c: RwLook, public shops: RwShop[], readonly me: string) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private say = (s: string): string => rwSay(this.c.t, s);
  private day = (d: string): string => rwDay(this.c.lang(), d);
  private mine(): { s: RwShop; m: RwMember }[] { return this.shops.flatMap((s) => { const m = s.R.of(this.me); return m ? [{ s, m }] : []; }); }
  private btn(act: string, word: string, name = "", cls = "secondary"): string { return `<button type="button" class="${cls}"${/^(ask|give|claim|cause|card):/.test(act) ? " data-send" : ""} data-act="${rwEsc(this.c.prefix + act)}"${name ? ` aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"` : ""}><span>${rwEsc(this.t(word))}</span></button>`; }
  private line(icon: string, text: string): string { return `<p class="rw-line">${this.c.icon(icon)}<span>${rwEsc(text)}</span></p>`; }
  private field(s: RwShop, key: string, word: string, eg: string, mode = "text"): string { const id = `rw-${s.id}-${key}`; return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><input id="${id}" data-must autocomplete="off" inputmode="${mode}" data-in="${rwEsc(`${this.c.prefix}${s.id}:${key}`)}" value="${rwEsc(this.f[`${s.id}:${key}`] ?? "")}" placeholder="${rwEsc(this.t("rw_eg", { x: eg }))}"></label>`; }
  private pick(s: RwShop, key: string, word: string, opts: readonly [string, string][], now: string): string { const id = `rw-${s.id}-${key}`, v = (this.f[`${s.id}:${key}`] ??= now); return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><select id="${id}" data-in="${rwEsc(`${this.c.prefix}${s.id}:${key}`)}">${opts.map(([a, b]) => `<option value="${a}"${a === v ? " selected" : ""}>${rwEsc(b)}</option>`).join("")}</select></label>`; }

  /** The wallet's two short lists: points and vouchers in every shop, nothing else. */
  points(): string[] { const d = this.c.today(); return this.mine().map(({ s }) => this.t("rw_points_at", { n: s.R.balance(this.me, d), shop: this.say(s.name) })); }
  vouchers(): { what: string; until: string }[] { const d = this.c.today(); return this.mine().flatMap(({ s }) => s.R.mine(this.me, d).map((v) => ({ what: `${this.say(v.what)} · ${this.say(s.name)}`, until: this.day(v.until) }))); }

  html(): string {
    const all = this.mine(), told = this.at ? "" : this.told();
    return `<div class="rw">${this.standHtml()}${told}${all.length ? `<div class="rw-cards">${all.map(({ s, m }) => this.card(s, m)).join("")}</div>` : `<div class="card rw-card"><p>${rwEsc(this.t("rw_mine_none"))}</p></div>`}</div>`;
  }
  /** A stand's code read with the phone: asked first, and only the yes sends it (services/reward_stand.py say_yes). */
  stand: { code: string; shop: string } | null = null;
  scanned(code: string, shop: string): void { this.stand = { code, shop }; this.note = null; this.at = ""; }
  private standHtml(): string { const s = this.shops.find((x) => x.id === this.stand?.shop); return s ? `<section class="card rw-card" data-item="rewards_stand"><p><strong>${rwEsc(this.t("rw_st_ask", { shop: this.say(s.name) }))}</strong></p><div class="actions">${this.btn(`standyes:${s.id}`, "rw_st_yes", "", "primary")}${this.btn(`standno:${s.id}`, "nv_back")}</div></section>` : ""; }
  private told(): string { const n = this.note; return !n ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: this.t("rw_fix") }); }
  private card(s: RwShop, m: RwMember): string {
    const R = s.R, p = R.programme, d = this.c.today(), shop = this.say(s.name), have = R.balance(this.me, d), own = rwBalance(m.lots, d), lv = p.levels ?? [], next = lv.find((x) => x.from > rwEarned(m.lots, d)), level = m.level >= 0 ? this.say(lv[m.level]!.name) : "";
    const out = R.pausedOn ? "" : Object.entries(rwExpiring(m.lots, d)).map(([day, n]) => this.line("ui-info", this.t("rw_run_out", { n, day: this.day(day) }))).join("");
    const stamps = (p.stamps ?? []).map((c) => { const k = m.stamps[c.id] ?? 0; return `<div class="rw-stamps"><p>${rwEsc(this.t("rw_stamps_of", { reward: this.say(c.reward), n: k, all: c.need }))}</p><div class="rw-dots" aria-hidden="true">${Array.from({ length: c.need }, (_, i) => `<i${i < k ? ' class="on"' : ""}>${i < k ? this.c.icon("ui-check") : ""}</i>`).join("")}</div></div>`; }).join("");
    const vs = R.mine(this.me, d).map((v) => `<li><strong>${rwEsc(this.say(v.what))}</strong><span class="note">${rwEsc([...rwTakes(this.t, this.c.money, this.c.lang(), v), this.t("rw_until", { day: this.day(v.until) }), ...(v.how ? [this.say(v.how)] : [])].join(" · "))}</span><span class="rw-coded"><bdi class="rw-code">${rwEsc(v.id)}</bdi>${copyIconHtml(this.t, { name: this.say(v.what), value: v.id })}</span></li>`).join("");
    const rw = (p.rewards ?? []).filter((r) => !r.to || d <= r.to).map((r) => `<li>${r.picture ? `<span class="rw-pic">${pictureHtml(r.picture, this.say(r.name), "4 / 3")}</span>` : ""}<strong>${rwEsc(this.say(r.name))}</strong><span class="note">${rwEsc([rwCosts(this.t, p, r.cost, have), ...rwTakes(this.t, this.c.money, this.c.lang(), r), ...(r.from && d < r.from ? [this.t("rw_m_from", { day: this.day(r.from) })] : r.to ? [this.t("rw_until", { day: this.day(r.to) })] : []), ...(r.about ? [this.say(r.about)] : []), ...(r.how ? [this.say(r.how)] : [])].join(" · "))}</span>${have >= r.cost && rwOpen(r, d) ? this.btn(`get:${s.id}:${r.id}`, "rw_get", this.say(r.name)) : ""}</li>`).join("");
    const club = p.club, until = m.club && d < m.club.until ? m.club.until : null, sent = [...R.pays.values()].some((x) => x.member === m.id && x.state === "sent"), asked = R.asks.has(m.id), fam = m.family ? R.families.get(m.family)! : null;
    const clubHtml = !club ? "" : `<details class="rw-more" data-form><summary>${rwEsc(this.t("rw_club"))}</summary>${until ? this.line("ui-check", this.t("rw_club_until", { day: this.day(until) })) : ""}${sent ? this.line("ui-info", this.t("rw_club_sent")) : `<div class="actions">${(["month", "year"] as const).filter((x) => club[x]).map((x) => `<button type="button" class="secondary" data-act="${rwEsc(`${this.c.prefix}club:${s.id}:${x}`)}"><span>${rwEsc(this.t(`rw_club_${x}`, { money: this.c.money(club[x]!) }))}</span></button>`).join("")}</div>`}<p class="note">${rwEsc(this.t("rw_club_rule"))}</p></details>`;
    const months = Array.from({ length: 12 }, (_, i): [string, string] => [String(i + 1).padStart(2, "0"), new Intl.DateTimeFormat(rwLang(this.c.lang()), { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15)))]), days = Array.from({ length: 31 }, (_, i): [string, string] => [String(i + 1).padStart(2, "0"), String(i + 1)]), b = m.birthday;
    const birthday = !p.birthday_reward ? "" : `<details class="rw-more" data-form><summary>${rwEsc(this.t("rw_f_gift"))}</summary><p>${rwEsc(this.t("rw_birthday_why", { gift: this.say(p.birthday_reward) }))}</p><div class="rw-two">${this.pick(s, "day", "rw_f_day", days, b?.md.slice(3) ?? "01")}${this.pick(s, "month", "rw_f_month", months, b?.md.slice(0, 2) ?? "01")}</div><div class="actions">${this.btn(`birthday:${s.id}`, "rw_save", shop)}${b?.on ? this.btn(`nobirthday:${s.id}`, "rw_birthday_off", shop) : ""}</div></details>`;
    const family = `<details class="rw-more" data-form${asked ? " open" : ""}><summary>${rwEsc(this.t("rw_family"))}</summary><p>${rwEsc(fam ? this.t("rw_family_in", { n: fam.members.length, most: RW.family.most }) : this.t("rw_family_why"))}</p>${asked ? `<p><strong>${rwEsc(this.t("rw_family_asked"))}</strong></p><div class="actions">${this.btn(`joinfam:${s.id}`, "rw_family_yes", shop, "primary")}${this.btn(`nofam:${s.id}`, "rw_family_no", shop)}</div>` : fam ? `${fam.by === m.id ? this.field(s, "ask", "rw_f_member", "M0002") : ""}<div class="actions">${fam.by === m.id ? this.btn(`ask:${s.id}`, "rw_family_ask", shop) : ""}${this.btn(`leavefam:${s.id}`, "rw_family_leave", shop)}</div>` : `<div class="actions">${this.btn(`startfam:${s.id}`, "rw_family_start", shop)}</div>`}</details>`;
    const give = !own ? "" : `<details class="rw-more" data-form><summary>${rwEsc(this.t("rw_give"))}</summary><div class="rw-two">${this.field(s, "to", "rw_f_member", "M0002")}${this.field(s, "n", "rw_col_points", "20", "numeric")}</div><div class="actions">${this.btn(`give:${s.id}`, "rw_give", shop)}</div></details>`;
    const leave = this.sure === s.id ? `${noticeHtml(this.t, { level: "warning", text: this.t("rw_leave_sure", { shop }) })}<div class="actions">${this.btn(`leave:${s.id}`, "rw_leave", shop)}${this.btn(`stay:${s.id}`, "rw_stay", shop)}</div>` : `<div class="actions">${this.btn(`leave:${s.id}`, "rw_leave", shop)}</div>`;
    return `<section class="card rw-card"><h2 data-names="off">${rwEsc(shop)}</h2>${this.at === s.id ? this.told() : ""}<p class="rw-big">${rwEsc(rwPts(this.t, p, have))}</p>${R.pausedOn ? this.line("ui-info", this.t("rw_z_on")) : p.start && d < p.start ? this.line("ui-info", this.t("rw_starts", { day: this.day(p.start) })) : ""}${level ? this.line("ui-check", this.t("rw_level", { level })) : ""}${next ? `<p class="note">${rwEsc(this.t("rw_to_next", { n: next.from - rwEarned(m.lots, d), level: this.say(next.name) }))}</p>` : ""}${out}${stamps}
      ${vs ? `<h3>${rwEsc(this.t("rw_vouchers"))}</h3><ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${vs}</ul>` : ""}${rw ? `<h3>${rwEsc(this.t("rw_rewards"))}</h3><ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rw}</ul>` : ""}
      <p class="note">${rwEsc(this.t("rw_f_member"))} <bdi class="rw-code">${rwEsc(m.id)}</bdi>${copyIconHtml(this.t, { name: this.t("rw_f_member"), value: m.id })}</p>${this.earns(p)}${this.extras(s, m, own)}${clubHtml}${birthday}${family}${give}${leave}</section>`;
  }

  /** How this shop gives points, its levels and its own rules, all of it readable before buying. */
  private earns(p: RwProgramme): string {
    const t = this.t, e = rwEsc, pts = (n: number): string => rwPts(t, p, n), x: string[] = [], names = (l: readonly string[]): string => new Intl.ListFormat(rwLang(this.c.lang()), { type: "conjunction" }).format(l.map(this.say));
    if (p.points?.give) x.push(`${t("rw_f_every")} (${this.c.money(p.points.every)}): ${pts(p.points.give)}`); if (p.visit) x.push(`${t("rw_e_visit")}: ${pts(p.visit)}`); for (const [k, n] of Object.entries(p.own ?? {})) x.push(`${this.say(k)}: ${pts(n)}`);
    if (p.least) x.push(`${t("rw_e_least")}: ${this.c.money(p.least)}`); if (p.none?.length) x.push(`${t("rw_e_none")}: ${names(p.none)}`); if (p.hello) x.push(`${t("rw_e_hello")}: ${p.hello.points ? pts(p.hello.points) : this.say(p.hello.reward!)}`); if (p.points?.stay) x.push(`${t("rw_f_months")}: ${t("rw_months_n", { n: p.points.months! })} · ${t("rw_e_stay")}`);
    const lv = (p.levels ?? []).filter((l) => l.gift || l.perk).map((l) => `${this.say(l.name)}: ${[l.gift, l.perk].filter(Boolean).map((w) => this.say(w!)).join(" · ")}`), list = (l: string[]): string => `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${l.map((w) => `<li><span>${e(w)}</span></li>`).join("")}</ul>`;
    return `${x.length ? `<details class="rw-more"><summary>${e(t("rw_m_how"))}</summary>${list([...x, ...lv])}</details>` : ""}${p.terms ? `<details class="rw-more"><summary>${e(t("rw_t_terms"))}</summary><p data-names="off">${e(this.say(p.terms))}</p></details>` : ""}`;
  }

  /** What the shop adds: offers now, challenges, a friend, a forgotten receipt and causes. Nothing here is by luck. */
  private extras(s: RwShop, m: RwMember, own: number): string {
    const O = s.O, d = this.c.today(), e = rwEsc, t = this.t; if (!O) return ""; const gives = (o: RoOffer): string => (o.kind === "times" ? t("rw_o_times_n", { n: o.value! }) : o.kind === "extra" ? t("rw_o_extra_n", { n: o.value! }) : this.say(o.reward!)), fold = (word: string, body: string, open = false): string => `<details class="rw-more" data-form${open ? " open" : ""}><summary>${e(t(word))}</summary>${body}</details>`;
    const now = [...O.offers.values()].filter((o) => !o.ended && d >= o.from && d <= o.to && !roHeld(o, m.id) && !(o.first && [...O.sales.values()].some((x) => x.member === m.id)) && (!o.levels?.length || o.levels.includes(m.level)) && (!o.pot || o.kind === "voucher" || (O.given.get(o.id) ?? 0) < o.pot)), list = (rows: string[]): string => `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows.join("")}</ul>`;
    const offers = now.length ? `<h3>${e(t("rw_offers"))}</h3>${list(now.map((o) => `<li><strong>${e(this.say(o.name))}</strong><span class="note">${e(`${gives(o)} · ${t("rw_f_ends")}: ${this.day(o.to)}`)}</span></li>`))}` : "";
    const goals = O.standing(this.me, d), challenges = goals.length ? `<h3>${e(t("rw_challenges"))}</h3>${list(goals.map((c) => `<li><strong>${e(this.say(c.name))}</strong><span class="note">${e(`${c.points ? t("rw_points_n", { n: c.points }) : this.say(c.reward)} · ${t("rw_f_ends")}: ${this.day(c.to)}`)}</span>${c.won ? `<span class="rw-line">${this.c.icon("ui-check")}<span>${e(t("rw_done"))}</span></span>` : c.in ? `<span class="rw-goal"><progress max="${c.need}" value="${c.have}" aria-label="${e(this.say(c.name))}"></progress><span>${e(c.kind === "spend" ? t("rw_of_all", { n: this.c.money(c.have), all: this.c.money(c.need) }) : t("rw_of_all", { n: c.have, all: c.need }))}</span></span>` : this.btn(`joinch:${s.id}:${c.id}`, "rw_take_part", this.say(c.name))}</li>`))}` : "";
    const code = this.code[s.id], r = O.referral, friend = !r ? "" : fold("rw_friends", `<p>${e(t("rw_f_mine"))}: ${r.mine}. ${e(t("rw_f_friend"))}: ${r.friend}. ${e(t("rw_friends_wait", { n: RW.referral.wait_days }))}</p>${code ? `<p><strong>${e(t("rw_friend_code"))}</strong></p>${copyFieldHtml(t, { name: t("rw_friend_code"), value: code })}` : `<div class="actions">${this.btn(`invite:${s.id}`, "rw_get_code", this.say(s.name))}</div>`}`, !!code);
    const claim = fold("rw_claim", `<p>${e(t("rw_claim_why", { n: RW.claim.days }))}</p>${this.field(s, "receipt", "rw_f_receipt", "RC7KMNPQ")}<div class="actions">${this.btn(`claim:${s.id}`, "rw_get", this.say(s.name))}</div>`);
    const paper = fold("rw_st_card_yes", `${this.field(s, "card", "rw_st_card", "ABCD-EFGH-JKMN")}<div class="actions">${this.btn(`card:${s.id}`, "rw_st_card_yes", this.say(s.name))}</div>`);
    const causes = !O.causes.size || !own ? "" : fold("rw_causes", `${this.field(s, "causen", "rw_col_points", "20", "numeric")}${list([...O.causes].map(([k, c]) => `<li><strong>${e(this.say(c.name))}</strong><span class="note">${e(t("rw_cause_worth", { money: this.c.money(roWorth(100, c.per_100)) }))}</span>${this.btn(`cause:${s.id}:${k}`, "rw_give", this.say(c.name))}</li>`))}`);
    return `${offers}${challenges}${friend}${claim}${paper}${causes}`;
  }

  private said(r: RwRes, word: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(rwWhy(r.why)) }; return r.ok; }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", id = "", x = ""] = a.slice(this.c.prefix.length).split(":"), s = this.shops.find((q) => q.id === id), sure = this.sure === id; this.note = null; this.sure = ""; this.at = id; if (!s || k === "stay") return true;
    const R = s.R, d = this.c.today(), me = this.me, f = (key: string): string => (this.f[`${id}:${key}`] ?? "").trim(); if (k === "leave" && !sure) { this.sure = id; return true; } if (!this.c.online()) { this.said({ ok: false, why: "offline" }, ""); return true; }
    if (k === "standno") { this.stand = null; this.at = ""; return true; }
    switch (k) {
      case "standyes": { const c = this.stand; this.stand = null; this.at = ""; if (c && this.said(R.join(me, "", true, d), "rw_st_done")) this.c.sayYes?.(c.code); break; }
      case "card": { const c = rsClean(f("card")); if (this.said(c ? (this.c.keepCard?.(id, c) ?? { ok: false, why: "code" }) : { ok: false, why: "code" }, "rw_saved")) delete this.f[`${id}:card`]; break; }
      case "get": { const r = (s.O ?? R).redeem(me, x, d); this.said(r, "rw_got"); break; }
      case "joinch": this.said(s.O!.joinChallenge(me, x, d), "rw_saved"); break; case "invite": { const c = this.c.code?.() ?? "SMPL2345"; if (this.said(s.O!.invite(me, d, c), "rw_saved")) this.code[id] = c; break; }
      case "claim": { const r = s.O!.claim(me, f("receipt"), d); if (this.said(r, "rw_sold", { n: r.n ?? 0 })) delete this.f[`${id}:receipt`]; break; }
      case "cause": { const n = /^\d{1,9}$/.test(asciiDigits(f("causen"))) ? Number(asciiDigits(f("causen"))) : 0; if (!n) { this.said({ ok: false, why: "number" }, ""); break; } if (this.said(s.O!.toCause(me, x, n, d), "rw_saved", { n })) delete this.f[`${id}:causen`]; break; }
      case "club": this.said(R.askClub(me, x as "month"), "rw_club_sent"); break;
      case "birthday": { const md = `${f("month")}-${f("day")}`; this.said(rwBirthdayOk(md) ? R.setBirthday(me, md, true, d) : { ok: false, why: "day" }, "rw_saved"); break; } case "nobirthday": this.said(R.setBirthday(me, "", false, d), "rw_saved"); break;
      case "startfam": this.said(R.startFamily(me), "rw_family_made"); break; case "ask": if (this.said(R.askFamily(me, f("ask").toUpperCase()), "rw_family_sent")) delete this.f[`${id}:ask`]; break; case "joinfam": this.said(R.joinFamily(me, true), "rw_saved"); break; case "nofam": R.joinFamily(me, false); this.note = { ok: true, text: this.t("rw_saved") }; break; case "leavefam": this.said({ ok: R.leaveFamily(me) }, "rw_saved"); break;
      case "give": { const n = /^\d{1,9}$/.test(asciiDigits(f("n"))) ? Number(asciiDigits(f("n"))) : 0; if (!n) { this.said({ ok: false, why: "number" }, ""); break; } if (this.said(R.give(me, f("to").toUpperCase(), n, d), "rw_sold", { n })) { delete this.f[`${id}:to`]; delete this.f[`${id}:n`]; } break; }
      case "leave": R.leave(me); this.at = ""; this.note = { ok: true, text: this.t("rw_left", { shop: this.say(s.name) }) }; break;
    }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith(this.c.prefix)) return false; this.f[key.slice(this.c.prefix.length)] = value; return true; }
}

/** The wallet's papers (catalog/person-side.v1.json wallet; services/person_side.py wallet and drop): the person's own copies of receipts,
 *  warranties and tickets. A shop never sees who keeps what; deleting asks once. */
export interface RwPaper { id: string; kind: "receipt" | "warranty" | "ticket"; shop: string; what: string; day: string; until?: string }
export class MyPapers {
  private sure = ""; private why = "";
  constructor(private readonly c: Omit<RwLook, "money">, public rows: RwPaper[]) {}
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k, id = ""] = a.slice(this.c.prefix.length).split(":"), sure = this.sure === id; this.sure = ""; this.why = "";
    if (k === "drop") { if (!sure) this.sure = id; else if (!this.c.online()) this.why = "rw_why_offline"; else this.rows = this.rows.filter((r) => r.id !== id); } return true;
  }
  html(): string {
    const { t } = this.c, d = this.c.today(), day = (x: string): string => rwDay(this.c.lang(), x), line = (r: RwPaper): string => (r.kind === "receipt" ? t("rw_kept_receipt", { day: day(r.day) }) : r.kind === "ticket" ? t("rw_kept_ticket", { day: day(r.day) }) : t(r.until! >= d ? "rw_kept_warranty" : "rw_kept_over", { day: day(r.until!) }));
    const b = (act: string, word: string, r: RwPaper): string => `<button type="button" class="secondary" data-act="${rwEsc(`${this.c.prefix}${act}:${r.id}`)}" aria-label="${rwEsc(`${t(word)}: ${rwSay(t, r.what)}`)}"><span>${rwEsc(t(word))}</span></button>`;
    return `${this.why ? noticeHtml(t, { level: "error", text: t(this.why), how: t("fd_go_online") }) : ""}${this.rows.length ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${[...this.rows].sort((x, y) => (x.day < y.day ? 1 : -1)).map((r) => `<li><strong>${rwEsc(`${rwSay(t, r.what)} · ${rwSay(t, r.shop)}`)}</strong><span class="note">${rwEsc(line(r))}</span>${this.sure === r.id ? `<span class="rw-sure">${rwEsc(t("rw_kept_sure"))}</span>${b("drop", "rw_kept_drop", r)}${b("keep", "rw_kept_keep", r)}` : b("drop", "rw_kept_drop", r)}</li>`).join("")}</ul>` : `<p class="muted">${rwEsc(t("rw_kept_none"))}</p>`}<p class="note">${rwEsc(t("rw_kept_rule"))}</p>`;
  }
}
export const rwPapers = (day: string): RwPaper[] => [{ id: "k1", kind: "receipt", shop: "rw_s_shop", what: "R-1103", day: rwAddDays(day, -3) }, { id: "k2", kind: "warranty", shop: "rw_s_homeshop", what: "rw_s_kettle", day: rwAddDays(day, -200), until: rwAddDays(day, 165) }, { id: "k3", kind: "ticket", shop: "rw_s_hall", what: "rw_s_concert", day: rwAddDays(day, 9) }];
