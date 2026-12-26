/** The selling part every LynkPOS screen shares, on the one basket (ts/src/tillcart.ts): what the offers gave, the age check, stopped
 *  goods, holding a basket and going on with it, a discount code, a discount by hand with a second person's own PIN, and giving goods
 *  back at what they really cost. Words: web/pos (prefix tp_); acts tp:…; typing data-tp; styles web/shell/till.css. No page draws its own. */
import { staffPicker, type StaffLock } from "./devicekit.js";
import { noticeHtml } from "./errorbox.js";
import { pinPad } from "./signin.js";
import type { TillCart } from "./tillcart.js";
import type { TlRes } from "./tilllive.js";

type TpT = (k: string, v?: Record<string, string | number>) => string;
export interface TpHost { t: TpT; icon: (id: string) => string; money: (n: number) => string; name: (sku: string) => string; staff: StaffLock; who: () => string; now: () => number; clock: (at: number) => string; decimals: () => number; /** Digits of any script as 0 to 9. */ digits: (s: string) => string; /** This device types amounts on its own number keys, in the smallest unit, as its cash step does. */ keys?: boolean; /** False on a screen without letters: a code cannot be typed there. */ letters?: () => boolean; buttons?: () => { primary: string; ghost: string; link: string };
  /** The goods came back: the device writes its own event and puts the piece on the shelf again when it is still good. */ gaveBack?: (sale: string, sku: string, qty: number, amount: number, why: string) => void }
