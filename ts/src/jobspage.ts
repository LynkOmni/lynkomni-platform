/** LynkJobs in the open (build section 8B): the page of one job and the list of open jobs, for anybody with a browser and without an
 *  account. Drawn only here, on ts/src/jobsopen.ts; it shows what the rules let everybody read and nothing else. Applying goes on in
 *  the person's own account. Words jp_ in web/jobopen and jo_ in web/jobs; acts jp:<what>:<id>; boxes jp:<name>. */
import { JOBS } from "./jobs.generated.js";
import type { JbKind, LiveJobs } from "./jobslive.js";
import type { LiveSeek } from "./jobseek.js";
import { joMore, joPage } from "./jobsopen.js";
import type { JoOpen } from "./jobsopen.js";
import { juBtn, juCard, juP, juPay, juPlace, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export interface JpState { open: string; q: string; kind: string; remote: boolean; went: boolean }
export interface JpEngines { H: LiveJobs; S: LiveSeek }
/** report: the shared report form for this job, handed in by the page; empty while closed. */
export type JpLook = JuLook & { report: (id: string) => string; /** The address of what is open, as people send it on. */ address: string };
export const newJpState = (open = ""): JpState => ({ open, q: "", kind: "", remote: false, went: false });

const jpTyped = (L: JpLook, key: string, xs: readonly string[]): string => (xs.length ? `<h2>${L.esc(L.t(key))}</h2><ul class="jo-list" data-names="off">${xs.map((x) => `<li><bdi>${L.esc(x)}</bdi></li>`).join("")}</ul>` : "");
const jpOrg = (L: JpLook, j: Pick<JoOpen, "org" | "checked">): string => `<bdi data-names="off">${L.esc(j.org)}</bdi>${j.checked ? ` · ${L.esc(L.t("jo_checked"))}` : ""}`;
const jpTop = (L: JpLook, j: JoOpen): string => `<p>${jpOrg(L, j)}</p><p class="jo-pay">${L.esc(juPay(L, j))}</p>${juP(L, [juPlace(L, j), L.t(`jo_k_${j.kind}`), ...(j.hours !== null ? [L.t("jo_hours_week", { n: L.num(j.hours) })] : [])].join(" · "))}`;

function jpList(L: JpLook, E: JpEngines, st: JpState): string {
  const all = E.S.find({}, null).jobs.map((x) => E.H.job(x.id)!), kinds = menuOrder([...new Set(all.map((j) => j.kind))].map((k) => ({ id: k as string, label: L.t(`jo_k_${k}`) })), L.lang);
  const look = E.S.find({ words: st.q, ...(st.kind ? { kinds: [st.kind as JbKind] } : {}), remote: st.remote }, null), first = !st.q && !st.kind && !st.remote ? look.featured : [], found = look.jobs;
  const card = (id: string, paid = false): string => { const p = joPage(E.H, E.S, id); if (p.state !== "open") return ""; const j = p.job; return juCard(`${paid ? juP(L, L.t("jo_featured"), "jo-tag") : ""}<h3 data-names="off" dir="auto">${L.esc(j.title)}</h3>${jpTop(L, j)}${juP(L, L.t("jo_until", { day: L.date(j.last) }))}${juRow([juBtn(L, `jp:job:${id}`, "jo_look", "jo-main", j.title)])}`); };
  return `<h1>${L.esc(L.t("jp_open_jobs"))}</h1>${juP(L, L.t("jo_free"), "")}<div class="jp-look"><label class="jo-field" for="jpQ"><span>${L.esc(L.t("jo_search"))}</span><input id="jpQ" type="search" data-in="jp:q" data-recents="jobs" value="${L.esc(st.q)}" placeholder="${L.esc(L.t("jo_search_hint"))}" autocomplete="off"></label>
    <label class="jo-field" for="jpKind"><span>${L.esc(L.t("jo_kind"))}</span><select id="jpKind" data-in="jp:kind"><option value="">${L.esc(L.t("jo_any"))}</option>${kinds.map((k) => `<option value="${k.id}"${k.id === st.kind ? " selected" : ""}>${L.esc(k.label)}</option>`).join("")}</select></label></div>
    <label class="jo-tick"><input type="checkbox" id="jpRemote" data-in="jp:remote"${st.remote ? " checked" : ""}><span>${L.esc(L.t("jo_w_remote"))}</span></label>
    <h2>${L.esc(L.t("jo_found", { n: L.num(found.length) }))}</h2>${found.length ? `<div class="jp-cards">${first.map((id) => card(id, true)).join("")}${found.filter((x) => !first.includes(x.id)).map((x) => card(x.id)).join("")}</div>` : juCard(juP(L, L.t("jo_none_found"), "") + juRow([juBtn(L, "jp:clear", "jo_clear", "jo-main")]))}`;
}
function jpJob(L: JpLook, E: JpEngines, st: JpState): string {
  const p = joPage(E.H, E.S, st.open), back = juRow([juBtn(L, "jp:list", "jp_others")]), more = joMore(E.H, E.S, st.open);
  const rest = more.length ? juCard(`<h2>${L.esc(L.t("jp_more"))}</h2><ul class="jo-parts" data-names="off">${more.map((x) => `<li><bdi>${L.esc(x.title)}</bdi>${juRow([juBtn(L, `jp:job:${x.id}`, "jo_look", "", x.title)])}</li>`).join("")}</ul>`) : "";
  if (p.state === "none") return `${juCard(`<h1>${L.esc(L.t("jp_none"))}</h1>${juP(L, L.t("jp_none_why"), "")}${back}`)}`;
  if (p.state !== "open") return `${juCard(`<h1 data-names="off" dir="auto">${L.esc(p.title)}</h1><p><bdi data-names="off">${L.esc(p.org)}</bdi></p>${noticeHtml(L.t, { level: "info", text: L.t(p.state === "paused" ? "jp_paused" : "jp_ended") })}${back}`)}${rest}`;
  const j = p.job, facts = [L.t("jp_people", { n: L.num(j.places) }), ...(j.start ? [L.t("jo_starts", { day: L.date(j.start) })] : []), L.t("jp_opened", { day: L.date(j.opened) }), L.t("jo_until", { day: L.date(j.last) })];
  const about = juCard(`<h1 data-names="off" dir="auto">${L.esc(j.title)}</h1>${jpTop(L, j)}${j.client ? juP(L, L.t("jo_client", { name: j.client }), "") : ""}${facts.map((x) => juP(L, x)).join("")}${j.permit ? juP(L, L.t("jp_permit"), "") : ""}
    ${j.rate !== null ? juP(L, L.t("jo_answers_rate", { n: L.num(j.rate) })) : ""}${j.stars ? juP(L, L.t("jo_stars", { n: L.num(j.stars.all / 100), of: L.num(j.stars.from) })) : ""}`);
  const apply = juCard(`<h2>${L.esc(L.t("jo_apply"))}</h2>${juP(L, L.t("jp_how"), "")}${juP(L, L.t("jo_free"))}${j.blind ? juP(L, L.t("jo_blind")) : ""}${juP(L, L.t("jo_due", { n: L.num(j.answerDays) }))}
    ${!L.online ? noticeHtml(L.t, { level: "info", text: L.t("jp_offline") }) : st.went ? noticeHtml(L.t, { level: "info", text: L.t("jp_went") }) : ""}${L.online ? juRow([juBtn(L, "jp:apply", "jo_apply", "jo-main", j.title)]) : ""}<h3>${L.esc(L.t("jp_share"))}</h3>${copyFieldHtml(L.t, { name: L.t("jp_share"), value: L.address })}`);
  const work = juCard(`<h2>${L.esc(L.t("jp_work"))}</h2><p data-names="off" dir="auto" class="jp-words">${L.esc(j.words)}</p>${jpTyped(L, "jp_must", j.must)}${jpTyped(L, "jp_nice", j.nice)}${jpTyped(L, "jp_langs", j.langs.map((x) => L.language(x)))}${jpTyped(L, "jf_ac", j.access.map((x) => L.t(`jf_ac_${x}`)))}${jpTyped(L, "jp_asks", j.asks)}`);
  const abroad = j.abroad ? juCard(`<h2>${L.esc(L.t("jo_abroad"))}</h2>${JOBS.abroad.must_say.map((k) => `<h3>${L.esc(L.t(`jo_ab_${k}`))}</h3><p data-names="off" dir="auto">${L.esc(j.abroad!.says[k] ?? "")}</p>`).join("")}`) : "";
  const form = L.report(st.open), report = form || juRow([juBtn(L, `jp:report:${st.open}`, "jo_report")]);
  return `${back}<div class="jp-job"><div class="jp-side">${about}${apply}</div><div class="jp-side">${work}${abroad}${rest}${report}</div></div>`;
}
export const jobsPageHtml = (L: JpLook, E: JpEngines, st: JpState): string => `<div class="jo jp">${st.open ? jpJob(L, E, st) : jpList(L, E, st)}</div>`;
/** What a press does here; reporting and going on to the account are the page's own. True when it was one of these. */
export function jobsPageAct(E: JpEngines, st: JpState, act: string): boolean {
  if (act === "jp:list") Object.assign(st, newJpState()); else if (act === "jp:clear") Object.assign(st, { q: "", kind: "", remote: false });
  else if (act === "jp:apply") { st.went = joPage(E.H, E.S, st.open).state === "open"; } else if (act.startsWith("jp:job:")) Object.assign(st, { open: act.slice(7), went: false }); else return false;
  return true;
}
/** Typing and choosing; true when the page may be drawn again after a change. */
export function jobsPageInput(st: JpState, name: string, value: string, checked: boolean): boolean { const k = name.slice(3); if (k === "q") st.q = value; else if (k === "kind") st.kind = value; else if (k === "remote") st.remote = checked; else return false; return true; }
