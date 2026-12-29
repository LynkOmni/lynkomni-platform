/** LynkBet for the customer (BETTING UPDATE 86; build section 9): preparing a bet on LynkKiosk, a person's own tickets, limits and breaks in
 *  their account, and the shop's board on LynkDScreen. Nothing here is a bet: a code only holds picks, the money is paid at the counter and
 *  the licensed operator decides every bet, result and amount. No credit, no offers, nothing about betting before staff checked the age, and
 *  nothing is prepared without internet. Money is whole minor units. It brings in no other service. Every name starts with "bf". */
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { BETTING } from "./betting.generated.js";
import { BET_SCALE, betLines, betOddsText, betPossibleWin, betTotalOdds } from "./betting.js";

const bslEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export type BfSide = "home" | "draw" | "away";
export interface BfGame { id: string; n: number; odds: Record<BfSide, number>; starts: number; score: string | null }
export interface BfCode { code: string; until: number; picks: { game: string; pick: BfSide }[]; together: boolean; stake: number; due: number }
export type BfAnswer = "not_valid" | "already_paid" | "pending" | "lost" | "expired" | "pay";
export interface BfTicket { code: string; operator: number; answer: BfAnswer; stake: number; amount: number; until: number }
export interface BfAsk { what: "limit" | "break" | "exclude"; value: number; state: "sent" | "confirmed"; until: number | null }
const BF_SIDES: readonly BfSide[] = ["home", "draw", "away"], BF_DAY = 86_400;

