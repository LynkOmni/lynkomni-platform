/** LynkStatus on screen (build section 6): the public status page, drawn only here from the working engine ts/src/statuslive.ts.
 *  One page: how things are for the reader's country, what is happening now with each dated update and what still works, planned work,
 *  and every service A to Z with its last 90 days worked from the incidents themselves. A state is always a word, never colour alone.
 *  Words live in the page's own pack with the prefix stu_. Acts are stu:<what>:<id>. */
import { HEALTH_DESK } from "./healthdesk.generated.js";
import { STATUS, STATUS_SERVICES } from "./status.generated.js";
import { stPercent, stWorks } from "./statuslive.js";
import type { ScFigure, ScMonth } from "./scorelive.js";
import type { SgFigure } from "./statussignals.js";
import type { LiveStatus, StIncident, StPlanned, StState } from "./statuslive.js";
import { nameById, nameLabel } from "./names.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";

export interface StuLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string;
  /** A minute as a time in the reader's zone (with its day when it is not today). */
  time: (minute: number) => string;
  /** A day number (minute / 1440) as a date. */
  date: (day: number) => string;
  /** A month such as 2026-12, written out in the reader's language. */
  month?: (m: string) => string;
  lang: string; country: string; countryName: string;
  /** A country code as its name, for an incident limited to some countries. */
  countryOf: (code: string) => string;
  /** Whole milliseconds, written out in the reader's language. */
  ms: (n: number) => string;
}
export interface StuState { account: string; open: string; asking: string; online: boolean; at: number; figures: readonly { figure: SgFigure; ms: number | null; at: number | null }[]; score?: readonly ScMonth[]; months?: boolean; /** The parts of LynkMedix open to real patients in the reader's country (catalog/health-desk.v1.json parts); none while its rules are not confirmed. */ health?: readonly string[] }

