/** Finding, looking at and buying a course (LynkAcademy, every option on screen, piece 1; rules in catalog/academy.v1.json shop and market):
 *  the list with its topics and filters, a course's own page with its free lessons, buying for oneself, as a present or for a team, codes,
 *  the courses a person bought with their money back, places and codes, a review and a report. Money rules are ts/src/academyshop.ts; the
 *  payment page is the host's shared one. Words: web/academy (prefix cs_) and web/market. Every name here starts with "cs". */
import { ACADEMY_RULES } from "./academy.generated.js";
import { acPrint, acTidy } from "./academy.js";
import { CpPlayer } from "./acplay.js";
import type { AcMedia } from "./academylive.js";
import { LiveCourseShop } from "./academyshop.js";
import type { AsOffer, AsOrder } from "./academyshop.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

const CSR = ACADEMY_RULES.shop, CSM = ACADEMY_RULES.market;
export interface CsLesson { title: string; kind: string; minutes: number; free: boolean; text?: string }
/** What a course says about itself: from its seller, looked at by a person at LynkOmni. */
export interface CsInfo { offer: string; topic: string; level: string; lang: string; learn: string[]; needs: string[]; who: string[]; teacher: { name: string; about: string }; handle: string; shop: string; lessons: CsLesson[]; changed: string; certificate: boolean; /** a short film about the course */ film?: AcMedia }
export interface CsFilters { topic: string; level: string; lang: string; long: string; free: boolean; stars: number }
export const csNone = (): CsFilters => ({ topic: "", level: "", lang: "", long: "", free: false, stars: 0 });
export const csMinutes = (c: CsInfo): number => c.lessons.reduce((a, l) => a + l.minutes, 0);
export const csLong = (minutes: number): string => (minutes <= CSR.long.short ? "short" : minutes <= CSR.long.middle ? "middle" : "long");

/** The courses that fit, best match first. No course can pay for its place, so nothing about money is asked here. */
export function csFind(L: LiveCourseShop, all: readonly CsInfo[], query: string, f: CsFilters, sort: string, say: (s: string) => string, topic: (id: string) => string): CsInfo[] {
  const words = acTidy(query).split(" ").filter(Boolean).slice(0, 8), out: { c: CsInfo; o: AsOffer; score: number; stars: number }[] = [];
  for (const c of all) {
    const o = L.offer(c.offer); if (!o || o.state !== "on_sale") continue; const st = L.stars(o.id).tenths ?? 0, title = acTidy(say(o.title)), rest = acTidy([say(o.about), topic(c.topic), c.teacher.name, ...c.learn.map(say), ...c.lessons.map((l) => say(l.title))].join(" "));
    if ((f.topic && c.topic !== f.topic) || (f.level && c.level !== f.level) || (f.lang && c.lang !== f.lang) || (f.long && csLong(csMinutes(c)) !== f.long) || (f.free && o.price) || (f.stars && st < f.stars * 10)) continue;
    let score = 0; if (!words.every((w) => { const n = title.includes(w) ? 3 : rest.includes(w) ? 1 : 0; score += n; return n > 0; })) continue; out.push({ c, o, score, stars: st });
  }
  const by: Record<string, (a: (typeof out)[number], b: (typeof out)[number]) => number> = { best: (a, b) => b.score - a.score || b.stars - a.stars, newest: (a, b) => (a.c.changed < b.c.changed ? 1 : a.c.changed > b.c.changed ? -1 : 0), rating: (a, b) => b.stars - a.stars, price_low: (a, b) => a.o.price - b.o.price };
  return out.sort((a, b) => (by[sort] ?? by["best"]!)(a, b) || (a.o.id < b.o.id ? -1 : 1)).map((x) => x.c);
}

export type CsStep = "review" | "waiting" | "done" | "failed";
export interface CsLook {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; num: (n: number) => string; money: (minor: number, currency: string) => string; today: () => string; online: () => boolean; ready: () => boolean;
  /** The payment itself, drawn by the shared pay page. */ pay: (step: CsStep, v: { name: string; handle: string; what: string; amount: string }) => string;
  /** Asks the licensed partner; its answer comes back later. */ ask: (order: AsOrder, answer: (paid: boolean) => void) => void; redraw: () => void; draw: (n: number) => number;
  /** Where a bought course is learned. */ learn: () => string; aloud?: (id: string, text: string) => string; /** The page around it already shows a way back. */ way?: () => boolean; note: (type: string, id: string) => void;
}
type CsPlace = { at: "list" } | { at: "course" | "buy" | "pay" | "review" | "report"; id: string } | { at: "lesson"; id: string; n: number } | { at: "mine" };
const csEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Letters and digits nobody mixes up. */
const CS_LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const csLetter = (c: string): string => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