export class LiveBetSelf {
  picks: { game: string; pick: BfSide }[] = []; together = true; stake = 0; code: BfCode | null = null; kept: BfTicket[] = []; tell = false; asks: BfAsk[] = [];
  allowed = false; private from = 0;
  constructor(readonly games: readonly BfGame[], private readonly known: readonly BfTicket[], readonly amounts: readonly number[], readonly adult: number, private readonly now: () => number, private readonly random: () => string) { this.stake = amounts[0] ?? 0; }
  /** Staff at the counter checked the person's age. The next person starts closed again. */
  open(): void { this.allowed = true; this.from = this.now(); }
  close(): void { this.allowed = false; this.picks = []; this.code = null; this.together = true; this.stake = this.amounts[0] ?? 0; this.from = 0; }
  /** Every 30 minutes the screen stops and asks, whatever the person is doing. */
  get minutes(): number { return this.from ? Math.floor((this.now() - this.from) / 60) : 0; }
  get pause(): boolean { return this.allowed && this.minutes >= BETTING.kiosk_reminder_minutes; }
  goOn(): void { this.from = this.now(); }
  /** Time that passed while the screen stayed open (a kiosk that slept, and the review panel). */
  waited(seconds: number): void { this.from -= seconds; }
  /** One pick for each game; the same pick again takes it off; a game that has started takes none. */
  pick(game: string, side: BfSide): void {
    const g = this.games.find((x) => x.id === game); if (!g || g.starts <= this.now()) throw new Error("started"); const had = this.picks.find((p) => p.game === game);
    this.picks = this.picks.filter((p) => p.game !== game); if (had?.pick !== side) this.picks.push({ game, pick: side });
  }
  odds(p: { game: string; pick: BfSide }): number { return this.games.find((g) => g.id === p.game)!.odds[p.pick]; }
  sums(): { lines: number; due: number; total: number; win: number } {
    if (!this.picks.length) return { lines: 0, due: 0, total: BET_SCALE, win: 0 }; const all = this.picks.map((p) => this.odds(p)), one = this.together && all.length > 1, lines = betLines(one ? "multiple" : "single", all.map(() => 1));
    return { lines, due: lines * this.stake, total: betTotalOdds(all), win: one ? betPossibleWin(this.stake, all) : all.reduce((a, o) => a + betPossibleWin(this.stake, [o]), 0) };
  }
  /** The code the counter opens: picks only, for a few days. It needs the internet, an open screen and a clear break. */
  make(online: boolean): BfCode {
    if (!this.allowed) throw new Error("age"); if (!online) throw new Error("offline"); if (this.away) throw new Error("break"); if (!this.picks.length) throw new Error("picks"); if (!this.amounts.includes(this.stake)) throw new Error("amount");
    return (this.code = { code: this.random(), until: this.now() + BETTING.booking_code.days * BF_DAY, picks: this.picks.map((p) => ({ ...p })), together: this.together && this.picks.length > 1, stake: this.stake, due: this.sums().due });
  }
  /** What the operator says about a ticket. An amount above the shop's own limit is the shop's matter, so the person only reads that it won. */
  check(code: string): BfTicket { const c = code.toUpperCase().replace(/[^A-Z0-9]/g, ""); return this.known.find((k) => k.code === c) ?? { code: c, operator: 0, answer: "not_valid", stake: 0, amount: 0, until: 0 }; }
  keep(code: string): BfTicket { const k = this.check(code); if (k.answer === "not_valid") throw new Error("not_valid"); this.kept = [k, ...this.kept.filter((x) => x.code !== k.code)]; return k; }
  drop(code: string): void { this.kept = this.kept.filter((x) => x.code !== code); }
  /** A limit, a break or stopping goes to the operator, which checks every bet; only its answer makes it count, and nothing here undoes one. */
  ask(what: BfAsk["what"], value: number, online: boolean): BfAsk {
    if (!online) throw new Error("offline"); if (!Number.isSafeInteger(value) || (what === "limit" && value <= 0) || (what === "break" && !(BETTING.time_out_days as readonly number[]).includes(value))) throw new Error("amount");
    const a: BfAsk = { what, value, state: "sent", until: what === "break" ? this.now() + value * BF_DAY : null }; this.asks = [a, ...this.asks.filter((x) => x.what !== what)]; return a;
  }
  answered(a: BfAsk): void { a.state = "confirmed"; }
  get away(): BfAsk | null { return this.asks.find((a) => a.what === "exclude" || (a.what === "break" && a.until !== null && a.until > this.now())) ?? null; }
}
/** Sample games and tickets: every name says Sample and every figure is invented. */
export function bfSample(now: () => number, unit: number, adult: number): LiveBetSelf {
  const at = Math.floor(now() / 900) * 900, o = (h: number, d: number, a: number): Record<BfSide, number> => ({ home: h, draw: d, away: a });
  const games: BfGame[] = [{ id: "g1", n: 1, odds: o(2150, 3200, 3400), starts: at + 5400, score: null }, { id: "g2", n: 2, odds: o(1750, 3500, 4600), starts: at + 9000, score: null }, { id: "g3", n: 3, odds: o(2600, 3100, 2700), starts: at + 16_200, score: null }, { id: "g4", n: 4, odds: o(1900, 3300, 4100), starts: at - 9000, score: "2 : 1" }, { id: "g5", n: 5, odds: o(3100, 3200, 2300), starts: at - 12_600, score: "0 : 0" }];
  const k = (code: string, answer: BfAnswer, stake: number, amount: number, days: number): BfTicket => ({ code, operator: 1, answer, stake: stake * unit, amount: amount * unit, until: at + days * BF_DAY });
  return new LiveBetSelf(games, [k("SAMPLEWIN1", "pay", 5, 32, 41), k("SAMPLEWAIT", "pending", 10, 0, 45), k("SAMPLELOST", "lost", 2, 0, 38), k("SAMPLEPAID", "already_paid", 5, 14, 30), k("SAMPLEOLD1", "expired", 5, 20, -3)], [2, 5, 10, 20].map((n) => n * unit), adult, now, () => Array.from({ length: 8 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[Math.floor(Math.random() * 30)]).join(""));
}

export interface BfLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; money: (n: number) => string; when: (s: number) => string; hour: (s: number) => string; days: (n: number) => string; lang: () => string; online: () => boolean; ready: () => boolean; chip: (s: "sent" | "confirmed") => string; draw: () => void; prefix: string; classes: { primary: string; secondary: string } }
type BfPage = "wait" | "games" | "code" | "check" | "safer" | "mine";
/** The screens. The kiosk starts at "wait" and hands its code to the slot; the account starts at "mine" and never waits, because an account is
 *  only ever an adult's. */
