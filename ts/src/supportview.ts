/** LynkSupport on screen (build section 6): the person's side, drawn only here from the working engine ts/src/supportlive.ts. One
 *  page: help offered first, ask for help with the promise shown before writing, the person's requests with one opened in place, and
 *  what support may see, with one tap to stop. The conversation itself is always the shared chat part (ts/src/chatview.ts). Text on a
 *  tinted box is the primary text colour. Words: the page's pack with the prefix sup_. Acts are sup:<what>:<id>; the chat's are ch:. */
import { copyIconHtml } from "./copyfield.js";
import { SUPPORT_RULES } from "./support.generated.js";
import { suFastTopic, suPack, suPromise } from "./supportlive.js";
import type { LiveSupport, SuAsk, SuCase, SuConsent, SuMate, SuTopic } from "./supportlive.js";
import { prepareSend, threadHtml } from "./chatview.js";
import { CHAT } from "./chat.generated.js";
import type { ChatLook } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { smSays, supTeam, supportTalk } from "./supporttalk.js";
import { sortedOptions } from "./menuorder.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { sfiBoxHtml, sfiLine } from "./supportfile.js";
import { sfMine, sfOpen, sfState, sfStep } from "./supportfind.js";
import { srShopFirst } from "./supportroute.js";
import { newTcState, timeChoiceAct, timeChoiceHtml, timeChoiceInput } from "./timechoice.js";
import type { TcState } from "./timechoice.js";
import type { SrStops } from "./supportroute.js";
import { SupportSteps, scHistory } from "./supportcare.js";
import type { ScStep } from "./supportcare.js";
import { handleFieldHtml } from "./usernames.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutputKind } from "./outputs.js";

export interface SupLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; chat: ChatLook; reg: ChatRegister;
  /** A moment (whole minutes since 1970) as a day and time in the reader's own language and time zone. */
  when: (at: number) => string; /** Only the day. */ day?: (at: number) => string;
  /** A helper's first name. */
  first: (id: string) => string; dir?: "ltr" | "rtl" }
export interface SupState { who: Pick<SuAsk, "account" | "side" | "asks" | "service" | "level" | "lang" | "country">; now: number; topic: SuTopic; text: string; open: string; draft: string; warn: string[]; details: string; online: boolean; queued: number;
  offer: { kind: string; record: string } | null; why: boolean; missing: boolean; facts: Record<string, string | number | boolean>;
  /** How much it stops the person, an open ticket about the same thing, and the list's own search. */ stops: SrStops | ""; same: string; words: string; show: "all" | "open" | "solved"; /** The helper is writing at this moment. */ typing: boolean; /** Words with a rating, before they are sent. */ more?: string;
  /** Choosing a time instead of waiting. */ time: TcState; /** When a buyer asked the shop: "" not yet, else how many days ago (the last choice stands for that long or longer). */ shop: string;
  /** The exact problem; what helps the person, before they said yes; inviting someone; LynkAssist's step-by-step help by ticket. */ issue: string; needs: string[] | null; mate: { open: boolean; who: string; as: SuMate["as"]; said: "" | "sent" | "empty" | "full" }; steps: Record<string, SupportSteps> }
export const newSupMore = (): Pick<SupState, "time" | "shop" | "issue" | "needs" | "mate" | "steps"> => ({ time: newTcState(), shop: "", issue: "", needs: null, mate: { open: false, who: "", as: "colleague", said: "" }, steps: {} })