export class CourseShopView {
  place: CsPlace = { at: "list" }; query = ""; filters = csNone(); sort = "best"; open = false; kind: "self" | "gift" | "seats" = "self"; places = 5; code = ""; typed = ""; gift = ""; step: CsStep = "review"; saved = new Set<string>(); stars = 0; text = ""; why = ""; person = "";
  private said: { ok: boolean; text: string; how?: string } | null = null; private order = ""; /** Codes of presents, shown once to the buyer and kept only as prints. */ private given = new Map<string, string>(); private seen = new Map<string, string>();
  private readonly P: CpPlayer;
  constructor(readonly L: LiveCourseShop, readonly all: readonly CsInfo[], readonly me: string, private readonly c: CsLook) { this.P = new CpPlayer({ t: c.t, lang: c.lang, say: (s) => this.say(s), prefix: "cs:pl:", redraw: c.redraw }); }
  private t(k: string, v?: Record<string, string | number>): string { return this.c.t(k, v); }
  /** A sample's text is a word name and reads in the reader's language; what a seller typed shows as typed. */
  private say = (s: string): string => (/^(ac|cs)_[a-z0-9_]+$/.test(s) ? this.t(s) : s);
  private topic = (id: string): string => this.t(`cs_t_${id}`);
  private info(id: string): CsInfo { return this.all.find((x) => x.offer === id)!; }
  private day(d: string): string { const l = this.c.lang(); return new Intl.DateTimeFormat(l.startsWith("xx") ? "en" : l, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  private tongue(l: string): string { try { const n = new Intl.DisplayNames([this.c.lang().startsWith("xx") ? "en" : this.c.lang()], { type: "language" }).of(l) ?? l; return n.charAt(0).toLocaleUpperCase(this.c.lang().startsWith("xx") ? "en" : this.c.lang()) + n.slice(1); } catch { return l; } }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="cs:${csEsc(act)}"${more}>${csEsc(word)}</button>`; }
  private select(id: string, label: string, opts: readonly [string, string][], cur: string, sorted = true): string { return `<label class="cs-field" for="cs-${id}"><span>${csEsc(label)}</span><select id="cs-${id}" data-in="cs:${id}"${sorted ? ` data-order="alpha"` : ` data-order="fixed" data-why="time_size"`}>${opts.map(([v, w]) => `<option value="${csEsc(v)}"${v === cur ? " selected" : ""}${v === "" ? ` data-place="first"` : ""}>${csEsc(w)}</option>`).join("")}</select></label>`; }
  private box(id: string, label: string, hint: string, value: string, more = ""): string { return `<label class="cs-field" for="cs-${id}"><span>${csEsc(label)}</span><input id="cs-${id}" data-in="cs:${id}" value="${csEsc(value)}" placeholder="${csEsc(hint)}" autocomplete="off"${more}></label>`; }
  private saidHtml(): string { const s = this.said; return !s ? "" : s.ok ? noticeHtml(this.c.t, { level: "success", text: s.text, ...(s.how ? { how: s.how } : {}) }) : noticeHtml(this.c.t, { level: "error", text: s.text, how: s.how ?? this.t("fd_try_again") }); }
  private price(o: AsOffer): string { return o.price ? this.c.money(o.price, o.currency) : this.t("mk_free"); }
  private starsHtml(id: string): string { const s = this.L.stars(id); return `<span class="note">${csEsc(s.tenths === null ? this.t("mk_no_stars") : this.t("mk_stars", { stars: new Intl.NumberFormat(this.c.lang().startsWith("xx") ? "en" : this.c.lang(), { minimumFractionDigits: 1 }).format(s.tenths / 10), n: this.c.num(s.n) }))}</span>`; }
  private long(c: CsInfo): string { return this.t("cs_lessons", { n: this.c.num(c.lessons.length), m: this.c.num(csMinutes(c)) }); }
  private has(id: string): boolean { return this.L.orders.some((x) => x.offer === id && ["paid", "waiting"].includes(x.state) && x.opened.some((p) => p.person === this.me)); }
  /** The page's address below shop.lynkomni.com. */
  address(): string { const p = this.place; return p.at === "list" ? "/explore/courses" : p.at === "mine" ? "/explore/courses?step=mine" : `/${this.info(p.id).handle}/courses/${p.id}${p.at === "course" ? "" : p.at === "lesson" ? `?step=lesson-${p.n + 1}` : `?step=${p.at}`}`; }
  name(): string { const p = this.place; return p.at === "list" ? this.t("cs_title") : p.at === "mine" ? this.t("cs_mine") : this.say(this.L.offer(p.id)!.title); }
  /** The film about a course: it never starts by itself. */
  private film(c: CsInfo): string { if (!c.film) return ""; this.P.open(`film-${c.offer}`, c.film, "video"); return `<section class="cs-part"><h2>${csEsc(this.t("cs_film"))}</h2>${this.P.html()}</section>`; }
  go(place: CsPlace): void { this.P.close(); this.place = place; this.said = null; if (place.at === "buy") { this.kind = this.has(place.id) ? "gift" : "self"; this.code = ""; this.typed = ""; this.step = "review"; } if (place.at === "review") { const r = this.L.ratings.find((x) => x.offer === place.id && x.person === this.me); this.stars = r?.stars ?? 0; this.text = r?.words ?? ""; } if (place.at === "report") this.why = ""; }

  html(): string {
    const p = this.place, up = p.at === "list" || this.c.way?.() ? "" : `<div class="cs-acts">${this.btn(p.at === "course" || p.at === "mine" ? "list" : `open:${p.id}`, this.t(p.at === "course" || p.at === "mine" ? "cs_all" : "cs_back_course"), "link")}</div>`;
    const body = p.at === "list" ? this.list() : p.at === "mine" ? this.mine() : p.at === "course" ? this.course(p.id) : p.at === "lesson" ? this.lesson(p.id, p.n) : p.at === "buy" ? this.buy(p.id) : p.at === "pay" ? this.payPage(p.id) : p.at === "review" ? this.review(p.id) : this.reportPage(p.id);
    return `<div class="cs">${p.at === "pay" ? "" : up}${p.at === "pay" ? "" : this.saidHtml()}${body}</div>`;
  }
  private card(c: CsInfo): string {
    const o = this.L.offer(c.offer)!, title = this.say(o.title), kept = this.saved.has(o.id);
    return `<li class="cs-card"><button type="button" class="cs-open" data-act="cs:open:${csEsc(o.id)}"><strong>${csEsc(title)}</strong><span class="note">${csEsc(`${this.topic(c.topic)} · ${this.t(`cs_l_${c.level}`)}`)}</span><span class="note">${csEsc(`${this.long(c)} · ${this.tongue(c.lang)}`)}</span>${this.starsHtml(o.id)}<strong class="cs-price">${csEsc(this.has(o.id) ? this.t("cs_have") : this.price(o))}</strong></button><button type="button" class="link" data-act="cs:keep:${csEsc(o.id)}" aria-pressed="${kept}" aria-label="${csEsc(`${this.t(kept ? "mk_remove" : "mko_x_later")}: ${title}`)}">${csEsc(this.t(kept ? "mk_remove" : "mko_x_later"))}</button></li>`;
  }
  private cards(l: readonly CsInfo[]): string { return `<ul class="cs-cards" role="list" data-order="fixed" data-why="most_used">${l.map((c) => this.card(c)).join("")}</ul>`; }
  found(): CsInfo[] { return csFind(this.L, this.all, this.query, this.filters, this.sort, this.say, this.topic); }
  private list(): string {
    const t = this.c.t, l = this.found(), f = this.filters, lang = this.c.lang(), topics = menuOrder([...CSR.topics].map((x) => ({ id: x, label: this.topic(x) })), lang), langs = [...new Set(this.all.map((c) => c.lang))].map((x): [string, string] => [x, this.tongue(x)]), any: [string, string] = ["", t("mk_any")], on = Object.values(f).filter(Boolean).length, kept = this.all.filter((c) => this.saved.has(c.offer) && this.L.offer(c.offer)?.state === "on_sale");
    const filters = `<details class="cs-more"${this.open ? " open" : ""}><summary data-act="cs:filters">${csEsc(t("mk_filters"))}${on ? ` (${csEsc(this.c.num(on))})` : ""}</summary><div class="cs-grid">${this.select("sort", t("mk_sort"), CSR.sort.map((s): [string, string] => [s, t(`mk_s_${s}`)]), this.sort, false)}${this.select("level", t("cs_level"), [any, ...CSR.levels.map((x): [string, string] => [x, t(`cs_l_${x}`)])], f.level, false)}${this.select("lang", t("language"), [any, ...langs], f.lang)}${this.select("long", t("cs_long"), [any, ...(["short", "middle", "long"] as const).map((x): [string, string] => [x, t(`cs_g_${x}`)])], f.long, false)}${this.select("least", t("mk_rating"), [["0", t("mk_any")], ...CSR.stars_from.map((n): [string, string] => [String(n), t("cs_from_stars", { n: this.c.num(n) })])], String(f.stars), false)}</div><label class="cs-tick"><input type="checkbox" data-act="cs:free"${f.free ? " checked" : ""}><span>${csEsc(t("cs_free"))}</span></label>${on ? `<div class="cs-acts">${this.btn("clear", t("mk_clear"), "link")}</div>` : ""}</details>`;
    return `<h1>${csEsc(t("cs_title"))}</h1><form class="cs-find" data-form="cs:find" role="search"><label class="cs-field" for="cs-query"><span>${csEsc(t("cs_find"))}</span><input id="cs-query" type="search" data-in="cs:query" data-recents="courses" value="${csEsc(this.query)}" placeholder="${csEsc(t("cs_find_eg"))}" autocomplete="off" enterkeyhint="search"></label>${this.btn("find", t("mk_search"), "primary")}</form>
      <div class="cs-topics" role="group" aria-label="${csEsc(t("mk_categories"))}" data-order="alpha">${topics.map((x) => `<button type="button" class="chip" data-label="${csEsc(x.label)}" data-act="cs:topic:${x.id}" aria-pressed="${f.topic === x.id}">${csEsc(x.label)}</button>`).join("")}</div>${filters}
      <p class="note" role="status">${csEsc(t("cs_found", { n: this.c.num(l.length) }))}</p>${l.length ? this.cards(l) : `<div class="of-empty"><p>${csEsc(t("mk_none"))}</p><p class="note">${csEsc(t("mk_none_next"))}</p><div class="cs-acts">${this.btn("clear", t("mk_clear"))}</div></div>`}<p class="note">${csEsc(t("cs_fair"))}</p>
      ${kept.length ? `<section class="cs-part"><h2>${csEsc(t("mko_x_laters"))}</h2>${this.cards(kept)}</section>` : ""}<section class="cs-part"><h2>${csEsc(t("cs_have_code"))}</h2>${this.box("gift", t("cs_gift_code"), "K7Q2-M9XA", this.gift, ` data-must dir="ltr" autocapitalize="characters"`)}<div class="cs-acts">${this.btn("usecode", t("mk_open"))}${this.btn("mine", t("cs_mine"), "link")}</div></section>`;
  }
  private points(word: string, l: readonly string[], none = ""): string { return l.length ? `<section class="cs-part"><h2>${csEsc(this.t(word))}</h2><ul class="cs-points">${l.map((x) => `<li>${csEsc(this.say(x))}</li>`).join("")}</ul></section>` : none ? `<section class="cs-part"><h2>${csEsc(this.t(word))}</h2><p>${csEsc(this.t(none))}</p></section>` : ""; }
  private course(id: string): string {
    const t = this.c.t, o = this.L.offer(id)!, c = this.info(id), have = this.has(id), kept = this.saved.has(id), about = this.say(o.about), many = this.c.num(o.refundDays), rs = this.L.ratings.filter((r) => r.offer === id && r.shown && r.words), s = this.L.stars(id);
    const buy = `${have ? `<p class="cs-have">${this.c.icon("ui-check")}<strong>${csEsc(t("cs_have"))}</strong></p><div class="cs-acts">${this.c.learn()}${this.btn(`buy:${id}`, t("cs_more_people"))}</div>` : `<p class="cs-price"><strong>${csEsc(this.price(o))}</strong></p><div class="cs-acts">${this.btn(`buy:${id}`, t(o.price ? "cs_buy" : "cs_start"), "primary")}${this.btn(`keep:${id}`, t(kept ? "mk_remove" : "mko_x_later"), "secondary", ` aria-pressed="${kept}"`)}</div>`}${o.price ? `<p class="note">${csEsc(t("cs_back_rule", { n: many }))}</p>` : ""}`;
    const inside = c.lessons.map((l, n) => `<li><span class="cs-n">${csEsc(this.c.num(n + 1))}</span><span class="cs-l"><strong>${csEsc(this.say(l.title))}</strong><span class="note">${csEsc(`${t(`cs_k_${l.kind}`)} · ${t("cs_minutes", { n: this.c.num(l.minutes) })}`)}</span></span>${l.free ? this.btn(`look:${id}:${n}`, t("cs_look"), "link", ` aria-label="${csEsc(`${t("cs_look")}: ${this.say(l.title)}`)}"`) : ""}</li>`).join("");
    const reviews = `<section class="cs-part"><h2>${csEsc(t("mk_reviews"))}</h2><p>${this.starsHtml(id)}</p>${s.tenths === null ? "" : `<ul class="cs-points">${rs.map((r) => `<li><strong>${csEsc(t("mk_out_of", { stars: this.c.num(r.stars) }))}</strong> <bdi data-names="off">${csEsc(this.say(r.words))}</bdi></li>`).join("")}</ul>`}${have ? `<div class="cs-acts">${this.btn(`review:${id}`, t("mk_review"))}</div>` : ""}</section>`;
    return `<h1 data-names="off">${csEsc(this.say(o.title))}</h1><p class="note">${csEsc(`${this.topic(c.topic)} · ${t(`cs_l_${c.level}`)} · ${this.tongue(c.lang)}`)}</p>${this.starsHtml(id)}<p>${csEsc(about)}</p>${this.c.aloud?.(`cs-${id}`, `${this.say(o.title)}. ${about}`) ?? ""}<section class="cs-buy">${buy}</section>
      ${this.film(c)}${this.points("cs_learn", c.learn)}<section class="cs-part"><h2>${csEsc(t("cs_inside"))}</h2><p class="note">${csEsc(this.long(c))}${c.certificate ? ` · ${csEsc(t("cs_cert"))}` : ""}</p><ol class="cs-inside">${inside}</ol></section>${this.points("cs_needs", c.needs, "cs_needs_none")}${this.points("cs_who", c.who)}
      <section class="cs-part"><h2>${csEsc(t("cs_teacher"))}</h2><p><strong data-names="off">${csEsc(c.teacher.name)}</strong> <span class="note" dir="ltr">@${csEsc(c.handle)}</span></p><p>${csEsc(this.say(c.teacher.about))}</p></section>${reviews}<p class="note">${csEsc(t("cs_changed", { day: this.day(c.changed) }))}</p><div class="cs-acts">${this.btn(`report:${id}`, t("cs_report"), "link")}</div>`;
  }
  private lesson(id: string, n: number): string { const l = this.info(id).lessons[n]!; return `<h1 data-names="off">${csEsc(this.say(l.title))}</h1>${this.say(l.text ?? "").split(/\n+/).map((x) => `<p>${csEsc(x)}</p>`).join("")}<div class="cs-acts">${this.has(id) ? this.c.learn() : this.btn(`buy:${id}`, this.t(this.L.offer(id)!.price ? "cs_buy" : "cs_start"), "primary")}</div>`; }
  private count(): number { return this.kind === "seats" ? this.places : 1; }
  private buy(id: string): string {
    const t = this.c.t, o = this.L.offer(id)!, day = this.c.today(), sum = this.L.total(id, this.count(), this.code, day), many = this.count() >= 1 && this.count() <= CSM.most_places, money = (n: number): string => this.c.money(n, o.currency), kinds = (this.has(id) ? ["gift", "seats"] : ["self", "gift", "seats"]) as (typeof this.kind)[];
    const row = (a: string, b: string, cls = ""): string => `<div${cls ? ` class="${cls}"` : ""}><dt>${csEsc(a)}</dt><dd>${csEsc(b)}</dd></div>`;
    return `<h1 data-names="off">${csEsc(this.say(o.title))}</h1><fieldset class="cs-kinds" data-order="fixed" data-why="most_used"><legend>${csEsc(t("cs_for"))}</legend>${kinds.map((k) => `<label class="cs-tick"><input type="radio" name="csKind" data-act="cs:kind:${k}"${this.kind === k ? " checked" : ""}><span>${csEsc(t(`cs_g_${k}`))}</span></label>`).join("")}</fieldset>${this.kind === "seats" ? this.box("places", t("cs_places"), "5", String(this.places || ""), ` inputmode="numeric" data-must`) : ""}<p class="note">${csEsc(t(`cs_f_${this.kind}_how`, { n: this.c.num(CSM.gift_days) }))}</p>
      ${o.price ? `<div class="cs-code">${this.box("typed", t("mko_code"), "SPRING10", this.typed, ` dir="ltr" autocapitalize="characters"`)}${this.btn("code", t("mko_use_code"))}</div>` : ""}${many ? `<dl class="cs-sum">${sum.off ? row(t("mk_price"), money(sum.full)) + row(t("mko_saved"), money(sum.off)) : ""}${row(t("mk_full"), sum.pay ? money(sum.pay) : t("mk_free"), "cs-all")}</dl>` : ""}${o.price ? `<p class="note">${csEsc(t("cs_back_rule", { n: this.c.num(o.refundDays) }))}</p>` : ""}
      <div class="cs-acts">${this.btn(`topay:${id}`, t(sum.pay || !many ? "mk_to_pay" : "cs_start"), "primary", this.c.online() ? "" : ` disabled data-why="${csEsc(t("pn_needs_net"))}"`)}</div>`;
  }
  private payPage(id: string): string {
    const o = this.L.offer(id)!, c = this.info(id), x = this.L.order(this.order), n = this.count(), pay = x ? x.amount : this.L.total(id, n, this.code, this.c.today()).pay;
    if (!this.c.ready()) return noticeHtml(this.c.t, { level: "info", text: this.t("coming_soon"), fix: { label: this.t("notify_me"), act: "notify:pay" } });
    const gift = this.step === "done" && x?.kind === "gift" ? this.giftHtml(x) : "";
    return `${this.c.pay(this.step, { name: c.shop, handle: c.handle, what: `${this.say(o.title)}${n > 1 ? ` × ${this.c.num(n)}` : ""}`, amount: this.c.money(pay, o.currency) })}${gift}${this.step === "done" ? `<div class="cs-acts">${x?.kind === "self" ? this.c.learn() : this.btn("mine", this.t("cs_mine"), "primary")}</div>` : ""}`;
  }
  private giftHtml(x: AsOrder): string { const c = this.given.get(x.id), k = x.codes[0]; if (!k) return ""; return k.person ? `<p class="note">${csEsc(this.t("cs_gift_used"))}</p>` : c ? `<div class="cs-gift"><p class="cs-big" dir="ltr">${csEsc(c.replace(/(.{4})(?=.)/g, "$1-"))}</p><p>${csEsc(this.t("cs_gift_how", { day: this.day(k.until) }))}</p></div>` : `<div class="cs-acts">${this.btn(`newcode:${x.id}`, this.t("cs_gift_new"))}</div><p class="note">${csEsc(this.t("cs_gift_kept"))}</p>`; }
  private mine(): string {
    const t = this.c.t, day = this.c.today(), l = [...this.L.orders].reverse().filter((x) => x.buyer === this.me && x.state !== "failed");
    const rows = l.map((x) => { const o = this.L.offer(x.offer)!, back = this.L.back(x.id, day), state = x.state === "waiting" ? t("pn_pay_waiting") : x.state === "refund_due" ? t("mk_owed", { amount: this.c.money(/^\d+$/.test(x.why) ? Number(x.why) : x.amount, x.currency) }) : x.state === "refunded" ? t("mk_owed_done", { amount: this.c.money(/^\d+$/.test(x.why) ? Number(x.why) : x.amount, x.currency) }) : "";
      const seats = x.kind === "seats" && x.state === "paid" ? `<p>${csEsc(t("cs_places_left", { n: this.c.num(x.places - x.opened.length) }))}</p>${x.opened.length ? `<ul class="cs-points">${x.opened.map((p) => `<li data-names="off">${csEsc(p.person)}</li>`).join("")}</ul>` : ""}${x.opened.length < x.places ? `<div class="cs-code">${this.box("person", t("cs_learner"), t("cs_person_eg"), this.person, " data-must")}${this.btn(`give:${x.id}`, t("cs_give"))}</div>` : ""}` : "";
      return `<li class="cs-order"><h2 data-names="off">${csEsc(this.say(o.title))}</h2><p class="note">${csEsc(`${t(`cs_g_${x.kind}`)} · ${this.day(x.day)} · ${x.amount ? this.c.money(x.amount, x.currency) : t("mk_free")}`)}</p>${state ? `<p><strong>${csEsc(state)}</strong></p>` : ""}${x.kind === "gift" && x.state === "paid" ? this.giftHtml(x) : ""}${seats}<div class="cs-acts">${x.kind === "self" && x.state === "paid" ? this.c.learn() + this.btn(`review:${x.offer}`, t("mk_review")) : ""}${back > 0 && x.amount ? this.btn(`back:${x.id}`, t("cs_ask_back", { amount: this.c.money(back, x.currency) }), "link") : ""}</div>${x.state === "refund_due" ? `<p class="note">${csEsc(t("mk_owed_how"))}</p>` : ""}</li>`; }).join("");
    return `<h1>${csEsc(t("cs_mine"))}</h1>${rows ? `<ul class="cs-orders" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : `<div class="of-empty"><p>${csEsc(t("mk_again_empty"))}</p><div class="cs-acts">${this.btn("list", t("cs_all"), "primary")}</div></div>`}`;
  }
  private review(id: string): string { const t = this.c.t; return `<h1>${csEsc(t("mk_review"))}</h1><p data-names="off">${csEsc(this.say(this.L.offer(id)!.title))}</p><fieldset class="cs-kinds" data-order="fixed" data-why="numbered"><legend>${csEsc(t("mk_how_many"))}</legend>${[1, 2, 3, 4, 5].map((n) => `<label class="cs-tick"><input type="radio" name="csStars" data-act="cs:star:${n}"${this.stars === n ? " checked" : ""}><span>${csEsc(t("mk_out_of", { stars: this.c.num(n) }))}</span></label>`).join("")}</fieldset><label class="cs-field" for="cs-text"><span>${csEsc(t("mk_your_review"))}</span><textarea id="cs-text" rows="4" maxlength="1000" data-in="cs:text" data-draft placeholder="${csEsc(t("cs_review_eg"))}">${csEsc(this.text)}</textarea></label><p class="note">${csEsc(t("cs_review_rule"))}</p><div class="cs-acts">${this.btn(`rate:${id}`, t("mk_publish"), "primary")}</div>`; }
  private reportPage(id: string): string { const t = this.c.t, w: Record<string, string> = { not_as_said: "mk_k_not_as_described", theirs: "mk_v_pic_theirs", harmful: "mk_v_pic_harmful", adult: "mk_v_pic_adult", law: "mko_q_r_law", other: "mk_v_pic_other" }; return `<h1>${csEsc(t("cs_report"))}</h1><p data-names="off">${csEsc(this.say(this.L.offer(id)!.title))}</p><fieldset class="cs-kinds" data-order="fixed" data-why="most_used"><legend>${csEsc(t("mk_what"))}</legend>${CSR.reports.map((r) => `<label class="cs-tick"><input type="radio" name="csWhy" data-act="cs:why:${r}"${this.why === r ? " checked" : ""}><span>${csEsc(t(w[r]!))}</span></label>`).join("")}</fieldset><p class="note">${csEsc(t("cs_report_rule"))}</p><div class="cs-acts">${this.btn(`tell:${id}`, t("mko_q_report"), "primary")}</div>`; }

  private fresh(): string { let s = ""; while (s.length < 8) s += CS_LETTERS[this.c.draw(CS_LETTERS.length)]!; return s; }
  /** The buyer said yes to exactly this amount; the partner alone says whether it was paid. */
  private start(id: string): void {
    const day = this.c.today(), n = this.count(), code = this.kind === "gift" ? this.fresh() : "", r = this.L.buy(this.me, id, this.L.total(id, n, this.code, day).pay, day, { kind: this.kind, places: n, codes: code ? [code] : [], ...(this.code ? { code: this.code } : {}) });
    if (!r.ok) { this.step = "review"; this.place = { at: "buy", id }; this.said = { ok: false, text: this.t(r.why === "places" ? "mk_need" : r.why === "have" ? "cs_have" : "cs_e_changed"), how: r.why === "places" ? this.t("cs_e_places", { n: this.c.num(CSM.most_places) }) : this.t("fd_try_again") }; return; }
    this.order = r.id!; if (code) this.given.set(r.id!, code); const x = this.L.order(r.id!)!; this.c.note("CourseOrderAsked", r.id!); if (x.state !== "waiting") { this.step = "done"; return; }
    this.step = "waiting"; this.c.ask(x, (paid) => { this.L.answer(x.id, paid, "partner", day); if (this.order === x.id && this.step === "waiting") this.step = x.state === "paid" ? "done" : "failed"; this.c.note("CourseOrderAnswered", x.id); this.c.redraw(); });
  }
  /** The review panel's paid step: the sample partner has said yes already. */
  paidNow(id: string): void { this.start(id); const x = this.L.order(this.order); if (x) { this.L.answer(x.id, true, "sample", this.c.today()); this.step = "done"; } }
  act(a: string): boolean {
    const [ns = "", k = "", x = "", y = ""] = a.split(":"), day = this.c.today(), t = this.c.t, ok = (text: string, how = ""): void => { this.said = { ok: true, text, ...(how ? { how } : {}) }; }, no = (text: string, how: string): void => { this.said = { ok: false, text, how }; };
    if (ns === "pay") { const id = this.place.at === "pay" ? this.place.id : ""; if (!id) return false; if (k === "send" && this.c.online()) this.start(id); if (k === "again") { this.step = "review"; this.order = ""; } if (k === "close") { const done = this.step === "done"; this.go({ at: done ? "mine" : "course", id } as CsPlace); } return true; }
    if (ns !== "cs") return false; if (k === "pl") return this.P.act(x, y); if (!["filters"].includes(k)) this.said = null;
    if (k === "list" || k === "mine") this.go({ at: k }); else if (k === "open") this.go({ at: "course", id: x }); else if (k === "look") this.go({ at: "lesson", id: x, n: Number(y) }); else if (k === "buy" || k === "review" || k === "report") this.go({ at: k, id: x });
    else if (k === "filters") this.open = !this.open; else if (k === "topic") this.filters.topic = this.filters.topic === x ? "" : x; else if (k === "free") this.filters.free = !this.filters.free; else if (k === "clear") { this.filters = csNone(); this.query = ""; } else if (k === "find") this.place = { at: "list" };
    else if (k === "keep") { if (!this.saved.delete(x)) this.saved.add(x); } else if (k === "kind") this.kind = x as typeof this.kind; else if (k === "star") this.stars = Number(x); else if (k === "why") this.why = x;
    else if (k === "code" && this.place.at === "buy") { const c = this.L.codeFor(this.place.id, this.typed, day); if ("bp" in c) { this.code = this.typed; ok(t("mko_code_ok")); } else { this.code = ""; no(t(c.why === "over" ? "mko_code_over" : c.why === "used_up" ? "mko_used_up" : "mko_unknown"), t("fd_type_again")); } }
    else if (k === "topay") { if (this.kind === "seats" && !(this.places >= 1 && this.places <= CSM.most_places)) no(t("mk_need"), t("cs_e_places", { n: this.c.num(CSM.most_places) })); else { this.order = ""; this.step = "review"; this.place = { at: "pay", id: x }; if (!this.L.total(x, this.count(), this.code, day).pay) this.start(x); } }
    else if (k === "usecode") { const r = this.L.useCode(this.me, csLetter(this.gift), day); if (r.ok) { const o = this.L.order(r.id!)!; this.gift = ""; this.go({ at: "course", id: o.offer }); ok(t("cs_open_now")); } else no(t(r.why === "used" ? "cs_e_used" : r.why === "ended" ? "mko_code_over" : r.why === "have" ? "cs_have" : "cs_e_code"), t(r.why === "code" ? "fd_type_again" : "cs_e_giver")); }
    else if (k === "newcode") { const o = this.L.order(x), c = o?.codes[0]; if (o && c && !c.person && o.buyer === this.me) { const s = this.fresh(); c.digest = acPrint("gift", s); this.given.set(o.id, s); } }
    else if (k === "back") { const r = this.L.askBack(this.me, x, day); if (r.ok) ok(t("mk_owed_how")); else no(t("cs_e_late"), t("cs_mine")); this.c.note("CourseRefundAsked", x); }
    else if (k === "give") { const who = this.person.trim(), r = who ? this.L.giveSeat(this.me, x, who, day) : { ok: false }; if (r.ok) { this.person = ""; ok(t("cs_added")); } else no(t("mk_need"), t("cs_e_person")); }
    else if (k === "rate") { if (!this.stars) no(t("mk_need"), t("mk_need_stars_how")); else if (/[@]|https?:|www\.|\+?\d[\d\s().-]{6,}\d/i.test(this.text)) no(t("mk_no_contact"), t("mk_no_contact_how")); else { const r = this.L.rate(this.me, x, this.stars, this.text.trim(), day); if (r.ok) { this.go({ at: "course", id: x }); ok(t("mk_v_done")); } else no(t("cs_review_rule"), t("cs_go_on")); } }
    else if (k === "tell") { if (!this.why) no(t("mk_need"), t("mk_need_kind_how")); else { const why = this.why, r = this.L.report(this.me, x, why, day); this.go({ at: "course", id: x }); if (r.ok) this.c.note("CourseReported", x); ok(t(r.ok ? "mk_v_pic_told" : "cs_reported")); } }
    return true;
  }
  /** Typing keeps the page still, except where a choice changes the list. */
  input(k: string, v: string): boolean {
    if (k.startsWith("pl:")) return this.P.input(k.slice(3), v);
    if (k === "query") { this.query = v.slice(0, 120); return false; } if (k === "sort") this.sort = v; else if (k === "level" || k === "lang" || k === "long") this.filters[k] = v; else if (k === "least") this.filters.stars = Number(v); else if (k === "places") { const n = v.replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--; return String(d.codePointAt(0)! - z); }).trim(); this.places = /^\d{1,4}$/.test(n) ? Number(n) : 0; return false; }
    else { if (k === "typed") this.typed = v.slice(0, 24); if (k === "gift") this.gift = v.slice(0, 16); if (k === "person") this.person = v.slice(0, 60); if (k === "text") this.text = v.slice(0, 1000); return false; } return true;
  }
}
/** Three sample courses of invented sellers: one free, two with a price, one with enough reviews to show its stars. Their texts are word names. */
export function csSample(day: string, currency: string, unit: (major: number) => number, listing: () => string = () => ""): { L: LiveCourseShop; all: CsInfo[]; seen: Map<string, number>; ids: { fire: string; care: string; code: string } } {
  const seen = new Map<string, number>(), key = (p: string, c: string): string => `${p}|${c}`, L = new LiveCourseShop({ open: (p, c) => { seen.set(key(p, c), seen.get(key(p, c)) ?? 0); return { ok: true }; }, seen: (p, c) => seen.get(key(p, c)) ?? 0, close: (p, c) => void seen.delete(key(p, c)) }, "plus"), ago = (n: number): string => fromDayNumber(dayNumber(day) - n);
  const put = (seller: string, course: string, about: string, price: number): string => { const made = L.list(seller, { course, title: course, about, currency, price: price ? unit(price) : 0, previews: 1, words: true, rights: true }).id!, id = listing() || made; L.offer(made)!.id = id; L.submit(seller, id); L.review("staff", id, []); return id; };
  const fire = put("kitchen", "cs_x_fire", "cs_x_about1", 12), care = put("kitchen", "cs_x_care", "cs_x_about2", 18), code = put("lake", "cs_x_code", "cs_x_about3", 0), l = (title: string, kind: string, minutes: number, text = ""): CsLesson => ({ title, kind, minutes, free: !!text, ...(text ? { text } : {}) });
  for (const [n, stars] of [5, 5, 4, 5, 4, 5].entries()) L.ratings.push({ offer: care, person: `p${n}`, stars, words: n < 2 ? (n ? "cs_review_eg" : "cs_x_idea") : "", day: ago(9 - n), shown: true });
  L.addCode("kitchen", fire, "SPRING10", 1000, fromDayNumber(dayNumber(day) + 20), 50, day); L.codes.push({ offer: fire, digest: acPrint("code", fire, "AUTUMN"), bp: 1000, until: ago(5), left: 5 });
  const kitchen = { teacher: { name: "Tom", about: "cs_x_teacher" }, handle: "mamas.kitchen", shop: "Mama's Kitchen" }, lake = { teacher: { name: "Sara", about: "cs_x_teacher" }, handle: "lake.school", shop: "Lake School" };
  return { L, seen, ids: { fire, care, code }, all: [
    { offer: fire, topic: "health", level: "start", lang: "en", learn: ["cs_x_q1e", "cs_x_q2e", "cs_x_f2t"], needs: [], who: ["cs_x_who"], ...kitchen, changed: ago(12), certificate: true, film: { seconds: 24, cues: { x: [{ at: 0, text: "cs_x_about1" }, { at: 7, text: "cs_x_q1e" }, { at: 13, text: "cs_x_q2e" }, { at: 19, text: "cs_x_f2t" }] }, sizes: [{ id: "full", bytes: 9000000 }, { id: "light", bytes: 3000000 }, { id: "words", bytes: 1000 }] }, lessons: [l("cs_x_f1t", "text", 5, "cs_x_f1"), l("cs_x_f2t", "text", 5), l("cs_x_f3t", "quiz", 5)] },
    { offer: care, topic: "business", level: "middle", lang: "fr", learn: ["cs_x_c1x", "cs_x_c1y", "cs_x_c1z"], needs: ["cs_x_fire"], who: ["cs_x_who"], ...kitchen, changed: ago(40), certificate: true, lessons: [l("cs_x_c1t", "talk", 40, "cs_x_about2"), l("cs_x_c2t", "assignment", 50)] },
    { offer: code, topic: "computers", level: "start", lang: "en", learn: ["cs_x_d1t", "cs_x_d2t"], needs: [], who: [], ...lake, changed: ago(3), certificate: false, lessons: [l("cs_x_d1t", "text", 5, "cs_x_d1"), l("cs_x_d2t", "code", 20)] } ] };
}
/** The states of the review panel: each is reached the way a person reaches it. */
export const CS_STATES = ["courses", "courses_none", "courses_filter", "course", "course_stars", "course_have", "course_lesson", "course_buy", "course_code", "course_code_over", "course_gift", "course_team", "course_pay", "course_paid", "course_paid_gift", "course_mine", "course_mine_empty", "course_back", "course_review", "course_report", "course_opened"] as const;
export function csState(V: CourseShopView, s: ReturnType<typeof csSample>, k: string, day: string): void {
  const { fire, care, code } = s.ids, got = (id: string, kind: "self" | "gift" | "seats" = "self", places = 1, codes: string[] = []): void => { const o = V.L.offer(id)!, r = V.L.buy(V.me, id, o.price * places, day, { kind, places, codes }); if (r.ok) V.L.answer(r.id!, true, "sample", day); };
  if (k === "courses_none") V.query = "zzzz"; if (k === "courses_filter") { V.open = true; V.filters.free = true; } if (k === "course") V.go({ at: "course", id: fire }); if (k === "course_stars") V.go({ at: "course", id: care }); if (k === "course_have") { got(fire); V.go({ at: "course", id: fire }); } if (k === "course_lesson") V.go({ at: "lesson", id: fire, n: 0 });
  if (/^course_(buy|code|gift|team|pay)/.test(k)) { V.go({ at: "buy", id: fire }); if (k.startsWith("course_code")) { V.typed = k === "course_code" ? "SPRING10" : "AUTUMN"; V.act("cs:code"); } if (k === "course_gift") V.kind = "gift"; if (k === "course_team") V.kind = "seats"; if (k === "course_pay") V.act(`cs:topay:${fire}`); }
  if (k === "course_paid" || k === "course_paid_gift") { V.go({ at: "buy", id: fire }); if (k === "course_paid_gift") V.kind = "gift"; V.act(`cs:topay:${fire}`); V.paidNow(fire); }
  if (k === "course_mine") { got(fire); got(care, "seats", 5); got(fire, "gift", 1, ["K7Q2M9XA"]); V.go({ at: "mine" }); } if (k === "course_mine_empty") V.go({ at: "mine" }); if (k === "course_back") { got(fire); V.go({ at: "mine" }); V.act(`cs:back:${V.L.orders[0]!.id}`); }
  if (k === "course_review") { got(care); s.seen.set(`${V.me}|cs_x_care`, 5000); V.go({ at: "review", id: care }); } if (k === "course_report") V.go({ at: "report", id: fire }); if (k === "course_opened") { V.L.buy("friend", code, 0, day, { kind: "gift", codes: ["K7Q2M9XA"] }); V.gift = "k7q2-m9xa"; V.act("cs:usecode"); }
}