export class BetSelfView {
  page: BfPage; typed = ""; got: BfTicket | null = null; bad = ""; limit = ""; number: string; private timers: number[] = [];
  constructor(readonly k: LiveBetSelf, private readonly d: BfLook, readonly own: boolean) { this.page = own ? "mine" : "wait"; this.number = String(100 + Math.floor(Math.random() * 900)); if (own) k.open(); }
  private btn(act: string, label: string, o: { main?: boolean; on?: boolean; off?: string; sub?: string } = {}): string {
    return `<button type="button" class="${o.main ? this.d.classes.primary : this.d.classes.secondary}" data-act="${this.d.prefix}${act}"${o.on === undefined ? "" : ` aria-pressed="${o.on}"`}${o.off ? ` disabled data-why="${bslEsc(o.off)}"` : ""}>${o.sub ? `<span class="bf-two"><span>${bslEsc(label)}</span><b dir="ltr">${bslEsc(o.sub)}</b></span>` : `<span>${bslEsc(label)}</span>`}</button>`;
  }
  private note(text: string, icon = "ui-info"): string { return `<p class="bf-note"><span class="ic" aria-hidden="true">${this.d.icon(icon)}</span><span>${bslEsc(text)}</span></p>`; }
  private oops(): string {
    const b = this.bad; return !b ? "" : noticeHtml(this.d.t, b === "bf_slip_empty" || b === "bf_started" ? { level: "info", text: this.d.t(b) } : { level: "error", text: this.d.t(b), field: "bfCode", how: this.d.t(b === "bf_needs_net" ? "fd_go_online" : "fd_type_again") });
  }
  html(): string {
    const { t } = this.d; if (!this.d.ready()) return `<div class="bf">${this.note(t("bf_coming"))}</div>`;
    if (!this.own && this.k.pause) return `<div class="bf bf-mid"><h3>${bslEsc(t("bf_remind_head", { n: this.k.minutes }))}</h3><p>${bslEsc(t("bf_remind"))}</p>${this.help()}<div class="bf-row">${this.btn("stop", t("bf_stop"), { main: true })}${this.btn("goon", t("bf_go_on"))}</div></div>`;
    const tabs: [BfPage, string][] = this.own ? [["mine", t("bf_mine")], ["games", t("bf_prepare")], ["safer", t("bf_safer")]] : [["games", t("bf_prepare")], ["check", t("bf_check")], ["safer", t("bf_safer")]];
    const now = this.page === "code" || this.page === "wait" ? "games" : this.page;
    return `<div class="bf"><div class="bf-row bf-tabs">${tabs.map(([p, w]) => this.btn(`page:${p}`, w, { on: now === p })).join("")}</div>${this.page === "check" ? this.checkHtml() : this.page === "safer" ? this.saferHtml() : this.page === "mine" ? this.mineHtml() : this.page === "code" && this.k.code ? this.codeHtml(this.k.code) : this.k.allowed ? this.gamesHtml() : this.waitHtml()}</div>`;
  }
  private help(): string { return this.note(`${this.d.t("bf_help")} ${this.d.t("bf_help_line")}`, "ui-phone"); }
  private waitHtml(): string { const { t } = this.d; return `<div class="bf-mid"><h3>${bslEsc(t("bf_wait_head"))}</h3><p class="bf-num" dir="ltr">${bslEsc(this.number)}</p><p>${bslEsc(t("bf_wait"))}</p>${this.note(t("bf_age", { age: this.k.adult }))}</div>`; }
  private gamesHtml(): string {
    const { t, money } = this.d, k = this.k, s = k.sums(), open = k.games.filter((g) => !g.score && g.starts > this.now()), away = k.away;
    if (away) return this.note(away.until ? t("bf_away_until", { date: this.d.when(away.until) }) : t("bf_exclude")) + this.help();
    const side = (g: BfGame, x: BfSide): string => this.btn(`pick:${g.id}:${x}`, t(`bf_${x}`), { on: k.picks.some((p) => p.game === g.id && p.pick === x), sub: betOddsText(g.odds[x]) });
    return `${this.d.online() ? "" : this.note(t("bf_offline"), "ui-offline")}<p class="bf-small">${bslEsc(t("bf_sample", { n: 1 }))}</p><h3>${bslEsc(t("bf_games"))}</h3>${open.map((g) => `<div class="bf-game"><div class="bf-line"><strong>${bslEsc(t("bf_game", { n: g.n }))}</strong><span>${bslEsc(this.d.hour(g.starts))}</span></div><div class="bf-odds">${BF_SIDES.map((x) => side(g, x)).join("")}</div></div>`).join("")}
      <h3>${bslEsc(t("bf_slip"))}</h3>${k.picks.length ? `${k.picks.length > 1 ? `<div class="bf-row">${this.btn("together", t("bf_all"), { on: k.together })}${this.btn("apart", t("bf_each"), { on: !k.together })}</div>` : ""}<p class="bf-small">${bslEsc(t(k.together || k.picks.length < 2 ? "bf_stake" : "bf_stake_each"))}</p><div class="bf-row">${k.amounts.map((a) => this.btn(`stake:${a}`, money(a), { on: k.stake === a })).join("")}</div>
      <dl class="bf-sum">${k.together && k.picks.length > 1 ? `<div><dt>${bslEsc(t("bf_total_odds"))}</dt><dd dir="ltr">${bslEsc(betOddsText(s.total))}</dd></div>` : ""}<div><dt>${bslEsc(t("bf_possible"))}</dt><dd>${bslEsc(money(s.win))}</dd></div><div><dt>${bslEsc(t("bf_due"))}</dt><dd><strong>${bslEsc(money(s.due))}</strong></dd></div></dl>` : `<p>${bslEsc(t("bf_slip_empty"))}</p>`}${this.oops()}
      ${this.btn("make", t("bf_get"), { main: true, ...(!this.d.online() ? { off: t("bf_offline") } : k.picks.length ? {} : { off: t("bf_slip_empty") }) })}${this.note(t("bf_not_yet"))}`;
  }
  private codeHtml(c: BfCode): string {
    const { t } = this.d; return `<div class="bf-mid"><h3>${bslEsc(t("bf_code_head"))}</h3>${this.own ? copyFieldHtml(t, { name: t("bf_code_head"), value: c.code, shown: `${c.code.slice(0, 4)} ${c.code.slice(4)}` }) : `<p class="bf-num" dir="ltr">${bslEsc(`${c.code.slice(0, 4)} ${c.code.slice(4)}`)}</p>`}${this.own ? "" : `<p>${bslEsc(t("bf_code_printed"))}</p>`}<p>${bslEsc(t("bf_not_yet"))}</p><dl class="bf-sum"><div><dt>${bslEsc(t("bf_due"))}</dt><dd><strong>${bslEsc(this.d.money(c.due))}</strong></dd></div></dl><p class="bf-small">${bslEsc(t("bf_code_days", { date: this.d.when(c.until) }))}</p><div class="bf-row">${this.own ? this.btn("again", t("bf_change"), { main: true }) : this.btn("stop", t("bf_stop"), { main: true }) + this.btn("again", t("bf_change"))}</div></div>`;
  }
  /** What the slot prints on the kiosk: the code, the games and what to pay at the counter. */
  slip(): string[] | null { const c = this.k.code, { t } = this.d; return this.page === "code" && c && !this.own ? [`${c.code.slice(0, 4)} ${c.code.slice(4)}`, ...c.picks.map((p) => `${t("bf_game", { n: this.k.games.find((g) => g.id === p.game)!.n })}: ${t(`bf_${p.pick}`)}`), `${t("bf_due")}: ${this.d.money(c.due)}`, t("bf_not_yet"), t("bf_age", { age: this.k.adult }), `${t("bf_help")} ${t("bf_help_line")}`] : null; }
  private says(k: BfTicket): string { const { t } = this.d; return k.answer === "pay" ? `${t("bf_a_pay", { amount: this.d.money(k.amount) })} ${t("bf_a_where")}` : t(`bf_a_${k.answer}`); }
  private typedHtml(act: string, word: string): string { const { t } = this.d; return `<label class="bf-field" for="bfCode"><span>${bslEsc(t("bf_typed"))}</span><input id="bfCode" data-in="${this.d.prefix}code" value="${bslEsc(this.typed)}" placeholder="SAMPLEWIN1" autocomplete="off" autocapitalize="characters" dir="ltr" maxlength="24"></label>${this.oops()}${this.btn(act, word, { main: true, ...(this.d.online() ? {} : { off: t("bf_needs_net") }) })}`; }
  private checkHtml(): string { return `<h3>${bslEsc(this.d.t("bf_check"))}</h3>${this.typedHtml("check", this.d.t("bf_check"))}${this.got ? `<div class="bf-game" role="status"><p dir="ltr">${bslEsc(this.got.code)}</p><p><strong>${bslEsc(this.says(this.got))}</strong></p></div>` : ""}`; }
  /** The shop's public page (shop.lynkomni.com/(username)/betting): who it is, whom it serves, a ticket check and where to prepare a bet. It
   *  shows no games, no odds and no offer. */
  shopHtml(s: { name: string; handle: string; address: string; hours: string; phone: string; operators: { name: string; licence: string }[] }): string {
    const { t } = this.d, line = (k: string, v: string): string => `<div><dt>${bslEsc(t(k))}</dt><dd><bdi>${bslEsc(v)}</bdi></dd></div>`;
    return `<div class="bf"><header><h1><bdi>${bslEsc(s.name)}</bdi></h1><p class="bf-small" dir="ltr">@${bslEsc(s.handle)}</p></header>${this.d.ready() ? `<dl class="bf-sum">${line("bf_shop_where", s.address)}${line("bf_shop_hours", s.hours)}${line("bf_shop_desk", s.phone)}</dl>
      <h3>${bslEsc(t("bf_shop_operators"))}</h3><dl class="bf-sum">${s.operators.map((o) => `<div><dt>${bslEsc(o.name)}</dt><dd>${bslEsc(t("bf_licence", { number: o.licence }))}</dd></div>`).join("")}</dl>${this.checkHtml()}
      <h3>${bslEsc(t("bf_prepare"))}</h3><p>${bslEsc(t("bf_ahead"))}</p><p dir="ltr"><strong>account.lynkomni.com/bets</strong></p>${this.note(t("bf_age", { age: this.k.adult }))}${this.help()}` : this.note(t("bf_coming"))}</div>`;
  }
  private mineHtml(): string {
    const { t } = this.d, k = this.k; return `${k.kept.length ? k.kept.map((x) => `<div class="bf-game"><div class="bf-line"><strong dir="ltr">${bslEsc(x.code)}</strong><span>${bslEsc(t("bf_sample", { n: x.operator }))}</span></div><p><strong>${bslEsc(this.says(x))}</strong></p><p class="bf-small">${bslEsc(t("bf_until", { date: this.d.when(x.until) }))}</p><div class="bf-row">${this.btn(`drop:${x.code}`, t("bf_drop"))}</div></div>`).join("") : `<p>${bslEsc(t("bf_none"))}</p>`}
      <h3>${bslEsc(t("bf_keep"))}</h3>${this.typedHtml("keep", t("bf_keep"))}<label class="bf-tick"><input type="checkbox" data-in="${this.d.prefix}tell" ${k.tell ? "checked" : ""}> <span>${bslEsc(t("bf_tell"))}</span></label>${this.note(t("bf_paper"))}`;
  }
  private saferHtml(): string {
    const { t } = this.d, k = this.k, off = this.d.online() ? {} : { off: t("bf_needs_net") }, asked = (a: BfAsk): string => `<div class="bf-line"><span>${bslEsc(a.what === "limit" ? `${t("bf_limit")}: ${this.d.money(a.value)}` : a.what === "break" ? `${t("bf_break")}: ${this.d.days(a.value)}` : t("bf_stop_betting"))}</span>${this.d.chip(a.state)}</div>`;
    return `${this.note(t("bf_age", { age: k.adult }))}${this.help()}${this.own ? `${k.asks.length ? `<div class="bf-game">${k.asks.map(asked).join("")}</div>` : ""}<h3>${bslEsc(t("bf_limit"))}</h3><div class="bf-row">${k.amounts.map((a) => this.btn(`limit:${a * 5}`, this.d.money(a * 5), off)).join("")}</div><h3>${bslEsc(t("bf_break"))}</h3><div class="bf-row">${BETTING.time_out_days.map((n) => this.btn(`break:${n}`, this.d.days(n), off)).join("")}</div><h3>${bslEsc(t("bf_stop_betting"))}</h3><p>${bslEsc(t("bf_exclude"))}</p><div class="bf-row">${this.page === "safer" && this.bad === "bf_sure" ? this.btn("exclude:yes", t("bf_sure"), { main: true, ...off }) : this.btn("exclude:ask", t("bf_stop_betting"), off)}</div>${this.note(t("bf_operator_keeps"))}` : this.note(t("bf_limits_where"))}`;
  }
  private now(): number { return Math.floor(Date.now() / 1000); }
  /** Staff at the counter tapped "age checked" for this number. */
  staffOpened(): void { this.k.open(); this.page = "games"; }
  input(name: string, value: string, checked = false): void { const n = name.slice(this.d.prefix.length); if (n === "code") this.typed = value; else if (n === "tell") this.k.tell = checked; }
  quiet(): void { for (const x of this.timers) window.clearTimeout(x); this.timers = []; }
  doAct(a: string): void {
    const [w = "", x = "", y = ""] = a.slice(this.d.prefix.length).split(":"), k = this.k; const was = this.bad; this.bad = "";
    try {
      if (w === "page") { this.page = x as BfPage; this.got = null; } else if (w === "pick") k.pick(x, y as BfSide); else if (w === "stake") k.stake = Number(x); else if (w === "together" || w === "apart") k.together = w === "together";
      else if (w === "make") { k.make(this.d.online()); this.page = "code"; } else if (w === "again") this.page = "games"; else if (w === "goon") k.goOn(); else if (w === "stop") { k.close(); this.page = "wait"; }
      else if (w === "check") { if (this.typed.trim()) this.got = k.check(this.typed); else this.bad = "bf_typed_first"; } else if (w === "keep") { if (!this.typed.trim()) this.bad = "bf_typed_first"; else { k.keep(this.typed); this.typed = ""; } } else if (w === "drop") k.drop(x);
      else if (w === "exclude" && x === "ask" && was !== "bf_sure") this.bad = "bf_sure"; else if (w === "limit" || w === "break" || w === "exclude") { const s = k.ask(w, w === "exclude" ? 1 : Number(x), this.d.online()); this.timers.push(window.setTimeout(() => { k.answered(s); this.d.draw(); }, 1500)); }
    } catch (e) { const m = (e as Error).message; this.bad = m === "offline" ? "bf_needs_net" : m === "not_valid" ? "bf_a_not_valid" : m === "started" ? "bf_started" : "bf_slip_empty"; }
  }
}
/** The board inside the shop: the operator's games still to come with their odds, and the last results. Always the age line and the help line,
 *  never an offer. */
