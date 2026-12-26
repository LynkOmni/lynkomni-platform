/** Self-checkout on screen (LynkPOS; engine ts/src/selflive.ts): the shopper's steps on LynkKiosk, and the short list on a staff device where a
 *  member of staff answers. The shopper always reads why somebody is coming, in words that accuse nobody. Words: web/pos (prefix slf_);
 *  acts sf:…; typing data-in="sf:code"; styles web/shell/self.css. No page draws its own. */
import { noticeHtml } from "./errorbox.js";
import type { GeGuess, GePic, LiveGoodEye } from "./goodeye.js";
import type { LiveSelf, SfHelp } from "./selflive.js";
import type { ScanCamera } from "./scanview.js";

type SfT = (k: string, v?: Record<string, string | number>) => string;
export interface SfHost { t: SfT; icon: (id: string) => string; money: (n: number) => string; weight: (grams: number) => string; name: (sku: string) => string; online: () => boolean; camera?: () => ScanCamera; /** Codes to try, labelled Sample. */ samples?: () => readonly { code: string; name: string }[]; /** The camera above the scale: what the shop's staff taught it, a picture of the plate now, and drawn goods to try, labelled Sample. */ eye?: LiveGoodEye; grab?: () => GePic | null; plates?: () => readonly { name: string; grams: number; pic: () => GePic }[]; price?: (sku: string) => string; redraw: () => void; signal?: (good: boolean) => void; /** The money is confirmed: the device writes its events. */ paid: (S: LiveSelf) => void; /** Digits of any script as 0 to 9. */ digits: (s: string) => string }
const sfEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SF_WAIT: Record<SfHelp["why"], string> = { age: "slf_wait_age", weight: "slf_wait_weight", taken_off: "slf_wait_check", drawn: "slf_wait_check", asked: "slf_wait" };
const SF_DESK: Record<SfHelp["why"], string> = { age: "slf_d_age", weight: "slf_d_weight", taken_off: "slf_d_taken_off", drawn: "slf_d_drawn", asked: "slf_d_asked" };