const stuChip = (L: StuLook, s: StState | "none"): string => `<span class="stu-chip stu-${s}">${L.esc(L.t(`stu_s_${s}`))}</span>`;
const stuName = (L: StuLook, id: string): string => nameLabel(nameById(id) ?? id, L.t);
const stuList = (L: StuLook, items: readonly string[]): string => `<ul class="stu-ul">${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;

/** Tell me about this: the three free ways, or Stop once the reader follows it. */
function stuFollow(S: LiveStatus, L: StuLook, st: StuState, scope: "service" | "country" | "incident", id: string): string {
  const key = `${scope}:${id}`;
  if (S.isFollowing(st.account, scope, id)) return `<p class="stu-note" role="status">${L.esc(L.t("stu_following"))}</p><div class="stu-btns"><button type="button" data-act="stu:stop:${L.esc(key)}">${L.esc(L.t("stu_stop"))}</button></div>`;
  if (st.asking !== key) return `<div class="stu-btns"><button type="button" data-act="stu:ask:${L.esc(key)}"${st.online ? "" : ` disabled data-why="${L.esc(L.t("stu_offline"))}"`}>${L.esc(L.t("stu_follow"))}</button></div>`;
  return `<p class="stu-note">${L.esc(L.t("stu_follow_note"))}</p><div class="stu-btns">${STATUS.follow.channels.map((c) => `<button type="button" data-act="stu:by:${c}:${L.esc(key)}">${L.esc(L.t(`stu_by_${c}`))}</button>`).join("")}</div>`;
}

function stuIncident(S: LiveStatus, L: StuLook, st: StuState, i: StIncident): string {
  const span = i.spans[i.spans.length - 1]!, over = i.step === "resolved";
  const where = i.countries.length === 0 ? L.t("stu_everywhere") : i.countries.map(L.countryOf).join(", ");
  const facts = [
    `<dt>${L.esc(L.t("stu_affects"))}</dt><dd>${stuList(L, i.services.map((s) => stuName(L, s)))}</dd>`,
    `<dt>${L.esc(L.t("stu_where"))}</dt><dd>${L.esc(where)}</dd>`,
    i.partner ? `<dt>${L.esc(L.t("stu_partner"))}</dt><dd>${L.esc(L.t(`stu_p_${i.partner}`))}</dd>` : "",
    `<dt>${L.esc(L.t("stu_works"))}</dt><dd>${stuList(L, stWorks(i.kind, i.partner).map((w) => L.esc(L.t(`stu_w_${w}`))))}</dd>`,
  ].join("");
  const ups = i.updates.filter((u) => u.step !== "suggested").map((u) => `<li><span class="stu-when">${L.esc(L.time(u.at))}</span> <strong>${L.esc(L.t(`stu_step_${u.step}`))}</strong> ${stuChip(L, u.step === "resolved" ? "normal" : u.state)}</li>`).reverse().join("");
  const due = S.reviewDue(st.at).find((d) => d.id === i.id);
  const review = i.review
    ? `<section class="stu-review"><h3>${L.esc(L.t("stu_review"))} <span class="stu-sample">${L.esc(L.t("stu_sample"))}</span></h3><dl class="stu-dl">${STATUS.review.parts.map((p) => `<dt>${L.esc(L.t(`stu_r_${p}`))}</dt><dd>${L.esc(i.review![p])}</dd>`).join("")}</dl></section>`
    : due ? `<p class="stu-note">${L.esc(L.t("stu_review_due", { day: L.date(Math.floor(due.due / STATUS.history.day_minutes)) }))}</p>` : "";
  return `<article class="stu-card" data-incident="${L.esc(i.id)}"><div class="stu-top"><h3>${L.esc(L.t(`stu_k_${i.kind}`))}</h3>${stuChip(L, over ? "normal" : span.state)}</div>
    <p class="stu-note">${L.esc(L.t("stu_started", { time: L.time(i.from) }))}${i.to !== null ? ` · ${L.esc(L.t("stu_ended", { time: L.time(i.to) }))}` : ""}</p>
    <dl class="stu-dl">${facts}</dl><h4>${L.esc(L.t("stu_updates"))}</h4><ol class="stu-ups">${ups}</ol>${review}${stuFollow(S, L, st, "incident", i.id)}</article>`;
}

function stuPlanned(S: LiveStatus, L: StuLook, p: StPlanned, at: number): string {
  const ps = S.plannedState(p, at);
  return `<article class="stu-card"><div class="stu-top"><h3>${L.esc(L.t("stu_window", { from: L.time(p.from), to: L.time(p.to) }))}</h3><span class="stu-chip stu-${ps === "running_late" ? "slow" : ps === "in_progress" ? "planned_work" : "none"}">${L.esc(L.t(`stu_pw_${ps}`))}</span></div>
    ${stuList(L, p.services.map((s) => stuName(L, s)))}${p.urgent ? `<p class="stu-note">${L.esc(L.t("stu_urgent"))}</p>` : ""}</article>`;
}

/** One service opened in place: its last 90 days as counts by state, the days that were not normal, and its share of minutes. */
function stuService(S: LiveStatus, L: StuLook, st: StuState, id: string): string {
  const h = S.history(id, L.country, st.at);
  const count = (s: StState | "none"): number => h.days.filter((d) => (s === "none" ? !d.known : d.known && d.state === s)).length;
  const rows = ([...STATUS.states, "none"] as (StState | "none")[]).map((s) => ({ s, n: count(s) })).filter((r) => r.n > 0)
    .map((r) => `<li>${stuChip(L, r.s)} <span>${L.esc(L.t("stu_days", { n: r.n }))}</span></li>`).join("");
  const odd = h.days.filter((d) => d.known && d.state !== "normal").reverse().map((d) => `<li><span class="stu-when">${L.esc(L.date(d.day))}</span> ${stuChip(L, d.state)}</li>`).join("");
  return `<div class="stu-detail"><h4>${L.esc(L.t("stu_history"))}</h4>
    <p class="stu-share">${L.esc(h.shareBp === null ? L.t("stu_no_share") : L.t("stu_share", { percent: stPercent(h.shareBp) }))}</p>
    <ul class="stu-tally">${rows}</ul>${odd ? `<h4>${L.esc(L.t("stu_other_days"))}</h4><ul class="stu-tally">${odd}</ul>` : ""}
    <p class="stu-note">${L.esc(L.t("stu_history_note"))}</p>${stuFollow(S, L, st, "service", id)}</div>`;
}

/** Everything the reader follows, in one place, each with one tap to stop. Nothing is shown before they follow something. */
function stuMine(S: LiveStatus, L: StuLook, st: StuState): string {
  const mine = S.follows.filter((f) => f.account === st.account); if (mine.length === 0) return "";
  const label = (f: (typeof mine)[number]): string => { const i = f.scope === "incident" ? S.incidents.find((x) => x.id === f.id) : undefined; return f.scope === "service" ? stuName(L, f.id) : L.esc(i ? L.t(`stu_k_${i.kind}`) : L.countryOf(f.id)); };
  return `<section class="stu-sec"><h2>${L.esc(L.t("stu_mine"))}</h2><ul class="stu-list">${mine.map((f) => `<li class="stu-row stu-mine"><span class="stu-nm"><strong>${label(f)}</strong> <span class="stu-note">${L.esc(L.t(`stu_by_${f.channel}`))}</span></span><button type="button" data-act="stu:stop:${L.esc(`${f.scope}:${f.id}`)}">${L.esc(L.t("stu_stop"))}</button></li>`).join("")}</ul></section>`;
}
/** The public scorecard: how well LynkOmni kept its own promises, the newest month first, the earlier ones on request. A missed month stays. */
function stuScore(L: StuLook, st: StuState): string {
  const all = st.score ?? [], shown = st.months ? all : all.slice(0, 1); if (all.length === 0) return "";
  const said = (f: ScFigure): string => (f.state === "none" ? L.t("stu_sc_none") : f.state === "few" ? L.t("stu_sc_few") : L.t("stu_sc_kept", { kept: f.kept, n: f.due, percent: stPercent(f.shareBp) }));
  const month = (m: ScMonth): string => `<article class="stu-card" data-month="${m.month}"><h3>${L.esc(L.month ? L.month(m.month) : m.month)}</h3><dl class="stu-kept">${STATUS.scorecard.measures.map((x) => `<dt>${L.esc(L.t(`stu_sc_m_${x.id}`))}</dt><dd>${L.esc(said(m.figures[x.id]))}</dd>`).join("")}<dt>${L.esc(L.t("stu_sc_working"))}</dt><dd>${L.esc(m.workingBp === null ? L.t("stu_no_share") : `${stPercent(m.workingBp)}%`)}</dd></dl></article>`;
  return `<section class="stu-sec" id="scorecard"><h2>${L.esc(L.t("stu_sc_title"))}</h2><p class="stu-note">${L.esc(L.t("stu_sc_note"))}</p>${shown.map(month).join("")}${all.length > 1 ? `<div class="stu-btns"><button type="button" data-act="stu:months" aria-expanded="${st.months === true}">${L.esc(L.t(st.months ? "stu_sc_less" : "stu_sc_more"))}</button></div>` : ""}</section>`;
}
const STU_HEALTH: Readonly<Record<(typeof HEALTH_DESK.parts)[number]["id"], string>> = { record: "hl_record", send_prescription: "hl_send_prescription", delivery: "hl_delivery", online_pharmacy: "hl_online_pharmacy", video: "hl_video", listening: "hl_listening", plan_calls: "hl_plan_calls", insurers: "hl_insurers", suppliers: "hl_suppliers" };
/** LynkMedix in the reader's country: each part, open or coming. */
function stuHealth(L: StuLook, st: StuState): string {
  if (!st.health) return ""; const open = st.health, xs = sortedOptions(HEALTH_DESK.parts.map((p) => ({ value: p.id, label: L.t(STU_HEALTH[p.id]) })), L.lang).rest;
  return `<section class="stu-sec" id="medix"><h2>${L.esc(L.t("stu_hl_title", { country: L.countryName }))}</h2><p class="stu-note">${L.esc(L.t("stu_hl_note"))}</p><ul class="stu-list" data-order="alpha">${xs.map((x) => `<li class="stu-row stu-mine" data-label="${L.esc(x.label)}"><span class="stu-nm"><strong>${L.esc(x.label)}</strong></span><span class="stu-chip stu-${open.includes(x.value) ? "normal" : "none"}">${L.esc(L.t(open.includes(x.value) ? "stu_hl_open" : "stu_hl_soon"))}</span></li>`).join("")}</ul></section>`;
}
/** The whole public page. Offline, the host hands in the last engine it received and st.online false. */
export function statusPageHtml(S: LiveStatus, L: StuLook, st: StuState): string {
  const overall = S.overall(L.country, st.at), now = S.open(L.country, st.at), planned = S.upcoming(L.country, st.at);
  const names = sortedOptions(STATUS_SERVICES.map((x) => ({ value: x.id, label: nameById(x.id) ?? x.id })), L.lang).rest;
  const list = names.map((o) => {
    const state = S.stateOf(o.value, L.country, st.at), open = st.open === o.value;
    return `<li class="stu-row"><button type="button" class="stu-svc" data-act="stu:open:${L.esc(o.value)}" aria-expanded="${open}"><span class="stu-nm">${stuName(L, o.value)}</span>${stuChip(L, state)}</button>${open ? stuService(S, L, st, o.value) : ""}</li>`;
  }).join("");
  return `${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("stu_offline") })}
    <section class="stu-over stu-${overall}" role="status"><p class="stu-big">${L.esc(L.t(overall === "normal" ? "stu_all_normal" : "stu_some"))}</p>
      <p class="stu-note">${L.esc(L.t("stu_for", { country: L.countryName }))} · ${L.esc(L.t("stu_checked", { time: L.time(st.at) }))}</p>${stuFollow(S, L, st, "country", L.country)}</section>
    <section class="stu-sec"><h2>${L.esc(L.t("stu_now"))}</h2>${now.length ? now.map((i) => stuIncident(S, L, st, i)).join("") : `<p class="stu-empty">${L.esc(L.t("stu_none_now"))}</p>`}</section>
    ${stuMine(S, L, st)}
    <section class="stu-sec"><h2>${L.esc(L.t("stu_planned"))}</h2>${planned.length ? planned.map((p) => stuPlanned(S, L, p, st.at)).join("") : `<p class="stu-empty">${L.esc(L.t("stu_none_planned"))}</p>`}</section>
    <section class="stu-sec"><h2>${L.esc(L.t("stu_services"))}</h2><p class="stu-note">${L.esc(L.t("stu_services_note"))}</p><ul class="stu-list">${list}</ul></section>
    ${stuHealth(L, st)}
    <section class="stu-sec"><h2>${L.esc(L.t("stu_figures"))}</h2><p class="stu-note">${L.esc(L.t("stu_figures_note"))}</p><div class="stu-card"><dl class="stu-dl">${st.figures.map((f) => `<dt>${L.esc(L.t(`stu_fig_${f.figure}`))}</dt><dd>${L.esc(f.ms === null ? L.t("stu_not_measured") : `${L.ms(f.ms)} · ${L.t("stu_checked", { time: L.time(f.at!) })}`)}</dd>`).join("")}</dl></div></section>${stuScore(L, st)}`;
}

/** The page's acts. Returns true when something changed and the page should be drawn again. */
export function statusAct(S: LiveStatus, st: StuState, act: string): boolean {
  const [, what = "", a = "", b = "", c = ""] = act.split(":");
  if (what === "open") { st.open = st.open === a ? "" : a; st.asking = ""; return true; }
  if (what === "months") { st.months = !st.months; return true; }
  if (what === "ask") { st.asking = `${a}:${b}`; return true; }
  if (what === "by" && (b === "service" || b === "country" || b === "incident")) { S.follow(st.account, b, c, a, st.at); st.asking = ""; return true; }
  if (what === "stop" && (a === "service" || a === "country" || a === "incident")) { S.unfollow(st.account, a, b); return true; }
  return false;
}