export function bfBoardHtml(k: LiveBetSelf, d: Pick<BfLook, "t" | "hour" | "online">, now: number): string {
  const { t } = d, next = k.games.filter((g) => !g.score && g.starts > now), done = k.games.filter((g) => g.score);
  return `<div class="bf-board"><div class="bf-cols"><section><h2>${bslEsc(t("bf_games"))}</h2><table><thead><tr><th scope="col">${bslEsc(t("bf_starts"))}</th><th scope="col"></th>${BF_SIDES.map((s) => `<th scope="col">${bslEsc(t(`bf_${s}`))}</th>`).join("")}</tr></thead><tbody>${next.map((g) => `<tr><td>${bslEsc(d.hour(g.starts))}</td><th scope="row">${bslEsc(t("bf_game", { n: g.n }))}</th>${BF_SIDES.map((s) => `<td dir="ltr"><b>${d.online() ? bslEsc(betOddsText(g.odds[s])) : "–"}</b></td>`).join("")}</tr>`).join("")}</tbody></table></section>
    <section><h2>${bslEsc(t("bf_results"))}</h2><table><tbody>${done.map((g) => `<tr><th scope="row">${bslEsc(t("bf_game", { n: g.n }))}</th><td dir="ltr"><b>${bslEsc(g.score!)}</b></td></tr>`).join("")}</tbody></table></section></div><p>${bslEsc(t(d.online() ? "bf_odds_move" : "bf_board_offline"))}</p><p><strong>${bslEsc(t("bf_age", { age: k.adult }))}</strong> ${bslEsc(t("bf_help"))} ${bslEsc(t("bf_help_line"))}</p></div>`;
}
