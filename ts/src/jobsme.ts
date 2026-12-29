/** LynkJobs on a person's own side (build section 8B): find a job, see why it fits, apply, follow every application, shifts and
 *  freelance work, the work passport and the profile. Drawn only here, on the engines jobslive.ts, jobseek.ts and jobwork.ts; the
 *  page that shows it holds no rule. Nobody pays to find work. A match is always said in words, never as a number about a person.
 *  Without internet the last seen jobs stay readable and an application waits on the phone, shown as queued. Words jo_ in web/jobs;
 *  acts jo:<what>:<id>; boxes jo:<name>. */
import { JOBS } from "./jobs.generated.js";
import type { JbApp, JbFile, JbJob, JbOffer, JbShares, JbRes, LiveJobs } from "./jobslive.js";
import type { JsProfile, LiveSeek } from "./jobseek.js";
import type { JwShift, JwTake, JwWork, LiveWork } from "./jobwork.js";
import { juBtn, juCard, juP, juPay, juPlace, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";
import { jfAlerts, jfAsked, jfBusiness, jfChoices, jfGuide, jfHidden, jfLook, jfRateWork, jfSame, jfWishDone, jfWished, jfWishes } from "./jobsfind.js";
import type { JyTime } from "./jobsway.js";
import { jcLang, jcLine } from "./jobsgave.js";
import { jcApply, jcDoc, jcMine, jcMore, jcOffer, jcPast, jcTimes, jcTyped } from "./jobscv.js";
import { jqAsked, jqFollows, jqGroup, jqGroups, jqLearn, jqPractice, jqProve, jqRefs } from "./jobsmore.js";
import type { JqLearn } from "./jobsmore.js";
import type { OutDoc } from "./outputs.js";
import { jnDraft } from "./jobsnote.js";
import { noticeHtml } from "./errorbox.js";
import { sendListHtml } from "./sendcheck.js";
import { menuOrder } from "./navigation.js";

export const JM_TABS = ["find", "apps", "work", "passport", "me"] as const;
export type JmTab = (typeof JM_TABS)[number];
export interface JmLook extends JuLook { km: (metres: number) => string;
  chip: (s: "queued" | "sent" | "confirmed") => string;
  /** Seconds the place is ahead of UTC: hours worked are typed in the place's own time. */
  ahead: number;
  /** Pay as the person types it, in the money of the country they look in; whole numbers in any script; and a kept amount back as typed. */
  currency: string; amount: (text: string, currency: string) => number | null; whole: (text: string) => number | null; typed: (minor: number, currency: string) => string;
  dir: "ltr" | "rtl"; /** Prints the CV or saves it as a file, on this device. */ out?: (d: OutDoc, kind: "print" | "pdf" | "docx") => void;
  /** Countries a person can choose, and a town as a place on LynkMap; null when it is not known. */
  countries: readonly string[]; place?: (town: string, country: string) => { lat: number; lon: number } | null;
  /** Courses and tests for a skill in LynkAcademy, and the way to one. */
  learn?: (skill: string) => JqLearn[]; openLearn?: (id: string) => void;
  /** The account behind a @username, as it shows itself; null when there is none. */
  who?: (handle: string) => { id: string; name: string } | null;
  /** Languages a person can add. */
  langs: readonly string[];
  /** The country a new profile starts from; the person changes it. */
  here: string;
  /** How long the way to a job takes from the person's home, worked out on this device from LynkMap's roads; not there without them. */
  way?: (j: JbJob) => JyTime[];
  /** The one map (ts/src/jobsmap.ts): the jobs that fit, and the way to the open one; not there without LynkMap. */
  map?: { any: () => boolean; list: () => string; way: () => string };
  /** Hands an interview to the person's own calendar, and lets the person sign the offer letter in LynkFiles; not there, not shown. */
  calendar?: (meet: string) => void; letter?: { state: (offer: string) => "none" | "waits" | "signed"; sign: (offer: string) => JbRes };
  /** The report form for this job, handed in by the page; empty while closed. */
  report?: (id: string) => string }
export interface JmState { person: string; tab: JmTab; open: string; q: string; kind: string; remote: boolean; mine: boolean; map: boolean; only: string[]; /** Choices for finding work, each as typed. */ f: Record<string, string>; /** The business whose page is open. */ biz: string; stars: number; said: string; bid: string; /** The CV file chosen for the open job. */ cv: JbFile | null; way: string; answers: Record<string, string>; read: boolean; missing: string[]; more: string; words: string; to: string; days: string; pick: string[]; hours: { from: string; to: string };
  note: { ok: boolean; key: string } | null; queue: { job: string; answers: Record<string, string>; read: string | null; more: Pick<JbShares, "letter" | "file"> }[] }
export const newJmState = (person: string, tab: JmTab = "find"): JmState => ({ person, tab, open: "", q: "", kind: "", remote: false, mine: false, map: false, only: [], f: {}, biz: "", stars: 0, said: "", bid: "", cv: null, way: "", answers: {}, read: false, missing: [], more: "", words: "", to: "", days: "14", pick: [], hours: { from: "", to: "" }, note: null, queue: [] });
export interface JmEngines { H: LiveJobs; S: LiveSeek; W: LiveWork }

const jmBtn = juBtn, jmP = juP, jmRow = juRow, jmCard = juCard, jmPay = juPay, jmPlace = juPlace;
const jmEmpty = (L: JmLook, key: string, act = "", label = ""): string => jmCard(jmP(L, L.t(key), "") + (act ? jmRow([jmBtn(L, act, label, "jo-main")]) : ""));
const jmBox = (L: JmLook, id: string, key: string, name: string, value: string, hint: string, area = false): string => `<label class="jo-field" for="${id}"><span>${L.esc(L.t(key))}</span>${area ? `<textarea id="${id}" rows="3" data-in="jo:${name}" data-draft="jobs:${name}" placeholder="${L.esc(hint)}">${L.esc(value)}</textarea>` : `<input id="${id}" data-in="jo:${name}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off">`}</label>`;

const jmOrg = (L: JmLook, E: JmEngines, j: JbJob): string => { const o = E.H.org(j.org)!; return `<bdi data-names="off">${L.esc(o.name)}</bdi>${o.checked ? ` · ${L.esc(L.t("jo_checked"))}` : ""}`; };

function jmJobCard(L: JmLook, E: JmEngines, st: JmState, id: string, far: number | null, featured = false): string {
  const j = E.H.job(id)!, f = E.S.fit(st.person, id), saved = E.S.saved.some((s) => s.person === st.person && s.job === id), sent = E.H.apps.some((a) => a.job === id && a.person === st.person && a.end !== "withdrawn");
  return jmCard(`${featured ? jmP(L, L.t("jo_featured"), "jo-tag") : ""}<h3 data-names="off" dir="auto">${L.esc(j.title)}</h3><p>${jmOrg(L, E, j)}</p><p class="jo-pay">${L.esc(jmPay(L, j))}</p>${jmP(L, [jmPlace(L, j), ...(far !== null ? [L.km(far)] : []), L.t(`jo_k_${j.kind}`)].join(" · "))}
    ${f && j.must.length ? jmP(L, f.missing.length ? L.t("jo_have_of", { n: L.num(f.has.length), of: L.num(j.must.length) }) : L.t("jo_have_all"), "") : ""}${jmP(L, L.t("jo_until", { day: L.date(j.last) }))}
    ${jmRow([jmBtn(L, `jo:job:${id}`, sent ? "jo_see" : "jo_look", "jo-main", j.title), jmBtn(L, `jo:save:${id}`, saved ? "jo_unsave" : "jo_save", "", j.title), ...(sent ? [] : [jmBtn(L, `jo:hide:${id}`, "jf_hide", "", j.title)])])}`);
}

function jmFind(L: JmLook, E: JmEngines, st: JmState): string {
  const used = [...new Set(E.H.jobs.filter((j) => E.S.open(j, st.person)).map((j) => j.kind))], kinds = menuOrder(used.map((k) => ({ id: k as string, label: L.t(`jo_k_${k}`) })), L.lang);
  const want = jfLook(L, E, st), r = E.S.find(want, st.person), kept = E.S.saved.filter((s) => s.person === st.person).map((s) => s.job), me = E.S.forMe(st.person), list = r.jobs.filter((x) => (!st.mine || kept.includes(x.id)) && (!st.only.length || st.only.includes(x.id))), plain = Object.keys(want).every((k) => k === "near" || !want[k as keyof typeof want]) && !st.mine && !st.only.length;
  const alert = E.S.alerts.find((a) => a.person === st.person && jfSame(a, want));
  return `${jmP(L, L.t("jo_free"), "")}<label class="jo-field" for="joQ"><span>${L.esc(L.t("jo_search"))}</span><input id="joQ" type="search" data-in="jo:q" data-recents="jobs" value="${L.esc(st.q)}" placeholder="${L.esc(L.t("jo_search_hint"))}" autocomplete="off"></label>
    <label class="jo-field" for="joKind"><span>${L.esc(L.t("jo_kind"))}</span><select id="joKind" data-in="jo:kind"><option value="">${L.esc(L.t("jo_any"))}</option>${kinds.map((k) => `<option value="${k.id}"${k.id === st.kind ? " selected" : ""}>${L.esc(k.label)}</option>`).join("")}</select></label>
    <label class="jo-tick"><input type="checkbox" data-in="jo:remote"${st.remote ? " checked" : ""}><span>${L.esc(L.t("jo_w_remote"))}</span></label><label class="jo-tick"><input type="checkbox" data-in="jo:mine"${st.mine ? " checked" : ""}><span>${L.esc(L.t("jo_only_saved"))}</span></label>${jfChoices(L, E, st)}
    ${plain ? jqGroups(L, E, st) : ""}
    ${plain && me.length ? `<h2>${L.esc(L.t("jo_for_you"))}</h2>${jmP(L, L.t("jo_for_you_why"))}${me.slice(0, 3).map((id) => jmJobCard(L, E, st, id, E.S.fit(st.person, id)?.far ?? null)).join("")}` : ""}
    ${L.map?.any() ? jmRow([jmBtn(L, "jo:map", st.map ? "jo_map_hide" : "jo_map_show")]) + (st.map ? `<section aria-label="${L.esc(L.t("jo_map"))}">${L.map.list()}</section>` : "") : ""}
    <h2>${L.esc(L.t("jo_found", { n: L.num(list.length) }))}</h2>${list.length ? `${plain ? r.featured.filter((id) => !me.slice(0, 3).includes(id)).map((id) => jmJobCard(L, E, st, id, null, true)).join("") : ""}${list.filter((x) => !plain || (!r.featured.includes(x.id) && !me.slice(0, 3).includes(x.id))).map((x) => jmJobCard(L, E, st, x.id, x.far)).join("")}` : jmEmpty(L, "jo_none_found", "jo:clear", "jo_clear")}
    ${plain ? "" : jmCard(alert ? jmP(L, L.t("jo_alert_on"), "") + jmRow([jmBtn(L, `jo:unalert:${alert.id}`, "jo_alert_stop")]) : jmP(L, L.t("jo_alert_why"), "") + jmRow([jmBtn(L, "jo:alert", "jo_alert")]))}${jfHidden(L, E, st)}${jfAlerts(L, E, st)}`;
}

function jmJob(L: JmLook, E: JmEngines, st: JmState): string {
  const j = E.H.job(st.open)!, f = E.S.fit(st.person, j.id), a = E.H.apps.find((x) => x.job === j.id && x.person === st.person && x.end !== "withdrawn"), waits = st.queue.some((q) => q.job === j.id), shut = E.H.shut(st.person, j.id, E.S.profile(st.person)?.worksAt ?? null), rate = E.H.answerRate(j.org), stars = E.S.rating(j.org), g = E.S.gives(st.person);
  const list = (key: string, xs: string[]): string => (xs.length ? `<h3>${L.esc(L.t(key))}</h3><ul class="jo-list" data-names="off">${xs.map((x) => `<li><bdi>${L.esc(x)}</bdi></li>`).join("")}</ul>` : "");
  const head = `${jmRow([jmBtn(L, "jo:back", "jo_back")])}${jmCard(`<h2 data-names="off" dir="auto">${L.esc(j.title)}</h2><p>${jmOrg(L, E, j)}</p>${j.client ? jmP(L, L.t("jo_client", { name: j.client }), "") : ""}<p class="jo-pay">${L.esc(jmPay(L, j))}</p>${jmP(L, [jmPlace(L, j), L.t(`jo_k_${j.kind}`), ...(j.hours !== null ? [L.t("jo_hours_week", { n: L.num(j.hours) })] : [])].join(" · "))}<p data-names="off" dir="auto">${L.esc(j.words)}</p>${j.start ? jmP(L, L.t("jo_starts", { day: L.date(j.start) }), "") : ""}${jmP(L, L.t("jo_until", { day: L.date(j.last) }), "")}
    ${rate !== null ? jmP(L, L.t("jo_answers_rate", { n: L.num(rate) }), "") : ""}${stars ? jmP(L, L.t("jo_stars", { n: L.num(stars.all / 100), of: L.num(stars.from) }), "") : ""}${jmRow([jmBtn(L, `jo:biz:${j.org}`, "jf_biz", "", E.H.org(j.org)!.name)])}`)}`;
  const why = f ? jmCard(`<h2>${L.esc(L.t("jo_fit"))}</h2>${list("jo_have", f.has.map((x) => (f.proved.includes(x) ? `${x} · ${L.t("jo_proved")}` : x)))}${list("jo_missing", f.missing)}${jqLearn(L, f.missing, null, "jf_learn")}${list("jo_nice", f.nice)}${list("jo_fits", f.fits.map((x) => L.t(`jo_f_${x}`)))}${list("jo_not_fits", f.not.map((x) => L.t(`jo_f_${x}`)))}${jmP(L, L.t("jo_fit_rule"))}`) : "";
  const go = L.way?.(j) ?? [], now = go.find((x) => x.way === st.way) ?? go[0], way = go.length ? jmCard(`<h2>${L.esc(L.t("jo_go"))}</h2><div class="jo-btns" role="group" aria-label="${L.esc(L.t("jo_go"))}">${go.map((x) => `<button type="button" data-act="jo:way:${x.way}" aria-pressed="${x === now}">${L.esc(L.t(`jo_go_${x.way}`))}: ${L.esc(L.t("jo_go_min", { n: L.num(x.minutes) }))}</button>`).join("")}</div>${L.map ? L.map.way() : ""}${jmP(L, L.t("jo_go_rule"))}`) : "";
  const abroad = j.abroad ? jmCard(`<h2>${L.esc(L.t("jo_abroad"))}</h2>${JOBS.abroad.must_say.map((k) => `<h3>${L.esc(L.t(`jo_ab_${k}`))}</h3><p data-names="off" dir="auto">${L.esc(j.abroad!.says[k] ?? "")}</p>`).join("")}<label class="jo-tick"><input type="checkbox" id="joRead" data-in="jo:read"${st.read ? " checked" : ""}><span>${L.esc(L.t("jo_ab_read"))}</span></label>`) : "";
  const guide = jfGuide(L, E, j);
  if (a) return head + jmApp(L, E, st, a) + (a.end ? "" : (a.stage === "offer" || a.stage === "hired" ? "" : jqPractice(L, st, j)) + way) + jmReport(L, j.id);
  if (waits) return head + jmCard(`<p>${L.chip("queued")}</p>${jmP(L, L.t("jo_waits"), "")}${jmRow([jmBtn(L, `jo:unqueue:${j.id}`, "jo_withdraw")])}`);
  if (shut) return head + jmCard(jmP(L, L.t(shut === "staff_first" ? "jo_staff_first" : "jo_closed"), "")) + jmReport(L, j.id);
  const asks = j.asks.map((q) => { const id = `joA_${q.id}`, v = st.answers[q.id] ?? "", opts = q.kind === "yes_no" ? [["yes", L.t("jo_yes")], ["no", L.t("jo_no")]] : (q.choices ?? []).map((c) => [c, c]);
    return q.kind === "yes_no" || q.kind === "choice" ? `<label class="jo-field" for="${id}"><span data-names="off" dir="auto">${L.esc(q.text)}</span><select id="${id}" data-in="jo:a:${L.esc(q.id)}"><option value="">${L.esc(L.t("jo_choose"))}</option>${opts.map(([k, w]) => `<option value="${L.esc(k!)}"${k === v ? " selected" : ""}>${L.esc(w!)}</option>`).join("")}</select></label>` : `<label class="jo-field" for="${id}"><span data-names="off" dir="auto">${L.esc(q.text)}</span><input id="${id}" data-in="jo:a:${L.esc(q.id)}"${q.kind === "number" ? ' inputmode="numeric"' : ""} value="${L.esc(v)}" placeholder="${L.esc(L.t(q.kind === "number" ? "jo_number_hint" : "jo_answer_hint"))}" autocomplete="off"></label>`; }).join("");
  const goes = g ? `<h3>${L.esc(L.t("jo_goes"))}</h3><ul class="jo-list" data-names="off">${[g.name, ...(g.school ? [g.school] : []), ...(g.past ?? []).map((x) => jcLine(L, x)), g.skills.join(", "), g.langs.map((x) => jcLang(L, x, g)).join(", "), g.note, ...(g.refs ?? []).map((x) => `${L.t("jf_refs")}: ${x.name}`)].filter(Boolean).map((x) => `<li><bdi>${L.esc(x)}</bdi></li>`).join("")}</ul>${j.blind ? jmP(L, L.t("jo_blind")) : ""}` : jmP(L, L.t("jo_no_profile"), "");
  const miss = st.missing.map((id) => (id === "read" ? { id: "joRead", label: L.t("jo_abroad"), text: L.t("jo_ab_read") } : { id: `joA_${id}`, label: (j.asks.find((q) => q.id === id)?.text ?? "").replace(/[?？؟:.;]+\s*$/, ""), text: L.t("jo_answer_first") }));
  return head + why + way + guide + abroad + jmCard(`<h2>${L.esc(L.t("jo_apply"))}</h2>${asks}${jcApply(L, st, j)}${goes}${miss.length ? sendListHtml(L.t, miss) : ""}${jmRow([g ? jmBtn(L, "jo:apply", "jo_send", "jo-main") : jmBtn(L, "jo:tab:me", "jo_tab_me", "jo-main")])}${jmP(L, L.t("jo_due", { n: L.num(E.H.org(j.org)!.answerDays) }))}`) + jqPractice(L, st, j) + jmCard(jmRow([jmBtn(L, `jo:hide:${j.id}`, "jf_hide", "", j.title)]) + jmP(L, L.t("jf_hide_why"))) + jmReport(L, j.id);
}
const jmReport = (L: JmLook, id: string): string => (L.report ? L.report(id) || jmRow([jmBtn(L, `jo:report:${id}`, "jo_report")]) : "");

/** The letter as LynkFiles shows it before signing: exactly what the offer says. */
const jmLetter = (L: JmLook, E: JmEngines, j: JbJob, o: JbOffer): string => `<div class="jo-help"><h3 data-names="off" dir="auto">${L.esc(j.title)}</h3><p>${jmOrg(L, E, j)}</p><p class="jo-pay">${L.esc(L.t(`jo_per_${j.pay.per}`, { pay: L.money(o.amount, j.pay.currency) }))}</p>${jmP(L, L.t("jo_starts", { day: L.date(o.start) }), "")}${j.hours !== null ? jmP(L, L.t("jo_hours_week", { n: L.num(j.hours) }), "") : ""}<p data-names="off" dir="auto">${L.esc(j.words)}</p>${jmRow([jmBtn(L, `jo:sign:${o.id}`, "jo_sign", "jo-main")])}</div>`;

/** One application: every step with its day, and only what the person can do now. */
function jmApp(L: JmLook, E: JmEngines, st: JmState, a: JbApp): string {
  const at = JOBS.apply.stages.indexOf(a.stage), t = E.H.today(), o = E.H.offers.find((x) => x.app === a.id && x.state === "approved" && x.until >= t), j = E.H.job(a.job)!, m = a.end ? undefined : E.H.meets.find((x) => x.app === a.id && !x.off);
  const steps = `<ol class="jo-steps">${JOBS.apply.stages.map((s, i) => { const l = a.log.find((x) => x.stage === s); return `<li class="${i <= at ? "jo-done" : ""}"${i === at && !a.end ? ' aria-current="step"' : ""}><span>${L.esc(L.t(`jo_s_${s}`))}</span>${l ? `<span class="jo-note">${L.esc(L.date(l.at))}</span>` : ""}</li>`; }).join("")}</ol>`;
  const end = a.end ? noticeHtml(L.t, { level: "info", text: a.end === "not_chosen" && a.reason ? `${L.t("jo_e_not_chosen")} ${L.t(`jo_r_${a.reason}`)}` : L.t(`jo_e_${a.end}`) }) + (a.words ? `<p data-names="off" dir="auto">${L.esc(a.words)}</p>` : "") : "";
  const second = a.end === "not_chosen" ? (a.second ? jmP(L, L.t(a.second.kept === null ? "jo_second_waits" : a.second.kept ? "jo_second_kept" : "jo_second_open"), "") : jmRow([jmBtn(L, `jo:second:${a.id}`, "jo_second")])) : "";
  const times = m ? (m.picked !== null ? jmP(L, L.t("jo_meet_on", { when: L.when(m.times[m.picked]!.from) }), "") + (L.calendar && m.times[m.picked]!.from > E.H.now() ? jmRow([jmBtn(L, `jo:cal:${m.id}`, "jo_cal")]) : "") : `<h3>${L.esc(L.t("jo_meet_pick"))}</h3>${jmRow(E.H.times(st.person, m.id).map((x) => `<button type="button" data-act="jo:pick:${m.id}:${x.i}">${L.esc(L.when(x.from))}</button>`))}`) + (m.picked === null || m.times[m.picked]!.from > E.H.now() ? jcTimes(L, st, m) : "") : "";
  const offer = o ? `<h3>${L.esc(L.t("jo_offer"))}</h3><p class="jo-pay">${L.esc(L.t(`jo_per_${j.pay.per}`, { pay: L.money(o.amount, j.pay.currency) }))}</p>${jmP(L, L.t("jo_offer_until", { start: L.date(o.start), day: L.date(o.until) }), "")}<label class="jo-tick"><input type="checkbox" data-in="jo:share"${st.pick.includes("share") ? " checked" : ""}><span>${L.esc(L.t("jo_offer_share"))}</span></label>${jmRow([jmBtn(L, `jo:yes:${o.id}`, "jo_accept", "jo-main"), jmBtn(L, `jo:no:${o.id}`, "jo_decline"), L.letter?.state(o.id) === "waits" && st.more !== `letter:${o.id}` ? jmBtn(L, `jo:letter:${o.id}`, "jo_letter") : ""])}${L.letter?.state(o.id) === "signed" ? jmP(L, L.t("jo_signed"), "jo-tag") : st.more === `letter:${o.id}` ? jmLetter(L, E, j, o) : ""}${jcOffer(L, st, o, j)}` : "";
  const keep = a.end === "not_chosen" || a.end === "job_ended" ? jmRow([jmBtn(L, `jo:keep:${a.id}:${a.pool ? 0 : JOBS.apply.pool_days}`, a.pool ? "jo_keep_stop" : "jo_keep")]) : "";
  return jmCard(`<h2>${L.esc(L.t("jo_your_app"))}</h2>${steps}${a.end || a.stage === "hired" || a.answered ? "" : jmP(L, L.t("jo_answer_by", { day: L.date(a.due) }), "")}${end}${times}${offer}${second}${keep}${a.end || a.stage === "hired" || o ? "" : jmRow([jmBtn(L, `jo:drop:${a.id}`, "jo_withdraw")])}`);
}
function jmApps(L: JmLook, E: JmEngines, st: JmState): string {
  const mine = E.H.apps.filter((a) => a.person === st.person), wait = st.queue.map((q) => E.H.job(q.job)!);
  if (!mine.length && !wait.length) return jmEmpty(L, "jo_apps_none", "jo:tab:find", "jo_tab_find");
  const live = (a: JbApp): number => (a.end ? 1 : 0);
  return `${wait.map((j) => jmCard(`<h3 data-names="off" dir="auto">${L.esc(j.title)}</h3><p>${jmOrg(L, E, j)}</p><p>${L.chip("queued")}</p>${jmRow([jmBtn(L, `jo:job:${j.id}`, "jo_look", "", j.title)])}`)).join("")}${[...mine].sort((a, b) => live(a) - live(b) || (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)).map((a) => { const j = E.H.job(a.job)!, needs = !a.end && (E.H.offers.some((o) => o.app === a.id && o.state === "approved") || E.H.meets.some((m) => m.app === a.id && !m.off && m.picked === null));
    return jmCard(`<h3 data-names="off" dir="auto">${L.esc(j.title)}</h3><p>${jmOrg(L, E, j)}</p><p><strong>${L.esc(L.t(a.end ? `jo_e_${a.end}` : `jo_s_${a.stage}`))}</strong> · ${L.esc(L.date(a.log.at(-1)!.at))}</p>${needs ? jmP(L, L.t("jo_needs_you"), "jo-tag") : ""}${jmRow([jmBtn(L, `jo:job:${j.id}`, "jo_see", needs ? "jo-main" : "", j.title)])}`); }).join("")}`;
}

// ---- work: shifts and freelance ----
const jmShiftLine = (L: JmLook, E: JmEngines, s: JwShift): string => `<h3 data-names="off" dir="auto">${L.esc(s.what)}</h3><p><bdi data-names="off">${L.esc(E.H.org(s.org)!.name)}</bdi></p><p>${L.esc(L.when(s.from))} – ${L.esc(L.when(s.to))}</p><p class="jo-pay">${L.esc(L.t(s.per === "hour" ? "jo_per_hour" : "jo_per_shift", { pay: L.money(s.pay, s.currency) }))}${s.way === "cash" ? ` · ${L.esc(L.t("jo_cash"))}` : ""}</p>`;
function jmTake(L: JmLook, E: JmEngines, st: JmState, s: JwShift, k: JwTake): string {
  const now = E.H.now(), over = s.to <= now, H24 = (sec: number): string => new Date((sec + L.ahead) * 1000).toISOString().slice(11, 16);
  const hours = over && (k.state === "taken" || k.state === "argued") ? (k.mine && k.state === "taken" ? jmP(L, L.t("jo_hours_sent"), "") : `${k.state === "argued" ? jmP(L, L.t("jo_hours_differ"), "") : ""}<div class="jo-two"><label class="jo-field" for="joHf"><span>${L.esc(L.t("jo_from"))}</span><input id="joHf" type="time" data-in="jo:hf" placeholder="08:00" value="${L.esc(st.hours.from || H24(s.from))}"></label><label class="jo-field" for="joHt"><span>${L.esc(L.t("jo_to"))}</span><input id="joHt" type="time" data-in="jo:ht" placeholder="08:00" value="${L.esc(st.hours.to || H24(s.to))}"></label></div>${jmRow([jmBtn(L, `jo:hours:${s.id}`, "jo_hours_send", "jo-main", s.what)])}`) : "";
  const pay = k.due ? jmP(L, `${L.t("jo_due_pay", { pay: L.money(k.due, s.currency) })}${k.paid === "none" ? "" : ` · ${L.t(k.paid === "confirmed" ? "jo_paid" : "jo_pay_sent")}`}`, "") : "";
  return jmCard(`${jmShiftLine(L, E, s)}${hours}${pay}${k.paid === "sent" && s.way === "cash" ? jmRow([jmBtn(L, `jo:came:${s.id}`, "jo_cash_came", "jo-main"), jmBtn(L, `jo:notcame:${s.id}`, "jo_cash_not")]) : ""}${!over && s.from > now && k.state === "taken" ? jmRow([jmBtn(L, `jo:leave:${s.id}`, "jo_leave", "", s.what)]) : ""}${s.off !== null ? jmP(L, L.t("jo_called_off"), "") : ""}`);
}
function jmDeal(L: JmLook, E: JmEngines, st: JmState, w: JwWork): string {
  const me = w.worker === st.person, sums = E.W.sums(w.id), cur = w.terms.currency;
  return jmCard(`<h3 data-names="off" dir="auto">${L.esc(w.terms.what)}</h3><p>${L.esc(L.t("jo_whole", { pay: L.money(sums.whole, cur) }))}</p>${w.state === "asked" ? (w.yes[me ? "worker" : "client"] === w.version ? jmP(L, L.t("jo_other_yes"), "") : jmRow([jmBtn(L, `jo:agree:${w.id}:${w.version}`, "jo_agree", "jo-main", w.terms.what)])) : ""}
    <ul class="jo-parts">${w.miles.map((m, i) => `<li><strong data-names="off" dir="auto">${L.esc(m.name)}</strong><span>${L.esc(L.money(m.amount, cur))} · ${L.esc(L.t(m.asked ? "jo_m_asked" : `jo_m_${m.state}`))}</span>${m.due ? `<span class="jo-note">${L.esc(L.t("jo_until", { day: L.date(m.due) }))}</span>` : ""}${me && !m.asked && (m.state === "held" || m.state === "changes") ? `${jmBox(L, `joN${w.id}${i}`, "jo_deliver_note", `note:${w.id}:${i}`, st.more === `${w.id}:${i}` ? st.words : "", L.t("jo_deliver_hint"), true)}${jmRow([jmBtn(L, `jo:deliver:${w.id}:${i}`, "jo_deliver", "jo-main", m.name)])}` : ""}${me && !m.asked && m.state === "delivered" ? jmRow([jmBtn(L, `jo:argue:${w.id}:${i}`, "jo_argue", "", m.name)]) : ""}</li>`).join("")}</ul>${jmP(L, L.t("jo_held_rule"))}${jfRateWork(L, E, st, w)}`);
}
function jmWork(L: JmLook, E: JmEngines, st: JmState): string {
  const mine = E.W.takes.filter((k) => k.person === st.person && k.state !== "back").map((k) => ({ k, s: E.W.shifts.find((s) => s.id === k.shift)! })).sort((a, b) => a.s.from - b.s.from), now = E.H.now();
  const free = E.W.shifts.filter((s) => s.off === null && s.from > now && !mine.some((x) => x.s.id === s.id) && E.W.takes.filter((k) => k.shift === s.id && !["back", "off"].includes(k.state)).length < s.places), deals = E.W.works.filter((w) => w.worker === st.person || w.client === st.person);
  return `<h2>${L.esc(L.t("jo_my_shifts"))}</h2>${mine.length ? mine.map(({ k, s }) => jmTake(L, E, st, s, k)).join("") : jmP(L, L.t("jo_shifts_none"), "")}
    <h2>${L.esc(L.t("jo_shifts_free"))}</h2>${free.length ? free.map((s) => jmCard(`${jmShiftLine(L, E, s)}${jmRow([jmBtn(L, `jo:take:${s.id}`, "jo_take", "jo-main", s.what)])}`)).join("") : jmP(L, L.t("jo_shifts_none_free"), "")}
    ${jfAsked(L, E, st)}
    ${deals.length ? `<h2>${L.esc(L.t("jo_freelance"))}</h2>${deals.map((w) => jmDeal(L, E, st, w)).join("")}` : ""}`;
}

// ---- the work passport and the profile ----
function jmPassport(L: JmLook, E: JmEngines, st: JmState): string {
  const all = E.S.passport(st.person), t = E.H.today(), out = E.S.shares.filter((s) => s.person === st.person && !s.off && s.until >= t); if (!all.length) return jmEmpty(L, "jo_pass_none");
  return `${jmP(L, L.t("jo_pass_rule"), "")}${all.map((x) => jmCard(`<label class="jo-tick"><input type="checkbox" data-in="jo:line:${x.id}"${st.pick.includes(x.id) ? " checked" : ""}><span><strong data-names="off" dir="auto">${L.esc(x.what)}</strong></span></label>${jmP(L, [L.t(`jo_p_${x.kind}`), x.to ? `${L.date(x.from)} – ${L.date(x.to)}` : L.date(x.from)].join(" · "))}${jmP(L, L.t("jo_pass_by", { who: (x.org && E.H.org(x.org)?.name) || x.by }), "")}${x.replaced ? jmP(L, L.t("jo_pass_replaced"), "jo-tag") : ""}${x.says ? `<p data-names="off" dir="auto">${L.esc(L.t("jo_pass_says", { words: x.says }))}</p>` : ""}${st.more === x.id ? `${jmBox(L, "joWrong", "jo_wrong_what", "words", st.words, L.t("jo_wrong_hint"), true)}${jmRow([jmBtn(L, `jo:wrong:${x.id}`, "jo_send", "jo-main")])}` : jmRow([jmBtn(L, `jo:more:${x.id}`, "jo_wrong", "", x.what)])}`)).join("")}
    ${jmCard(`<h2>${L.esc(L.t("jo_share"))}</h2>${jmP(L, L.t("jo_share_n", { n: L.num(st.pick.filter((p) => all.some((x) => x.id === p)).length) }), "")}${jmBox(L, "joTo", "jo_share_to", "to", st.to, L.t("jo_share_to_hint"))}<label class="jo-field" for="joDays"><span>${L.esc(L.t("jo_share_days"))}</span><input id="joDays" inputmode="numeric" data-in="jo:days" value="${L.esc(st.days)}" placeholder="${L.esc(L.t("jo_number_hint"))}" autocomplete="off"></label>${jmRow([jmBtn(L, "jo:pass", "jo_share", "jo-main")])}`)}
    ${out.length ? `<h2>${L.esc(L.t("jo_shared_now"))}</h2>${out.map((s) => jmCard(`<p><strong data-names="off" dir="auto">${L.esc(s.to)}</strong></p>${jmP(L, L.t("jo_until", { day: L.date(s.until) }), "")}${jmRow([jmBtn(L, `jo:unshare:${s.id}`, "jo_share_stop", "", s.to)])}`)).join("")}` : ""}`;
}
const jmSkills = (s: string): string[] => s.split(/[,،、]/).map((x) => x.trim()).filter(Boolean);
const JM_FIELDS = [["name", "jo_me_name"], ["school", "jo_me_school"], ["skills", "jo_me_skills"], ["note", "jo_me_note"]] as const;
function jmMe(L: JmLook, E: JmEngines, st: JmState): string {
  const p = E.S.profile(st.person), v = (k: string): string => st.answers[`me:${k}`] ?? (k === "skills" ? (p?.skills.join(", ") ?? "") : ((p as unknown as Record<string, string> | undefined)?.[k] ?? "")), open = st.answers["me:open"] ?? p?.open ?? "nobody", notes = E.S.notes.filter((n) => n.person === st.person && n.state === "sent");
  const draft = st.more === "note" ? jnDraft(L, E.H, E.S, st.person, { skills: jmSkills(v("skills")), langs: p?.langs ?? [] }) : "";
  const help = draft ? `<div class="jo-help" role="status"><strong>${L.esc(L.t("jh_by"))}</strong><p data-names="off" dir="auto">${L.esc(draft)}</p>${jmP(L, L.t("jh_me_from"))}${jmRow([jmBtn(L, "jo:usenote", "jh_use", "jo-main"), jmBtn(L, "jo:more:", "jh_leave")])}</div>` : `${st.more === "note" ? noticeHtml(L.t, { level: "info", text: L.t("jh_me_first") }) : ""}${jmRow([jmBtn(L, "jo:more:note", "jh_write")])}`;
  return `${jqAsked(L, E, st)}${notes.map((n) => jmCard(`<p><strong><bdi data-names="off">${L.esc(E.H.org(n.org)!.name)}</bdi></strong></p><p data-names="off" dir="auto">${L.esc(n.words)}</p>${jmP(L, L.t("jo_ask_rule"))}${jmRow([jmBtn(L, `jo:say:${n.id}:yes`, "jo_say_yes", "jo-main"), jmBtn(L, `jo:say:${n.id}:no`, "jo_say_no")])}`)).join("")}
    ${jmCard(`${JM_FIELDS.map(([k, key]) => jmBox(L, `joM_${k}`, key, `me:${k}`, v(k), L.t(`${key}_hint`), k === "note")).join("")}${help}<label class="jo-field" for="joOpen"><span>${L.esc(L.t("jo_me_open"))}</span><select id="joOpen" data-in="jo:me:open">${JOBS.seeker.open_to.map((o) => `<option value="${o}"${o === open ? " selected" : ""}>${L.esc(L.t(`jo_o_${o}`))}</option>`).join("")}</select></label>${jmP(L, L.t("jo_me_rule"))}${jmRow([jmBtn(L, "jo:keepme", "jo_keep_changes", "jo-main")])}`)}${jfWishes(L, E, st)}${p ? jqProve(L, E, st) : ""}${jcPast(L, E, st)}${jqRefs(L, E, st)}${jcMine(L, E, st)}
    ${p ? jmCard(`${jmP(L, L.t("jo_forget_why"), "")}${st.more === "forget" ? jmRow([jmBtn(L, "jo:forget", "jo_forget_yes", "jo-danger"), jmBtn(L, "jo:more:", "jo_back")]) : jmRow([jmBtn(L, "jo:more:forget", "jo_forget")])}`) : ""}`;
}

export function jobsMeHtml(L: JmLook, E: JmEngines, st: JmState): string {
  const tabs = `<nav class="jo-tabs" aria-label="${L.esc(L.t("jo_title"))}" data-order="fixed" data-why="most_used">${JM_TABS.map((k) => `<button type="button" data-act="jo:tab:${k}" aria-current="${k === st.tab ? "page" : "false"}">${L.esc(L.t(`jo_tab_${k}`))}</button>`).join("")}</nav>`;
  const said = st.note ? noticeHtml(L.t, st.note.ok ? { level: "success", text: L.t(st.note.key) } : { level: "error", text: L.t(st.note.key), how: L.t(L.online ? "jo_how" : "jo_how_offline") }) : "", off = L.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("jo_offline") });
  const body = st.open && E.H.job(st.open) ? jmJob(L, E, st) : st.biz && E.H.org(st.biz) ? jfBusiness(L, E, st, (id) => jmJobCard(L, E, st, id, E.S.fit(st.person, id)?.far ?? null)) : { find: jmFind, apps: jmApps, work: jmWork, passport: jmPassport, me: jmMe }[st.tab](L, E, st);
  return `<div class="jo">${tabs}${off}${said}${body}</div>`;
}

