/** The Plans page of a business (SAVER 9c, 10.6 and 10.7; app.lynkomni.com/business/plans): the large LynkSaver orbit, every plan held
 *  with its own dates, what a change costs before the yes, this month's bill plan by plan, past payments and the next 12 months.
 *  The figures come from the shared plan clock (ts/src/planclock.ts), the same sum as the cloud; only the payment provider's answer,
 *  written by the cloud, changes a plan that costs money now. A later part of the page. */
import { OrbitMotion, obPlanSays, obTitle, orbitLargeHtml, orbitLineHtml, orbitPanelHtml, orbitSmallHtml, type ObHost, type ObPlan, type ObView } from "./orbit.js";
import { noticeHtml } from "./errorbox.js";
import { randomBytes } from "./emulator.js";
import { svSplit } from "./saver.js";
import { PlanClock, pcDay, pcIso, pcMonthOn, type PcBill, type PcEvery } from "./planclock.js";
import { SAVER_INCLUDES, SAVER_PLAN_DEALS, SAVER_REGISTER } from "./saver.generated.js";

export interface PpProduct { family: string; name: string; group: string; tiers: readonly string[]; cents: readonly number[]; soon?: boolean }
export interface PpLook { t: ObHost["t"]; money: (cents: number) => string; locale: string; online: boolean; still: boolean; may: boolean; /** The username of who looks. */ me?: string; today: string; label: (family: string) => string; tier: (id: string) => string; mark: (family: string) => string; esc: (s: string) => string; btn?: string; ghost?: string }
/** A company of the same proven owner whose plans can count together with this one's (services/plans.py see_join). */
export interface PpCompany { id: string; name: string; held: readonly (readonly [string, string, string, PcEvery?])[]; /** LynkCheck has proven the same owner. */ proven: boolean; /** Counted together already. */ inside?: boolean }
/** What an accountant sees of a client: only its own set, price and next day; each client counts alone (services/plans.py clients). */
export interface PpClient { name: string; count: number; price: number; saved: number; next: string }
export interface PpMore { /** The business's branches, departments or projects. */ branches?: readonly string[]; clients?: readonly PpClient[]; /** What the team has asked the owner for (services/plans.py want). */ wanted?: readonly PpWant[] }
/** A plan somebody of the team asks the owner for; nothing is bought by it. */
export interface PpWant { plan: string; tier: string; by: string }
/** The limits an owner may choose for a second person's yes, in whole coins of the business's money. */
const PP_SECOND = [50, 100, 250, 500] as const;
type PpAct = "buy" | "change" | "drop" | "keep" | "swap" | "pause" | "wake";
/** How long a pause may last, in months from the end of what is paid; the owner may wake the plan any day before. */
const PP_PAUSES = [1, 2, 3, 6] as const;
interface PpAsk { act: PpAct; plan: string; tier: string; every: PcEvery; now: number; month: number; from: string; state: "seen" | "second" | "waiting" | "failed"; /** swap: the plan it replaces; pause: the day it is back. */ old?: string; back?: string }
/** A change the owner planned for a day: the yes is for up to this amount; the cloud asks again when it would cost more (services/plans.py plan_for). */
export interface PpPlanned { id: number; on: string; most: number; q: PpAsk }
const PP_COLOURS = 8;

