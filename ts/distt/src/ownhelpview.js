/** A business's own help desk on screen (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md section 2): the tickets
 *  its helpers work on, what the owner and the leads set up (people, teams, opening hours, kinds of question, ready answers, help
 *  articles, automatic work) and the report. Drawn only here, from the working engine ts/src/ownhelp.ts; the conversation is the shared
 *  chat part and always names the business, never LynkSupport. Words: prefix ohv_, with the desk's sud_ and sul_ words where they say
 *  the same. Acts are ohv:<what>:<id>. */
import { ohDate, ohSeen, ohStrict } from "./ownhelp.js";
import { ATTACHMENTS } from "./attachments.generated.js";
import { attachLimitMb, judgeFile } from "./attachments.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { spHas, spLimit } from "./supportplan.js";
import { supMarkHtml } from "./supportmark.js";
import { alertTagHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { threadHtml } from "./chatview.js";
import { sortedOptions } from "./menuorder.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
export const newOhvState = (D, me, now) => ({ D, me, now, online: true, open: "", draft: "", read: 0, warn: [], details: "", note: "", tool: "", allBy: {}, byLand: false, cols: false, tie: [], all: "", sure: false, reply: {}, learn: "", edit: "", gone: "", sel: [], brands: [], view: "", find: { step: "open" }, viewId: "", viewName: "", viewTeam: false, viewShow: [], rows: 20, files: new Map(), to: "", why: "", part: "people", f: {}, days: [1, 2, 3, 4, 5, 6], adding: false, rep: "", repEdit: false, split: "kind", figs: ["tickets", "in_time"], every: "", rcpt: [], rights: [], rules: null, whyOpen: "", only: null, trying: false, trial: null, tab: "", show: false, last: 7, msg: null });
const ohvBtn = (L, act, key, cls = "", more = "") => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
const ohvPick = (L, id, box, label, now, list, first = true) => `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="ohv:${box}">${(first ? [{ value: "", label: L.t("sud_pick") }, ...list] : list).map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;
const ohvBox = (L, id, box, label, value, hint, long = false) => `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}</span>${long ? `<textarea class="sow-long" id="${id}" rows="2" data-in="ohv:${box}" data-draft="support:own:${box}" placeholder="${L.esc(hint)}">${L.esc(value)}</textarea>` : `<input id="${id}" data-in="ohv:${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off">`}</label>`;
const ohvSorted = (L, list) => sortedOptions([...list], L.lang).rest;
const ohvTeams = (L, D, but = "") => ohvSorted(L, D.teams.filter((t) => t.id !== but).map((t) => ({ value: t.id, label: t.name })));
const ohvName = (D, id) => D.person(id)?.name ?? ohvFirm(D.partners.find((p) => p.id === id)) ?? D.left.get(id) ?? "";
const ohvFirm = (p) => (p ? `${p.name} · ${p.firm}` : undefined);
// ---- the tickets -------------------------------------------------------------------------------------------------------------
const ohvOpen = (t) => t.step === "waiting" || t.step === "with_helper" || t.step === "for_customer";
function ohvMark(L, D, t, now) {
    const what = t.answered === null ? "answer" : "solve", k = D.clock(t.id, now, what);
    return `${supMarkHtml(L.t, L.esc, k.state, !ohvOpen(t))}${t.urgent && ohvOpen(t) ? ` ${alertTagHtml(L.t, "urgent")}` : ""}${k.due !== null ? ` <span>${L.esc(L.t("sud_due", { time: L.when(k.due) }))}</span>` : ""}`;
}
function ohvList(L, st) {
    const D = st.D, mine = D.tickets.filter((t) => t.helper === st.me && ohvOpen(t)).sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.promise - b.promise), me = D.person(st.me), line = D.teams.filter((m) => me.teams.includes(m.id) || D.may(st.me, "review")).flatMap((m) => D.line(m.id, st.now)).filter((t) => D.sees(st.me, t.id)), done = D.tickets.filter((t) => !ohvOpen(t) && D.sees(st.me, t.id)).slice(-5).reverse();
    const row = (t, more = "") => { const why = D.needsWhy(st.me, t.id, st.now), kind = D.kinds.find((k) => k.id === t.kind)?.name ?? L.t("sud_t_general"); return `<li class="sup-row"><button type="button" class="sup-q" data-act="ohv:open:${L.esc(t.id)}"><span class="sup-title" dir="auto">${L.esc(why ? kind : t.text)}</span><span dir="auto">${L.esc(why ? t.ref : t.name)}</span>${more ? `<span dir="auto">${L.esc(more)}</span>` : ""}<span class="ohv-marks">${ohvMark(L, D, t, st.now)}</span></button></li>`; };
    const part = (key, none, list, more = "") => `<section class="sup-sec"><h2>${L.esc(L.t(key))} ${L.esc(L.num(list.length))}</h2>${list.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${list.map((x) => row(x)).join("")}</ul>` : `<p>${L.esc(L.t(none))}</p>`}${more}</section>`;
    const here = `<div class="sup-btns" role="group" aria-label="${L.esc(me.name)}">${ohvBtn(L, "ohv:here:1", "sul_on", "", ` aria-pressed="${me.online}"`)}${ohvBtn(L, "ohv:here:0", "sul_off", "", ` aria-pressed="${!me.online}"`)}</div>`;
    const asked = D.askedOf(st.me), read = D.toReview(st.me), learn = D.toLearn(st.me).map((id) => D.find(id)), bar = D.tickets.length ? ohwBar(L, st) : "";
    if (st.view === "board")
        return `${here}${bar}<section class="sup-sec"><h2>${L.esc(L.t("ohw_board"))}</h2>${ohwColumns(L, st, {}, (t) => row(t, t.helper ? ohvName(D, t.helper) : ""))}</section>`;
    if (st.view)
        return `${here}${bar}${ohwList(L, st, row)}`;
    return `${here}${bar}${learn.length ? part("ohw_lead", "sud_none", learn) : ""}${asked.length ? part("ohv_asked", "sud_none", [...new Set(asked.map((x) => x.ticket))]) : ""}${part("sud_yours", "sud_none", mine)}${part("sud_waiting", "sud_none_waiting", line, line.length ? `<div class="sup-btns">${ohvBtn(L, "ohv:next", "ohv_next", "sup-primary")}</div>` : "")}${done.length ? part("sup_s_resolved", "sud_none", done) : ""}${read.length ? part("sud_review", "sud_none", read.slice(0, 10)) : ""}`;
}
// ---- finding tickets, and views that are kept ----------------------------------------------------------------------------------
const OHW_STEPS = { open: "ohw_open", waiting: "sud_waiting", with_helper: "sup_s_with", for_customer: "ohw_customer", solved: "sup_s_resolved" };
const ohwCountry = (L, x) => new Intl.DisplayNames([L.lang], { type: "region", fallback: "code" }).of(x) ?? x;
const OHW_SHOW = { team: "ohv_team", helper: "ohv_helper", kind: "ohw_kind", way: "ohr_way", lang: "sud_lang", brand: "ohv_brand" };
/** One thing about a ticket, in the reader's words, for the rows of a view. */
function ohwSay(L, st, t, k) {
    const D = st.D;
    return k === "team" ? D.teams.find((m) => m.id === t.team)?.name ?? "" : k === "helper" ? (t.helper ? ohvName(D, t.helper) : "") : k === "kind" ? D.kinds.find((x) => x.id === t.kind)?.name ?? "" : k === "way" ? L.t(OHR_WAY[t.way] ?? "ohr_w_chat") : k === "lang" ? ohrLang(L, t.lang.split("-")[0]) : st.brands.find((b) => b.id === t.brand)?.name ?? "";
}
function ohwBar(L, st) {
    const D = st.D, way = (id, label) => `<button type="button" class="ohv-day" data-act="ohv:view:${L.esc(id)}" aria-pressed="${st.view === id}" dir="auto">${L.esc(label)}</button>`, all = sortedOptions(D.viewsOf(st.me).map((v) => ({ value: v.id, label: v.name })), L.lang).rest;
    return `<div class="ohv-days ohr-wide" role="group" aria-label="${L.esc(L.t("ohw_saved"))}">${way("", L.t("ohw_all"))}${all.map((v) => way(v.value, v.label)).join("")}${way("find", L.t("ohw_search"))}${spHas(D.tier, "board_columns") ? way("board", L.t("ohw_board")) : ""}</div>`;
}
function ohwForm(L, st) {
    const D = st.D, { t: w, esc } = L, F = st.find, any = (id, label, now, list) => ohvPick(L, `ohw_${id}`, `find_${id}`, label, now ?? "", [{ value: "", label: w("ohw_all") }, ...list], false), uniq = (xs) => [...new Set(xs.filter(Boolean))], tick = (k, label) => ohrToggle(L, `ohv:findtick:${k}`, w(label), F[k] === true);
    const langs = uniq(D.tickets.map((x) => x.lang.split("-")[0])), lands = uniq(D.tickets.map((x) => x.country ?? "")), save = spHas(D.tier, "saved_views"), forAll = spHas(D.tier, "team_views") && D.may(st.me, "set_up");
    return `<section class="sup-card"><h2>${esc(w("ohw_search"))}</h2>${any("step", "ohw_step", F.step, Object.entries(OHW_STEPS).map(([value, k]) => ({ value, label: w(k) })))}${D.teams.length > 1 ? any("team", "ohv_team", F.team, ohvTeams(L, D)) : ""}${D.people.length > 1 ? any("helper", "ohv_helper", F.helper, [{ value: "me", label: w("sud_yours") }, ...ohvSorted(L, D.people.filter((p) => p.id !== st.me).map((p) => ({ value: p.id, label: p.name })))]) : ""}${D.kinds.length ? any("kind", "ohw_kind", F.kind, ohvSorted(L, D.kinds.map((k) => ({ value: k.id, label: k.name })))) : ""}${langs.length > 1 ? any("lang", "sud_lang", F.lang, ohvSorted(L, langs.map((x) => ({ value: x, label: ohrLang(L, x) })))) : ""}${lands.length ? any("country", "oht_country", F.country, ohvSorted(L, lands.map((x) => ({ value: x, label: ohwCountry(L, x) })))) : ""}${st.brands.length > 1 ? any("brand", "ohv_brand", F.brand, ohvSorted(L, st.brands.map((b) => ({ value: b.id, label: b.name })))) : ""}
    <div class="ohv-days ohr-wide">${tick("late", "ohw_late")}${tick("urgent", "ohw_urgent")}</div>
    ${save ? `${ohvBox(L, "ohwName", "viewname", "ohv_name", st.viewName, w("ohw_late"))}${forAll ? `<div class="ohv-days ohr-wide">${ohrToggle(L, "ohv:viewteam", w("ohw_team"), st.viewTeam)}</div><fieldset class="sow-set"><legend>${esc(w("ohw_show"))}</legend><div class="ohv-days ohr-wide">${SUPPORT_PLANS.desk.views.shows.filter((k) => k !== "brand" || st.brands.length > 1).map((k) => ohrToggle(L, `ohv:viewshow:${k}`, w(OHW_SHOW[k]), st.viewShow.includes(k))).join("")}</div></fieldset>` : ""}<div class="sup-btns">${ohvBtn(L, "ohv:viewsave", "ohw_save", "sup-primary")}</div>` : `<p><span class="sow-from">${esc(w("sow_from", { plan: w("pv_plus") }))}</span> ${esc(w("ohw_save"))}</p>`}</section>`;
}
/** The tickets as columns, one for each step; the step is never moved by hand here, only by the work on the ticket itself. */
function ohwColumns(L, st, find, row) {
    return `<div class="ohw-board">${["waiting", "with_helper", "for_customer", "solved"].filter((s) => !find.step || find.step === s || (find.step === "open" && s !== "solved")).map((step) => {
        const ids = st.D.matches(st.me, { ...find, step }, st.now), most = step === "solved" ? 5 : 10;
        return `<section class="ohw-col" aria-label="${L.esc(L.t(OHW_STEPS[step]))}"><h3>${L.esc(L.t(OHW_STEPS[step]))} ${L.esc(L.num(ids.length))}</h3>${ids.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${ids.slice(0, most).map((id) => row(st.D.find(id))).join("")}</ul>` : `<p>${L.esc(L.t("sud_none"))}</p>`}${ids.length > most ? `<div class="sup-btns">${ohvBtn(L, `ohv:column:${step}`, "ohw_more", "", ` aria-label="${L.esc(L.t("ohw_more"))}: ${L.esc(L.t(OHW_STEPS[step]))}"`)}</div>` : ""}</section>`;
    }).join("")}</div>`;
}
/** The tickets that fit, with the way to change or remove a kept view. */
function ohwList(L, st, row) {
    const D = st.D, { t: w, esc } = L, v = D.viewsOf(st.me).find((x) => x.id === st.view), ids = D.matches(st.me, v?.find ?? st.find, st.now), show = v?.show ?? [], mine = !!v && (!v.team || D.may(st.me, "set_up"));
    const board = spHas(D.tier, "board_columns"), about = (t) => show.map((k) => ohwSay(L, st, t, k)).filter(Boolean).join(" · ");
    return `${v ? "" : ohwForm(L, st)}<section class="sup-sec"><h2>${v ? `<bdi>${esc(v.name)}</bdi>` : esc(w("ohw_tickets"))} ${esc(L.num(ids.length))}</h2>${board && ids.length ? `<div class="ohv-days ohr-wide">${ohrToggle(L, "ohv:cols", w("ohw_board"), st.cols)}</div>` : ""}${board && st.cols && ids.length ? ohwColumns(L, st, v?.find ?? st.find, (t) => row(t, about(t))) : ids.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${ids.slice(0, st.rows).map((id) => D.find(id)).map((t) => row(t, about(t))).join("")}</ul>` : `<p>${esc(w("ohw_none"))}</p>`}${ids.length > st.rows && !(board && st.cols) ? `<div class="sup-btns">${ohvBtn(L, "ohv:rows", "ohw_more")}</div>` : ""}${mine ? st.gone === v.id ? `${noticeHtml(w, { level: "warning", text: w("ohv_sure", { name: v.name }), fix: { label: w("olv_remove"), act: `ohv:viewremove:${v.id}` } })}<div class="sup-btns">${ohvBtn(L, "ohv:cancel", "sul_stay")}</div>` : `<div class="sup-btns">${ohvBtn(L, `ohv:viewedit:${v.id}`, "ohv_change")}${ohvBtn(L, `ohv:gone:${v.id}`, "olv_remove")}</div>` : ""}</section>`;
}
const ohvFileSays = { checking: "ohv_f_waits", held: "ohv_f_held", refused: "ohv_f_refused", warned: "ohv_f_warn" };
/** Who sent a file always sees its name; the other side only after the check. */
const ohvMayOpen = (st, m) => m.who === st.me || ohSeen(m.file);
const ohvSize = (L, n) => new Intl.NumberFormat(L.lang, { style: "unit", unit: n < 1_000_000 ? "kilobyte" : "megabyte", unitDisplay: "short", maximumFractionDigits: 1 }).format(n < 1_000_000 ? Math.max(1, Math.round(n / 1000)) : n / 1_000_000);
/** The files of a ticket. A held one waits for a lead who did not send it. */
function ohvFiles(L, st, t, mine) {
    const { t: w, esc } = L, all = t.messages.filter((m) => m.file), lead = st.D.may(st.me, "review");
    const row = (m) => {
        const f = m.file, may = ohvMayOpen(st, m), decide = f.state === "held" && lead && m.who !== st.me, says = ohvFileSays[f.state], who = m.from === "customer" ? t.name : ohvName(st.D, m.who);
        return `<li class="sup-row sup-k">${m.who === st.me && f.state === "checking" ? uploadHtml(f.name, st.online ? 100 : 0, st.online ? "sent" : "queued", w) : `<span class="sup-title" dir="auto">${may || decide ? esc(f.name) : esc(who)}</span>`}<span>${may || decide ? `<bdi>${esc(who)}</bdi> · ` : ""}${esc(ohvSize(L, f.size))}</span>${says ? `<span>${esc(w(says))}</span>` : ""}<div class="sup-btns">${(may && ohSeen(f)) || decide ? ohvBtn(L, `ohv:openfile:${f.id}`, "ohv_open") : ""}${decide ? `${ohvBtn(L, `ohv:letfile:${f.id}`, "ohv_f_let")}${ohvBtn(L, `ohv:refusefile:${f.id}`, "ohv_refuse")}` : ""}</div></li>`;
    };
    return !mine && !all.length ? "" : `<section class="sup-card"><h2>${esc(w("ohv_f_files"))}${all.length ? ` ${esc(L.num(all.length))}` : ""}</h2>${all.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${all.map(row).join("")}</ul>` : ""}${mine ? `<div class="sup-btns">${ohvBtn(L, "ohv:pickfile", "ohv_f_add")}</div><input type="file" id="ohvFile" class="ohv-file" data-in="ohv:file" tabindex="-1" aria-hidden="true">` : ""}</section>`;
}
/** The conversation, with each arrival as a line: a helper of the business by display name, never LynkSupport. */
function ohvTalk(L, st, t) {
    const out = [];
    let who = "";
    t.messages.forEach((m, i) => {
        if (m.from === "note")
            return;
        if (m.from === "helper" && m.who !== who) {
            who = m.who;
            out.push({ id: `${t.id}-j${i}`, author: "system", out: false, text: "", at: m.at, state: "accepted", line: { kind: "business_joined", values: { name: ohvName(st.D, m.who) } } });
        }
        out.push({ id: `${t.id}-${i}`, author: m.from === "customer" ? "customer" : m.from === "assistant" ? "assistant" : "business", out: m.who === st.me, text: m.file ? (ohvMayOpen(st, m) ? m.file.name : L.t(ohvFileSays[m.file.state] ?? "ohv_f_waits")) : m.text, at: m.at, state: "accepted", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: ohvName(st.D, m.who), business: ((b) => b?.team || (st.brands.length > 1 ? b?.name : "") || L.business)(st.brands.find((b) => b.id === t.brand)) } } : {}) });
    });
    return out;
}
/** Who may be asked while the ticket stays: other teams, and from Pro one colleague, first those who know this kind of question. */
function ohvAsked(L, D, t, me) { return [...ohvTeams(L, D, t.team), ...(spHas(D.tier, "ask_an_expert") ? D.experts(me, t.id).slice(0, 50).map((id) => ({ value: `person:${id}`, label: ohvName(D, id) })) : [])]; }
/** Every language, and with countries every language in a country, of the customers behind one problem. */
const ohvPlaceKeys = (st, open, mine) => [...new Set(open.flatMap((x) => { const l = x.lang.split("-")[0]; return [...(l === mine ? [] : [l]), ...(st.byLand && x.country ? [`${l}@${x.country}`] : [])]; }))].sort();
const ohvPlaces = (st) => (spHas(st.D.tier, "tell_by_place") ? Object.fromEntries(Object.entries(st.allBy).filter(([k, v]) => v.trim() && (st.byLand || !k.includes("@")))) : {});
/** The answer to many in the customers' own languages and countries (Max); one left empty gets the answer above. */
function ohvByPlace(L, st, open) {
    if (!spHas(st.D.tier, "tell_by_place"))
        return "";
    const keys = ohvPlaceKeys(st, open, L.lang.split("-")[0]), lands = open.some((x) => x.country);
    if (!keys.length && !lands)
        return "";
    return `<fieldset class="sow-set ohv-by"><legend>${L.esc(L.t("ohv_by_lang"))}</legend>${lands ? `<div class="ohv-days ohr-wide">${ohrToggle(L, "ohv:land", L.t("oht_country"), st.byLand)}</div>` : ""}${keys.map((k, i) => { const [l = "", c = ""] = k.split("@"); return `<label class="sup-field" for="ohvBy${i}"><span>${L.esc([ohrLang(L, l), c ? ohwCountry(L, c) : ""].filter(Boolean).join(" · "))}</span><textarea class="sow-long" id="ohvBy${i}" rows="2" dir="auto" data-in="ohv:by_${L.esc(k)}" data-draft="support:own:by_${L.esc(k)}" placeholder="${L.esc(st.all.trim() || L.t("sud_hint_answer"))}">${L.esc(st.allBy[k] ?? "")}</textarea></label>`; }).join("")}</fieldset>`;
}
function ohvTicket(L, st, t) {
    const D = st.D, { t: w, esc } = L, mine = t.helper === st.me && ohvOpen(t), kind = D.kinds.find((k) => k.id === t.kind)?.name ?? "", team = D.teams.find((m) => m.id === t.team)?.name ?? "", notes = t.messages.filter((m) => m.from === "note"), ready = D.ready.filter((a) => a.approved), others = D.tickets.filter((x) => x.id !== t.id && !x.main && x.step !== "solved" && x.step !== "closed" && D.sees(st.me, x.id) && !D.tickets.some((y) => y.main === x.id)).slice(-20), apart = (x) => !x.notFor?.includes(st.me), all = t.main ? [] : D.tickets.filter((x) => x.main === t.id && apart(x)), main = [t.main ? D.find(t.main) : undefined].find((x) => x && apart(x));
    const tools = !mine ? "" : `<section class="sup-card">${t.word ? `<p><strong>${esc(w("sud_word_on", { time: L.when(t.word.until) }))}</strong></p>` : ""}${ready.length ? ohvPick(L, "ohvReady", "useready", "sow_l_ready_answers", "", ohvSorted(L, ready.map((a) => ({ value: a.id, label: a.title })))) : ""}
    <div class="sup-btns">${ohvBtn(L, "ohv:wait", "sud_wait", "", t.answered === null || t.step !== "with_helper" ? ` disabled data-why="${esc(w("sud_answer_first"))}"` : "")}${t.word || t.step !== "with_helper" ? "" : ohvBtn(L, "ohv:word", "sud_word")}${ohvBtn(L, "ohv:solve", "sud_solve", "sup-primary", t.answered === null ? ` disabled data-why="${esc(w("sud_answer_first"))}"` : "")}${t.kept ? "" : ohvBtn(L, "ohv:tool:pass", t.passed ? "sud_lead" : "sul_pass", "", ` aria-expanded="${st.tool === "pass"}"`)}${spHas(D.tier, "side_tasks") && ohvAsked(L, D, t, st.me).length ? ohvBtn(L, "ohv:tool:ask", D.teams.length > 1 ? "sud_side" : "ohw_expert", "", ` aria-expanded="${st.tool === "ask"}"`) : ""}${spHas(D.tier, "linked_tickets") && !t.main && others.length ? ohvBtn(L, "ohv:tool:tie", "ohv_tie", "", ` aria-expanded="${st.tool === "tie"}"`) : ""}${spHas(D.tier, "linked_tickets") ? ohvBtn(L, "ohv:tool:split", "oha_split", "", ` aria-expanded="${st.tool === "split"}"`) : ""}</div>
    ${st.tool === "" ? "" : st.tool === "split" ? `<p>${esc(w("oha_split_rule"))}</p>${ohvBox(L, "ohvWhy", "why", "oha_split_box", st.why, w("sup_is_delivery_late"))}<div class="sup-btns">${ohvBtn(L, "ohv:split", "oha_split", "sup-primary")}</div>` : st.tool === "tie" ? `<p>${esc(w("ohv_tie_rule"))}</p><div class="ohv-tie" role="group" aria-label="${esc(w("ohv_tie"))}">${others.map((x) => `<button type="button" class="ohv-day" data-act="ohv:choose:${esc(x.id)}" aria-pressed="${st.tie.includes(x.id)}"><strong dir="auto">${esc(x.name)}</strong> <span dir="auto">${esc(x.text)}</span></button>`).join("")}</div><div class="sup-btns">${ohvBtn(L, "ohv:tie", "sow_save", "sup-primary", st.tie.length ? "" : ` disabled data-why="${esc(w("sud_pick"))}"`)}</div>` : `${st.tool === "pass" && t.passed ? "" : ohvPick(L, "ohvTo", "to", "sul_to", st.to, st.tool === "ask" ? ohvAsked(L, D, t, st.me) : ohvTeams(L, D, t.team))}${ohvBox(L, "ohvWhy", "why", st.tool === "pass" ? "sul_reason" : "sud_side_text", st.why, w(st.tool === "pass" ? "sul_note_hint" : "sud_side_hint"))}${st.tool === "ask" && D.partners.some((p) => `person:${p.id}` === st.to) ? `<p>${esc(w("oho_rule"))}</p><div class="ohv-days ohr-wide">${ohrToggle(L, "ohv:letread", w("oho_show"), st.show)}</div>` : ""}<div class="sup-btns">${ohvBtn(L, `ohv:${st.tool}`, st.tool === "ask" ? (st.to.startsWith("person:") ? "ohw_expert" : "sud_side") : t.passed ? "sud_lead" : "sul_pass", "sup-primary")}</div>`}</section>`;
    const asks = t.asks.length ? `<section class="sup-card"><h2>${esc(w(t.asks.every((a) => a.person) ? "ohw_expert" : "sud_side"))}</h2>${t.asks.map((a) => `<p><strong dir="auto">${esc(a.person ? ohvName(D, a.person) : D.teams.find((m) => m.id === a.team)?.name ?? "")}</strong> <span dir="auto">${esc(a.text)}</span></p>${a.answer ? `<p dir="auto">${esc(a.answer)}</p>` : a.by !== st.me && (D.person(st.me).teams.includes(a.team) || a.person === st.me || D.may(st.me, "review")) ? `${ohvBox(L, `ohvReply_${a.id}`, `reply_${a.id}`, "sud_pr_answer", st.reply[a.id] ?? "", w("sud_hint_answer"), true)}<div class="sup-btns">${ohvBtn(L, `ohv:reply:${a.id}`, "ohv_send_answer", "sup-primary")}</div>` : ""}`).join("")}</section>` : "";
    const openAll = [t, ...all].filter(ohvOpen), row = (x, more) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(x.name)}</span><span dir="auto">${esc(x.text)}</span><div class="sup-btns">${more}${ohvOpen(x) ? ohvBtn(L, `ohv:untie:${x.id}`, "olv_remove") : ""}</div></li>`;
    const ties = main ? `<section class="sup-card"><h2>${esc(w("sud_linkeds"))}</h2><ul class="sup-list" data-order="fixed" data-why="numbered"><li class="sup-row"><button type="button" class="sup-q" data-act="ohv:open:${esc(main.id)}"><span class="sup-title" dir="auto">${esc(main.name)}</span><span dir="auto">${esc(main.text)}</span></button></li></ul>${ohvOpen(t) ? `<div class="sup-btns">${ohvBtn(L, `ohv:untie:${t.id}`, "olv_remove")}</div>` : ""}</section>`
        : all.length ? `<section class="sup-card"><h2>${esc(w("sud_linkeds"))} ${esc(L.num(all.length))}</h2><ul class="sup-list" data-order="fixed" data-why="time_size">${all.map((x) => row(x, "")).join("")}</ul>${openAll.length > 1 && (mine || D.may(st.me, "review")) ? `${ohvBox(L, "ohvAll", "all", "ohv_all", st.all, w("sud_hint_answer"), true)}${ohvByPlace(L, st, openAll)}${st.sure ? noticeHtml(w, { level: "warning", text: w("ohv_all_ask", { n: L.num(openAll.length) }), fix: { label: w("ohv_send_answer"), act: "ohv:all:yes" } }) : ""}<div class="sup-btns">${st.sure ? ohvBtn(L, "ohv:notall", "sul_stay") : ohvBtn(L, "ohv:all", "ohv_all", "sup-primary")}</div>` : ""}</section>` : "";
    const kin = D.tickets.filter((x) => x.id !== t.id && (x.split === t.id || x.id === t.split || (t.split !== undefined && x.split === t.split)) && D.sees(st.me, x.id)), split = kin.length ? `<section class="sup-card"><h2>${esc(w("oha_split_box"))}</h2><ul class="sup-list" data-order="fixed" data-why="numbered">${kin.map((x) => `<li class="sup-row"><button type="button" class="sup-q" data-act="ohv:open:${esc(x.id)}"><span class="sup-ref"><bdi>${esc(x.ref)}</bdi></span><span dir="auto">${esc(x.text)}</span></button></li>`).join("")}</ul></section>` : "";
    const others2 = D.may(st.me, "review") && ohvOpen(t) ? ohvSorted(L, D.people.filter((p) => p.id !== st.me && p.id !== t.customer && p.role !== "owner").map((p) => ({ value: p.id, label: p.name }))) : [];
    const from = others2.length ? `<section class="sup-card"><h2>${esc(w("oha_from"))}</h2><p>${esc(w("oha_rule"))}</p><div class="ohv-days ohr-wide" role="group" aria-label="${esc(w("oha_from"))}">${others2.map((o) => `<button type="button" class="ohv-day" data-act="ohv:apart:${esc(o.value)}" aria-pressed="${t.notFor?.includes(o.value) === true}" dir="auto">${esc(o.label)}</button>`).join("")}</div></section>` : "";
    const read = D.toReview(st.me).includes(t) ? `<section class="sup-card"><h2>${esc(w("sud_review"))}</h2>${ohvBox(L, "ohvRead", "readwhy", "sud_review_why", st.learn, w("sud_review_hint"), true)}<div class="sup-btns">${ohvBtn(L, "ohv:review:good", "sud_good")}${ohvBtn(L, "ohv:review:better", "sud_better")}</div></section>` : t.review && (t.helper === st.me || D.may(st.me, "review")) ? `<section class="sup-card"><h2>${esc(w(t.review.good ? "sud_good" : "sud_better"))}</h2><p dir="auto"><strong>${esc(ohvName(D, t.review.by))}</strong> ${esc(t.review.text)}</p>${D.toLearn(st.me).includes(t.id) ? `<div class="sup-btns">${ohvBtn(L, `ohv:learned:${t.id}`, "ohl_read", "sup-primary")}</div>` : ""}</section>` : "", brand = st.brands.length > 1 ? st.brands.find((b) => b.id === t.brand)?.name ?? "" : "";
    return `<div class="sup-btns">${ohvBtn(L, "ohv:back", "back")}</div><section class="sup-card"><h2 dir="auto">${esc(t.name)}${kind ? ` · ${esc(kind)}` : ""}</h2><p class="sup-ref" data-names="off">${esc(t.ref)}</p><p class="ohv-marks">${ohvMark(L, D, t, st.now)}</p><p dir="auto">${esc(team)}${t.helper ? ` · ${esc(ohvName(D, t.helper))}` : ""}${brand ? ` · ${esc(brand)}` : ""}</p>${t.stars !== null ? `<p>${esc(w("ohv_rated", { n: L.num(t.stars) }))}</p>` : ""}</section>
    <section class="sup-card ohv-talk${mine ? "" : " ohv-read"}">${threadHtml(L.reg, L.chat, { id: t.id, kind: "customer_business", title: t.name, side: "internal", msgs: ohvTalk(L, st, t), online: st.online, teamView: true, draft: st.draft, draftHint: w("sud_hint_answer"), warning: st.warn, readerShowsSeen: true, act: "ch", ...(st.details ? { details: st.details } : {}) })}${mine ? "" : `<p>${esc(w(t.step === "waiting" ? "sud_waiting" : ohvOpen(t) ? "sup_s_with" : "sup_s_resolved"))}</p>`}</section>${ohvFiles(L, st, t, mine)}${tools}${ties}${split}${asks}${read}
    <section class="sup-card"><h2>${esc(w("sud_note"))}</h2>${notes.map((m) => `<p dir="auto"><strong>${esc(m.who === "page" ? t.name : ohvName(D, m.who))}</strong> ${esc(m.text)}</p>`).join("")}${ohvBox(L, "ohvNote", "note", "sud_note_only", st.note, w("sud_note_hint"))}<div class="sup-btns">${ohvBtn(L, "ohv:note", "sud_add_note")}</div></section>${from}`;
}
// ---- setting up --------------------------------------------------------------------------------------------------------------
const OHV_PARTS = { people: { label: "sow_l_helpers", limit: "helpers" }, teams: { label: "sow_l_teams", limit: "teams" }, hours: { label: "ohv_hours", limit: "calendars" }, kinds: { label: "ohv_kinds" }, ready: { label: "sow_l_ready_answers", limit: "ready_answers" }, articles: { label: "sow_l_articles", limit: "articles" }, rules: { label: "ohv_rules", limit: "rules" }, roles: { label: "ohx_roles" }, signin: { label: "ohx_sign_in" }, partners: { label: "oho_title" }, strict: { label: "ohx_strict" }, times: { label: "oht_title" } };
const OHV_ROLE = { owner: "ohv_owner", lead: "ohv_lead", helper: "ohv_helper" };
const OHX_RIGHT = { answer: "ohx_answer", set_up: "ohv_setup", review: "sud_review", reports: "ohv_report", take_data: "ohv_take" };
const OHV_WHEN = { opened: "ohv_w_opened", late: "ohv_w_late", solved: "ohv_w_solved" };
const OHV_THEN = { team: "ohv_t_team", urgent: "ohv_t_urgent", ready_answer: "ohv_t_ready", tell_lead: "ohv_t_lead" };
const OHV_TIMES = [30, 60, 120, 240, 480, 960, 1440, 2880, 4320];
const ohvTime = (L, min) => new Intl.NumberFormat(L.lang, min < 60 ? { style: "unit", unit: "minute", unitDisplay: "long" } : { style: "unit", unit: "hour", unitDisplay: "long" }).format(min < 60 ? min : min / 60);
const ohvDay = (L, d) => new Intl.DateTimeFormat(L.lang, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, d)); // 1 January 2024 was a Monday
const ohvClock = (L, m) => (m === 1440 ? L.chat.clock(1439) : L.chat.clock(m));
const ohvTimeOpts = (L) => OHV_TIMES.map((m) => ({ value: String(m), label: ohvTime(L, m) }));
const ohvWords = (s) => s.split(/[,،、，;፣\n]/).map((x) => x.trim()).filter(Boolean);
function ohvRows(L, st) {
    const D = st.D, { t: w } = L, own = (r) => r[L.lang] ?? Object.values(r)[0] ?? "", team = (id) => D.teams.find((m) => m.id === id)?.name ?? "";
    switch (st.part) {
        case "people": return D.people.map((p) => ({ title: p.name, id: p.id, about: `${p.own ? D.roles.find((r) => r.id === p.own)?.name ?? "" : w(OHV_ROLE[p.role])}${p.off ? ` · ${w("ohv_off")}` : ""} · ${p.teams.map(team).join(", ")}${p.brands ? ` · ${p.brands.map((x) => st.brands.find((b) => b.id === x)?.name ?? "").filter(Boolean).join(", ")}` : ""} · ${w(p.online ? "sul_on" : "sul_off")}`, ...(p.id !== st.me && D.may(st.me, "review") && D.tickets.some((x) => x.helper === p.id && x.step === "with_helper") ? { act: ohvBtn(L, `ohv:away:${p.id}`, "oha_give", "", ` aria-label="${L.esc(w("oha_give"))}: ${L.esc(p.name)}"`) } : {}) }));
        case "roles": return D.roles.map((r) => ({ id: r.id, title: r.name, about: r.rights.map((x) => w(OHX_RIGHT[x])).join(", ") }));
        case "teams": return D.teams.map((m) => ({ id: m.id, title: m.name, about: `${w("ohv_answer_in")}: ${ohvTime(L, m.answer)} · ${w("ohv_solve_in")}: ${ohvTime(L, m.solve)}` }));
        case "hours": return D.hours.map((h) => ({ id: h.id, title: h.name, about: `${h.cal.days.map((d) => ohvDay(L, d)).join(", ")} · ${ohvClock(L, h.cal.open)} – ${ohvClock(L, h.cal.close)}` }));
        case "kinds": return D.kinds.map((k) => ({ id: k.id, title: k.name, about: `${team(k.team)}${k.words.length ? ` · ${k.words.join(", ")}` : ""}` }));
        case "ready": return D.ready.map((a) => ({ id: a.id, title: a.title, about: `${a.approved ? "" : `${w("ohv_waits_yes")} · `}${own(a.text)}`, ...(!a.approved && a.by !== st.me && D.may(st.me, "review") ? { act: ohvBtn(L, `ohv:approve:${a.id}`, "ohv_approve") } : {}) }));
        case "articles": return D.articles.map((a) => ({ id: a.id, title: own(a.title), about: w(a.live ? "ohv_live" : "ohv_hidden"), act: ohvBtn(L, `ohv:show:${a.id}`, a.live ? "ohv_hide" : "ohv_show") }));
        case "partners": return D.partners.map((p) => ({ id: p.id, title: p.name, about: p.firm }));
        case "times": return D.times.map((x) => ({ id: x.id, title: x.what === "country" ? ohwCountry(L, x.who) : x.name, about: `${w(x.what === "country" ? "oht_country" : x.from || x.to || x.hours ? "oht_contract" : "oht_customer")} · ${w("ohv_answer_in")}: ${ohvTime(L, x.answer)} · ${w("ohv_solve_in")}: ${ohvTime(L, x.solve)}${x.from || x.to ? ` · ${[x.from, x.to].map((d) => (d ? ohtDate(L, d) : "")).join(" – ")}` : ""}${x.hours ? ` · ${D.hours.find((h) => h.id === x.hours)?.name ?? ""}` : ""}` }));
        default: return D.rules.map((r) => ({ id: r.id, title: w(OHV_THEN[r.then]) + (r.then === "team" ? `: ${team(r.value)}` : ""), about: `${w(OHV_WHEN[r.when])}${r.words.length ? ` · ${r.words.join(", ")}` : ""}`, act: ohvBtn(L, `ohv:rule:${r.id}`, r.on ? "ohv_on" : "ohv_off", "", ` aria-pressed="${r.on}"`) }));
    }
}
const ohtDate = (L, d) => new Intl.DateTimeFormat(L.lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`));
/** Answer times of their own: for whom, how fast, and from Max the days and hours of a contract. */
function ohtForm(L, st) {
    const D = st.D, v = (k) => st.f[k] ?? "", { t: w } = L, land = v("twhat") === "country", people = new Map(D.tickets.filter((t) => t.name).map((t) => [t.customer, t.name])), old = D.times.find((x) => x.id === st.edit);
    if (old?.what === "customer")
        people.set(old.who, old.name);
    const who = land ? ohvSorted(L, [...new Set([...(L.countries ?? []), ...(old?.what === "country" ? [old.who] : [])])].map((x) => ({ value: x, label: ohwCountry(L, x) }))) : ohvSorted(L, [...people].map(([value, label]) => ({ value, label })));
    return `${ohvPick(L, "ohtWhat", "twhat", "oht_who", land ? "country" : "customer", [{ value: "customer", label: w("oht_customer") }, { value: "country", label: w("oht_country") }], false)}${ohvPick(L, "ohtWho", "twho", land ? "oht_country" : "oht_customer", v("twho"), who)}${ohvPick(L, "ohvAnswer", "answer", "ohv_answer_in", v("answer") || "60", ohvTimeOpts(L), false)}${ohvPick(L, "ohvSolve", "solve", "ohv_solve_in", v("solve") || "480", ohvTimeOpts(L), false)}${land ? "" : spHas(D.tier, "customer_contracts") ? `<fieldset class="sow-set sow-stack"><legend>${L.esc(w("oht_contract"))}</legend>${ohvBox(L, "ohtFrom", "tfrom", "oht_first", v("tfrom"), "2027-01-01")}${ohvBox(L, "ohtTo", "tto", "oht_last", v("tto"), "2027-12-31")}${ohvPick(L, "ohtHours", "thours", "ohv_hours", v("thours"), [{ value: "", label: w("ohv_team") }, ...ohvSorted(L, D.hours.map((h) => ({ value: h.id, label: h.name })))], false)}</fieldset>` : `<p>${L.esc(w("oht_contract"))} <span class="sow-from">${L.esc(w("sow_from", { plan: w("pv_max") }))}</span></p>`}`;
}
function ohvForm(L, st) {
    const D = st.D, f = st.f, v = (k) => f[k] ?? "", { t: w } = L, name = (hint) => ohvBox(L, "ohvName", "name", "ohv_name", v("name"), hint), teams = ohvPick(L, "ohvTeam", "team", "ohv_team", v("team"), ohvTeams(L, D));
    const half = Array.from({ length: 49 }, (_, i) => ({ value: String(i * 30), label: ohvClock(L, i * 30) }));
    const names = new Intl.DisplayNames([L.lang], { type: "language", fallback: "code" }), langs = ohvSorted(L, SUPPORT_LANGS.map((x) => ({ value: x, label: names.of(x) ?? x })));
    const body = st.part === "times" ? ohtForm(L, st) : st.part === "partners" ? `${name("Lea")}${ohvBox(L, "ohoFirm", "firm", "oho_firm", v("firm"), "Kivu Repairs")}` : st.part === "people" ? `${st.trying ? "" : name("Ben")}${st.edit === st.me || st.trying ? "" : ohvPick(L, "ohvRole", "role", "ohv_role", v("role") || "helper", [...["helper", "lead", "owner"].map((r) => ({ value: r, label: w(OHV_ROLE[r]) })), ...ohvSorted(L, D.roles.map((r) => ({ value: r.id, label: r.name })))], false)}<fieldset class="sow-set"><legend>${L.esc(w("sow_l_teams"))}</legend><div class="ohv-days" id="ohvTeams" tabindex="-1">${ohvTeams(L, D).map((m) => `<button type="button" class="ohv-day" data-act="ohv:member:${L.esc(m.value)}" aria-pressed="${st.sel.includes(m.value)}" dir="auto">${L.esc(m.label)}</button>`).join("")}</div></fieldset>${ohvPick(L, "ohvLang", "lang", "sud_lang", v("lang") || L.lang.split("-")[0], langs, false)}${st.brands.length > 1 ? ohvPick(L, "ohvBrand", "brand", "ohv_brand", v("brand"), [{ value: "", label: w("ohv_brands_all") }, ...ohvSorted(L, st.brands.map((b) => ({ value: b.id, label: b.name })))], false) : ""}`
        : st.part === "roles" ? `${name(w("sud_d_payments"))}<fieldset class="sow-set"><legend>${L.esc(w("ohx_rights"))}</legend><div class="ohv-days ohr-wide" id="ohxRights" tabindex="-1">${SUPPORT_PLANS.desk.own_roles.rights.map((x) => ohrToggle(L, `ohv:right:${x}`, w(OHX_RIGHT[x]), st.rights.includes(x))).join("")}</div></fieldset>`
            : st.part === "teams" ? `${name(w("sud_t_orders"))}${ohvPick(L, "ohvHours", "hours", "ohv_hours", v("hours") || D.hours[0].id, ohvSorted(L, D.hours.map((h) => ({ value: h.id, label: h.name }))), false)}${ohvPick(L, "ohvAnswer", "answer", "ohv_answer_in", v("answer") || "240", ohvTimeOpts(L), false)}${ohvPick(L, "ohvSolve", "solve", "ohv_solve_in", v("solve") || "1440", ohvTimeOpts(L), false)}`
                : st.part === "hours" ? `${name(w("ohv_hours"))}<fieldset class="sow-set"><legend>${L.esc(w("ohv_days"))}</legend><div class="ohv-days">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button type="button" class="ohv-day" data-act="ohv:day:${d}" aria-pressed="${st.days.includes(d)}">${L.esc(ohvDay(L, d))}</button>`).join("")}</div></fieldset>${ohvPick(L, "ohvFrom", "from", "ohv_from", v("from") || "540", half.slice(0, 48), false)}${ohvPick(L, "ohvTill", "till", "ohv_till", v("till") || "1080", half.slice(1), false)}${ohvBox(L, "ohvClosed", "closed", "ohv_closed", v("closed"), "2027-12-25, 2028-01-01")}`
                    : st.part === "kinds" ? `${name(w("sup_is_delivery_late"))}${teams}${ohvBox(L, "ohvWords", "words", "ohv_words", v("words"), w("ohv_words_hint"), true)}`
                        : st.part === "ready" || st.part === "articles" ? `${ohvBox(L, "ohvName", "name", "ohv_title", v("name"), w(st.part === "ready" ? "sup_is_delivery_late" : "sup_is_order_wrong"))}${ohvBox(L, "ohvText", "text", "ohv_text", v("text"), w(st.part === "ready" ? "ohv_ready_hint" : "ohv_article_hint"), true)}`
                            : `${ohvPick(L, "ohvWhen", "when", "ohv_when", v("when") || "opened", Object.keys(OHV_WHEN).map((x) => ({ value: x, label: w(OHV_WHEN[x]) })), false)}${ohvBox(L, "ohvWords", "words", "ohv_if_words", v("words"), w("ohv_words_hint"), true)}${v("words").trim() ? `<p>${L.esc(((r) => w("ohv_try", { n: L.num(r.met), all: L.num(r.of) }))(D.tryRule(ohvWords(v("words")))))}</p>` : ""}${ohvPick(L, "ohvThen", "then", "ohv_then", v("then") || "tell_lead", Object.keys(OHV_THEN).filter((x) => (v("when") || "opened") === "opened" || x === "tell_lead" || x === "ready_answer").map((x) => ({ value: x, label: w(OHV_THEN[x]) })), false)}${v("then") === "team" ? teams : ""}${v("then") === "ready_answer" ? ohvPick(L, "ohvReadyIs", "ready", "sow_l_ready_answers", v("ready"), ohvSorted(L, D.ready.map((a) => ({ value: a.id, label: a.title })))) : ""}`;
    return `<section class="sup-card">${body}<div class="sup-btns">${ohvBtn(L, "ohv:save", st.edit ? "sow_save" : "ohv_add", "sup-primary")}${ohvBtn(L, "ohv:cancel", "sul_stay")}</div></section>`;
}
/** Languages a helper can be marked as speaking: those of the page itself, without written forms. */
const SUPPORT_LANGS = ["en", "fr", "es", "pt", "de", "it", "ar", "sw", "rw", "am", "ha", "yo", "zu", "hi", "ur", "bn", "zh", "ja", "ko", "tr", "ru", "uk", "pl", "nl"];
function ohvSetup(L, st) {
    const D = st.D, P = OHV_PARTS[st.part], max = P.limit ? spLimit(D.tier, P.limit) : null, rows = ohvRows(L, st);
    const count = `${L.num(rows.length)}${max === null ? "" : ` / ${L.num(max)}`}`;
    return `${ohvPick(L, "ohvPart", "part", "ohv_setup", st.part, ohvSorted(L, (st.trying ? OHP_PARTS : Object.keys(OHV_PARTS)).map((x) => ({ value: x, label: L.t(OHV_PARTS[x].label) }))), false)}
    ${st.part === "signin" ? ohxSignIn(L, st) : st.part === "strict" ? ohxStrict(L, st) : `${st.part === "roles" || st.part === "times" || st.part === "partners" ? `<p>${L.esc(L.t(st.part === "times" ? "oht_rule" : st.part === "partners" ? "oho_rule" : "ohx_role_rule"))}</p>` : ""}<section class="sup-sec"><h2>${L.esc(L.t(P.label))} <span>${L.esc(count)}</span></h2>${rows.length ? `<ul class="sup-list" data-order="fixed" data-why="${st.part === "rules" ? "steps" : "numbered"}">${rows.map((r) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${L.esc(r.title)}</span><span dir="auto">${L.esc(r.about)}</span>${st.gone === r.id ? `${noticeHtml(L.t, { level: "warning", text: `${L.t("ohv_sure", { name: r.title })}${st.part === "people" && D.tickets.some((x) => x.helper === r.id && ohvOpen(x)) ? ` ${L.t("ohv_sure_person")}` : ""}`, fix: { label: L.t("olv_remove"), act: `ohv:remove:${r.id}` } })}<div class="sup-btns">${ohvBtn(L, "ohv:cancel", "sul_stay")}</div>` : st.edit === r.id ? "" : `<div class="sup-btns">${st.part === "partners" ? "" : ohvBtn(L, `ohv:edit:${r.id}`, "ohv_change", "", ` aria-label="${L.esc(L.t("ohv_change"))}: ${L.esc(r.title)}"`)}${st.trying && st.part === "people" ? "" : ohvBtn(L, `ohv:gone:${r.id}`, "olv_remove", "", ` aria-label="${L.esc(L.t("olv_remove"))}: ${L.esc(r.title)}"`)}${r.act ?? ""}</div>`}${st.edit === r.id ? ohvForm(L, st) : ""}</li>`).join("")}</ul>` : `<p>${L.esc(L.t("sud_none"))}</p>`}
    ${st.adding || (st.trying && st.part === "people") ? "" : (st.part === "roles" && !spHas(D.tier, "custom_roles")) || (st.part === "times" && !spHas(D.tier, "answer_times_by_customer")) || (st.part === "partners" && !spHas(D.tier, "outside_experts")) ? ohxPlan(L) : `<div class="sup-btns">${ohvBtn(L, "ohv:add", "ohv_add", "sup-primary")}</div>`}</section>${st.adding && !st.edit ? ohvForm(L, st) : ""}`}`;
}
// ---- trying changes on a practice copy -----------------------------------------------------------------------------------------
/** The parts of the set-up that decide where a ticket goes; the others are changed as always. */
const OHP_PARTS = ["people", "teams", "hours", "kinds", "rules"];
const OHP_HOW = { added: "ohp_new", changed: "ohp_changed", removed: "ohv_removed" };
/** Draws or presses with the copy in place of the desk, so its pages are the very same ones. */
function onCopy(st, go) { const real = st.D, copy = st.trying ? real.tryView() : null; if (!copy) {
    st.trying = false;
    return go();
} st.D = copy; try {
    return go();
}
finally {
    st.D = real;
} }
function ohpHtml(L, st) {
    const { t: w, esc } = L, D = st.D, P = D.practice, B = D.before;
    if (!P && !B && !spHas(D.tier, "try_changes"))
        return "";
    const time = (min) => ohvTime(L, min < 60 ? Math.round(min) : Math.round(min / 30) * 30);
    const back = B && !st.trying ? `<p>${esc(w("ohp_did"))} <span dir="auto">${esc(ohvName(D, B.by))}</span> · ${esc(L.when(B.at))}</p><div class="sup-btns">${ohvBtn(L, "ohv:takeback", "ohp_back")}</div>` : "";
    if (!P)
        return `<section class="sup-card"><h2>${esc(w("ohp_title"))}</h2>${spHas(D.tier, "try_changes") ? `<p>${esc(w("ohp_rule"))}</p><div class="sup-btns">${ohvBtn(L, "ohv:trystart", "ohp_start")}</div>` : ""}${back}</section>`;
    const which = `<div class="ohv-days" role="group" aria-label="${esc(w("ohv_setup"))}">${[["now", "ohp_now", !st.trying], ["copy", "ohp_copy", st.trying]].map(([k, key, on]) => `<button type="button" class="ohv-day" data-act="ohv:side:${k}" aria-pressed="${on}">${esc(w(key))}</button>`).join("")}</div>`;
    if (!st.trying)
        return `<section class="sup-card"><h2>${esc(w("ohp_title"))}</h2>${which}${back}</section>`;
    const names = (id, part) => { if (part === "people")
        return ohvName(D, id); const x = [...P.set[part], ...P.base[part]].find((y) => y.id === id); return "name" in x ? x.name : w(OHV_THEN[x.then]); };
    const list = D.tryChanges(), T = st.trial, stop = !list.length ? "ohp_same" : !P.tried ? "ohp_run" : "", row = (key, a, b) => `<li><span>${esc(w(key))}</span><span>${esc(a)}</span><span><strong>${esc(b)}</strong></span></li>`, tickets = (ids) => ids.map((id) => D.sees(st.me, id)).filter((t) => t !== null).map((t) => `<button type="button" data-act="ohv:pastticket:${esc(t.id)}"><bdi>${esc(t.ref)}</bdi></button>`).join("");
    const seen = !T ? "" : !T.of ? `<p>${esc(w("ohp_none"))}</p>` : `<h3>${esc(w("ohv_work"))}: ${esc(L.num(T.of))} · ${esc(w("ohv_last", { n: L.num(SUPPORT_PLANS.desk.practice.days) }))}</h3>${T.solved ? `<p><strong>${esc(w("ohp_res", { before: L.num(T.now.right), after: L.num(T.then.right), n: L.num(T.solved) }))}</strong></p>` : ""}<ul class="ohr-days ohp-table" data-order="fixed" data-why="steps"><li class="ohr-head"><span></span><span>${esc(w("ohp_now"))}</span><span>${esc(w("ohp_copy"))}</span></li>${row("ohv_in_time", ohrPct(L, T.now.kept, T.answered), ohrPct(L, T.then.kept, T.answered))}${row("ohp_nobody", L.num(T.now.nobody), L.num(T.then.nobody))}${row("ohp_wait", time(T.now.wait), time(T.then.wait))}</ul>
    <p><strong>${esc(w("ohp_better"))}: ${esc(L.num(T.better))}</strong></p>${T.good.length ? `<div class="sup-btns">${tickets(T.good)}</div>` : ""}<p><strong>${esc(w("ohp_worse"))}: ${esc(L.num(T.worse))}</strong></p>${T.bad.length ? `<div class="sup-btns">${tickets(T.bad)}</div>` : ""}`;
    return `<section class="sup-card"><h2>${esc(w("ohp_title"))}</h2>${which}<p>${esc(w("ohp_rule"))}</p>${list.length ? `<ul class="sup-list" data-order="fixed" data-why="steps">${list.map((c) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(names(c.id, c.part))}</span><span>${esc(w(OHV_PARTS[c.part].label))} · ${esc(w(OHP_HOW[c.how]))}</span></li>`).join("")}</ul>` : `<p>${esc(w("ohp_same"))}</p>`}${seen}
    ${st.gone === "copy" ? `${noticeHtml(w, { level: "warning", text: w("ohv_sure", { name: w("ohp_copy") }), fix: { label: w("olv_remove"), act: "ohv:trystop" } })}<div class="sup-btns">${ohvBtn(L, "ohv:cancel", "sul_stay")}</div>` : `<div class="sup-btns">${list.length ? ohvBtn(L, "ohv:tryrun", "ohp_run", P.tried ? "" : "sup-primary") : ""}${ohvBtn(L, "ohv:golive", "ohp_go", P.tried && list.length ? "sup-primary" : "", stop ? ` disabled data-why="${esc(w(stop))}"` : "")}${ohvBtn(L, list.length ? "ohv:gone:copy" : "ohv:trystop", "olv_remove", "", ` aria-label="${esc(w("olv_remove"))}: ${esc(w("ohp_copy"))}"`)}</div>`}</section>`;
}
// ---- the company's own sign-in and the stricter rules ----------------------------------------------------------------------------
const ohxPlan = (L) => noticeHtml(L.t, { level: "info", text: L.t("ohr_plan"), fix: { label: L.t("ohv_see_plan"), act: "sow:tab:plan" } });
function ohxSignIn(L, st) {
    const D = st.D, S = D.signin, { t: w, esc } = L, may = D.may(st.me, "people"), only = st.only ?? S?.only ?? true;
    const state = !S ? "" : noticeHtml(L.t, S.state === "live" ? { level: "success", text: `${S.domain}: ${w("ohx_live")}` } : S.state === "asked" ? { level: "info", text: `${S.domain}: ${w("ohx_asked")}` } : { level: "error", text: w("ohx_refused"), fix: { label: w("fd_go_to", { field: w("ohx_domain") }), focus: "ohxDomain" } });
    return `<section class="sup-card"><h2>${esc(w("ohx_sign_in"))}</h2>${state}<p>${esc(w("ohx_in_rule"))}</p>${!spHas(D.tier, "company_sign_in") ? ohxPlan(L) : !may ? "" : `${ohvBox(L, "ohxDomain", "domain", "ohx_domain", st.f["domain"] ?? S?.domain ?? "", "kivu.example")}${ohvPick(L, "ohxTeam", "newteam", "ohx_new_team", st.f["newteam"] ?? S?.team ?? D.teams[0].id, ohvTeams(L, D), false)}${ohxSwitch(L, "ohv:only", "ohx_only", only)}<div class="sup-btns">${ohvBtn(L, "ohv:signin", "sow_save", "sup-primary")}</div>`}${S && may ? `<div class="sup-btns">${ohvBtn(L, "ohv:nosignin", "olv_remove")}</div>` : ""}</section>`;
}
/** What waits for a second person; whoever asked sees it too, and only somebody else says yes. */
function ohxWaits(L, st) {
    const D = st.D, { t: w, esc } = L, list = D.waits.filter((x) => !x.yes && (x.by === st.me || D.may(st.me, "review")));
    if (!list.length)
        return "";
    return `<section class="sup-sec"><h2>${esc(w("ohx_waiting"))}</h2><ul class="sup-list" data-order="fixed" data-why="time_size">${list.map((x) => `<li class="sup-row sup-k"><span class="sup-title">${esc(w(x.what === "take_data" ? "ohv_take" : "ohx_strict"))}</span><span dir="auto">${esc(ohvName(D, x.by))} · ${esc(L.when(x.at))}</span>${x.x ? `<span>${esc(ohxSays(L, x.x))}</span>` : ""}<div class="sup-btns">${x.by === st.me ? ohvBtn(L, `ohv:second_no:${x.id}`, "sul_stay") : `${ohvBtn(L, `ohv:second_yes:${x.id}`, "ohv_approve", "sup-primary")}${ohvBtn(L, `ohv:second_no:${x.id}`, "ohv_refuse")}`}</div></li>`).join("")}</ul></section>`;
}
const ohxSays = (L, x) => [...SUPPORT_PLANS.desk.strict.switches.filter((k) => x[k]).map((k) => L.t(`ohx_${k}`)), ...(x.keep_days ? [`${L.t("ohx_keep")} ${L.t("ohx_days", { n: L.num(x.keep_days) })}`] : [])].join(" · ") || L.t("ohv_off");
function ohxStrict(L, st) {
    const D = st.D, { t: w, esc } = L, S = SUPPORT_PLANS.desk.strict, x = st.rules ?? D.strict, has = spHas(D.tier, "stricter_rules"), any = S.switches.some((k) => D.strict[k]) || D.strict.keep_days > 0;
    return `${ohxWaits(L, st)}<section class="sup-card"><h2>${esc(w("ohx_strict"))}</h2>${has ? "" : ohxPlan(L)}${(has || any) && D.may(st.me, "people") ? `<div class="sup-btns">${["clinic", "bank", "school"].map((k) => ohvBtn(L, `ohv:set:${k}`, `ohx_${k}`)).join("")}</div>
    <div class="ohx-rules" id="ohxRules" tabindex="-1">${S.switches.map((k) => ohxSwitch(L, `ohv:strict:${k}`, `ohx_${k}`, x[k])).join("")}</div>${ohvPick(L, "ohxKeep", "keep", "ohx_keep", String(x.keep_days), S.keep_days.map((n) => ({ value: String(n), label: n ? w("ohx_days", { n: L.num(n) }) : w("ohx_never") })), false)}<p>${esc(w("ohx_choice"))}</p><div class="sup-btns">${ohvBtn(L, "ohv:rulesave", "sow_save", "sup-primary", st.rules ? "" : ` disabled data-why="${esc(w("sud_pick"))}"`)}</div>` : `<p>${esc(ohxSays(L, D.strict))}</p>`}</section>`;
}
/** A rule that is on or off, said in words as well. */
const ohxSwitch = (L, act, key, on) => `<button type="button" class="ohv-day ohx-switch" data-act="${L.esc(act)}" aria-pressed="${on}"><span>${L.esc(L.t(key))}</span><span>${L.esc(L.t(on ? "ohv_on" : "ohv_off"))}</span></button>`;
/** Somebody else's ticket at a desk with that rule: the reason first, then the words. */
const ohxDoor = (L, st, t) => `<div class="sup-btns">${ohvBtn(L, "ohv:back", "back")}</div><section class="sup-card"><h2>${L.esc(t.ref)}</h2>${ohvBox(L, "ohxWhy", "whyopen", "ohx_why", st.whyOpen, L.t("ohx_why_hint"), true)}<div class="sup-btns">${ohvBtn(L, "ohv:look", "ohv_open", "sup-primary")}</div></section>`;
// ---- the report --------------------------------------------------------------------------------------------------------------
const ohvPeriods = (st) => { const d = SUPPORT_PLANS.desk.report_days[st.D.tier]; return [7, 30, 365].filter((n) => d === null || n <= d); };
const ohvReportOf = (st) => st.D.report(st.me, st.now - st.last * 1440, st.now + 1);
function ohvFigures(L, st, r) {
    const of = (n, all) => (all ? new Intl.NumberFormat(L.lang, { style: "percent" }).format(n / all) : "–"), people = r.solved - r.byAssistant;
    return [{ label: L.t("ohv_work"), value: L.num(r.tickets) }, { label: L.t("sup_s_resolved"), value: L.num(r.solved) }, { label: L.t("ohv_by_assistant"), value: L.num(r.byAssistant) }, { label: L.t("sud_first_person"), value: of(r.firstPerson, people) }, { label: L.t("ohv_in_time"), value: of(r.inTime, r.answeredCount) }, { label: L.t("sup_again"), value: L.num(r.again) },
        { label: L.t("ohv_stars"), value: r.stars.count ? new Intl.NumberFormat(L.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(r.stars.sum / r.stars.count) : "–" }, ...r.kinds.map((k) => ({ label: st.D.kinds.find((x) => x.id === k.id)?.name ?? L.t("sud_t_general"), value: L.num(k.n) }))];
}
const ohvAbout = (L, st) => L.t("ohv_period", { from: L.when(st.now - st.last * 1440), to: L.when(st.now) });
function ohvReport(L, st) {
    const r = ohvReportOf(st);
    if ("ok" in r)
        return `<p>${L.esc(L.t("sud_none"))}</p>`;
    return `${ohvPick(L, "ohvLast", "last", "ohv_report", String(st.last), ohvPeriods(st).map((n) => ({ value: String(n), label: L.t("ohv_last", { n: L.num(n) }) })), false)}<section class="sup-card"><p>${L.esc(ohvAbout(L, st))}</p><dl class="sow-rows">${ohvFigures(L, st, r).map((x) => `<div class="sow-row"><dt dir="auto">${L.esc(x.label)}</dt><dd>${L.esc(x.value)}</dd></div>`).join("")}</dl>${outputsHtml(L.t, L.esc, "ohvout", "")}</section>${ohrOwn(L, st)}${ohrDays(L, st)}${ohrAdvice(L, st)}${ohrPlan(L, [["own_reports", "ohr_own"], ["forecast", "ohr_days"], ["routing_advice", "ohr_ad"]].filter(([f]) => !spHas(st.D.tier, f)).map(([, k]) => k))}
    ${ohxWaits(L, st)}${st.D.may(st.me, "take_data") ? `<section class="sup-card"><h2>${L.esc(L.t("ohv_take"))}</h2><p>${L.esc(L.t("ohv_take_rule"))}</p><div class="sup-btns">${ohvBtn(L, "ohv:take", "ohv_take")}</div></section>` : ""}`;
}
// ---- a business's own reports, the days to come and advice ----------------------------------------------------------------------
const OHR_SPLIT = { brand: "ohv_brand", helper: "ohv_helper", hour: "ohr_hour", kind: "ohv_kinds", lang: "sud_lang", team: "ohv_team", way: "ohr_way", weekday: "ohr_weekday" };
const OHR_FIG = { tickets: "ohv_work", solved: "sup_s_resolved", first_person: "sud_first_person", in_time: "ohv_in_time", again: "sup_again", stars: "ohv_stars" };
const OHR_EVERY = { "": "ohr_open", week: "ohr_week", month: "ohr_month" };
const OHR_WAY = { chat: "ohr_w_chat", email: "ohr_w_email", help_page: "ohr_w_page", kiosk: "ohr_w_kiosk", record: "ohr_w_record", text: "ohr_w_text", call: "ohr_w_call", api: "ohr_w_app" };
const ohrLang = (L, x) => new Intl.DisplayNames([L.lang], { type: "language", fallback: "code" }).of(x) ?? x;
const ohrPct = (L, n, all) => (all ? new Intl.NumberFormat(L.lang, { style: "percent" }).format(n / all) : "–");
function ohrName(L, st, split, id) {
    const D = st.D;
    return split === "kind" ? D.kinds.find((k) => k.id === id)?.name ?? L.t("sud_t_general") : split === "team" ? D.teams.find((t) => t.id === id)?.name ?? "–" : split === "helper" ? (id ? ohvName(D, id) : L.t("ohr_nobody")) : split === "brand" ? st.brands.find((b) => b.id === id)?.name ?? L.business : split === "lang" ? ohrLang(L, id) : split === "weekday" ? ohvDay(L, Number(id)) : split === "hour" ? ohvClock(L, Number(id) * 60) : L.t(OHR_WAY[id]);
}
const ohrValue = (L, r, f) => f === "tickets" ? L.num(r.tickets) : f === "solved" ? L.num(r.solved) : f === "again" ? L.num(r.again) : f === "first_person" ? ohrPct(L, r.first, r.people) : f === "in_time" ? ohrPct(L, r.inTime, r.answered) : r.stars === null || !r.rated ? "–" : new Intl.NumberFormat(L.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(r.stars / r.rated);
const ohrRows = (st, split) => st.D.rows(st.me, split, st.now - st.last * 1440, st.now + 1) ?? [];
const ohrToggle = (L, act, label, on) => `<button type="button" class="ohv-day" data-act="${L.esc(act)}" aria-pressed="${on}" dir="auto">${L.esc(label)}</button>`;
/** What this plan does not hold yet, said once with a way to the plans. */
const ohrPlan = (L, keys) => !keys.length ? "" : `<section class="sup-card"><ul class="ohr-more" data-order="fixed" data-why="steps">${keys.map((k) => `<li>${L.esc(L.t(k))}</li>`).join("")}</ul>${noticeHtml(L.t, { level: "info", text: L.t("ohr_plan"), fix: { label: L.t("ohv_see_plan"), act: "sow:tab:plan" } })}</section>`;
function ohrForm(L, st) {
    const { t: w } = L, D = st.D, planned = spHas(D.tier, "planned_reports"), every = (planned ? ["", "week", "month"] : [""]);
    return `<section class="sup-card" id="ohrForm">${ohvBox(L, "ohrName", "rname", "ohv_name", st.f["rname"] ?? "", w("ohv_work"))}${ohvPick(L, "ohrSplit", "rsplit", "ohr_split", st.split, ohvSorted(L, SUPPORT_PLANS.desk.reports.splits.map((x) => ({ value: x, label: w(OHR_SPLIT[x]) }))), false)}
    <fieldset class="sow-set"><legend>${L.esc(w("ohr_show"))}</legend><div class="ohv-days ohr-wide" id="ohrFigs" tabindex="-1">${SUPPORT_PLANS.desk.reports.figures.map((f) => ohrToggle(L, `ohv:fig:${f}`, w(OHR_FIG[f]), st.figs.includes(f))).join("")}</div></fieldset>
    ${planned ? ohvPick(L, "ohrEvery", "revery", "ohr_send", st.every, every.map((x) => ({ value: x, label: w(OHR_EVERY[x]) })), false) : ""}${st.every ? `<fieldset class="sow-set"><legend>${L.esc(w("ohr_to"))}</legend><div class="ohv-days ohr-wide" id="ohrTo" tabindex="-1">${D.people.filter((p) => D.may(p.id, "reports")).map((p) => ohrToggle(L, `ohv:rcpt:${p.id}`, p.name, st.rcpt.includes(p.id))).join("")}</div></fieldset>` : ""}
    <div class="sup-btns">${ohvBtn(L, "ohv:repsave", "sow_save", "sup-primary")}${ohvBtn(L, "ohv:repclose", "sul_stay")}</div></section>`;
}
function ohrOwn(L, st) {
    const { t: w, esc } = L, D = st.D;
    if (!spHas(D.tier, "own_reports"))
        return "";
    const one = (r) => {
        const open = st.rep === r.id && !st.repEdit, rows = open ? ohrRows(st, r.split) : [];
        return `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(r.name)}</span><span>${esc(`${w(OHR_SPLIT[r.split])} · ${w(OHR_EVERY[r.every])}`)}${r.to.length ? ` · <bdi>${esc(r.to.map((p) => ohvName(D, p)).join(", "))}</bdi>` : ""}</span>
      ${st.gone === r.id ? `${noticeHtml(L.t, { level: "warning", text: w("ohv_sure", { name: r.name }), fix: { label: w("olv_remove"), act: `ohv:repremove:${r.id}` } })}<div class="sup-btns">${ohvBtn(L, "ohv:cancel", "sul_stay")}</div>` : st.rep === r.id && st.repEdit ? "" : `<div class="sup-btns">${ohvBtn(L, open ? "ohv:repclose" : `ohv:rep:${r.id}`, open ? "ohr_close" : "ohv_open", "", ` aria-label="${esc(w(open ? "ohr_close" : "ohv_open"))}: ${esc(r.name)}" aria-expanded="${open}"`)}${ohvBtn(L, `ohv:repedit:${r.id}`, "ohv_change", "", ` aria-label="${esc(w("ohv_change"))}: ${esc(r.name)}"`)}${ohvBtn(L, `ohv:gone:${r.id}`, "olv_remove", "", ` aria-label="${esc(w("olv_remove"))}: ${esc(r.name)}"`)}</div>`}
      ${open ? (rows.length ? `<ul class="ohr-rows" data-order="fixed" data-why="time_size">${rows.map((x) => `<li><strong dir="auto">${esc(ohrName(L, st, r.split, x.id))}</strong><dl class="sow-rows">${r.figures.map((f) => `<div class="sow-row"><dt>${esc(w(OHR_FIG[f]))}</dt><dd>${esc(ohrValue(L, x, f))}</dd></div>`).join("")}</dl></li>`).join("")}</ul>${r.split === "helper" && r.figures.includes("stars") ? `<p>${esc(w("ohr_few", { n: L.num(SUPPORT_PLANS.desk.reports.smallest_group) }))}</p>` : ""}${outputsHtml(L.t, L.esc, "ohrout", "")}` : `<p>${esc(w("sud_none"))}</p>`) : ""}${st.rep === r.id && st.repEdit ? ohrForm(L, st) : ""}</li>`;
    };
    return `<section class="sup-sec"><h2>${esc(w("ohr_own"))}</h2>${D.reports.length ? `<ul class="sup-list" data-order="fixed" data-why="numbered">${D.reports.map(one).join("")}</ul>` : st.rep === "new" ? "" : `<p>${esc(w("sud_none"))}</p>`}${st.rep === "new" ? ohrForm(L, st) : `<div class="sup-btns">${ohvBtn(L, "ohv:repnew", "ohv_add", D.reports.length ? "" : "sup-primary", ` aria-label="${esc(w("ohv_add"))}: ${esc(w("ohr_own"))}"`)}</div>`}</section>`;
}
const ohrDate = (L, day) => new Intl.DateTimeFormat(L.lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(day * 86_400_000);
const ohrRange = (L, d) => (d.low === d.high ? L.num(d.expected) : `${L.num(d.expected)} (${L.num(d.low)}–${L.num(d.high)})`);
function ohrDays(L, st) {
    const { t: w, esc } = L;
    if (!spHas(st.D.tier, "forecast"))
        return "";
    const F = st.D.forecast(st.me, st.now);
    if (!F)
        return `<section class="sup-card"><h2>${esc(w("ohr_days"))}</h2><p>${esc(w("ohr_days_few", { n: L.num(SUPPORT_PLANS.desk.forecast.min_weeks) }))}</p></section>`;
    const top = Math.max(1, ...F.days.map((d) => d.expected));
    return `<section class="sup-card"><h2>${esc(w("ohr_days"))}</h2><p>${esc(w("ohr_days_rule", { n: L.num(F.weeks) }))}</p><p>${esc(w("ohr_busiest", { time: ohvClock(L, F.hour * 60) }))}</p><ul class="ohr-days" data-order="fixed" data-why="time_size"><li class="ohr-head" aria-hidden="true"><span>${esc(w("ohr_day"))}</span><span>${esc(w("ohv_work"))}</span><span>${esc(w("ohr_need"))}</span></li>${F.days.map((d) => `<li class="${d.people > F.have ? "short" : ""}"><span>${esc(ohrDate(L, d.day))}</span><span class="ohr-n"><span class="ohr-track" aria-hidden="true"><i style="inline-size:${Math.floor((d.expected * 100) / top)}%"></i></span><span aria-label="${esc(w("ohv_work"))}: ${esc(ohrRange(L, d))}">${esc(ohrRange(L, d))}</span></span><span aria-label="${esc(w("ohr_need"))}: ${esc(d.open ? L.num(d.people) : w("ohr_closed"))}">${d.open ? `${esc(L.num(d.people))}${d.people > F.have ? ` / ${esc(L.num(F.have))}` : ""}` : esc(w("ohr_closed"))}</span></li>`).join("")}</ul></section>`;
}
function ohrAdviceText(L, st, x) {
    const D = st.D, team = D.teams.find((t) => t.id === x.team)?.name ?? "", n = L.num(x.n), all = L.num(x.of);
    return x.what === "team" ? L.t("ohr_ad_team", { n, all, kind: D.kinds.find((k) => k.id === x.id)?.name ?? "", team }) : x.what === "general" ? L.t("ohr_ad_general", { n, all }) : x.what === "hours" ? L.t("ohr_ad_hours", { n, all, team }) : x.what === "lang" ? L.t("ohr_ad_lang", { n, lang: ohrLang(L, x.id) }) : x.what === "first" ? L.t("ohr_ad_first", { place: x.id.startsWith("lang:") ? ohrLang(L, x.id.slice(5)) : ohwCountry(L, x.id.slice(8)), n, all, kind: D.kinds.find((k) => k.id === x.team)?.name ?? L.t("sud_t_general") }) : L.t("ohr_ad_article", { n, name: D.ready.find((r) => r.id === x.id)?.title ?? "" });
}
const OHR_GO = { general: ["kinds", "ohv_kinds"], hours: ["hours", "ohv_hours"], lang: ["people", "sow_l_helpers"], article: ["articles", "sow_l_articles"], first: ["ready", "sow_l_ready_answers"] };
function ohrAdvice(L, st) {
    const { t: w, esc } = L;
    if (!spHas(st.D.tier, "routing_advice"))
        return "";
    const list = st.D.advice(st.me, st.now) ?? [];
    return `<section class="sup-sec"><h2>${esc(w("ohr_ad"))}</h2>${list.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${list.map((x) => `<li class="sup-row sup-k"><span dir="auto">${esc(ohrAdviceText(L, st, x))}</span><div class="sup-btns">${x.what === "team" ? ohvBtn(L, `ohv:adyes:${x.key}`, "ohr_ad_yes") : ohvBtn(L, `ohv:adgo:${x.key}`, OHR_GO[x.what][1])}${ohvBtn(L, `ohv:adno:${x.key}`, "ohr_not_now")}</div></li>`).join("")}</ul>` : `<p>${esc(w("sud_none"))}</p>`}</section>`;
}
/** An own report as a file: the very rows on the screen. */
export function ohrDoc(L, st) {
    const r = st.D.reports.find((x) => x.id === st.rep);
    if (!r)
        return null;
    const title = `${L.business} · ${r.name}`;
    return { title, about: [ohvAbout(L, st)], sections: [{ heading: r.name, table: { head: [L.t(OHR_SPLIT[r.split]), ...r.figures.map((f) => L.t(OHR_FIG[f]))], rows: ohrRows(st, r.split).map((x) => [ohrName(L, st, r.split, x.id), ...r.figures.map((f) => ohrValue(L, x, f))]), num: r.figures.map((_, i) => i + 1) } }], lang: L.lang, dir: L.dir, file: title };
}
export function ohvDoc(L, st) {
    const r = ohvReportOf(st);
    if ("ok" in r)
        return null;
    const title = `${L.business} · ${L.t("ohv_report")}`;
    return { title, about: [ohvAbout(L, st)], sections: [{ heading: L.t("ohv_report"), table: { head: [L.t("ohv_report"), ""], rows: ohvFigures(L, st, r).map((x) => [x.label, x.value]), num: [1] } }], lang: L.lang, dir: L.dir, file: title };
}
/** What a partner outside the business sees: only what they are asked now, never whose question it is. */
function ohoPage(L, st) {
    const { t: w, esc } = L, list = st.D.forPartner(st.me);
    return `<section class="sup-sec"><h2>${esc(w("ohw_expert"))}</h2><p>${esc(w("oho_yours"))}</p></section>${list.length ? list.map((x) => `<section class="sup-card"><p class="sup-ref" data-names="off"><bdi>${esc(x.number)}</bdi>${x.kind ? ` · <span dir="auto">${esc(x.kind)}</span>` : ""}</p><p><strong dir="auto">${esc(x.text)}</strong></p>${x.words.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${x.words.map((m) => `<li class="sup-row sup-k"><span class="sup-title">${esc(w(m.from === "customer" ? "oht_customer" : "ohv_team"))}</span><span dir="auto">${esc(m.text)}</span></li>`).join("")}</ul>` : ""}${ohvBox(L, `ohvReply_${x.ask}`, `reply_${x.ask}`, "sud_pr_answer", st.reply[x.ask] ?? "", w("sud_hint_answer"), true)}<div class="sup-btns">${ohvBtn(L, `ohv:outside:${x.ask}`, "ohv_send_answer", "sup-primary")}</div></section>`).join("") : `<p>${esc(w("oho_none"))}</p>`}`;
}
/** One of the desk's pages; the host draws the tabs. */
export function ownDeskHtml(L, st, tab) {
    if (!st.D.person(st.me))
        return `${st.msg ? noticeHtml(L.t, st.msg) : ""}${ohoPage(L, st)}`;
    const t = st.open ? st.D.sees(st.me, st.open) : null;
    return `${st.msg ? noticeHtml(L.t, st.msg) : ""}${tab === "setup" ? ohpHtml(L, st) + onCopy(st, () => ohvSetup(L, st)) : tab === "report" ? ohvReport(L, st) : t ? (st.D.needsWhy(st.me, t.id, st.now) ? ohxDoor(L, st, t) : ohvTicket(L, st, t)) : ohvList(L, st)}`;
}
/** Which of the desk's pages this person has: a helper only answers. */
export const ownDeskTabs = (st) => ["work", ...(st.D.may(st.me, "set_up") ? ["setup"] : []), ...(st.D.may(st.me, "reports") ? ["report"] : [])];
function ohvSaid(t, r, field, done = "sow_saved") {
    if (r.ok)
        return { level: "success", text: t(done) };
    const need = (key, label = field.label, focus = field.focus) => ({ level: "error", text: t(key), fix: { label: t(label), focus } }), W = {
        limit: { level: "info", text: t("ohv_full", { n: r.limit ?? 0 }), fix: { label: t("ohv_see_plan"), act: "sow:tab:plan" } }, same: need("ohv_same"), hours: need("ohv_e_hours"), answered_since: { level: "warning", text: t("ohv_since"), fix: { label: t("ohv_read"), act: "ohv:read" } }, no_reason: field.focus === "ohxWhy" ? need("sud_write_why") : need("sud_write_why", "sul_reason", field.focus === "ohvRead" ? "ohvRead" : "ohvWhy"),
        in_use: { level: "info", text: t("ohv_in_use", { name: r.by ?? t("ohv_rules") }), fix: { label: t("fd_go_to", { field: t("ohv_setup") }), focus: "ohvPart" } }, alone: { level: "info", text: t("ohx_alone"), fix: { label: t("fd_go_to", { field: t("sow_l_helpers") }), act: "ohv:to:people" } }, domain: need("ohx_e_domain"), nobody: { level: "error", text: t("ohp_nobody"), fix: { label: t("fd_go_to", { field: t("sow_l_helpers") }), act: "ohv:to:people" } }, changed_since: { level: "warning", text: t(field.focus === "ohpBack" ? "ohp_late" : "ohp_since"), fix: field.focus === "ohpBack" ? { label: t("fd_go_to", { field: t("ohv_setup") }), focus: "ohvPart" } : { label: t("ohp_start"), act: "ohv:trystart" } }, plan: { level: "info", text: t("ohr_plan"), fix: { label: t("ohv_see_plan"), act: "sow:tab:plan" } }, last_owner: { level: "info", text: t("ohv_last_owner"), fix: { label: t("ohv_add"), act: "ohv:add" } }
    };
    return W[r.why] ?? need(r.why === "not_found" ? "sul_choose" : "sud_empty");
}
/** Presses that belong to the set-up on screen, and so to the practice copy while that is what is shown. */
const OHP_ACTS = /^ohv:(add|edit|remove|rule|save)(:|$)/;
/** One press. True: draw again. */
export function ownDeskAct(L, st, act) {
    if (!st.trying || !OHP_ACTS.test(act))
        return deskAct(L, st, act);
    const had = JSON.stringify(st.D.practice?.set), again = onCopy(st, () => deskAct(L, st, act));
    if (JSON.stringify(st.D.practice?.set) !== had)
        st.trial = null;
    return again;
}
function deskAct(L, st, act) {
    const D = st.D, { t } = L;
    let m = /^ohvout:(print|pdf|docx|xlsx|csv)$/.exec(act);
    if (m) {
        const d = ohvDoc(L, st);
        if (d)
            deliverOutput(d, m[1]);
        return false;
    }
    m = /^ohrout:(print|pdf|docx|xlsx|csv)$/.exec(act);
    if (m) {
        const d = ohrDoc(L, st);
        if (d)
            deliverOutput(d, m[1]);
        return false;
    }
    m = /^ohv:([a-z_]+)(?::(.+))?$/.exec(act);
    if (!m)
        return false;
    const what = m[1], a = m[2] ?? "", say = (r, f = { label: "sul_to", focus: "ohvTo" }, done) => { st.msg = ohvSaid(t, r, f, done); return true; };
    st.msg = null;
    const T = st.open ? D.find(st.open) : undefined;
    if (what === "open") {
        st.open = a;
        st.draft = "";
        st.tool = "";
        st.note = "";
        st.warn = [];
        st.details = "";
        st.tie = [];
        st.all = "";
        st.sure = false;
        st.whyOpen = "";
        st.reply = {};
        st.learn = "";
        st.read = D.find(a)?.messages.length ?? 0;
        return true;
    }
    if (what === "back") {
        st.open = "";
        return true;
    }
    if (what === "read") {
        st.read = T?.messages.length ?? 0;
        return true;
    }
    if (what === "here") {
        D.setOnline(st.me, a === "1", st.now);
        if (a === "1")
            D.assign(st.now);
        return true;
    }
    if (what === "next") {
        const r = D.take(st.me, st.now);
        return r.ok ? ownDeskAct(L, st, `ohv:open:${r.id}`) : true;
    }
    if (what === "tool") {
        st.tool = st.tool === a ? "" : a;
        st.to = "";
        st.why = "";
        st.tie = [];
        return true;
    }
    if (what === "choose") {
        st.tie = st.tie.includes(a) ? st.tie.filter((x) => x !== a) : [...st.tie, a];
        return true;
    }
    if (what === "tie") {
        const r = D.tie(st.me, st.open, st.tie, st.now);
        if (r.ok) {
            st.tool = "";
            st.tie = [];
        }
        return say(r);
    }
    if (what === "untie") {
        st.sure = false;
        return say(D.untie(st.me, a, st.now));
    }
    if (what === "notall") {
        st.sure = false;
        return true;
    }
    if (what === "all") {
        const f = { label: "ohv_all", focus: "ohvAll" };
        if (a !== "yes") {
            st.sure = st.all.trim() !== "";
            return st.sure ? true : say({ ok: false, why: "empty" }, f);
        }
        const lang = L.lang.split("-")[0], r = D.answerAll(st.me, st.open, { [lang]: st.all, ...ohvPlaces(st) }, true, st.now);
        if (r.ok) {
            st.allBy = {};
            st.byLand = false;
            st.open = "";
            st.all = "";
            st.sure = false;
            st.msg = { level: "success", text: t("ohv_all_ok", { n: L.num(r.told ?? 0) }) };
            return true;
        }
        return say(r, f);
    }
    if (what === "reply") {
        const r = D.answerAsk(st.me, st.open, a, st.reply[a] ?? "", st.now);
        if (r.ok)
            delete st.reply[a];
        return say(r, { label: "sud_pr_answer", focus: `ohvReply_${a}` });
    }
    if (what === "letread") {
        st.show = !st.show;
        return true;
    }
    if (what === "outside") {
        const r = D.answerOutside(st.me, a, st.reply[a] ?? "", st.now);
        if (r.ok)
            delete st.reply[a];
        return say(r, { label: "sud_pr_answer", focus: `ohvReply_${a}` }, "sud_side_ok");
    }
    if (what === "review") {
        const r = D.review(st.me, st.open, a === "good", st.learn);
        if (r.ok) {
            st.learn = "";
            st.open = "";
        }
        return say(r, { label: "sud_review_why", focus: "ohvRead" });
    }
    if (what === "approve")
        return say(D.approveReady(st.me, a, st.now));
    if (what === "split") {
        const r = D.split(st.me, st.open, st.why, "", st.now);
        if (r.ok) {
            st.tool = "";
            st.why = "";
            D.assign(st.now);
        }
        return say(r, r.why === "empty" ? { label: "oha_split_box", focus: "ohvWhy" } : undefined);
    }
    if (what === "word")
        return say(D.giveWord(st.me, st.open, st.now + 60, st.now));
    if (what === "away") {
        const r = D.away(st.me, a, st.now);
        if (r.ok)
            D.assign(st.now);
        return say(r);
    }
    if (what === "apart" && T) {
        const now = T.notFor ?? [], r = D.keepFrom(st.me, T.id, now.includes(a) ? now.filter((x) => x !== a) : [...now, a], st.now);
        if (r.ok)
            D.assign(st.now);
        return say(r);
    }
    if (what === "wait") {
        const r = D.waitFor(st.me, st.open, st.now);
        return say(r);
    }
    if (what === "solve") {
        const r = D.solve(st.me, st.open, st.now);
        if (!r.ok)
            return say(r);
        st.open = "";
        return say(r, undefined, "sud_ok_solved");
    }
    if (what === "pass" || what === "ask") {
        const r = what === "pass" ? D.pass(st.me, st.open, st.to, st.why, st.now) : st.to.startsWith("person:") ? D.askExpert(st.me, st.open, st.to.slice(7), st.why, st.now, st.show) : D.ask(st.me, st.open, st.to, st.why, st.now);
        if (r.ok) {
            st.tool = "";
            st.why = "";
            st.show = false;
            if (what === "pass") {
                D.assign(st.now);
                st.open = "";
            }
        }
        return say(r, r.why === "empty" ? { label: "sud_side_text", focus: "ohvWhy" } : undefined, what === "pass" ? "sul_moves" : "sud_side_ok");
    }
    if (what === "note") {
        const r = D.note(st.me, st.open, st.note, st.now);
        if (r.ok) {
            st.note = "";
            st.read = T?.messages.length ?? 0;
        }
        return say(r, { label: "sud_note", focus: "ohvNote" }, "sud_ok_note");
    }
    if (what === "pickfile") {
        document.getElementById("ohvFile")?.click();
        return false;
    }
    if (what === "openfile") {
        const b = st.files.get(a), f = T?.messages.find((m) => m.file?.id === a)?.file;
        if (b && f)
            ohvKeep(f.name, b);
        return false;
    }
    if (what === "letfile" || what === "refusefile")
        return say(D.checked(st.open, a, what === "letfile" ? "warned" : "refused", st.now));
    if (what === "add") {
        st.adding = true;
        st.edit = "";
        st.gone = "";
        st.f = {};
        st.rights = ["answer"];
        st.days = [1, 2, 3, 4, 5, 6];
        st.sel = D.teams.length === 1 ? [D.teams[0].id] : [];
        return true;
    }
    if (what === "member") {
        st.sel = st.sel.includes(a) ? st.sel.filter((x) => x !== a) : [...st.sel, a];
        return true;
    }
    if (what === "cancel") {
        st.adding = false;
        st.edit = "";
        st.gone = "";
        return true;
    }
    if (what === "edit") {
        ohvFill(L, st, a);
        return true;
    }
    if (what === "gone") {
        st.gone = a;
        st.edit = "";
        st.adding = false;
        return true;
    }
    if (what === "remove") {
        const f = { people: "removePerson", teams: "removeTeam", hours: "removeHours", kinds: "removeKind", ready: "removeReady", articles: "removeArticle", rules: "removeRule", roles: "removeOwnRole", times: "removeTime", partners: "removePartner" };
        if (st.part === "signin" || st.part === "strict")
            return false;
        st.gone = "";
        const r = D[f[st.part]](st.me, a, st.now);
        if (r.ok)
            D.assign(st.now);
        return say(r, undefined, "ohv_removed");
    }
    if (what === "day") {
        const d = Number(a);
        st.days = st.days.includes(d) ? st.days.filter((x) => x !== d) : [...st.days, d].sort();
        return true;
    }
    if (what === "show") {
        const x = D.articles.find((y) => y.id === a);
        if (x)
            D.showArticle(st.me, a, !x.live, st.now);
        return true;
    }
    if (what === "rule") {
        const x = D.rules.find((y) => y.id === a);
        if (x)
            D.switchRule(st.me, a, !x.on, st.now);
        return true;
    }
    if (what === "rep") {
        st.rep = a;
        st.repEdit = false;
        st.gone = "";
        return true;
    }
    if (what === "repclose") {
        st.rep = st.repEdit && st.rep !== "new" ? st.rep : "";
        st.repEdit = false;
        return true;
    }
    if (what === "repnew") {
        st.rep = "new";
        st.repEdit = true;
        st.gone = "";
        st.f = {};
        st.split = "kind";
        st.figs = ["tickets", "in_time"];
        st.every = "";
        st.rcpt = [st.me];
        return true;
    }
    if (what === "repedit") {
        const r = D.reports.find((x) => x.id === a);
        if (r) {
            st.rep = a;
            st.repEdit = true;
            st.gone = "";
            st.f = { rname: r.name };
            st.split = r.split;
            st.figs = [...r.figures];
            st.every = r.every;
            st.rcpt = r.to.length ? [...r.to] : [st.me];
        }
        return true;
    }
    if (what === "fig") {
        st.figs = st.figs.includes(a) ? st.figs.filter((x) => x !== a) : [...st.figs, a];
        return true;
    }
    if (what === "rcpt") {
        st.rcpt = st.rcpt.includes(a) ? st.rcpt.filter((x) => x !== a) : [...st.rcpt, a];
        return true;
    }
    if (what === "repsave") {
        const name = st.f["rname"] ?? "", r = D.setReport(st.me, st.rep === "new" ? "" : st.rep, { name, split: st.split, figures: st.figs, every: st.every, to: st.every ? st.rcpt : [] }, st.now);
        if (r.ok) {
            st.rep = r.id;
            st.repEdit = false;
        }
        return say(r, name.trim() && !st.figs.length ? { label: "ohr_show", focus: "ohrFigs" } : name.trim() && r.why === "empty" ? { label: "ohr_to", focus: "ohrTo" } : { label: "ohv_name", focus: "ohrName" });
    }
    if (what === "repremove") {
        st.gone = "";
        st.rep = "";
        return say(D.removeReport(st.me, a, st.now), undefined, "ohv_removed");
    }
    if (what === "adyes")
        return say(D.useAdvice(st.me, a, st.now));
    if (what === "adno") {
        D.hush(st.me, a, st.now);
        return true;
    }
    if (what === "adgo") {
        const x = D.advice(st.me, st.now)?.find((y) => y.key === a);
        if (!x || x.what === "team")
            return true;
        st.part = OHR_GO[x.what][0];
        st.tab = "setup";
        st.adding = false;
        st.edit = "";
        st.gone = "";
        if (x.what === "hours")
            ohvFill(L, st, D.teams.find((m) => m.id === x.team).hours);
        else {
            ownDeskAct(L, st, "ohv:add");
            if (x.what === "article") {
                const r = D.ready.find((y) => y.id === x.id);
                st.f = { name: r.title };
            }
            else if (x.what === "lang")
                st.f = { lang: x.id };
        }
        return true;
    }
    if (what === "cols") {
        st.cols = !st.cols;
        return true;
    }
    if (what === "column") {
        st.view = "find";
        st.viewId = "";
        st.find = { step: a };
        st.cols = false;
        st.rows = 20;
        return true;
    }
    if (what === "land") {
        st.byLand = !st.byLand;
        return true;
    }
    if (what === "view") {
        st.view = a;
        st.rows = 20;
        st.gone = "";
        if (a === "find" && !st.viewId) {
            st.viewName = "";
            st.viewTeam = false;
            st.viewShow = [];
        }
        else
            st.viewId = "";
        return true;
    }
    if (what === "rows") {
        st.rows += 50;
        return true;
    }
    if (what === "findtick") {
        const k = a;
        if (st.find[k])
            delete st.find[k];
        else
            st.find[k] = true;
        st.rows = 20;
        return true;
    }
    if (what === "viewteam") {
        st.viewTeam = !st.viewTeam;
        return true;
    }
    if (what === "viewshow") {
        st.viewShow = st.viewShow.includes(a) ? st.viewShow.filter((x) => x !== a) : [...st.viewShow, a];
        return true;
    }
    if (what === "viewsave") {
        const r = D.setView(st.me, st.viewId, { name: st.viewName, find: st.find, team: st.viewTeam, show: st.viewShow }, st.now);
        if (r.ok) {
            st.view = r.id;
            st.viewId = "";
            st.find = { step: "open" };
        }
        return say(r, r.why === "empty" && st.viewName.trim() ? { label: "ohw_step", focus: "ohw_step" } : { label: "ohv_name", focus: "ohwName" });
    }
    if (what === "viewedit") {
        const v = D.views.find((x) => x.id === a);
        if (v) {
            st.viewId = a;
            st.view = "find";
            st.find = { ...v.find };
            st.viewName = v.name;
            st.viewTeam = v.team;
            st.viewShow = [...v.show];
        }
        return true;
    }
    if (what === "viewremove") {
        st.gone = "";
        const r = D.removeView(st.me, a, st.now);
        if (r.ok)
            st.view = "";
        return say(r, undefined, "ohv_removed");
    }
    if (what === "learned")
        return say(D.learned(st.me, a));
    if (what === "to") {
        ownDeskInput(L, st, "ohv:part", a);
        return true;
    }
    if (what === "right") {
        st.rights = st.rights.includes(a) ? st.rights.filter((x) => x !== a) : [...st.rights, a];
        return true;
    }
    if (what === "only") {
        st.only = !(st.only ?? D.signin?.only ?? true);
        return true;
    }
    if (what === "signin") {
        const r = D.setSignIn(st.me, { domain: st.f["domain"] ?? D.signin?.domain ?? "", only: st.only ?? D.signin?.only ?? true, team: st.f["newteam"] ?? D.signin?.team ?? D.teams[0].id }, st.now);
        if (r.ok) {
            st.f = {};
            st.only = null;
        }
        return say(r, { label: "ohx_domain", focus: "ohxDomain" });
    }
    if (what === "nosignin") {
        st.f = {};
        st.only = null;
        return say(D.removeSignIn(st.me, st.now), undefined, "ohv_removed");
    }
    if (what === "strict") {
        const x = ohStrict(st.rules ?? D.strict);
        x[a] = !x[a];
        st.rules = x;
        return true;
    }
    if (what === "set") {
        const S = SUPPORT_PLANS.desk.strict.sets[a], x = ohStrict({ keep_days: (st.rules ?? D.strict).keep_days });
        for (const k of S)
            x[k] = true;
        st.rules = x;
        return true;
    }
    if (what === "rulesave") {
        if (!st.rules)
            return true;
        const r = D.setStrict(st.me, st.rules, st.now);
        if (r.ok)
            st.rules = null;
        if (r.waits) {
            st.msg = { level: "info", text: t("ohx_waits") };
            return true;
        }
        return say(r);
    }
    if (what === "second_yes" || what === "second_no")
        return say(D.agree(st.me, a, what === "second_yes", st.now));
    if (what === "look") {
        const r = D.look(st.me, st.open, st.whyOpen, st.now);
        if (r.ok) {
            st.whyOpen = "";
            return true;
        }
        return say(r, { label: "ohx_why", focus: "ohxWhy" });
    }
    if (what === "take") {
        if (D.strict.second_person && !D.waits.some((x) => x.what === "take_data" && x.by === st.me && x.yes && x.till >= st.now)) {
            D.askData(st.me, st.now);
            st.msg = { level: "info", text: t("ohx_waits") };
            return true;
        }
        const all = D.takeData(st.me, st.now);
        if (all)
            ohvFile(`${L.business}.json`, JSON.stringify(all, null, 1));
        return true;
    }
    if (what === "save")
        return ohvSave(L, st);
    const clean = () => { st.adding = false; st.edit = ""; st.gone = ""; st.f = {}; };
    if (what === "trystart") {
        const r = D.tryStart(st.me, st.now);
        clean();
        st.trial = null;
        st.trying = r.ok;
        if (!OHP_PARTS.includes(st.part))
            st.part = "teams";
        return r.ok ? true : say(r);
    }
    if (what === "side") {
        clean();
        st.trying = a === "copy";
        if (st.trying && !OHP_PARTS.includes(st.part))
            st.part = "teams";
        return true;
    }
    if (what === "tryrun") {
        const r = D.tryRun(st.me, st.now);
        if ("ok" in r)
            return say(r);
        st.trial = r;
        return true;
    }
    if (what === "golive") {
        const r = D.goLive(st.me, st.now);
        if (r.ok) {
            D.assign(st.now);
            clean();
            st.trying = false;
            st.trial = null;
        }
        return say(r, undefined, "ohp_did");
    }
    if (what === "takeback") {
        const r = D.takeBack(st.me, st.now);
        if (r.ok) {
            D.assign(st.now);
            clean();
        }
        return say(r, { label: "ohv_setup", focus: "ohpBack" }, "sow_saved");
    }
    if (what === "trystop") {
        D.tryStop(st.me, st.now);
        clean();
        st.trying = false;
        st.trial = null;
        return true;
    }
    if (what === "pastticket") {
        st.tab = "work";
        return deskAct(L, st, `ohv:open:${a}`);
    }
    return false;
}
/** The form of something already there, filled with what it says now, in the reader's language where it has one. */
function ohvFill(L, st, id) {
    const D = st.D, own = (r) => r[L.lang.split("-")[0]] ?? r[L.lang] ?? Object.values(r)[0] ?? "";
    st.edit = id;
    st.gone = "";
    st.adding = false;
    const f = {};
    if (st.part === "people") {
        const p = D.person(id);
        if (!p)
            return;
        Object.assign(f, { name: p.name, role: p.own ?? p.role, lang: p.langs[0] ?? "", brand: p.brands?.[0] ?? "" });
        st.sel = [...p.teams];
    }
    else if (st.part === "roles") {
        const r = D.roles.find((x) => x.id === id);
        if (!r)
            return;
        f["name"] = r.name;
        st.rights = [...r.rights];
    }
    else if (st.part === "times") {
        const x = D.times.find((y) => y.id === id);
        if (!x)
            return;
        Object.assign(f, { twhat: x.what, twho: x.who, answer: String(x.answer), solve: String(x.solve), tfrom: x.from, tto: x.to, thours: x.hours });
    }
    else if (st.part === "teams") {
        const m = D.teams.find((x) => x.id === id);
        if (!m)
            return;
        Object.assign(f, { name: m.name, hours: m.hours, answer: String(m.answer), solve: String(m.solve) });
    }
    else if (st.part === "hours") {
        const h = D.hours.find((x) => x.id === id);
        if (!h)
            return;
        Object.assign(f, { name: h.name, from: String(h.cal.open), till: String(h.cal.close), closed: h.cal.holidays.join(", ") });
        st.days = [...h.cal.days];
    }
    else if (st.part === "kinds") {
        const k = D.kinds.find((x) => x.id === id);
        if (!k)
            return;
        Object.assign(f, { name: k.name, team: k.team, words: k.words.join(", ") });
    }
    else if (st.part === "ready") {
        const a = D.ready.find((x) => x.id === id);
        if (!a)
            return;
        Object.assign(f, { name: a.title, text: own(a.text) });
    }
    else if (st.part === "articles") {
        const a = D.articles.find((x) => x.id === id);
        if (!a)
            return;
        Object.assign(f, { name: own(a.title), text: own(a.text) });
    }
    else {
        const r = D.rules.find((x) => x.id === id);
        if (!r)
            return;
        Object.assign(f, { when: r.when, words: r.words.join(", "), then: r.then, team: r.then === "team" ? r.value : "", ready: r.then === "ready_answer" ? r.value : "" });
    }
    st.f = f;
}
function ohvSave(L, st) {
    const D = st.D, f = st.f, v = (k) => (f[k] ?? "").trim(), at = st.now, by = st.me;
    let field = { label: "ohv_name", focus: "ohvName" }, r;
    const e = st.edit;
    const lang = L.lang.split("-")[0], two = [Number(v("answer") || 240), Number(v("solve") || 1440)];
    if (st.part === "people") {
        const had = e ? D.person(e) : undefined, to = v("lang") || lang, x = { name: v("name"), teams: [...st.sel], langs: [to, ...(had?.langs ?? []).slice(1).filter((y) => y !== to)], ...(v("brand") ? { brands: [v("brand"), ...(had?.brands ?? []).slice(1).filter((y) => y !== v("brand"))] } : {}) }, role = v("role") || "helper";
        r = e ? D.setPerson(by, e, x, at) : D.addPerson(by, { id: `p${D.people.length + 1}-${at}`, role, ...x }, at);
        if (r.ok && e && e !== by && (had.own ?? had.role) !== role)
            r = D.setRole(by, e, role, at);
        if (r.ok && e)
            D.assign(at);
        if (r.why === "empty" && v("name"))
            field = { label: "sow_l_teams", focus: "ohvTeams" };
    }
    else if (st.part === "partners") {
        r = D.addPartner(by, { id: `x${D.partners.length + 1}-${at}`, name: v("name"), firm: v("firm") }, at);
        if (r.why === "empty" && v("name"))
            field = { label: "oho_firm", focus: "ohoFirm" };
    }
    else if (st.part === "times") {
        const what = v("twhat") || "customer", who = v("twho"), name = what === "country" ? who : D.tickets.find((t) => t.customer === who && t.name)?.name ?? D.times.find((y) => y.id === e)?.name ?? "", land = what === "country";
        r = D.setTime(by, e, { what, who, name, answer: Number(v("answer") || 60), solve: Number(v("solve") || 480), from: land ? "" : v("tfrom"), to: land ? "" : v("tto"), hours: land ? "" : v("thours") }, at);
        if (r.why === "hours") {
            st.msg = { level: "error", text: L.t("ohv_e_times"), fix: { label: L.t("ohv_solve_in"), focus: "ohvSolve" } };
            return true;
        }
        if (r.why === "date") {
            st.msg = { level: "error", text: L.t("oht_e_day"), fix: { label: L.t(ohDate(v("tfrom")) || !v("tfrom") ? "oht_last" : "oht_first"), focus: ohDate(v("tfrom")) || !v("tfrom") ? "ohtTo" : "ohtFrom" } };
            return true;
        }
        field = { label: land ? "oht_country" : "oht_customer", focus: "ohtWho" };
        if (r.why === "empty")
            r = { ok: false, why: "not_found" };
    }
    else if (st.part === "roles") {
        const x = { name: v("name"), rights: [...st.rights] };
        r = D.setOwnRole(by, e, x, at);
        if (r.ok)
            D.assign(at);
        if (r.why === "empty" && v("name"))
            field = { label: "ohx_rights", focus: "ohxRights" };
    }
    else if (st.part === "teams") {
        const [answer, solve] = two, x = { name: v("name"), hours: v("hours") || D.hours[0].id };
        r = solve < answer ? { ok: false, why: "hours" } : e ? D.setTeam(by, e, x, at) : D.addTeam(by, { ...x, answer, solve }, at);
        if (r.ok && e)
            r = D.setTimes(by, e, answer, solve, at);
        if (r.why === "hours") {
            st.msg = { level: "error", text: L.t("ohv_e_times"), fix: { label: L.t("ohv_solve_in"), focus: "ohvSolve" } };
            return true;
        }
    }
    else if (st.part === "hours") {
        const cal = { offset: (D.hours.find((h) => h.id === e) ?? D.hours[0]).cal.offset, days: st.days, open: Number(v("from") || 540), close: Number(v("till") || 1080), holidays: ohvWords(v("closed")) };
        r = !e ? D.addHours(by, v("name"), cal, at) : v("name") ? D.setHours(by, e, cal, at, v("name")) : { ok: false, why: "empty" };
        if (r.why === "hours")
            field = ohvWords(v("closed")).every(ohDate) ? { label: "ohv_till", focus: "ohvTill" } : { label: "ohv_closed", focus: "ohvClosed" };
    }
    else if (st.part === "kinds") {
        const x = { name: v("name"), team: v("team") || (D.teams.length === 1 ? D.teams[0].id : ""), words: ohvWords(v("words")) };
        r = e ? D.setKind(by, e, x, at) : D.addKind(by, x, at);
        if (r.why === "not_found")
            field = { label: "ohv_team", focus: "ohvTeam" };
    }
    else if (st.part === "ready" || st.part === "articles") {
        const text = { [lang]: v("text") }, title = { [lang]: v("name") };
        r = st.part === "ready" ? (e ? D.setReady(by, e, { title: v("name"), text }, at) : D.addReady(by, { title: v("name"), text }, at)) : e ? D.setArticle(by, e, { title, text }, at) : D.addArticle(by, { title, text, live: false }, at);
        if (r.why === "empty")
            field = v("name") ? { label: "ohv_text", focus: "ohvText" } : { label: "ohv_title", focus: "ohvName" };
    }
    else {
        const then = (v("then") || "tell_lead"), x = { when: (v("when") || "opened"), words: ohvWords(v("words")), then, value: then === "team" ? v("team") : then === "ready_answer" ? v("ready") : "" };
        r = e ? D.setRule(by, e, x, at) : D.addRule(by, x, at);
        field = then === "ready_answer" ? { label: "sow_l_ready_answers", focus: "ohvReadyIs" } : { label: "ohv_team", focus: "ohvTeam" };
    }
    if (r.ok) {
        st.adding = false;
        st.edit = "";
        st.f = {};
    }
    st.msg = ohvSaid(L.t, r, field);
    if (r.why === "not_found")
        st.msg = { level: "error", text: L.t("sud_pick"), fix: { label: L.t(field.label), focus: field.focus } };
    return true;
}
/** Typing and choosing; "chosen" draws again. */
export function ownDeskInput(L, st, box, value) {
    const [area, k = ""] = box.split(":");
    if (area !== "ohv")
        return "";
    if (k === "note") {
        st.note = value;
        return "typed";
    }
    if (k === "why") {
        st.why = value;
        return "typed";
    }
    if (k === "all") {
        st.all = value;
        st.sure = false;
        return "typed";
    }
    if (k === "readwhy") {
        st.learn = value;
        return "typed";
    }
    if (k.startsWith("reply_")) {
        st.reply[k.slice(6)] = value;
        return "typed";
    }
    if (k === "to") {
        st.to = value;
        return "chosen";
    }
    if (k === "part") {
        st.part = value;
        st.adding = false;
        st.edit = "";
        st.gone = "";
        st.f = {};
        st.rules = null;
        st.only = null;
        st.msg = null;
        return "chosen";
    }
    if (k === "last") {
        st.last = Number(value);
        return "chosen";
    }
    if (k === "rsplit") {
        st.split = value;
        return "chosen";
    }
    if (k === "revery") {
        st.every = value;
        return "chosen";
    }
    if (k === "keep") {
        st.rules = { ...(st.rules ?? st.D.strict), keep_days: Number(value) };
        return "chosen";
    }
    if (k === "whyopen") {
        st.whyOpen = value;
        return "typed";
    }
    if (k.startsWith("by_")) {
        st.allBy[k.slice(3)] = value;
        st.sure = false;
        return "typed";
    }
    if (k.startsWith("find_")) {
        const x = k.slice(5);
        if (value)
            st.find[x] = value;
        else
            delete st.find[x];
        st.rows = 20;
        return "chosen";
    }
    if (k === "viewname") {
        st.viewName = value;
        return "typed";
    }
    if (k === "twhat")
        st.f["twho"] = "";
    if (k === "useready") {
        const x = st.D.readyFor(value, st.open);
        if (x)
            st.draft = x;
        return "chosen";
    }
    st.f[k] = value;
    return ["name", "words", "text", "closed", "rname", "domain", "tfrom", "tto"].includes(k) ? "typed" : "chosen";
}
/** Sends the answer in the box; card numbers and codes were hidden before. True: it was kept. */
export function ownDeskSay(L, st, text) {
    const r = st.D.say(st.me, st.open, text, st.now, st.read);
    if (r.ok) {
        st.draft = "";
        st.warn = [];
        st.read = st.D.find(st.open).messages.length;
        st.msg = null;
    }
    else
        st.msg = ohvSaid(L.t, r, { label: "ch_write", focus: "chIn" });
    return r.ok;
}
/** A file the helper chose: judged here by its bytes first, so what can never go says why at once. It is checked again in the cloud, which alone
 *  shows it to the customer; `true`: it is on its way under this number. */
export function ownDeskFile(L, st, id, file) {
    const R = ATTACHMENTS, max = attachLimitMb(R, "staff", st.D.tier), r = judgeFile(R, file.name, file.head, file.size, max), pick = { label: L.t("ohv_f_add"), act: "ohv:pickfile" };
    if (r.result === "refused") {
        st.msg = { level: "error", text: r.why === "too_big" ? L.t("ohv_f_big", { n: L.num(max) }) : L.t(r.why === "empty" ? "ohv_f_empty" : "ohv_f_program"), fix: pick };
        return false;
    }
    const x = st.D.attach(st.me, st.open, { id, name: file.name, size: file.size }, st.now);
    if (!x.ok) {
        st.msg = ohvSaid(L.t, x, { label: "ohv_f_add", focus: "ohvFile" });
        return false;
    }
    st.files.set(id, file.blob);
    st.read = st.D.find(st.open).messages.length;
    st.msg = null;
    return true;
}
function ohvFile(name, text) { ohvKeep(name, new Blob([text], { type: "application/json" })); }
function ohvKeep(name, b) { const u = URL.createObjectURL(new Blob([b], { type: "application/octet-stream" })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); /* a file somebody sent is only ever saved, never opened as a page */ /* a file somebody sent is only ever saved, never opened as a page */ setTimeout(() => URL.revokeObjectURL(u), 1000); }