/** Why something was refused, in the person's own words; anything else is said plainly as not possible now. */
const JM_WHY: Record<string, string> = { closed: "jo_x_closed", gone: "jo_x_closed", full: "jo_x_full", busy: "jo_x_busy", rest: "jo_x_rest", too_late: "jo_x_late", twice: "jo_x_twice", contact: "jo_x_contact", times: "jo_x_times", words: "jo_x_words", days: "jo_x_days", what: "jo_x_what", name: "jo_x_name", expired: "jo_x_expired", changed: "jo_x_changed", too_many: "jo_x_many", marks: "jf_x_stars", amount: "jf_x_amount", file: "jc_x_file", long: "jc_x_long", past: "jc_x_past", start: "jc_x_start", no_profile: "jf_x_profile", nobody: "jf_x_nobody", own_work: "jf_x_self" };
export function jobsMeInput(st: JmState, box: string, value: string, checked: boolean): boolean {
  if (!box.startsWith("jo:")) return false; const [, k = "", id = "", i = ""] = box.split(":");
  if (["q", "kind", "remote", "mine"].includes(k)) st.only = [];
  if (k === "f") { st.f[id] = /^(checked|easy|permit|today)$/.test(id) ? (checked ? "1" : "") : value; st.only = []; return id === "sort"; }
  if (k === "past") { st.answers[`past:${id}`] = value; return false; }
  if (k === "wish") { const now = (st.answers[`me:${id}`] ?? i).split(",").filter(Boolean); if (value) st.answers[`me:${id}`] = [...new Set([...now, value])].join(); return true; }
  if (k === "me" && id === "remote") { st.answers[`me:${id}`] = checked ? "1" : ""; return false; } if (k === "said") { st.said = value; return false; } if (k === "bid") { st.bid = value; return false; }
  if (k === "q") st.q = value; else if (k === "kind") st.kind = value; else if (k === "remote") st.remote = checked; else if (k === "mine") st.mine = checked; else if (k === "read") st.read = checked; else if (k === "words") st.words = value; else if (k === "to") st.to = value; else if (k === "days") st.days = value; else if (k === "hf") st.hours.from = value; else if (k === "ht") st.hours.to = value;
  else if (k === "a") st.answers[id] = value; else if (k === "me") st.answers[`me:${id}`] = value; else if (k === "note") { st.more = `${id}:${i}`; st.words = value; } else if (k === "line") st.pick = checked ? [...new Set([...st.pick, id])] : st.pick.filter((x) => x !== id); else if (k === "share") st.pick = checked ? [...st.pick, "share"] : st.pick.filter((x) => x !== "share"); else return false;
  return ["kind", "remote", "mine", "line"].includes(k);   // typing never redraws
}
/** Back online: applications kept on the phone go now, in order; one that is refused says why. */
export function jobsMeOnline(E: JmEngines, st: JmState): boolean {
  if (!st.queue.length) return false; for (const q of st.queue.splice(0)) { const r = E.H.apply(st.person, q.job, { ...E.S.gives(st.person)!, ...q.more }, q.answers, { staffOf: E.S.profile(st.person)?.worksAt ?? null, readAbroad: q.read }); st.note = r.ok ? { ok: true, key: "jo_sent" } : { ok: false, key: JM_WHY[r.why!] ?? "jo_x_other" }; } return true;
}
/** Everything a person taps. Returns true when it was one of LynkJobs' own. */
export function jobsMeAct(L: JmLook, E: JmEngines, st: JmState, act: string): boolean {
  if (!act.startsWith("jo:")) return false; const [, k = "", id = "", i = ""] = act.split(":"), me = st.person; st.note = null;
  const go = (r: JbRes, ok: string): void => { st.note = r.ok ? (ok ? { ok: true, key: ok } : null) : { ok: false, key: JM_WHY[r.why!] ?? "jo_x_other" }; if (r.ok) { st.more = ""; st.words = ""; } };
  const net = (): boolean => { if (L.online) return true; st.note = { ok: false, key: "jo_x_offline" }; return false; };
  if (k === "map") { st.map = !st.map; st.only = []; return true; } if (k === "way") { st.way = id; return true; }
  if (k === "spot") { const ids = id.split("+"); if (ids.length === 1) { if (st.open !== ids[0]) { st.answers = {}; st.cv = null; st.read = false; st.missing = []; } st.open = ids[0]!; } else st.only = ids.join() === st.only.join() ? [] : ids; return true; }
  if (k === "cal") { L.calendar?.(id); return false; } if (k === "letter") { st.more = `letter:${id}`; return true; } if (k === "sign") { if (net() && L.letter) go(L.letter.sign(id), "jo_signed"); return true; }
  if (k === "tab") { st.biz = ""; st.tab = (JM_TABS as readonly string[]).includes(id) ? (id as JmTab) : "find"; st.open = ""; st.more = ""; st.missing = []; } else if (k === "job") { if (st.open !== id) { st.answers = {}; st.cv = null; st.read = false; st.missing = []; } st.open = id; } else if (k === "back") { if (st.open) st.open = ""; else st.biz = ""; st.missing = []; } else if (k === "biz") { st.biz = id; st.open = ""; st.stars = 0; st.said = ""; }
  else if (k === "group") jqGroup(st, id); else if (k === "follow") { if (net() && !jqFollows(E, me, id)) go(E.S.alert(me, { org: id }), "jf_follow_on"); } else if (k === "learn") { if (L.openLearn) L.openLearn(id); else st.note = { ok: true, key: "jf_learn_there" }; }
  else if (k === "question") { if (id === "end") { st.more = ""; for (const x of Object.keys(st.answers)) if (/^~(at|p\d)/.test(x)) delete st.answers[x]; } else st.answers["~at"] = id; }
  else if (k === "refask") { if (net()) { const y = L.who?.((st.answers["~who"] ?? "").replace(/^@/, "").trim().toLowerCase()) ?? null, r: JbRes = y ? E.S.askRef(me, y.id, y.name, st.words) : { ok: false, why: "nobody" }; go(r, "jf_ref_asked"); if (r.ok) delete st.answers["~who"]; } }
  else if (k === "refsay") { if (net()) go(E.S.sayRef(me, id, i === "yes", st.answers[`~r${id}`] ?? ""), i === "yes" ? "jf_ref_sent" : "jo_said_no"); } else if (k === "refend") { if (net()) go(E.S.endRef(me, id), "jo_kept"); }
  else if (k === "unpermit") { const now = (st.answers["me:permits"] ?? E.S.profile(me)?.permits.join() ?? "").split(",").filter((x) => x && x !== id); st.answers["me:permits"] = now.join(); }
  else if (k === "choices") st.f["open"] = st.f["open"] ? "" : "1"; else if (k === "show") st.f["open"] = ""; else if (k === "off") { st.only = []; if (id === "q") st.q = ""; else if (id === "kind") st.kind = ""; else if (id === "remote") st.remote = false; else st.f[id] = ""; }
  else if (k === "hide" || k === "unhide") { E.S.hide(me, id, k === "hide"); if (k === "hide") { if (st.open === id) st.open = ""; st.note = { ok: true, key: "jf_hidden_now" }; } } else if (k === "never") go(E.S.never(me, id, i === "1"), i === "1" ? "jf_never_now" : "jo_kept");
  else if (k === "often") { if (net()) E.S.often(me, id, i as "day" | "week"); } else if (k === "stars") st.stars = Number(id); else if (k === "rate" || k === "ratework") { if (net()) { const r = k === "rate" ? E.S.rate(me, id, st.stars, st.said) : E.W.rate(me, id, st.stars, st.said); go(r, "jf_rated"); if (r.ok) { st.stars = 0; st.said = ""; } } }
  else if (k === "tobid") { st.more = `bid:${id}`; st.words = ""; st.bid = ""; } else if (k === "bid") { if (net()) { const b = E.W.briefs.find((x) => x.id === id), r = b ? E.W.bid(me, id, L.amount(st.bid, b.currency) ?? 0, st.words) : ({ ok: false, why: "gone" } as JbRes); go(r, "jf_bid_sent"); if (r.ok) st.bid = ""; } }
  else if (k === "unkind" || k === "unlang") { const p = E.S.profile(me), n = k === "unkind" ? "kinds" : "langs", now = (st.answers[`me:${n}`] ?? p?.[n].join() ?? "").split(",").filter((x) => x && x !== id); st.answers[`me:${n}`] = now.join(); }
  else if (k === "keepwish") { const p = E.S.profile(me), w = p && jfWished(L, st, p); if (net()) { if (!p) st.note = { ok: false, key: "jf_x_profile" }; else if (!w) st.note = { ok: false, key: "jf_x_amount" }; else { const r = E.S.keep(w); go(r, "jo_kept"); if (r.ok) jfWishDone(st); } } }
  else if (k === "clear") { st.q = ""; st.kind = ""; st.remote = false; st.mine = false; st.only = []; st.f = {}; } else if (k === "save") E.S.save(me, id, !E.S.saved.some((s) => s.person === me && s.job === id)); else if (k === "more") { st.more = id; st.words = ""; }
  else if (k === "alert") { if (net()) go(E.S.alert(me, jfLook(L, E, st)), "jo_alert_on"); } else if (k === "unalert") E.S.stop(me, id);
  else if (k === "apply") {
    const j = E.H.job(st.open); if (!j) return true; const bad = j.asks.filter((q) => { const v = (st.answers[q.id] ?? "").trim(); return !v || (q.kind === "number" && !/^\d{1,9}$/.test(v)); }).map((q) => q.id); st.missing = [...(j.abroad && !st.read ? ["read"] : []), ...bad]; if (st.missing.length) return true;
    const answers = Object.fromEntries(j.asks.map((q) => [q.id, st.answers[q.id]!.trim()])), read = j.abroad ? j.abroad.lang : null; if (!L.online) { st.queue.push({ job: j.id, answers, read, more: jcMore(st) }); return true; }
    go(E.H.apply(me, j.id, { ...E.S.gives(me)!, ...jcMore(st) }, answers, { staffOf: E.S.profile(me)?.worksAt ?? null, readAbroad: read }), "jo_sent");
  } else if (k === "cv") { const d = jcDoc(L, E, st); if (d) L.out?.(d, id as "print" | "pdf" | "docx"); return false; } else if (k === "cvoff") st.cv = null;
  else if (k === "pastin" || k === "pastoff") { if (net()) { const p = E.S.profile(me); if (p) { const r = E.S.keep({ ...p, past: k === "pastin" ? [...(p.past ?? []), jcTyped(st)] : (p.past ?? []).filter((_, n) => n !== Number(id)) }); go(r, "jo_kept"); if (r.ok) for (const x of ["kind", "what", "where", "from", "to"]) delete st.answers[`past:${x}`]; } } }
  else if (k === "askform") { st.more = `${id}:${i}`; st.words = ""; delete st.answers["past:pay"]; delete st.answers["past:start"]; }
  else if (k === "asktimes") { if (net()) go(E.H.askTimes(me, id, st.words), "jc_times_sent"); }
  else if (k === "askoffer") { if (net()) { const o = E.H.offers.find((x) => x.id === id), j = o && E.H.job(E.H.app(o.app)!.job), pay = (st.answers["past:pay"] ?? "").trim(); if (o && j) go(E.H.askOffer(me, id, pay ? L.amount(pay, j.pay.currency) ?? 0 : null, st.answers["past:start"] || null, st.words), "jc_offer_sent"); } }
  else if (k === "unqueue") st.queue = st.queue.filter((q) => q.job !== id);
  else if (k === "drop") { if (net()) go(E.H.withdraw(me, id), "jo_dropped"); } else if (k === "second") { if (net()) go(E.H.askSecond(me, id), "jo_second_waits"); } else if (k === "keep") { if (net()) go(E.H.keepMe(me, id, Number(i)), i === "0" ? "jo_kept_off" : "jo_kept_on"); }
  else if (k === "pick") { if (net()) go(E.H.pick(me, id, Number(i)), "jo_meet_set"); } else if (k === "yes" || k === "no") { if (net()) { go(E.H.answerOffer(me, id, k === "yes", st.pick.includes("share")), k === "yes" ? "jo_hired" : "jo_declined"); st.pick = []; } }
  else if (k === "take") { if (net()) go(E.W.take(me, id), "jo_taken"); } else if (k === "leave") { if (net()) go(E.W.leave(me, id), "jo_left"); } else if (k === "came" || k === "notcame") { if (net()) go(E.W.came(me, id, me, k === "came"), k === "came" ? "jo_paid" : "jo_not_came"); }
  else if (k === "hours") {
    const s = E.W.shifts.find((x) => x.id === id); if (!s || !net()) return true; const base = Math.floor((s.from + L.ahead) / 86400) * 86400 - L.ahead, sec = (v: string, d: number): number => (/^\d\d:\d\d$/.test(v) ? base + Number(v.slice(0, 2)) * 3600 + Number(v.slice(3)) * 60 : d), f = sec(st.hours.from, s.from); let e = sec(st.hours.to, s.to); if (e <= f) e += 86400;   // a night shift ends the next day
    const r = E.W.worked(me, id, me, f, e); go(r, "jo_hours_sent"); if (r.ok) st.hours = { from: "", to: "" };
  } else if (k === "agree") { if (net()) go(E.W.yes(me, id, Number(i)), "jo_agreed"); } else if (k === "deliver") { if (net()) go(E.W.deliver(me, id, Number(i), st.more === `${id}:${i}` ? st.words : ""), "jo_delivered"); } else if (k === "argue") { if (net()) go(E.W.argue(me, id, Number(i), L.t("jo_argue_words")), "jo_argued"); }
  else if (k === "wrong") { if (net()) go(E.S.wrong(me, id, st.words), "jo_wrong_kept"); } else if (k === "pass") { if (net()) { const own = E.S.lines.filter((x) => x.person === me && st.pick.includes(x.id)).map((x) => x.id), r = E.S.share(me, st.to, own, /^\d{1,3}$/.test(st.days) ? Number(st.days) : 0); go(r, "jo_shared"); if (r.ok) { st.pick = []; st.to = ""; } } } else if (k === "unshare") { if (net()) go(E.S.unshare(me, id), "jo_unshared"); }
  else if (k === "say") { if (net()) go(E.S.say(me, id, i === "yes"), i === "yes" ? "jo_said_yes" : "jo_said_no"); }
  else if (k === "usenote") { const p = E.S.profile(me), text = jnDraft(L, E.H, E.S, me, { skills: jmSkills(st.answers["me:skills"] ?? p?.skills.join(", ") ?? ""), langs: p?.langs ?? [] }); if (text) st.answers["me:note"] = text; st.more = ""; }
  else if (k === "keepme") {
    if (!net()) return true; const p = E.S.profile(me), v = (n: string, d: string): string => (st.answers[`me:${n}`] ?? d).trim(), blank: JsProfile = { person: me, name: "", school: "", skills: [], langs: [L.lang], note: "", country: L.here, spot: null, far: null, kinds: [], remote: false, pay: null, from: null, hours: null, permits: [], access: [], open: "nobody", hide: [], worksAt: null }, was = p ?? blank;
    go(E.S.keep({ ...was, name: v("name", was.name), school: v("school", was.school), note: v("note", was.note), skills: jmSkills(v("skills", was.skills.join(","))), open: v("open", was.open) as JsProfile["open"] }), "jo_kept");
  } else if (k === "forget") { if (net()) { E.S.forget(me); st.more = ""; st.answers = {}; st.note = { ok: true, key: "jo_forgotten" }; } }
  else return k === "report" ? false : true;
  return true;
}