export const TP_CUTS = [500, 1000, 1500, 2000, 3000, 5000] as const, TP_WHYS = ["damaged", "wrong_price", "other"] as const, TP_BACKS = ["damaged", "wrong_item", "wrong_price"] as const;
export type TpView = "" | "more" | "check" | "held" | "cut" | "code" | "back" | "yes";
const tpEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class TillPart {
  view: TpView = ""; note: { ok: boolean; text: string } | null = null; private line = ""; private bp = 1000; private why = ""; private typed = ""; private sale = ""; private boss = ""; private pin = ""; private next: ((yes?: string) => TlRes) | null = null; private from: TpView = ""; private done = ""; private part = ""; private on = false; private fixed = 0;
  constructor(readonly cart: TillCart, private readonly h: TpHost) {}
  private t: TpT = (k, v) => this.h.t(k, v);
  private cls(): { primary: string; ghost: string; link: string } { return this.h.buttons?.() ?? { primary: "primary", ghost: "", link: "link" }; }
  private btn(act: string, word: string, kind: "primary" | "ghost" | "link" = "ghost", off = "", name = ""): string { const c = this.cls()[kind]; return `<button type="button"${c ? ` class="${c}"` : ""} data-act="tp:${tpEsc(act)}"${off ? ` disabled data-why="${tpEsc(this.t(off))}"` : ""}${name ? ` aria-label="${tpEsc(`${word}: ${name}`)}"` : ""}>${tpEsc(word)}</button>`; }
  private chips(act: string, list: readonly (readonly [string, string])[], on: string): string { return `<div class="tp-chips">${list.map(([k, w]) => `<button type="button" class="tp-chip" data-act="tp:${act}:${k}" aria-pressed="${k === on}">${tpEsc(w)}</button>`).join("")}</div>`; }
  private say(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("fd_ask_manager") }) : ""; }
  private whyText(w: string | undefined): string { return this.t(`tp_why_${(w ?? "tl_why_state").replace("tl_why_", "")}`); }
  /** Why the basket refused the last thing, in words; "" when nothing was refused. */
  refused(): string { return this.cart.why ? this.whyText(this.cart.why) : ""; }
  /** Nothing is paid while this shows a reason. */
  blocked(): boolean { return this.cart.age() > 0 || this.cart.stopped().length > 0; }
  /** Leaves every step (Lock, a new sale, another person). */
  shut(): void { this.view = ""; this.note = null; this.pin = ""; this.boss = ""; this.next = null; this.why = ""; this.typed = ""; this.sale = ""; this.part = ""; this.fixed = 0; }

  /** Under the lines of the basket: what the offers gave. */
  basketHtml(): string {
    const C = this.cart, offers = C.offers(), cut = C.worked()?.hand ?? 0;
    return offers.length || cut ? `<ul class="tp-gave" aria-label="${tpEsc(this.t("tp_offers"))}">${offers.map(([n, x]) => `<li><span>${tpEsc(this.h.name(n))}</span><span>${tpEsc(this.h.money(-x))}</span></li>`).join("")}${cut ? `<li><span>${tpEsc(this.t("tp_discount"))}</span><span>${tpEsc(this.h.money(-cut))}</span></li>` : ""}</ul>` : "";
  }
  /** The button beside Charge: holding, held baskets (their number shows), discounts, codes and giving back. */
  moreHtml(cls: string): string { const n = this.cart.till.held().length; return `<button type="button" class="tp-dots ${cls}" data-act="tp:open:more" aria-label="${tpEsc(this.t("tp_more"))}${n ? ` (${tpEsc(this.t("tp_held"))}: ${n})` : ""}">${this.h.icon("ui-menu")}${n ? `<span class="tp-n" aria-hidden="true">${n}</span>` : ""}</button>`; }
  /** What just happened, for the device's own toast (read once); "" when a step shows it itself. */
  said(): string { if (this.view || !this.note) return ""; const x = this.note.text; this.note = null; return x; }
  /** Before anything is paid: true when nothing waits. A buyer's age or a stopped item opens its own step first. */
  ready(): boolean { if (!this.blocked()) return true; this.view = "check"; this.note = null; return false; }
  /** The check is done and the sale goes on to the payment by itself (read once). */
  goesOn(): boolean { const g = this.on; this.on = false; return g; }
  /** A step of its own, in the place of the basket; "" when none is open. */
  html(): string {
    const v = this.view; if (!v) return ""; const C = this.cart, head = (word: string): string => `<div class="tp-head">${this.btn(v === "yes" ? "no" : "close", this.t("tp_back"), "link")}<h2>${tpEsc(this.t(word))}</h2></div>`;
    if (v === "yes") return this.yesHtml(head("tp_second"));
    if (v === "more") { const has = !!C.sale()?.lines.length, held = C.till.held().length; return `<div class="tp-step">${head("tp_more")}<div class="tp-menu">${has ? this.btn("hold", this.t("tp_hold")) + this.btn("open:cut", this.t("tp_discount")) + (this.h.letters?.() === false ? "" : this.btn("open:code", this.t("tp_code"))) : ""}${this.btn("open:held", `${this.t("tp_held")}${held ? ` (${held})` : ""}`)}${this.btn("open:back", this.t("tp_give_back"))}</div></div>`; }
    if (v === "check") { const age = C.age(); return `<div class="tp-step">${head("tp_check")}${C.stopped().map((x) => noticeHtml(this.t, { level: "error", text: `${this.h.name(x)}: ${this.t("tp_why_stopped")}`, fix: { act: `tp:out:${x}`, label: this.t("tp_take_out") } })).join("")}${age ? `${noticeHtml(this.t, { level: "warning", text: this.t("tp_age", { n: age }), how: this.t("tp_age_how") })}<div class="tp-menu">${this.btn("age:looked_older", this.t("tp_age_looks"))}${this.btn("age:id_seen", this.t("tp_age_id"))}${this.btn("age:refused", this.t("tp_age_no"))}</div>` : ""}</div>`; }
    if (v === "held") { const L = C.till.held(); return `<div class="tp-step">${head("tp_held")}${this.say()}${L.length ? `<ul class="tp-list">${L.map((s) => `<li><span><strong>${tpEsc(this.h.money(C.till.total(s.id).total))}</strong> · ${tpEsc(this.h.clock(s.held_at! * 1000))}<br><small>${tpEsc(s.lines.map((l) => `${this.h.name(l.sku)} × ${l.qty / 1000}`).join(", "))}</small></span>${this.btn(`fetch:${s.id}`, this.t("tp_go_on"), "ghost", "", this.h.clock(s.held_at! * 1000))}</li>`).join("")}</ul>` : `<p class="tp-note">${tpEsc(this.t("tp_none_held"))}</p>`}</div>`; }
    if (v === "code") return `<div class="tp-step">${head("tp_code")}${this.say()}<label class="tp-field"><span>${tpEsc(this.t("tp_code"))}</span><input id="tpCode" data-tp="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${tpEsc(this.typed)}" aria-label="${tpEsc(this.t("tp_code"))}" placeholder="SAVE10"></label><div class="tp-row">${this.btn("usecode", this.t("tp_use_code"), "primary")}</div></div>`;
    if (v === "cut") {
      const s = C.sale(); if (!s?.lines.length) return ""; const on = s.lines.some((l) => l.id === this.line) ? this.line : (this.line = s.lines[0]!.id), l = s.lines.find((x) => x.id === on)!, p = this.h.staff.find(this.h.who()), most = C.till.discountLimit((["manager", "owner"].includes(p?.role ?? "") ? p!.role : "cashier") as "cashier");
      return `<div class="tp-step">${head("tp_discount")}${this.say()}${s.lines.length > 1 ? this.chips("line", s.lines.map((x) => [x.id, this.h.name(x.sku)] as const), on) : `<p><strong>${tpEsc(this.h.name(l.sku))}</strong></p>`}${this.chips("bp", TP_CUTS.map((b) => [String(b), `${b / 100}%`] as const), String(this.bp))}<p class="tp-label">${tpEsc(this.t("tp_reason"))}</p>${this.chips("why", TP_WHYS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}
        ${this.bp > most ? `<p class="tp-note">${tpEsc(this.t("tp_why_manager"))}</p>` : ""}<div class="tp-row">${this.btn("give", this.t("tp_give"), "primary", this.why ? "" : "tp_why_reason")}</div></div>`;
    }
    const s = this.sale ? C.till.sale(this.sale) : null;
    if (!s) { const L = C.till.sales.filter((x) => x.state === "done" && !x.practice).slice(-12).reverse(); return `<div class="tp-step">${head("tp_give_back")}${this.say()}${L.length ? `<ul class="tp-list">${L.map((x) => `<li><span><strong>${tpEsc(this.h.money(x.total!.total))}</strong> · ${tpEsc(this.h.clock(x.day! * 1000))}<br><small>${tpEsc(x.lines.map((l) => `${this.h.name(l.sku)} × ${l.qty / 1000}`).join(", "))}</small></span>${this.btn(`sale:${x.id}`, this.t("tp_open"), "ghost", "", this.h.clock(x.day! * 1000))}</li>`).join("")}</ul>` : `<p class="tp-note">${tpEsc(this.t("tp_no_sales"))}</p>`}</div>`; }
    return `<div class="tp-step">${head("tp_give_back")}${this.say()}<p class="tp-note">${tpEsc(this.t("tp_back_rule"))}</p><p class="tp-label">${tpEsc(this.t("tp_reason"))}</p>${this.chips("why", TP_BACKS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}<ul class="tp-list">${s.lines.map((l) => { const left = l.qty - (s.back[l.id] ?? 0); return `<li><span>${tpEsc(this.h.name(l.sku))} × ${left / 1000}</span>${left > 0 ? this.btn(`take:${l.id}`, this.t("tp_take_back"), "ghost", this.why ? "" : "tp_why_reason", this.h.name(l.sku)) : `<span class="tp-note">${tpEsc(this.t("tp_all_back"))}</span>`}</li>`; }).join("")}</ul></div>`;
  }
  /** On the payment step: what is paid already, what is left, and paying only a part of it now. */
  payHtml(): string {
    const C = this.cart, s = C.sale(), had = s?.pays.filter((p) => p.state !== "failed") ?? [], due = C.due(), d = this.h.decimals(), plain = d ? (due / 10 ** d).toFixed(d) : String(due); if (!s || due <= 0) return "";
    return `<div class="tp-pay">${this.say()}${had.length ? `<ul class="tp-gave">${had.map((p) => `<li><span>${tpEsc(this.t(`method_${p.way}`))}</span><span>${tpEsc(this.h.money(p.amount))}</span></li>`).join("")}</ul><p class="tp-label">${tpEsc(this.t("tp_left"))}: ${tpEsc(this.h.money(due))}</p>` : ""}${this.fixed ? "</div>" : this.h.keys ? `<div class="tp-field"><span>${tpEsc(this.t("tp_part"))}</span><output aria-live="polite">${tpEsc(this.h.money(this.part ? Number(this.part) : due))}</output></div></div>` : `<label class="tp-field"><span>${tpEsc(this.t("tp_part"))}</span><input id="tpPart" data-tp="part" inputmode="decimal" autocomplete="off" value="${tpEsc(this.part)}" aria-label="${tpEsc(this.t("tp_part"))}" placeholder="${tpEsc(plain)}"></label></div>`}`;
  }
  /** What the next way pays: the part typed, or all that is left; 0 when the typed amount makes no sense. */
  takes(): number {
    if (this.fixed) return Math.min(this.fixed, this.cart.due()); const due = this.cart.due(), x = this.h.digits(this.part.trim()).replace(",", "."), d = this.h.keys ? 0 : this.h.decimals(); if (!x) return due; const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(x); if (!m || (m[2]?.length ?? 0) > d) return this.no("tl_why_amount");
    const n = Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || "0"); return n <= 0 ? this.no("tl_why_amount") : n > due ? this.no("tl_why_over") : n;
  }
  /** The device's own number keys: the second person's PIN, or the part to pay; false when neither is asked. */
  key(k: string, paying = false): boolean { if (this.view === "yes" && this.boss) { for (const c of k === "clear" ? ["clear"] : k) if (this.view === "yes") this.pinKey(c); return true; } if (!paying || this.view || this.fixed) return false; this.note = null; this.part = k === "clear" ? this.part.slice(0, -1) : (this.part + k).replace(/^0+/, "").slice(0, 9); return true; }
  /** Back: one step, as the button on the step does. */
  back(): boolean { return !!this.view && this.act(this.view === "yes" ? "tp:no" : "tp:close"); }
  private no(why: string): number { this.note = { ok: false, text: this.whyText(why) }; return 0; }
  /** A part was taken: the next one starts from what is left. */
  took(): void { this.part = ""; this.fixed = 0; this.note = null; }
  /** A manager or the owner, never the person who asks, with their own PIN on this device. */
  private yesHtml(head: string): string {
    const S = this.h.staff; if (!this.boss) return `<div class="tp-step">${head}<p class="tp-note">${tpEsc(this.t("tp_why_manager"))}</p>${staffPicker(S.staff.filter((x) => (x.role === "manager" || x.role === "owner") && x.person !== this.h.who()), this.t, this.h.icon)}</div>`;
    const m = S.find(this.boss), wait = Math.max(0, Math.ceil(((S.waitUntil.get(this.boss) ?? 0) - this.h.now() * 1000) / 1000));
    return `<div class="tp-step">${head}<div data-fit-pin>${pinPad({ entered: this.pin.length, length: S.lengthOf(this.boss), wrong: S.wrong.get(this.boss) ?? 0, waitLeft: wait, pictures: false, sound: false, title: this.t("dk_pin_for", { name: m?.name ?? "" }) }, this.t, this.h.icon)}</div></div>`;
  }
  /** Does it; when a second person must agree, their PIN is asked first and then it is done with their yes. */
  /** Another part of the till asks for the same second person. */
  second(run: (yes?: string) => TlRes, done: string): void { this.view = ""; this.ask(run, done); }
  /** One guest's bill: the payment step takes exactly this and asks for no other amount. */
  asks(amount: number): void { this.fixed = amount; this.part = ""; this.note = null; }
  asked(): number { return this.fixed; }
  private ask(run: (yes?: string) => TlRes, done: string, v?: Record<string, string | number>): void {
    const r = run(); if (!r.ok && (r.why === "tl_why_manager")) { this.next = run; this.done = done; this.from = this.view; this.view = "yes"; this.boss = ""; this.pin = ""; this.note = null; return; } this.after(r, done, v);
  }
  private after(r: TlRes & { amount?: number }, done: string, v?: Record<string, string | number>): void { this.note = r.ok ? { ok: true, text: this.t(done, v ?? { x: this.h.money(r.amount ?? 0) }) } : { ok: false, text: this.whyText(r.why) }; if (r.ok && done === "tp_ok_discount") this.view = ""; }
  private checked(on: boolean): void { if (this.blocked()) return; this.view = ""; this.on = on && !!this.cart.sale()?.lines.length; }
  private pinKey(k: string): void {
    const S = this.h.staff; if (k === "clear") this.pin = this.pin.slice(0, -1); else if (/^\d$/.test(k)) this.pin = (this.pin + k).slice(0, S.lengthOf(this.boss)); if (this.pin.length < S.lengthOf(this.boss)) return;
    const r = S.signIn(this.boss, this.pin, this.h.now() * 1000); this.pin = ""; if (!r.ok || r.view === "limited") return; const run = this.next, yes = this.boss; this.next = null; this.boss = ""; this.view = this.from; if (run) this.after(run(yes), this.done);
  }
  /** Handles every act of this part; false when the act is not its own. A PIN key counts only while a second person is asked. */
  act(a: string): boolean {
    if (this.view === "yes") { if (a.startsWith("staff:pick:")) { this.boss = a.slice(11); this.pin = ""; return true; } if (a.startsWith("pin:")) { const k = a.slice(4); if (k === "ok" || k === "clear" || /^\d$/.test(k)) this.pinKey(k); return true; } }
    if (!a.startsWith("tp:")) return false; const [, k = "", v = ""] = a.split(":"), C = this.cart, by = this.h.who(); this.note = null;
    if (k === "hold") { if (C.hold()) { this.view = ""; this.note = { ok: true, text: this.t("tp_ok_held") }; } else this.note = { ok: false, text: this.refused() }; }
    else if (k === "open") { this.view = v as TpView; this.why = ""; this.typed = ""; this.sale = ""; this.bp = 1000; }
    else if (k === "close") { if (this.view === "back" && this.sale) this.sale = ""; else this.view = ["cut", "code", "held", "back"].includes(this.view) ? "more" : ""; }
    else if (k === "no") { this.view = this.from; this.next = null; this.boss = ""; this.pin = ""; }
    else if (k === "fetch") { if (C.takeBack(v)) this.view = ""; else this.note = { ok: false, text: this.refused() }; }
    else if (k === "age") { const r = C.till.age(C.id, v as "id_seen", by); if (!r.ok) this.note = { ok: false, text: this.whyText(r.why) }; this.checked(v !== "refused"); }
    else if (k === "out") { C.remove(v); this.checked(true); }
    else if (k === "line") this.line = v; else if (k === "bp") this.bp = Number(v) || 0; else if (k === "why") this.why = v; else if (k === "sale") { this.sale = v; this.why = ""; }
    else if (k === "give") { const id = C.id, L = C.sale()?.lines ?? [], l = L.some((x) => x.id === this.line) ? this.line : (L[0]?.id ?? ""), bp = this.bp, why = this.t(`tp_r_${this.why}`); if (!this.why) this.note = { ok: false, text: this.t("tp_why_reason") }; else this.ask((yes) => C.till.discount(id, l, bp, by, why, yes), "tp_ok_discount"); }
    else if (k === "usecode") { const r = C.till.code(C.id, this.typed); if (r.ok) { this.view = ""; this.note = { ok: true, text: this.t("tp_ok_code") }; } else this.note = { ok: false, text: this.whyText(r.why) }; }
    else if (k === "take") { const id = this.sale, s = C.till.sale(id), l = s?.lines.find((x) => x.id === v), w = this.why; if (!s || !l || !w) this.note = { ok: false, text: this.t("tp_why_reason") }; else { const q = Math.min(1000, l.qty - (s.back[v] ?? 0)); this.ask((yes) => { const r = C.till.giveBack(id, { [v]: q }, by, this.t(`tp_r_${w}`), yes); if (r.ok) this.h.gaveBack?.(id, l.sku, q, r.amount ?? 0, w); return r; }, "tp_ok_back"); } }
    return true;
  }
  /** Typing in this part (data-tp); true when it was its own. */
  input(key: string, value: string): boolean { if (key === "part") { this.part = value.slice(0, 20); return true; } if (key !== "code") return false; this.typed = value.slice(0, 24); return true; }
}
