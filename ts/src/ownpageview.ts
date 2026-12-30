/** The help page of a business as its own customers use it (SUPPORT, owner locked 2026-12-25): shop.lynkomni.com/{username}/help, one page
 *  for each brand. It wears the business's look and works on the same desk its helpers use (ts/src/ownhelp.ts): search the help articles,
 *  ask, follow and answer one's own tickets, and rate. Without an account a customer asks by email (ts/src/supportvisit.ts). It never says
 *  LynkSupport, always says who is behind it, and never shows a note, another customer or another brand's tickets. Words: prefix owp_.
 *  Acts are owp:<what>:<id>. */
import { OwnWaiting } from "./ownwait.js";
import { newOrdSet, ordShow, ordTurn } from "./ownread.js";
import type { OrdSet } from "./ownread.js";
import { outLinkHtml } from "./outlink.js";
import { oatChoices, oatHtml, oatSays } from "./ownarticle.js";
import { copyIconHtml } from "./copyfield.js";
import { ohhDoc, ohhOut } from "./ownticketdoc.js";
import { deliverOutput } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import type { OhAskIt, OhMessage, OhRes, OhTicket, OwnHelpDesk } from "./ownhelp.js";
import { olbFilesHtml, olbShelf } from "./ownlibraryview.js";
import { otcContents, otcNear } from "./owntouchview.js";
import { ohzCustomer } from "./ownthingview.js";
import { ohAsks, ohSeen, ohShown } from "./ownhelp.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { olAnswers, olAsk, olColours, olFooter, olGreet, olSay, olTone, olWelcome, olWord } from "./ownlook.js";
import type { OlNow, OlWhole, OwnLooks } from "./ownlook.js";
import { olvButtonHtml, olvFont, olvLay, olvLogo, olvRates, olvShowsHtml } from "./ownlookview.js";
import type { OlvLook } from "./ownlookview.js";
import { bizMinutes } from "./bizcal.js";
import { uploadHtml } from "./placeholder.js";
import { newSvState, visitorHtml } from "./supportvisit.js";
import { newTcState, timeChoiceAct, timeChoiceHtml, timeChoiceInput } from "./timechoice.js";
import type { TcLook, TcState } from "./timechoice.js";
import { handleFieldHtml } from "./usernames.js";
import type { SvState } from "./supportvisit.js";
import { threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg, ThreadView } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { noticeHtml } from "./errorbox.js";
import { keepValue, keptValue } from "./storage.js";
import type { Notice } from "./errorbox.js";
import type { Mode } from "./branding.js";

export interface OwpLook extends OlvLook { reg: ChatRegister; chat: ChatLook; /** A moment in the reader's words. */ when: (at: number) => string; /** Only its day, in words. */ dayAt: (at: number) => string; /** The way this language is written. */ dir: "ltr" | "rtl" }
export interface OwpState { D: OwnHelpDesk; looks: OwnLooks; brand: string; /** The customer who is signed in, or null. */ me: { id: string; name: string } | null; now: number; mode: Mode; online: boolean; hours: string; /** A mark of the visitor and the page they came from. */ visitor: string; from: string;
  find: string; text: string; said: Record<string, string>; bad: string[]; open: string; draft: string; warn: string[]; details: string; helped: string[]; /** The article that did not help just now: asking is one press away. */ unhelped: string; /** The logo of each brand, as a small picture kept on the page. */ logos: ReadonlyMap<string, string>; msg: Notice | null; ask: SvState; time: TcState; /** Files chosen before asking: they go with the question. */ files: { name: string; size: number }[]; /** Looking through one's own tickets: words, and only open or solved ones. */ mine: string; /** The question goes to another business's desk, after a yes; the cloud opens it there. */ went: (g: { to: string; text: string; lang: string }) => void; /** What is written in the form a helper sent, and which question is missing or wrong. */ fill: Record<string, string>; badFill: string; /** The steps ticked in articles, by the article: kept only on this device by the host. */ ticks: Record<string, number[]>; /** The article that is open on its own page, and the pictures of the articles by their number. */ article: string; pics: ReadonlyMap<string, string>; which: "" | "open" | "solved"; /** What is written with the stars, and whether they are being changed. */ word: string; again: boolean; /** Letting somebody in on the ticket: the username being typed. */ mate: { open: boolean; who: string; said: "" | "sent" | "full" }; /** Two languages on one ticket. */ two: OrdSet; /** What was written without the internet: more words for a ticket, and whole questions. */ wait: OwnWaiting; asks: { text: string; said: Record<string, string>; files: { name: string; size: number }[] }[]; /** The account behind a username, or nothing; answered by the cloud, and never shown. */ account: (username: string) => string }
export const newOwpState = (D: OwnHelpDesk, looks: OwnLooks, now: number, brand = "main"): OwpState => ({ D, looks, brand, me: null, now, mode: "light", online: true, hours: "", visitor: "", from: "/help", find: "", text: "", said: {}, bad: [], open: "", draft: "", warn: [], details: "", helped: [], unhelped: "", logos: new Map(), msg: null, ask: newSvState(), time: newTcState(), files: [], mine: "", article: "", fill: {}, badFill: "", went: () => undefined, ticks: {}, pics: new Map(), which: "", word: "", again: false, mate: { open: false, who: "", said: "" }, account: () => "", two: newOrdSet(), wait: new OwnWaiting(), asks: [] });