/** A code nobody can guess, from the device's own random numbers; the cloud makes the real one and keeps only a one-way form of it. */
function ppCode(): string { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", b = randomBytes(40), out: string[] = []; for (const x of b) if (x < 248 && out.length < 16) out.push(A[x % 31]!); return out.join("").replace(/(.{4})(?=.)/g, "$1-"); }

export class PlansPage {
  clock: PlanClock; ask: PpAsk | null = null; open = ""; swapping = ""; pausing = ""; said = ""; done = false; panel = false; keepStill = false; adding = false; private motion: OrbitMotion;
  /** Companies counted together with this one, and the one looked at before the yes. */
  readonly inside = new Set<string>(); company = "";
  /** Which branch pays for a plan ("" is all of them equally); above which amount a second person says yes; the code for an accountant. */
  readonly pays: Record<string, string> = {}; second: number | null = null; code: { text: string; until: string } | null = null; typed = ""; found: "" | "yes" | "no" = "";
  constructor(private products: readonly PpProduct[], private today: string, held: readonly (readonly [string, string, string, PcEvery?])[], private still: () => boolean, private companies: readonly PpCompany[] = [], private extra: PpMore = {}) {
    this.wants = [...(extra.wanted ?? [])]; this.clock = new PlanClock(Object.fromEntries(products.map((p) => [p.family, Object.fromEntries(p.tiers.map((t, i) => [t, p.cents[i] ?? 0]).filter(([t]) => t !== "free"))])), SAVER_PLAN_DEALS, SAVER_INCLUDES);
    for (const [day, plan, tier, every] of [...held].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (this.clock.prices[plan]?.[tier]) this.clock.buy(day, plan, tier, every ?? "month");
    this.clock.run(today); for (const c of companies) if (c.inside && c.proven) { this.clock.join(today, this.other(c)); this.inside.add(c.id); }
    this.motion = new OrbitMotion(() => this.still() || this.keepStill);
  }
  private date(L: PpLook, iso: string): string { return new Intl.DateTimeFormat(L.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`)); }
  /** Another company's own plans, as they stand today. */
  private other(c: PpCompany): PlanClock {
    const own = Object.fromEntries(Object.entries(this.clock.prices).filter(([f]) => !f.includes("|"))), k = new PlanClock(own, SAVER_PLAN_DEALS, SAVER_INCLUDES);
    for (const [day, plan, tier, every] of [...c.held].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (own[plan]?.[tier]) k.buy(day, plan, tier, every ?? "month"); k.run(this.today); return k.named(c.id);
  }
  /** What counting together, or alone again, would change: shown before the yes; nothing changes. */
  see2(c: PpCompany): { now: number; then: number; back: number; mine: number; theirs: number } {
    const k = this.clock.copy(), o = this.other(c);
    if (this.inside.has(c.id)) { const now = k.look(this.today).price; k.leave(this.today, c.id); const mine = k.look(this.today).price, theirs = o.look(this.today).price; return { now, then: mine + theirs, back: 0, mine, theirs }; }
    const mine = k.look(this.today).price, theirs = o.look(this.today).price, back = -k.join(this.today, o).reduce((a, b) => a + b.amount, 0); return { now: mine + theirs, then: k.look(this.today).price, back, mine, theirs };
  }
  private heldNow(): Record<string, [string, PcEvery]> { return this.clock.days.get(pcDay(this.today)) ?? {}; }
  /** A plan's own price for one month; a yearly plan at a twelfth of its yearly price. */
  private month(f: string, tier: string, every: PcEvery): number { const c = this.clock.prices[f]?.[tier] ?? 0; return every === "year" ? Math.floor((c * 10 + 6) / 12) : c; }
  private plan(L: PpLook, f: string, tier: string, every: PcEvery = "month"): ObPlan { const [co, fam] = this.split(f), i = this.products.findIndex((p) => p.family === fam), p = this.products[i]!, h = this.clock.plans[f]; return { id: f, name: p.name, tier: Math.max(0, Math.min(2, p.tiers.indexOf(tier) - 1)) as 0 | 1 | 2, tierName: co ? `${L.tier(tier)} · ${co.name}` : L.tier(tier), price: this.month(f, tier, every), colour: i % PP_COLOURS, mark: L.mark(fam), ...(h && !h.on ? { ends: this.date(L, pcIso(h.end)) } : {}) }; }
  /** company|plan as its company and its plan; a plan of this company has no company in front. */
  private split(f: string): [PpCompany | null, string] { const [a, b] = f.split("|"); return b === undefined ? [null, f] : [this.companies.find((c) => c.id === a) ?? null, b]; }
  wants: PpWant[] = []; private wish = ""; private wishTier = "plus"; private wished = false;
  private mayWish(): string[] { return this.products.map((p) => p.family).filter((f) => this.sold(f) && !this.clock.plans[f]); }
  /** A person of the team chooses a plan and asks; the price is not shown, because only the owner and the billing manager see it. */
  private wantHtml(L: PpLook): string {
    const t = L.t, e = L.esc, l = this.mayWish().sort((a, b) => L.label(a).localeCompare(L.label(b), L.locale)); if (!l.length) return ""; const f = l.includes(this.wish) ? this.wish : l[0]!, T = this.products.find((p) => p.family === f)!.tiers.filter((x) => this.clock.prices[f]?.[x]); this.wish = f; if (!T.includes(this.wishTier)) this.wishTier = T[0]!;
    return `<h2>${e(t("sb_want"))}</h2>${this.wished ? noticeHtml(t, { level: "success", text: t("sb_wanted") }) : ""}<div class="sx-grid"><label class="sx-field"><span>${e(t("sb_add"))}</span><select data-in="pl:wish">${l.map((x) => `<option value="${e(x)}"${x === f ? " selected" : ""}>${e(L.label(x))}</option>`).join("")}</select></label><label class="sx-field"><span>${e(t("sb_want_which"))}</span><select data-in="pl:wishtier" data-order="fixed" data-why="time_size">${T.map((x) => `<option value="${e(x)}"${x === this.wishTier ? " selected" : ""}>${e(L.tier(x))}</option>`).join("")}</select></label></div><p class="pl-acts"><button type="button" class="${L.btn ?? "btn"}" data-act="pl:want"${L.online ? "" : " disabled"}>${e(t("sb_want"))}</button></p>`;
  }
  /** For the owner: what was asked for, and what each would really add. */
  private wantsHtml(L: PpLook, off: string): string {
    const t = L.t, e = L.esc, l = this.wants.filter((w) => !this.clock.plans[w.plan] && this.clock.prices[w.plan]?.[w.tier]); if (!l.length) return ""; const now = this.clock.look(this.today).price;
    return `<h2>${e(t("sb_want_team"))}</h2><ul class="pl-list" data-order="fixed" data-why="time_size">${l.map((w) => `<li class="pl-row" data-item="want-${e(w.plan)}"><div class="pl-top"><span class="pl-name"><strong>${e(L.label(w.plan))}</strong><small>${e(L.tier(w.tier))} · <span data-names="off" dir="ltr">@${e(w.by)}</span></small></span><span class="pl-price"><strong>+${e(L.money(this.see("buy", w.plan, w.tier).month - now))}</strong></span></div><p class="pl-acts"><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="pl:see:${e(w.plan)}:${e(w.tier)}"${off}>${e(t("sb_add"))}</button><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="pl:unwant:${e(w.plan)}">${e(t("sb_not_now"))}</button></p></li>`).join("")}</ul>`;
  }
  readonly planned: PpPlanned[] = []; later = false; day = ""; dayBad = false; private made = 0;
  private put(k: PlanClock, day: string, q: PpAsk): number { return q.act === "buy" ? k.buy(day, q.plan, q.tier, q.every).amount : q.act === "change" ? k.change(day, q.plan, q.tier).amount : q.act === "drop" ? (k.drop(day, q.plan), 0) : q.act === "swap" ? k.swap(day, q.old!, q.plan, q.tier).amount : q.act === "pause" ? (k.pause(day, q.plan, q.back!), 0) : q.act === "wake" ? k.wake(day, q.plan).amount : (k.keep(day, q.plan), 0); }
  /** What the change on the screen would cost on another day, after the changes already planned before it; null when it cannot be done then. */
  onDay(day: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day <= this.today || day > pcIso(pcMonthOn(pcDay(this.today), 12)) || !this.ask) return null;
    try { const k = this.clock.copy(); for (const x of this.planned) if (x.on <= day) this.put(k, x.on, x.q); k.run(day); return Math.max(0, this.put(k, day, this.ask)); } catch { return null; }
  }
  private does(L: PpLook, q: PpAsk): string { const n = this.name(q.plan), w = `${n} ${L.tier(q.tier)}`; return q.act === "drop" ? L.t("sb_stop", { plan: n }) : q.act === "pause" ? L.t("sb_pause", { plan: n }) : q.act === "wake" ? L.t("sb_wake", { plan: n }) : q.act === "swap" ? `${this.name(q.old!)} → ${w}` : w; }
  /** What a change would cost, on a copy; nothing changes. */
  private see(act: PpAct, plan: string, tier = "", every: PcEvery = "month", x: { old?: string; back?: string } = {}): { now: number; month: number; from: string } {
    const k = this.clock.copy(); let now = 0, from = "";
    if (act === "buy") now = k.buy(this.today, plan, tier, every).amount; else if (act === "change") { const b = k.change(this.today, plan, tier); now = b.amount; from = b.from ?? ""; } else if (act === "drop") from = k.drop(this.today, plan); else if (act === "swap") now = k.swap(this.today, x.old!, plan, tier).amount; else if (act === "pause") from = k.pause(this.today, plan, x.back!); else if (act === "wake") now = k.wake(this.today, plan).amount; else k.keep(this.today, plan);
    if (from) k.run(from); return { now, from, month: k.look(from || this.today).price };
  }
  private best(L: PpLook): (ObPlan & { adds: number }) | null {
    const held = this.heldNow(), f = ["lynkpos", "lynkinv", "lynkstock", "lynkcrm", "lynkstat", "lynkhr", "lynkqueue", "lynkattend", "lynkbooking"].find((x) => !(x in held) && !this.clock.plans[x] && this.sold(x));
    return f ? { ...this.plan(L, f, "plus"), adds: this.see("buy", f, "plus").month - this.clock.look(this.today).price } : null;
  }
  private sold(f: string): boolean { return this.products.some((p) => p.family === f && !p.soon && p.tiers.includes("plus") && !!this.clock.prices[f]?.plus); }
  host(L: PpLook): ObHost {
    const k = this.clock.look(this.today), steps = SAVER_REGISTER.own.plans.steps, held = Object.entries(this.heldNow()).sort(([a], [b]) => (a < b ? -1 : 1));
    const view: ObView = { count: k.count, price: k.price, normal: k.normal, saved: k.saved, percent: k.percent, next: k.next, most: steps[steps.length - 1]![1], ...(k.state === "late" || k.state === "landing" || k.state === "going_down" ? { state: k.state, until: this.date(L, k.until!), ...(k.then_saved !== undefined ? { then: k.then_saved } : {}) } : {}) };
    let best: ReturnType<PlansPage["best"]> | undefined;      // worked out only when a panel shows it
    return { t: L.t, money: L.money, steps, keepStill: this.keepStill, still: () => this.still() || this.keepStill, pct: (n) => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 0 }).format(n / 100), num: (n) => new Intl.NumberFormat(L.locale).format(n),
      plans: () => held.map(([f, [tier, every]]) => this.plan(L, f, tier, every)), view: () => view, best: () => (best === undefined ? (best = L.may && L.online ? this.best(L) : null) : best),
      without: (id) => { const left = Object.fromEntries(held.filter(([f]) => f !== id)); return Object.keys(left).length ? Math.floor(this.clock.price(left, 12).pay / 12) : 0; } };
  }
  small(L: PpLook): string { return orbitSmallHtml(this.host(L), this.panel); }
  panelHtml(L: PpLook): string { return this.panel ? `<div class="pl-over"><button type="button" class="pl-back" data-act="ob:close" tabindex="-1" aria-label="${L.esc(L.t("sb_close"))}"></button>${orbitPanelHtml(this.host(L))}</div>` : ""; }
  line(L: PpLook): string { return orbitLineHtml(this.host(L)); }
  /** What a service's first paid plan would really add each month to the plans held; null when it is held, sold later or not sold to this person. */
  adds(L: PpLook, f: string): number | null { return !L.may || this.clock.plans[f] || !this.sold(f) ? null : this.see("buy", f, "plus").month - this.clock.look(this.today).price; }
  /** Beside a service: what it would really add, with a way to the price before the yes. Nothing for staff. */
  offer(L: PpLook, f: string): string { const a = this.adds(L, f); return a === null ? "" : `<div class="ob-beside"><p>${L.esc(L.t("sb_beside", { price: L.money(a), plan: L.tier("plus") }))}</p><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="ob:add:${L.esc(f)}"><span>${L.esc(L.t("sb_to_set"))}</span></button></div>`; }
  title(L: PpLook): string { return obTitle(this.host(L), true); }
  wire(root: ParentNode): void { this.motion.wire(root); }
  /** The next payment, the plans due on one day together. */
  nextBill(): number { const k = this.clock.copy(), n = k.bills.length; k.run(pcIso(pcMonthOn(pcDay(this.today), 12))); const b = k.bills.slice(n), d = b[0]?.day; return b.filter((x) => x.day === d).reduce((a, x) => a + x.amount, 0); }
  /** The answer of the payment provider, written by the cloud. */
  answer(paid: boolean): void {
    const q = this.ask; if (q?.state === "second") q.state = "waiting"; if (!q || q.state !== "waiting") return; if (!paid) { q.state = "failed"; return; } this.write(q);
  }
  private write(q: PpAsk): void {
    if (q.act === "buy") this.clock.buy(this.today, q.plan, q.tier, q.every); else if (q.act === "change") this.clock.change(this.today, q.plan, q.tier); else if (q.act === "drop") this.clock.drop(this.today, q.plan); else if (q.act === "swap") this.clock.swap(this.today, q.old!, q.plan, q.tier); else if (q.act === "pause") this.clock.pause(this.today, q.plan, q.back!); else if (q.act === "wake") this.clock.wake(this.today, q.plan); else this.clock.keep(this.today, q.plan);
    this.ask = null; this.open = this.swapping = this.pausing = ""; this.adding = false; this.done = true; this.motion.light();
  }
  /** What a tap does: "draw" draws again, "wait" asks the payment provider (answer()), "page" opens this page. */
  act(a: string, L: PpLook): "draw" | "wait" | "page" | null {
    const [k, what = "", id = "", tier = "", every = "month"] = a.split(":");
    if (k === "ob") {
      if (what === "panel") this.panel = !this.panel; else if (what === "close") this.panel = false; else if (what === "still") this.keepStill = !this.keepStill;
      else if (what === "plan") this.said = obPlanSays(this.host(L), id); else if (what === "try") { this.panel = false; this.adding = true; return "page"; }
      else if (what === "add") { this.panel = false; return this.act(`pl:see:${id}:plus`, L) && "page"; }
      return "draw";
    }
    if (k !== "pl") return null; const may = L.may && L.online;
    if (what === "later") { this.later = !this.later; this.dayBad = false; return "draw"; }
    if (what === "want") { if (!L.may && L.online && this.mayWish().includes(this.wish) && !this.wants.some((w) => w.plan === this.wish)) this.wants.push({ plan: this.wish, tier: this.wishTier, by: L.me ?? "" }); this.wished = !L.may; return "draw"; }
    if (what === "unwant") { if (may) this.wants = this.wants.filter((w) => w.plan !== id); return "draw"; }
    if (what === "undo") { const i = this.planned.findIndex((x) => String(x.id) === id); if (i >= 0 && may) this.planned.splice(i, 1); return "draw"; }
    if (what === "onday" && may && this.ask) { const most = this.onDay(this.day); this.dayBad = most === null; if (most !== null) { this.planned.push({ id: ++this.made, on: this.day, most, q: this.ask }); this.planned.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : a.id - b.id)); this.ask = null; this.later = false; this.day = ""; this.open = this.swapping = this.pausing = ""; this.adding = false; } return "draw"; }
    if (what === "check") { this.found = this.code && this.typed.trim() === this.code.text ? "yes" : "no"; return "draw"; }
    if (what === "code" && may) { this.code = { text: ppCode(), until: pcIso(pcDay(this.today) + 30) }; return "draw"; }
    if (what === "co") { this.company = this.company === id ? "" : id; this.ask = null; this.done = false; return "draw"; }
    if (what === "open") { this.open = this.open === id ? "" : id; this.swapping = this.pausing = ""; this.adding = false; this.ask = null; this.done = false; }
    else if (what === "adding") { this.adding = !this.adding; this.swapping = ""; this.ask = null; this.done = false; }
    else if (what === "no") this.ask = null;
    else if (!may) return "draw";
    else if (what === "coyes") {
      const c = this.companies.find((x) => x.id === id); if (!c?.proven || this.company !== id) return "draw";
      if (this.inside.delete(id)) this.clock.leave(this.today, id); else { this.clock.join(this.today, this.other(c)); this.inside.add(id); }
      this.company = ""; this.done = true; this.motion.light();
    }
    else if (what === "pausing") { this.pausing = this.pausing === id ? "" : id; this.ask = null; }
    else if (what === "swapping") { this.swapping = this.swapping === id ? "" : id; this.adding = !!this.swapping; this.ask = null; }
    else if (what === "pause") { const h = this.clock.plans[id], n = Number(tier); if (!h?.on || h.due || !(PP_PAUSES as readonly number[]).includes(n)) return "draw"; const back = pcIso(pcMonthOn(h.end, n)); this.done = false; this.ask = { act: "pause", plan: id, tier: h.tier, every: h.every, state: "seen", back, ...this.see("pause", id, "", h.every, { back }) }; }
    else if (what === "wake") { const h = this.clock.asleep[id]; if (!h) return "draw"; this.done = false; this.ask = { act: "wake", plan: id, tier: h.tier, every: h.every, state: "seen", ...this.see("wake", id) }; }
    else if (what === "see" && this.swapping && !this.clock.plans[id]) { const old = this.swapping, h = this.clock.plans[old]; if (!this.clock.prices[id]?.[tier] || !h?.on || h.due) return "draw"; this.done = false; this.ask = { act: "swap", plan: id, tier, every: h.every, state: "seen", old, ...this.see("swap", id, tier, h.every, { old }) }; }
    else if (what === "see") { const act: PpAct = this.clock.plans[id] ? "change" : "buy"; if (!this.clock.prices[id]?.[tier]) return "draw"; this.done = false; this.ask = { act, plan: id, tier, every: every as PcEvery, state: "seen", ...this.see(act, id, tier, every as PcEvery) }; }
    else if (what === "stop" || what === "keep") { const act: PpAct = what === "stop" ? "drop" : "keep"; if (!this.clock.plans[id]) return "draw"; this.done = false; this.ask = { act, plan: id, tier: this.clock.plans[id]!.tier, every: this.clock.plans[id]!.every, state: "seen", ...this.see(act, id) }; if (act === "keep") this.write(this.ask); }
    else if (what === "yes" && this.ask && this.ask.state !== "waiting" && this.ask.state !== "second") { if (this.second !== null && Math.max(this.ask.now, this.ask.month - this.clock.look(this.today).price) > this.second * 100) { this.ask.state = "second"; return "wait"; } if (this.ask.now > 0) { this.ask.state = "waiting"; return "wait"; } this.write(this.ask); }
    return "draw";
  }
  /** The price before the yes: what is paid today and what each month costs after it. */
  private askHtml(L: PpLook, f: string): string {
    const q = this.ask; if (!q || q.plan !== f) return ""; const t = L.t, e = L.esc, before = this.clock.look(this.today), name = `${L.label(f)} ${L.tier(q.tier)}`;
    const says = q.act === "drop" ? t("sb_stop_says", { plan: this.name(f), date: this.date(L, q.from), price: L.money(q.month) }) : q.act === "pause" ? t("sb_pause_says", { plan: this.name(f), date: this.date(L, q.from), back: this.date(L, q.back!) }) : q.from ? t("sb_lower_says", { plan: `${this.name(f)} ${L.tier(q.tier)}`, date: this.date(L, q.from) }) : "";
    return `<div class="pl-ask" data-item="ask">${q.act === "buy" ? `<div class="pl-seg" role="group" aria-label="${e(name)}">${(["month", "year"] as const).map((x) => `<button type="button" data-act="pl:see:${e(f)}:${e(q.tier)}:${x}" aria-pressed="${q.every === x}"${q.state === "waiting" ? " disabled" : ""}>${e(t(x === "month" ? "sb_monthly" : "sb_yearly"))}</button>`).join("")}</div>` : ""}
      ${says ? `<p>${e(says)}</p>` : `<dl class="pl-sum"><div><dt>${e(t("sb_today"))}</dt><dd><strong>${e(L.money(q.now))}</strong></dd></div><div><dt>${e(t("sb_then"))}</dt><dd>${e(L.money(q.month))} <s>${e(L.money(before.price))}</s></dd></div></dl><p class="pl-small">${e(t("sb_same"))}</p>`}
      <p role="status">${q.state === "waiting" ? e(t("sb_waiting")) : q.state === "second" ? e(t("sb_second_wait")) : ""}</p>${q.state === "failed" ? noticeHtml(t, { level: "error", text: t("sb_failed"), fix: { label: t("fd_try_again"), act: "pl:yes" } }) : ""}
      <p class="pl-acts"><button type="button" class="${L.btn ?? "btn"}" data-act="pl:yes"${q.state === "waiting" ? " disabled" : ""} data-wait>${e(t(q.now > 0 ? "sb_yes" : "sb_confirm"))}</button><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="pl:no"${q.state === "waiting" ? " disabled" : ""}>${e(t("sb_not_now"))}</button><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="pl:later" aria-expanded="${this.later}"${q.state === "waiting" || q.state === "second" ? " disabled" : ""}>${e(t("sb_later"))}</button></p>${this.later ? this.laterHtml(L) : ""}</div>`;
  }
  private laterHtml(L: PpLook): string {
    const t = L.t, e = L.esc, most = this.onDay(this.day), lim = (n: number): string => (n ? pcIso(pcMonthOn(pcDay(this.today), n)) : pcIso(pcDay(this.today) + 1));
    return `<label class="sx-field sx-in"><span>${e(t("sb_later_day"))}</span><input id="pl-day" type="text" data-date="day" aria-label="${e(t("sb_later_day"))}" placeholder="${lim(0)}" data-in="pl:day" min="${lim(0)}" max="${lim(12)}" value="${e(this.day)}"></label>${this.dayBad ? noticeHtml(t, { level: "error", field: "pl-day", text: t("sb_later_bad"), how: t("sb_later_how") }) : ""}${!most ? "" : `<p>${e(t("sb_later_says", { price: L.money(most) }))}</p>`}<p class="pl-acts"><button type="button" class="${L.btn ?? "btn"}" data-act="pl:onday">${e(t("sb_later_go"))}</button></p>`;
  }
  private plannedHtml(L: PpLook, off: string): string {
    if (!this.planned.length) return ""; const e = L.esc;
    return `<h2>${e(L.t("sb_later_list"))}</h2><ul class="pl-list" data-order="fixed" data-why="time_size">${this.planned.map((x) => `<li class="pl-row" data-item="planned-${x.id}"><div class="pl-top pl-client"><span class="pl-name"><strong>${e(this.does(L, x.q))}</strong><small>${e(this.date(L, x.on))}</small></span><span class="pl-price">${x.most ? `<strong>${e(L.money(x.most))}</strong>` : ""}</span></div><p class="pl-acts"><button type="button" class="${L.ghost ?? "btn ghost"}" data-act="pl:undo:${x.id}"${off}>${e(L.t("sb_later_undo"))}</button></p></li>`).join("")}</ul>`;
  }
  private name(f: string): string { const [c, fam] = this.split(f), n = this.products.find((p) => p.family === fam)?.name ?? ""; return c ? `${n} (${c.name})` : n; }
  /** The tiers of a plan, each with what it would really add or take off a month. */
  private tiers(L: PpLook, f: string): string {
    const p = this.products.find((x) => x.family === f)!, at = this.clock.plans[f]?.next_tier ?? "", now = this.clock.look(this.today).price, off = !L.may || !L.online || this.ask?.state === "waiting";
    return `<div class="pl-seg" role="group" aria-label="${L.esc(this.name(f))}">${p.tiers.filter((x) => this.clock.prices[f]?.[x]).map((x) => { const sw = !at && this.swapping ? { old: this.swapping } : null, d = x === at ? 0 : this.see(sw ? "swap" : at ? "change" : "buy", f, x, sw ? this.clock.plans[sw.old]!.every : "month", sw ?? {}).month - now; return `<button type="button" data-act="pl:see:${L.esc(f)}:${L.esc(x)}" aria-pressed="${this.ask?.plan === f && this.ask.act !== "drop" ? this.ask.tier === x : at === x}"${off || x === at ? " disabled" : ""}><b>${L.esc(L.tier(x))}</b><small>${x === at ? "✓" : L.esc(`${d < 0 ? "−" : "+"}${L.money(Math.abs(d))}`)}</small></button>`; }).join("")}</div>`;
  }
  /** Under a plan's tiers: pause it for a season, or swap it. */
  private more(L: PpLook, f: string, off: string): string {
    const e = L.esc, G = L.ghost ?? "btn ghost", wait = this.clock.plans[f]!.due ? " disabled" : off, months = (n: number): string => new Intl.NumberFormat(L.locale, { style: "unit", unit: "month", unitDisplay: "long" }).format(n);
    return `<p class="pl-acts"><button type="button" class="${G}" data-act="pl:pausing:${e(f)}" aria-expanded="${this.pausing === f}"${wait}>${e(L.t("sb_pause", { plan: this.name(f) }))}</button><button type="button" class="${G}" data-act="pl:swapping:${e(f)}" aria-expanded="${this.swapping === f}"${wait}>${e(L.t("sb_swap", { plan: this.name(f) }))}</button></p>${this.pausing === f ? `<div class="pl-seg" role="group" aria-label="${e(L.t("sb_pause", { plan: this.name(f) }))}">${PP_PAUSES.map((n) => `<button type="button" data-act="pl:pause:${e(f)}:${n}" aria-pressed="${this.ask?.act === "pause" && this.ask.back === pcIso(pcMonthOn(this.clock.plans[f]!.end, n))}"${wait}><b>${e(months(n))}</b></button>`).join("")}</div>` : ""}`;
  }
  /** A choice or a typed code; true when the host should draw. data-in="pl:pays:<plan>", "pl:second" and "pl:typed". */
  input(k: string, v: string): boolean {
    const [p, what = "", id = ""] = k.split(":"); if (p !== "pl") return false; if (what === "typed") { this.typed = v; this.found = ""; return false; } if (what === "wish" || what === "wishtier") { this.wished = false; if (what === "wish") this.wish = v; else this.wishTier = v; return true; }
    if (what === "day") { const was = this.dayBad; this.day = v; this.dayBad = false; return was || this.onDay(v) !== null; }   /* typing a date keeps its place until the day is whole */ if (what === "pays") { this.pays[id] = (this.extra.branches ?? []).includes(v) ? v : ""; return true; } if (what === "second") { const n = Number(v); this.second = (PP_SECOND as readonly number[]).includes(n) ? n : null; return true; } return false;
  }
  /** The bill by branch: each plan is paid by one branch or by all equally, and the parts add up to the bill. */
  byBranch(): { branch: string; pay: number }[] {
    const B = this.extra.branches ?? [], held = Object.entries(this.heldNow()).filter(([f]) => !f.includes("|")).sort(([a], [b]) => (a < b ? -1 : 1)); if (!B.length || !held.length) return [];
    const all = Object.entries(this.heldNow()).sort(([a], [b]) => (a < b ? -1 : 1)), r = this.clock.price(Object.fromEntries(all), 12), own = new Map(all.map(([f], i) => [f, Math.floor(r.lines[i]! / 12)])), sum = B.map(() => 0); let rest = this.inside.size ? 0 : this.clock.look(this.today).price - [...own.values()].reduce((a, b) => a + b, 0);
    for (const [f] of held) { const w = B.map((b) => (this.pays[f] ? Number(this.pays[f] === b) : 1)); svSplit(own.get(f)! + rest, w).forEach((v, i) => { sum[i]! += v; }); rest = 0; }
    return B.map((branch, i) => ({ branch, pay: sum[i]! }));
  }
  private office(L: PpLook, off: string): string {
    const t = L.t, e = L.esc, G = L.ghost ?? "btn ghost", B = this.extra.branches ?? [], own = Object.keys(this.heldNow()).filter((f) => !f.includes("|")).sort((a, b) => (this.name(a) < this.name(b) ? -1 : 1)); if (!own.length) return "";
    const split = B.length ? `<h2>${e(t("sb_split"))}</h2><p class="pl-small">${e(t("sb_split_lead"))}</p><div class="sx-grid">${own.map((f) => `<label class="sx-field"><span>${e(this.name(f))}</span><select data-in="pl:pays:${e(f)}"><option value="">${e(t("sb_split_all"))}</option>${B.map((b) => `<option value="${e(b)}"${this.pays[f] === b ? " selected" : ""}>${e(b)}</option>`).join("")}</select></label>`).join("")}</div>
      <dl class="pl-sum" aria-live="polite">${this.byBranch().map((x) => `<div><dt dir="auto">${e(x.branch)}</dt><dd>${e(L.money(x.pay))}</dd></div>`).join("")}</dl>` : "";
    return `${split}<h2>${e(t("sb_second"))}</h2><p class="pl-small">${e(t("sb_second_lead"))}</p><label class="sx-field"><span class="sr">${e(t("sb_second"))}</span><select data-in="pl:second"${off}><option value="">${e(t("sb_second_off"))}</option>${PP_SECOND.map((n) => `<option value="${n}"${this.second === n ? " selected" : ""}>${e(t("sb_second_from", { amount: L.money(n * 100) }))}</option>`).join("")}</select></label>
      <h2>${e(t("sb_code"))}</h2><p class="pl-small">${e(t("sb_code_lead"))}</p>${this.code ? `<p class="pl-code"><strong>${e(this.code.text)}</strong></p><p class="pl-small">${e(t("sb_code_until", { date: this.date(L, this.code.until) }))}</p>` : ""}<p class="pl-acts"><button type="button" class="${G}" data-act="pl:code"${off}>${e(t("sb_code_make"))}</button></p>`;
  }
  /** An accountant's own page: the clients, each by itself, and a bill opened with its code. Nothing can be changed here. */
  private clientsHtml(L: PpLook): string {
    const t = L.t, e = L.esc, r = this.found === "yes" ? this.clock.price(this.heldNow(), 12) : null, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n);
    return `<section class="ob-plans"><h2>${e(t("sb_clients"))}</h2><p class="pl-small">${e(t("sb_clients_lead"))}</p><ul class="pl-list" data-order="fixed" data-why="time_size">${[...this.extra.clients!].sort((a, b) => (a.next < b.next ? -1 : 1)).map((c) => `<li class="pl-row"><div class="pl-top pl-client"><span class="pl-name"><strong dir="auto">${e(c.name)}</strong><small>${e(c.count > 1 ? t("sb_on", { n: num(c.count), amount: L.money(c.saved), pct: new Intl.NumberFormat(L.locale, { style: "percent" }).format(Math.floor((c.saved * 100) / (c.price + c.saved)) / 100) }) : t("sb_one"))} · ${e(t("sb_renews", { date: this.date(L, c.next) }))}</small></span><span class="pl-price"><strong>${e(L.money(c.price))}</strong></span></div></li>`).join("")}</ul>
      <h2>${e(t("sb_code_type"))}</h2><div class="pl-ask"><label class="sx-field"><span>${e(t("sb_code_type"))}</span><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${e(t("sb_code_type"))}" data-in="pl:typed" value="${e(this.typed)}" placeholder="${e(t("sb_code_hint"))}"></label><p class="pl-acts"><button type="button" class="${L.btn ?? "btn"}" data-act="pl:check"${L.online ? "" : " disabled"}>${e(t("sb_code_go"))}</button></p></div>
      ${this.found === "no" ? noticeHtml(t, { level: "error", text: t("sb_code_no"), how: t("sb_code_how") }) : ""}${r ? this.bill(L, Object.entries(this.heldNow()).sort(([a], [b]) => (a < b ? -1 : 1)), r) : ""}</section>`;
  }
  page(L: PpLook): string {
    const t = L.t, e = L.esc; if (!L.may && this.extra.clients) return this.clientsHtml(L); if (!L.may) return `<section class="ob-plans"><p>${e(t("sb_owner"))}</p>${this.wantHtml(L)}</section>`;
    const k0 = this.clock.look(this.today), held = Object.entries(this.heldNow()).sort(([a], [b]) => (a < b ? -1 : 1)), r = held.length ? this.clock.price(Object.fromEntries(held), 12) : null, off = !L.online || this.ask?.state === "waiting" ? " disabled" : "", G = L.ghost ?? "btn ghost";
    const key = (f: string): string => `<i class="ob-key c${this.products.findIndex((p) => p.family === f) % PP_COLOURS}" aria-hidden="true"></i>`;
    const row = ([f, [tier, every]]: [string, [string, PcEvery]], i: number): string => { const h = this.clock.plans[f]!, end = this.date(L, pcIso(h.end)), pay = Math.floor(r!.lines[i]! / 12), normal = this.month(f, tier, every);
      return `<li class="pl-row" data-item="${e(f)}"><div class="pl-top">${key(f)}<span class="pl-name"><strong>${e(L.label(f))}</strong><small>${e(L.tier(h.tier))} · ${e(t(every === "year" ? "sb_yearly" : "sb_monthly"))} · ${e(h.on ? t("sb_renews", { date: end }) : h.nap?.until ? t("sb_pause_says", { plan: this.name(f), date: end, back: this.date(L, pcIso(h.nap.until)) }) : t("sb_ends", { date: end }))}${h.on && h.next_tier !== h.tier ? ` · ${e(t("sb_lower_says", { plan: L.tier(h.next_tier), date: end }))}` : ""}</small></span><span class="pl-price"><strong>${e(L.money(pay))}</strong>${pay < normal ? `<s>${e(L.money(normal))}</s>` : ""}</span></div>
        <p class="pl-acts">${h.on ? `<button type="button" class="${G}" data-act="pl:open:${e(f)}" aria-expanded="${this.open === f}"${off}>${e(t("sb_change", { plan: this.name(f) }))}</button><button type="button" class="${G}" data-act="pl:stop:${e(f)}"${off}>${e(t("sb_stop", { plan: this.name(f) }))}</button>` : `<button type="button" class="${G}" data-act="pl:keep:${e(f)}"${off}>${e(t("sb_keep", { plan: this.name(f) }))}</button>`}</p>${this.open === f && h.on ? this.tiers(L, f) + this.more(L, f, off) : ""}${this.askHtml(L, f)}</li>`; };
    const asleep = k0.paused.filter((f) => this.clock.asleep[f]).map((f) => `<li class="pl-row" data-item="${e(f)}"><div class="pl-top">${key(f)}<span class="pl-name"><strong>${e(L.label(f))}</strong><small>${e(L.tier(this.clock.asleep[f]!.tier))} · ${e(t("sb_paused"))}${this.clock.asleep[f]!.until === null ? "" : ` ${e(this.date(L, pcIso(this.clock.asleep[f]!.until!)))}`}</small></span></div><p class="pl-acts"><button type="button" class="${G}" data-act="pl:wake:${e(f)}"${off}>${e(t("sb_wake", { plan: this.name(f) }))}</button></p>${this.askHtml(L, f)}</li>`).join("");
    const groups = [...new Set(this.products.map((p) => p.group))].map((g) => ({ g, fams: this.products.filter((p) => p.group === g && this.sold(p.family) && !this.clock.plans[p.family] && !(this.ask?.act === "buy" && this.ask.plan === p.family && !this.adding)).map((p) => p.family) })).filter((x) => x.fams.length);
    const add = this.adding ? groups.map(({ g, fams }) => `<h3>${e(t(g))}</h3><ul class="pl-list" data-order="alpha" data-find="off" data-menu="plans:${e(g)}">${fams.map((f) => `<li class="pl-row" data-item="${e(f)}"><div class="pl-top">${key(f)}<span class="pl-name"><strong>${e(L.label(f))}</strong></span></div>${this.tiers(L, f)}${this.askHtml(L, f)}</li>`).join("")}</ul>`).join("") : "";
    const one = this.ask?.act === "buy" && !this.adding ? `<ul class="pl-list"><li class="pl-row"><div class="pl-top">${key(this.ask.plan)}<span class="pl-name"><strong>${e(L.label(this.ask.plan))}</strong></span></div>${this.tiers(L, this.ask.plan)}${this.askHtml(L, this.ask.plan)}</li></ul>` : "";
    return `<section class="ob-plans">${L.online ? "" : noticeHtml(t, { level: "info", text: t("sb_offline") })}${this.done ? noticeHtml(t, { level: "success", text: t("sb_done") }) : ""}
      <div class="pl-two"><div class="pl-side">${orbitLargeHtml(this.host(L), { said: this.said })}${this.bill(L, held, r)}</div>
      <div class="pl-main">${this.wantsHtml(L, off)}<h2>${e(t("sb_held"))}</h2><ul class="pl-list" data-order="fixed" data-why="most_used">${held.map((x, i) => (x[0].includes("|") ? "" : row(x, i))).join("")}${asleep}</ul>${one}
        ${this.plannedHtml(L, off)}${this.group(L, off)}${this.office(L, off)}${this.ahead(L)}${this.past(L)}</div></div>
      <p class="pl-acts"><button type="button" class="${G}" data-act="pl:adding" aria-expanded="${this.adding}"${off}>${e(t("sb_add"))}</button></p>${add ? `<div class="pl-add">${this.swapping ? `<h2>${e(t("sb_swap", { plan: this.name(this.swapping) }))}</h2>` : ""}${add}</div>` : ""}</section>`;
  }
  /** Companies of the same proven owner: what counting together gives, before the yes, and the way out of it. */
  private group(L: PpLook, off: string): string {
    if (!this.companies.length) return ""; const t = L.t, e = L.esc, G = L.ghost ?? "btn ghost";
    const row = (c: PpCompany): string => {
      const on = this.inside.has(c.id), open = this.company === c.id, x = open && c.proven ? this.see2(c) : null;
      const says = x ? (on ? t("sb_co_leave_says", { company: c.name, theirs: L.money(x.theirs), mine: L.money(x.mine) }) : t("sb_co_join_says", { now: L.money(x.now), then: L.money(x.then) })) : "";
      return `<li class="pl-row" data-item="co-${e(c.id)}"><div class="pl-top pl-co"><span class="pl-name"><strong dir="auto">${e(c.name)}</strong><small>${e(t(on ? "sb_co_on" : c.proven ? "sb_co_off" : "sb_co_prove"))}</small></span></div>${c.proven ? `<p class="pl-acts"><button type="button" class="${G}" data-act="pl:co:${e(c.id)}" aria-expanded="${open}"${off}>${e(t(on ? "sb_co_leave" : "sb_co_join", { company: c.name }))}</button></p>` : ""}
        ${x ? `<div class="pl-ask"><p>${e(says)}</p>${x.back ? `<p>${e(t("sb_co_back", { amount: L.money(x.back) }))}</p>` : ""}<p class="pl-acts"><button type="button" class="${L.btn ?? "btn"}" data-act="pl:coyes:${e(c.id)}">${e(t("sb_confirm"))}</button><button type="button" class="${G}" data-act="pl:co:${e(c.id)}">${e(t("sb_not_now"))}</button></p></div>` : ""}</li>`; };
    return `<h2>${e(t("sb_co"))}</h2><p class="pl-small">${e(t("sb_co_lead"))}</p><ul class="pl-list" data-order="fixed" data-why="most_used">${this.companies.map(row).join("")}</ul>`;
  }
  /** This month's bill, plan by plan, and Why this price? */
  private bill(L: PpLook, held: [string, [string, PcEvery]][], r: { lines: number[]; count: number; normal: number; pay: number } | null): string {
    if (!r) return ""; const t = L.t, e = L.esc, k = this.clock.look(this.today), step = SAVER_REGISTER.own.plans.steps.reduce((d, [at, bps]) => (r.count >= at ? bps : d), 0), pct = (n: number): string => new Intl.NumberFormat(L.locale, { style: "percent" }).format(n / 100);
    const sums = new Map<string, [number, number]>(); held.forEach(([f, [tier, every]], i) => { const [c] = this.split(f), who = c ? c.name : `${this.name(f)} ${L.tier(tier)}`, was = sums.get(who) ?? [0, 0]; sums.set(who, [was[0] + this.month(f, tier, every), was[1] + Math.floor(r.lines[i]! / 12)]); });
    const rows = [...sums].map(([who, [n, p]]): [string, number, number] => [who, n, p]);   // another company in one line: its own plans are on its own page
    return `<h2>${e(t("sb_bill"))}</h2><div class="pl-bills"><table class="pl-bill" data-names="off"><thead><tr><th scope="col">${e(t("sb_held"))}</th><th scope="col">${e(t("sb_normal"))}</th><th scope="col">${e(t("sb_saving"))}</th><th scope="col">${e(t("sb_month"))}</th></tr></thead><tbody>${rows.map(([who, n, p]) => `<tr><th scope="row">${e(who)}</th><td class="pl-cell" data-label="${e(t("sb_normal"))}">${e(L.money(n))}</td><td class="pl-cell" data-label="${e(t("sb_saving"))}">${e(L.money(n - p))}</td><td class="pl-cell" data-label="${e(t("sb_month"))}">${e(L.money(p))}</td></tr>`).join("")}</tbody><tfoot><tr><th scope="row"></th><td class="pl-cell" data-label="${e(t("sb_normal"))}">${e(L.money(k.normal))}</td><td class="pl-cell" data-label="${e(t("sb_saving"))}">${e(L.money(k.saved))}</td><td class="pl-cell" data-label="${e(t("sb_month"))}"><strong>${e(L.money(k.price))}</strong></td></tr></tfoot></table></div>
      ${r.count > 1 ? `<details class="pl-why"><summary>${e(t("sb_why"))}</summary><p>${e(t("sb_why_text", { n: new Intl.NumberFormat(L.locale).format(r.count), normal: L.money(k.normal), pct: pct(step / 100), amount: L.money(k.saved), real: pct(k.percent), price: L.money(k.price) }))}</p></details>` : ""}`;
  }
  private list(L: PpLook, bills: readonly { day: string; text: string; amount: number }[]): string { return `<ul class="pl-days" data-order="fixed" data-why="time_size">${bills.map((b) => `<li><time datetime="${b.day}">${L.esc(this.date(L, b.day))}</time><span>${L.esc(b.text)}</span><strong>${L.esc(L.money(b.amount))}</strong></li>`).join("")}</ul>`; }
  private byDay(bills: readonly PcBill[]): { day: string; text: string; amount: number }[] { const m = new Map<string, { names: string[]; amount: number }>(); for (const b of bills) { if (!b.amount) continue; const x = m.get(b.day) ?? { names: [], amount: 0 }; x.names.push(this.name(b.plan)); x.amount += b.amount; m.set(b.day, x); } return [...m].map(([day, x]) => ({ day, text: x.names.join(", "), amount: x.amount })); }
  /** Every payment ahead, on the days they fall, if nothing changes. */
  private ahead(L: PpLook): string {
    const k = this.clock.copy(), n = k.bills.length, end = pcIso(pcMonthOn(pcDay(this.today), 12)); k.run(end); const months = new Map<string, number>();
    for (const b of k.bills.slice(n)) months.set(b.day.slice(0, 7), (months.get(b.day.slice(0, 7)) ?? 0) + b.amount); if (!months.size) return "";
    const name = new Intl.DateTimeFormat(L.locale, { month: "long", year: "numeric", timeZone: "UTC" });
    return `<details class="pl-why"><summary>${L.esc(L.t("sb_ahead"))}</summary><ul class="pl-days" data-order="fixed" data-why="time_size">${[...months].slice(0, 12).map(([m, a]) => `<li><time datetime="${m}">${L.esc(name.format(new Date(`${m}-01T00:00:00Z`)))}</time><span></span><strong>${L.esc(L.money(a))}</strong></li>`).join("")}</ul></details>`;
  }
  private past(L: PpLook): string { const b = this.byDay(this.clock.bills).slice(-12).reverse(); return b.length ? `<details class="pl-why"><summary>${L.esc(L.t("sb_past"))}</summary>${this.list(L, b)}</details>` : ""; }
}
