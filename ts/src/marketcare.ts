/** LynkMarket after the order, on screen (section 7, blueprint 104): one order with its help, a problem, sending an item back and a
 *  review. Every rule is ts/src/market.ts; the cloud (services/market.py) alone moves a problem, a return or money. Words: web/market. */
import type { McaLine } from "./marketcarry.js";
import type { MoOrder } from "./marketorders.js";
import { MARKET } from "./market.generated.js";
import { mkMayRepeat, mkMayReturn, mkMayReview, mkRegularDay, mkMostBack, mkLineValue, mkProblemKinds, mkReviewProblem, mkMayMove } from "./market.js";
import type { MkEvery, MkReturnRule, MkStep } from "./market.js";
import { noticeHtml } from "./errorbox.js";
import type { MwKept } from "./marketwishview.js";
import type { MkListing } from "./market.js";
import { cwhFitAskHtml, cwhSwapHtml, cwhSwaps } from "./marketchoiceview.js";
import { eyeValueHtml } from "./eye.js";
import { personNameHtml, type ShownName } from "./personname.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import type { PicProblem } from "./brandview.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

export interface McLine { id: string; name: string; category: string; price: number; currency: string; qty: number; /** What offers took off this line: never paid, so never given back. */ off?: number }
/** A picture in a review: a small copy to show, and where it stands. Others see it only once the cloud's own scan is clean. */
export interface McPic { id: string; src: string; state: "queued" | "confirmed" | "held"; print?: string; name?: string }
/** What people see of a review: who wrote it only when the writer chose to show their name. */
export interface McSaid { at?: number; stars: number; text: string; answer: string | null; pics?: McPic[]; by?: ShownName | null }
export interface McProblem { picked?: string[]; kind: string; step: "open" | "offered" | "with_support" | "settled"; offer: { outcome: string; amount: number } | null; outcome: string }
/** One order of the person: what was bought, where it stands, and what was said about it since. */
export interface McOrder {
  order: string; shop: string; when: string; lines: McLine[]; step: MkStep; since: number; delivery: number; back: number; given?: Record<string, number>; cash: boolean; rule: MkReturnRule | null;
  problem: McProblem | null; rets: Record<string, string>; /** What was asked for instead of the money: the new one's name. */ swaps?: Record<string, string>; revs: Record<string, number>; owed: { amount: number; done: boolean } | null;
  said?: Record<string, McSaid>; /** Lines with whoever brings it, while it is on its way. */ carry?: McaLine[];
  /** What was added: a time, a gift, a note, the receiver's own link. */ wish?: MwKept; code?: string; /** The cards it is paid with and what each held, for a change. */ held?: { id: string; held: number }[];
  offers?: readonly string[];                           // the shop's offers it had: one that counts once is not given again
  run?: MoOrder;                                      // where it stands between paying and receiving (ts/src/marketorders.ts)
}
export interface McForm { kind: string; picked: string[]; want: string; text: string; stars: number; tried: boolean; swap: string; fit: string; named: boolean; pics: McPic[]; why: { problems: PicProblem[]; src: string } | null }
export interface McLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (minor: number, currency: string) => string; num: (n: number, digits?: number) => string; btn: { primary: string; secondary: string }; lang: string; online: boolean; /** A moment in the reader's own words, seconds. */ clock?: (s: number) => string }
export const mcForm = (): McForm => ({ kind: "", picked: [], want: "refund", text: "", stars: 0, tried: false, swap: "", fit: "", named: false, pics: [], why: null });