/** The ticked steps of every business's page this device keeps, in one small value; the others go first when it is too long. */
const OWP_TICKS = "lynkomni.help.ticks.v1", owpKept = (): Record<string, Record<string, number[]>> => { try { const x: unknown = JSON.parse(keptValue(OWP_TICKS) ?? "{}"); return x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, Record<string, number[]>> : {}; } catch { return {}; } };
export const owpTicksOf = (business: string): Record<string, number[]> => Object.fromEntries(Object.entries(owpKept()[business] ?? {}).filter(([, v]) => Array.isArray(v)));
export function owpKeepTicks(business: string, ticks: Record<string, number[]>): void { const all = { ...owpKept(), [business]: ticks }, s = JSON.stringify(Object.keys(ticks).length ? all : Object.fromEntries(Object.entries(all).filter(([k]) => k !== business))); keepValue(OWP_TICKS, s === "{}" ? null : s.length < 4000 ? s : JSON.stringify({ [business]: ticks })); }
const owpBtn = (L: OwpLook, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
/** One's own tickets with this brand, the newest first; blanked ones belong to nobody. */
const owpMine = (st: OwpState): OhTicket[] => (st.me ? st.D.tickets.filter((t) => t.customer === st.me!.id && t.brand === st.brand).reverse() : []);
/** The tickets of others with this brand that one was let in on. */
const owpAlong = (st: OwpState): OhTicket[] => (st.me ? st.D.tickets.filter((t) => t.customer !== st.me!.id && t.brand === st.brand && t.with?.some((w) => w.who === st.me!.id && w.yes)).reverse() : []);
const owpWhole = (st: OwpState): OlWhole => st.looks.now.get(st.brand) ?? st.looks.now.get("main")!;
export function owpMoment(st: OwpState): OlNow {
  const cal = st.D.hours[0]!.cal, day = Math.floor((st.now + cal.offset) / 1440); return { open: st.D.hours.some((h) => bizMinutes(h.cal, st.now, st.now + 1) > 0), back: owpMine(st).length > 0, page: st.from, day: ((day + 3) % 7) + 1, ...(st.visitor ? { visitor: st.visitor } : {}) };
}
function owpFrame(L: OwpLook, st: OwpState, body: string): string {
  const { look, more } = owpWhole(st), c = olColours(look, more, st.mode)!, business = st.looks.now.get("main")?.look.name ?? look.name, name = look.name || business;
  return `<div class="olv-pv owp ${st.mode} olv-head-${olvLay(more).head}" data-names="off" style="--sow-fill:${c.main.fill};--sow-on:${c.main.on};--olv-second:${c.second.fill};--olv-msg:${c.message.fill};--olv-on-msg:${c.message.on};--olv-main:${c.button.fill};--olv-on-main:${c.button.on};--olv-line:${c.button.ink};${olvFont(more.letters)}">
    <div class="sow-bar" style="${olvFont(more.letters, true)}">${olvLogo(name, st.logos.get(st.brand) ?? "")}<strong dir="auto">${L.esc(name)}</strong></div><p class="olv-msg" dir="auto">${L.esc(olWelcome(look, more, L.lang, owpMoment(st)) || L.t("olv_btn_hint"))}</p><div class="owp-body">${body}</div>
    <div class="olv-feet${more.footer.columns === 2 ? " olv-two" : ""}">${olFooter(name, more, st.hours, st.from).map((x) => x.text.map((y) => `<p class="sow-foot"><bdi>${L.esc(y.replace(/^https:\/\//, ""))}</bdi></p>`).join("")).join("")}<p class="sow-foot">${L.esc(L.t("sow_behind", { name: business }))}</p>${look.powered ? `<p class="sow-foot">${L.esc(L.t("sow_powered_by"))}</p>` : ""}</div>${st.looks.tier === "pro" || st.looks.tier === "max" ? olvShowsHtml(L, Array.from({ length: SUPPORT_PLANS.look.parts.foot_pictures.max }, (_, i) => ({ src: st.logos.get(`${st.brand}:foot${i + 1}`) ?? "", shows: more.footer.shows?.[i] ?? "" })).filter((x) => x.src)) : ""}</div>`;
}
const owpOwn = (r: Record<string, string>, lang: string): string => r[lang.split("-")[0]!] ?? Object.values(r)[0] ?? "";
/** Who reads this page: a visitor or a customer who signed in. */
const owpWho2 = (st: OwpState): "" | "customer" => (st.me ? "customer" : "");
/** An article is opened on its own page: its title in a list, by section when the business has sections, or what the words found. */
function owpArtList(L: OwpLook, list: readonly { id: string; title: Record<string, string> }[]): string {
  return `<ul class="sup-list" data-order="alpha">${list.map((a) => ({ id: a.id, name: owpOwn(a.title, L.lang) })).sort((x, y) => x.name.localeCompare(y.name, L.lang)).map((a) => `<li data-label="${L.esc(a.name)}"><button type="button" class="owp-link" data-act="owp:read:${L.esc(a.id)}"><span dir="auto">${L.esc(a.name)}</span></button></li>`).join("")}</ul>`;
}
function owpArticles(L: OwpLook, st: OwpState): string {
  const { t, esc } = L, live = st.D.articles.filter((a) => st.D.mayRead(a, owpWho2(st))); if (!live.length && !st.D.pages.length) return ""; const words = st.find.trim(), web = words ? st.D.pagesFor(st.find) : [], list = words ? st.D.search(st.find, L.lang, owpWho2(st)) : [];
  const top = live.filter((a) => a.top), groups = words ? "" : (top.length ? `<h3>${esc(t("ohd_top"))}</h3>${owpArtList(L, top)}` : "") + olbShelf(L, st.D, live, (x) => owpArtList(L, x), t("sud_t_general"));
  return `<section class="sup-card"><form class="owp-find" data-owp="find"><label class="sup-field" for="owpFind"><span>${esc(t("owp_search"))}</span><input type="search" id="owpFind" data-in="owp:find" data-recents="help" value="${esc(st.find)}" placeholder="${esc(t("sup_is_order_wrong"))}" autocomplete="off"></label>${owpBtn(L, "owp:search", "owp_search")}</form>
    ${!words ? groups : list.length ? owpArtList(L, list) : web.length ? "" : `<p>${esc(t("owp_nomatch"))}</p>`}${web.length ? `<h3>${esc(t("owp_web"))}</h3><ul class="sup-list" data-order="fixed" data-why="most_used">${web.map((p) => `<li class="sup-row otc-out">${outLinkHtml({ href: p.url, label: p.name })}</li>`).join("")}</ul>` : ""}</section>`;
}
/** Problems the business knows about: read first, and one press says "me too" instead of writing it all again. */
function owpKnown(L: OwpLook, st: OwpState): string {
  const list = st.D.knownOn(st.brand, L.lang); return !list.length ? "" : `<section class="sup-card">${list.map((k) => { const mine = st.me ? st.D.tickets.find((x) => x.customer === st.me!.id && x.messages[0]?.origin === `known:${k.id}:${st.me!.id}`) : undefined; return `${noticeHtml(L.t, { level: "info", text: k.text })}<div class="sup-btns">${mine ? owpBtn(L, `owp:open:${mine.id}`, "ohv_open") : owpBtn(L, st.me ? `owp:too:${k.id}` : "owp:signin", "ohu_me_too")}</div>`; }).join("")}</section>`;
}
/** What is new, the newest first, with its day. */
function owpNews(L: OwpLook, st: OwpState): string {
  const list = st.D.newsNow(st.now, owpWho2(st)).map((id) => st.D.articles.find((a) => a.id === id)!); return !list.length ? "" : `<section class="sup-card"><h2>${L.esc(L.t("pt_pkind_news"))}</h2><ul class="sup-list" data-order="fixed" data-why="time_size">${list.map((a) => `<li><button type="button" class="owp-link" data-act="owp:read:${L.esc(a.id)}"><span dir="auto">${L.esc(owpOwn(a.title, L.lang))}</span> <span class="owp-day">${L.esc(L.dayAt(a.news!))}</span></button></li>`).join("")}</ul></section>`;
}
/** One article on its own page, with its own address (/help/articles/…). */
function owpArticle(L: OwpLook, st: OwpState): string {
  const { t, esc } = L, a = st.D.articles.find((x) => x.id === st.article && st.D.mayOpen(x, owpWho2(st)))!;
  return `<div class="sup-btns">${owpBtn(L, "owp:close", "back")}</div><article class="sup-card owp-page"><h2 dir="auto">${esc(owpOwn(a.title, L.lang))}</h2>${otcContents(L, st.D.whole(owpOwn(a.text, L.lang), L.lang))}${oatHtml(L, st.D.whole(owpOwn(a.text, L.lang), L.lang), (a.pics ?? []).map((p) => ({ n: p.n, src: st.pics.get(p.id) ?? "", shows: owpOwn(p.shows, L.lang) })), 3, st.ticks[a.id] ?? [])}${olbFilesHtml(L, a)}${a.at ? `<p class="sup-ref">${esc(t("olb_changed", { date: L.dayAt(a.at) }))}</p>` : ""}${st.helped.includes(a.id) ? `<p role="status">${esc(t("owp_thanks"))}</p>${st.unhelped === a.id ? `<div class="sup-btns">${owpBtn(L, "owp:asknow", "owp_new", "sup-primary")}</div>` : ""}` : `<p>${esc(t("owp_helped"))}</p><div class="sup-btns">${owpBtn(L, `owp:yes:${a.id}`, "owp_yes")}${owpBtn(L, `owp:no:${a.id}`, "owp_no")}</div>`}</article>${otcNear(L, st.D.near(a.id, L.lang, st.me ? "customer" : "").map((id) => st.D.articles.find((x) => x.id === id)!), (r) => owpOwn(r, L.lang))}`;
}
/** While somebody writes their question: the help articles about the same thing, so they may not have to wait. The host puts it in its place without drawing the page again. */
export function owpMayHtml(L: OwpLook, st: OwpState): string {
  const list = st.text.trim().length < 4 ? [] : st.D.search(st.text, L.lang, owpWho2(st)); return list.length ? `<p><strong>${L.esc(L.t("ohb_may"))}</strong></p>${list.map((a) => `<details class="owp-may"><summary dir="auto">${L.esc(owpOwn(a.title, L.lang))}</summary>${oatHtml(L, st.D.whole(owpOwn(a.text, L.lang), L.lang), [], 4)}</details>`).join("")}` : "";
}
/** One question of the business as a box of its own: before the chat (q), or in a form the helper sent (a). */
function owpBox(L: OwpLook, q: { id: string; label: string; kind: string; choices: readonly string[]; must: boolean }, now: string, bad: string, way: "q" | "a"): string {
  const { t, esc } = L, label = q.label, id = `owp_${way === "q" ? "" : way}${q.id}`; if (q.kind === "several") { const on = now.split("\n"); return `<fieldset class="sow-set" id="${esc(id)}" tabindex="-1"${q.must ? " data-must" : ""}><legend dir="auto">${esc(label)}</legend><div class="ohv-days ohr-wide">${q.choices.map((c, n) => `<button type="button" class="ohv-day" data-act="owp:${way === "q" ? "tick" : "atick"}:${esc(q.id)}:${n}" aria-pressed="${on.includes(c)}" dir="auto">${esc(c)}</button>`).join("")}</div></fieldset>${bad}`; } if (q.kind === "yes") return `<label class="sup-field" for="${esc(id)}"><span dir="auto">${esc(label)}</span><select id="${esc(id)}"${q.must ? " data-must" : ""} data-in="owp:${way}:${esc(q.id)}"><option value="">${esc(t("sud_pick"))}</option>${(["yes", "no"] as const).map((c) => `<option value="${c}"${c === now ? " selected" : ""}>${esc(t(`owp_${c}`))}</option>`).join("")}</select></label>${bad}`; return `<label class="sup-field" for="${esc(id)}"><span dir="auto">${esc(label)}</span>${q.kind === "choice" ? `<select id="${esc(id)}"${q.must ? " data-must" : ""} data-in="owp:${way}:${esc(q.id)}"><option value="">${esc(t("sud_pick"))}</option>${q.choices.map((c) => `<option value="${esc(c)}"${c === now ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>` : `<input id="${esc(id)}"${q.must ? " data-must" : ""} data-in="owp:${way}:${esc(q.id)}"${q.kind === "number" ? ' inputmode="numeric"' : q.kind === "day" ? ' type="date"' : ""} value="${esc(now)}" placeholder="${esc(q.kind === "number" ? "2101" : q.kind === "day" ? "2027-01-31" : t("sup_is_delivery_late"))}">`}</label>${bad}`;
}
/** The questions the helper sent in this ticket; the answers go back as the customer's own message. */
function owpForm(L: OwpLook, st: OwpState, f: { name: string; asks: readonly OhAskIt[] }): string {
  const { t, esc } = L; return `<section class="sup-card" data-form><h2 dir="auto">${esc(f.name)}</h2>${ohShown(f.asks, st.fill).map((a) => owpBox(L, { ...a, label: a.ask }, st.fill[a.id] ?? "", st.badFill === a.id ? noticeHtml(t, { level: "error", text: t(a.kind === "text" || a.kind === "number" ? "sud_empty" : "sud_pick"), fix: { label: a.ask, focus: `owp_a${a.id}` } }) : "", "a")).join("")}<div class="sup-btns">${owpBtn(L, "owp:fill", "sup_start", "sup-primary", " data-send")}</div></section>`;
}
/** The question itself, and what the business wants to know before the chat. */
/** How long an answer really took lately; nothing while there are too few to say. */
function owpUsual(L: OwpLook, st: OwpState): string { const n = st.D.usual(st.brand, st.now); if (n === null) return ""; const [unit, of] = n < 60 ? ["minute", 1] as const : n < 1440 ? ["hour", 60] as const : ["day", 1440] as const; return `<p class="owp-usual">${L.esc(L.t("ore_usual", { time: new Intl.NumberFormat(L.lang, { style: "unit", unit, unitDisplay: "long" }).format(n / of).replace(/ /g, "\u00a0") }))}</p>`; }
function owpAsk(L: OwpLook, st: OwpState): string {
  const { t, esc } = L, m = owpWhole(st).more, wrong = (id: string, label: string): string => (st.bad.includes(id) ? noticeHtml(t, { level: "error", text: t(id === "text" ? "sup_text_missing" : m.questions.find((q) => q.id === id)?.kind !== "text" && m.questions.find((q) => q.id === id)?.kind !== "number" ? "sud_pick" : "sud_empty"), fix: { label, focus: id === "text" ? "owpText" : `owp_${id}` } }) : "");
  const box = (q: (typeof m.questions)[number]): string => { const label = olSay(q.ask, L.lang); return owpBox(L, { ...q, label }, st.said[q.id] ?? "", wrong(q.id, label), "q"); };
  return `<section class="sup-card" data-form><h2>${esc(t("owp_new"))}</h2>${st.D.strict.warn ? noticeHtml(t, { level: "info", text: t("ohx_warn_text") }) : ""}${m.forms?.length ? `<label class="sup-field" for="owp__form"><span>${esc(t("ohe_form_pick"))}</span><select id="owp__form" data-must data-in="owp:q:_form"><option value="">${esc(t("sud_pick"))}</option>${m.forms.map((f) => `<option value="${esc(f.id)}"${st.said["_form"] === f.id ? " selected" : ""}>${esc(olSay(f.name, L.lang))}</option>`).join("")}</select></label>${st.bad.includes("_form") ? noticeHtml(t, { level: "error", text: t("sud_pick"), fix: { label: t("ohe_form_pick"), focus: "owp__form" } }) : ""}` : ""}${olAsk(m, st.said).map(box).join("")}<label class="sup-field" for="owpText"><span>${esc(t("sow_v_text"))}</span><textarea id="owpText" rows="3" data-must data-must-say="${esc(t("sup_text_missing"))}" data-in="owp:text" data-draft="support:page" placeholder="${esc(t("sup_is_delivery_late"))}">${esc(st.text)}</textarea></label>${wrong("text", t("sow_v_text"))}<div id="owpMay" role="status">${owpMayHtml(L, st)}</div>
    ${st.files.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${st.files.map((f, i) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(f.name)}</span><div class="sup-btns">${owpBtn(L, `owp:unfile:${i}`, "olv_remove", "", ` aria-label="${esc(`${t("olv_remove")}: ${f.name}`)}"`)}</div></li>`).join("")}</ul>` : ""}${st.D.maySend(st.me?.id ?? "mail-") ? `<div class="sup-btns">${owpBtn(L, "owp:pickfile", "ohv_f_add")}</div><input type="file" id="owpAskFile" class="ohv-file" data-in="owp:askfile" tabindex="-1" aria-label="${esc(t("ohv_f_add"))}">` : ""}
    ${owpUsual(L, st)}<button type="button" class="owp-send" data-act="owp:send" data-send>${olvButtonHtml(L, m, m.chat.shape, false, st.logos.get(`${st.brand}:icon`) ?? "")}<span class="${olSay(m.chat.words, L.lang) ? "sr" : ""}">${esc(t("sup_start"))}</span></button></section>`;
}
const owpClock = (L: OwpLook): TcLook => ({ t: L.t, esc: L.esc, when: L.when, day: L.dayAt, clock: L.chat.clock });
/** While the ticket waits for somebody: a time of their own instead. */
const owpTime = (L: OwpLook, st: OwpState, T: OhTicket, seen: { time?: number }): string => (T.step !== "waiting" || T.customer !== st.me!.id ? "" : timeChoiceHtml(owpClock(L), "owp", st.time, st.D.later(T, st.now) ? seen.time! : null, () => st.D.freeTimes(st.me!.id, T.id, st.now)));
/** The business's assistant takes the customer through its steps, one at a time; a person is one press away at each. */
function owpGuide(L: OwpLook, st: OwpState, seen: NonNullable<ReturnType<OwnHelpDesk["forCustomer"]>>): string {
  const { t, esc } = L, G = seen.guide, w = owpWhole(st), say = (x: string): string => t(`olt_${x}_${olTone(st.looks.tier, w.more)}`), who = `<p class="sow-who">${w.look.assistant ? `<strong dir="auto">${esc(w.look.assistant)}</strong> · ` : ""}${esc(t("sow_np"))}</p>`;
  if (!G) return seen.handed ? `<div class="owp-guide" role="status">${who}<p>${esc(say("person"))}</p></div>` : ""; const n = G.did.length, last = !G.step, yes = last || G.ask, at = G.on ?? n;
  return `<div class="owp-guide" role="status">${who}<p>${esc(say(last ? "check" : "start"))}</p>${n ? `<ol class="owp-did" data-order="fixed" data-why="steps">${G.did.map((x, i) => `<li><bdi>${esc(x)}</bdi>${ohAsks(x) ? ` <strong>${esc(t(G.noes?.includes(i) ? "owp_no" : "owp_yes"))}</strong>` : ""}</li>`).join("")}</ol>` : ""}${last ? "" : `<p class="sup-note">${esc(t("ohg_step", { n: L.num(at + 1), of: L.num(G.of) }))}</p><p dir="auto"><strong>${esc(G.step)}</strong></p>`}
    <div class="sup-btns">${owpBtn(L, `owp:gyes:${n}`, yes ? "owp_yes" : "ohg_done", yes ? "" : "sup-primary")}${owpBtn(L, `owp:gno:${n}`, yes ? "owp_no" : "ohg_cannot")}${owpBtn(L, "owp:gperson", "ohg_person")}</div></div>`;
}
const OWP_STEP = { waiting: "owp_received", with_helper: "sup_s_with", for_customer: "owp_you", solved: "sup_s_resolved", closed: "sup_s_resolved" } as const;
const owpStep = (L: OwpLook, t: OhTicket): string => `${L.t(OWP_STEP[t.step])}${t.answered === null && t.solved === null ? ` · ${L.t("owp_by", { time: L.when(t.word ? Math.min(t.word.until, t.promise) : t.promise) })}` : t.word ? ` · ${L.t("owp_by", { time: L.when(t.word.until) })}` : t.due && !t.due.told && t.solved === null ? ` · ${L.t("owp_by", { time: L.when(t.due.at) })}` : ""}`;
function owpList(L: OwpLook, st: OwpState): string {
  const { t, esc } = L, all = [...owpMine(st), ...owpAlong(st)], words = st.mine.trim().toLowerCase().split(/\s+/).filter(Boolean), list = all.filter((x) => { const s = `${x.ref} ${x.messages.filter((m) => m.from !== "note").map((m) => m.text).join(" ")}`.toLowerCase(); return (!st.which || (st.which === "solved") === (x.step === "solved" || x.step === "closed")) && words.every((w) => s.includes(w)); }), way = (id: OwpState["which"], key: string): string => `<button type="button" class="ohv-day" data-act="owp:which:${id || "all"}" aria-pressed="${st.which === id}">${esc(t(key))}</button>`;
  const look = all.length < 4 ? "" : `<form class="owp-find" data-owp="mine"><label class="sup-field" for="owpMine"><span>${esc(t("ohb_words"))}</span><input type="search" id="owpMine" data-in="owp:mine" data-recents="own_tickets" value="${esc(st.mine)}" placeholder="${esc(t("sup_is_delivery_late"))}" autocomplete="off"></label>${owpBtn(L, "owp:search", "ohw_search")}</form><div class="ohv-days" role="group" aria-label="${esc(t("ohw_step"))}">${way("", "ohw_all")}${way("open", "ohw_open")}${way("solved", "sup_s_resolved")}</div>`;
  const later = st.asks.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${st.asks.map((x, i) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(x.text)}</span><span>${esc(t("ch_find_offline"))}</span><div class="sup-btns">${owpBtn(L, `owp:later:${i}`, "ohv_change")}</div></li>`).join("")}</ul>` : "";
  return `<section class="sup-card"><h2>${esc(t("owp_cases"))}</h2>${later}${look}${list.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${list.map((x) => `<li class="sup-row"><button type="button" class="sup-q" data-act="owp:open:${esc(x.id)}"><span class="sup-title" dir="auto">${esc(x.text)}</span><span>${esc(owpStep(L, x))}</span><span class="sup-ref"><bdi>${esc(x.ref)}</bdi></span></button></li>`).join("")}</ul>` : `<p>${esc(t(all.length ? "ohw_none" : "owp_none"))}</p>`}</section>`;
}
/** Who wrote on the customer's side, when it is not the reader. */
const owpName = (T: OhTicket, who: string): string => (who === T.customer ? T.name : T.with?.find((w) => w.who === who)?.name ?? "");
/** Somebody is asked to look at a ticket with its customer: seen before anything else, and never a word of the ticket. */
function owpAsks(L: OwpLook, st: OwpState): string {
  return !st.me ? "" : st.D.askedIn(st.me.id).map((id) => st.D.find(id)!).filter((T) => T.brand === st.brand).map((T) => `<section class="sup-card" role="status"><h2>${L.esc(L.t("sup_mate_from", { name: T.name }))}</h2><p>${L.esc(L.t("sup_mate_see"))}</p><div class="sup-btns">${owpBtn(L, `owp:in:${T.id}`, "owp_yes", "sup-primary")}${owpBtn(L, `owp:out:${T.id}`, "owp_no")}</div></section>`).join("");
}
/** Who else is on this ticket: the customer lets somebody in by username and ends it at any time; whoever was let in can leave. */
function owpWith(L: OwpLook, st: OwpState, T: OhTicket, seen: NonNullable<ReturnType<OwnHelpDesk["forCustomer"]>>): string {
  const { t, esc } = L, M = st.mate; if (T.customer !== st.me!.id) return `<section class="sup-card"><p>${esc(t("sup_mate_of", { name: T.name }))}</p><div class="sup-btns">${owpBtn(L, `owp:leave:${seen.with!.find((w) => w.as)!.as!}`, "sup_mate_leave")}</div></section>`;
  const on = (seen.with ?? []).filter((w) => !w.left); if (st.D.strict.look_reason || T.step === "closed" || T.merged) return "";
  const list = on.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${on.map((w) => `<li class="sup-row sup-k"><span class="sup-title"${w.name ? ` dir="auto">${esc(w.name)}` : ` dir="ltr">@${esc(w.as!)}`}</span><span>${esc(t(w.yes ? "sup_mate_in" : "sup_mate_asked"))}</span><div class="sup-btns">${owpBtn(L, `owp:leave:${w.as!}`, "sup_mate_out", "", ` aria-label="${esc(`${t("sup_mate_out")}: ${w.name || w.as!}`)}"`)}</div></li>`).join("")}</ul>` : "";
  const form = !M.open ? `<div class="sup-btns">${owpBtn(L, "owp:mate", "sup_mate_add")}</div>` : `<div data-form><p>${esc(t("sup_mate_rule"))}</p>${handleFieldHtml({ id: "owpMate", kind: "user", value: M.who, label: t("sup_mate_name"), attrs: 'data-in="owp:mate" data-must' })}${M.said === "full" ? noticeHtml(t, { level: "warning", text: t("sup_mate_full"), how: t("sup_mate_rule") }) : ""}<div class="sup-btns">${owpBtn(L, "owp:letin", "sup_mate_add", "sup-primary", " data-send")}${owpBtn(L, "owp:mate", "sul_stay")}</div></div>`;
  return `<section class="sup-card" id="owpWith" tabindex="-1"><h2>${esc(t("sup_mates"))}</h2>${M.said === "sent" ? noticeHtml(t, { level: "success", text: t("sup_mate_sent") }) : ""}${list}${form}</section>`;
}
function owpTalk(L: OwpLook, st: OwpState, T: OhTicket, messages: readonly OhMessage[]): ChatMsg[] {
  const out: ChatMsg[] = []; let who = ""; const name = (id: string): string => st.D.person(id)?.name ?? st.D.left.get(id) ?? "", business = owpWhole(st).look.team || owpWhole(st).look.name;
  messages.forEach((m, i) => {
    if (m.from === "helper" && m.who !== who) { who = m.who; out.push({ id: `${T.id}-j${i}`, author: "system", out: false, text: "", at: m.at, state: "accepted", line: { kind: "business_joined", values: { name: name(m.who) } } }); }
    out.push({ id: `${T.id}-${i}`, author: m.from === "customer" ? "customer" : m.from === "assistant" ? "assistant" : "business", out: m.from === "customer" && m.who === st.me!.id, ...(m.from === "customer" && m.who !== st.me!.id ? { from: { name: owpName(T, m.who) } } : {}), ...(m.file ? { text: ohSeen(m.file) || m.file.state === "checking" ? m.file.name : L.t(m.file.state === "refused" ? "ohv_f_refused" : "ohv_f_waits") } : m.who === st.me!.id ? { text: m.text } : ordShow(L, { ...st.two, kept: st.D.basics.words }, T, m, T.messages.findIndex((x) => x.origin === m.origin), { to: L.lang, mine: false, online: st.online, act: "owp" })), at: m.at, state: "accepted", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: name(m.who), business } } : {}) });
  });
  st.wait.on(st.me!.id, T.id).filter((x) => !x.why).forEach((x) => out.push({ id: x.key, author: "customer", out: true, text: x.text, at: x.at, state: "queued", times: { written: x.at } }));
  return out;
}
/** Without the internet: reading, looking, printing and writing work; the rest says that it needs it. */
const OWP_HERE = /^owp(out:|:(search|read|close|which|tick|unfile|back|open|send|turn|mate|pickfile|signin|again|later|askfile|file)(:|$))/;
/** The internet is back: each question and each message goes once, in order. True: something changed. */
export function ownPageBack(L: OwpLook, st: OwpState): boolean {
  if (!st.online || !st.me || (!st.asks.length && !st.wait.list.some((x) => !x.why))) return false; const { back } = st.wait.send(st.D, st.now), now = { text: st.text, said: st.said, files: st.files, open: st.open };
  for (const x of st.asks.splice(0)) { Object.assign(st, x); ownPageAct(L, st, "owp:send"); } Object.assign(st, now); st.D.assign(st.now); st.msg = { level: "success", text: L.t("st_sent") };
  if (back.length) { for (const x of back) st.wait.drop(x.key); st.text = [st.text, ...back.map((x) => x.text)].filter(Boolean).join("\n"); st.open = ""; st.msg = { level: "warning", text: L.t("ohj_held"), fix: { label: L.t("sow_v_text"), focus: "owpText" } }; }     // the ticket is no longer theirs to write in: the words are never lost
  return true;
}
/** Who is there, round the business's own logo: the ring turns only while somebody is really looked for (chat register, identity.finding). */
export function owpWho(L: OwpLook, st: OwpState, T: OhTicket): NonNullable<ThreadView["identity"]> {
  const f = st.D.finding(T.id, st.now), name = owpWhole(st).look.name || st.looks.now.get("main")!.look.name, logoHtml = olvLogo(name, st.logos.get(st.brand) ?? ""), state = st.online || f.state === "solved" ? f.state : "offline";
  return { who: "business", business: name, ...(logoHtml ? { logoHtml } : {}), ...(state ? { state, values: { ...(f.name ? { name: f.name } : {}), ...(f.team ? { team: f.team } : {}), ...(f.opens === undefined ? {} : { when: L.when(f.opens) }) } } : {}) };
}
/** One's own ticket: the conversation, the business's words for this moment, and the rating once it is solved. */
/** The answers the helper offers in their last words, one press each; whoever wants to writes something else. */
const owpPicks = (st: OwpState, T: OhTicket, all: readonly OhTicket["messages"][number][]): string[] => { const last = all.at(-1); return last && last.from !== "customer" && T.solved === null && !st.wait.on(st.me!.id, T.id).length ? oatChoices(last.text) : []; };
function owpPick(L: OwpLook, st: OwpState, T: OhTicket, all: readonly OhTicket["messages"][number][]): string { const list = owpPicks(st, T, all); return list.length ? `<fieldset class="sow-set" id="owpPick"><legend>${L.esc(L.t("ohd_pick"))}</legend><div class="ohv-days ohr-wide">${list.map((x, i) => `<button type="button" class="ohv-day" data-act="owp:pick:${i}" dir="auto">${L.esc(x)}</button>`).join("")}</div></fieldset>` : ""; }
function owpTicket(L: OwpLook, st: OwpState, T: OhTicket): string {
  const { t, esc } = L, m = owpWhole(st).more, seen = st.D.forCustomer(st.me!.id, T.id)!, words = T.step === "waiting" ? olWord(m, owpMoment(st).open ? "waiting" : "away", L.lang) : T.step === "solved" ? olWord(m, "solved", L.lang) : "", rates = olvRates(L, m);
  const more = T.step === "solved", rate = T.solved === null || seen.norate || T.customer !== st.me!.id ? "" : T.stars !== null && !st.again ? `<p dir="auto">${esc(olWord(m, "thanks", L.lang) || t("owp_thanks"))}</p><p>${esc(t("ohv_rated", { n: L.num(T.stars) }))}</p>${more && T.stars! <= SUPPORT_PLANS.desk.whys.stars_max && st.D.whys.length ? `<fieldset class="sow-set"><legend>${esc(t("ohf_why"))}</legend><div class="ohv-days ohr-wide">${st.D.whys.map((x) => `<button type="button" class="ohv-day" data-act="owp:why:${esc(x.id)}" aria-pressed="${T.why === x.id}" dir="auto">${esc(x.name)}</button>`).join("")}</div></fieldset>` : ""}${T.said ? `<p dir="auto">${esc(T.said)}</p>` : ""}${more ? `${T.said ? "" : `<label class="sup-field" for="owpWord"><span>${esc(t("ohb_more"))}</span><textarea id="owpWord" rows="2" data-in="owp:word" data-draft="support:rating" placeholder="${esc(t("sud_review_hint"))}">${esc(st.word)}</textarea></label>`}<div class="sup-btns">${T.said ? "" : owpBtn(L, "owp:word", "sup_start")}${owpBtn(L, "owp:again", "ohv_change")}</div>` : ""}` : `<p dir="auto"><strong>${esc(olSay(m.rating.ask, L.lang) || t("olv_r_hint"))}</strong></p><div class="owp-rate" role="group" aria-label="${esc(t(`olv_r_${m.rating.style}`))}">${rates.map((r) => `<button type="button" data-act="owp:rate:${r.stars}" aria-label="${esc(`${r.word ? `${r.word}, ` : ""}${L.num(r.stars)} / ${L.num(5)}`)}">${r.svg}</button>`).join("")}</div>`;
  return `<div class="sup-btns">${owpBtn(L, "owp:back", "back")}</div><section class="sup-card ohv-talk"><p><strong>${esc(owpStep(L, T))}</strong> <span class="sup-ref"><bdi>${esc(T.ref)}</bdi></span>${T.ref ? copyIconHtml(t, { name: T.ref, value: T.ref }) : ""}</p>${seen.merged && T.customer === st.me!.id ? `<p>${esc(t("ohb_merged", { number: seen.merged }))}</p><div class="sup-btns">${owpBtn(L, `owp:open:${T.merged!}`, "ohv_open")}</div>` : ""}${words && !st.D.later(T, st.now) ? `<p dir="auto">${esc(words)}</p>` : ""}${T.customer === st.me!.id ? owpGuide(L, st, seen) : ""}${seen.guide ? "" : owpTime(L, st, T, seen)}${threadHtml(L.reg, { ...L.chat, words: (x) => oatSays(L, x) ?? L.esc(x) }, { id: T.id, kind: "customer_business", title: owpWhole(st).look.name, side: "internal", msgs: owpTalk(L, st, T, seen.messages), identity: owpWho(L, st, T), online: st.online, queued: st.wait.on(st.me!.id, T.id).length, draft: st.draft, draftHint: t("sup_is_delivery_late"), warning: st.warn, readerShowsSeen: true, ...(st.D.maySend(st.me!.id) ? {} : { noFile: true }), act: "ch", ...(st.details ? { details: st.details } : {}) })}${owpPick(L, st, T, seen.messages)}<input type="file" id="owpFile" class="ohv-file" data-in="owp:file" tabindex="-1" aria-label="${esc(t("ohv_f_add"))}">${seen.messages.filter((x) => x.from === "customer" && x.file?.state === "checking").map((x) => uploadHtml(x.file!.name, st.online ? 100 : 0, st.online ? "sent" : "queued", t)).join("")}${T.solved === null && T.step !== "closed" && T.customer === st.me!.id ? `<div class="sup-btns">${owpBtn(L, "owp:solved", "ohb_solved")}</div>` : ""}</section>${seen.goes ? ohzCustomer(L, seen.goes, (a, k, c = "") => owpBtn(L, a, k, c)) : ""}${T.customer === st.me!.id && seen.form ? owpForm(L, st, seen.form) : ""}${rate ? `<section class="sup-card">${rate}${T.step === "solved" ? `<p>${esc(t("owp_reopen", { when: L.when(st.D.opensTill(T)) }))}</p>` : ""}</section>` : ""}${owpWith(L, st, T, seen)}<section class="sup-card">${ohhOut({ ...L, business: "" }, "owpout")}</section>`;
}
export function ownPageHtml(L: OwpLook, st: OwpState): string {
  const T = st.open ? [...owpMine(st), ...owpAlong(st)].find((x) => x.id === st.open) : undefined, said = st.msg ? noticeHtml(L.t, st.msg) : "", off = st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sow_offline") });
  return owpFrame(L, st, `${off}${said}${st.D.articles.some((a) => a.id === st.article && st.D.mayOpen(a, owpWho2(st))) ? owpArticle(L, st) : T ? owpTicket(L, st, T) : owpAsks(L, st) + owpKnown(L, st) + owpNews(L, st) + olvLay(owpWhole(st).more).order.map((x) => (x === "search" ? owpArticles(L, st) : x === "ask" ? (st.me ? owpAsk(L, st) : `${st.D.basics.signed_in ? `<p>${L.esc(L.t("ohu_signed_in"))}</p>` : visitorHtml(L, st.ask) + owpUsual(L, st)}<div class="sup-btns">${owpBtn(L, "owp:signin", "owp_sign_in")}</div>`) : st.me ? owpList(L, st) : "")).join("")}<p class="sup-ref">${L.esc(L.t("owp_never"))}</p>`);
}
/** One press. True: draw again. Signing in belongs to the host: it leads to the one account sign-in. */
/** An answer as the helpers read it. */
const owpSaid = (L: OwpLook, kind: string, a: string): string => (kind === "several" ? a.split("\n").join(", ") : kind === "yes" ? L.t(a === "yes" ? "owp_yes" : "owp_no") : a);
export function ownPageAct(L: OwpLook, st: OwpState, act: string): boolean {
  const out = /^owpout:(print|pdf|docx|xlsx|csv)$/.exec(act); if (out) { const T = [...owpMine(st), ...owpAlong(st)].find((x) => x.id === st.open), n = owpWhole(st).look.name || st.looks.now.get("main")!.look.name; if (T) deliverOutput(ohhDoc({ ...L, business: n }, st.D, T, true, n), out[1] as OutputKind); return false; }
  const m = /^owp:([a-z]+)(?::(.*))?$/.exec(act); if (!m || m[1] === "signin") return false; if (!st.online && !OWP_HERE.test(act)) { st.msg = { level: "info", text: L.t("ohj_needs") }; return true; } const what = m[1], a = m[2] ?? "", { t } = L; st.msg = null; const w = owpWhole(st);
  if (what === "search") return true;
  if (what === "read") { st.article = a; st.D.openedArticle(a, owpWho2(st)); return true; } if (what === "asknow") { st.article = ""; st.open = ""; if (typeof document !== "undefined") setTimeout(() => (document.getElementById("owpText") ?? document.querySelector<HTMLElement>("[data-act=\"owp:signin\"]"))?.focus(), 0); return true; } if (what === "to") { document.getElementById(`oatH${a}`)?.focus(); return false; } if (what === "close") { st.article = ""; return true; }
  if (what === "yes" || what === "no") { if (!st.helped.includes(a)) { st.D.helped(a, what === "yes"); st.helped.push(a); st.unhelped = what === "no" ? a : ""; } return true; }
  if (!st.me) return false;
  if (what === "time") { const T = st.D.find(st.open), me = st.me.id; return !!T && timeChoiceAct(st.time, a, { choose: (at) => st.D.chooseTime(me, T.id, at, st.now).ok, back: () => { const ok = st.D.giveBackTime(me, T.id, st.now).ok; st.D.assign(st.now); return ok; } }); }
  if (what === "gyes" || what === "gno" || what === "gperson") { const me = st.me.id; if (what === "gperson") st.D.guidePerson(me, st.open, st.now); else st.D.guideAnswer(me, st.open, what === "gyes", Number(a), st.now); st.D.assign(st.now); return true; }
  if (what === "turn") return ordTurn(st.two, a);
  if (what === "which") { st.which = a === "all" ? "" : a as OwpState["which"]; return true; }
  if (what === "tick") { const [id = "", n = ""] = a.split(":"), q = w.more.questions.find((x) => x.id === id), c = q?.choices[Number(n)]; if (!q || c === undefined) return false; const on = (st.said[id] ?? "").split("\n").filter(Boolean); st.said[id] = q.choices.filter((x) => (x === c ? !on.includes(x) : on.includes(x))).join("\n"); return true; }
  if (what === "goyes" || what === "gono") { const name = st.D.find(st.open)?.goes?.name ?? "", r = st.D.answerOffer(st.me.id, st.open, what === "goyes", st.now); if (r.goes) { st.went(r.goes); st.msg = { level: "success", text: t("ohz_sent", { business: name }) }; } return true; }
  if (what === "pick") { const T = st.D.find(st.open), seen = st.me && T ? st.D.forCustomer(st.me.id, T.id) : null, say = T && seen ? owpPicks(st, T, seen.messages)[Number(a)] : undefined; if (say) { const kept = st.draft; ownPageSay(st, say); st.draft = kept; } return true; }
  if (what === "too") { const r = st.D.meToo(st.me.id, st.me.name, L.lang, a, st.now, st.brand); if (r.ok) { st.open = r.id!; st.msg = { level: "success", text: t("owp_sent", { day: L.when(st.D.find(r.id!)!.promise) }) }; } return true; }
  if (what === "atick") { const [id = "", n = ""] = a.split(":"), q = st.D.find(st.open)?.form?.asks.find((x) => x.id === id), c = q?.choices[Number(n)]; if (!q || c === undefined) return false; const on = (st.fill[id] ?? "").split("\n").filter(Boolean); st.fill[id] = q.choices.filter((x) => (x === c ? !on.includes(x) : on.includes(x))).join("\n"); return true; }
  if (what === "fill") { const r = st.D.answerForm(st.me.id, st.open, st.fill, { yes: t("owp_yes"), no: t("owp_no") }, st.now); st.badFill = r.ok ? "" : r.by ?? ""; if (r.ok) { st.fill = {}; st.D.assign(st.now); st.msg = { level: "success", text: t("owp_thanks") }; } return true; }
  if (what === "later") { const [x] = st.asks.splice(Number(a), 1); if (x) Object.assign(st, x); return true; }
  if (what === "unfile") { st.files.splice(Number(a), 1); return true; }
  if (what === "solved") { const r = st.D.customerSolved(st.me.id, st.open, st.now); if (!r.ok) st.msg = { level: "info", text: t("sup_s_resolved") }; return true; }
  if (what === "again") { st.again = true; return true; }
  if (what === "word") { const T = st.D.find(st.open); if (!st.word.trim()) { st.msg = { level: "error", text: t("sud_empty"), fix: { label: t("ohb_more"), focus: "owpWord" } }; return true; } if (T?.stars && st.D.rate(st.me.id, st.open, T.stars, st.word, T.why ?? "").ok) st.word = ""; return true; }
  if (what === "in" || what === "out") { const r = st.D.comeIn(st.me.id, a, what === "in", st.me.name, st.now); if (r.ok && what === "in") { st.open = a; st.mate = { open: false, who: "", said: "" }; } return true; }
  if (what === "mate") { st.mate = { open: !st.mate.open, who: "", said: "" }; return true; }
  if (what === "letin") { const r = st.D.askIn(st.me.id, st.open, st.mate.who, st.account(st.mate.who), st.now); st.mate = r.ok ? { open: false, who: "", said: "sent" } : { ...st.mate, said: r.why === "limit" ? "full" : "" }; return true; }
  if (what === "leave") { const mine = st.D.find(st.open)?.customer === st.me.id; st.D.leave(st.me.id, st.open, a, st.now); st.mate = { open: false, who: "", said: "" }; if (!mine) st.open = ""; return true; }
  if (what === "back" || what === "open") { st.mate = { open: false, who: "", said: "" }; st.time = newTcState(); st.word = ""; st.again = false; st.fill = {}; st.badFill = ""; }
  if (what === "back") { st.open = ""; st.draft = ""; st.warn = []; return true; }
  if (what === "open") { if ([...owpMine(st), ...owpAlong(st)].some((x) => x.id === a)) st.open = a; st.draft = ""; st.warn = []; st.details = ""; return true; }
  if (what === "why") { const T = st.D.find(st.open); if (T?.stars) st.D.rate(st.me.id, st.open, T.stars, T.said, T.why === a ? "" : a); return true; }
  if (what === "rate") { const r = st.D.rate(st.me.id, st.open, Number(a), st.D.find(st.open)?.said ?? ""); st.again = false; if (!r.ok) st.msg = { level: "info", text: t("owp_thanks") }; return true; }
  if (what === "send") {
    const said = olAnswers(w.more, st.said); st.bad = [...said.bad, ...(st.text.trim() ? [] : ["text"])]; if (st.bad.length) return true; if (!st.online) { st.asks.push({ text: st.text, said: { ...st.said }, files: [...st.files] }); st.text = ""; st.said = {}; st.files = []; return true; }
    const greet = olGreet(w.more, L.lang, owpMoment(st)), r = st.D.open({ customer: st.me.id, name: st.me.name, way: "help_page", text: st.text, lang: L.lang, at: st.now, brand: st.brand }), T = st.D.find(r.id ?? ""); if (!T) return true;
    const form = w.more.forms?.find((f) => f.id === st.said["_form"]); if ((form || Object.keys(said.kept).length) && !T.messages.some((x) => x.origin === `page:${T.id}`)) T.messages.push({ from: "note", who: "page", text: [...(form ? [olSay(form.name, L.lang)] : []), ...w.more.questions.filter((q) => said.kept[q.id]).map((q) => `${olSay(q.ask, L.lang)} ${owpSaid(L, q.kind, said.kept[q.id]!)}`)].join("\n"), at: st.now, origin: `page:${T.id}` });
    st.D.assign(st.now); if (greet && st.visitor) st.looks.asked(st.brand, greet, st.visitor); st.text = ""; st.said = {}; st.open = T.id; st.msg = { level: "success", text: t("owp_sent", { day: L.when(T.promise) }) }; return true;
  }
  return false;
}
/** Typing and choosing; "chosen" draws again, because a later question may depend on it. */
export function ownPageInput(st: OwpState, box: string, value: string): "typed" | "chosen" | "" {
  if (box === "owp:find") { st.find = value; return "typed"; } if (box === "owp:text") { st.text = value; return "typed"; } if (box === "owp:mine") { st.mine = value; return "typed"; } if (box === "owp:word") { st.word = value; return "typed"; } if (box === "owp:mate") { st.mate.who = value.trim().replace(/^@+/, "").toLowerCase(); return "typed"; }
  const step = /^owp:step:([0-9]+)$/.exec(box); if (step && st.article) { const n = Number(step[1]), now = st.ticks[st.article] ?? []; st.ticks[st.article] = now.includes(n) ? now.filter((x) => x !== n) : [...now, n]; if (!st.ticks[st.article]!.length) delete st.ticks[st.article]; return "chosen"; }
  if (box.startsWith("owp:time:")) return timeChoiceInput(st.time, box.slice(9), value) ? "chosen" : "";
  const f = /^owp:a:(.+)$/.exec(box); if (f) { st.fill[f[1]!] = value; return "chosen"; }
  const q = /^owp:q:(.+)$/.exec(box); if (!q) return ""; st.said[q[1]!] = value; return "chosen";
}
/** The customer writes on in their ticket; a solved one opens again, or a new one is tied to it after its time. */
export function ownPageSay(st: OwpState, text: string): OhRes {
  if (!st.online) { if (!st.me || !st.D.forCustomer(st.me.id, st.open)) return { ok: false, why: "not_found" }; if (!text.trim()) return { ok: false, why: "empty" }; st.wait.add({ by: st.me.id, ticket: st.open, what: "write", text: text.trim(), at: st.now }); st.draft = ""; st.warn = []; st.msg = null; return { ok: true, id: st.open }; }
  const r = st.D.write(st.me?.id ?? "", st.open, text, st.now); if (r.ok) { st.draft = ""; st.warn = []; st.msg = null; st.open = r.id!; st.D.assign(st.now); } return r;
}
