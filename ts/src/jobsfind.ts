/** Finding work in LynkJobs (build section 8B; claude/lynkomni-options-lynkjobs.md piece 1): every choice, the order, what is put aside, the
 *  searches a person hears about, the page of a business, what the person looks for, and work that clients ask for. Drawn only here, on the rules
 *  of jobseek.ts, jobslive.ts and jobwork.ts. Nobody pays to stand higher, a chosen order never says how good a person is, and everything works
 *  without internet on the jobs already seen. Words jf_ in web/jobs; acts jo:<what>; boxes jo:f:<name>. */
import { JOBS } from "./jobs.generated.js";
import type { JbJob, JbKind, JbPer } from "./jobslive.js";
import type { JsAlert, JsLook, JsProfile } from "./jobseek.js";
import type { JwWork } from "./jobwork.js";
import type { JmEngines, JmLook, JmState } from "./jobsme.js";
import { juBtn, juCard, juP, juPay, juPlace, juRow } from "./jobsui.js";
import { jqDone, jqFollow, jqHome, jqKept, jqPermits, jqSpeak } from "./jobsmore.js";
import { menuOrder } from "./navigation.js";

const JFS = JOBS.seeker, jfPers = JOBS.job.pay_per.filter((p) => p !== "none") as JbPer[];
const jfV = (st: JmState, k: string): string => (st.f[k] ?? "").trim();
const jfPick = (L: JmLook, id: string, label: string, box: string, now: string, opts: readonly (readonly [string, string])[], first = ""): string => `<label class="jo-field" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="jo:${box}">${first ? `<option value="">${L.esc(first)}</option>` : ""}${opts.map(([k, w]) => `<option value="${L.esc(k)}"${k === now ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
const jfBox = (L: JmLook, id: string, label: string, box: string, now: string, hint: string, kind = "numeric"): string => `<label class="jo-field" for="${id}"><span>${L.esc(label)}</span><input id="${id}" data-in="jo:${box}" value="${L.esc(now)}" ${kind === "date" ? 'type="date"' : `inputmode="${kind}"`} placeholder="${L.esc(hint)}" autocomplete="off"></label>`;
const jfTick = (L: JmLook, label: string, box: string, on: boolean): string => `<label class="jo-tick"><input type="checkbox" data-in="jo:${box}"${on ? " checked" : ""}><span>${L.esc(label)}</span></label>`;
const jfAz = <K extends string>(L: JmLook, l: readonly K[], key: string): [K, string][] => menuOrder(l.map((id) => ({ id: id as string, label: L.t(`${key}${id}`) })), L.lang).map((x) => [x.id as K, x.label]);

/** What the person asked for, as the engine reads it. A number that cannot be read is left out, never guessed. */
export function jfLook(L: JmLook, E: JmEngines, st: JmState): JsLook {
  const p = E.S.profile(st.person), n = (k: string): number | null => (jfV(st, k) ? L.whole(jfV(st, k)) : null), least = jfV(st, "least") ? L.amount(jfV(st, "least"), L.currency) : null, hours = n("hours"), within = Number(jfV(st, "within"));
  return { words: st.q, ...(st.kind ? { kinds: [st.kind as JbKind] } : {}), remote: st.remote, near: p?.spot ?? null, ...(within && p?.spot ? { within: within * 1000 } : {}), ...(st.f["where"] ? { where: [st.f["where"] as JbJob["where"]] } : {}), ...(least ? { pay: { least, currency: L.currency, per: (st.f["per"] || "month") as JbPer } } : {}),
    ...(jfV(st, "fresh") ? { fresh: Number(jfV(st, "fresh")) } : {}), ...(hours ? { hours } : {}), ...(/^\d{4}-\d\d-\d\d$/.test(jfV(st, "by")) ? { by: jfV(st, "by") } : {}), ...(st.f["today"] ? { today: true } : {}), ...(st.f["permit"] ? { permit: true } : {}), ...(st.f["easy"] ? { easy: true } : {}), ...(st.f["checked"] ? { checked: true } : {}), ...(st.f["org"] ? { org: st.f["org"] } : {}), ...(st.f["sort"] ? { sort: st.f["sort"] as NonNullable<JsLook["sort"]> } : {}) };
}
/** A search in words, each part with the box it came from. */
function jfSays(L: JmLook, E: JmEngines, x: JsLook): [string, string][] {
  const out: [string, string][] = []; if (x.words) out.push(["q", x.words]); if (x.kinds?.[0]) out.push(["kind", L.t(`jo_k_${x.kinds[0]}`)]); if (x.remote) out.push(["remote", L.t("jo_w_remote")]); if (x.where?.[0]) out.push(["where", L.t(jfWhere(x.where[0]))]); if (x.within) out.push(["within", L.t("jf_within_n", { km: L.km(x.within) })]);
  if (x.pay) out.push(["least", `${L.t("jf_least")}: ${L.t(`jo_per_${x.pay.per}`, { pay: L.money(x.pay.least, x.pay.currency) })}`]); if (x.fresh) out.push(["fresh", `${L.t("jf_fresh")}: ${L.t("jf_days", { n: L.num(x.fresh) })}`]); if (x.hours !== undefined) out.push(["hours", `${L.t("jf_hours")}: ${L.num(x.hours)}`]); if (x.by) out.push(["by", `${L.t("jf_start")}: ${L.date(x.by)}`]);
  if (x.today) out.push(["today", L.t("jf_today")]); if (x.easy) out.push(["easy", L.t("jf_g_easy")]); if (x.permit) out.push(["permit", L.t("jf_permit")]); if (x.checked) out.push(["checked", L.t("jo_o_checked_employers")]); if (x.org) out.push(["org", E.H.org(x.org)?.name ?? ""]); return out;
}
const jfWhere = (w: string): string => (w === "remote" ? "jo_w_remote" : w === "hybrid" ? "jo_w_hybrid" : "jf_on_site");

/** The choices under the search box, what is chosen now, and the order. */
export function jfChoices(L: JmLook, E: JmEngines, st: JmState): string {
  const f = (k: string): string => st.f[k] ?? "", orgs = menuOrder([...new Set(E.H.jobs.filter((j) => E.S.open(j, st.person)).map((j) => j.org))].map((id) => ({ id, label: E.H.org(id)!.name })), L.lang).map((o): [string, string] => [o.id, o.label]), any = L.t("jo_any"), home = !!E.S.profile(st.person)?.spot, chosen = jfSays(L, E, jfLook(L, E, st));
  const more = `<div class="jo-two">${jfPick(L, "jfWhere", L.t("jf_where"), "f:where", f("where"), JOBS.job.where.map((w) => [w, L.t(jfWhere(w))] as const), any)}${home ? jfPick(L, "jfWithin", L.t("jf_within"), "f:within", f("within"), JFS.within_km.map((k) => [String(k), L.t("jf_within_n", { km: L.km(k * 1000) })] as const), any) : ""}
      ${jfBox(L, "jfLeast", L.t("jf_least"), "f:least", f("least"), "1500", "decimal")}${jfPick(L, "jfPer", L.t("jf_per"), "f:per", f("per") || "month", jfPers.map((p) => [p, L.t(`jf_per_${p}`)] as const))}${jfPick(L, "jfFresh", L.t("jf_fresh"), "f:fresh", f("fresh"), JFS.fresh_days.map((n) => [String(n), L.t("jf_days", { n: L.num(n) })] as const), any)}${jfBox(L, "jfHours", L.t("jf_hours"), "f:hours", f("hours"), "30")}
      ${jfBox(L, "jfBy", L.t("jf_start"), "f:by", f("by"), "", "date")}${jfPick(L, "jfOrg", L.t("jf_org"), "f:org", f("org"), orgs, any)}</div>${jfTick(L, L.t("jo_o_checked_employers"), "f:checked", !!f("checked"))}${jfTick(L, L.t("jf_g_easy"), "f:easy", !!f("easy"))}${jfTick(L, L.t("jf_permit"), "f:permit", !!f("permit"))}${jfTick(L, L.t("jf_today"), "f:today", !!f("today"))}${juRow([juBtn(L, "jo:show", "jf_show", "jo-main")])}`;
  return `${juRow([`<button type="button" data-act="jo:choices" aria-expanded="${!!f("open")}">${L.esc(L.t("jf_more"))}</button>`])}${f("open") ? juCard(more) : ""}${jfPick(L, "jfSort", L.t("jf_sort"), "f:sort", f("sort") || (home ? "near" : "new"), jfAz(L, JFS.sorts.filter((k) => (k === "near" ? home : k !== "best" || !!E.S.profile(st.person))), "jf_sort_"))}${juP(L, L.t("jf_sort_rule"))}
    ${chosen.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jf_off"))}">${chosen.map(([k, w]) => `<button type="button" class="jo-chosen" data-act="jo:off:${k}" aria-label="${L.esc(`${L.t("jf_off")}: ${w}`)}"><bdi>${L.esc(w)}</bdi><span aria-hidden="true"> ×</span></button>`).join("")}${chosen.length > 1 ? juBtn(L, "jo:clear", "jo_clear") : ""}</div>` : ""}`;
}
/** Jobs the person put aside, to bring back. */
export function jfHidden(L: JmLook, E: JmEngines, st: JmState): string {
  const l = E.S.hidden.filter((x) => x.person === st.person).flatMap((x) => { const j = E.H.job(x.job); return j ? [j] : []; }); if (!l.length) return ""; const open = st.more === "hidden";
  return `${juRow([`<button type="button" data-act="jo:more:${open ? "" : "hidden"}" aria-expanded="${open}">${L.esc(L.t("jf_hidden", { n: L.num(l.length) }))}</button>`])}${open ? l.map((j) => juCard(`<h3 data-names="off" dir="auto">${L.esc(j.title)}</h3><p><bdi data-names="off">${L.esc(E.H.org(j.org)!.name)}</bdi></p>${juRow([juBtn(L, `jo:unhide:${j.id}`, "jf_back", "", j.title)])}`)).join("") : ""}`;
}
/** Every search the person hears about, how often, and the way to stop one. */
export function jfAlerts(L: JmLook, E: JmEngines, st: JmState): string {
  const l = E.S.alerts.filter((a) => a.person === st.person); if (!l.length) return "";
  return `<h2>${L.esc(L.t("jf_alerts"))}</h2>${l.map((a) => { const w = jfSays(L, E, a.look).map((x) => x[1]).join(" · ") || L.t("jf_all"); return juCard(`<p><strong dir="auto">${L.esc(w)}</strong></p><div class="jo-btns" role="group" aria-label="${L.esc(L.t("jf_every"))}">${JFS.every.map((e) => `<button type="button" data-act="jo:often:${a.id}:${e}" aria-pressed="${a.every === e}">${L.esc(L.t(`jf_every_${e}`))}</button>`).join("")}</div>${juRow([juBtn(L, `jo:unalert:${a.id}`, "jo_alert_stop", "", w)])}`); }).join("")}`;
}
/** The search on screen, already told or not. */
export const jfSame = (a: JsAlert, x: JsLook): boolean => { const plain = (y: JsLook): string => JSON.stringify(Object.entries({ ...y, near: null, sort: null }).filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "" && !(Array.isArray(v) && !v.length)).sort(([m], [n]) => (m < n ? -1 : 1))); return plain(a.look) === plain(x); };

/** What people were paid for jobs like this one: real jobs only, called an estimate. */
export function jfGuide(L: JmLook, E: JmEngines, j: JbJob): string {
  if (j.pay.per === "none") return ""; const g = E.H.payGuide(j.title, j.country, j.pay.currency, j.pay.per), say = (n: number): string => L.t(`jo_per_${j.pay.per}`, { pay: L.money(n, j.pay.currency) });
  return juCard(`<h2>${L.esc(L.t("jf_guide"))}</h2>${g ? `<ul class="jo-parts">${([["jf_low", g.low], ["jf_middle", g.middle], ["jf_high", g.high]] as const).map(([k, n]) => `<li><span>${L.esc(L.t(k))}</span><strong>${L.esc(say(n))}</strong></li>`).join("")}</ul>${juP(L, L.t("jf_guide_rule", { n: L.num(g.jobs) }))}` : juP(L, L.t("jf_guide_few"))}`);
}

/** The page of one business: how it answers, what people who worked there say, its open jobs, and never seeing it again. */
export function jfBusiness(L: JmLook, E: JmEngines, st: JmState, cards: (id: string) => string): string {
  const o = E.H.org(st.biz)!, rate = E.H.answerRate(o.id), r = E.S.rating(o.id), jobs = E.H.jobs.filter((j) => j.org === o.id && E.S.open(j, st.person)), off = !!E.S.profile(st.person)?.hide.includes(o.id);
  const worked = E.S.lines.some((x) => x.person === st.person && x.org === o.id && (x.kind === "job" || x.kind === "shift") && x.proof === "employer");
  const did = E.S.rated.some((x) => x.org === o.id && E.S.lines.some((l) => l.id === x.line && l.person === st.person)), form = did ? juCard(juP(L, L.t("jf_rated"), "")) : worked ? juCard(jfRateForm(L, st, `jo:rate:${o.id}`) + juP(L, L.t("jf_rate_rule", { n: L.num(JOBS.reviews.from) }))) : "";
  return `${juRow([juBtn(L, "jo:back", "jo_back")])}${juCard(`<h2><bdi data-names="off">${L.esc(o.name)}</bdi></h2>${o.checked ? juP(L, L.t("jo_checked"), "jo-tag") : ""}${juP(L, L.country(o.country), "")}${rate !== null ? juP(L, L.t("jo_answers_rate", { n: L.num(rate) }), "") : ""}${r ? juP(L, L.t("jo_stars", { n: L.num(r.all / 100), of: L.num(r.from) }), "") : ""}`)}
    ${r?.words.length ? juCard(`<h2>${L.esc(L.t("jf_stars"))}</h2><ul class="jo-parts">${r.words.map((w) => `<li><span data-names="off" dir="auto">${L.esc(w.words)}</span>${w.answer ? `<span class="jo-note" dir="auto">${L.esc(L.t("jf_they_said", { words: w.answer }))}</span>` : ""}</li>`).join("")}</ul>`) : ""}${form}
    <h2>${L.esc(L.t("jf_biz_jobs", { n: L.num(jobs.length) }))}</h2>${jobs.map((j) => cards(j.id)).join("")}
    ${off ? "" : juCard(jqFollow(L, E, st, o.id, o.name))}
    ${juCard(`${juP(L, L.t("jf_never_why"), "")}${juRow([juBtn(L, `jo:never:${o.id}:${off ? 0 : 1}`, off ? "jf_back" : "jf_never", "", o.name)])}`)}`;
}
/** Stars said in numbers with their words, and what others should know. */
export function jfRateForm(L: JmLook, st: JmState, act: string): string {
  return `<h3>${L.esc(L.t("jf_rate"))}</h3><div class="jo-btns" role="group" aria-label="${L.esc(L.t("jf_rate"))}">${Array.from({ length: JOBS.reviews.most }, (_, i) => i + 1).map((n) => `<button type="button" data-act="jo:stars:${n}" aria-pressed="${st.stars === n}">${L.esc(L.num(n))} ★</button>`).join("")}</div>
    <label class="jo-field" for="jfSaid"><span>${L.esc(L.t("jf_rate_words"))}</span><textarea id="jfSaid" rows="2" data-in="jo:said" data-draft="jobs:said" placeholder="${L.esc(L.t("jf_rate_words_hint"))}">${L.esc(st.said)}</textarea></label>${juRow([juBtn(L, act, "jo_send", "jo-main")])}`;
}

// ---- what the person looks for ----
const JF_WISH = ["far", "pay", "per", "hours", "from", "kinds", "langs", "remote"] as const;
export function jfWishes(L: JmLook, E: JmEngines, st: JmState): string {
  const p = E.S.profile(st.person); if (!p) return ""; const v = (k: string, d: string): string => st.answers[`me:${k}`] ?? d, now = (k: "kinds" | "langs"): string[] => v(k, p[k].join()).split(",").filter(Boolean), kinds = now("kinds") as JbKind[], langs = now("langs"), lost = p.hide.flatMap((id) => { const o = E.H.org(id); return o ? [o] : []; });
  const chips = (l: readonly string[], act: string, say: (x: string) => string): string => (l.length ? `<div class="jo-btns" role="group" aria-label="${L.esc(L.t("jf_off"))}">${l.map((x) => `<button type="button" class="jo-chosen" data-act="jo:${act}:${L.esc(x)}" aria-label="${L.esc(`${L.t("jf_off")}: ${say(x)}`)}"><bdi>${L.esc(say(x))}</bdi><span aria-hidden="true"> ×</span></button>`).join("")}</div>` : "");
  return juCard(`<h2>${L.esc(L.t("jf_wish"))}</h2>${juP(L, L.t("jf_wish_why"))}${jqHome(L, st, p)}
    ${jfPick(L, "jfKind", L.t("jo_kind"), `wish:kinds:${kinds.join()}`, "", jfAz(L, JOBS.job.kinds.filter((k) => !kinds.includes(k)), "jo_k_"), L.t("jo_choose"))}${chips(kinds, "unkind", (k) => L.t(`jo_k_${k}`))}
    ${jfPick(L, "jfLang", L.t("jf_langs"), `wish:langs:${langs.join()}`, "", menuOrder(L.langs.filter((x) => !langs.includes(x)).map((x) => ({ id: x, label: L.language(x) })), L.lang).map((x) => [x.id, x.label] as const), L.t("jo_choose"))}${chips(langs, "unlang", (x) => L.language(x))}${jqSpeak(L, st, p)}
    <div class="jo-two">${p.spot ? jfBox(L, "jfFar", L.t("jf_wish_km"), "me:far", v("far", p.far === null ? "" : String(Math.round(p.far / 1000))), "10") : ""}${jfBox(L, "jfHoursMe", L.t("jf_hours"), "me:hours", v("hours", p.hours === null ? "" : String(p.hours)), "30")}${jfBox(L, "jfPayMe", L.t("jf_least"), "me:pay", v("pay", p.pay ? L.typed(p.pay.least, p.pay.currency) : ""), "1500", "decimal")}${jfPick(L, "jfPerMe", L.t("jf_per"), "me:per", v("per", p.pay?.per ?? "month"), jfPers.map((x) => [x, L.t(`jf_per_${x}`)] as const))}${jfBox(L, "jfFromMe", L.t("jf_from"), "me:from", v("from", p.from ?? ""), "", "date")}</div>
    ${jfTick(L, L.t("jo_w_remote"), "me:remote", v("remote", p.remote ? "1" : "") === "1")}${jqPermits(L, st, p)}${juRow([juBtn(L, "jo:keepwish", "jf_save", "jo-main")])}
    ${lost.length ? `<h3>${L.esc(L.t("jf_never"))}</h3>${lost.map((o) => `<div class="jo-btns"><bdi data-names="off">${L.esc(o.name)}</bdi>${juBtn(L, `jo:never:${o.id}:0`, "jf_back", "", o.name)}</div>`).join("")}` : ""}`);
}
/** The profile with the wishes on screen; null when a number cannot be read. */
export function jfWished(L: JmLook, st: JmState, p: JsProfile): JsProfile | null {
  const v = (k: string): string | undefined => st.answers[`me:${k}`]?.trim(), num = (k: string, was: number | null): number | null | undefined => { const x = v(k); return x === undefined ? was : x === "" ? null : L.whole(x) ?? undefined; };
  const km = num("far", p.far === null ? null : Math.round(p.far / 1000)), hours = num("hours", p.hours), per = (v("per") ?? p.pay?.per ?? "month") as JbPer, typed = v("pay"), least = typed === undefined ? (p.pay?.least ?? null) : typed === "" ? null : L.amount(typed, p.pay?.currency ?? L.currency); if (km === undefined || hours === undefined || (typed && least === null)) return null;
  const from = v("from"), remote = v("remote");
  const many = (k: "kinds" | "langs"): string[] => (v(k) === undefined ? p[k] : v(k)!.split(",").filter(Boolean));
  return { ...jqKept(L, st, p), kinds: many("kinds") as JbKind[], langs: many("langs"), far: v("far") === undefined ? p.far : km === null ? null : km * 1000, hours, pay: least === null ? null : { least, currency: p.pay?.currency ?? L.currency, per }, from: from === undefined ? p.from : from || null, remote: remote === undefined ? p.remote : remote === "1" };
}
export const jfWishDone = (st: JmState): void => { for (const k of JF_WISH) delete st.answers[`me:${k}`]; jqDone(st); };

// ---- freelance work that clients ask for, and rating it afterwards ----
export function jfAsked(L: JmLook, E: JmEngines, st: JmState): string {
  const t = E.H.today(), l = E.W.briefs.filter((b) => b.open && b.last >= t && b.client !== st.person); if (!l.length) return "";
  return `<h2>${L.esc(L.t("jf_asked"))}</h2>${l.map((b) => { const mine = E.W.offers(st.person, b.id).find((q) => q.state === "open"); return juCard(`<h3 data-names="off" dir="auto">${L.esc(b.what)}</h3>${juP(L, L.t("jo_until", { day: L.date(b.last) }), "")}${mine ? `<p class="jo-pay">${L.esc(L.money(mine.amount, b.currency))}</p>${juP(L, L.t("jf_bid_sent"), "jo-tag")}` : st.more === `bid:${b.id}` ? `${jfBox(L, "jfBid", `${L.t("jf_bid_pay")} (${b.currency})`, "bid", st.bid, "250", "decimal")}<label class="jo-field" for="jfBidW"><span>${L.esc(L.t("jf_letter"))}</span><textarea id="jfBidW" rows="2" data-in="jo:words" data-draft="jobs:bid" placeholder="${L.esc(L.t("jf_letter_hint"))}">${L.esc(st.words)}</textarea></label>${juP(L, L.t("jf_bid_free"))}${juRow([juBtn(L, `jo:bid:${b.id}`, "jf_bid_send", "jo-main", b.what), juBtn(L, "jo:more:", "jo_back")])}` : juRow([juBtn(L, `jo:tobid:${b.id}`, "jf_bid_send", "jo-main", b.what)])}`); }).join("")}`;
}
export function jfRateWork(L: JmLook, E: JmEngines, st: JmState, w: JwWork): string {
  if (w.state !== "ended") return ""; const side = w.worker === st.person ? "worker" : "client", both = E.W.ratings(w.id); if (both.length) return `<ul class="jo-parts">${both.map((r) => `<li><strong>${L.esc(L.num(r.stars))} ★</strong><span data-names="off" dir="auto">${L.esc(r.words)}</span></li>`).join("")}</ul>`;
  return `${w.ratings.some((r) => r.by === side) || !w.miles.some((m) => m.toWorker > 0) ? "" : jfRateForm(L, st, `jo:ratework:${w.id}`)}${juP(L, L.t("jf_rate_both", { n: L.num(JOBS.reviews.days) }))}`;
}

