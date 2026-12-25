/** LynkSupport on screen (build section 6): the person's side, drawn only here from the working engine ts/src/supportlive.ts. One
 *  page: help offered first, ask for help with the promise shown before writing, the person's requests with one opened in place, and
 *  what support may see, with one tap to stop. The conversation itself is always the shared chat part (ts/src/chatview.ts). Text on a
 *  tinted box is the primary text colour. Words: the page's pack with the prefix sup_. Acts are sup:<what>:<id>; the chat's are ch:. */
import { SUPPORT_RULES } from "./support.generated.js";
import { suFastTopic, suPack, suPromise } from "./supportlive.js";
import type { LiveSupport, SuAsk, SuCase, SuConsent, SuTopic } from "./supportlive.js";
import { threadHtml } from "./chatview.js";
import type { ChatLook } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { supTeam, supportTalk } from "./supporttalk.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import { sfMine, sfOpen, sfState, sfStep } from "./supportfind.js";
import type { SrStops } from "./supportroute.js";

export interface SupLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; chat: ChatLook; reg: ChatRegister;
  /** A moment (whole minutes since 1970) as a day and time in the reader's own language and time zone. */
  when: (at: number) => string;
  /** A helper's first name. */
  first: (id: string) => string }
export interface SupState { who: Pick<SuAsk, "account" | "side" | "asks" | "service" | "level" | "lang" | "country">; now: number; topic: SuTopic; text: string; open: string; draft: string; warn: string[]; details: string; online: boolean; queued: number;
  offer: { kind: string; record: string } | null; why: boolean; missing: boolean; facts: Record<string, string | number | boolean>;
  /** How much it stops the person, an open ticket about the same thing, and the list's own search. */ stops: SrStops | ""; same: string; words: string; show: "all" | "open" | "solved"; /** The helper is writing at this moment. */ typing: boolean }

