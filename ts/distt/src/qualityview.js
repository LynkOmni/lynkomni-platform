/** LynkAssist's quality desk on screen (build section 12, table 75.9), a part of LynkOmni's Control Center, drawn only here on
 *  ts/src/assistquality.ts: what could harm someone, whether a new version may go out, the answers people read, the scores and the safety
 *  switches. Words aq_ and cp_ (the page's own pack) and aw_ (web/assist). Acts are aq:<what>:<value>. */
import { aqCard, aqLanguageOk, aqMay, aqSkill } from "./assistquality.js";
import { TRUST } from "./assisttrust.generated.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { RY_MODELS } from "./riandesk.js";
export const newAqView = (countries = []) => ({ by: "service", asking: false, kind: "service", what: "", f: {}, msg: null, countries });
/** Every area of catalog/assist.v1.json: a Lynk name (catalog/names.v1.json id) or a word (tests/test_assist_quality.py keeps them the same). */
export const AQ_NAME = { attendance: "attend", betting: "bet", blog: "blog", booking: "booking", cards: "vcard", checks: "check", developers: "dev", essential: "essential", exchange: "exchange", feedback: "feedback", files: "files", gates: "gate", learning: "academy", market: "market", motion: "motion", movement: "map", office: "ops", projects: "project", protection: "guard", queue: "queue", school: "school", selling: "pos", stock: "stock", survey: "survey", voting: "vote", tracking: "trace", work: "hr" };
export const AQ_WORD = { account: "aq_s_account", agent: "aq_s_agent", billing: "aq_s_billing", cash: "aq_s_cash", connect: "aq_s_connect", devices: "aq_s_devices", emulators: "aq_s_emulators", money: "aq_s_money", navigation: "aq_s_menus", notifications: "aq_s_notifications", orders: "aq_s_orders", safety: "aq_s_safety", security: "aq_s_security", shifts: "aq_s_shifts" };
const AQ_FIGURE = [["solved_alone", "aq_alone"], ["wrong", "aq_wrong"], ["hand_overs", "aq_over"], ["that_is_wrong", "aq_said"], ["satisfaction", "aq_happy"]];
const AQ_REASON = { fact: "aw_r_fact", old: "aw_r_old", other: "aw_r_other", hard: "aw_r_hard", unsafe: "aw_r_unsafe" };
const aqNum = (L, n) => new Intl.NumberFormat(L.lang).format(n);
/** One decimal: a good figure down and a bad one up, like the score itself. */
const aqShare = (L, bp, m) => new Intl.NumberFormat(L.lang, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format((TRUST.quality.metrics[m] === "up" ? Math.floor(bp / 10) : Math.ceil(bp / 10)) / 1000);
const aqBtn = (L, act, word, cls = "btn ghost") => `<button type="button" class="${cls}" data-act="${L.esc(act)}">${L.esc(L.t(word))}</button>`;
/** What a switch turns off, in the reader's words. */
export function aqWhat(L, target) {
    const [kind = "", id = ""] = target.split(":");
    if (target === "all")
        return L.t("aq_all");
    if (kind === "language")
        return L.language(id);
    if (kind === "country")
        return L.country(id);
    if (kind === "model")
        return `LynkRian ${id[0].toUpperCase()}${id.slice(1)}`;
    return AQ_NAME[target] ? L.name(AQ_NAME[target]) : L.t(AQ_WORD[target] ?? "aq_all");
}
function aqReadHtml(Q, L, st) {
    const { t, esc } = L, left = Q.toRead(), x = left[0];
    const body = !x ? `<p>${esc(t("aq_read_none"))}</p>` : `<p class="cc-meta"><span class="cc-chip">${esc(aqWhat(L, x.service))}</span><span class="cc-chip">${esc(L.language(x.language))}</span></p>
    <p lang="${esc(x.language)}"><strong>${esc(x.question)}</strong></p><p lang="${esc(x.language)}">${esc(x.sentences.join(" "))}</p>
    ${st.asking ? `<div role="group" aria-label="${esc(t("aw_ask"))}" class="cc-list-gap"><p><strong>${esc(t("aw_ask"))}</strong></p><div class="cc-acts">${TRUST.wrong.reasons.map((r) => aqBtn(L, `aq:say:${r}`, AQ_REASON[r])).join("")}</div></div>`
        : `<div class="cc-acts">${aqBtn(L, "aq:right", "aw_right", "btn")}${aqBtn(L, "aq:ask", "aw_btn")}</div>`}`;
    return `<section class="cc-block"><h2>${esc(t("aq_read", { n: aqNum(L, left.length) }))}</h2>${body}<p class="cc-small">${esc(t("aq_read_rule"))}</p></section>`;
}
function aqScoreHtml(Q, L, st) {
    const { t, esc } = L, rows = st.by === "service" ? Q.services : Q.languages, id = (x) => (st.by === "service" ? x : `language:${x}`);
    const cards = menuOrder(rows.map((r) => ({ id: r.id, label: aqWhat(L, id(r.id)), row: r })), L.lang);
    const figure = (c) => ([m, w]) => {
        const now = c.now[m], b = c.before[m];
        if (now === undefined)
            return `<li class="cp-row"><span>${esc(t(w))}</span><span>${esc(t("cp_few"))}</span></li>`;
        return `<li class="cp-row"><span>${esc(t(w))}</span><strong>${esc(aqShare(L, now, m))}</strong>${b === undefined ? "" : `<span>${esc(t("cp_before", { n: aqShare(L, b, m) }))}</span>`}${c.worse.includes(m) ? `<span class="cp-state" data-state="look">${esc(t("aq_worse"))}</span>` : ""}</li>`;
    };
    const note = (x) => {
        if (st.by === "language")
            return t(aqLanguageOk(x.row.now) ? "aq_lang_ok" : "aq_lang_no");
        const s = Q.skills[x.id];
        return !s ? "" : aqSkill(s) === "act" ? t("aq_acts") : t("aq_suggests", { n: aqNum(L, s.runs), of: aqNum(L, TRUST.quality.new_skill.act_after.runs) });
    };
    return `<section class="cc-scores"><h2>${esc(t("aq_scores"))}</h2><label class="field" for="aq_by"><span>${esc(t("cc_split"))}</span><select id="aq_by" data-in="aq:by"><option value="service"${st.by === "service" ? " selected" : ""}>${esc(t("aq_service"))}</option><option value="language"${st.by === "language" ? " selected" : ""}>${esc(t("cc_s_language"))}</option></select></label>
    ${cards.length ? `<div class="cc-cards">${cards.map((x) => { const c = aqCard(x.row), n = note(x); return `<section class="cc-block"><h3>${esc(x.label)}</h3>${c.state === "few" ? `<p>${esc(t("cp_few"))}</p>` : `<ul class="cc-rows">${AQ_FIGURE.map(figure(c)).join("")}</ul>`}${n ? `<p class="cc-small">${esc(n)}</p>` : ""}</section>`; }).join("")}</div>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}</section>`;
}
function aqSwitchHtml(Q, L, st, me, role) {
    const { t, esc } = L, S = Q.switches, box = (k) => `<label class="field" for="aq_${esc(k)}"><span>${esc(t("aw_why"))}</span><input id="aq_${esc(k)}" data-in="aq:${esc(k)}" value="${esc(st.f[k] ?? "")}" placeholder="${esc(t("aw_hint"))}" autocomplete="off"></label>`;
    const offs = [...S.off_].map(([k, x]) => `<li class="aq-off"><p><strong>${esc(aqWhat(L, k))}</strong> · ${esc(L.person(x.who))}, ${esc(L.day(x.at))}</p><p>${esc(x.why)}</p>${!aqMay(role, "on") || x.who === me ? `<p class="cc-small">${esc(t("aq_other"))}</p>` : `<div class="cc-form">${box(`on~${k}`)}${aqBtn(L, `aq:on:${k}`, "aq_btn_on")}</div>`}</li>`);
    const kinds = [["service", "aq_service"], ["language", "cc_s_language"], ["country", "cc_s_country"], ["model", "rd_model"], ["all", "aq_all"]];
    const list = st.kind === "service" ? [...Object.keys(AQ_NAME), ...Object.keys(AQ_WORD)] : st.kind === "language" ? Q.languages.map((x) => `language:${x.id}`) : st.kind === "model" ? RY_MODELS.map((x) => `model:${x}`) : st.countries.map((x) => `country:${x}`);
    const which = st.kind === "all" ? "" : `<label class="field" for="aq_what"><span>${esc(t(kinds.find((k) => k[0] === st.kind)[1]))}</span><select id="aq_what" data-in="aq:what"><option value="">${esc(t("aq_choose"))}</option>${menuOrder(list.filter((x) => !S.off_.has(x)).map((x) => ({ id: x, label: aqWhat(L, x) })), L.lang).map((x) => `<option value="${esc(x.id)}"${x.id === st.what ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>`;
    return `<section class="cc-block"><h2>${esc(t("aq_switches"))}</h2>${offs.length ? `<ul class="aq-offs">${offs.join("")}</ul>` : `<p>${esc(t("aq_none_off"))}</p>`}
    <div class="cc-form"><label class="field" for="aq_kind"><span>${esc(t("aq_what"))}</span><select id="aq_kind" data-in="aq:kind">${kinds.map(([k, w]) => `<option value="${k}"${k === st.kind ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>${which}${box("off")}${aqBtn(L, "aq:off", "aq_btn_off", "btn danger")}</div></section>`;
}
function aqServerHtml(R, L, st, role) {
    const { t, esc } = L, now = R.ceiling.now(R.month), state = R.ceiling.state(R.month), money = (c) => new Intl.NumberFormat(L.lang, { style: "currency", currency: R.currency }).format(c / 100);
    const line = state === "none" ? noticeHtml(t, { level: "info", text: t("rd_none") }) : `<p><strong>${esc(t("rd_used", { used: money(now.used), limit: money(now.limit) }))}</strong></p><progress max="${Math.max(1, now.limit)}" value="${Math.min(now.used, Math.max(1, now.limit))}" aria-label="${esc(t("rd_title"))}"></progress>${state === "fine" ? "" : noticeHtml(t, { level: "warning", text: t(state === "near" ? "rd_near" : "rd_reached") })}`;
    const form = role !== "owner" ? `<p class="cc-small">${esc(t("rd_owner"))}</p>` : `<div class="cc-form"><label class="field" for="aq_limit"><span>${esc(t("rd_most", { currency: R.currency }))}</span><input id="aq_limit" data-in="aq:limit" inputmode="numeric" value="${esc(st.f["limit"] ?? "")}" placeholder="500" autocomplete="off"></label>${aqBtn(L, "aq:limit", "rd_set", "btn")}</div>`;
    return `<section class="cc-block"><h2>${esc(t("rd_title"))}</h2>${line}${form}</section>`;
}
export function qualityDeskHtml(Q, L, st, me, role, server = null) {
    if (!aqMay(role, "read"))
        return "";
    const { t } = L, r = Q.release(), harm = Q.harm(), worse = [...new Set([...Q.services.filter((x) => aqCard(x).state === "worse").map((x) => aqWhat(L, x.id)), ...Q.languages.filter((x) => aqCard(x).state === "worse").map((x) => aqWhat(L, `language:${x.id}`))])];
    return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}<section class="cc-alerts" aria-label="${L.esc(t("cc_alerts"))}">${harm.map((x) => noticeHtml(t, { level: "error", text: t("aq_harm", { service: aqWhat(L, x) }), fix: { label: t("aq_btn_off"), act: `aq:pick:${x}` } })).join("")}
    ${r.go ? noticeHtml(t, { level: "success", text: t("aq_go") }) : noticeHtml(t, { level: "warning", text: t("aq_hold", { what: new Intl.ListFormat(L.lang, { type: "conjunction" }).format(worse) }), how: t("aq_hold_how") })}</section>
    ${server ? aqServerHtml(server, L, st, role) : ""}${aqReadHtml(Q, L, st)}${aqScoreHtml(Q, L, st)}${aqSwitchHtml(Q, L, st, me, role)}`;
}
/** Typing and choosing; "chosen" asks for a new drawing. */
export function qualityInput(st, k, v) {
    const m = /^aq:(.+)$/.exec(k);
    if (!m)
        return "";
    if (m[1] === "by") {
        st.by = v === "language" ? "language" : "service";
        return "chosen";
    }
    if (m[1] === "what") {
        st.what = v;
        return "typed";
    }
    if (m[1] === "kind") {
        st.kind = v;
        st.what = "";
        return "chosen";
    }
    st.f[m[1]] = v;
    return "typed";
}
/** The page's acts. said: hands a wrong answer on to the people who correct answers (ts/src/wronglive.ts report). */
export function qualityAct(Q, st, L, me, role, online, now, act, said, server = null) {
    const { t } = L, [area, what = ""] = act.split(":"), rest = act.split(":").slice(2).join(":");
    if (area !== "aq")
        return false;
    const say = (r, box) => { st.msg = r === "reason" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: `aq_${box}` } } : r === "target" ? { level: "error", text: t("aq_choose"), fix: { label: t("aq_what"), focus: "aq_what" } } : r === "bar" ? { level: "warning", text: t("aq_lang_no"), how: t("aq_hold_how") } : { level: "info", text: t("aq_other") }; };
    st.msg = null;
    if (what === "ask") {
        st.asking = true;
        return true;
    }
    if (what === "pick") {
        st.kind = "service";
        st.what = rest;
        st.msg = { level: "info", text: t("aw_why"), fix: { label: aqWhat(L, rest), focus: "aq_off" } };
        return true;
    }
    if (!online) {
        st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") };
        return true;
    }
    if (what === "right" || what === "say") {
        const x = Q.toRead()[0];
        if (!x)
            return false;
        const v = what === "right" ? "right" : rest;
        if (Q.read(role, x.id, v) !== "")
            return false;
        st.asking = false;
        if (v !== "right") {
            said(x.id, v);
            st.msg = { level: "success", text: t("aq_sent") };
        }
        return true;
    }
    if (what === "limit" && server) {
        const whole = (st.f["limit"] ?? "").trim().replace(/\p{Nd}/gu, (d) => String((d.codePointAt(0) - [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xbe6, 0xe50].filter((z) => z <= d.codePointAt(0)).at(-1)) % 10)), r = server.ceiling.set(me, role, /^[0-9]{1,9}$/.test(whole) ? Number(whole) * 100 : NaN, new Date(now).toISOString().slice(0, 10));
        st.msg = r === "" ? { level: "success", text: t("rd_done") } : { level: "error", text: t(r === "role" ? "rd_owner" : "rd_whole"), fix: { label: t("rd_set"), focus: "aq_limit" } };
        if (r === "")
            st.f["limit"] = "";
        return true;
    }
    if (what === "off") {
        const it = st.kind === "all" ? "all" : st.what, r = Q.switches.off(me, role, it, st.f["off"] ?? "", now);
        if (r === "already")
            return false;
        if (r)
            say(r, "off");
        else {
            st.msg = { level: "success", text: t("aq_off_done", { what: aqWhat(L, it) }) };
            st.what = "";
            delete st.f["off"];
        }
        return true;
    }
    if (what === "on") {
        const lang = Q.languages.find((x) => `language:${x.id}` === rest), k = `on~${rest}`, r = Q.switches.on(me, role, rest, st.f[k] ?? "", !!lang && aqLanguageOk(lang.now));
        if (r)
            say(r, k);
        else {
            st.msg = { level: "success", text: t("aq_on_done", { what: aqWhat(L, rest) }) };
            delete st.f[k];
        }
        return true;
    }
    return false;
}
