/** The hiring team's own tools in LynkJobs (section 8B; claude/lynkomni-options-lynkjobs.md piece 4), on the rules of jobtools.ts: finding and
 *  sorting jobs and people, a job from an earlier one, notes, labels, ready messages, the questions of an interview, somebody who came by
 *  themselves, people kept for later, kept searches, friends of the staff, the parts of the team, and agencies. Drawn only here, inside
 *  ts/src/jobsdesk.ts. Nothing here ranks or refuses anybody. Words jd_ in web/jobsdesk; acts and ticks ht:<what>:<id>; typing as in jobsfree.ts. */
import { JOBS } from "./jobs.generated.js";
import type { JbApp, JbDraft, JbJob, JbRes } from "./jobslive.js";
import type { JhFind, LiveHire } from "./jobtools.js";
import type { JdEngines, JdLook, JdState } from "./jobsdesk.js";
import { frBack, frBox, frMore, frOpen } from "./jobsfree.js";
import { copyFieldHtml } from "./copyfield.js";
import { juBtn, juCard, juP, juRow } from "./jobsui.js";
import { menuOrder } from "./navigation.js";

const HTM = JOBS.team;
type Opt = readonly [string, string];
const hsName = (L: JdLook, s: string): string => `<bdi data-names="off">${L.esc(s)}</bdi>`;
const hsStaff = (E: JdEngines, id: string): string => E.H.staff.find((s) => s.id === id)?.name ?? id;
const hsMay = (E: JdEngines, st: JdState, roles: readonly string[]): boolean => E.H.may(st.who, st.org, roles);
const hsAz = (L: JdLook, l: readonly Opt[]): Opt[] => menuOrder(l.map(([id, label]) => ({ id, label })), L.lang).map((x) => [x.id, x.label] as const);
/** A drop-down. steps: in the order of the work, not of the alphabet. */
function hsPick(L: JdLook, box: string, label: string, now: string, opts: readonly Opt[], first = "", steps = false): string {
  const id = `hs-${box.replace(/[^\w-]/g, "-")}`, l = steps ? opts : hsAz(L, opts);
  return `<label class="jo-field" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="${L.esc(box)}"${steps ? ' data-order="fixed" data-why="steps"' : ""}>${first ? `<option value="">${L.esc(first)}</option>` : ""}${l.map(([k, w]) => `<option value="${L.esc(k)}"${k === now ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
}
const hsTick = (L: JdLook, st: JdState, name: string, inner: string): string => `<label class="jo-tick"><input type="checkbox" data-in="ht:${L.esc(name)}"${st.fr[name] ? " checked" : ""}><span>${inner}</span></label>`;
const hsFind = (L: JdLook, st: JdState, name: string, key: string, hint: string): string => `<label class="jo-field" for="hs-${name}"><span>${L.esc(L.t(key))}</span><input id="hs-${name}" type="search" data-in="hz:${name}" data-recents="${name}" value="${L.esc(st.find[name] ?? "")}" placeholder="${L.esc(hint)}" autocomplete="off"></label>`;

// ---- finding and sorting ----
export function hsJobsBar(L: JdLook, st: JdState): string {
  return juCard(`${hsFind(L, st, "jobs", "jd_z_job", L.t("jd_title_hint"))}<div class="jo-two">${hsPick(L, "hz:state", L.t("jd_z_state"), st.find["state"] ?? "", JOBS.job.states.map((s) => [s, L.t(`jd_j_${s}`)] as const), L.t("jo_any"), true)}${hsPick(L, "hz:sort", L.t("jf_sort"), st.find["sort"] ?? "", HTM.job_sorts.map((s) => [s, L.t(s === "newest" ? "jf_sort_new" : `jd_so_${s}`)] as const), L.t("jo_any"))}</div>${juRow([juBtn(L, "ht:look", "jo_search")])}`);
}
export const hsJobs = (E: JdEngines, st: JdState): JbJob[] | null => (st.find["jobs"]?.trim() || st.find["state"] || st.find["sort"] ? E.T.jobsOf(st.who, st.org, { words: st.find["jobs"] ?? "", ...(st.find["state"] ? { state: st.find["state"] } : {}), sort: (st.find["sort"] || "newest") as (typeof HTM.job_sorts)[number] }) : null);
export function hsPeopleBar(L: JdLook, E: JdEngines, st: JdState): string {
  const labels = E.T.labelsOf(st.org), jobs = E.H.jobs.filter((j) => j.org === st.org && j.state !== "draft"), steps = [...JOBS.apply.stages.map((s) => [s, L.t(`jo_s_${s}`)] as const), ...JOBS.apply.ends.map((s) => [s, L.t(`jd_e_${s}`)] as const)];
  return juCard(`${hsFind(L, st, "people", "jd_z_people", L.t("jd_must_hint"))}<div class="jo-two">${hsPick(L, "hz:stage", L.t("jd_col_step"), st.find["stage"] ?? "", steps, L.t("jo_any"), true)}${hsPick(L, "hz:pjob", L.t("jd_fig_job"), st.find["pjob"] ?? "", jobs.map((j) => [j.id, j.title] as const), L.t("jd_fig_all"))}${labels.length ? hsPick(L, "hz:label", L.t("jd_z_label"), st.find["label"] ?? "", labels.map((x) => [x, x] as const), L.t("jo_any")) : ""}${hsPick(L, "hz:psort", L.t("jf_sort"), st.find["psort"] ?? "", HTM.people_sorts.map((s) => [s, L.t(s === "newest" ? "jf_sort_new" : s === "name" ? "jd_so_title" : `jd_so_${s}`)] as const), L.t("jo_any"))}</div>${juRow([juBtn(L, "ht:look", "jo_search")])}`);
}
/** Who fits what is chosen, or null when nothing is chosen. */
export function hsPeople(E: JdEngines, st: JdState): JbApp[] | null {
  const z = st.find, d: JhFind = { words: z["people"] ?? "", ...(z["stage"] ? { stage: z["stage"] } : {}), ...(z["label"] ? { label: z["label"] } : {}), ...(z["pjob"] ? { job: z["pjob"] } : {}), sort: (z["psort"] || "waits") as (typeof HTM.people_sorts)[number] };
  return z["people"]?.trim() || z["stage"] || z["label"] || z["pjob"] || z["psort"] ? E.T.peopleOf(st.who, st.org, d) : null;
}

// ---- a job from an earlier or a ready one ----
export function hsFrom(L: JdLook, E: JdEngines, st: JdState): string {
  if (!hsMay(E, st, JOBS.job.write)) return ""; const T = E.T, ready = T.templates.filter((x) => x.org === st.org), jobs = T.jobsOf(st.who, st.org); if (!ready.length && !jobs.length) return ""; if (!frOpen(st, "from")) return juRow([frMore(L, "from", "jd_from")]);
  const one = (act: string, name: string, more = ""): string => `<li><strong data-names="off" dir="auto">${L.esc(name)}</strong>${juRow([juBtn(L, act, "jd_from_use", "", name), more])}</li>`;
  return juCard(`<h2>${L.esc(L.t("jd_from"))}</h2>${juP(L, L.t("jd_from_why"), "")}${ready.length ? `<h3>${L.esc(L.t("jd_ready_jobs"))}</h3><ul class="jo-parts">${hsAz(L, ready.map((x) => [x.id, x.name] as const)).map(([id, name]) => one(`ht:from:t:${id}`, name, juBtn(L, `ht:untemplate:${id}`, "jf_s_end", "", name))).join("")}</ul>` : ""}${jobs.length ? `<h3>${L.esc(L.t("jd_tab_jobs"))}</h3><ul class="jo-parts">${jobs.map((j) => one(`ht:from:j:${j.id}`, j.title)).join("")}</ul>` : ""}${juRow([frBack(L)])}`);
}

// ---- beside one job ----
/** One row of what the team can do for this job; one part is open at a time, so who applied stays close. */
export function hsJob(L: JdLook, E: JdEngines, st: JdState, j: JbJob): string {
  const T = E.T, write = hsMay(E, st, JOBS.job.write), sealed = E.H.scored.some((x) => E.H.app(x.app)?.job === j.id), had = T.asksFor(st.who, j.id), asks = !!j.criteria.length && (had.length > 0 || (write && !sealed)), hand = j.state === "open" && !j.abroad && hsMay(E, st, JOBS.apply.decide);
  if (write && frOpen(st, "ready")) return juCard(`<h2>${L.esc(L.t("jd_keep_ready"))}</h2>${frBox(L, st, "t_name", "jd_ready_name", L.t("jd_ready_name_hint"), { must: true })}${juRow([juBtn(L, `ht:template:${j.id}`, "jo_save", "jo-main"), frBack(L)])}`);
  if (asks && frOpen(st, "iq")) return hsAsks(L, E, st, j, had, write && !sealed); if (hand && frOpen(st, "hand")) return hsHand(L, st, j);
  if (j.state === "open" && frOpen(st, "fr")) { const link = T.friends.find((x) => x.by === st.who && x.job === j.id && x.app === null); return juCard(`<h2>${L.esc(L.t("jd_fr"))}</h2>${juP(L, L.t("jd_fr_why"), "")}${link ? copyFieldHtml(L.t, { name: L.t("jd_fr_go"), value: L.jobAddress(j.id, link.code) }) : ""}${juRow([link ? "" : juBtn(L, `ht:friend:${j.id}`, "jd_fr_get", "jo-main"), frBack(L)])}`); }
  const row = [asks ? frMore(L, "iq", "jd_iq", j.title) : "", hand ? frMore(L, "hand", "jd_hand", j.title) : "", j.state === "open" ? frMore(L, "fr", "jd_fr_go", j.title) : "", write ? juBtn(L, `ht:from:j:${j.id}`, "jd_use_again", "", j.title) : "", write ? frMore(L, "ready", "jd_keep_ready", j.title) : ""]; return row.some(Boolean) ? juCard(juRow(row)) : "";
}
function hsAsks(L: JdLook, E: JdEngines, st: JdState, j: JbJob, had: ReturnType<LiveHire["asksFor"]>, may: boolean): string {
  const n = Number(st.fr["iq_n"] ?? Math.max(had.length, 1)), staff = E.H.staff.filter((s) => s.org === st.org).map((s) => [s.id, s.name] as const);
  return juCard(`<h2>${L.esc(L.t("jd_iq"))}</h2>${may ? `${juP(L, L.t("jd_iq_why"), "")}${Array.from({ length: n }, (_, i) => `${frBox(L, st, `iq_t${i}`, "jd_ask_text", L.t("jd_iq_hint"), { was: had[i]?.text ?? "", area: true })}${hsPick(L, `ht:iq_w${i}`, L.t("jd_iq_who"), st.fr[`iq_w${i}`] ?? had[i]?.who ?? "", staff, L.t("jd_iq_all"))}`).join("")}${juRow([juBtn(L, `ht:asks:${j.id}`, "jo_save", "jo-main"), n < HTM.questions_most ? juBtn(L, `ht:iqmore:${n + 1}`, "jd_ask_in") : "", frBack(L)])}` : `<ol class="jo-list" data-names="off">${had.map((q) => `<li><span dir="auto">${L.esc(q.text)}</span> · ${L.esc(q.who ? hsStaff(E, q.who) : L.t("jd_iq_all"))}</li>`).join("")}</ol>${juRow([frBack(L)])}`}`);
}
function hsHand(L: JdLook, st: JdState, j: JbJob): string {
  const said = (q: JbJob["asks"][number]): string => { const b = `ha_${q.id}`, v = st.fr[b] ?? "", l: Opt[] = q.kind === "yes_no" ? [["yes", L.t("jo_yes")], ["no", L.t("jo_no")]] : (q.choices ?? []).map((c) => [c, c] as const); return q.kind === "yes_no" || q.kind === "choice" ? hsPick(L, `ht:${b}`, q.text, v, l, L.t("jo_choose")) : `<label class="jo-field" for="hs-${b}"><span data-names="off" dir="auto">${L.esc(q.text)}</span><input id="hs-${b}" data-in="fr:${b}" value="${L.esc(v)}"${q.kind === "number" ? ' inputmode="numeric"' : ""} placeholder="${L.esc(L.t(q.kind === "number" ? "jo_number_hint" : "jo_answer_hint"))}" autocomplete="off"></label>`; };
  return juCard(`<h2>${L.esc(L.t("jd_hand"))}</h2>${hsPick(L, "ht:h_way", L.t("jd_hand_way"), st.fr["h_way"] ?? HTM.by_hand[0], HTM.by_hand.map((w) => [w, L.t(`jd_way_${w}`)] as const))}${frBox(L, st, "h_name", "jd_hand_name", L.t("jo_me_name_hint"), { must: true })}${frBox(L, st, "h_skills", "jo_me_skills", L.t("jd_must_hint"))}${frBox(L, st, "h_note", "jd_hand_note", L.t("jd_hand_hint"), { area: true })}${j.asks.map(said).join("")}${hsTick(L, st, "h_yes", L.esc(L.t("jd_hand_yes")))}${juP(L, L.t("jd_tell"))}${juRow([juBtn(L, `ht:hand:${j.id}`, "jd_hand_in", "jo-main"), frBack(L)])}`);
}

// ---- beside one person ----
/** Where they came from, when somebody brought them or nobody can write to them. */
export function hsCame(L: JdLook, E: JdEngines, a: JbApp): string {
  const by = E.T.sentBy(a.id), ag = a.agency ? E.H.org(a.agency)?.name ?? "" : ""; return `${by ? juP(L, L.t("jd_fr_sent", { who: hsStaff(E, by) }), "") : ""}${ag ? juP(L, L.t("jd_ag_from", { who: ag }), "") : ""}${E.T.tellThem(a.id) && !a.gone ? juP(L, L.t("jd_tell"), "jo-tag") : ""}`;
}
export function hsApp(L: JdLook, E: JdEngines, st: JdState, a: JbApp): string {
  if (a.gone) return ""; const T = E.T, decide = hsMay(E, st, JOBS.apply.decide), mine = T.labels.filter((x) => x.app === a.id).map((x) => x.text), free = T.labelsOf(st.org).filter((x) => !mine.includes(x)), notes = T.notesOf(st.who, a.id), staff = E.H.staff.filter((s) => s.org === st.org && s.id !== st.who && E.H.view(s.id, a.id) !== null);
  const tag = (x: string, on: boolean): string => `<button type="button"${on ? ' class="jo-chosen"' : ""} data-act="ht:label:${a.id}:${on ? 0 : 1}:${L.esc(encodeURIComponent(x))}" aria-label="${L.esc(`${L.t(on ? "jf_off" : "jc_add")}: ${x}`)}"><bdi data-names="off">${L.esc(x)}</bdi><span aria-hidden="true"> ${on ? "×" : "+"}</span></button>`, az = (l: string[]): string[] => hsAz(L, l.map((x) => [x, x] as const)).map((x) => x[0]);
  const labels = !decide ? "" : juCard(`<h2>${L.esc(L.t("jd_lab"))}</h2>${mine.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jd_lab"))}">${az(mine).map((x) => tag(x, true)).join("")}</div>` : juP(L, L.t("jd_lab_why"), "")}${frOpen(st, "lab") ? `${free.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jc_add"))}">${az(free).map((x) => tag(x, false)).join("")}</div>` : ""}${frBox(L, st, "l_new", "jd_lab_new", L.t("jd_lab_hint"))}${juRow([juBtn(L, `ht:label:${a.id}:1:`, "jc_add", "jo-main"), frBack(L)])}` : juRow([frMore(L, "lab", "jd_lab_new")])}`);
  return labels + juCard(`<h2>${L.esc(L.t("jd_note"))}</h2>${notes.length ? `<ul class="jo-parts">${notes.map((x) => `<li><span data-names="off" dir="auto">${L.esc(x.words)}</span><span class="jo-note">${hsName(L, hsStaff(E, x.by))} · ${L.esc(L.when(x.at))}${x.names.length ? ` · @ ${x.names.map((n) => hsName(L, hsStaff(E, n))).join(", ")}` : ""}</span>${x.by === st.who ? juRow([juBtn(L, `ht:unnote:${x.id}`, "jf_s_end", "", x.words.slice(0, 40))]) : ""}</li>`).join("")}</ul>` : ""}
    ${frOpen(st, "note") ? `${frBox(L, st, "n_words", "jd_note_new", L.t("jd_note_hint"), { area: true, must: true })}${staff.length ? `<fieldset class="jd-set"><legend>${L.esc(L.t("jd_note_who"))}</legend>${staff.map((s) => hsTick(L, st, `nw_${s.id}`, hsName(L, s.name))).join("")}</fieldset>` : ""}${juRow([juBtn(L, `ht:note:${a.id}`, "jo_save", "jo-main"), frBack(L)])}` : juRow([frMore(L, "note", "jd_note_new")])}${juP(L, L.t("jd_note_why"))}`);
}
/** Ready messages for this box: one tap writes the words, and they can still be changed. */
export function hsReady(L: JdLook, E: JdEngines, st: JdState, use: (typeof HTM.ready_for)[number], box: string): string {
  const l = E.T.readies.filter((x) => x.org === st.org && x.use === use); return l.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jd_msg"))}"><span class="jo-note">${L.esc(L.t("jd_msg"))}</span>${hsAz(L, l.map((x) => [x.id, x.name] as const)).map(([id, name]) => `<button type="button" data-act="ht:use:${id}:${box}"><bdi data-names="off">${L.esc(name)}</bdi></button>`).join("")}</div>` : "";
}
/** Under somebody kept for later: ask whether another job suits them. */
export function hsKept(L: JdLook, E: JdEngines, st: JdState, a: JbApp): string {
  if (E.T.tellThem(a.id)) return juP(L, L.t("jd_tell")); const asked = E.T.asked.filter((x) => E.H.app(x.app)?.person === a.person).map((x) => x.job), jobs = E.H.jobs.filter((j) => j.org === st.org && j.state === "open" && !asked.includes(j.id) && E.H.shut(a.person, j.id) === null), was = asked.map((i) => E.H.job(i)?.title ?? "").filter(Boolean);
  return `${was.length ? `<p class="jo-note">${L.esc(L.t("jd_kept_asked"))} ${was.map((x) => hsName(L, x)).join(", ")}</p>` : ""}${!jobs.length ? "" : frOpen(st, `kept:${a.id}`) ? `${hsPick(L, "ht:k_job", L.t("jd_fig_job"), st.fr["k_job"] ?? "", jobs.map((j) => [j.id, j.title] as const), L.t("jo_choose"))}${juRow([juBtn(L, `ht:ask:${a.id}`, "jo_send", "jo-main"), frBack(L)])}` : juRow([frMore(L, `kept:${a.id}`, "jd_kept_ask")])}`;
}

// ---- kept searches for people ----
export function hsSearches(L: JdLook, E: JdEngines, st: JdState): string {
  const l = E.T.searches.filter((x) => x.org === st.org && x.by === st.who), can = !!(st.f["find"] ?? "").trim();
  return `${l.length ? juCard(`<h2>${L.esc(L.t("jd_srch"))}</h2><ul class="jo-parts">${l.map((x) => { const n = E.T.fresher(st.who, x.id); return `<li><strong data-names="off" dir="auto">${L.esc(x.name)}</strong><span data-names="off">${L.esc(x.skills.join(", "))}</span>${n ? juP(L, L.t("jd_srch_new", { n: L.num(n) }), "jo-tag") : ""}${juRow([juBtn(L, `ht:search:${x.id}`, "jo_search", "", x.name), juBtn(L, `ht:unsearch:${x.id}`, "jf_s_end", "", x.name)])}</li>`; }).join("")}</ul>${juP(L, L.t("jd_srch_why"))}`) : ""}${!can ? "" : frOpen(st, "srch") ? juCard(`${frBox(L, st, "q_name", "jd_ready_name", L.t("jd_srch_hint"), { must: true })}${juRow([juBtn(L, "ht:keepsearch", "jo_save", "jo-main"), frBack(L)])}`) : juRow([frMore(L, "srch", "jd_srch_keep")])}`;
}

// ---- the team ----
export function hsTeam(L: JdLook, E: JdEngines, st: JdState): string {
  const give = hsMay(E, st, HTM.give), staff = E.H.staff.filter((s) => s.org === st.org), all = [...staff.map((s) => ({ id: s.id, name: s.name, role: s.role as string })), ...(give ? (E.mates ?? []).filter((m) => m.org === st.org && !staff.some((s) => s.id === m.id)).map((m) => ({ id: m.id, name: m.name, role: "" })) : [])], T = E.T, msgs = T.readies.filter((x) => x.org === st.org), jobs = T.templates.filter((x) => x.org === st.org);
  const who = `<h2>${L.esc(L.t("jd_tab_team"))}</h2>${juP(L, L.t("jd_team_why"), "")}<ul class="jo-parts">${hsAz(L, all.map((x) => [x.id, x.name] as const)).map(([id, name]) => { const role = all.find((x) => x.id === id)!.role, open = give && id !== st.who && (!role || (HTM.parts as readonly string[]).includes(role)); return `<li><strong>${hsName(L, name)}</strong>${open ? hsPick(L, `ht:part:${id}`, L.t("jd_part"), role, HTM.parts.map((p) => [p, L.t(`jd_r_${p}`)] as const), L.t("jd_part_none"), true) : `<span>${L.esc(L.t(role ? `jd_r_${role}` : "jd_part_none"))}</span>`}</li>`; }).join("")}</ul>`;
  const form = (id: string, x?: { name: string; use: string; words: string }): string => `${hsPick(L, "ht:g_use", L.t("jd_msg_for"), st.fr["g_use"] ?? x?.use ?? HTM.ready_for[0], HTM.ready_for.map((u) => [u, L.t(`jd_msg_${u}`)] as const))}${frBox(L, st, "g_name", "jd_ready_name", L.t("jd_words_them_hint"), { must: true, was: x?.name ?? "" })}${frBox(L, st, "g_words", "jd_words_them", L.t("jd_words_them_hint"), { must: true, area: true, was: x?.words ?? "" })}${juRow([juBtn(L, `ht:ready:${id}`, "jo_save", "jo-main"), frBack(L)])}`;
  const ready = `<h2>${L.esc(L.t("jd_msg"))}</h2>${msgs.length ? `<ul class="jo-parts">${hsAz(L, msgs.map((x) => [x.id, x.name] as const)).map(([id]) => { const x = msgs.find((y) => y.id === id)!; return `<li>${frOpen(st, `msg:${id}`) ? form(id, x) : `<strong data-names="off" dir="auto">${L.esc(x.name)}</strong><span class="jo-note">${L.esc(L.t(`jd_msg_${x.use}`))}</span><span data-names="off" dir="auto">${L.esc(x.words)}</span>${juRow([frMore(L, `msg:${id}`, "jf_s_edit", x.name), juBtn(L, `ht:unready:${id}`, "jf_s_end", "", x.name)])}`}</li>`; }).join("")}</ul>` : ""}${frOpen(st, "msg:") ? form("") : juRow([frMore(L, "msg:", "jd_msg_new")])}`;
  return `<div class="jd-pair">${juCard(who)}${juCard(ready)}${jobs.length ? juCard(`<h2>${L.esc(L.t("jd_ready_jobs"))}</h2><ul class="jo-parts">${hsAz(L, jobs.map((x) => [x.id, x.name] as const)).map(([id, name]) => `<li><strong data-names="off" dir="auto">${L.esc(name)}</strong>${juRow([juBtn(L, `ht:from:t:${id}`, "jd_from_use", "", name), juBtn(L, `ht:untemplate:${id}`, "jf_s_end", "", name)])}</li>`).join("")}</ul>`) : ""}</div>`;
}

// ---- an agency, for the businesses it works for ----
export function hsAgency(L: JdLook, E: JdEngines, st: JdState): string {
  const l = E.W.yesses.filter((y) => y.agency === st.org && E.H.shut(y.person, y.job) === null), sent = E.H.apps.filter((a) => a.agency === st.org), who = (id: string): string => E.S.profile(id)?.name ?? "";
  const one = (y: { person: string; job: string }, i: number): string => { const j = E.H.job(y.job)!, g = E.S.gives(y.person), k = `put:${i}`, ask = (q: JbJob["asks"][number]): string => (q.kind === "yes_no" ? hsPick(L, `ht:ga_${q.id}`, q.text, st.fr[`ga_${q.id}`] ?? "", [["yes", L.t("jo_yes")], ["no", L.t("jo_no")]], L.t("jo_choose")) : q.kind === "choice" ? hsPick(L, `ht:ga_${q.id}`, q.text, st.fr[`ga_${q.id}`] ?? "", (q.choices ?? []).map((c) => [c, c] as const), L.t("jo_choose")) : `<label class="jo-field" for="hs-ga-${q.id}"><span data-names="off" dir="auto">${L.esc(q.text)}</span><input id="hs-ga-${q.id}" data-in="fr:ga_${q.id}" value="${L.esc(st.fr[`ga_${q.id}`] ?? "")}"${q.kind === "number" ? ' inputmode="numeric"' : ""} placeholder="${L.esc(L.t(q.kind === "number" ? "jo_number_hint" : "jo_answer_hint"))}" autocomplete="off"></label>`);
    return juCard(`<h3>${hsName(L, who(y.person))}</h3><p>${hsName(L, j.title)} · ${hsName(L, E.H.org(j.org)?.name ?? "")}</p><p data-names="off">${L.esc((g?.skills ?? []).join(", "))}</p>${frOpen(st, k) ? `${j.asks.map(ask).join("")}${juRow([juBtn(L, `ht:put:${i}`, "jd_ag_put", "jo-main", who(y.person)), frBack(L)])}` : juRow([frMore(L, k, "jd_ag_put", who(y.person))])}`); };
  return `${juP(L, L.t("jd_ag_why"), "")}${l.length ? `<div class="jd-cols">${l.map(one).join("")}</div>` : juCard(juP(L, L.t("jd_ag_none"), ""))}${sent.length ? `<h2>${L.esc(L.t("jd_ag_done"))}</h2>${juCard(`<ul class="jo-parts">${sent.map((a) => `<li><strong>${hsName(L, who(a.person))}</strong><span>${hsName(L, E.H.job(a.job)!.title)}</span><span>${L.esc(L.t(a.end ? `jd_e_${a.end}` : `jo_s_${a.stage}`))}</span></li>`).join("")}</ul>`)}` : ""}`;
}

export const HS_WHY: Record<string, string> = { names: "jd_x_names", no_yes: "jd_x_yes", question: "jd_x_question", name: "jo_x_words", too_many: "jf_x_many", long: "jc_x_long", tell_them: "jd_tell", held_by_other: "jd_x_held", not_open: "jo_x_closed", where: "jd_x_where" };
/** What was typed, chosen or ticked here; true when the page must be drawn again. A part is given at once. */
export function hsInput(st: JdState, box: string, value: string, checked: boolean, tick: boolean): boolean {
  if (box.startsWith("hz:")) { st.find[box.slice(3)] = value; return !["jobs", "people"].includes(box.slice(3)); } if (!box.startsWith("ht:")) return false; st.fr[box.slice(3)] = tick ? (checked ? "1" : "") : value; return false;
}
/** What somebody taps here. go says how it went; start opens the job form with a draft. */
export function hsAct(L: JdLook, E: JdEngines, st: JdState, act: string, go: (r: JbRes, ok: string) => boolean, start: (d: JbDraft) => void): boolean {
  if (!act.startsWith("ht:")) return false; const [, k = "", id = "", i = "", x = ""] = act.split(":"), T: LiveHire = E.T, me = st.who, org = st.org, f = (n: string): string => (st.fr[n] ?? "").trim(); st.note = null;
  const done = (r: JbRes, ok = "jd_saved"): void => { if (go(r, ok)) st.fr = k === "friend" ? { open: "fr" } : {}; };
  const said = (p: string, j: JbJob): Record<string, string> => Object.fromEntries(j.asks.map((q) => [q.id, q.kind === "number" ? String(L.whole(f(`${p}${q.id}`)) ?? "") : f(`${p}${q.id}`)]));
  if (k === "look") return true; if (k === "iqmore") { st.fr["iq_n"] = id; return true; } if (k === "use") { const m = T.readies.find((y) => y.id === id); if (m) st.f[i] = m.words; return true; }
  if (k === "from") { const d = T.startFrom(me, org, id === "j" ? { job: i } : { template: i }); if (d) { st.fr = {}; start(d); } return true; }
  if (!L.online) { st.note = { ok: false, key: "jo_x_offline" }; return true; }
  if (k === "template") { const j = E.H.job(id); if (j) done(T.template(me, org, f("t_name"), j)); } else if (k === "untemplate") done(T.untemplate(me, org, id));
  else if (k === "asks") { const had = T.asksFor(me, id), n = Number(st.fr["iq_n"] ?? Math.max(had.length, 1)); done(T.questions(me, id, Array.from({ length: n }, (_, y) => ({ text: st.fr[`iq_t${y}`] ?? had[y]?.text ?? "", who: (st.fr[`iq_w${y}`] ?? had[y]?.who ?? "") || null })).filter((q) => q.text.trim()))); }
  else if (k === "friend") done(T.friendLink(me, id), "jd_saved"); else if (k === "hand") { const j = E.H.job(id); if (j) done(T.byHand(me, id, { name: f("h_name"), skills: hsSplit(f("h_skills")), note: f("h_note"), way: f("h_way") || HTM.by_hand[0], yes: !!f("h_yes") }, said("ha_", j)), "jd_saved"); }
  else if (k === "label") done(T.label(me, id, x ? decodeURIComponent(x) : f("l_new"), i === "1")); else if (k === "note") done(T.note(me, id, f("n_words"), Object.keys(st.fr).filter((n) => n.startsWith("nw_") && st.fr[n]).map((n) => n.slice(3)))); else if (k === "unnote") done(T.unnote(me, id));
  else if (k === "ask") done(f("k_job") ? T.askKept(me, id, f("k_job")) : { ok: false, why: "words" }, "jd_saved"); else if (k === "ready") { const h = T.readies.find((y) => y.id === id); done(T.ready(me, org, { name: st.fr["g_name"] ?? h?.name ?? "", use: st.fr["g_use"] || h?.use || HTM.ready_for[0], words: st.fr["g_words"] ?? h?.words ?? "" }, id || null)); } else if (k === "unready") done(T.unready(me, org, id));
  else if (k === "keepsearch") done(T.keepSearch(me, org, f("q_name"), hsSplit(st.f["find"] ?? ""))); else if (k === "unsearch") done(T.endSearch(me, id)); else if (k === "search") { const l = T.openSearch(me, id); if (l) { st.f["find"] = l.join(", "); st.fr = {}; } }
  else if (k === "put") { const y = E.W.yesses.filter((z) => z.agency === org && E.H.shut(z.person, z.job) === null)[Number(id)], j = y && E.H.job(y.job), g = y && E.S.gives(y.person); if (y && j && g) done(E.W.forward(me, org, y.job, y.person, g, said("ga_", j)), "jd_saved"); }
  return true;
}
/** Somebody's part was chosen: it counts at once, and a refusal leaves it as it was. */
export function hsPart(E: JdEngines, st: JdState): JbRes | null {
  const k = Object.keys(st.fr).find((n) => n.startsWith("part:")); if (!k) return null; const id = k.slice(5), part = st.fr[k]!, who = E.H.staff.find((s) => s.id === id) ?? E.mates?.find((m) => m.id === id); delete st.fr[k]; if (!who || (E.H.staff.find((s) => s.id === id)?.role ?? "") === part) return null; const r = E.T.part(st.who, st.org, { id, name: who.name }, part || null); return r.ok ? r : { ok: false, why: r.why === "busy" ? "meets_ahead" : r.why! };
}
const hsSplit = (s: string): string[] => s.split(/[,،、，;؛]+/).map((x) => x.trim()).filter(Boolean);