const supBtn = (L: SupLook, act: string, key: string, cls = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
const supP = (L: SupLook, text: string, cls = ""): string => `<p${cls ? ` class="${cls}"` : ""}>${L.esc(text)}</p>`;

/** Help offered first when a known problem touches the person: once, with why, and a real No. */
function supOffer(L: SupLook, st: SupState): string {
  if (!st.offer) return "";
  return `<section class="sup-card sup-tint" role="status"><h2>${L.esc(L.t("sup_offer"))}</h2>${st.why ? supP(L, L.t("sup_offer_reason")) : ""}
    <div class="sup-btns">${supBtn(L, "sup:offer:yes", "sup_offer_yes", "sup-primary")}${supBtn(L, "sup:offer:no", "sup_offer_no")}${st.why ? "" : supBtn(L, "sup:offerwhy", "sup_offer_why")}</div></section>`;
}
/** Ask for help: the topic, what happened, and when a person answers, before anything is written. */
function supAsk(L: SupLook, st: SupState): string {
  const o = sortedOptions(SUPPORT_RULES.topics.filter((x) => x !== "general").map((x) => ({ value: x as string, label: L.t(`sup_t_${x}`) })), L.lang).rest;
  const all = [...o, { value: "general", label: L.t("sup_t_general") }];      // "Something else" always closes the list
  const p = suPromise({ ...st.who, topic: st.topic }, st.now), fast = suFastTopic(st.topic), v = { when: L.when(p.due) };
  return `<section class="sup-card"><h2>${L.esc(L.t("sup_new"))}</h2>
    <label class="sup-field" for="supTopic"><span>${L.esc(L.t("sup_topic"))}</span><select id="supTopic" data-in="sup:topic">${all.map((x) => `<option value="${L.esc(x.value)}"${x.value === st.topic ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>
    ${st.topic === "safety" ? noticeHtml(L.t, { level: "warning", text: L.t("sup_danger") }) : st.topic === "access" ? noticeHtml(L.t, { level: "info", text: L.t("sup_access") }) : ""}
    <label class="sup-field" for="supStops"><span>${L.esc(L.t("sup_stops"))}</span><select id="supStops" data-in="sup:stops">${["", ...SUPPORT_RULES.routing.stops].map((x) => `<option value="${x}"${x === st.stops ? " selected" : ""}>${L.esc(L.t(x ? `sup_st_${x}` : "sup_st_none"))}</option>`).join("")}</select></label>
    <label class="sup-field" for="supText"><span>${L.esc(L.t("sup_text"))}</span><textarea id="supText" rows="3" data-in="sup:text" data-draft="support:new" placeholder="${L.esc(L.t("sup_text_hint"))}">${L.esc(st.text)}</textarea></label>
    ${st.missing ? noticeHtml(L.t, { level: "error", text: L.t("sup_text_missing"), fix: { label: L.t("sup_text"), focus: "supText" } }) : ""}
    ${st.same ? noticeHtml(L.t, { level: "info", text: L.t("sup_similar"), fix: { label: L.t("sup_add"), act: `sup:add:${st.same}` }, also: [{ label: L.t("sup_start"), act: "sup:startnew" }] }) : ""}
    ${supP(L, L.t(fast ? "sup_fast" : p.open ? "sup_promise_open" : "sup_promise_closed", v))}
    <div class="sup-btns">${supBtn(L, "sup:start", "sup_start", "sup-primary")}</div>${supP(L, L.t("sup_never"), "sup-note")}</section>`;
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
/** Where the request stands, in words. */
function supWhere(H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string {
  const out: string[] = [], inc = c.incident ? H.incidents.find((i) => i.id === c.incident) : undefined;
  if (inc) out.push(noticeHtml(L.t, { level: inc.step === "resolved" ? "success" : "info", text: L.t(`sup_i_${inc.step}`) }));
  if (c.step === "assistant" && c.messages.some((m) => m.from === "assist")) out.push(`<div class="sup-btns">${supBtn(L, `sup:solved:${c.id}`, "sup_solved")}</div>`);
  const place = H.place(c.id, st.now);
  if (place) out.push(supP(L, L.t("sup_place", { n: place.position })), supP(L, place.low === null ? L.t("sup_range_none") : L.t("sup_range", { low: place.low, high: place.high! })), `<div class="sup-btns">${supBtn(L, `sup:message:${c.id}`, "sup_message_me")}</div>`);
  else if (c.step === "waiting" && c.promise !== null && c.answered === null && !inc) out.push(supP(L, L.t("sup_will_message", { when: L.when(c.promise) })));
  if (c.plan.length && sfOpen(c)) out.push(`<section class="sup-plan"><h3>${L.esc(L.t("sup_plan"))}</h3><ol data-order="fixed" data-why="steps">${c.plan.map((s) => `<li><span dir="auto">${L.esc(s.text)}</span>${s.done !== null ? ` <strong>${L.esc(L.t("sup_plan_done"))}</strong>` : ""}</li>`).join("")}</ol></section>`);
  if (c.money) out.push(noticeHtml(L.t, { level: c.money === "confirmed" ? "success" : c.money === "refused" ? "warning" : "info", text: L.t(`sup_m_${c.money}`) }));
  if (c.step === "resolved" && c.asked !== null && st.now <= c.resolved! + SUPPORT_RULES.reopen.minutes) out.push(`<div class="sup-btns">${supBtn(L, `sup:notsolved:${c.id}`, "sup_not_solved")}</div>`);
  if (c.step === "resolved") out.push(supP(L, L.t("sup_reopen", { when: L.when(c.resolved! + SUPPORT_RULES.reopen.minutes) })));
  return out.length ? `<div class="sup-where">${out.join("")}</div>` : "";
}
const supReason = (c: SuCase): string => (c.fast ? "fast_lane" : c.written && c.helper === null ? "out_of_hours" : c.helper ? "handover" : "");
/** The opened request: where it stands, what a helper asks to see, then the conversation from the shared chat part. */
function supCase(H: LiveSupport, L: SupLook, st: SupState, c: SuCase): string {
  const seen = H.forPerson(st.who.account, c.id)!;
  const { msgs, live, lead } = supportTalk(H, { ...c, messages: seen.messages }, { name: L.first, now: st.now, me: st.who.account, team: (d) => supTeam(L.t, d), queued: st.online ? 0 : st.queued });
  const find = sfState(H, c, st.now, st.online, { name: L.first, team: (d) => supTeam(L.t, d), when: L.when });
  const identity = find ? { who: "support" as const, ...(live ? { name: L.first(live), supervisor: lead(live) } : {}), ...find } : live ? { who: "support" as const, name: L.first(live), supervisor: lead(live) } : seen.messages.some((m) => m.from === "assist") ? { who: "assistant" as const } : undefined;
  const asks = H.consents.filter((k) => k.case === c.id);
  const joined = st.typing && c.step === "assigned" && c.on !== null ? { sign: "typing", author: "support" } : undefined;
  return `<div class="sup-open">${supWhere(H, L, st, c)}${asks.filter((k) => k.state === "asked").map((k) => supConsent(L, st, k)).join("")}${asks.filter((k) => supOn(k, st.now)).map((k) => supActive(L, k)).join("")}
    ${threadHtml(L.reg, L.chat, { id: c.id, kind: "support", title: c.text, side: c.side, msgs, online: st.online, queued: st.queued, ...(joined ? { sign: joined } : {}), assistFirst: c.step === "assistant", ...(supReason(c) ? { reason: supReason(c) } : {}), draft: st.draft, draftHint: L.t("sup_reply_hint"), warning: st.warn, ...(st.details ? { details: st.details } : {}), readerShowsSeen: true, act: "ch", ...(identity ? { identity } : {}) })}${c.audit.some((a) => a.what === "wrong_said") && sfOpen(c) ? `<div class="sup-where">${supP(L, L.t("sup_wrong_ok"))}</div>` : sfOpen(c) && c.asked !== null && !c.fast ? `<div class="sup-where"><div class="sup-btns">${supBtn(L, `sup:wrong:${c.id}`, "sup_wrong")}</div></div>` : ""}</div>`;
}
/** The person's requests, newest first, one opened in place. */
function supCases(H: LiveSupport, L: SupLook, st: SupState): string {
  const every = sfMine(H, st.who.account), mine = sfMine(H, st.who.account, st.show, st.words).filter((c, i, l) => l.indexOf(c) === i), many = every.length > 3;
  if (st.open && !mine.some((c) => c.id === st.open)) { const o = every.find((c) => c.id === st.open); if (o) mine.unshift(o); }
  const rows = mine.map((c) => { const open = st.open === c.id;
    return `<li class="sup-row"><button type="button" class="sup-q" data-act="sup:open:${L.esc(c.id)}" aria-expanded="${open}"><span class="sup-title">${L.esc(c.text)}</span><span class="sup-step">${L.esc(L.t(sfStep(c)))}</span><span class="sup-ref" data-names="off">${L.esc(L.t("sud_no", { id: c.ref }))}</span></button>${open ? supCase(H, L, st, c) : ""}</li>`; }).join("");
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
  return `${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sup_offline") })}${supOffer(L, st)}${st.open ? cases + ask : ask + cases}${supSeen(H, L, st)}`;
}

/** The page's own acts (the chat's acts stay with the host). Returns true when the page should be drawn again. */
export function supportAct(H: LiveSupport, st: SupState, act: string): boolean {
  const [, what = "", a = ""] = act.split(":"), me = st.who.account;
  if (what === "start" || what === "startnew") {
    st.missing = st.text.trim() === ""; if (st.missing) return true;
    const kin = what === "start" && !suFastTopic(st.topic) ? sfMine(H, me, "open").find((c) => c.topic === st.topic && st.topic !== "general") : undefined; if (kin) { st.same = kin.id; return true; }
    const r = H.open({ ...st.who, topic: st.topic, text: st.text, at: st.now, ...(st.stops ? { stops: st.stops } : {}) }); st.same = ""; st.stops = ""; if (r.ok) { st.open = r.id!; st.text = ""; st.topic = "general"; if (!st.online) st.queued = 1; } return true;
  }
  if (what === "open") { st.open = st.open === a ? "" : a; st.draft = ""; st.warn = []; st.details = ""; return true; }
  if (what === "new") { st.open = ""; st.draft = ""; st.warn = []; st.details = ""; return true; }
  if (what === "add") { const r = H.write(a, st.text, st.now); if (r.ok) { st.open = r.id!; st.text = ""; st.same = ""; } return true; }
  if (what === "wrong") return H.wrongTeam(me, a, st.now).ok;
  if (what === "person") return H.person(a, st.now).ok;
  if (what === "solved") return H.solvedByAssist(a, st.now).ok;
  if (what === "message") return H.messageMe(a, st.now).ok;
  if (what === "yes" || what === "no") return H.answerConsent(me, a, what === "yes", st.now).ok;
  if (what === "stop") return H.endConsent(me, a, st.now).ok;
  if (what === "offerwhy") { st.why = true; return true; }
  if (what === "offer" && st.offer) { const o = st.offer; H.answerOffer(me, o.kind, o.record, a === "yes"); st.offer = null; if (a === "yes") st.topic = "payments"; return true; }
  return false;
}
