/** Going further in LynkJobs (build section 8B; claude/lynkomni-options-lynkjobs.md piece 3): groups of jobs, following a business, courses and
 *  tests for a skill, practising for the interview, where the person lives and may work, how well they speak, and references. Drawn only here,
 *  on the rules of jobseek.ts. What is written while practising stays on this screen: nothing is kept, sent, recorded or judged. A reference
 *  exists only with the yes and the own words of the person named. Words jf_ in web/jobs. */
import { JOBS } from "./jobs.generated.js";
import type { JbJob, JbLevel } from "./jobslive.js";
import type { JsLook, JsProfile } from "./jobseek.js";
import type { JmEngines, JmLook, JmState } from "./jobsme.js";
import { jaQuestions } from "./jobsassist.js";
import { juBtn, juCard, juP, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";
import { handleFieldHtml } from "./usernames.js";
import { menuOrder } from "./navigation.js";

/** A course or a test in LynkAcademy, as its own page shows it. */
export interface JqLearn { id: string; kind: "course" | "test"; title: string; by: string; price: { minor: number; currency: string } | null; hours: number }
const JQ = JOBS.seeker, JQ_GROUPS = JQ.groups as unknown as Record<string, JsLook>;

// ---- groups of jobs ----
export function jqGroups(L: JmLook, E: JmEngines, st: JmState): string {
  const near = E.S.profile(st.person)?.spot ?? null, l = Object.entries(JQ_GROUPS).flatMap(([id, look]) => { if (look.within && !near) return []; const n = E.S.find({ ...look, near }, st.person).jobs.length; return n ? [{ id, label: L.t(`jf_g_${id}`), n }] : []; });
  return l.length ? `<h2>${L.esc(L.t("jf_groups"))}</h2><div class="jo-btns" data-order="alpha">${menuOrder(l, L.lang).map((x) => `<button type="button" data-act="jo:group:${x.id}" data-label="${L.esc(x.label)}">${L.esc(x.label)} · ${L.esc(L.num(x.n))}</button>`).join("")}</div>` : "";
}
/** A group is nothing but choices the person could have made; each shows and can be taken off. */
export function jqGroup(st: JmState, id: string): void { const g = JQ_GROUPS[id]; if (!g) return; if (g.kinds?.[0]) st.kind = g.kinds[0]; if (g.where?.[0]) st.f["where"] = g.where[0]; if (g.within) st.f["within"] = String(g.within / 1000); for (const k of ["easy", "permit", "today"] as const) if (g[k]) st.f[k] = "1"; }

// ---- following a business: an alert for all its jobs ----
export const jqFollows = (E: JmEngines, person: string, org: string): string => E.S.alerts.find((a) => a.person === person && a.look.org === org && Object.keys(a.look).length === 1)?.id ?? "";
export const jqFollow = (L: JmLook, E: JmEngines, st: JmState, org: string, name: string): string => { const on = jqFollows(E, st.person, org); return `${juP(L, L.t(on ? "jf_follow_on" : "jf_follow_why"), "")}${juRow([juBtn(L, on ? `jo:unalert:${on}` : `jo:follow:${org}`, on ? "jf_unfollow" : "jf_follow", "", name)])}`; };

// ---- a skill that is missing, or not shown yet ----
export function jqLearn(L: JmLook, skills: readonly string[], only: JqLearn["kind"] | null, heading: string): string {
  const l = skills.flatMap((s) => (L.learn?.(s) ?? []).filter((x) => !only || x.kind === only)), seen = new Set<string>(), show = l.filter((x) => !seen.has(x.id) && !!seen.add(x.id)).slice(0, JQ.learn_most); if (!show.length) return "";
  return `<h3>${L.esc(L.t(heading))}</h3><ul class="jo-parts">${show.map((x) => `<li><strong data-names="off" dir="auto">${L.esc(x.title)}</strong><span>${L.esc([L.t(`jf_learn_${x.kind}`), L.t("jf_learn_hours", { n: L.num(x.hours) }), x.price ? L.money(x.price.minor, x.price.currency) : L.t("jf_learn_free")].join(" · "))}</span><span class="jo-note">${L.esc(x.by)}</span>${juRow([juBtn(L, `jo:learn:${x.id}`, "jf_learn_open", "", x.title)])}</li>`).join("")}</ul>${juP(L, L.t("jf_learn_rule"))}`;
}

/** Tests for skills nobody confirmed yet. */
export function jqProve(L: JmLook, E: JmEngines, st: JmState): string { const g = E.S.gives(st.person), h = g ? jqLearn(L, g.skills.filter((x) => !g.proved.includes(x)), "test", "jf_prove") : ""; return h ? juCard(h) : ""; }

// ---- practising for the interview ----
export function jqPractice(L: JmLook, st: JmState, j: JbJob): string {
  if (st.more !== "practice") return juCard(`<h2>${L.esc(L.t("jf_practice"))}</h2>${juP(L, L.t("jf_practice_why"), "")}${juRow([juBtn(L, "jo:more:practice", "jf_practice_go")])}`);
  const q = jaQuestions(L, { criteria: j.must.length ? j.must : [j.title] }), at = Math.min(Number(st.answers["~at"] ?? 0), q.length - 1);
  return juCard(`<h2>${L.esc(L.t("jf_practice"))}</h2>${juP(L, L.t("jf_practice_n", { n: L.num(at + 1), of: L.num(q.length) }))}<h3 data-names="off" dir="auto">${L.esc(q[at]!)}</h3>
    <label class="jo-field" for="jqA"><span>${L.esc(L.t("jf_practice_say"))}</span><textarea id="jqA" rows="4" data-in="jo:a:~p${at}" data-sensitive placeholder="${L.esc(L.t("jf_practice_say_hint"))}">${L.esc(st.answers[`~p${at}`] ?? "")}</textarea></label>
    <ul class="jo-list">${["jf_practice_1", "jf_practice_2", "jf_practice_3"].map((k) => `<li>${L.esc(L.t(k))}</li>`).join("")}</ul>${juP(L, L.t("jf_practice_rule"))}${juRow([at + 1 < q.length ? juBtn(L, `jo:question:${at + 1}`, "jf_practice_next", "jo-main") : juBtn(L, "jo:question:end", "jf_practice_end", "jo-main"), at ? juBtn(L, `jo:question:${at - 1}`, "jo_back") : ""])}`);
}

// ---- where the person lives and may work, and how well they speak ----
const jqPick = (L: JuLook, id: string, label: string, box: string, now: string, opts: readonly (readonly [string, string])[], first = "", fixed = false): string => `<label class="jo-field" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="jo:${box}"${fixed ? ' data-order="fixed" data-why="steps"' : ""}>${first ? `<option value="">${L.esc(first)}</option>` : ""}${opts.map(([k, w]) => `<option value="${L.esc(k)}"${k === now ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
export function jqHome(L: JmLook, st: JmState, p: JsProfile): string {
  const land = st.answers["me:country"] ?? p.country, all = menuOrder([...new Set([...L.countries, p.country])].map((id) => ({ id, label: L.country(id) })), L.lang).map((x) => [x.id, x.label] as const);
  return `<div class="jo-two">${jqPick(L, "jqLand", L.t("jf_home_country"), "me:country", land, all)}<label class="jo-field" for="jqTown"><span>${L.esc(L.t("jf_home_town"))}</span><input id="jqTown" data-in="jo:me:town" value="${L.esc(st.answers["me:town"] ?? p.town ?? "")}" placeholder="${L.esc(L.t("jf_home_town_hint"))}" autocomplete="off"></label></div>${juP(L, L.t(p.town && !p.spot ? "jf_home_unknown" : "jf_home_why"))}`;
}
const jqList = (st: JmState, k: "permits" | "langs", was: readonly string[]): string[] => (st.answers[`me:${k}`] ?? was.join()).split(",").filter(Boolean);
export function jqPermits(L: JmLook, st: JmState, p: JsProfile): string {
  const now = jqList(st, "permits", p.permits), free = menuOrder(L.countries.filter((c) => !now.includes(c)).map((id) => ({ id, label: L.country(id) })), L.lang).map((x) => [x.id, x.label] as const);
  return `${jqPick(L, "jqMay", L.t("jf_may"), `wish:permits:${now.join()}`, "", free, L.t("jo_choose"))}${now.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jf_may"))}">${now.map((c) => `<button type="button" class="jo-chosen" data-act="jo:unpermit:${L.esc(c)}" aria-label="${L.esc(`${L.t("jf_off")}: ${L.country(c)}`)}"><bdi>${L.esc(L.country(c))}</bdi><span aria-hidden="true"> ×</span></button>`).join("")}</div>` : ""}`;
}
/** Each language with how well it is spoken, only where the person wants to say it. */
export const jqSpeak = (L: JmLook, st: JmState, p: JsProfile): string => jqList(st, "langs", p.langs).map((l) => jqPick(L, `jqLv_${l}`, L.t("jf_level", { language: L.language(l) }), `me:lv-${l}`, st.answers[`me:lv-${l}`] ?? p.speak?.[l] ?? "", JQ.levels.map((v) => [v, L.t(`jf_lv_${v}`)] as const), L.t("jf_lv_none"), true)).join("");
/** What was chosen above, put into the profile. The place comes from the town only when the town was changed. */
export function jqKept(L: JmLook, st: JmState, p: JsProfile): JsProfile {
  const town = (st.answers["me:town"] ?? p.town ?? "").trim(), country = st.answers["me:country"] ?? p.country, langs = jqList(st, "langs", p.langs), speak = Object.fromEntries(langs.flatMap((l) => { const v = st.answers[`me:lv-${l}`] ?? p.speak?.[l] ?? ""; return v ? [[l, v as JbLevel]] : []; })), moved = town !== (p.town ?? "") || country !== p.country;
  return { ...p, country, town, spot: moved ? (town ? L.place?.(town, country) ?? null : null) : p.spot, permits: jqList(st, "permits", p.permits), speak };
}
export const jqDone = (st: JmState): void => { for (const k of Object.keys(st.answers)) if (/^me:(country|town|permits|lv-)/.test(k)) delete st.answers[k]; };

// ---- references ----
export function jqRefs(L: JmLook, E: JmEngines, st: JmState): string {
  if (!E.S.profile(st.person)) return ""; const l = E.S.refs.filter((x) => x.person === st.person);
  return juCard(`<h2>${L.esc(L.t("jf_refs"))}</h2>${juP(L, L.t("jf_refs_why"))}${l.length ? `<ul class="jo-parts">${l.map((x) => `<li><strong data-names="off" dir="auto">${L.esc(x.name)}</strong><span data-names="off" dir="auto">${L.esc(x.how)}</span><span>${L.esc(L.t(`jf_ref_${x.state}`))}</span>${x.words ? `<span data-names="off" dir="auto">${L.esc(x.words)}</span>` : ""}${juRow([juBtn(L, `jo:refend:${x.id}`, "jf_off", "", x.name)])}</li>`).join("")}</ul>` : ""}
    ${st.more === "ref" ? `${handleFieldHtml({ id: "jqWho", kind: "user", value: st.answers["~who"] ?? "", label: L.t("jf_ref_who"), attrs: 'data-in="jo:a:~who"' })}<label class="jo-field" for="jqHow"><span>${L.esc(L.t("jf_ref_how"))}</span><input id="jqHow" data-in="jo:words" value="${L.esc(st.words)}" placeholder="${L.esc(L.t("jf_ref_how_hint"))}" autocomplete="off"></label>${juRow([juBtn(L, "jo:refask", "jo_send", "jo-main"), juBtn(L, "jo:more:", "jo_back")])}` : juRow([juBtn(L, "jo:more:ref", "jf_ref_new")])}`);
}
/** Somebody asks this person for a reference. */
export const jqAsked = (L: JmLook, E: JmEngines, st: JmState): string => E.S.refs.filter((x) => x.to === st.person && (x.state === "asked" || x.state === "yes")).map((x) => { const who = E.S.profile(x.person)?.name ?? ""; return juCard(`<h2>${L.esc(L.t(x.state === "yes" ? "jf_ref_mine" : "jf_ref_asks"))}</h2><p><strong><bdi data-names="off">${L.esc(who)}</bdi></strong> · <span data-names="off" dir="auto">${L.esc(x.how)}</span></p>${x.state === "yes" ? `<p data-names="off" dir="auto">${L.esc(x.words)}</p>${juRow([juBtn(L, `jo:refend:${x.id}`, "jf_ref_undo", "", who)])}` : `<label class="jo-field" for="jqSay${x.id}"><span>${L.esc(L.t("jf_ref_say"))}</span><textarea id="jqSay${x.id}" rows="3" data-in="jo:a:~r${x.id}" data-draft="jobs:ref${x.id}" placeholder="${L.esc(L.t("jf_ref_say_hint"))}">${L.esc(st.answers[`~r${x.id}`] ?? "")}</textarea></label>${juP(L, L.t("jf_ref_rule"))}${juRow([juBtn(L, `jo:refsay:${x.id}:yes`, "jo_send", "jo-main", who), juBtn(L, `jo:refsay:${x.id}:no`, "jo_say_no", "", who)])}`}`); }).join("");

// ---- through an agency ----
/** The person's own yes to one agency for this one job, taken back in one tap. */
export function jqAgency(L: JmLook, E: JmEngines, st: JmState, j: JbJob): string {
  const l = E.H.orgs.filter((o) => o.agency && o.checked && o.id !== j.org); if (!l.length) return ""; const on = (id: string): boolean => E.W.yesses.some((y) => y.person === st.person && y.agency === id && y.job === j.id);
  return juCard(`<h2>${L.esc(L.t("jf_ag"))}</h2>${juP(L, L.t("jf_ag_why"), "")}<ul class="jo-parts">${menuOrder(l.map((o) => ({ id: o.id, label: o.name })), L.lang).map((o) => `<li><strong><bdi data-names="off">${L.esc(o.label)}</bdi></strong>${on(o.id) ? juP(L, L.t("jf_ag_on"), "jo-tag") : ""}${juRow([juBtn(L, `jo:${on(o.id) ? "agno" : "agyes"}:${o.id}`, on(o.id) ? "jf_ref_undo" : "jf_ag_yes", "", o.label)])}</li>`).join("")}</ul>`);
}
