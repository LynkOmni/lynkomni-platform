/** The feedback desk in LynkOmni's Control Center (FEEDBACK UPDATE 115; build section 12), staff.lynkomni.com/control-center, drawn only
 *  here on ts/src/ideaslive.ts: what needs someone now, the ideas (checked before they are public, answered, moved, joined and
 *  labelled), the ratings only staff see, and the owner's week. It never shows who sent an idea or a rating. Figures are read once
 *  when a page of the desk is opened, because every look at them is written in the audit log. Words cc_ (the page's own pack) and
 *  fk_ (web/ideas). Acts are cc:<what>:<value>. */
import { IDEAS } from "./ideas.generated.js";
import { idStarWord } from "./ideaslive.js";
import type { IdKind, IdSplit, IdStatus, Idea, LiveIdeas } from "./ideaslive.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { pictureHtml } from "./placeholder.js";

type CcT = (k: string, v?: Record<string, string | number>) => string;
export type CcTab = "ideas" | "ratings" | "week";
export type CcWhich = "check" | "reply" | "all" | "mine" | IdStatus;
export interface CcLook { t: CcT; esc: (s: string) => string; lang: string; day: (at: number) => string; service: (id: string) => string; country: (code: string) => string; title: (i: Idea) => string; person: (id: string) => string; outputs?: () => string; services?: () => string[] }
interface CcFigures { sum: { count: number; avg100: number | null; spread: number[] | null; groups: { key: string; count: number; avg100: number | null }[] }; trend: (number | null)[]; rec: { n: number; score: number } | null }
interface CcWeek { newIdeas: number; moved: number; done: number; top: { id: string; votes: number }[]; services: { service: string; now100: number | null; change100: number | null }[] }
export interface CcView { me: string; tab: CcTab; which: CcWhich; open: string; to: string; into: string; service: string; split: IdSplit; f: Record<string, string>; msg: Notice | null; figures: CcFigures | null; week: CcWeek | null | undefined; q: string; first: boolean; only: { service: string; kind: string; country: string }; adding: boolean }
export const newCcView = (me: string): CcView => ({ me, tab: "ideas", which: "check", open: "", to: "", into: "", service: "", split: "country", f: {}, msg: null, figures: null, week: undefined, q: "", first: false, only: { service: "", kind: "", country: "" }, adding: false });