export const MC_LINES = (p: McOrder) => p.lines.map((l) => ({ listing: l.id, price: l.price, qty_milli: l.qty * 1000, off: l.off ?? 0 }));
/** What one piece really cost, whole minor units. */
const mcPaidEach = (l: McLine): number => Math.floor((l.price * l.qty - (l.off ?? 0)) / l.qty);
const mcPicked = (p: McOrder, f: McForm): string[] => (f.kind === "not_arrived" ? p.lines.map((l) => l.id) : f.picked);
/** Why the form cannot go yet, or null. */
export function mcMissing(what: "report" | "return" | "review", p: McOrder, f: McForm, now: number): string | null {
  if (what === "report") return !mkProblemKinds(p.step, p.since, now).includes(f.kind) ? "mk_need_kind_how" : mcPicked(p, f).length ? null : "mk_need_item_how";
  if (what === "return") return f.picked.length ? null : "mk_need_item_how";
  const no = mkReviewProblem(f.stars, f.text.trim());
  return !f.picked.length ? "mk_need_item_how" : no === "stars" ? "mk_need_stars_how" : no ? "mk_no_contact_how" : null;
}
const mcBad = (what: "report" | "return" | "review", p: McOrder, f: McForm, o: McLook, now: number): string => { const m = f.tried ? mcMissing(what, p, f, now) : null; return m ? noticeHtml(o.t, { level: "error", text: o.t(m === "mk_no_contact_how" ? "mk_no_contact" : "mk_need"), how: o.t(m) }) : ""; };
const mcSend = (act: string, word: string, o: McLook): string => `${o.online ? "" : noticeHtml(o.t, { level: "info", text: o.t("fd_go_online") })}<button type="button" class="${o.btn.primary}" data-send data-act="mk:${act}"${o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`}>${o.esc(o.t(word))}</button>`;
function mcChoose(name: string, legend: string, items: readonly { id: string; label: string; note?: string; on: boolean; act: string }[], many: boolean, why: string, o: McLook): string {
  return `<fieldset class="mk-choose" data-must id="${name}Set" data-order="fixed" data-why="${why}"><legend>${o.esc(legend)}</legend>${items.map((x) => `<label>${many ? `<input type="checkbox" data-act="toggle:mk:${x.act}"${x.on ? " checked" : ""}>` : `<input type="radio" name="${name}" data-act="toggle:mk:${x.act}"${x.on ? " checked" : ""}>`}<span class="mk-by"><span>${o.esc(x.label)}</span>${x.note ? `<span class="mk-sub">${o.esc(x.note)}</span>` : ""}</span></label>`).join("")}</fieldset>`;
}
const mcText = (id: string, draft: string, label: string, hint: string, f: McForm, o: McLook, must = false): string => `<div class="mk-find"><label for="${id}">${o.esc(o.t(label))}</label><textarea id="${id}"${must ? " data-must" : ""} rows="4" maxlength="${MARKET.reviews.longest_text}" placeholder="${o.esc(o.t(hint))}" data-in="mk:caretext" data-draft="market:${o.esc(draft)}">${o.esc(f.text)}</textarea></div>`;
const mcName = (l: McLine, o: McLook): string => `${l.name} × ${o.num(l.qty)}`;
const RET_WORD: Record<string, string> = { asked: "mk_ret_asked", accepted: "mk_ret_accepted", back: "mk_ret_back", refused: "mk_ret_refused" };

/** One order: what was bought, what is happening with it, and only the help that is possible today. */
/** What the buyer may do while an order is still to come: cancel it before the shop accepts, and the code that hands it over. */
function mcRunHtml(p: McOrder, o: McLook): string {
  const { t, esc } = o, r = p.run, off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, cur = p.lines[0]?.currency ?? ""; if (!r) return "";
  const back = r.refund === "none" ? "" : noticeHtml(t, { level: r.refund === "returned" ? "success" : "info", text: t(r.refund === "returned" ? "mk_owed_done" : "mk_owed", { amount: o.money(r.paid, cur) }), ...(r.refund === "returned" ? {} : { how: t("mk_owed_how") }) });
  const hand = r.way === "online" || !["ready", "on_the_way"].includes(r.step) ? "" : `<section class="mk-box mk-hand">${r.code ? `<div class="mk-code">${eyeValueHtml({ id: `mk-${r.id}`, value: r.code, words: { show: t("mk_o_code"), hide: t("fd_eye_hide") } })}</div><p>${esc(t("mk_o_give"))}</p>` : ""}<button type="button" class="${r.code ? o.btn.secondary : o.btn.primary}" data-act="mk:code"${off}>${esc(t(r.code ? "mk_o_new" : "mk_o_code"))}</button></section>`;
  const stop = mkMayMove(r.step, "cancelled", "buyer") ? "" : `<details class="mk-tools"><summary>${esc(t("tl_cancel"))}</summary><button type="button" class="${o.btn.secondary}" data-act="mk:cancel"${off}>${esc(t("mk_o_sure"))}</button></details>`;
  const change = r.step === "placed" ? `<button type="button" class="${o.btn.secondary}" data-act="mk:change:${esc(p.order)}"${off}>${o.icon("ui-edit")}<span>${esc(t("mko_w_change"))}</span></button>` : "";
  const by = r.step === "accepted" && r.readyBy !== null && o.clock ? `<p class="mk-sub">${esc(t("mk_ready_by", { time: o.clock(r.readyBy) }))}</p>` : "";
  return back + by + hand + change + stop;
}
export function mcOrderHtml(p: McOrder, shop: string, now: number, o: McLook, tracker = "", kept = "", other = ""): string {
  const { t, esc } = o, b = p.problem, cur = p.lines[0]?.currency ?? "";
  const items = p.lines.map((l) => { const bits = [p.rets[l.id] ? t(RET_WORD[p.rets[l.id]!] ?? "mk_ret_asked") : "", p.swaps?.[l.id] ? t("mko_for", { what: p.swaps[l.id]! }) : "", p.revs[l.id] ? t("mk_your_stars", { stars: o.num(p.revs[l.id]!) }) : ""].filter(Boolean); return `<li${bits.length ? "" : ` class="mk-plain"`}><span class="mk-lname">${esc(mcName(l, o))}</span>${bits.length ? `<span class="mk-sub">${esc(bits.join(" · "))}</span>` : ""}<span class="mk-line">${esc(o.money(mkLineValue({ listing: l.id, price: l.price, qty_milli: l.qty * 1000, off: l.off ?? 0 }), l.currency))}</span></li>`; }).join("");
  const problem = !b ? "" : b.step === "open" ? noticeHtml(t, { level: "info", text: t("mk_p_open", { n: o.num(MARKET.problems.answer_hours) }), how: t("mk_p_fair") })
    : b.step === "with_support" ? noticeHtml(t, { level: "info", text: t("mk_p_support") })
    : b.step === "settled" ? noticeHtml(t, { level: "success", text: t("mk_p_settled") })
    : `<div class="mk-offer">${noticeHtml(t, { level: "info", text: b.offer?.outcome === "refund" ? t("mk_p_offer", { amount: o.money(b.offer.amount, cur) }) : t(b.offer?.outcome === "replace" ? "mk_p_offer_new" : "mk_p_offer_no"), how: t("mk_p_fair") })}<div class="mk-acts"><button type="button" class="${o.btn.secondary}" data-act="mk:offer:yes">${esc(t("mk_accept"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:offer:no">${esc(t("mk_disagree"))}</button></div></div>`;
  const owed = p.owed ? noticeHtml(t, { level: p.owed.done ? "success" : "info", text: t(p.owed.done ? "mk_owed_done" : "mk_owed", { amount: o.money(p.owed.amount, cur) }), ...(p.owed.done ? {} : { how: t(p.cash ? "mk_owed_cash" : "mk_owed_how") }) }) + (p.cash && !p.owed.done ? `<button type="button" class="${o.btn.secondary}" data-act="mk:gotback">${esc(t("mk_got_back"))}</button>` : "") : "";
  const can = [mkProblemKinds(p.step, p.since, now).length && (!b || b.step === "settled") ? ["report", "mk_tell_problem", "ui-warning"] : null,
    p.step === "received" && p.lines.some((l) => !p.rets[l.id] && mkMayReturn(p.rule, l.category, p.since, now) === null) ? ["return", "mk_return", "ui-undo"] : null,
    mkMayReview(p.step, p.since, now) && p.lines.some((l) => !p.revs[l.id]) ? ["review", "mk_review", "ui-edit"] : null].filter((x): x is [string, string, string] => !!x);
  return `<h1>${esc(t("mk_from_shop", { shop }))}</h1><p class="mk-sub">${esc(p.when)} · <span dir="ltr">${esc(p.order)}</span></p>${tracker}${mcRunHtml(p, o)}${other}${problem}${owed}${Object.values(p.said ?? {}).some((x) => x.pics?.some((y) => y.state === "held")) ? noticeHtml(t, { level: "info", text: t("bd_asked") }) : ""}<section class="mk-box"><ul class="mk-lines" data-order="fixed" data-why="time_size">${items}</ul>${kept}</section>
    ${can.length ? `<div class="mk-help" data-order="fixed" data-why="most_used">${can.map(([a, w, i]) => `<button type="button" class="${o.btn.secondary}" data-act="mk:${a}:${esc(p.order)}">${o.icon(i)}<span>${esc(t(w))}</span></button>`).join("")}</div>` : ""}<p class="mk-note">${esc(mcRule(p, o))}</p>`;
}
const mcRule = (p: McOrder, o: McLook): string => mcRuleText(p.rule, o);
/** A shop's own return rule in words, shown before anyone pays and on the order. */
export const mcRuleText = (r: MkReturnRule | null | undefined, o: Pick<McLook, "t" | "num">): string => (r ? `${o.t("mk_r_days", { n: o.num(r.days) })} ${o.t(r.who_pays === "shop" ? "mk_r_shop" : "mk_r_buyer")}` : o.t("mk_r_none"));
export function mcReportHtml(p: McOrder, f: McForm, now: number, o: McLook, helper = ""): string {
  const { t, esc } = o, cur = p.lines[0]?.currency ?? "", most = mkMostBack(MC_LINES(p), p.delivery, p.back, mcPicked(p, f), p.given);
  return `<h1>${esc(t("mk_tell_problem"))}</h1>${mcBad("report", p, f, o, now)}<section class="mk-box" data-form>${mcChoose("mcKind", t("mk_what"), mkProblemKinds(p.step, p.since, now).map((k) => ({ id: k, label: t(`mk_k_${k}`), on: f.kind === k, act: `kind:${k}` })), false, "most_used", o)}
    ${f.kind && f.kind !== "not_arrived" ? mcChoose("mcItem", t("mk_which"), p.lines.map((l) => ({ id: l.id, label: mcName(l, o), on: f.picked.includes(l.id), act: `pick:${l.id}` })), true, "time_size", o) : ""}
    ${mcChoose("mcWant", t("mk_want"), MARKET.problems.wants.map((k) => ({ id: k, label: t(k === "refund" ? "mk_want_money" : "mk_want_new"), ...(k === "refund" && most ? { note: t("mk_up_to", { amount: o.money(most, cur) }) } : {}), on: f.want === k, act: `want:${k}` })), false, "most_used", o)}
    ${mcText("mcText", `report:${p.order}`, "mk_tell_shop", "mk_tell_hint", f, o)}${helper}${mcSend("send:report", "mk_send_shop", o)}<p class="mk-note">${esc(t("mk_p_fair"))}</p></section>`;
}
export function mcReturnHtml(p: McOrder, f: McForm, now: number, o: McLook, goods: readonly MkListing[] = []): string {
  const { t, esc } = o, can = p.lines.filter((l) => !p.rets[l.id] && mkMayReturn(p.rule, l.category, p.since, now) === null), cur = p.lines[0]?.currency ?? "";
  const back = p.lines.filter((l) => f.picked.includes(l.id)).reduce((n, l) => n + l.price * l.qty - (l.off ?? 0), 0);
  const one = f.picked.length === 1 ? p.lines.find((l) => l.id === f.picked[0]) : undefined, swaps = one ? cwhSwaps(one.id, mcPaidEach(one), one.qty, goods).filter((x) => !p.lines.some((l) => l.id === x.id)) : [];
  return `<h1>${esc(t("mk_return"))}</h1>${mcBad("return", p, f, o, now)}<section class="mk-box" data-form><p>${esc(mcRule(p, o))}</p>${mcChoose("mcItem", t("mk_which"), can.map((l) => ({ id: l.id, label: mcName(l, o), note: o.money(l.price * l.qty - (l.off ?? 0), l.currency), on: f.picked.includes(l.id), act: `pick:${l.id}` })), true, "time_size", o)}
    ${one ? cwhSwapHtml(goods.find((x) => x.id === one.id), mcPaidEach(one), one.qty, swaps, f.swap, o) : ""}${back && !f.swap ? `<dl class="mk-sums"><div class="mk-total"><dt>${esc(t("mk_you_get"))}</dt><dd>${esc(o.money(back, cur))}</dd></div></dl>` : ""}${mcSend("send:return", f.swap ? "mko_ask" : "mk_ask_return", o)}<p class="mk-note">${esc(t(f.swap ? "mko_after" : "mk_r_after"))}</p></section>`;
}
/** The pictures of a review: the picture rules first, then up to the most a review may have; a refused one says every reason and its fix. */
function mcPicsHtml(f: McForm, o: McLook): string {
  const { t, esc } = o, most = MARKET.reviews.pictures.most;
  const kept = f.pics.length ? `<ul class="mk-thumbs" data-order="fixed" data-why="time_size">${f.pics.map((x, i) => `<li>${pictureHtml(x.src, t("mk_v_pic", { n: o.num(i + 1) }), "1 / 1")}${uploadHtml(x.name || t("mk_v_pic", { n: o.num(i + 1) }), 0, x.state === "held" ? "accepted" : x.state, t)}<button type="button" class="${o.btn.secondary}" data-act="mk:pic:drop:${i}" aria-label="${esc(`${t("mk_remove")}: ${t("mk_v_pic", { n: o.num(i + 1) })}`)}">${esc(t("mk_remove"))}</button>${x.state === "held" ? noticeHtml(t, { level: "info", text: t("bd_asked") }) : ""}</li>`).join("")}</ul>` : "";
  const why = f.why ? `${markedPictureHtml(t, f.why.src, f.why.problems)}${pictureProblemsHtml(t, f.why.problems, "mk:pic", "mcPic")}` : "";
  return `<section class="mk-pics"><h2>${esc(t("mk_v_pics", { n: o.num(most) }))}</h2><p class="mk-note">${esc(t("mk_v_pics_note"))}</p>${kept}<div class="mk-picwhy">${why}</div>${f.pics.length < most ? `${pictureRulesHtml(t, "review_photo")}<div class="bd-acts"><input class="bd-file" id="mcPic" type="file" accept="image/png,image/jpeg,image/webp" data-file="mk:pic" aria-describedby="mcPic-msg"><label class="${o.btn.secondary} bd-upload" for="mcPic">${o.icon("ui-plus")}<span>${esc(t("bd_add"))}</span></label></div>` : ""}</section>`;
}
export function mcReviewHtml(p: McOrder, f: McForm, now: number, o: McLook, me: ShownName | null = null, goods: readonly MkListing[] = []): string {
  const { t, esc } = o, can = p.lines.filter((l) => !p.revs[l.id]);
  return `<h1>${esc(t("mk_review"))}</h1>${mcBad("review", p, f, o, now)}<section class="mk-box" data-form>${mcChoose("mcItem", t("mk_which"), can.map((l) => ({ id: l.id, label: l.name, on: f.picked.includes(l.id), act: `only:${l.id}` })), false, "time_size", o)}
    <fieldset class="mk-choose mk-starpick" data-must id="mcStarsSet" data-order="fixed" data-why="time_size"><legend>${esc(t("mk_how_many"))}</legend><div>${Array.from({ length: MARKET.reviews.stars }, (_, i) => i + 1).map((n) => `<label><input type="radio" name="mcStars" data-act="toggle:mk:star:${n}"${f.stars === n ? " checked" : ""} aria-label="${esc(t("mk_out_of", { stars: o.num(n) }))}"><span aria-hidden="true">${esc(o.num(n))}</span></label>`).join("")}</div>${f.stars ? `<p class="mk-sub">${esc(t("mk_out_of", { stars: o.num(f.stars) }))}</p>` : ""}</fieldset>
    ${goods.some((x) => f.picked.includes(x.id) && x.pick?.["size"]) ? cwhFitAskHtml(f.fit, o) : ""}${mcText("mcText", `review:${p.order}`, "mk_your_review", "hint_answer", f, o)}${mcPicsHtml(f, o)}${me ? `<label class="mk-tick"><input type="checkbox" data-act="toggle:mk:named"${f.named ? " checked" : ""}><span>${esc(t("mk_v_named"))}</span></label><div class="mk-note">${f.named ? personNameHtml(me, t, o.icon("ui-check")) : esc(t("mk_v_unnamed"))}</div>` : ""}${mcSend("send:review", "mk_publish", o)}<p class="mk-note">${esc(t("mk_v_rule"))}</p></section>`;
}
/** What a tap in a form does (without its "mk:"); false when it is not one of these. */
export function mcTap(f: McForm, what: string, v: string): boolean {
  switch (what) {
    case "kind": f.kind = v; return true;
    case "fit": f.fit = v; return true;
    case "swap": f.swap = v; return true;
    case "pick": f.swap = ""; f.picked = f.picked.includes(v) ? f.picked.filter((x) => x !== v) : [...f.picked, v]; return true;
    case "only": f.fit = ""; f.picked = [v]; return true;
    case "want": f.want = v; return true;
    case "named": f.named = !f.named; return true;
    case "star": f.stars = Number(v) || 0; return true;
    default: return false;
  }
}
/** The form was accepted: the order shows what was asked. Everything after that is the cloud's. */
export function mcSent(what: "report" | "return" | "review", p: McOrder, f: McForm, me: ShownName | null = null, goods: readonly MkListing[] = []): void {
  if (what === "report") p.problem = { picked: [...f.picked], kind: f.kind, step: "open", offer: null, outcome: "" };
  if (what === "return") for (const id of f.picked) { p.rets[id] = "asked"; const to = goods.find((x) => x.id === f.swap); if (to) (p.swaps ??= {})[id] = to.name; }
  if (what === "review") for (const id of f.picked) { p.revs[id] = f.stars; (p.said ??= {})[id] = { stars: f.stars, text: f.text.trim(), answer: null, pics: f.pics, by: f.named ? me : null }; }
}

// ---- regular orders
/** One regular order: what repeats, up to how much, and where it stands. The cloud (services/market.py) places each order. */
export interface McRegular { id: string; shop: string; what: string; every: MkEvery; first: number; n: number; total: number; most: number; currency: string; state: "waiting" | "on" | "stopped" }
export const mcDay = (day: number, lang: string): string => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day * 86_400_000));
const EVERY_WORD: Record<MkEvery, string> = { week: "mk_every_week", two_weeks: "mk_every_two_weeks", month: "mk_every_month" };
/** The choice under How you receive it: just once, or again and again at the shop's own discount. */
export function mcRepeatHtml(items: readonly { category: string }[], offBps: number | null | undefined, every: string, pct: number, most: (pct: number) => number, currency: string, first: number, lang: string, o: McLook): string {
  if (offBps === null || offBps === undefined || !mkMayRepeat(items)) return "";
  const { t, esc } = o, less = offBps ? { note: t("mk_reg_off", { n: o.num(offBps / 100, offBps % 100 ? 2 : 0) }) } : {};
  return mcChoose("mcOften", t("mk_often"), [{ id: "", label: t("mk_once"), on: !every, act: "often:" }, ...MARKET.regular.every.map((e) => ({ id: e, label: t(EVERY_WORD[e]), ...less, on: every === e, act: `often:${e}` }))], false, "time_size", o)
    + (every ? `${mcChoose("mcMost", t("mk_reg_most"), MARKET.regular.most_choices_pct.map((p) => ({ id: String(p), label: t("mk_up_to", { amount: o.money(most(p), currency) }), on: pct === p, act: `most:${p}` })), false, "time_size", o)}<p class="mk-note">${esc(`${t("mk_reg_note", { n: o.num(MARKET.regular.tell_days) })} ${t("mk_reg_first", { date: mcDay(first, lang) })}`)}</p>` : "");
}
/** The person's regular orders, each with its next day; Skip and Stop take one tap. */
export function mcRegularsHtml(list: readonly McRegular[], shopName: (id: string) => string, lang: string, o: McLook): string {
  const { t, esc } = o, off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  return list.length ? `<h2>${esc(t("mk_regular"))}</h2>${list.map((r) => `<section class="mk-box"><h3 class="mk-plainh">${esc(t("mk_from_shop", { shop: shopName(r.shop) }))}</h3><p>${esc(r.what)}</p><p class="mk-sub">${esc(`${t(EVERY_WORD[r.every])} · ${o.money(r.total, r.currency)} · ${t("mk_up_to", { amount: o.money(r.most, r.currency) })}`)}</p>
    ${r.state === "stopped" ? noticeHtml(t, { level: "success", text: t("mk_reg_stopped") }) : r.state === "waiting" ? noticeHtml(t, { level: "info", text: t("mk_reg_waiting") }) : `<p><strong>${esc(t("mk_reg_next", { date: mcDay(mkRegularDay(r.first, r.every, r.n), lang) }))}</strong></p>`}
    ${r.state === "stopped" ? "" : `<div class="mk-acts">${r.state === "on" ? `<button type="button" class="${o.btn.secondary}" data-act="mk:skip:${esc(r.id)}"${off}>${esc(t("mk_reg_skip"))}</button>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:stop:${esc(r.id)}"${off}>${esc(t("mk_reg_stop"))}</button></div>`}</section>`).join("")}` : "";
}
