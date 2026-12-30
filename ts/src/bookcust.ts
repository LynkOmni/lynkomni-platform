/** LynkBooking as a customer sees it (section 8; master blueprint 64.4): one search for all 16 services, what is really free with its
 *  full price, seats and times, the ticket that opens without internet, My bookings with what is owed back, a late part, price alerts,
 *  a whole trip suggested by LynkAssist and the check of a message. Only drawing and the person's own steps: every rule is in
 *  ts/src/booklive.ts and ts/src/bookfind.ts, and the payment is the host's one pay step. Words bc_ (web/bookcust) and bo_ (web/office). */
import { BOOKFIND } from "./bookfind.generated.js";
import type { BdKeep, BdRoom, BdSaid, BookCloud } from "./bookcloud.js";
import { BOOKINGS } from "./bookings.generated.js";
import { bkFormat, bkDate, bkDay } from "./booklive.js";
import type { Bk, BkAsk, BkQuote, BkRes } from "./booklive.js";
import { prepareSend, threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { bfMessage, bfRead, bfService } from "./bookfind.js";
import type { BfAsk, BfBroken, BfListing, BfNeed, BfPlan, BfRow, BfSign, BfSort, BfSvc, LiveFind } from "./bookfind.js";
import type { BpKind } from "./bookplus.js";
import { bwLeave } from "./bookleave.js";
import { checkResult } from "./checks.js";
import { ckEqualShares, ckShown, ckState } from "./checkout.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { skeletonHtml } from "./placeholder.js";
import { qrSvg } from "./qr.js";

export type BcPlace = { at: "home" } | { at: "results" } | { at: "shop"; id: string } | { at: "chat"; id: string } | { at: "item"; id: string } | { at: "ticket"; id: string } | { at: "mine" } | { at: "late"; id: string } | { at: "alerts" } | { at: "plan" } | { at: "message" } | { at: "map" } | { /** The way to a place; `of` is the booking it is for. */ at: "way"; id: string; of: string };
/** A booking several people pay, or one that someone else pays: LynkCart's collection or pay link (ts/src/checkout.ts). `me` pays part 1. */
export interface BcShare { kind: "collect" | "pay_link"; code: string; ends: number; parts: { who: string; amount: number; ref: string }[] }
/** LynkMap, handed in by the host (ts/src/bookway.ts); null until it is ready. */
export interface BcMap { from: { name: string; at: readonly [number, number] } | null; streets: () => readonly string[]; way: (to: readonly [number, number], mode: "walk" | "car", t: number) => { m: number; s: number; steps: readonly { do: string; name: string | null; m: number }[] } | null }
export interface BcState { giftCode: string; /** What a gift had over: its new code, shown once. */ giftNew: { booking: string; code: string; amount: number } | null; stars: number; rateWords: string; /** A place to sleep: stars for each part, and with whom. */ rateParts: Record<string, number>; rateAs: string; /** Everybody may read the words. */ rateOpen: boolean; /** The booking whose "for work" box is open. */ working: string; workWhy: string; workCo: string; workNo: string; /** The amount of a gift to buy, as typed. */ giftFor: string; giftForWhy: boolean; /** A gift that was bought: its code, shown once. */ bought: { code: string; amount: number; currency: string } | null;
  place: BcPlace; text: string; most: string; ask: BfAsk; more: boolean; /** The search is open on the results page. */ again: boolean; /** The picked time on the open page. */ pick: BkAsk | null;
  alertAt: string; alertWhy: string; cancelling: boolean; moving: boolean; lateMin: number; parts: BfSvc[]; plan: BfPlan | null; planned: { ids: string[]; until: number } | null;
  msg: string; signs: BfSign[] | null; /** The messages about each booking, drawn by the shared chat part. */ chats: Record<string, { from: "business" | "me"; text: string; t: number; waits?: boolean; key?: string }[]>; draft: string; warn: string[]; details: string; /** The business whose own page this is, by its handle; its own page costs it no commission. */ shop: string; told: { level: "success" | "info" | "warning"; text: string } | null; notified: Set<string>;
  /** Where the way starts: "me", "b:" and a booking, or "s:" and a street. */ from: string; mode: "walk" | "car"; sharing: boolean; shareN: number; shares: Record<string, BcShare>; copied: boolean;
}
/** What a person buys that is no booking: a pass or a gift. `pay` is LynkCart's code on a real page; on samples the host's own pay step takes `id`. */
export interface BcBuy { do: "buy"; what: "pass" | "gift"; id: string; pay: string; code: string | null; amount: number; name: string; handle: string }
/** Booking for work: the companies this person books for, and what they said (services/booking_work.py; on samples ts/src/bookwork.ts). */
export interface BcWork { companies: () => readonly { id: string; name: string }[]; state: (booking: string) => "asked" | "approved" | "refused" | undefined; ask: (company: string, booking: string, why: string) => Promise<{ ok: boolean; why?: string; state?: string }> }
export interface BcExtra { kinds: (service: string) => BpKind[]; buy: (service: string, what: { kind: string } | { gift: number }) => { id: string; amount: number; code: string | null } | null;  passes: (b: Bk) => { id: string; name: string; left: number }[]; said?: (service: string) => BdSaid[]; reviewed: (booking: string) => boolean; usePass: (booking: string, pass: string) => BkRes & { code?: string }; /** gift: the new code for what is over, given once. */ useGift: (booking: string, code: string) => BkRes & { code?: string; rest?: number; gift?: string }; review: (booking: string, stars: number, words: string, open?: boolean) => BkRes }
export interface BcWorld { /** On samples: the rooms of a stay and the way to each. */ rooms?: (booking: string) => BdRoom[]; /** Draw again, after an answer that came later. */ redraw?: () => void; work?: BcWork; /** A further room of one booking: shown with the first one. */ second?: (booking: string) => boolean; /** A picture of a place, already drawn, until the business has its own photos. */ photo?: (listing: string) => string; /** Who a booking is for, under its ticket (ts/src/bookwho.ts). */ who?: (b: { id: string; state: string }) => string; /** Passes, gifts and reviews on samples (ts/src/bookplus.ts); a real page asks the cloud. */ extra?: BcExtra; /** On a real page: the cloud decides every step on a booking (ts/src/bookcloud.ts). Without it the page works on samples. */ cloud?: { C: BookCloud; did: (r: NonNullable<BcAsked>) => void; /** The payment partner's own page for a deposit. */ setAside?: (booking: string, amount: number, code: string) => void }; F: LiveFind; me: string; online: boolean; decimals: number; currency: string; /** The person's own ticket codes, kept on their device. */ codes: ReadonlyMap<string, string>; /** Price alerts are in the person's LynkBooking Pass (services/billing.py). */ alerts: boolean; /** Whether a partner's service is switched on where the person is. */ open: (svc: BfSvc) => boolean; map: BcMap | null; /** What else belongs in My bookings, already drawn: the person's flights. */ trips: string; /** The guest's side of a home (ts/src/bookstay.ts), once it has arrived: the prices by the week and month, and what belongs under a ticket. */ stay: { prices: (service: string) => string; under: (id: string) => string; /** What the first host pays of a booking in an equal place. */ covers: (id: string) => number } | null; /** A new code for a link; it travels after the # and only its digest is kept by the cloud. */ linkCode: () => string }
export interface BcLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string; locale: string; money: (n: number, cur?: string) => string; num: (n: number, d?: number) => string; amountHint: string; chat: ChatLook; reg: ChatRegister; /** A business's own logo, or its placeholder. */ logo: (name: string) => string }
/** What the host does: ask the provider, or write the event of a step the person took. */
export type BcAsked = { do: "pay"; booking: string } | { do: "copy"; text: string } | { do: "booked" | "cancelled" | "changed" | "came"; booking: string } | BcBuy | null;

export const bcStart = (): BcState => ({ place: { at: "home" }, text: "", most: "", giftCode: "", giftNew: null, stars: 5, rateWords: "", rateParts: {}, rateAs: "", rateOpen: false, working: "", workWhy: "", workCo: "", workNo: "", giftFor: "", giftForWhy: false, bought: null, ask: { svc: "", date: "", nights: 1, guests: 1, max: null, needs: [], sort: "best" }, more: false, again: false, pick: null, alertAt: "", alertWhy: "", cancelling: false, moving: false, lateMin: 0, parts: ["hotel", "transfer", "tour"], plan: null, planned: null, msg: "", signs: null, chats: {}, draft: "", warn: [], details: "", shop: "", told: null, notified: new Set(), from: "", mode: "walk", sharing: false, shareN: 2, shares: {}, copied: false });
export const bcAddress = (S: BcState): string => {
  const p = S.place, path = S.ask.svc ? bfService(S.ask.svc)!.path : "";
  if (p.at === "shop") return `/${p.id}/booking`;
  return p.at === "home" ? "/booking" : p.at === "results" ? `/booking${path || "?step=results"}` : p.at === "item" ? "/booking?step=pick" : p.at === "map" ? `/booking${path || ""}?step=map` : `/booking?step=${p.at}`;
};

// ---- small parts
const today = (w: BcWorld): string => { const s = w.F.book.services[0]; return s ? bkDate(w.F.book.now(), w.F.book.zone(s)) : new Date(w.F.book.now() * 1000).toISOString().slice(0, 10); };
const day = (L: BcLook, d: string): string => bkFormat(L.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const moment = (L: BcLook, w: BcWorld, t: number, service: string): string => bkFormat(L.locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: w.F.book.zone(w.F.book.service(service)!) }).format(t * 1000);
const clock = (L: BcLook, w: BcWorld, t: number, service: string): string => bkFormat(L.locale, { hour: "2-digit", minute: "2-digit", timeZone: w.F.book.zone(w.F.book.service(service)!) }).format(t * 1000);
const btn = (L: BcLook, act: string, word: string, kind: "primary" | "secondary" = "secondary", more = ""): string => `<button type="button" class="${kind}" data-act="bc:${L.esc(act)}"${more}>${L.esc(word)}</button>`;
const isNights = (l: BfListing): boolean => bfService(l.svc)!.way === "nights";
const isThing = (l: BfListing): boolean => ["time", "table", "thing"].includes(bfService(l.svc)!.way);
export const bcListing = (w: BcWorld, b: Bk): BfListing | undefined => w.F.listings.find((l) => l.service === b.service) ?? w.F.others.find((l) => l.service === b.service);
/** Money that waits to go back, or a booking still ahead. */
export const bcMine = (w: BcWorld): Bk[] => w.F.book.bookings.filter((b) => b.customer === w.me && !w.second?.(b.id) && b.state !== "released" && (b.state !== "held" || b.until! > w.F.book.now())).sort((a, b) => a.from - b.from);
const ahead = (w: BcWorld, b: Bk): boolean => b.to > w.F.book.now() && ["held", "asked", "confirmed", "checked_in"].includes(b.state);
const headHtml = (L: BcLook, word: string, back = true): string => `<div class="bc-head">${back ? `<button type="button" class="bc-back" data-act="bc:back" aria-label="${L.esc(L.t("back"))}">${L.icon("ui-arrow-left")}</button>` : ""}<h1>${L.esc(word)}</h1></div>`;
const facts = (L: BcLook, l: BfListing): string => {
  const s = l.stars.n >= BOOKFIND.find.stars_from && l.stars.tenths !== null ? L.t("bc_reviews", { n: L.num(l.stars.tenths / 10, 1), total: L.num(l.stars.n) }) : L.t("bc_reviews_new");
  return [s, ...(l.metres === null ? [] : [L.t("bc_away", { n: L.num(l.metres / 1000, 1) })])].join(" · ");
};
const rowHtml = (L: BcLook, w: BcWorld, r: BfRow, S: BcState, no = 0): string => {
  const l = r.listing, when = isNights(l) ? `${day(L, r.date)}, ${L.t("bo_nights")}: ${L.num(S.ask.nights)}` : moment(L, w, r.from, l.service);
  return `<li class="bc-row"><button type="button" class="bc-open" data-act="bc:item:${L.esc(l.id)}~${r.date}"><span class="bc-ic">${no ? `<b class="bc-no">${L.esc(L.num(no))}</b>` : L.icon(bfService(l.svc)!.icon)}</span><span class="bc-txt"><strong>${L.esc(l.name)}</strong><span class="bc-sub">${L.esc(L.t(`bc_s_${l.svc}`))}</span><span class="bc-sub">${L.esc(facts(L, l))}</span><span class="bc-when${r.other_day ? " other" : ""}">${L.esc(r.other_day ? L.t("bc_other_day", { date: when }) : when)}</span></span><span class="bc-price">${r.quote.total ? `<strong>${L.esc(L.money(r.quote.total, r.quote.currency))}</strong><span class="bc-sub">${L.esc(L.t("bc_full_price"))}</span>` : `<span class="bc-free">${L.esc(L.t("bc_free"))}</span>`}</span></button></li>`;
};
const bcPick = (L: BcLook, id: string, label: string, value: string, list: readonly { v: string; w: string }[], why: string): string => `<label class="bc-f" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="bc:${id}" data-order="fixed" data-why="${why}">${list.map((x) => `<option value="${L.esc(x.v)}"${x.v === value ? " selected" : ""}>${L.esc(x.w)}</option>`).join("")}</select></label>`;
const bcCount = (L: BcLook, n: number): { v: string; w: string }[] => Array.from({ length: n }, (_, i) => ({ v: String(i + 1), w: L.num(i + 1) }));