const CC_KIND: Readonly<Record<IdKind, string>> = { idea: "fk_kind_idea", missing: "fk_kind_missing", hard_to_use: "fk_kind_hard_to_use", wording: "fk_kind_wording", accessibility: "fk_kind_accessibility", plan_price: "fk_kind_plan_price", my_country: "fk_kind_my_country", praise: "fk_kind_praise" };
const CC_STATUS: Readonly<Record<IdStatus, string>> = { under_review: "fk_status_under_review", planned: "fk_status_planned", in_progress: "fk_status_in_progress", done: "fk_status_done", not_planned: "fk_status_not_planned" };
const CC_LABEL: Readonly<Record<string, string>> = { leader_gap: "cc_l_leader_gap", quick_win: "cc_l_quick_win", accessibility: "fk_kind_accessibility", translation: "cc_l_translation", needs_research: "cc_l_needs_research", many_asked: "cc_l_many_asked" };
const CC_SPLIT: Readonly<Record<IdSplit, string>> = { country: "cc_s_country", plan: "cc_s_plan", device_kind: "cc_s_device", language: "cc_s_language", app_version: "cc_s_version" };
const CC_STAR: Readonly<Record<number, string>> = { 1: "fk_star_very_poor", 2: "fk_star_poor", 3: "fk_star_okay", 4: "fk_star_good", 5: "fk_star_excellent" };
const CC_WEEKS = 8;
export const ccMayWeek = (D: LiveIdeas, me: string): boolean => (IDEAS.staff.weekly.to as readonly string[]).includes(D.staff.get(me) ?? "");
const ccNum = (L: CcLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const ccAvg = (L: CcLook, a: number): string => L.t("cc_avg", { n: new Intl.NumberFormat(L.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(a / 100) });
const ccSigned = (L: CcLook, n: number, digits: number): string => new Intl.NumberFormat(L.lang, { signDisplay: "exceptZero", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
const ccPick = (L: CcLook, id: string, box: string, label: string, now: string, rows: (readonly [string, string])[]): string =>
  `<label class="field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="${box}">${rows.map(([v, w]) => `<option value="${L.esc(v)}"${v === now ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
const ccBox = (L: CcLook, st: CcView, k: string, label: string, hint: string): string =>
  `<label class="field" for="cc_${k}"><span>${L.esc(L.t(label))}</span><input id="cc_${k}" data-in="cc:${k}" value="${L.esc(st.f[k] ?? "")}" placeholder="${L.esc(hint)}" autocomplete="off"></label>`;

/** Reads the figures of the ratings page or the week once, when it is opened or changed. */
export function ccLoad(D: LiveIdeas, st: CcView, at: number): void {
  if (st.tab === "ratings") {
    const all = ccServices(D); if (!all.includes(st.service)) st.service = all[0] ?? "";
    const s = D.ratingSummary(st.me, st.service, at, st.split), w = D.trend(st.me, st.service, CC_WEEKS, at), r = D.recommendScore(st.me, at);
    st.figures = s.ok && w.ok && r.ok ? { sum: s.value, trend: w.value, rec: r.value } : null;
  } else if (st.tab === "week") { const w = D.weeklySummary(st.me, at); st.week = w.ok ? w.value : undefined; }
}
const ccServices = (D: LiveIdeas): string[] => [...new Set(D.ratings.map((r) => r.service))].sort();

/** What needs someone now: many people reporting one service, and ratings that dropped. Nothing: nothing drawn. */
export function ccAlertsHtml(D: LiveIdeas, L: CcLook, at: number): string {
  const { t } = L, M = IDEAS.staff.many_reports;
  const many = D.manyReports(at).map((x) => alertNoteHtml(t, { word: "please_check", text: t("cc_alert_many", { service: L.service(x.service), n: ccNum(L, x.count), minutes: ccNum(L, M.window_minutes) }), how: t("cc_alert_many_how") }));
  const drop = ccDrops(D, at).map((x) => alertNoteHtml(t, { word: "please_check", text: t("cc_alert_drop", { service: L.service(x.service), group: x.split === "all" ? t("cc_all") : ccGroup(L, x.split as IdSplit, x.key), before: ccAvg(L, x.before100), now: ccAvg(L, x.now100) }), acts: [{ label: t("cc_look"), act: `cc:drop:${x.service}~${x.split}` }] }));
  return many.length + drop.length ? `<section class="cc-alerts" aria-label="${L.esc(t("cc_alerts"))}">${many.join("")}${drop.join("")}</section>` : "";
}
/** One line for each service: the drop for everyone, or where there is none, the group that dropped most. */
export function ccDrops(D: LiveIdeas, at: number): ReturnType<LiveIdeas["ratingDrops"]> {
  const by = new Map<string, ReturnType<LiveIdeas["ratingDrops"]>[number]>();
  for (const x of D.ratingDrops(at)) { const y = by.get(x.service); if (!y || (y.split !== "all" && (x.split === "all" || x.before100 - x.now100 > y.before100 - y.now100))) by.set(x.service, x); }
  return [...by.values()];
}
/** A group's own name: a country or a language in the reader's language, anything else as it is. */
function ccGroup(L: CcLook, split: IdSplit, key: string): string {
  if (split === "country") return L.country(key);
  if (split === "language") { try { return new Intl.DisplayNames([L.lang], { type: "language" }).of(key) ?? key; } catch { return key; } }
  return key.replace(/_/g, " ");
}

/** Comments: those that wait are read here before anyone sees them; the desk answers as LynkOmni. */
function ccTalk(D: LiveIdeas, L: CcLook, st: CcView, i: Idea): string {
  const { t, esc } = L, rows = i.comments.map((c) => `<li><p dir="auto">${esc(c.text)}</p><span class="cc-small">${esc(c.staff ? "LynkOmni" : t("fk_c_customer"))} · ${esc(L.day(c.at))}${c.state === "held" ? ` · ${esc(t("cc_c_off"))}` : ""}</span>${c.state === "waiting" ? `<div class="cc-acts"><button type="button" class="btn" data-act="cc:cshow:${c.id}">${esc(t("cc_c_show"))}</button><button type="button" class="btn ghost" data-act="cc:chold:${c.id}">${esc(t("cc_c_hold"))}</button></div>` : ""}</li>`).join("");
  return `<section class="cc-block"><h3>${esc(t("fk_comments"))}</h3>${rows ? `<ul class="cc-talk" data-order="fixed" data-why="time_size">${rows}</ul>` : ""}<div class="cc-form">${ccBox(L, st, "reply", "cc_reply", t("cc_note_hint"))}</div><button type="button" class="btn ghost" data-act="cc:reply">${esc(t("fk_send"))}</button></section>`;
}
/** What only staff keep: who looks after it, how much it helps and costs, votes from support cases, and the team's notes. */
function ccWork(D: LiveIdeas, L: CcLook, st: CcView, i: Idea): string {
  const { t, esc } = L, w = D.workOn(st.me, i.id); if (!w) return ""; const s = D.score(st.me, i.id), cases = D.askedIn(st.me, i.id), five = (k: string): (readonly [string, string])[] => [["0", t("cc_choose_level")] as const, ...[1, 2, 3, 4, 5].map((n) => [String(n), n === 1 ? t(k === "value" ? "cc_v_low" : "cc_e_low") : n === 5 ? t(k === "value" ? "cc_v_high" : "cc_e_high") : ccNum(L, n)] as const)];
  const people = menuOrder([...D.staff.keys()].map((id) => ({ id, label: L.person(id) })), L.lang).map((x) => [x.id, x.label] as const);
  return `<section class="cc-block"><h3>${esc(t("cc_plan"))}</h3><div class="cc-form">${ccPick(L, "ccWho", "cc:who", "cc_who", w.who, [["", t("cc_nobody")] as const, ...people])}${ccPick(L, "ccValue", "cc:value", "cc_value", String(w.value), five("value"))}${ccPick(L, "ccEffort", "cc:effort", "cc_effort", String(w.effort), five("effort"))}</div>${s === null ? "" : `<p>${esc(t("cc_score", { n: ccNum(L, s / 100) }))}</p>`}</section>
    <section class="cc-block"><h3>${esc(t("cc_votefor"))}</h3><div class="cc-form">${ccBox(L, st, "case", "cc_case", "LOCASE-1234-5678-9012")}</div><p class="cc-small">${esc(t("cc_case_note"))}</p><button type="button" class="btn ghost" data-act="cc:casevote">${esc(t("fk_vote"))}</button>${cases.length ? `<ul class="cc-rows" data-names="off">${cases.map((c) => `<li><code lang="en" dir="ltr">${esc(c)}</code></li>`).join("")}</ul>` : ""}</section>
    <section class="cc-block"><h3>${esc(t("cc_tnotes"))}</h3>${w.notes.length ? `<ul class="cc-talk" data-order="fixed" data-why="time_size">${w.notes.map((n) => `<li><p dir="auto">${esc(n.text)}</p><span class="cc-small">${esc(L.person(n.by))} · ${esc(L.day(n.at))}</span></li>`).join("")}</ul>` : ""}<div class="cc-form">${ccBox(L, st, "tnote", "cc_tnote_new", t("cc_note_hint"))}</div><button type="button" class="btn ghost" data-act="cc:tnote">${esc(t("cc_save"))}</button></section>`;
}
function ccOpen(D: LiveIdeas, L: CcLook, st: CcView): string {
  const { t, esc } = L, i = D.get(st.open); if (!i) return `<p class="cc-empty">${esc(t("cc_choose"))}</p>`;
  const moves = IDEAS.board.moves[i.status] as readonly IdStatus[], to = (moves as readonly string[]).includes(st.to) ? (st.to as IdStatus) : moves[0];
  const need = to ? (IDEAS.board.needs as Record<string, string>)[to] : "", labels = D.labels(st.me, i.id), on = new Map(labels.ok ? labels.value.map((x) => [x.tag, x.ref]) : []);
  const like = D.ideas.filter((x) => x !== i && !x.mergedInto && x.service === i.service), waits = i.public && i.moderated === "waiting";
  return `<article class="cc-idea"><h2>${esc(L.title(i))}</h2>${i.text ? `<p>${esc(i.text)}</p>` : ""}${i.picture ? `<div class="cc-shot">${pictureHtml(i.picture, t("cc_pic"), "4 / 3")}</div>` : ""}
    <p class="cc-meta"><span>${esc(L.service(i.service))}</span><span>${esc(t(CC_KIND[i.kind]))}</span><span>${esc(L.country(i.country))}</span><span>${esc(t("fk_votes", { n: ccNum(L, i.votes.size) }))}</span><span class="cc-chip">${esc(t(CC_STATUS[i.status]))}</span></p>
    ${ccTalk(D, L, st, i)}${waits ? `<section class="cc-block"><h3>${esc(t("cc_q_check"))}</h3><p>${esc(t("cc_check_rule"))}</p><div class="cc-acts"><button type="button" class="btn" data-act="cc:show:${i.id}">${esc(t("cc_on_board"))}</button><button type="button" class="btn ghost" data-act="cc:hold:${i.id}">${esc(t("cc_off_board"))}</button></div></section>` : ""}
    ${to ? `<section class="cc-block"><h3>${esc(t("cc_answer"))}</h3><div class="cc-form">${ccPick(L, "ccTo", "cc:to", "cc_move", to, moves.map((m) => [m, t(CC_STATUS[m])] as const))}${ccBox(L, st, "note", "cc_note", t("cc_note_hint"))}${need === "version" ? ccBox(L, st, "version", "cc_version", "1.4.0") + ccBox(L, st, "post", "cc_post", "lynkpos-sells-online") : need === "reason" ? ccBox(L, st, "reason", "cc_reason", t("cc_reason_hint")) : ""}</div><button type="button" class="btn" data-act="cc:move:${i.id}">${esc(t("cc_save"))}</button></section>` : ""}
    ${like.length ? `<section class="cc-block"><h3>${esc(t("cc_merge"))}</h3><div class="cc-form">${ccPick(L, "ccInto", "cc:into", "fk_similar", st.into, [["", t("cc_choose_one")] as const, ...menuOrder(like.map((x) => ({ id: x.id, label: L.title(x) })), L.lang).map((x) => [x.id, x.label] as const)])}</div><button type="button" class="btn ghost" data-act="cc:join:${i.id}">${esc(t("cc_merge_btn"))}</button></section>` : ""}
    ${ccWork(D, L, st, i)}
    <section class="cc-block"><h3>${esc(t("cc_labels"))}</h3><div class="cc-acts">${menuOrder(IDEAS.staff.tags.map((x) => ({ id: x as string, label: t(CC_LABEL[x]!) })), L.lang).map((x) => `<button type="button" class="btn ghost cc-label" aria-pressed="${on.has(x.id)}" data-act="cc:label:${x.id}">${esc(x.label)}${on.get(x.id) ? `: ${esc(on.get(x.id)!)}` : ""}</button>`).join("")}</div>${on.has("leader_gap") ? "" : ccBox(L, st, "gap", "cc_gap", t("cc_gap_hint"))}</section>
    <section class="cc-block"><h3>${esc(t("cc_history"))}</h3><ol class="cc-log">${i.notes.map((n) => `<li><strong>${esc(L.day(n.at))}</strong>: ${esc(t(CC_STATUS[n.status]))}${n.note ? `<br>${esc(n.note)}` : ""}${n.status === "done" && n.version ? `<br>${esc(t("fk_note_done", { version: n.version }))}` : ""}${n.reason ? `<br>${esc(t("fk_reason", { reason: n.reason }))}` : ""}</li>`).join("")}</ol></section></article>`;
}
/** The found ideas alone, drawn again after each key in Find so the box keeps its place. */
export function ccFound(D: LiveIdeas, L: CcLook, st: CcView, at: number): string {
  const { t, esc } = L, r = D.deskList(st.me, st.which, at, st.q, st.first, st.only), xs = r.ok ? r.value : [];
  return xs.length ? `<ul class="cc-list" data-order="fixed" data-why="time_size">${xs.map((i) => `<li><button type="button" class="cc-item" data-act="cc:open:${i.id}" aria-current="${i.id === st.open}"><strong>${esc(L.title(i))}</strong><span>${esc(L.service(i.service))} · ${esc(t("fk_votes", { n: ccNum(L, i.votes.size) }))}</span></button></li>`).join("")}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`;
}
/** The list as a table for a file or a print: no words of a person beyond the title, and never who sent it. */
export function ccTable(D: LiveIdeas, L: CcLook, st: CcView, at: number): { head: string[]; rows: string[][] } {
  const { t } = L, r = D.deskList(st.me, st.which, at, st.q, st.first, st.only), xs = r.ok ? r.value : [];
  return { head: ["fk_title", "fk_service", "fk_status", "fk_vote", "cc_who", "cc_plan"].map((k) => t(k)), rows: xs.map((i) => { const w = D.workOn(st.me, i.id), s = D.score(st.me, i.id); return [L.title(i), L.service(i.service), t(CC_STATUS[i.status]), String(i.votes.size), w?.who ? L.person(w.who) : "", s === null ? "" : String(s / 100)]; }) };
}
function ccIdeas(D: LiveIdeas, L: CcLook, st: CcView, at: number): string {
  const { t, esc } = L, n = (w: CcWhich): string => { const r = D.deskList(st.me, w, at); return ccNum(L, r.ok ? r.value.length : 0); };
  const rows = D.deskList(st.me, st.which, at, st.q, st.first, st.only), xs = rows.ok ? rows.value : [];
  const all = D.ideas.filter((i) => !i.mergedInto), any = ["", t("fk_filter_all")] as const, had = (k: "service" | "kind" | "country", label: (v: string) => string): (readonly [string, string])[] => [any, ...menuOrder([...new Set(all.map((i) => i[k] as string).filter(Boolean))].map((v) => ({ id: v, label: label(v) })), L.lang).map((x) => [x.id, x.label] as const)];
  const kinds = (Object.keys(CC_KIND) as IdKind[]).map((k) => ({ id: k as string, label: t(CC_KIND[k]) }));
  const add = `<button type="button" class="btn ghost" aria-expanded="${st.adding}" data-act="cc:adding">${esc(t("cc_newidea"))}</button>${st.adding ? `<section class="cc-block"><div class="cc-form">${ccBox(L, st, "ncase", "cc_case", "LOCASE-1234-5678-9012")}${ccBox(L, st, "ntitle", "fk_title", t("fk_title_hint"))}${ccPick(L, "ccNService", "cc:nservice", "fk_service", st.f["nservice"] ?? "lynkomni", menuOrder([...new Set(["lynkomni", ...(L.services?.() ?? all.map((i) => i.service))])].map((s) => ({ id: s, label: L.service(s) })), L.lang).map((x) => [x.id, x.label] as const))}${ccPick(L, "ccNKind", "cc:nkind", "fk_what", st.f["nkind"] ?? "idea", menuOrder(kinds, L.lang).map((x) => [x.id, x.label] as const))}</div><p class="cc-small">${esc(t("cc_case_note"))}</p><button type="button" class="btn" data-act="cc:addcase">${esc(t("cc_save"))}</button></section>` : ""}`;
  const which: [CcWhich, string][] = [["check", "cc_q_check"], ["reply", "cc_q_reply"], ["mine", "cc_mine"], ...IDEAS.board.statuses.map((s) => [s, CC_STATUS[s]] as [CcWhich, string]), ["all", "fk_filter_all"]];
  return `<div class="cc-grid"><div class="cc-side">${ccPick(L, "ccWhich", "cc:which", "cc_show", st.which, which.map(([w, k]) => [w, `${t(k)} (${n(w)})`] as const))}${ccPick(L, "ccOnlyS", "cc:oservice", "fk_service", st.only.service, had("service", L.service))}${ccPick(L, "ccOnlyK", "cc:okind", "fk_what", st.only.kind, had("kind", (v) => t(CC_KIND[v as IdKind])))}${ccPick(L, "ccOnlyC", "cc:ocountry", "cc_s_country", st.only.country, had("country", L.country))}
    <label class="field" for="cc_q"><span>${esc(t("cc_find"))}</span><input type="search" id="cc_q" data-in="cc:q" data-recents value="${esc(st.q)}" placeholder="${esc(t("fk_search_hint"))}" autocomplete="off"></label><button type="button" class="btn ghost" aria-pressed="${st.first}" data-act="cc:first">${esc(t("cc_first"))}</button>
    <div id="ccList">${ccFound(D, L, st, at)}</div>${xs.length && L.outputs ? L.outputs() : ""}${add}</div>
    <div class="cc-main">${ccOpen(D, L, st)}</div></div>`;
}
const ccBar = (label: string, value: string, part: number): string => `<li><span>${label}</span><span class="cc-track" aria-hidden="true"><i style="inline-size:${part}%"></i></span><strong>${value}</strong></li>`;
function ccRatings(D: LiveIdeas, L: CcLook, st: CcView, at: number, cases: { n: number; average100: number } | null): string {
  const { t, esc } = L, F = st.figures, few = `<p>${esc(t("cc_too_few"))}</p>`, hid = `<p class="cc-small">${esc(t("cc_hidden", { n: ccNum(L, IDEAS.staff.min_group) }))}</p>`;
  if (!F) return `<p class="cc-empty">${esc(t("cc_none"))}</p>`;
  const top = Math.max(1, ...(F.sum.spread ?? [0])), stars = [...IDEAS.rating.scale].reverse();
  const picks = `<div class="cc-form">${ccPick(L, "ccService", "cc:service", "fk_service", st.service, menuOrder(ccServices(D).map((s) => ({ id: s, label: L.service(s) })), L.lang).map((x) => [x.id, x.label] as const))}${ccPick(L, "ccSplit", "cc:split", "cc_split", st.split, menuOrder(IDEAS.rating.splits.map((s) => ({ id: s as string, label: t(CC_SPLIT[s]) })), L.lang).map((x) => [x.id, x.label] as const))}</div>`;
  const card = (head: string, body: string): string => `<section class="cc-block"><h3>${esc(head)}</h3>${body}</section>`;
  return `${picks}<div class="cc-cards">
    ${card(L.service(st.service), F.sum.avg100 === null ? few : `<p class="cc-big">${esc(ccAvg(L, F.sum.avg100))}</p><p>${esc(t("cc_people", { n: ccNum(L, F.sum.count) }))}</p><ul class="cc-bars" data-order="fixed" data-why="time_size">${stars.map((s) => { const n = F.sum.spread![s - 1]!; return ccBar(esc(t(CC_STAR[s] ?? idStarWord(s))), ccNum(L, n), Math.floor((n * 100) / top)); }).join("")}</ul>`)}
    ${card(t("cc_trend"), F.trend.every((x) => x === null) ? few : `<ul class="cc-bars" data-order="fixed" data-why="time_size">${F.trend.map((a, k) => ccBar(esc(L.day(at - (CC_WEEKS - 1 - k) * 7 * 86400000)), a === null ? "·" : esc(new Intl.NumberFormat(L.lang, { minimumFractionDigits: 2 }).format(a / 100)), a === null ? 0 : Math.floor(a / 5))).join("")}</ul>${hid}`)}
    ${card(t(CC_SPLIT[st.split]), F.sum.groups.every((g) => g.avg100 === null) ? few : `<ul class="cc-rows">${F.sum.groups.filter((g) => g.avg100 !== null).map((g) => `<li><span>${esc(ccGroup(L, st.split, g.key))}</span><span>${esc(t("cc_people", { n: ccNum(L, g.count) }))}</span><strong>${esc(ccAvg(L, g.avg100!))}</strong></li>`).join("")}</ul>${hid}`)}
    ${card(t("cc_cases"), cases ? `<p class="cc-big">${esc(ccAvg(L, cases.average100))}</p><p>${esc(t("cc_people", { n: ccNum(L, cases.n) }))}</p>` : few)}
    ${card(t("cc_recommend"), F.rec ? `<p class="cc-big">${esc(ccSigned(L, F.rec.score, 0))}</p><p>${esc(t("cc_people", { n: ccNum(L, F.rec.n) }))}</p><p class="cc-small">${esc(t("cc_recommend_note"))}</p>` : few)}</div>`;
}
function ccWeekHtml(D: LiveIdeas, L: CcLook, st: CcView): string {
  const { t, esc } = L, W = st.week, only = `<p class="cc-small">${esc(t("cc_only"))}</p>`; if (!W) return `<p class="cc-empty">${esc(t("cc_quiet"))}</p>${only}`;
  return `<div class="cc-cards"><section class="cc-block"><h3>${esc(t("cc_ideas"))}</h3><ul class="cc-rows" data-order="fixed" data-why="steps"><li>${esc(t("cc_new", { n: ccNum(L, W.newIdeas) }))}</li><li>${esc(t("cc_moved", { n: ccNum(L, W.moved) }))}</li><li>${esc(t("cc_done", { n: ccNum(L, W.done) }))}</li></ul></section>
    ${W.top.length ? `<section class="cc-block"><h3>${esc(t("fk_sort_most_voted"))}</h3><ol class="cc-rows" data-order="fixed" data-why="time_size">${W.top.map((x) => `<li><span>${esc(L.title(D.get(x.id)!))}</span><strong>${esc(t("fk_votes", { n: ccNum(L, x.votes) }))}</strong></li>`).join("")}</ol></section>` : ""}
    ${W.services.some((x) => x.now100 !== null) ? `<section class="cc-block"><h3>${esc(t("cc_ratings"))}</h3><ul class="cc-rows">${W.services.filter((x) => x.now100 !== null).map((x) => `<li><span>${esc(L.service(x.service))}</span><strong>${esc(ccAvg(L, x.now100!))}</strong>${x.change100 === null ? "" : `<span>${esc(t("cc_change", { n: ccSigned(L, x.change100 / 100, 2) }))}</span>`}</li>`).join("")}</ul></section>` : ""}</div>${only}`;
}
/** The whole desk. `cases` is the average of solved support cases (ts/src/supportauto.ts ratings(), nothing under 5). */
export function ccDeskHtml(D: LiveIdeas, L: CcLook, st: CcView, at: number, cases: { n: number; average100: number } | null): string {
  const { t, esc } = L; if (!D.staff.has(st.me)) return `<p class="cc-empty">${esc(t("cc_none"))}</p>`;
  const tabs = menuOrder((["ideas", "ratings", "week"] as const).filter((k) => k !== "week" || ccMayWeek(D, st.me)).map((k) => ({ id: k, label: t(k === "ideas" ? "cc_ideas" : k === "ratings" ? "cc_ratings" : "cc_week") })), L.lang);
  return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}${ccAlertsHtml(D, L, at)}<nav class="cc-tabs" aria-label="${esc(t("cc_desk"))}">${tabs.map((x) => `<button type="button" class="cc-tab" data-act="cc:tab:${x.id}" aria-current="${x.id === st.tab}">${esc(x.label)}</button>`).join("")}</nav>
    ${st.tab === "ratings" ? ccRatings(D, L, st, at, cases) : st.tab === "week" ? ccWeekHtml(D, L, st) : ccIdeas(D, L, st, at)}`;
}
const CC_NEEDS: Readonly<Record<string, [string, string, string]>> = { needs_note: ["cc_need_note", "cc_note", "cc_note"], needs_version: ["cc_need_version", "cc_version", "cc_version"], needs_reason: ["cc_need_reason", "cc_reason", "cc_reason"], post_address: ["cc_need_post", "cc_post", "cc_post"], needs_ref: ["cc_need_gap", "cc_gap", "cc_gap"] };
/** One press. True when it was the desk's. Offline nothing is written: the desk works only with the cloud. */
export function ccDeskAct(D: LiveIdeas, st: CcView, t: CcT, online: boolean, at: number, act: string): boolean {
  const [area, what = "", v = ""] = act.split(":"); if (area !== "cc") return false;
  st.msg = null;
  if (what === "open") { st.open = v; st.f = {}; st.to = ""; st.into = ""; return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (what === "tab") { st.tab = v === "ratings" ? "ratings" : v === "week" && ccMayWeek(D, st.me) ? "week" : "ideas"; ccLoad(D, st, at); return true; }
  if (what === "drop") { const [s = "", split = ""] = v.split("~"); st.tab = "ratings"; st.service = s; if (split !== "all") st.split = split as IdSplit; ccLoad(D, st, at); return true; }
  let r: { ok: boolean; error?: string }, said = "cc_ok";
  if (what === "first") { st.first = !st.first; return true; }
  if (what === "cshow" || what === "chold") r = D.checkComment(st.me, st.open, Number(v), what === "cshow", at);
  else if (what === "reply") r = D.comment(st.me, st.open, st.f["reply"] ?? "", at);
  else if (what === "tnote") r = D.setWork(st.me, st.open, { note: st.f["tnote"] ?? "" }, at);
  else if (what === "adding") { st.adding = !st.adding; return true; }
  else if (what === "addcase") { const x = D.ideaFromCase(st.me, { ref: st.f["ncase"] ?? "", kind: (st.f["nkind"] ?? "idea") as IdKind, service: st.f["nservice"] ?? "lynkomni", title: st.f["ntitle"] ?? "", lang: "en", country: "" }, at); r = x; if (x.ok) { st.adding = false; st.open = x.value.id; st.which = "check"; } }
  else if (what === "casevote") r = D.voteForCase(st.me, st.open, st.f["case"] ?? "", at);
  else if (what === "show" || what === "hold") r = D.moderate(st.me, v, what === "show", at);
  else if (what === "move") {
    const i = D.get(v), moves = i ? (IDEAS.board.moves[i.status] as readonly IdStatus[]) : [], to = (moves as readonly string[]).includes(st.to) ? (st.to as IdStatus) : moves[0];
    if (!to) return true;
    r = D.setStatus(st.me, v, to, { note: st.f["note"] ?? "", version: st.f["version"], reason: st.f["reason"], post: st.f["post"] }, at); said = "cc_ok_told";
  } else if (what === "join") {
    if (!st.into) { st.msg = { level: "error", text: t("cc_choose_one"), fix: { label: t("fk_similar"), focus: "ccInto" } }; return true; }
    r = D.merge(st.me, v, st.into, at); if (r.ok) st.open = st.into;
  } else if (what === "label") {
    const has = D.labels(st.me, st.open), on = has.ok && has.value.some((x) => x.tag === v);
    r = on ? D.untag(st.me, st.open, v, at) : D.tag(st.me, st.open, v as (typeof IDEAS.staff.tags)[number], v === "leader_gap" ? st.f["gap"] ?? "" : "", at);
  } else return false;
  if (r.ok) { st.f = {}; st.to = ""; st.into = ""; st.msg = { level: "success", text: t(said) }; return true; }
  const n = CC_NEEDS[r.error ?? ""];
  const n2: Record<string, [string, string]> = { reply: ["cc_reply", "cc_reply"], tnote: ["cc_tnote_new", "cc_tnote"], casevote: ["cc_case", "cc_case"], addcase: r.error === "needs_case" ? ["cc_case", "cc_ncase"] : ["fk_title", "cc_ntitle"] }, m = n2[what];
  if (m) { st.msg = { level: "error", text: t(r.error === "case_voted" ? "cc_case_twice" : r.error === "needs_case" ? "cc_case_need" : r.error === "private_words" ? "fk_private_words" : r.error === "not_found" ? "cc_not_open" : "fk_empty"), fix: { label: t(m[0]), focus: m[1] } }; return true; }
  st.msg = n ? { level: "error", text: t(n[0]), fix: { label: t(n[1]), focus: n[2] } } : { level: "error", text: t("fk_not_found"), fix: { label: t("cc_ideas"), act: "cc:tab:ideas" } };
  return true;
}
/** Typing is kept; choosing redraws. Returns "typed", "chosen" or "". */
export function ccDeskInput(D: LiveIdeas, st: CcView, at: number, box: string, value: string): "typed" | "chosen" | "" {
  const [area, k = ""] = box.split(":"); if (area !== "cc") return "";
  if (k === "which") { st.which = value as CcWhich; const r = D.deskList(st.me, st.which, at); if (r.ok && !r.value.some((i) => i.id === st.open)) st.open = ""; return "chosen"; }
  if (k === "oservice" || k === "okind" || k === "ocountry") { st.only[k.slice(1) as "service" | "kind" | "country"] = value; return "chosen"; }
  if (k === "q") { st.q = value; return "typed"; }
  if (k === "who") { D.setWork(st.me, st.open, { who: value }, at); return "chosen"; }
  if (k === "value" || k === "effort") { D.setWork(st.me, st.open, { [k]: Number(value) }, at); return "chosen"; }
  if (k === "to") { st.to = value; return "chosen"; }
  if (k === "into") { st.into = value; return "typed"; }
  if (k === "service") { st.service = value; ccLoad(D, st, at); return "chosen"; }
  if (k === "split") { st.split = value as IdSplit; ccLoad(D, st, at); return "chosen"; }
  st.f[k] = value; return "typed";
}