const supBtn = (L: SupLook, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
const supP = (L: SupLook, text: string, cls = ""): string => `<p${cls ? ` class="${cls}"` : ""}>${L.esc(text)}</p>`;

/** Help offered first when a known problem touches the person: once, with why, and a real No. */
function supOffer(L: SupLook, st: SupState): string {
  if (!st.offer) return "";
  return `<section class="sup-card sup-tint" role="status"><h2>${L.esc(L.t("sup_offer"))}</h2>${st.why ? supP(L, L.t("sup_offer_reason")) : ""}
    <div class="sup-btns">${supBtn(L, "sup:offer:yes", "sup_offer_yes", "sup-primary")}${supBtn(L, "sup:offer:no", "sup_offer_no")}${st.why ? "" : supBtn(L, "sup:offerwhy", "sup_offer_why")}</div></section>`;
}
const supShopNow = (st: SupState): ReturnType<typeof srShopFirst> => srShopFirst(st.topic, st.who.side, st.who.asks, st.shop === "" ? null : st.now - Number(st.shop) * 1440, st.now);
/** A buyer's order: when the shop was asked, and what comes first until LynkOmni steps in. */
function supShop(L: SupLook, st: SupState): { html: string; ours: boolean } {
  const n = SUPPORT_RULES.routing.shop_first.days, [now, until] = supShopNow(st); if (now === "ours" && st.shop === "") return { html: "", ours: true };
  const pick = [["", L.t("sup_shop_no")], ...Array.from({ length: n }, (_, i) => [String(i), (L.day ?? L.when)(st.now - i * 1440)]), [String(n), L.t("sup_shop_earlier")]] as [string, string][];
  return { ours: now === "ours", html: `<label class="sup-field" for="supShop"><span>${L.esc(L.t("sup_shop_q"))}</span><select id="supShop" data-in="sup:shop" data-order="fixed" data-why="steps">${pick.map(([v, x]) => `<option value="${v}"${v === st.shop ? " selected" : ""}>${L.esc(x)}</option>`).join("")}</select></label>${now === "ours" ? "" : noticeHtml(L.t, { level: "info", text: now === "shop" ? L.t("sup_shop_first", { n }) : L.t("sup_shop_wait", { when: L.when(until!) }), fix: { label: L.t("sup_shop_go"), act: "sup:shop" } })}` };
}
/** Ask for help: the topic, what happened, and when a person answers, before anything is written. */
function supAsk(L: SupLook, st: SupState): string {
  const o = sortedOptions(SUPPORT_RULES.topics.filter((x) => x !== "general").map((x) => ({ value: x as string, label: L.t(`sup_t_${x}`) })), L.lang).rest;
  const all = [...o, { value: "general", label: L.t("sup_t_general") }];      // "Something else" always closes the list
  const p = suPromise({ ...st.who, topic: st.topic }, st.now), fast = suFastTopic(st.topic), issues = [...sortedOptions(SUPPORT_RULES.routing.issues.filter((x) => x.topic === st.topic).map((x) => ({ value: x.id as string, label: L.t(`sup_is_${x.id}`) })), L.lang).rest, { value: "", label: L.t("sup_t_general") }], v = { when: L.when(p.due) }, shop = supShop(L, st);
  return `<section class="sup-card" data-form><h2>${L.esc(L.t("sup_new"))}</h2>
    <label class="sup-field" for="supTopic"><span>${L.esc(L.t("sup_topic"))}</span><select id="supTopic" data-in="sup:topic">${all.map((x) => `<option value="${L.esc(x.value)}"${x.value === st.topic ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>
    ${issues.length > 2 ? `<label class="sup-field" for="supIssue"><span>${L.esc(L.t("sup_issue"))}</span><select id="supIssue" data-in="sup:issue">${issues.map((x) => `<option value="${L.esc(x.value)}"${x.value === st.issue ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>` : ""}
    ${st.topic === "safety" ? alertNoteHtml(L.t, { word: "take_care", text: L.t("sup_danger") }) : st.topic === "access" ? noticeHtml(L.t, { level: "info", text: L.t("sup_access") }) : ""}
    ${shop.html}${!shop.ours ? "" : `<label class="sup-field" for="supStops"><span>${L.esc(L.t("sup_stops"))}</span><select id="supStops" data-in="sup:stops">${["", ...SUPPORT_RULES.routing.stops].map((x) => `<option value="${x}"${x === st.stops ? " selected" : ""}>${L.esc(L.t(x ? `sup_st_${x}` : "sup_st_none"))}</option>`).join("")}</select></label>
    <label class="sup-field" for="supText"><span>${L.esc(L.t("sup_text"))}</span><textarea id="supText" rows="3" data-must data-must-say="${L.esc(L.t("sup_text_missing"))}" data-in="sup:text" data-draft="support:new" placeholder="${L.esc(L.t("sup_text_hint"))}">${L.esc(st.text)}</textarea></label>
    ${st.missing ? noticeHtml(L.t, { level: "error", text: L.t("sup_text_missing"), fix: { label: L.t("sup_text"), focus: "supText" } }) : ""}
    ${st.same ? noticeHtml(L.t, { level: "info", text: L.t("sup_similar"), fix: { label: L.t("sup_add"), act: `sup:add:${st.same}` }, also: [{ label: L.t("sup_start"), act: "sup:startnew" }] }) : ""}
    ${supP(L, L.t(fast ? "sup_fast" : p.open ? "sup_promise_open" : "sup_promise_closed", v))}
    <div class="sup-btns">${supBtn(L, "sup:start", "sup_start", "sup-primary", " data-send")}</div>`}${supP(L, L.t("sup_never"), "sup-note")}</section>`;
}
/** A helper asks to see something: who, what, why, how long, and exactly which facts; Yes and No are equal. */
function supConsent(L: SupLook, st: SupState, k: SuConsent): string {
  const facts = k.scope === "diagnostics" ? `<dl class="sup-facts">${suPack(st.facts).map((f) => `<div><dt>${L.esc(L.t(`sup_f_${f.field}`))}</dt><dd>${L.esc(f.value)}</dd></div>`).join("")}</dl>` : "";
  return `<section class="sup-card sup-tint" role="status"><h3>${L.esc(L.t("sup_ask_title", { who: L.first(k.helper), what: L.t(`sup_c_${k.scope}`) }))}</h3>${supP(L, L.t("sup_ask_why", { why: k.reason }))}${supP(L, L.t("sup_ask_minutes", { n: k.minutes }))}${facts}
    ${k.scope === "screen" ? supP(L, L.t("sup_screen_note")) : ""}<div class="sup-btns">${supBtn(L, `sup:yes:${k.id}`, "sup_yes")}${supBtn(L, `sup:no:${k.id}`, "sup_no")}</div></section>`;
}
const supOn = (k: SuConsent, now: number): boolean => k.state === "given" && now < k.until!;
function supActive(L: SupLook, k: SuConsent): string {
  return `<div class="sup-live" role="status"><p><strong>${L.esc(L.t(`sup_c_${k.scope}`))}</strong></p><p>${L.esc(L.t("sup_active", { who: L.first(k.helper), when: L.when(k.until!) }))}</p>${supBtn(L, `sup:stop:${k.id}`, "sup_stop")}</div>`;
}
const supDay = (L: SupLook): ((at: number) => string) => L.day ?? L.when;
/** A time of their own instead of waiting; urgent matters are helped now and are never put off. */
const supTime = (H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string => (c.fast || c.step !== "waiting" || c.answered !== null ? "" : timeChoiceHtml({ t: L.t, esc: L.esc, when: L.when, day: supDay(L), clock: L.chat.clock }, "sup", st.time, H.later(c.id, st.now) ? c.time!.at : null, () => H.freeTimes(c.id, st.now)));
/** Where the request stands, in words. */
function supWhere(H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string {
  const out: string[] = [], inc = c.incident ? H.incidents.find((i) => i.id === c.incident) : undefined;
  if (inc) out.push(noticeHtml(L.t, { level: inc.step === "resolved" ? "success" : "info", text: L.t(`sup_i_${inc.step}`) }));
  if (c.step === "assistant" && c.messages.some((m) => m.from === "assist") && !st.steps[c.id]) out.push(`<div class="sup-btns">${supBtn(L, `sup:solved:${c.id}`, "sup_solved")}</div>`);
  const place = H.place(c.id, st.now), later = H.later(c.id, st.now);
  if (later) out.push(supTime(H, L, st, c));
  else if (place) out.push(supP(L, L.t("sup_place", { n: place.position })), supP(L, place.low === null ? L.t("sup_range_none") : L.t("sup_range", { low: place.low, high: place.high! })), `<div class="sup-btns">${supBtn(L, `sup:message:${c.id}`, "sup_message_me")}</div>`, supTime(H, L, st, c));
  else if (c.step === "waiting" && c.promise !== null && c.answered === null && !inc) out.push(supP(L, L.t("sup_will_message", { when: L.when(c.promise) })), supTime(H, L, st, c));
  if (c.plan.length && sfOpen(c)) out.push(`<section class="sup-plan"><h3>${L.esc(L.t("sup_plan"))}</h3><ol data-order="fixed" data-why="steps">${c.plan.map((s) => `<li><span dir="auto">${L.esc(s.text)}</span>${s.done !== null ? ` <strong>${L.esc(L.t("sup_plan_done"))}</strong>` : ""}</li>`).join("")}</ol></section>`);
  out.push(supSteps(L, st, c));
  if (c.money) out.push(noticeHtml(L.t, { level: c.money === "confirmed" ? "success" : c.money === "refused" ? "warning" : "info", text: L.t(`sup_m_${c.money}`) }));
  if (c.step === "resolved" && c.asked !== null && st.now <= c.resolved! + SUPPORT_RULES.reopen.minutes) out.push(`<div class="sup-btns">${supBtn(L, `sup:notsolved:${c.id}`, "sup_not_solved")}</div>`);
  if (c.step === "resolved" && !c.fast && c.account === st.who.account && c.asked !== null && st.now <= c.resolved! + SUPPORT_RULES.reopen.minutes) out.push(`<p><strong>${L.esc(L.t("olv_r_hint"))}</strong></p><div class="sup-rate" role="group" aria-label="${L.esc(L.t("olv_r_hint"))}">${SUPPORT_RULES.automations.rating.stars.map((n) => `<button type="button" data-act="sup:rate:${n}" aria-pressed="${c.stars === n}" aria-label="${L.esc(L.t("ohv_rated", { n }))}"><span aria-hidden="true">${n <= (c.stars ?? 0) ? "★" : "☆"}</span></button>`).join("")}</div>${c.stars ? `${supP(L, L.t("owp_thanks"))}<label class="sup-field" for="supMore"><span>${L.esc(L.t("ohb_more"))}</span><textarea id="supMore" rows="2" maxlength="${SUPPORT_RULES.desk_team.by_hand.words_max}" data-in="sup:more" data-draft="support:rating" placeholder="${L.esc(L.t("sup_x_done"))}">${L.esc(st.more ?? c.said ?? "")}</textarea></label>${c.said ? noticeHtml(L.t, { level: "success", text: L.t("sow_saved") }) : ""}<div class="sup-btns">${supBtn(L, "sup:moresend", "sup_start")}</div>` : ""}`);
  if (c.step === "assigned" && c.answered !== null && c.account === st.who.account) out.push(`<div class="sup-btns">${supBtn(L, `sup:thanks:${c.id}`, "sup_solved")}</div>`);
  if (c.step === "resolved") out.push(supP(L, L.t("sup_reopen", { when: L.when(c.resolved! + SUPPORT_RULES.reopen.minutes) })));
  return out.some((x) => x !== "") ? `<div class="sup-where">${out.join("")}</div>` : "";
}
/** LynkAssist's step-by-step help: each step in order, the effect before a yes, and a person at any moment. */
function supSteps(L: SupLook, st: SupState, c: SuCase): string {
  const P = st.steps[c.id]; if (!P || !sfOpen(c) || P.state === "handed") return "";
  const row = (s: ScStep, i: number): string => `<li${P.step === s ? ' aria-current="step"' : ""}><span>${L.esc(L.t(`sup_ps_${s.id}`))}</span>${i < P.done.length ? ` <strong>${L.esc(L.t("sup_plan_done"))}</strong>` : ""}</li>`;
  const now = P.step, foot = P.state === "finished" ? `${supP(L, L.t("sup_ps_done"))}<div class="sup-btns">${supBtn(L, `sup:solved:${c.id}`, "sup_solved", "sup-primary")}</div>` : P.state === "asks" && now ? `${supP(L, L.t(`sup_pe_${now.id}`))}<div class="sup-btns">${supBtn(L, `sup:stepyes:${c.id}`, "sup_ps_yes", "sup-primary")}${supBtn(L, `sup:stepno:${c.id}`, "sup_ps_no")}</div>` : "";
  return `<section class="sup-plan" role="status"><h3>${L.esc(L.t("sup_ps_title"))}</h3><ol data-order="fixed" data-why="steps">${P.steps.map(row).join("")}</ol>${foot}</section>`;
}
/** Who else is on this ticket, and inviting someone; nothing at all on a personal, safety or security one. */
function supMates(H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string {
  const me = st.who.account, M = st.mate; if (c.account !== me) return H.isMate(c, me) ? `<div class="sup-where">${supP(L, L.t("sup_mate_of", { name: L.first(c.account) }))}<div class="sup-btns">${supBtn(L, `sup:leave:${c.id}`, "sup_mate_leave")}</div></div>` : "";
  if (!H.mayShare(c) || !sfOpen(c)) return "";
  const list = c.mates.length ? `<ul class="sup-mates">${c.mates.map((m) => `<li><span data-names="off" dir="ltr">@${L.esc(m.who)}</span><span>${L.esc(L.t(m.yes ? "sup_mate_in" : "sup_mate_asked"))}</span><button type="button" data-act="${L.esc(`sup:mateout:${c.id}:${m.who}`)}">${L.esc(L.t("sup_mate_out"))}</button></li>`).join("")}</ul>` : "";
  const form = !M.open ? `<div class="sup-btns">${supBtn(L, "sup:mate", "sup_mate_add")}</div>` : `${supP(L, L.t("sup_mate_rule"))}<label class="sup-field" for="supMateAs"><span>${L.esc(L.t("sup_mate_who"))}</span><select id="supMateAs" data-in="sup:mateas">${(["colleague", "for_me"] as const).map((x) => `<option value="${x}"${x === M.as ? " selected" : ""}>${L.esc(L.t(`sup_mate_${x}`))}</option>`).join("")}</select></label>
    ${handleFieldHtml({ id: "supMate", kind: "user", value: M.who, label: L.t("sup_mate_name"), attrs: 'data-in="sup:matewho"' })}${M.said === "empty" ? noticeHtml(L.t, { level: "error", text: L.t("sup_mate_empty"), fix: { label: L.t("sup_mate_name"), focus: "supMate" } }) : M.said === "full" ? noticeHtml(L.t, { level: "warning", text: L.t("sup_mate_full") }) : ""}<div class="sup-btns">${supBtn(L, `sup:invite:${c.id}`, "sup_mate_add", "sup-primary")}${supBtn(L, "sup:mate", "sul_stay")}</div>`;
  return `<section class="sup-plan"><h3>${L.esc(L.t("sup_mates"))}</h3>${M.said === "sent" ? noticeHtml(L.t, { level: "success", text: L.t("sup_mate_sent") }) : ""}${list}${form}</section>`;
}
/** Tickets someone asks this person to help with: who, and two equal answers. */
function supInvited(H: LiveSupport, L: SupLook, st: SupState): string {
  return H.invitedTo(st.who.account).map((c) => `<section class="sup-card sup-tint" role="status"><h2>${L.esc(L.t("sup_mate_from", { name: L.first(c.account) }))}</h2>${supP(L, L.t("sup_mate_see"))}<div class="sup-btns">${supBtn(L, `sup:matesyes:${c.id}`, "sup_yes_short")}${supBtn(L, `sup:matesno:${c.id}`, "sup_no_short")}</div></section>`).join("");
}
/** What helps this person: said once, kept only with a yes. */
function supNeeds(H: LiveSupport, L: SupLook, st: SupState): string {
  const kept = H.needsOf(st.who.account) as readonly string[], pick = st.needs ?? kept;
  return `<section class="sup-sec"><h2>${L.esc(L.t("sup_needs"))}</h2><div class="sup-card"><div>${SUPPORT_RULES.routing.needs.list.map((x) => `<label class="sup-tick" for="supNeed_${x}"><input type="checkbox" id="supNeed_${x}" data-in="sup:need:${x}"${pick.includes(x) ? " checked" : ""}><span>${L.esc(L.t(`sup_nd_${x}`))}</span></label>`).join("")}</div>
    ${supP(L, L.t("sup_needs_rule"), "sup-note")}${st.needs ? `<div class="sup-btns">${supBtn(L, "sup:needsave", "sup_needs_yes", "sup-primary")}</div>` : kept.length ? noticeHtml(L.t, { level: "success", text: L.t("sow_saved") }) : ""}</div></section>`;
}
const supReason = (c: SuCase): string => (c.fast ? "fast_lane" : c.written && c.helper === null ? "out_of_hours" : c.helper ? "handover" : "");
/** The opened request: where it stands, what a helper asks to see, then the conversation from the shared chat part. */
function supCase(H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string {
  const seen = H.forPerson(st.who.account, c.id)!;
  const { msgs, live, lead } = supportTalk(H, { ...c, messages: seen.messages }, { name: L.first, now: st.now, me: st.who.account, team: (d) => supTeam(L.t, d), queued: st.online ? 0 : st.queued, esc: L.esc, file: (m) => sfiLine(L.t, L.esc, m, st.who.account, false) });
  const find = sfState(H, c, st.now, st.online, { name: L.first, team: (d) => supTeam(L.t, d), when: L.when });
  const identity = find ? { who: "support" as const, ...(live ? { name: L.first(live), supervisor: lead(live) } : {}), ...find } : live ? { who: "support" as const, name: L.first(live), supervisor: lead(live) } : H.later(c.id, st.now) ? { who: "support" as const } : seen.messages.some((m) => m.from === "assist") ? { who: "assistant" as const } : undefined;
  const asks = H.consents.filter((k) => k.case === c.id && k.account === st.who.account);
  const joined = st.typing && c.step === "assigned" && c.on !== null ? { sign: "typing", author: "support" } : undefined;
  return `<div class="sup-open">${supWhere(H, L, st, c)}${asks.filter((k) => k.state === "asked").map((k) => supConsent(L, st, k)).join("")}${asks.filter((k) => supOn(k, st.now)).map((k) => supActive(L, k)).join("")}
    ${threadHtml(L.reg, { ...L.chat, words: (x) => smSays(L.esc, x) }, { id: c.id, kind: "support", title: c.text, side: c.side, msgs, online: st.online, queued: st.queued, ...(joined ? { sign: joined } : {}), assistFirst: c.step === "assistant", ...(supReason(c) ? { reason: supReason(c) } : {}), draft: st.draft, draftHint: L.t("sup_reply_hint"), warning: st.warn, ...(st.details ? { details: st.details } : {}), readerShowsSeen: true, act: "ch", ...(identity ? { identity } : {}) })}${sfiBoxHtml(L.t, L.esc)}${c.audit.some((a) => a.what === "wrong_said") && sfOpen(c) ? `<div class="sup-where">${supP(L, L.t("sup_wrong_ok"))}</div>` : sfOpen(c) && c.asked !== null && !c.fast && c.account === st.who.account ? `<div class="sup-where"><div class="sup-btns">${supBtn(L, `sup:wrong:${c.id}`, "sup_wrong")}</div></div>` : ""}${supMates(H, L, st, c)}<div class="sup-where"><h3>${L.esc(L.t("sup_history"))}</h3>${outputsHtml(L.t, L.esc, `sup:file:${c.id}`, "ghost")}</div></div>`;
}
/** The person's requests, newest first, one opened in place. */
function supCases(H: LiveSupport, L: SupLook, st: SupState): string {
  const every = sfMine(H, st.who.account), mine = sfMine(H, st.who.account, st.show, st.words).filter((c, i, l) => l.indexOf(c) === i), many = every.length > 3;
  if (st.open && !mine.some((c) => c.id === st.open)) { const o = every.find((c) => c.id === st.open); if (o) mine.unshift(o); }
  const rows = mine.map((c) => { const open = st.open === c.id, supRef = `<span class="sup-ref" data-names="off">${L.esc(L.t("sud_no", { id: c.ref }))}</span>`;
    return `<li class="sup-row"><button type="button" class="sup-q" data-act="sup:open:${L.esc(c.id)}" aria-expanded="${open}"><span class="sup-title">${L.esc(c.text)}</span><span class="sup-step">${L.esc(L.t(sfStep(c)))}</span>${open ? "" : supRef}</button>${open ? `<p class="sup-numb">${supRef}${copyIconHtml(L.t, { name: L.t("sud_no", { id: c.ref }), value: c.ref })}</p>${supCase(H, L, st, c)}` : ""}</li>`; }).join("");
  return `<section class="sup-sec"><h2>${L.esc(L.t("sup_cases"))}</h2>${many ? `<div class="sup-find"><label class="sup-field" for="supFind"><span>${L.esc(L.t("sup_find"))}</span><input id="supFind" data-in="sup:find" data-recents="support-tickets" value="${L.esc(st.words)}" placeholder="LOCASE-" autocomplete="off"></label><label class="sup-field" for="supShow"><span>${L.esc(L.t("sup_show"))}</span><select id="supShow" data-in="sup:show">${(["all", "open", "solved"] as const).map((x) => `<option value="${x}"${x === st.show ? " selected" : ""}>${L.esc(L.t(x === "all" ? "sup_all" : x === "open" ? "sup_s_in_progress" : "sup_s_resolved"))}</option>`).join("")}</select></label></div>` : ""}${rows ? `<ul class="sup-list">${rows}</ul>` : supP(L, L.t(every.length ? "sup_no_match" : "sup_none"), "sup-note")}</section>`;
}
/** Everything the person ever allowed, newest first: a yes that still counts can be stopped here too. */
function supSeen(H: LiveSupport, L: SupLook, st: SupState): string {
  const all = H.consentsOf(st.who.account).filter((k) => k.state !== "asked");
  const line = (k: SuConsent): string => (k.state === "refused" ? L.t("sup_k_refused") : supOn(k, st.now) ? L.t("sup_k_given", { when: L.when(k.until!) }) : L.t("sup_k_ended", { when: L.when(Math.min(k.until ?? st.now, st.now)) }));
  return `<section class="sup-sec"><h2>${L.esc(L.t("sup_seen"))}</h2>${all.length ? `<ul class="sup-list">${all.map((k) => `<li class="sup-row sup-k"><span class="sup-title">${L.esc(L.t(`sup_c_${k.scope}`))}</span><span>${L.esc(line(k))}</span></li>`).join("")}</ul>` : supP(L, L.t("sup_seen_none"), "sup-note")}</section>`;
}

/** The whole support page, for the person signed in. */
export function supportPageHtml(H: LiveSupport, L: SupLook, st: SupState): string {
  const cases = supCases(H, L, st), ask = st.open ? `<div class="sup-btns">${supBtn(L, "sup:new", "sup_new")}</div>` : supAsk(L, st);   // an open request keeps the page short: the form is one tap away
  return `${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sup_offline") })}${supInvited(H, L, st)}${supOffer(L, st)}${st.open ? cases + ask : ask + cases}${supSeen(H, L, st)}${supNeeds(H, L, st)}`;
}

/** The page's own acts (the chat's acts stay with the host). Returns true when the page should be drawn again. */
export function supportAct(H: LiveSupport, st: SupState, act: string, L?: SupLook): boolean {
  const [, what = "", a = "", b = ""] = act.split(":"), me = st.who.account;
  if (what === "start" || what === "startnew") {
    if (supShopNow(st)[0] !== "ours") return true; st.missing = st.text.trim() === ""; if (st.missing) return true;
    const kin = what === "start" && !suFastTopic(st.topic) ? sfMine(H, me, "open").find((c) => c.topic === st.topic && st.topic !== "general") : undefined; if (kin) { st.same = kin.id; return true; }
    const r = H.open({ ...st.who, topic: st.topic, text: st.text, at: st.now, ...(st.stops ? { stops: st.stops } : {}), ...(st.issue ? { issue: st.issue } : {}) }), steps = (SUPPORT_RULES.routing.procedures as Readonly<Record<string, readonly ScStep[]>>)[st.issue];
    if (r.ok && steps && H.find(r.id!)!.step === "assistant") st.steps[r.id!] = new SupportSteps(H, r.id!, steps); st.same = ""; st.stops = ""; st.issue = ""; if (r.ok) { st.open = r.id!; st.text = ""; st.topic = "general"; if (!st.online) st.queued = 1; } return true;
  }
  if (what === "open") { st.time = newTcState(); st.open = st.open === a ? "" : a; st.draft = ""; delete st.more; st.warn = []; st.details = ""; return true; }
  if (what === "new") { st.open = ""; st.draft = ""; st.warn = []; st.details = ""; return true; }
  if (what === "add") { const r = H.write(a, st.text, st.now, me); if (r.ok) { st.open = r.id!; st.text = ""; st.same = ""; } return true; }
  if (what === "wrong") return H.wrongTeam(me, a, st.now).ok;
  if (what === "person") { const P = st.steps[a]; return (P && P.handOver("asked_for_a_person", st.now)) || H.person(a, st.now).ok; }
  if (what === "stepyes" || what === "stepno") { const P = st.steps[a]; return !!P?.step && P.answer(P.step.id, what === "stepyes", st.now); }
  if (what === "mate") { st.mate = { open: !st.mate.open, who: "", as: "colleague", said: "" }; return true; }
  if (what === "invite") { const r = H.invite(me, a, st.mate.who, st.mate.as, st.now); st.mate = r.ok ? { open: false, who: "", as: "colleague", said: "sent" } : { ...st.mate, said: r.why === "full" ? "full" : "empty" }; return true; }
  if (what === "mateout") return H.letGo(me, a, b, st.now).ok;
  if (what === "leave") { st.open = ""; return H.letGo(me, a, me, st.now).ok; }
  if (what === "matesyes" || what === "matesno") { const ok = H.answerInvite(me, a, what === "matesyes", st.now).ok; if (ok && what === "matesyes") st.open = a; return ok; }
  if (what === "needsave") { H.setNeeds(me, st.needs ?? [], true); st.needs = null; return true; }
  if (what === "rate") { H.rate(me, st.open, Number(a), st.now); return true; }
  if (what === "moresend") { H.rateSay(me, st.open, prepareSend(CHAT, L ? L.t : (k) => k, st.more ?? H.find(st.open)?.said ?? "").text, st.now); delete st.more; return true; }
  if (what === "thanks") { H.thanks(me, a, st.now); return true; }
  if (what === "file" && L) { const c = H.find(a); if (c && H.forPerson(me, a)) deliverOutput(scHistory(c, { t: L.t, when: L.when, name: L.first, lang: L.lang, dir: L.dir ?? "ltr", me }), b as OutputKind); return false; }
  if (what === "solved") return H.solvedByAssist(a, st.now).ok;
  if (what === "notsolved") { if (!H.forPerson(me, a)) return false; const r = H.write(a, L ? L.t("sup_not_solved") : "Not solved", st.now, me); if (r.ok) st.open = r.id!; return r.ok; }      // the person's own words, as if typed: the same helper goes on
  if (what === "time") { const id = st.open; return timeChoiceAct(st.time, a, { choose: (at) => H.chooseTime(id, at, st.now).ok, back: () => H.giveBackTime(id, st.now).ok }); }
  if (what === "message") return H.messageMe(a, st.now).ok;
  if (what === "yes" || what === "no") return H.answerConsent(me, a, what === "yes", st.now).ok;
  if (what === "stop") return H.endConsent(me, a, st.now).ok;
  if (what === "offerwhy") { st.why = true; return true; }
  if (what === "offer" && st.offer) { const o = st.offer; H.answerOffer(me, o.kind, o.record, a === "yes"); st.offer = null; if (a === "yes") st.topic = "payments"; return true; }
  return false;
}
/** Typing and choosing on the page; "chosen" draws again. */
export function supportInput(H: LiveSupport, st: SupState, box: string, value: string, on = false): "typed" | "chosen" | "" {
  const [area, k, id = ""] = box.split(":"); if (area !== "sup") return "";
  if (k === "time") return timeChoiceInput(st.time, id, value) ? "chosen" : ""; if (k === "text") st.text = value; else if (k === "more") st.more = value; else if (k === "stops") st.stops = value as SupState["stops"]; else if (k === "issue") st.issue = value; else if (k === "shop") { st.shop = value; return "chosen"; } else if (k === "matewho") st.mate.who = value; else if (k === "mateas") st.mate.as = value as SuMate["as"];
  else if (k === "find") st.words = value; else if (k === "topic") { st.topic = value as SuTopic; st.issue = ""; st.same = ""; st.shop = ""; return "chosen"; } else if (k === "show") { st.show = value as SupState["show"]; return "chosen"; }
  else if (k === "need") { const now = st.needs ?? H.needsOf(st.who.account); st.needs = on ? [...now, id] : now.filter((x) => x !== id); return "chosen"; } else return "";
  return "typed";
}