// ---- the search
function formHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, first = today(w), days = [{ v: "", w: t("bc_any_day") }, ...Array.from({ length: 60 }, (_, i) => ({ v: bkDay(first, i), w: i ? day(L, bkDay(first, i)) : `${t("bo_today")}, ${day(L, first)}` }))];
  const svcs = menuOrder(BOOKFIND.services.map((s) => ({ id: s.id as string, label: t(`bc_s_${s.id}`) })), L.lang);
  const stay = !S.ask.svc || bfService(S.ask.svc)!.way === "nights";
  return `<div class="bc-form"><label class="bc-f bc-say" for="text"><span>${esc(t("bc_say"))}</span><input id="text" type="search" enterkeyhint="search" autocomplete="off" data-recents="booking" data-in="bc:text" placeholder="${esc(t("bc_eg"))}" value="${esc(S.text)}"></label>
    <div class="bc-grid"><label class="bc-f" for="svc"><span>${esc(t("bc_what"))}</span><select id="svc" data-in="bc:svc" data-order="alpha"><option value="" data-place="first">${esc(t("bc_everything"))}</option>${svcs.map((s) => `<option value="${esc(s.id)}"${s.id === S.ask.svc ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label>
    ${bcPick(L, "date", t("bc_day"), S.ask.date, days, "time_size")}${bcPick(L, "guests", t("bc_people"), String(S.ask.guests), bcCount(L, BOOKFIND.find.guests_max), "time_size")}${stay ? bcPick(L, "nights", t("bc_nights"), String(S.ask.nights), bcCount(L, BOOKFIND.find.nights_max), "time_size") : ""}</div>
    <details class="bc-more" data-more="1"${S.more ? " open" : ""}><summary>${esc(t("bc_more"))}</summary><div class="bc-grid"><label class="bc-f" for="most"><span>${esc(t("bc_most"))}</span><input id="most" type="text" inputmode="decimal" autocomplete="off" data-in="bc:most" placeholder="${esc(L.amountHint)}" value="${esc(S.most)}"></label>${bcPick(L, "sort", t("bc_order"), S.ask.sort, BOOKFIND.find.sorts.map((s) => ({ v: s, w: t(`bc_o_${s}`) })), "most_used")}</div>
    <fieldset class="bc-needs" data-order="alpha"><legend>${esc(t("bc_must_have"))}</legend>${menuOrder(BOOKFIND.needs.map((n) => ({ id: n as string, label: t(`bc_n_${n}`) })), L.lang).map((n) => `<label><input type="checkbox" data-act="toggle:bc:need:${esc(n.id)}"${S.ask.needs.includes(n.id as BfNeed) ? " checked" : ""}><span>${esc(n.label)}</span></label>`).join("")}</fieldset></details>${btn(L, "say", t("bc_find"), "primary")}</div>`;
}
function homeHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, next = bcMine(w).find((b) => ahead(w, b) && b.state !== "held");
  const tools: [string, string, string][] = [["mine", "ui-receipt", t("bc_mine")], ["plan", "ui-compass", t("bc_plan")], ["alerts", "ui-bell", t("bc_alerts")], ["message", "ui-lock", t("bc_msg")], ["today", "ui-clock", t("bc_j_today")], ["stall", "ui-home", t("bc_j_stall")]];
  return `${headHtml(L, t("bc_title"), false)}${formHtml(S, w, L)}${next ? cardHtml(S, w, L, next) : ""}
    <ul class="bc-tools" data-order="alpha" data-menu="booking-tools">${menuOrder(tools.map(([id, icon, label]) => ({ id, label, icon })), L.lang).map((x) => `<li><button type="button" data-act="bc:go:${x.id}">${L.icon(x.icon)}<span>${esc(x.label)}</span></button></li>`).join("")}</ul>
    ${BOOKFIND.groups.map((g) => `<section><h2 class="bc-g">${esc(t(`bc_g_${g}`))}</h2><ul class="bc-svcs" data-order="alpha" data-menu="booking-${g}">${menuOrder(BOOKFIND.services.filter((s) => s.group === g).map((s) => ({ id: s.id as string, label: t(`bc_s_${s.id}`), icon: s.icon as string })), L.lang).map((s) => `<li><button type="button" data-act="bc:svc:${s.id}"><span class="bc-ic">${L.icon(s.icon)}</span><span>${esc(s.label)}</span></button></li>`).join("")}</ul></section>`).join("")}`;
}
/** The words of every service in the reader's own language, for reading a typed sentence. */
export function bcWords(L: Pick<BcLook, "t" | "lang">, today: string, currency: string, decimals: number): Parameters<typeof bfRead>[1] {
  const l = (key: string): string[] => L.t(key).split(/[,،、，፣]/).map((x) => x.trim()).filter(Boolean);
  return { names: Object.fromEntries(BOOKFIND.services.map((s) => [s.id, [...l(`bc_w_${s.id}`), L.t(`bc_s_${s.id}`)]])), lang: L.lang, today, currency, decimals, nights: l("bc_w_nights"), tomorrow: [L.t("bc_w_tomorrow")] };
}
/** What the typed sentence was read as, so the person sees it before the list. */
const readBack = (S: BcState, L: BcLook): string => [S.ask.svc ? L.t(`bc_s_${S.ask.svc}`) : L.t("bc_everything"), S.ask.date ? day(L, S.ask.date) : L.t("bc_any_day"), `${L.t("bc_people")}: ${L.num(S.ask.guests)}`, ...(!S.ask.svc || bfService(S.ask.svc)!.way === "nights" ? [`${L.t("bc_nights")}: ${L.num(S.ask.nights)}`] : []), ...(S.ask.max === null ? [] : [`${L.t("bc_most")}: ${L.money(S.ask.max)}`])].join(", ");
function resultsHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, svc = S.ask.svc, gate = svc ? bfService(svc)! : null;
  const head = `${headHtml(L, svc ? t(`bc_s_${svc}`) : t("bc_everything"))}<div class="bc-ask0"><button type="button" class="bc-again" aria-expanded="${S.again}" data-act="bc:again"><span>${esc(t("bc_understood", { what: readBack(S, L) }))}</span></button>${S.again ? formHtml(S, w, L) : ""}</div>`;
  if (gate && "partner_only" in gate && !w.open(gate.id)) return head + (S.notified.has(gate.id) ? noticeHtml(t, { level: "success", text: t("done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: `bc:notify:${gate.id}` } }));
  const all = w.F.find(S.ask), rows = all.rows.filter((r) => r.listing.source === "direct" || w.open(r.listing.svc)), paid = all.paid.slice(0, 1);
  const how = `<details class="bc-more"><summary>${esc(t("bc_how_order"))}</summary><p>${esc(t("bc_order_rule"))}</p><p>${esc(t("bc_how_2", { n: L.num(BOOKFIND.find.stars_from) }))}</p></details>`;
  const sought = w.cloud?.C.sought.get(svc);
  if (!rows.length && !paid.length && sought === "asking") return `${head}<div data-wait-area data-shape="list">${skeletonHtml("list", t("loading"))}</div>`;
  if (!rows.length && !paid.length && w.cloud && sought !== "here") return head + (w.online ? noticeHtml(t, { level: "error", text: t("fd_our_side"), fix: { label: t("fd_try_again"), act: "bc:seek" } }) : "");
  if (!rows.length && !paid.length) return `${head}${noticeHtml(t, { level: "info", text: t("bc_none"), how: t("bc_none_how") })}`;
  const placed = rows.some((r) => r.listing.at);
  return `${head}<div class="bc-found"><p class="bc-sub">${esc(t("bc_found_n", { n: L.num(rows.length) }))}</p>${placed ? btn(L, "map", t("bc_map")) : ""}</div>${paid.length ? `<section class="bc-paid"><h2 class="bc-g">${esc(t("bc_advert"))}</h2><ul class="bc-list">${paid.map((r) => rowHtml(L, w, r, S)).join("")}</ul></section>` : ""}<ul class="bc-list">${rows.map((r) => rowHtml(L, w, r, S)).join("")}</ul>${how}`;
}

// ---- the map and the way there (LynkMap)
/** The places the map shows, in the order of the list, each with its number. */
export const bcPlaced = (S: BcState, w: BcWorld): BfRow[] => w.F.find(S.ask).rows.filter((r) => r.listing.at && (r.listing.source === "direct" || w.open(r.listing.svc))).slice(0, BOOKFIND.map.most);
/** The number of each row's place: what one business offers at one spot shares a number. */
export const bcNumbers = (rows: readonly BfRow[]): number[] => { const seen = new Map<string, number>(); return rows.map((r) => { const k = r.listing.at!.join(); if (!seen.has(k)) seen.set(k, seen.size + 1); return seen.get(k)!; }); };
/** The host puts LynkMap's one map part in here. */
const slot = '<div class="bc-map" data-bookmap></div>';
const metres = (L: BcLook, m: number): string => new Intl.NumberFormat(L.locale, { style: "unit", unit: m < 1000 ? "meter" : "kilometer", maximumFractionDigits: 1 }).format(m < 1000 ? Math.round(m / 10) * 10 : m / 1000);
function mapHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, rows = bcPlaced(S, w), no = bcNumbers(rows); if (!rows.length) return resultsHtml(S, w, L);
  return `${headHtml(L, t("bc_map"))}${slot}${fromHtml(S, w, L)}<ul class="bc-list" data-order="fixed" data-why="numbered">${rows.map((r, i) => rowHtml(L, w, r, S, no[i])).join("")}</ul>`;
}
/** Where the person starts: where they are now, one of their own bookings, or a street chosen by hand. */
function fromHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, opt = (v: string, name: string, first = false): string => `<option value="${esc(v)}"${first ? ' data-place="first"' : ""}${v === S.from ? " selected" : ""}>${esc(name)}</option>`;
  const own = bcMine(w).filter((b) => ahead(w, b) && bcListing(w, b)?.at).map((b) => opt(`b:${b.id}`, bcListing(w, b)!.name, true));
  return `<label class="bc-f" for="from"><span>${esc(t("bc_from"))}</span><select id="from" data-in="bc:from" data-order="alpha">${opt("", t("bc_from_pick"), true)}${opt("me", t("bc_from_me"), true)}${own.join("")}${(w.map?.streets() ?? []).map((x) => opt(`s:${x}`, x)).join("")}</select></label>`;
}
const BC_TURN: Record<string, string> = { left: "bc_d_left", right: "bc_d_right", slight_left: "bc_d_slight_left", slight_right: "bc_d_slight_right", sharp_left: "bc_d_sharp_left", sharp_right: "bc_d_sharp_right", turn_round: "bc_d_turn_round", arrive: "bc_d_arrive" };
function wayHtml(S: BcState, w: BcWorld, L: BcLook, id: string, of: string): string {
  const { t, esc } = L, l = w.F.listing(id); if (!l?.at) return resultsHtml(S, w, L);
  const b = of ? w.F.book.get(of) : undefined, from = w.map?.from, way = from ? w.map!.way(l.at, S.mode, b ? b.from : w.F.book.now()) : null;
  const door = l.door ? `<p class="bc-door">${L.icon("ui-locate")}<span>${esc(t("bc_door"))}: <strong data-names="off">${esc(l.door)}</strong></span></p>` : "";
  const turn = (x: { do: string; name: string | null }): string => { const what = t(BC_TURN[x.do] ?? "bc_d_go_on"); return `<strong>${esc(what)}</strong>${x.name && x.do !== "arrive" ? `<span data-names="off">${esc(x.name)}</span>` : ""}`; };
  const out = !from ? "" : !way ? noticeHtml(t, { level: "info", text: t("bc_no_way"), how: t("bc_from_pick") }) : `<p class="bc-big">${esc(t("bc_about", { min: L.num(Math.max(1, Math.ceil(way.s / 60))), far: metres(L, way.m) }))}</p><p class="bc-sub">${esc(t("bc_estimate"))}</p>
    ${b && ["held", "asked", "confirmed"].includes(b.state) && bwLeave(b.from, way.s) > w.F.book.now() ? `<p class="bc-leave">${L.icon("ui-clock")}<span>${esc(t("bc_leave", { time: moment(L, w, bwLeave(b.from, way.s), b.service) }))}</span></p>` : ""}
    <details class="bc-more"><summary>${esc(t("bc_steps"))}</summary><ol class="bc-steps" data-order="fixed" data-why="steps">${way.steps.map((x) => `<li>${L.icon(x.do.endsWith("left") ? "ui-turn-left" : x.do.endsWith("right") ? "ui-turn-right" : x.do === "turn_round" ? "ui-turn-round" : x.do === "arrive" ? "ui-check" : "ui-go-straight")}<span>${turn(x)}</span>${x.m ? `<span class="bc-sub">${esc(metres(L, x.m))}</span>` : ""}</li>`).join("")}</ol></details>`;
  return `${headHtml(L, t("bc_way"))}<p class="bc-to"><strong>${esc(l.name)}</strong></p>${door}${fromHtml(S, w, L)}<fieldset class="bc-times" data-order="fixed" data-why="most_used"><legend class="sr">${esc(t("bc_way"))}</legend>${(["walk", "car"] as const).map((m) => `<button type="button" class="bc-time" aria-pressed="${S.mode === m}" data-act="bc:mode:${m}">${esc(t(`bc_by_${m}`))}</button>`).join("")}</fieldset>${slot}${out}`;
}

// ---- a business's own page: everything it takes bookings for, and nothing else
function shopHtml(S: BcState, w: BcWorld, L: BcLook, handle: string): string {
  const { t, esc } = L, all = w.F.listings.filter((l) => l.handle === handle), first = all[0], date = S.ask.date || today(w); if (!first) return resultsHtml(S, w, L);
  const row = (l: BfListing): string => {
    const r = w.F.on(l, date, S.ask), price = !r ? "" : r.quote.total ? `<strong>${esc(L.money(r.quote.total, r.quote.currency))}</strong><span class="bc-sub">${esc(t("bc_full_price"))}</span>` : `<span class="bc-free">${esc(t("bc_free"))}</span>`;
    return `<li class="bc-row"><button type="button" class="bc-open" data-act="bc:item:${esc(l.id)}~${date}"><span class="bc-ic">${L.icon(bfService(l.svc)!.icon)}</span><span class="bc-txt"><strong>${esc(t(`bc_s_${l.svc}`))}</strong><span class="bc-when">${esc(r ? moment(L, w, r.from, l.service) : t("bc_none"))}</span></span><span class="bc-price">${price}</span></button></li>`;
  };
  return `${headHtml(L, first.name)}<div class="bc-shop">${L.logo(first.name)}<div><span dir="ltr">@${esc(handle)}</span>${first.checked ? `<span class="bc-ok">${L.icon("ui-check")}${esc(t("bc_checked"))}</span>` : ""}<span class="bc-sub">${esc(facts(L, first))}</span></div></div>
    <ul class="bc-list" data-order="alpha" data-menu="booking-shop">${menuOrder(all.map((l) => ({ id: l.id, label: t(`bc_s_${l.svc}`), l })), L.lang).map((x) => row(x.l)).join("")}</ul>${sellsHtml(S, w, L, all)}`;
}

/** Passes and gifts of a business, on its own page. */
const sellsAt = (w: BcWorld, handle: string): BfListing | undefined => w.F.listings.find((l) => l.handle === handle && l.source === "direct");
function sellsHtml(S: BcState, w: BcWorld, L: BcLook, all: readonly BfListing[]): string {
  const { t, esc } = L, l = all.find((x) => x.source === "direct"); if (!l || (!w.cloud && !w.extra)) return ""; const cur = w.F.book.service(l.service)!.currency, off = w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`, kinds = w.cloud ? w.cloud.C.kindsFor(l.service) : w.extra!.kinds(l.service);
  const made = S.bought ? `${noticeHtml(t, { level: "success", text: t("bc_gift_made", { amount: L.money(S.bought.amount, S.bought.currency) }) })}<p class="bc-code" dir="ltr">${esc(`${S.bought.code.slice(0, 5)} ${S.bought.code.slice(5)}`)}</p>` : "";
  return `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_sells"))}</h2>${made}${kinds.map((k) => `<div class="bc-card"><strong>${esc(k.name)}</strong><span class="bc-sub">${esc(t("bc_pass_line", { n: L.num(k.uses), days: L.num(k.days) }))}</span><div class="bc-acts">${btn(L, `buypass:${k.id}`, t("bc_buy", { amount: L.money(k.price, k.currency) }), "primary", off)}</div></div>`).join("")}
    <label class="bc-f" for="giftFor"><span>${esc(t("bc_gift_give"))}</span><input id="giftFor" type="text" inputmode="decimal" autocomplete="off" data-in="bc:giftFor" placeholder="${esc(L.amountHint)}" value="${esc(S.giftFor)}"${S.giftForWhy ? ' aria-invalid="true"' : ""}></label>${S.giftForWhy ? noticeHtml(t, { level: "error", field: "giftFor", text: t("bc_gift_amount"), how: t("bc_gift_amount_how", { amount: L.money(5 * 10 ** (w.decimals), cur) }) }) : ""}<div class="bc-acts">${btn(L, "buygift", t("bc_gift_buy"), "secondary", off)}</div></section>`;
}
// ---- one place, its times, its seats and its full price
function priceHtml(L: BcLook, w: BcWorld, q: BkQuote, service: string): string {
  const { t, esc } = L, m = (n: number): string => L.money(n, q.currency);
  const line = (x: BkQuote["lines"][number]): string => x.what === "night" ? t("bc_for_night", { date: day(L, x.tag) }) : x.what === "offer" ? t(["week", "month"].includes(x.tag) ? "bc_h_long" : x.tag === "outage" ? "bc_h_out" : "bo_last_minute") : x.what === "code" || x.what === "tax" ? x.tag : x.what === "guest" ? t("bc_each", { n: L.num(x.n), amount: m(x.each) }) : t("bo_total");
  const nights = q.lines.filter((x) => x.what === "night"), same = nights.length > 3 && nights.every((x) => x.amount === nights[0]!.amount), rows = same ? q.lines.filter((x) => x.what !== "night") : q.lines, all = same ? `<div><dt>${esc(`${t("bc_nights")}: ${t("bc_each", { n: L.num(nights.length), amount: m(nights[0]!.amount) })}`)}</dt><dd>${esc(m(nights[0]!.amount * nights.length))}</dd></div>` : "";
  const lines = q.lines.length > 1 || q.lines[0]?.what === "guest" ? all + rows.map((x) => `<div><dt>${esc(line(x))}</dt><dd>${esc(m(x.amount))}</dd></div>`).join("") : "";
  return `<dl class="bc-sums">${lines}<div class="bc-total${lines ? " sum" : ""}"><dt>${esc(t("bc_full_price"))}</dt><dd>${esc(q.total ? m(q.total) : t("bc_free"))}</dd></div></dl><p class="bc-sub">${esc(q.free_until === null ? t("bo_never_free") : t("bo_free_until", { time: moment(L, w, q.free_until, service) }))}${q.no_show_fee || q.late_fee ? ` ${esc(t("bo_fees", { late: m(q.late_fee), absent: m(q.no_show_fee) }))}` : ""}</p>`;
}
function timesHtml(S: BcState, w: BcWorld, L: BcLook, l: BfListing, act: string, now: BkAsk | null): string {
  const { t, esc } = L, list = w.F.times(l, S.ask.date, S.ask), same = (a: BkAsk): boolean => a.start === now?.start && a.session === now?.session;
  if (!list.length) return noticeHtml(t, { level: "info", text: t("bo_nothing_free") });
  return `<fieldset class="bc-times" data-order="fixed" data-why="time_size"><legend>${esc(t("bc_pick_time"))}</legend>${list.map((x) => `<button type="button" class="bc-time" aria-pressed="${same(x.ask)}" data-act="bc:${act}:${x.ask.session ?? x.from}">${esc(clock(L, w, x.from, l.service))}${x.left === null ? "" : `<span class="bc-sub">${esc(t("bo_left_n", { n: L.num(x.left) }))}</span>`}</button>`).join("")}</fieldset>`;
}
function seatsHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const x = S.pick?.session ? w.F.book.session(S.pick.session) : undefined; if (!x?.seats) return "";
  const { t, esc } = L, free = new Set(w.F.book.left(x.id).seats), mine = S.pick!.seats ?? [], rows = new Map<string, string[]>();
  for (const s of x.seats) { const r = s.replace(/\p{L}+$/u, ""); rows.set(r, [...(rows.get(r) ?? []), s]); }
  return `<fieldset class="bc-seats" data-order="fixed" data-why="numbered"><legend>${esc(t("bc_pick_seats"))}: <strong>${esc(mine.join(", "))}</strong></legend><div class="bc-plan" dir="ltr">${[...rows.values()].map((r) => `<div class="bc-seatrow">${r.map((s, i) => `${i === Math.ceil(r.length / 2) ? '<span class="bc-aisle" aria-hidden="true"></span>' : ""}<button type="button" class="bc-seat" aria-pressed="${mine.includes(s)}"${free.has(s) ? "" : " disabled"} aria-label="${esc(t(free.has(s) ? "bc_seat" : "bc_seat_taken", { seat: s }))}" data-act="bc:seat:${esc(s)}">${esc(s)}</button>`).join("")}</div>`).join("")}</div></fieldset>`;
}
function itemHtml(S: BcState, w: BcWorld, L: BcLook, id: string): string {
  const { t, esc } = L, l = w.F.listing(id); if (!l) return resultsHtml(S, w, L);
  const s = w.F.book.service(l.service)!, q = S.pick ? w.F.book.quote(l.service, S.pick) : null, no = S.pick ? w.F.book.can(l.service, S.pick, w.me) : null, first = today(w);
  const days = Array.from({ length: 60 }, (_, i) => ({ v: bkDay(first, i), w: i ? day(L, bkDay(first, i)) : `${t("bo_today")}, ${day(L, first)}` }));
  const go = q && typeof q !== "string" && no === null ? `<div class="bc-buy">${priceHtml(L, w, q, l.service)}<div class="bc-acts">${btn(L, "pay", t(q.total ? "bc_pay_now" : "bc_book"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}${s.cash && !q.deposit && q.total ? btn(L, "there", t("bc_pay_place"), "secondary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`) : ""}</div></div>` : S.pick || isNights(l) ? noticeHtml(t, { level: "info", text: t("bo_nothing_free") }) : "";
  return `${headHtml(L, l.name)}<div class="bc-hero${w.photo ? " bc-photo" : ""}" aria-hidden="true">${w.photo?.(l.id) ?? L.icon(bfService(l.svc)!.icon)}</div><p class="bc-facts"><span class="bc-ok">${L.icon("ui-check")}${esc(t("bc_checked"))}</span> <span>${esc(facts(L, l))}</span></p>${l.at && !l.rough ? `<div class="bc-acts">${btn(L, `way:${l.id}~`, t("bc_way"))}</div>` : ""}${S.shop || w.F.listings.filter((x) => x.handle === l.handle).length < 2 ? "" : `<div class="bc-acts">${btn(L, `shop:${l.handle}`, t("bc_all_of", { name: l.name }))}</div>`}
    ${l.needs.length ? `<ul class="bc-has">${menuOrder(l.needs.map((n) => ({ id: n as string, label: t(`bc_n_${n}`) })), L.lang).map((n) => `<li>${L.icon("ui-check")}<span>${esc(n.label)}</span></li>`).join("")}</ul>` : ""}
    ${w.stay?.prices(l.service) ?? ""}
    <div class="bc-grid">${bcPick(L, "date", isNights(l) ? t("bo_first_night") : t("bc_day"), S.ask.date, days, "time_size")}${isNights(l) ? bcPick(L, "nights", t("bc_nights"), String(S.ask.nights), bcCount(L, BOOKFIND.find.nights_max), "time_size") : ""}${bcPick(L, "guests", t("bc_people"), String(S.ask.guests), bcCount(L, BOOKFIND.find.guests_max), "time_size")}</div>
    ${isNights(l) ? "" : timesHtml(S, w, L, l, "time", S.pick)}${seatsHtml(S, w, L)}${go}
    ${w.cloud?.C.keepFor(l.service) ? `<p class="bc-rule">${L.icon("ui-lock")}<span>${esc(t("bc_c_deposit", { amount: L.money(w.cloud.C.keepFor(l.service), s.currency) }))}</span></p>` : ""}
    ${saidHtml(w, L, l)}
    ${q && typeof q !== "string" && !q.total ? "" : `<div class="bc-alert">${w.alerts ? `<label class="bc-f" for="alertAt"><span>${esc(t("bc_alert_at"))}</span><span class="bc-sayrow"><input id="alertAt" type="text" inputmode="decimal" autocomplete="off" data-in="bc:alertAt" placeholder="${esc(L.amountHint)}" value="${esc(S.alertAt)}">${btn(L, `follow:${l.id}`, t("bc_alert"))}</span></label>${S.alertWhy ? noticeHtml(t, { level: "info", text: S.alertWhy, field: "alertAt" }) : ""}` : `<p class="bc-f"><span>${esc(t("bc_alert"))}</span><span>${esc(t("bc_alert_pass"))}</span></p>`}</div>`}`;
}

// ---- the ticket and My bookings
const stateChip = (L: BcLook, b: Bk): string => `<span class="bc-chip bc-${b.state}">${L.esc(L.t(b.state === "asked" ? "bo_requests" : `bo_s_${b.state}`))}</span>`;
function backHtml(w: BcWorld, L: BcLook, b: Bk): string {
  const m = (n: number): string => L.money(n, b.quote.currency), done = b.back.reduce((n, x) => n + x.amount, 0), name = bcListing(w, b)?.name ?? "";
  return (b.owed_back ? noticeHtml(L.t, { level: "info", text: L.t("bc_back_waits", { amount: m(b.owed_back) }), how: L.t("bc_back_who", { name }) }) : "") + (done ? noticeHtml(L.t, { level: "success", text: L.t("bc_back_done", { amount: m(done) }) }) : "");
}
function cardHtml(_S: BcState, w: BcWorld, L: BcLook, b: Bk): string {
  const l = bcListing(w, b); if (!l) return "";
  return `<div class="bc-card"><button type="button" class="bc-open" data-act="bc:ticket:${L.esc(b.id)}"><span class="bc-ic">${L.icon(bfService(l.svc)!.icon)}</span><span class="bc-txt"><strong>${L.esc(l.name)}</strong><span class="bc-sub">${L.esc(moment(L, w, b.from, b.service))}</span>${stateChip(L, b)}</span><span class="bc-go">${L.icon("ui-chevron-right")}</span></button>${b.owed_back || b.back.length ? backHtml(w, L, b) : ""}</div>`;
}
function ticketHtml(S: BcState, w: BcWorld, L: BcLook, id: string): string {
  const { t, esc } = L, B = w.F.book, b = B.get(id), l = b && bcListing(w, b); if (!b || !l || b.customer !== w.me) return mineHtml(S, w, L);
  const m = (n: number): string => L.money(n, b.quote.currency), code = w.codes.get(id), due = Math.max(0, b.quote.total - B.paidIn(b) - (w.stay?.covers(id) ?? 0)), live = b.state === "confirmed", save = live ? w.F.cheaperNow(id) : 0;
  const door = !(BOOKINGS.door.self_ways as readonly string[]).includes(B.service(b.service)!.way), early = B.now() < b.from - BOOKINGS.door.early_s;
  const self = !live || door ? "" : early ? `<p class="bc-sub">${esc(t("bc_check_from", { time: moment(L, w, b.from - BOOKINGS.door.early_s, b.service) }))}</p>` : `<div class="bc-acts">${btn(L, `in:${id}`, t("bc_in"), "primary", w.online ? "" : ` disabled data-why="${esc(t("bc_offline"))}"`)}</div>`;
  const seats = b.seats.length ? `<p>${esc(t("bc_pick_seats"))}: <strong>${esc(b.seats.join(", "))}</strong></p>` : "";
  const shared = S.shares[id];
  const pay = b.state === "held" && shared ? shareHtml(S, w, L, b, shared) : b.state === "held" ? `${noticeHtml(t, { level: "info", text: t("bc_held", { n: L.num(Math.max(1, Math.ceil((b.until! - B.now()) / 60))) }) })}${priceHtml(L, w, b.quote, b.service)}<div class="bc-acts">${btn(L, `paynow:${id}`, t("bc_pay_now"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}${B.service(b.service)!.cash && !b.quote.deposit ? btn(L, `therenow:${id}`, t("bc_pay_place")) : ""}${!b.paid.length && !b.quote.deposit && b.quote.total > 1 && !S.sharing ? btn(L, "sharing", t("bc_share"), "secondary", w.online ? "" : ` disabled data-why="${esc(t("bc_offline"))}"`) : ""}</div>${S.sharing ? askShareHtml(S, L, id) : ""}` : "";
  const extra = b.state === "held" && !shared && b.quote.total ? passGift(S, w, L, b) : b.state === "checked_in" ? rateHtml(S, w, L, b) : "", kept = S.giftNew?.booking === id ? `<section class="bc-ask">${noticeHtml(t, { level: "success", text: t("bc_gift_over", { amount: m(S.giftNew.amount) }) })}<p class="bc-code" dir="ltr">${esc(`${S.giftNew.code.slice(0, 5)} ${S.giftNew.code.slice(5)}`)}</p></section>` : "";
  const fee = live ? Math.min(B.feeNow(b), b.quote.total) : 0, back = Math.max(0, B.paidIn(b) - fee);
  const cancel = S.cancelling ? `<div class="bc-ask"><h2 class="bc-g">${esc(t("bc_cancel"))}</h2>${noticeHtml(t, { level: fee ? "warning" : "info", text: fee ? t("bc_cancel_fee", { fee: m(fee) }) : t("bc_cancel_nothing"), ...(back ? { how: t("bc_cancel_free", { amount: m(back) }) } : {}) })}<div class="bc-acts">${btn(L, `cancel:${id}`, t("bo_cancel_booking"), "primary", " data-wait")}${btn(L, "keep", t("bc_keep"))}</div></div>` : "";
  const move = S.moving && !fee ? `<div class="bc-ask">${bcPick(L, "date", t("bc_day"), S.ask.date, Array.from({ length: 60 }, (_, i) => ({ v: bkDay(today(w), i), w: day(L, bkDay(today(w), i)) })), "time_size")}${isNights(l) ? (b.ask.date === S.ask.date ? "" : B.can(b.service, { ...b.ask, date: S.ask.date }, w.me) === null ? btn(L, `move:${id}~${S.ask.date}`, t("bc_change"), "primary", " data-wait") : noticeHtml(t, { level: "info", text: t("bo_nothing_free") })) : timesHtml({ ...S, ask: { ...S.ask, guests: b.guests } }, w, L, l, `moveto:${id}`, null)}</div>` : "";
  return `${headHtml(L, live || b.state === "checked_in" ? t("bc_ticket") : l.name)}<article class="bc-tkt"><header><strong>${esc(l.name)}</strong>${stateChip(L, b)}</header><p class="bc-big">${esc(moment(L, w, b.from, b.service))}</p><p class="bc-sub">${esc(`${t(`bc_s_${l.svc}`)} · ${t("bo_guests_n", { n: L.num(b.guests) })}`)}</p>${seats}
    ${live && code ? `<div class="bc-qr">${qrSvg(code, t("bo_ticket_code"), esc)}</div><p class="bc-code" dir="ltr" aria-label="${esc(t("bo_ticket_code"))}">${esc(`${code.slice(0, 4)} ${code.slice(4)}`)}</p><p class="bc-sub">${esc(t(door ? "bc_ticket_how" : "bc_ticket_desk"))}</p>` : ""}
    ${(live || b.state === "checked_in") && b.quote.total ? `<p>${esc(due > 0 ? t("bc_pay_there", { amount: m(due) }) : t("bc_paid", { amount: m(b.quote.total) }))}</p>` : ""}</article>${w.cloud?.C.keepOf(id) && ["confirmed", "checked_in"].includes(b.state) ? keepHtml(t, m, w.cloud.C.keepOf(id)!, btn(L, `keep:${id}`, t("bc_k_go"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)) : ""}${b.state === "checked_in" ? roomsHtml(L, w.cloud ? w.cloud.C.roomsOf(id) : w.rooms?.(id) ?? [], id, w.online) : ""}${asksHtml(w, L, b)}${self}${kept}${pay}${w.who?.(b) ?? ""}${workHtml(S, w, L, b)}${extra}${backHtml(w, L, b)}${w.stay?.under(id) ?? ""}
    ${save ? noticeHtml(t, { level: "info", text: t("bc_cheaper", { amount: m(save) }), fix: { label: t("bc_cheaper_yes"), act: `bc:cheaper:${id}` } }) : ""}
    ${live ? `${cancel || move || `<div class="bc-acts">${due > 0 && !b.coming ? btn(L, `coming:${id}`, t("bc_coming"), "primary") : ""}${fee ? "" : btn(L, "moving", t("bc_change"))}${btn(L, `late:${id}`, t("bc_late"))}${btn(L, "cancelling", t("bo_cancel_booking"))}</div>${fee ? `<p class="bc-sub">${esc(t("bc_too_late"))}</p>` : ""}`}` : ""}${b.state === "held" ? "" : `<div class="bc-acts">${live && l.at ? btn(L, `way:${l.id}~${id}`, t("bc_way")) : ""}${btn(L, `chat:${id}`, w.cloud?.C.talkOf(id).new ? `${t("bc_write")} (${L.num(w.cloud.C.talkOf(id).new)})` : t("bc_write"))}</div>`}`;
}
/** Under a ticket that another part draws, for its bookings here: checking in, the way to each room, stars after arriving, and the way there, messages and being late. */
export function bcTicketMore(S: BcState, w: BcWorld, L: BcLook, ids: readonly string[]): string {
  const { t, esc } = L, B = w.F.book, l = ids.map((id) => B.get(id)).filter((b): b is Bk => !!b && b.customer === w.me), one = l[0], at = one && bcListing(w, one); if (!one || !at) return ""; const many = l.length > 1, live = l.some((b) => b.state === "confirmed"), here = l.some((b) => b.state === "checked_in");
  const self = l.map((b, i) => b.state === "checked_in" ? roomsHtml(L, w.cloud ? w.cloud.C.roomsOf(b.id) : w.rooms?.(b.id) ?? [], b.id, w.online) : b.state !== "confirmed" ? "" : B.now() < b.from - BOOKINGS.door.early_s ? (i ? "" : `<p class="bc-sub">${esc(t("bc_check_from", { time: moment(L, w, b.from - BOOKINGS.door.early_s, b.service) }))}</p>`) : `<div class="bc-acts">${btn(L, `in:${b.id}`, `${t("bc_in")}${many ? ` (${L.num(i + 1)})` : ""}`, "primary", w.online ? "" : ` disabled data-why="${esc(t("bc_offline"))}"`)}</div>`).join("");
  return `${S.told ? noticeHtml(t, { level: S.told.level, text: S.told.text }) : ""}${self}${w.cloud ? l.map((b) => { const k = w.cloud!.C.keepOf(b.id); return k && ["confirmed", "checked_in"].includes(b.state) ? keepHtml(t, (n) => L.money(n, b.quote.currency), k, btn(L, `keep:${b.id}`, t("bc_k_go"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)) : ""; }).join("") + asksHtml(w, L, one) : ""}${here ? rateHtml(S, w, L, l.find((b) => b.state === "checked_in")!) : ""}${live || here ? `<div class="bc-acts">${at.at ? btn(L, `way:${at.id}~${one.id}`, t("bc_way")) : ""}${btn(L, `chat:${one.id}`, t("bc_write"))}${live ? btn(L, `late:${one.id}`, t("bc_late")) : ""}</div>` : ""}`;
}
// ---- booking for work
/** "This is for work" under a ticket: of a booking, or of a bus, train or boat (ts/src/bookride.ts). */
export function workHtml(S: BcState, w: BcWorld, L: BcLook, b: { id: string; state: string }): string {
  const { t, esc } = L, W = w.work, co = W?.companies() ?? []; if (!W || !co.length || !["held", "asked", "confirmed", "cancelled", "released"].includes(b.state)) return ""; const st = W.state(b.id);
  if (st) return noticeHtml(t, { level: st === "approved" ? "success" : st === "refused" ? "warning" : "info", text: t(`bc_work_${st}`) }); if (b.state === "cancelled" || b.state === "released") return "";
  if (S.working !== b.id) return `<div class="bc-acts">${btn(L, `work:${b.id}`, t("bc_work"))}</div>`;
  return `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_work"))}</h2>${co.length > 1 ? bcPick(L, "workCo", t("bc_work_for"), S.workCo || co[0]!.id, co.map((c) => ({ v: c.id, w: c.name })), "most_used") : `<p><strong>${esc(co[0]!.name)}</strong></p>`}<label class="bc-f" for="workWhy"><span>${esc(t("bc_work_why"))}</span><input id="workWhy" type="text" maxlength="200" autocomplete="off" data-in="bc:workWhy" placeholder="${esc(t("bc_work_eg"))}" value="${esc(S.workWhy)}"></label>
    ${S.workNo ? noticeHtml(t, { level: "error", field: "workWhy", text: t(S.workNo === "reason" ? "bc_work_reason" : S.workNo === "too_much" || S.workNo === "kind" ? "bc_work_over" : "bc_extra_no"), how: t(S.workNo === "reason" ? "bc_work_reason_how" : S.workNo === "too_much" || S.workNo === "kind" ? "bc_work_over_how" : "fd_try_again") }) : ""}<div class="bc-acts">${btn(L, `worksend:${b.id}`, t("bc_work_send"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}${btn(L, "work:", t("bc_not_now"))}</div></section>`;
}
/** The room and how to reach it, in words that a screen reader reads out: a guest who cannot see finds it alone. */
/** The door of one room, on the guest's own phone: a tap only at the door, never kept for later. */
const doorHtml = (L: BcLook, r: BdRoom, id: string, online: boolean): string => {
  const { t, esc } = L, k = r.key; if (!k || !r.id) return ""; if (k === "stopped") return noticeHtml(t, { level: "warning", text: t("bc_d_stopped"), how: t("bc_d_desk") }); if (k === "soon") return `<p class="bc-sub">${esc(t("bc_d_desk"))}</p>`;
  return `${k === "open" ? noticeHtml(t, { level: "success", text: t("bc_d_done") }) : k === "no" ? noticeHtml(t, { level: "warning", text: t("bc_d_no"), how: t("bc_d_desk") }) : k === "asked" ? noticeHtml(t, { level: "info", text: t("bc_d_asked") }) : ""}<div class="bc-acts">${btn(L, `room:${id}~${r.id}`, t("bc_d_open"), k === "open" || k === "asked" ? "secondary" : "primary", online && k !== "asked" ? " data-wait" : ` disabled data-why="${esc(t(online ? "bc_d_asked" : "bc_offline"))}"`)}</div><p class="bc-sub">${esc(t("bc_d_how"))}</p>`;
};
const roomsHtml = (L: BcLook, l: readonly BdRoom[], id: string, online: boolean): string => (l.length ? `<section class="bc-ask bc-room"><h2 class="bc-g">${L.esc(L.t("bc_room_way"))}</h2>${l.map((r) => `<p><strong data-names="off">${L.esc(r.name)}</strong></p>${r.way ? `<p>${L.esc(r.way)}</p>` : ""}${doorHtml(L, r, id, online)}`).join("")}</section>` : "");
// ---- a deposit on the guest's own card
/** The same words for a stay and for a rented vehicle (ts/src/bookcar.ts). */
export function keepHtml(t: BcLook["t"], money: (n: number) => string, k: BdKeep, go: string): string {
  const s = k.now?.state ?? "over", a = money(k.now?.amount ?? k.amount); if (s === "held" || s === "taking") return noticeHtml(t, { level: "success", text: t("bc_c_dep_held", { amount: a }) }); if (s === "freeing" || s === "freed") return noticeHtml(t, { level: "info", text: t(`bc_k_${s}`, { amount: a }) }); if (s === "taken") return noticeHtml(t, { level: "info", text: t("bc_k_taken", { amount: money(k.now!.taken) }) });
  return !k.ready ? noticeHtml(t, { level: "info", text: t("bc_k_soon") }) : `${s === "refused" ? noticeHtml(t, { level: "warning", text: t("bc_k_refused") }) : ""}<section class="bc-ask"><p>${t("bc_c_deposit", { amount: money(k.amount) })}</p><div class="bc-acts">${go}</div></section>`;
}
// ---- what a business wrote down and the guest answers
function asksHtml(w: BcWorld, L: BcLook, b: Bk): string {
  const { t, esc } = L, l = w.cloud?.C.asksOf(b.id) ?? [], m = (n: number): string => L.money(n, b.quote.currency), off = w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`, go = (i: number, how: string, word: string, kind: "primary" | "secondary" = "secondary"): string => btn(L, `asked:${b.id}~${i}~${how}`, t(word), kind, off);
  return l.map((q, i) => q.kind === "damage" ? `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_dm"))}</h2><p>${esc(t(q.state === "asked" ? "bc_dm_how" : `bc_dm_${q.state}`, { amount: m(q.state === "taken" ? q.taken ?? 0 : q.amount) }))}</p>${q.state === "asked" ? `<div class="bc-acts">${go(i, "yes", "bc_dm_yes")}${go(i, "no", "bc_dm_no")}</div>` : ""}</section>`
    : q.state !== "asked" || !["confirmed", "checked_in"].includes(b.state) ? "" : `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_h_out"))}</h2><p>${esc(t("bc_cancel_free", { amount: m(q.amount) }))}</p><div class="bc-acts">${go(i, "stay", "bc_h_stay_on", "primary")}${q.here ? "" : go(i, "leave", "bc_h_leave")}</div></section>`).join("");
}
// ---- a pass, a gift, and stars after the visit
const passesOf = (w: BcWorld, b: Bk): { id: string; name: string; left: number }[] => (w.cloud ? w.cloud.C.passesFor(b) : w.extra?.passes(b)) ?? [];
function passGift(S: BcState, w: BcWorld, L: BcLook, b: Bk): string {
  const { t, esc } = L, l = b.paid.length ? [] : passesOf(w, b), off = w.online ? "" : ` disabled data-why="${esc(t("bc_offline"))}"`; if (!w.cloud && !w.extra) return "";
  return `<section class="bc-ask">${l.map((p) => `<p><strong>${esc(p.name)}</strong> <span class="bc-sub">${esc(t("bc_pass_left", { n: L.num(p.left) }))}</span></p><div class="bc-acts">${btn(L, `usepass:${b.id}~${p.id}`, t("bo_use_pass"), "primary", off || " data-wait")}</div>`).join("")}
    <label class="bc-f" for="giftCode"><span>${esc(t("bo_gift_code"))}</span><input id="giftCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" dir="ltr" data-in="bc:giftCode" placeholder="K7M4P2XQ" value="${esc(S.giftCode)}"></label><div class="bc-acts">${btn(L, `usegift:${b.id}`, t("bo_use_gift"), "secondary", off || " data-wait")}</div></section>`;
}
/** Email addresses, links and long numbers do not belong in words that everybody reads (core/market.py review_problem). */
export const bcContact = (s: string): boolean => /[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/|www\.|(?:\p{Nd}[\s().-]*){7,}/u.test(s);
function saidHtml(w: BcWorld, L: BcLook, l: BfListing): string {
  const { t, esc } = L, list = w.cloud ? w.cloud.C.said(l.service) : w.extra?.said?.(l.service) ?? []; if (!list.length) return "";
  return `<section><h2 class="bc-g">${esc(t("bc_said"))}</h2>${list.map((x) => `<div class="bc-card"><p><strong>${esc(t("bo_stars_n", { n: L.num(x.stars) }))}</strong> <span class="bc-sub">${esc(bkFormat(L.locale, { month: "long", year: "numeric" }).format(x.t * 1000))}</span></p><p>${esc(x.words)}</p>${x.reply ? `<p class="bc-sub">${esc(t("bc_said_reply", { name: l.name, text: x.reply }))}</p>` : ""}<div class="bc-acts">${btn(L, `saidbad:${l.id}~${x.key}`, t("bc_said_bad"))}</div></div>`).join("")}</section>`;
}
/** The parts of a place to sleep that a guest may give stars, and with whom one stays (catalog/stays.v1.json scores and said_as). */
export const BC_PARTS = { clean: "bc_st_s_clean", comfort: "bc_st_s_comfort", staff: "bc_st_s_staff", place: "bc_st_s_place", quiet: "bc_st_s_quiet", value: "bc_st_s_value" } as const, BC_CAME = { family: "bc_st_a_family", couple: "bc_st_a_couple", alone: "bc_st_a_alone", friends: "bc_st_a_friends", work: "bc_st_a_work" } as const;
/** Every one of them may be left out. */
const rateNights = (S: BcState, L: BcLook): string => `<div class="bc-grid">${Object.entries(BC_PARTS).map(([k, w]) => bcPick(L, `ratePart.${k}`, L.t(w), String(S.rateParts[k] ?? ""), [{ v: "", w: "–" }, ...[5, 4, 3, 2, 1].map((n) => ({ v: String(n), w: L.t("bo_stars_n", { n: L.num(n) }) }))], "time_size")).join("")}${bcPick(L, "rateAs", L.t("bc_st_said_who"), S.rateAs, [{ v: "", w: "–" }, ...Object.entries(BC_CAME).map(([v, w]) => ({ v, w: L.t(w) }))], "most_used")}</div>`;
function rateHtml(S: BcState, w: BcWorld, L: BcLook, b: Bk): string {
  const { t, esc } = L, R = BOOKINGS.plus.review; if ((!w.cloud && !w.extra) || (w.cloud ? w.cloud.C.reviewed(b.id) : w.extra!.reviewed(b.id)) || w.F.book.now() > b.to + R.days * 86400) return "";
  const bad = S.rateOpen && bcContact(S.rateWords);
  return `<section class="bc-ask"><h2 class="bc-g">${esc(t("bc_rate"))}</h2>${bcPick(L, "stars", t("bo_stars"), String(S.stars), Array.from({ length: R.stars }, (_, i) => ({ v: String(R.stars - i), w: t("bo_stars_n", { n: L.num(R.stars - i) }) })), "time_size")}${w.F.book.service(b.service)?.way === "nights" ? rateNights(S, L) : ""}<label class="bc-f" for="rateWords"><span>${esc(t("bc_rate_more"))}</span><textarea id="rateWords" rows="3" maxlength="1000" data-in="bc:rateWords" data-draft="rate-${esc(b.id)}" placeholder="${esc(t("bc_rate_eg"))}">${esc(S.rateWords)}</textarea></label><div class="bc-needs"><label><input type="checkbox" data-act="toggle:bc:rateopen"${S.rateOpen ? " checked" : ""}><span>${esc(t("bc_rate_open"))}</span></label></div>${bad ? noticeHtml(t, { level: "warning", text: t("bc_rate_private"), field: "rateWords" }) : ""}<div class="bc-acts">${btn(L, `rate:${b.id}`, t("bc_rate_send"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}</div></section>`;
}
/** What came of a pass, a gift or stars: the same words on samples and with the cloud. */
function extraDone(S: BcState, w: BcWorld, L: BcLook, k: string, id: string, r: (BkRes & { code?: string; rest?: number; gift?: string }) | null, was: number): void {
  if (!r) return; const cur = w.F.book.get(id)?.quote.currency ?? w.currency;
  if (!r.ok) { S.told = { level: "warning", text: L.t(k === "usegift" ? "bc_gift_no" : "bc_extra_no") }; return; }
  if (k === "rate") { S.rateWords = ""; S.rateOpen = false; S.rateParts = {}; S.rateAs = ""; S.stars = 5; S.told = { level: "success", text: L.t("bc_rate_thanks") }; return; }
  if (k === "usegift") { S.giftCode = ""; S.giftNew = r.gift && r.rest ? { booking: id, code: r.gift, amount: r.rest } : null; const b = w.F.book.get(id); S.told = { level: "success", text: L.t("bc_gift_paid", { amount: L.money((b ? w.F.book.paidIn(b) : 0) - was, cur) }) }; }
}
// ---- several people pay, or someone else does (LynkCart)
const SHARE_MOST = Math.min(BOOKINGS.plus.share_max, BOOKFIND.find.guests_max);
function askShareHtml(S: BcState, L: BcLook, id: string): string {
  const { t } = L, n = Array.from({ length: SHARE_MOST }, (_, i) => ({ v: String(i + 1), w: i ? L.num(i + 1) : t("bc_share_one") }));
  return `<div class="bc-ask">${bcPick(L, "shareN", t("bc_share_n"), String(S.shareN), n, "time_size")}<div class="bc-acts">${btn(L, `share:${id}`, t("bc_share_go"), "primary", " data-wait")}${btn(L, "keep", t("bc_not_now"))}</div></div>`;
}
/** Where the others pay. The code comes after the #, so it is never sent to a server with the address. */
export const bcShareLink = (x: BcShare): string => `https://pay.lynkomni.com/link#${x.code}`;
function shareHtml(S: BcState, w: BcWorld, L: BcLook, b: Bk, x: BcShare): string {
  const { t, esc } = L, now = w.F.book.now(), m = (n: number): string => L.money(n, b.quote.currency), paid = x.parts.filter((p) => p.ref).length, st = ckState(x.kind, b.quote.total, w.F.book.paidIn(b), x.ends, false, now), mine = x.kind === "collect" ? x.parts[0] : undefined, link = bcShareLink(x);
  const rows = x.parts.map((p, i) => `<div><dt>${esc(x.kind === "pay_link" ? t("bc_share_one") : i ? t("bc_person", { n: L.num(i + 1) }) : t("bc_you"))}</dt><dd>${esc(m(p.amount))} ${p.ref ? L.chat.chip(ckShown("paid")) : ""}</dd></div>`).join("");
  return `<section class="bc-ask"><h2 class="bc-g">${esc(t(x.kind === "collect" ? "bc_share" : "bc_share_one"))}</h2><dl class="bc-sums">${rows}<div class="bc-total sum"><dt>${esc(t("bc_full_price"))}</dt><dd>${esc(m(b.quote.total))}</dd></div></dl>${x.kind === "collect" ? `<p class="bc-sub">${esc(t("bc_share_paid", { paid: L.num(paid), all: L.num(x.parts.length) }))}</p>` : ""}
    ${mine && !mine.ref ? `<div class="bc-acts">${btn(L, `paynow:${b.id}`, t("bc_pay_part", { amount: m(mine.amount) }), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}</div>` : ""}
    ${st === "paid" ? "" : `<div class="bc-qr">${qrSvg(link, t("bc_share_link"), esc)}</div><p>${esc(t("bc_share_how"))}</p><p class="bc-link" dir="ltr">${esc(link.slice(8))}</p><div class="bc-acts">${btn(L, `copy:${b.id}`, t(S.copied ? "copied" : "crumbs_copy"))}</div>`}
    ${noticeHtml(t, { level: "info", text: t("bc_share_until", { time: moment(L, w, b.until ?? x.ends, b.service) }) })}</section>`;
}
/** A person's own part, paid. Only the provider's answer, written by the cloud, calls this; the same answer twice changes nothing. */
export function bcPartPaid(S: BcState, w: BcWorld, booking: string, who: string, ref: string): { ok: boolean; code?: string } {
  const p = S.shares[booking]?.parts.find((x) => x.who === who); if (!p || !ref) return { ok: false };
  if (p.ref) return { ok: p.ref === ref };
  const r = w.F.book.paid(booking, p.amount, ref); if (r.ok) p.ref = ref; return r.ok ? { ok: true, ...(r.code ? { code: r.code } : {}) } : { ok: false };
}
/** What the person themself pays now: their own part, or all that is due. */
export const bcDue = (S: BcState, w: BcWorld, booking: string): number => { const b = w.F.book.get(booking)!, x = S.shares[booking]; return x?.kind === "collect" && !x.parts[0]!.ref ? x.parts[0]!.amount : Math.max(0, b.quote.total - w.F.book.paidIn(b) - (w.stay?.covers(booking) ?? 0)); };
function mineHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, all = bcMine(w), next = all.filter((b) => ahead(w, b)), past = all.filter((b) => !ahead(w, b)).reverse();
  if (!all.length && w.trips) return `${headHtml(L, t("bc_mine"))}${w.trips}`; if (!all.length) return `${headHtml(L, t("bc_mine"))}<div class="bc-empty">${L.icon("ui-receipt")}<p>${esc(t("bc_mine_none"))}</p>${btn(L, "go:home", t("bc_find"), "primary")}</div>`;
  const part = (word: string, l: Bk[]): string => (l.length ? `<section><h2 class="bc-g">${esc(word)}</h2>${l.map((b) => cardHtml(S, w, L, b)).join("")}</section>` : "");
  return `${headHtml(L, t("bc_mine"))}${S.planned && S.planned.until > w.F.book.now() ? noticeHtml(t, { level: "info", text: t("bc_plan_kept", { time: clock(L, w, S.planned.until, all[0]!.service) }) }) : ""}${w.trips}${part(t("bc_next"), next)}${part(t("bc_past"), past)}`;
}

// ---- a part that is late
function lateHtml(S: BcState, w: BcWorld, L: BcLook, id: string): string {
  const { t, esc } = L, b = w.F.book.get(id), l = b && bcListing(w, b); if (!b || !l) return mineHtml(S, w, L);
  const gone = b.state === "cancelled", list = gone || S.lateMin ? w.F.broken(bcMine(w).map((x) => x.id), id, gone ? null : b.to + S.lateMin * 60) : [];
  const one = (x: BfBroken): string => { const p = w.F.book.get(x.booking)!, pl = bcListing(w, p); if (!pl) return "";
    return `<li class="bc-card"><strong>${esc(pl.name)}</strong><span class="bc-sub">${esc(moment(L, w, p.from, p.service))}</span><p>${esc(x.why === "part_gone" ? t("bc_breaks_gone") : t("bc_breaks_close", { n: L.num(x.short_min) }))} ${esc(x.cost ? t("bc_too_late") : t("bc_move_free"))}</p>${x.cost ? "" : `<div class="bc-acts">${x.options.map((o) => btn(L, `fix:${x.booking}~${o.ask.session ?? o.ask.start ?? o.ask.date}`, t("bc_move_to", { time: moment(L, w, o.from, p.service) }))).join("")}</div>`}</li>`; };
  return `${headHtml(L, l.name)}${gone ? "" : `<fieldset class="bc-times" data-order="fixed" data-why="time_size"><legend>${esc(t("bc_late_how"))}</legend>${[15, 30, 60, 120, 180].map((n) => `<button type="button" class="bc-time" aria-pressed="${S.lateMin === n}" data-act="bc:latemin:${n}">${esc(t("bc_late_min", { n: L.num(n) }))}</button>`).join("")}</fieldset>`}
    ${list.length ? `<h2 class="bc-g">${esc(t("bc_breaks"))}</h2><ul class="bc-list">${list.map(one).join("")}</ul>` : gone || S.lateMin ? noticeHtml(t, { level: "success", text: t("bc_late_fine") }) : ""}`;
}

// ---- alerts, a whole trip, a message
function alertsHtml(w: BcWorld, L: BcLook): string {
  const { t, esc } = L, list = w.F.alerts.filter((a) => a.who === w.me && (a.state === "on" || a.state === "told"));
  return `${headHtml(L, t("bc_alerts"))}${list.length ? `<ul class="bc-list">${list.map((a) => { const l = w.F.listing(a.listing)!; return `<li class="bc-card"><strong>${esc(l.name)}</strong><span class="bc-sub">${esc(day(L, a.ask.date))}</span><p>${esc(a.told ? t("bc_alert_told", { price: L.money(a.told.total, a.currency) }) : t("bc_alert_on", { price: L.money(a.under, a.currency) }))}</p><div class="bc-acts">${btn(L, `item:${a.listing}~${a.ask.date}`, t("bc_open"), a.told ? "primary" : "secondary")}${a.told ? "" : btn(L, `stop:${a.id}`, t("bc_alert_stop"))}</div></li>`; }).join("")}</ul>` : `<div class="bc-empty">${L.icon("ui-bell")}<p>${esc(t("bc_alerts_none"))}</p>${btn(L, "go:home", t("bc_find"), "primary")}</div>`}`;
}
function planHtml(S: BcState, w: BcWorld, L: BcLook): string {
  const { t, esc } = L, first = today(w), p = S.plan, open = BOOKFIND.services.filter((s) => w.F.listings.some((l) => l.svc === s.id) && !("partner_only" in s && !w.open(s.id)));
  const form = `<p>${esc(t("bc_plan_how", { n: L.num(BOOKFIND.plan.parts_max) }))}</p><fieldset class="bc-needs" data-order="alpha"><legend>${esc(t("bc_what"))}</legend>${menuOrder(open.map((s) => ({ id: s.id as string, label: t(`bc_s_${s.id}`) })), L.lang).map((s) => `<label><input type="checkbox" data-act="toggle:bc:part:${s.id}"${S.parts.includes(s.id as BfSvc) ? " checked" : ""}${!S.parts.includes(s.id as BfSvc) && S.parts.length >= BOOKFIND.plan.parts_max ? ' disabled data-why="shown"' : ""}><span>${esc(s.label)}</span></label>`).join("")}</fieldset>
    <div class="bc-grid">${bcPick(L, "date", t("bc_day"), S.ask.date || first, Array.from({ length: 60 }, (_, i) => ({ v: bkDay(first, i), w: day(L, bkDay(first, i)) })), "time_size")}${bcPick(L, "guests", t("bc_people"), String(S.ask.guests), bcCount(L, BOOKFIND.find.guests_max), "time_size")}${bcPick(L, "nights", t("bc_nights"), String(S.ask.nights), bcCount(L, BOOKFIND.find.nights_max), "time_size")}<label class="bc-f" for="most"><span>${esc(t("bc_most"))}</span><input id="most" type="text" inputmode="decimal" autocomplete="off" data-in="bc:most" placeholder="${esc(L.amountHint)}" value="${esc(S.most)}"></label></div><div class="bc-acts">${btn(L, "suggest", t("bc_plan_go"), "primary", S.parts.length ? "" : ` disabled data-why="${esc(t("bc_plan_how", { n: L.num(BOOKFIND.plan.parts_max) }))}"`)}</div>`;
  if (!p) return `${headHtml(L, t("bc_plan"))}${form}`;
  const list = (x: readonly string[]): string => new Intl.ListFormat(L.locale, { type: "conjunction" }).format(x);
  return `${headHtml(L, t("bc_plan"))}${form}<section class="bc-plan-out" aria-live="polite">${p.rows.length ? `<p class="bc-mark">${L.icon("product-assist")}<span>${esc(t("bc_plan_mark"))}</span></p><ul class="bc-list">${p.rows.map((r) => rowHtml(L, w, r, S)).join("")}</ul><p class="bc-big">${esc(t("bc_plan_total", { amount: list(p.totals.map((x) => L.money(x.total, x.currency))) }))}</p>` : ""}${p.inside ? "" : noticeHtml(t, { level: "warning", text: t("bc_plan_over") })}${p.missing.length ? noticeHtml(t, { level: "info", text: t("bc_plan_missing", { list: list(p.missing.map((s) => t(`bc_s_${s}`))) }) }) : ""}${p.rows.length ? `<div class="bc-acts">${btn(L, "keepall", t("bc_plan_book"), "primary", w.online ? " data-wait" : ` disabled data-why="${esc(t("bc_offline"))}"`)}</div>` : ""}</section>`;
}
function bcMessageHtml(S: BcState, L: BcLook): string {
  const { t, esc } = L;
  return `${headHtml(L, t("bc_msg"))}<p>${esc(t("bc_msg_how"))}</p><label class="bc-f" for="msg"><span>${esc(t("bc_msg_it"))}</span><textarea id="msg" rows="4" data-in="bc:msg" data-unsaved="off" placeholder="${esc(t("bc_msg_eg"))}">${esc(S.msg)}</textarea></label><div class="bc-acts">${btn(L, "check", t("bc_msg_check"), "primary")}</div>
    ${S.signs === null ? "" : checkResult("booking.message", S.signs.length ? "signs" : "no_sign") === "please_check" ? `${noticeHtml(t, { level: "warning", text: t("bc_msg_bad"), how: `${[...new Set(S.signs.map((x) => t(`bc_m_${x}`)))].join(" ")} ${t("bc_r_how")}` })}` : noticeHtml(t, { level: "info", text: t("bc_msg_good") })}<p class="bc-rule">${L.icon("ui-lock")}<span>${esc(t("bc_r_how"))}</span></p>`;
}
/** The messages about one booking, by the shared chat part. A message that asks for money or leads away carries the plain note. */
function bcChatHtml(S: BcState, w: BcWorld, L: BcLook, id: string): string {
  const { t, esc } = L, b = w.F.book.get(id), l = b && bcListing(w, b); if (!b || !l) return mineHtml(S, w, L);
  const cloud = w.cloud?.C, x = cloud?.talkOf(id), list = [...(x?.list ?? []).map((y) => ({ from: y.from === "guest" ? "me" as const : "business" as const, text: y.words, t: y.t, waits: false })), ...(S.chats[id] ?? [])], note = (x: string): string => { const s = bfMessage(x); return s.length ? noticeHtml(t, { level: "warning", text: t(`bc_m_${s[0]!}`), how: t("bc_r_how") }) : ""; };
  const msgs = list.map((m, i): ChatMsg => ({ id: `${id}-${i}`, author: m.from === "me" ? "customer" : "business", out: m.from === "me", text: m.text, at: m.t * 1000, state: m.waits ? (w.online ? "sent" : "queued") : "accepted", times: { written: m.t * 1000 }, ...(m.from === "me" ? {} : { from: { business: l.name, logoHtml: L.logo(l.name) }, noteHtml: note(m.text) }) }));
  return `${headHtml(L, l.name)}<p class="bc-sub">${esc(`${t(`bc_s_${l.svc}`)} · ${moment(L, w, b.from, b.service)}`)}</p><p class="bc-rule">${L.icon("ui-lock")}<span>${esc(t("bc_chat_rule"))}</span></p>${list.length ? "" : `<p>${esc(t("msg_none"))}</p>`}<div class="bc-chat">${threadHtml(L.reg, L.chat, { id, kind: "business", title: l.name, side: "internal", msgs, online: w.online, queued: list.filter((m) => m.waits && !w.online).length, draft: S.draft, draftHint: t("bc_coming"), warning: S.warn, readerShowsSeen: true, act: "ch", ...(S.details ? { details: S.details } : {}) }).replace(x && !x.open ? /<div class="ch-compose"[^]*?<\/div>/ : /^\b$/, `<p class="bc-sub">${esc(t("bc_t_over"))}</p>`).replace(/<button[^>]*data-act="ch:record"[^]*?<\/button>/, "")}</div>`;                 // nothing in LynkOmni records a voice (owner, 29 December 2026); this line goes once the shared part has no such button
}
/** On the live bookings: what waits here goes to the cloud, in its order; what the cloud has is read from there. */
const SENDING = new Set<string>();
export function bcSend(S: BcState, w: BcWorld, L: BcLook): void {
  const C = w.cloud?.C; if (!C || !w.online) return; for (const [id, l] of Object.entries(S.chats)) { const m = l.find((x) => x.waits && x.key); if (!m || SENDING.has(id)) continue; SENDING.add(id); void C.say(id, m.text, m.key!, L.lang).then((ok) => { SENDING.delete(id); if (ok) S.chats[id] = (S.chats[id] ?? []).filter((x) => x !== m); C.draw(); if (ok) bcSend(S, w, L); }); }
}
/** A tap in the chat part. Card numbers and codes are hidden before anything leaves the phone. */
export function bcChat(S: BcState, w: BcWorld, L: BcLook, what: string, v = ""): void {
  const id = S.place.at === "chat" ? S.place.id : ""; if (!id) return; if (w.cloud && what === "attach") return;
  if (what === "edit") S.warn = []; else if (what === "details") S.details = S.details === v ? "" : v; else if (what === "closedetails") S.details = "";
  else if (["send", "sendmasked", "attach"].includes(what)) {
    const r = prepareSend(L.reg, L.t, what === "attach" ? "photo.jpg" : S.draft); if (!r.text) return;
    if (r.found.length && what !== "sendmasked") { S.warn = r.found; return; }
    S.chats[id] = [...(S.chats[id] ?? []), { from: "me", text: r.text, t: w.F.book.now(), waits: true, key: crypto.randomUUID() }]; S.warn = []; if (what.startsWith("send")) S.draft = ""; bcSend(S, w, L);
  }
}
export function bcHtml(S: BcState, w: BcWorld, L: BcLook): string {
  bcSend(S, w, L); if (S.place.at === "chat") void w.cloud?.C.heard(S.place.id);
  const p = S.place, told = S.told ? noticeHtml(L.t, { level: S.told.level, text: S.told.text }) : "", off = w.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("bc_offline") });
  const body = p.at === "home" ? homeHtml(S, w, L) : p.at === "results" ? resultsHtml(S, w, L) : p.at === "shop" ? shopHtml(S, w, L, p.id) : p.at === "chat" ? bcChatHtml(S, w, L, p.id) : p.at === "item" ? itemHtml(S, w, L, p.id) : p.at === "map" ? mapHtml(S, w, L) : p.at === "way" ? wayHtml(S, w, L, p.id, p.of) : p.at === "ticket" ? ticketHtml(S, w, L, p.id) : p.at === "late" ? lateHtml(S, w, L, p.id) : p.at === "alerts" ? alertsHtml(w, L) : p.at === "plan" ? planHtml(S, w, L) : p.at === "message" ? bcMessageHtml(S, L) : mineHtml(S, w, L);
  return `<div class="bc">${off}${told}${body}</div>`;
}

// ---- the person's steps
/** The first free time of the open page's day, so a price is always shown with a real place. */
function prepick(S: BcState, w: BcWorld): void {
  const l = S.place.at === "item" ? w.F.listing(S.place.id) : undefined; if (!l) return;
  if (!S.ask.date) S.ask.date = today(w);
  S.pick = isNights(l) ? { date: S.ask.date, nights: S.ask.nights, guests: S.ask.guests } : w.F.on(l, S.ask.date, S.ask)?.ask ?? null;
}
/** The same place taken again, for the pick the person made. */
function hold(S: BcState, w: BcWorld, L: BcLook): string | null {
  const l = S.place.at === "item" ? w.F.listing(S.place.id) : undefined; if (!l || !S.pick || !w.online) return null;
  const first = !w.F.book.bookings.some((b) => b.customer === w.me && b.service === l.service && b.state === "checked_in"), h = w.F.book.hold(l.service, S.pick, { customer: w.me, source: S.shop && l.handle === S.shop ? "own_link" : "lynkbooking", first });
  if (!h.ok) { S.told = { level: "warning", text: L.t("bo_why_full") }; prepick(S, w); return null; }
  return h.id!;
}
const BC_CLOUD: readonly string[] = ["pay", "there", "paynow", "therenow", "coming", "in", "cancel", "cheaper", "move", "moveto", "fix", "keepall", "share", "usepass", "usegift", "rate"];
/** The other time or seats meant by a step that moves a booking. */
function movedTo(S: BcState, w: BcWorld, k: string, v: string): { id: string; ask: BkAsk } | null {
  const B = w.F.book, cut = k === "moveto" ? v.indexOf(":") : v.indexOf("~"), id = cut < 0 ? v : v.slice(0, cut), to = cut < 0 ? "" : v.slice(cut + 1), b = B.get(id), l = b && bcListing(w, b); if (!b || !l) return null;
  if (k === "move") return { id, ask: { ...b.ask, date: to } };
  if (k === "moveto") return { id, ask: w.F.times(l, S.ask.date, { guests: b.guests, nights: 1 }).find((x) => (x.ask.session ?? String(x.from)) === to)?.ask ?? b.ask };
  if (k === "fix" && S.place.at === "late") { const hit = B.get(S.place.id)!, x = w.F.broken(bcMine(w).map((y) => y.id), hit.id, hit.state === "cancelled" ? null : hit.to + S.lateMin * 60).find((y) => y.booking === id); return { id, ask: x?.options.find((o) => String(o.ask.session ?? o.ask.start ?? o.ask.date) === to)?.ask ?? b.ask }; }
  return { id, ask: b.ask };
}
/** One step on a booking of a real page: asked of the cloud, and shown only as it answered. */
async function cloudStep(S: BcState, w: BcWorld, k: string, v: string, L: BcLook): Promise<void> {
  const { C, did } = w.cloud!, open = (id: string): void => { S.place = { at: "ticket", id }; S.cancelling = S.moving = S.sharing = S.copied = false; }, good = (word: string): void => { S.told = { level: "success", text: L.t(word) }; };
  if (k === "pay" || k === "there") {
    const l = S.place.at === "item" ? w.F.listing(S.place.id) : undefined; if (!l || !S.pick) return; const id = await C.hold(l.service, S.pick, S.shop && l.handle === S.shop ? "own_link" : "lynkbooking"); if (!id) { prepick(S, w); return; } open(id);
    if (k === "pay" && w.F.book.get(id)?.quote.total) { did({ do: "pay", booking: id }); return; } v = id; k = "therenow";
  }
  if (k === "usepass" || k === "usegift" || k === "rate") {
    const [id = "", pass = ""] = v.split("~"), b = w.F.book.get(id), was = b ? w.F.book.paidIn(b) : 0, r = await (k === "usepass" ? C.extra("use_pass", id, { pass }) : k === "usegift" ? C.extra("use_gift", id, { code: S.giftCode }) : C.extra("review", id, { stars: S.stars, words: S.rateWords, ...(S.rateOpen ? { open: true } : {}), ...(Object.keys(S.rateParts).length ? { parts: { ...S.rateParts } } : {}), ...(S.rateAs ? { as: S.rateAs } : {}) }));
    extraDone(S, w, L, k, id, r as never, was); if (r && w.F.book.get(id)?.state === "confirmed") did({ do: "booked", booking: id });
  } else if (k === "paynow") did({ do: "pay", booking: v });
  else if (k === "therenow") { if (await C.own_step("book", v)) did({ do: "booked", booking: v }); }
  else if (k === "coming") { if (await C.own_step("coming", v)) good("bc_coming_ok"); }
  else if (k === "in") { if (await C.own_step("self_in", v)) { good("bc_in_done"); did({ do: "came", booking: v }); } }
  else if (k === "cancel") { const r = await C.own_step("cancel", v); S.cancelling = false; if (r) did({ do: "cancelled", booking: v }); }
  else if (k === "share") { const n = S.shareN, r = await C.pay(v, { share: n }); S.sharing = false; if (r) S.shares[v] = { kind: n > 1 ? "collect" : "pay_link", code: r.code, ends: r.until, parts: r.parts.map((p) => ({ who: p.who, amount: p.amount, ref: p.paid ? "paid" : "" })) }; }
  else if (k === "keepall" && S.plan) {
    const made: string[] = []; for (const r of S.plan.rows) { const id = await C.hold(r.listing.service, r.ask); if (!id) { for (const x of made) await C.own_step("cancel", x); S.plan = null; did({ do: "changed", booking: "" }); return; } made.push(id); }        // all or none
    S.planned = { ids: made, until: Math.min(...made.map((x) => w.F.book.get(x)?.until ?? 0)) }; S.plan = null; S.place = { at: "mine" }; did({ do: "changed", booking: "" });
  } else { const to = movedTo(S, w, k, v), r = to && (await C.own_step("change", to.id, { ask: to.ask })); if (r) { if (k !== "fix") open(to!.id); good("bc_moved"); did({ do: "changed", booking: to!.id }); } }
  C.draw();
}
/** One step. Returns what the host has to do: ask the payment provider, or write the event. New codes go into `codes`. */
export function bcAct(S: BcState, w: BcWorld, a: string, L: BcLook, codes: Map<string, string>, amount: (s: string) => number | null): BcAsked {
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), B = w.F.book; S.told = null;
  const go = (p: BcPlace): null => { S.place = p; S.giftNew = S.bought = null; S.working = S.workWhy = S.workNo = ""; S.giftForWhy = false; S.giftCode = ""; S.cancelling = S.moving = S.sharing = S.copied = false; return null; };
  const keep = (id: string, code?: string): void => { if (code) codes.set(id, code); };
  if (w.cloud && BC_CLOUD.includes(k)) { if (w.online && !w.cloud.C.busy) void cloudStep(S, w, k, v, L); return null; }
  if (w.cloud && w.online && ["svc", "say", "seek", "shop"].includes(k)) queueMicrotask(() => void w.cloud!.C.seek(k === "shop" ? "" : S.ask.svc, w.F.listings));
  if (k === "rate" && S.rateOpen && bcContact(S.rateWords)) return null;            // the page says why beside the words
  if (k === "room") { const C = w.cloud?.C, [booking = "", unit = ""] = v.split("~"); if (C && w.online && !C.busy) void C.openRoom(booking, unit).then(() => C.draw()); return null; }
  if (k === "keep") { const C = w.cloud?.C, go = w.cloud?.setAside; if (C && w.online && !C.busy) void C.deposit(v).then((r) => { if (r) go?.(v, r.amount, r.code); C.draw(); }); return null; }
  if (k === "asked") { const [id = "", i = "", how = ""] = v.split("~"), q = w.cloud?.C.asksOf(id)[Number(i)]; if (q && w.cloud && w.online) { const C = w.cloud.C; void C.answer(q, how as "yes").then(() => C.draw()); } return null; }
  if (k === "saidbad") { const [id = "", key = ""] = v.split("~"), l = w.F.listing(id), done = (): void => { S.told = { level: "success", text: L.t("bc_said_told") }; }; if (l && w.cloud) { const C = w.cloud.C; void C.saidBad(l.service, key).then((ok) => { if (ok) done(); C.draw(); }); } else done(); return null; }
  if (k === "seek") return null;
  if (k === "work") { S.working = v; S.workNo = ""; return null; }
  if (k === "worksend" && w.work && w.online) {
    const W = w.work, co = W.companies(); void W.ask(co.find((c) => c.id === S.workCo)?.id ?? co[0]?.id ?? "", v, S.workWhy.trim()).then((r) => { S.workNo = r.ok ? "" : r.why ?? "none"; if (r.ok) { S.working = S.workWhy = ""; } }, () => { S.workNo = "none"; }).finally(() => w.redraw?.()); return null;
  }
  if ((k === "buypass" || k === "buygift") && w.online && S.place.at === "shop") {
    const handle = S.place.id, l = sellsAt(w, handle), n = k === "buygift" ? amount(S.giftFor) : null; if (!l) return null; S.giftForWhy = k === "buygift" && !n; if (S.giftForWhy) return null;
    const what = k === "buygift" ? { gift: n! } : { kind: v }, name = k === "buygift" ? L.t("bo_gift_code") : ((w.cloud ? w.cloud.C.kindsFor(l.service) : w.extra?.kinds(l.service) ?? []).find((x) => x.id === v)?.name ?? "");
    const out = (r: { id?: string; pay?: string; amount: number; code: string | null } | null): BcBuy | null => (r ? { do: "buy", what: k === "buygift" ? "gift" : "pass", id: r.id ?? "", pay: r.pay ?? "", code: r.code, amount: r.amount, name, handle } : null);
    if (w.cloud) { const c = w.cloud; if (!c.C.busy) void c.C.buy(l.service, what).then((r) => { const b = out(r); if (!b) return; if (b.code) { S.bought = { code: b.code, amount: b.amount, currency: w.F.book.service(l.service)!.currency }; S.giftFor = ""; } c.did(b); c.C.draw(); }); return null; }
    return out(w.extra?.buy(l.service, what) ?? null);
  }
  if ((k === "usepass" || k === "usegift" || k === "rate") && w.extra && w.online) {
    const [id = "", pass = ""] = v.split("~"), b = B.get(id), was = b ? B.paidIn(b) : 0, r = k === "usepass" ? w.extra.usePass(id, pass) : k === "usegift" ? w.extra.useGift(id, S.giftCode) : w.extra.review(id, S.stars, S.rateWords, S.rateOpen);
    extraDone(S, w, L, k, id, r, was); if (r.ok) keep(id, (r as { code?: string }).code); return r.ok && k !== "rate" && B.get(id)?.state === "confirmed" ? { do: "booked", booking: id } : null;
  }
  if (k === "go") S.shop = "";
  if (k === "go") return go(v === "home" ? { at: "home" } : { at: v as "mine" });
  if (k === "shop") { S.shop = v; return go({ at: "shop", id: v }); }
  if (k === "chat") return go({ at: "chat", id: v });
  if (k === "in") { const r = B.selfIn(v, w.me); S.told = r.ok ? { level: "success", text: L.t("bc_in_done") } : { level: "warning", text: L.t(r.why === "over" ? "bo_why_past" : "bc_offline") }; return r.ok ? { do: "came", booking: v } : null; }
  if (k === "map") return go({ at: "map" });
  if (k === "way") { const [id = "", of = ""] = v.split("~"); return go({ at: "way", id, of }); }
  if (k === "mode") { S.mode = v === "car" ? "car" : "walk"; return null; }
  if (k === "sharing") { S.sharing = true; return null; }
  if (k === "share" && w.online) {
    const b = B.get(v), kept = b && !S.shares[v] && !b.paid.length ? B.keep(v, w.me) : null; S.sharing = false; if (!b || !kept?.ok) return null;
    const who = Array.from({ length: S.shareN }, (_, i) => String(i + 1)), each = S.shareN > 1 ? ckEqualShares(b.quote.total, who) : { 1: b.quote.total }; if (!each) return null;
    S.shares[v] = { kind: S.shareN > 1 ? "collect" : "pay_link", code: w.linkCode(), ends: kept.until!, parts: who.map((x) => ({ who: x, amount: (each as Record<string, number>)[x]!, ref: "" })) }; return null;
  }
  if (k === "copy" && S.shares[v]) { S.copied = true; return { do: "copy", text: bcShareLink(S.shares[v]!) }; }
  if (k === "back") return go(S.place.at === "map" ? { at: "results" } : S.place.at === "way" ? (S.place.of ? { at: "ticket", id: S.place.of } : { at: "item", id: S.place.id }) : S.place.at === "chat" ? { at: "ticket", id: S.place.id } : S.place.at === "item" ? (S.shop ? { at: "shop", id: S.shop } : { at: "results" }) : S.place.at === "ticket" || S.place.at === "late" ? { at: "mine" } : { at: "home" });
  if (k === "svc") { S.ask = { ...S.ask, svc: v as BfSvc }; S.again = false; return go({ at: "results" }); }
  if (k === "say") {
    S.ask.max = S.most.trim() ? amount(S.most) : null;
    if (S.text.trim()) {
      const r = bfRead(S.text, bcWords(L, today(w), w.currency, w.decimals));
      S.ask = { ...S.ask, svc: r.svc || S.ask.svc, date: r.date || S.ask.date, guests: r.guests ?? S.ask.guests, nights: r.nights ?? S.ask.nights, max: r.max ?? S.ask.max };
    }
    S.again = false; return go({ at: "results" });
  }
  if (k === "again") { S.again = !S.again; return null; }
  if (k === "rateopen") { S.rateOpen = !S.rateOpen; return null; }
  if (k === "need") { const n = v as BfNeed; S.more = true; S.ask.needs = S.ask.needs.includes(n) ? S.ask.needs.filter((x) => x !== n) : [...S.ask.needs, n]; return null; }
  if (k === "notify") { S.notified.add(v); return null; }
  if (k === "item") { const [id = "", d = ""] = v.split("~"); S.alertAt = S.alertWhy = ""; if (d) S.ask.date = d; go({ at: "item", id }); prepick(S, w); return null; }
  if (k === "time") { const l = S.place.at === "item" ? w.F.listing(S.place.id) : undefined, x = l && w.F.times(l, S.ask.date, S.ask).find((y) => (y.ask.session ?? String(y.from)) === v); if (x) S.pick = x.ask; return null; }
  if (k === "seat" && S.pick?.session) { const had = S.pick.seats ?? [], next = had.includes(v) ? had.filter((x) => x !== v) : [...had, v]; S.pick = { ...S.pick, seats: next.slice(-S.ask.guests) }; return null; }
  if (k === "pay" || k === "there") {
    const id = hold(S, w, L); if (!id) return null;
    go({ at: "ticket", id });
    if (k === "pay" && B.get(id)!.quote.total) return { do: "pay", booking: id };
    const r = B.book(id); keep(id, r.code); return r.ok ? { do: "booked", booking: id } : null;
  }
  if (k === "paynow") return { do: "pay", booking: v };
  if (k === "therenow") { const r = B.book(v); keep(v, r.code); return r.ok ? { do: "booked", booking: v } : null; }
  if (k === "ticket") return go({ at: "ticket", id: v });
  if (k === "coming") { if (B.coming(v, w.me).ok) S.told = { level: "success", text: L.t("bc_coming_ok") }; return null; }
  if (k === "cancelling") { S.cancelling = true; S.moving = false; return null; }
  if (k === "moving") { const b = S.place.at === "ticket" ? B.get(S.place.id) : undefined; S.moving = true; S.cancelling = false; if (b) S.ask = { ...S.ask, date: bkDate(b.from, B.zone(B.service(b.service)!)), guests: b.guests, nights: b.ask.nights ?? 1 }; return null; }
  if (k === "keep") { S.cancelling = S.sharing = false; return null; }
  if (k === "cancel") { const r = B.cancel(v, "customer", w.me); S.cancelling = false; return r.ok ? { do: "cancelled", booking: v } : null; }
  if (k === "cheaper" || k === "move" || k === "moveto" || k === "fix") {
    const to = movedTo(S, w, k, v); if (!to) return null; const { id, ask } = to;
    const r = w.F.move(id, ask, w.me); if (!r.ok) { S.told = { level: "warning", text: L.t("bo_why_full") }; return null; }
    keep(id, r.code); if (k !== "fix") go({ at: "ticket", id }); S.told = { level: "success", text: L.t("bc_moved") }; return { do: "changed", booking: id };
  }
  if (k === "late") { S.lateMin = 0; return go({ at: "late", id: v }); }
  if (k === "latemin") { S.lateMin = Number(v); return null; }
  if (k === "follow" && w.alerts) {
    const n = amount(S.alertAt); if (n === null) { S.alertWhy = L.t("bo_why_number"); return null; }
    const r = w.F.follow(w.me, v, { ...S.ask, svc: "" }, n), l = w.F.listing(v)!;
    S.alertWhy = r.ok ? L.t("bc_alert_on", { price: L.money(n, B.service(l.service)!.currency) }) : r.why === "cheap_now" ? L.t("bc_alert_cheap") : L.t("bo_why_number"); return null;
  }
  if (k === "stop") { w.F.stop(v, w.me); return null; }
  if (k === "part") { const s = v as BfSvc; S.plan = null; S.parts = S.parts.includes(s) ? S.parts.filter((x) => x !== s) : [...S.parts, s].slice(0, BOOKFIND.plan.parts_max); return null; }
  if (k === "suggest") { S.ask.date ||= today(w); S.plan = w.F.plan(S.parts, { date: S.ask.date, nights: S.ask.nights, guests: S.ask.guests, needs: [], max: S.most.trim() ? amount(S.most) : null }); return null; }
  if (k === "keepall" && S.plan && w.online) {
    const made: string[] = [];
    for (const r of S.plan.rows) { const h = B.hold(r.listing.service, r.ask, { customer: w.me, source: "lynkbooking" }); if (!h.ok) { for (const id of made) B.cancel(id, "customer", w.me); S.plan = null; S.told = { level: "warning", text: L.t("bo_why_full") }; return null; } made.push(h.id!); }   // all or none
    S.planned = { ids: made, until: B.now() + BOOKINGS.hold.pay_s }; S.plan = null; return go({ at: "mine" });
  }
  if (k === "check") { S.signs = S.msg.trim() ? bfMessage(S.msg) : null; return null; }
  return null;
}
/** What was typed or chosen in a field. True when the page has to be drawn again. */
export function bcInput(S: BcState, w: BcWorld, f: string, v: string): boolean {
  if (f === "text") { S.text = v; return false; }
  if (f === "most") { S.most = v; S.plan = null; return false; }
  if (f === "alertAt") { S.alertAt = v; return false; }
  if (f === "giftCode") { S.giftCode = v; return false; }
  if (f === "workWhy") { S.workWhy = v; S.workNo = ""; return false; }
  if (f === "workCo") { S.workCo = v; return true; }
  if (f === "giftFor") { S.giftFor = v; S.giftForWhy = false; return false; }
  if (f === "rateAs") { S.rateAs = v; return false; }
  if (f.startsWith("ratePart.")) { if (Number(v)) S.rateParts[f.slice(9)] = Number(v); else delete S.rateParts[f.slice(9)]; return false; }
  if (f === "rateWords") { S.rateWords = v; return false; }
  if (f === "stars") { S.stars = Math.max(1, Math.min(BOOKINGS.plus.review.stars, Number(v) || 1)); return false; }
  if (f === "msg") { S.msg = v; S.signs = null; return false; }
  if (f === "svc") S.ask.svc = v as BfSvc | "";
  if (f === "from") { S.from = v; return true; }
  if (f === "shareN") { S.shareN = Math.max(1, Math.min(SHARE_MOST, Number(v) || 1)); return true; }
  if (f === "date") S.ask.date = v;
  if (f === "guests" || f === "nights") S.ask[f] = Math.max(1, Number(v) || 1);
  if (f === "sort") { S.ask.sort = v as BfSort; S.more = true; }
  if (S.place.at === "item") prepick(S, w);
  S.plan = null; return true;
}