export class SelfPage {
  note: { ok: boolean; text: string } | null = null; code = ""; kept = false; /** The step for goods without a code: what the camera suggests (null when the scale is empty), or all of them. */ private step: { seen?: GeGuess[] | null; all?: boolean } | null = null;
  constructor(readonly S: LiveSelf, private readonly h: SfHost) {}
  private btn(act: string, word: string, cls = "", name = "", off = ""): string { return `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="sf:${sfEsc(act)}"${off ? ` disabled data-why="${sfEsc(this.h.t(off))}"` : ""}${name ? ` aria-label="${sfEsc(`${this.h.t(word)}: ${name}`)}"` : ""}>${sfEsc(this.h.t(word))}</button>`; }
  begin(): void { this.step = null; this.note = null; this.code = ""; this.kept = false; this.S.begin(); }
  leave(): void { this.S.leave(); this.step = null; this.note = null; this.code = ""; this.kept = false; }
  /** Staff or the payment provider answered somewhere else. */
  told(h: SfHelp | null): void { if (h?.state === "refused" && h.why !== "age") this.kept = true; else if (h?.state === "refused") this.note = { ok: true, text: this.h.t("slf_age_out") }; else this.note = null; this.h.redraw(); }
  answered(ok: boolean): void { const s = this.S.basket(), p = s?.pays.find((x) => x.state === "waiting"); if (!s || !p) return; this.S.till.answer(s.id, p.id, ok ? "confirmed" : "failed"); this.note = ok ? null : { ok: false, text: this.h.t("slf_failed") }; if (this.S.basket()!.state === "done") this.h.paid(this.S); this.h.signal?.(ok); this.h.redraw(); }
  read(text: string): void {
    const c = this.h.digits(text).trim(); if (!c) return; const r = this.S.scan(c); this.h.signal?.(r.ok); if (r.ok) this.code = "";
    this.note = r.ok ? null : { ok: false, text: this.h.t(r.why === "tl_why_stopped" ? "slf_why_stopped" : r.why === "tl_why_state" ? "slf_wait" : "slf_why_code") }; this.h.redraw();
  }
  html(): string {
    const { t } = this.h, S = this.S, s = S.basket(), w = S.waiting();
    if (this.kept) return `<div class="slf-big" role="status">${this.h.icon("ui-user")}<strong>${sfEsc(t("slf_kept"))}</strong>${this.btn("new", "slf_end", "primary")}</div>`;
    if (!s) return ""; const T = S.till.total(s.id);
    if (s.state === "done") return `<div class="slf-big" role="status">${this.h.icon("ui-check")}<strong>${sfEsc(t("slf_paid"))}</strong><p>${sfEsc(t("total"))}: ${sfEsc(this.h.money(T.total))}</p><p class="note"><bdi>${sfEsc(s.receipt)}</bdi></p>${this.btn("new", "slf_end", "primary")}</div>`;
    const byWeight = S.loose(), lines = s.lines.map((l, i) => { const x = T.lines[i]!, n = this.h.name(l.sku), q = l.qty % 1000 || byWeight.includes(l.sku) ? this.h.weight(l.qty) : `${l.qty / 1000} ×`; return `<li><span><strong>${sfEsc(n)}</strong><small>${sfEsc(q)}</small></span><span>${sfEsc(this.h.money(x.net))}</span>${s.state === "open" && !w ? this.btn(`less:${l.id}`, "tp_take_out", "link", n) : ""}</li>`; }).join("");
    const sum = s.lines.length ? `<ul class="slf-list" data-names="off">${lines}</ul>${T.off ? `<p class="slf-off"><span>${sfEsc(t("tp_offers"))}</span><span>−${sfEsc(this.h.money(T.off))}</span></p>` : ""}<p class="slf-total"><span>${sfEsc(t("total"))}</span><strong>${sfEsc(this.h.money(T.total))}</strong></p>` : `<p class="note">${sfEsc(t("slf_hint"))}</p>`;
    if (w) return `<div class="slf-big" role="status">${this.h.icon("ui-user")}<strong>${sfEsc(t(SF_WAIT[w.why]))}</strong></div>${sum}`;
    if (s.state === "paying") return `<div class="slf-big" role="status">${this.h.icon("ui-sync")}<strong>${sfEsc(t("waiting_partner"))}</strong></div>${sum}`;
    if (this.step) return this.looseHtml();
    const cam = this.h.camera?.(), eye = cam ? `${cam.state === "on" ? `<video class="slf-eye" id="${sfEsc(cam.video)}" muted playsinline aria-label="${sfEsc(t("slf_hint"))}"></video>` : ""}${cam.state === "none" ? "" : this.btn("cam", cam.state === "on" ? "slf_camera_off" : "slf_camera")}` : "";
    const tries = this.h.samples?.() ?? [], net = this.h.online();
    return `${this.note ? noticeHtml(t, this.note.ok ? { level: "info", text: this.note.text } : { level: "error", text: this.note.text, how: t("slf_how") }) : ""}${sum}
      ${s.lines.length ? `<div class="slf-acts">${(["card", "mobile_money"] as const).map((k) => this.btn(`pay:${k}`, `method_${k}`, "primary", t("pay"), net ? "" : "slf_offline")).join("")}</div>${net ? "" : `<p class="note">${sfEsc(t("slf_offline"))}</p>`}` : ""}
      <div class="slf-scan">${eye}<label class="slf-code" for="sfCode"><span>${sfEsc(t("slf_type"))}</span><input id="sfCode" data-in="sf:code" inputmode="numeric" autocomplete="off" value="${sfEsc(this.code)}" placeholder="6001234500130"></label>${this.btn("add", "slf_add")}</div>
      ${S.bag === null ? "" : `<p class="note">${sfEsc(t("slf_scale", { g: this.h.weight(S.bag) }))}</p>`}
      ${tries.length ? `<div class="slf-tries"><p class="note">${sfEsc(t("slf_try"))}</p>${tries.map((x) => `<button type="button" data-act="sf:try:${sfEsc(x.code)}">${sfEsc(x.name)}</button>`).join("")}</div>` : ""}
      <div class="slf-acts">${S.loose().length ? this.btn("loose", "slf_l_open") : ""}${this.btn("call", "slf_call")}</div>`;
  }
  /** Goods without a code: on the scale, looked at on the device, and chosen by the shopper. */
  private looseHtml(): string {
    const { t } = this.h, S = this.S, P = this.step!, cam = this.h.camera?.(), tries = this.h.plates?.() ?? [], all = P.all || (P.seen !== undefined && P.seen !== null && !P.seen.length) || (P.seen === undefined && !this.h.eye), one = (sku: string): string => `<button type="button" data-act="sf:it:${sfEsc(sku)}"><strong>${sfEsc(this.h.name(sku))}</strong>${this.h.price ? `<small>${sfEsc(this.h.price(sku))}</small>` : ""}</button>`;
    const eye = !this.h.eye || !cam ? "" : `${cam.state === "on" ? `<video class="slf-eye" id="${sfEsc(cam.video)}" muted playsinline aria-label="${sfEsc(t("slf_l_look"))}"></video>${this.btn("look", "slf_l_look", "primary")}` : cam.state === "none" ? "" : this.btn("cam", "slf_camera")}`;
    return `<h2 class="slf-h">${sfEsc(t("slf_l_open"))}</h2><p class="note">${sfEsc(t("slf_l_rule"))}</p>${this.note ? noticeHtml(t, { level: "error", text: this.note.text, how: t("slf_how") }) : ""}
      ${S.plate ? `<p class="slf-total"><span>${sfEsc(t("slf_scale", { g: this.h.weight(S.plate) }))}</span></p>` : ""}${P.seen === null ? `<p role="status">${sfEsc(t("slf_l_empty"))}</p>` : ""}
      ${all ? `<div class="slf-goods">${S.loose().map(one).join("")}</div>` : P.seen?.length ? `<p role="status"><strong>${sfEsc(t("slf_l_one"))}</strong></p><div class="slf-goods">${P.seen.map((g) => one(g.sku)).join("")}${this.btn("else", "slf_l_else")}</div>` : ""}
      ${eye ? `<div class="slf-scan">${eye}</div>` : ""}${tries.length ? `<div class="slf-tries"><p class="note">${sfEsc(t("slf_try"))}</p>${tries.map((x, i) => `<button type="button" data-act="sf:plate:${i}">${sfEsc(x.name)}</button>`).join("")}</div>` : ""}
      <div class="slf-acts">${all || P.seen?.length ? "" : this.btn("else", "slf_l_else")}${this.btn("back", "tp_back")}</div>`;
  }
  private look(p: GePic | null): void { this.step = { seen: p && this.h.eye ? this.h.eye.guess(p) : null }; }
  /** True when the act was this part's own. "end" means the visit is over. */
  act(a: string): boolean | "end" {
    if (!a.startsWith("sf:")) return false; const [, k = "", ...rest] = a.split(":"), v = rest.join(":"), S = this.S;
    if (k === "try") this.read(v); else if (k === "add") this.read(this.code); else if (k === "cam") this.h.camera?.().toggle(); else if (k === "less") { S.less(v); this.note = null; } else if (k === "loose") { this.step = {}; this.note = null; } else if (k === "back") { this.step = null; this.note = null; } else if (k === "else") { this.step = { all: true }; this.note = null; }
    else if (k === "look") { this.note = null; this.look(this.h.grab?.() ?? null); } else if (k === "plate") { const x = this.h.plates?.()[Number(v)]; this.note = null; if (x) { S.plate = x.grams || null; this.look(x.pic()); } }
    else if (k === "it") { const r = S.take(v); this.h.signal?.(r.ok); this.note = r.ok ? null : { ok: false, text: this.h.t(r.why === "tl_why_amount" ? "slf_l_empty" : "slf_why_code") }; if (r.ok) this.step = null; } else if (k === "call") { S.call(); this.note = null; }
    else if (k === "pay") { this.note = null; if (this.h.online() && S.ready()) S.pay(v as "card"); } else if (k === "new") { this.kept = false; return "end"; }
    return true;
  }
  input(v: string): void { this.code = v.slice(0, 20); }
}

/** What waits for a member of staff, newest last, on a staff device after their own PIN. `out` says what the goods should weigh and do. */
export function sfDeskHtml(S: readonly { n: number; self: LiveSelf }[], h: Pick<SfHost, "t" | "money" | "weight" | "name">, cls = { primary: "primary", ghost: "" }): string {
  const { t } = h, rows = S.flatMap((x) => x.self.helps.filter((q) => q.state === "waiting").map((q) => ({ x, q })));
  const one = ({ x, q }: (typeof rows)[number]): string => { const s = x.self.till.sale(q.sale)!, age = q.why === "age", b = (yes: boolean, word: string): string => { const c = yes ? cls.primary : cls.ghost; return `<button type="button"${c ? ` class="${c}"` : ""} data-act="tp:self:${x.n}:${q.id}:${yes ? 1 : 0}">${sfEsc(t(word))}</button>`; };
    const told = x.self.told(), why = q.why === "weight" && told !== null && x.self.bag !== null ? t("slf_d_weight", { a: h.weight(x.self.bag), b: h.weight(told) }) : t(SF_DESK[q.why], { n: x.self.till.ageNeeded(q.sale) });
    return `<li class="slf-row"><strong>${sfEsc(t("ppl_counter_n", { n: x.n }))}</strong><p>${sfEsc(why)}</p><p class="note">${sfEsc(s.lines.map((l) => `${h.name(l.sku)}${l.qty % 1000 ? ` ${h.weight(l.qty)}` : ` × ${l.qty / 1000}`}`).join(", "))} · ${sfEsc(h.money(x.self.till.total(s.id).total))}</p><div class="tp-row">${b(true, age ? "tp_age_id" : "slf_yes")}${b(false, age ? "tp_age_no" : "slf_no")}</div></li>`; };
  return `<p class="note">${sfEsc(t("slf_rule"))}</p>${rows.length ? `<ul class="slf-desk">${rows.map(one).join("")}</ul>` : `<p class="note">${sfEsc(t("slf_none"))}</p>`}`;
}
/** The camera learns the shop's own goods from its staff: each good shown a few times, how often it was right, and starting again. */
export function sfTeachHtml(eye: LiveGoodEye, goods: readonly string[], h: Pick<SfHost, "t" | "name">, cls = { primary: "primary", ghost: "", link: "link" }, camera = ""): string {
  const { t } = h, m = eye.measured(), b = (act: string, word: string, c: string, of: string): string => `<button type="button"${c ? ` class="${c}"` : ""} data-act="tp:${sfEsc(act)}" aria-label="${sfEsc(`${t(word)}: ${of}`)}">${sfEsc(t(word))}</button>`;
  return `<h3>${sfEsc(t("slf_l_teach"))}</h3><p class="note">${sfEsc(t("slf_l_teach_rule"))}</p>${m ? `<p class="note">${sfEsc(t("slf_l_right", { a: m.first, n: m.of }))}</p>` : ""}${camera}<ul class="slf-desk">${goods.map((g) => { const n = eye.known.find((k) => k.sku === g)?.looks.length ?? 0; return `<li class="slf-row"><strong>${sfEsc(h.name(g))}</strong><p class="note">${sfEsc(t("slf_l_looks", { n }))}</p><div class="tp-row">${b(`teach:${g}`, "slf_l_look", cls.primary, h.name(g))}${n ? b(`unteach:${g}`, "slf_l_forget", cls.link, h.name(g)) : ""}</div></li>`; }).join("")}</ul>`;
}
