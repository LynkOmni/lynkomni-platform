/** The Partner Hub's papers, routes and scorecards on screen (staff.lynkomni.com/partner-hub/connect; build section 12, blueprint 44 G),
 *  drawn only here on ts/src/partnerwatch.ts. Words hub_ (the page's own pack). Acts and inputs start with hw:. Never a key, a
 *  customer or a request. */
import { PartnerRoutes, PW_PAPERS, pwBest, pwLacking, pwMay, pwMaySign, pwPaperState, pwScore } from "./partnerwatch.js";
import type { PwFigures, PwHow, PwPaper, PwPaperKind, PwPart, PwState, PwSuggest } from "./partnerwatch.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export type HwTab = "papers" | "routes" | "scores";
export interface HwLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; icon: (id: string) => string; service: (slot: string) => string; country: (code: string) => string; person: (id: string) => string }
/** name: only for a connection made here; the samples have a number instead of a company. live: it may take requests at all. */
export interface HwPartner { id: string; n: number; name?: string; live: boolean; papers: Partial<Record<PwPaperKind, PwPaper & { document: string }>>; figures: PwFigures; before: number | null; decided: PwSuggest | "" }
export interface HwData { partners: HwPartner[]; routes: PartnerRoutes; month: Record<string, number> }
export interface HwView { msg: Notice | null; on: string; kind: PwPaperKind; doc: string; ends: string; draft: Record<string, { order: string[]; how: PwHow }>; why: Record<string, string> }
export const newHwView = (first = ""): HwView => ({ msg: null, on: first, kind: "licence", doc: "", ends: "", draft: {}, why: {} });

const HW_KIND: Readonly<Record<PwPaperKind, string>> = { contract: "hub_p_contract", data_terms: "hub_pk_data", insurance: "hub_pk_insurance", licence: "hub_pk_licence" };
const HW_PART: Readonly<Record<PwPart, string>> = { reliability: "hub_sp_works", speed: "hub_sp_speed", accuracy: "hub_sp_money", impact: "hub_sp_trouble", compliance: "hub_sp_papers", contract: "hub_sp_promises", ease: "hub_sp_changes" };
const HW_IDEA: Readonly<Record<PwSuggest, string>> = { keep: "hub_sc_keep", improve: "hub_sc_improve", replace: "hub_sc_replace" };
const HW_STATE: Readonly<Record<PwState["is"], string>> = { up: "hub_rs_up", down: "hub_rs_down", paused: "hub_rs_paused" };

const hwDate = (L: HwLook, day: number): string => new Intl.DateTimeFormat(L.lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day * 86_400_000));
const hwNum = (L: HwLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const hwName = (L: HwLook, d: HwData, id: string): string => { const p = d.partners.find((x) => x.id === id); return p?.name ?? L.t("hub_w_sample", { n: hwNum(L, p?.n ?? 0) }); };
const hwPlace = (L: HwLook, place: string): string => { const [slot = "", code = ""] = place.split("|"); return `${L.service(slot)} · ${L.country(code)}`; };
const hwAt = (d: HwData, place: string): string[] => d.partners.filter((p) => p.live && d.routes.conns[p.id] === place).map((p) => p.id);
const hwPlaces = (d: HwData): string[] => [...new Set(d.partners.filter((p) => p.live).map((p) => d.routes.conns[p.id]!))];
/** Who may get a new request: every needed paper is filed, checked and not over. */
export const hwUsable = (d: HwData, day: number): string[] => d.partners.filter((p) => p.live && !pwLacking(p.papers, day).length).map((p) => p.id);
const hwBtn = (L: HwLook, act: string, word: string, ghost = true): string => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="hw:${L.esc(act)}">${L.esc(L.t(word))}</button>`;

export function hwPapersHtml(L: HwLook, d: HwData, v: HwView, role: string, day: number): string {
  const { t, esc } = L, rows = d.partners.flatMap((p) => PW_PAPERS.filter((k) => p.papers[k] || pwLacking(p.papers, day).includes(k)).map((k) => ({ p, k, x: p.papers[k], s: pwPaperState(p.papers[k], day) })));
  const last = (r: (typeof rows)[number]): number => (r.s === "missing" ? -1 : r.x!.ends || Number.MAX_SAFE_INTEGER); rows.sort((a, b) => last(a) - last(b) || a.p.n - b.p.n);
  const says = (r: (typeof rows)[number]): string => r.s === "missing" ? t("hub_ps_missing") : !r.x!.ends ? t("hub_ps_open") : t(r.s === "ended" ? "hub_ps_ended" : "hub_ps_ends", { d: hwDate(L, r.x!.ends) });
  const list = rows.map((r) => `<li class="hw-row"><span class="hw-what"><strong>${esc(t(HW_KIND[r.k]))}</strong><span>${esc(hwName(L, d, r.p.id))} · ${esc(hwPlace(L, d.routes.conns[r.p.id] ?? ""))}</span></span>
    <span class="hw-state ${r.s}">${L.icon(r.s === "fine" ? "ui-check" : r.s === "missing" || r.s === "ended" ? "ui-warning" : "ui-clock")}<span>${esc(says(r))}${r.s === "waiting" ? ` · ${esc(t("hub_ps_waiting"))}` : ""}</span></span>
    ${r.s === "waiting" && pwMaySign(role, r.k) ? hwBtn(L, `sign:${r.p.id}:${r.k}`, "hub_pp_sign", false) : ""}</li>`).join("");
  const file = pwMay(role, "file") ? `<section class="hub-block" aria-labelledby="hwFile"><h2 id="hwFile">${esc(t("hub_pp_file"))}</h2><div class="hw-form">
    <label class="field"><span>${esc(t("hub_pp_partner"))}</span><select data-in="hw:on">${d.partners.map((p) => `<option value="${esc(p.id)}"${p.id === v.on ? " selected" : ""}>${esc(hwName(L, d, p.id))}</option>`).join("")}</select></label>
    <label class="field"><span>${esc(t("hub_pp_kind"))}</span><select data-in="hw:kind">${PW_PAPERS.map((k) => `<option value="${k}"${k === v.kind ? " selected" : ""}>${esc(t(HW_KIND[k]))}</option>`).join("")}</select></label>
    <label class="field"><span>${esc(t("hub_pp_doc"))}</span><input type="text" id="hwDoc" aria-label="${esc(t("hub_pp_doc"))}" data-in="hw:doc" value="${esc(v.doc)}" placeholder="LODOC-4820-5137-3967" autocomplete="off"></label>
    <label class="field"><span>${esc(t("hub_pp_ends"))}</span><input type="text" data-date="day" id="hwEnds" aria-label="${esc(t("hub_pp_ends"))}" placeholder="2027-12-31" data-in="hw:ends" value="${esc(v.ends)}"></label></div>${hwBtn(L, "file", "hub_pp_add", false)}</section>` : "";
  return `<section class="hub-pane" aria-labelledby="hwPapers"><h2 id="hwPapers">${esc(t("hub_papers"))}</h2><p class="hub-meta">${esc(t("hub_pp_lead"))}</p><ul class="hw-rows">${list}</ul></section>${file}`;
}

export function hwRoutesHtml(L: HwLook, d: HwData, v: HwView, role: string, day: number): string {
  const { t, esc } = L, R = d.routes, ok = hwUsable(d, day), route = pwMay(role, "route");
  const card = (place: string): string => {
    const line = R.line(place), now = R.pick(place, ok), set = R.on[place], asked = R.asked[place], all = hwAt(d, place);
    const dr = v.draft[place] ?? { order: [...(set?.order ?? line), ...all.filter((i) => !(set?.order ?? line).includes(i))], how: set?.how ?? "order" }, ids = dr.how === "best" ? pwBest(dr.order, R.facts) : dr.order;
    const first = line.find((i) => ok.includes(i)), what = hwPlace(L, place);
    const note = now === null ? noticeHtml(t, { level: "warning", text: t("hub_rt_none", { what }), how: t("hub_rt_none_how") }) : first && first !== now ? noticeHtml(t, { level: "warning", text: t("hub_rt_moved", { a: hwName(L, d, first), b: hwName(L, d, now) }), how: t("hub_err_try_first") }) : "";
    const busy = R.needs_backup(place, d.month[place] ?? 0, ok) ? noticeHtml(t, { level: "info", text: t("hub_rt_backup") }) : "";
    const row = (i: string, n: number): string => {
      const s = R.st(i), un = !ok.includes(i);
      return `<li class="hw-row"><span class="hw-what"><strong>${esc(hwNum(L, n + 1))}. ${esc(hwName(L, d, i))}</strong><span>${esc(t(un ? "hub_err_papers_first" : HW_STATE[s.is]))}</span></span>${i === now ? `<span class="chip">${L.icon("ui-check")}<span>${esc(t("hub_rt_now"))}</span></span>` : ""}
        <span class="hub-actions">${route && dr.how === "order" && n > 0 ? hwBtn(L, `up:${place}:${i}`, "hub_rt_up") : ""}${s.is === "up" ? (pwMay(role, "pause") ? `<button type="button" class="btn danger" data-act="hw:pause:${esc(i)}">${esc(t("hub_rt_pause"))}</button>` : "") : route ? hwBtn(L, `try:${i}`, "hub_p_test") + hwBtn(L, `back:${i}`, "hub_rt_back") : ""}</span></li>`;
    };
    const way = (h: PwHow, w: string): string => `<button type="button" class="btn${dr.how === h ? "" : " ghost"}" aria-pressed="${dr.how === h}" data-act="hw:way:${esc(place)}:${h}">${esc(t(w))}</button>`;
    const wait = asked ? `${noticeHtml(t, { level: "info", text: t("hub_rt_wait") })}<ol class="hw-asked">${(asked.how === "best" ? pwBest(asked.order, R.facts) : asked.order).map((i) => `<li>${esc(hwName(L, d, i))}</li>`).join("")}</ol>${route ? hwBtn(L, `yes:${place}`, "hub_rt_yes", false) : ""}` : route ? hwBtn(L, `ask:${place}`, "hub_rt_save") : "";
    return `<article class="hub-block"><h3>${esc(what)}</h3>${note}${busy}${route ? `<div class="hub-seg" role="group" aria-label="${esc(what)}" data-order="fixed" data-why="own_order">${way("order", "hub_rt_order")}${way("best", "hub_rt_best")}</div>` : ""}<ol class="hw-rows" data-order="fixed" data-why="own_order">${ids.map(row).join("")}</ol>${wait}</article>`;
  };
  return `<section class="hub-pane" aria-labelledby="hwRoutes"><h2 id="hwRoutes">${esc(t("hub_routes"))}</h2><p class="hub-meta">${esc(t("hub_rt_lead"))}</p>${hwPlaces(d).map(card).join("")}</section>`;
}

export function hwScoresHtml(L: HwLook, d: HwData, v: HwView, role: string, day: number): string {
  const { t, esc } = L, R = d.routes;
  const cards = d.partners.filter((p) => p.live).map((p) => ({ p, s: pwScore(p.figures, p.papers, day) })).sort((a, b) => (R.conns[a.p.id]! < R.conns[b.p.id]! ? -1 : R.conns[a.p.id]! > R.conns[b.p.id]! ? 1 : (b.s.score ?? -1) - (a.s.score ?? -1))).map(({ p, s }) => {
    const parts = (Object.keys(s.parts) as PwPart[]).filter((k) => s.parts[k] !== null).map((k) => `<li><span>${esc(t(HW_PART[k]))}</span><span class="hub-track" aria-hidden="true"><span class="hub-bar" style="inline-size:${s.parts[k]}%"></span></span><strong>${esc(hwNum(L, s.parts[k]!))}</strong></li>`).join("");
    const choose = !pwMay(role, "decide") || !s.suggest ? "" : p.decided ? noticeHtml(t, { level: "success", text: t("hub_sc_done", { what: t(HW_IDEA[p.decided]) }) })
      : `<label class="field"><span>${esc(t("hub_sc_why"))}</span><input type="text" id="hwWhy-${esc(p.id)}" aria-label="${esc(t("hub_sc_why"))}" data-in="hw:why:${esc(p.id)}" value="${esc(v.why[p.id] ?? "")}" placeholder="${esc(t("hub_sc_why_hint"))}" autocomplete="off"></label><div class="hub-actions" data-order="fixed" data-why="own_order">${(["keep", "improve", "replace"] as const).map((x) => hwBtn(L, `decide:${p.id}:${x}`, HW_IDEA[x])).join("")}</div>`;
    return `<article class="hub-block"><h3>${esc(hwName(L, d, p.id))}</h3><p class="hub-meta">${esc(hwPlace(L, R.conns[p.id] ?? ""))}</p>${s.score === null ? `<p>${esc(t("hub_sc_few"))}</p>`
      : `<p class="hw-score"><strong>${esc(t("hub_sc_of", { n: hwNum(L, s.score) }))}</strong>${p.before === null ? "" : `<span>${esc(t("hub_sc_was", { n: hwNum(L, p.before) }))}</span>`}</p><p>${esc(t("hub_sc_idea", { what: t(HW_IDEA[s.suggest as PwSuggest]) }))}</p>`}<ul class="hw-parts" data-order="fixed" data-why="own_order">${parts}</ul>${choose}</article>`;
  }).join("");
  return `<section class="hub-pane" aria-labelledby="hwScores"><h2 id="hwScores">${esc(t("hub_scores"))}</h2><p class="hub-meta">${esc(t("hub_sc_lead"))}</p><div class="hw-cards">${cards}</div></section>`;
}

const hwErr = (t: HwLook["t"], word: string, focus?: string, label = "hub_pp_add"): Notice => (focus ? { level: "error", text: t(word), fix: { label: t(label), focus } } : { level: "error", text: t(word), how: t("fd_ask_manager") });
const hwSecond = (t: HwLook["t"]): Notice => ({ level: "error", text: t("hub_err_same_person"), fix: { label: t("dk_lock"), act: "gate:lock" } });
export function hwInput(v: HwView, key: string, value: string): boolean {
  const [a, k = "", id = ""] = key.split(":"); if (a !== "hw") return false;
  if (k === "on") v.on = value; else if (k === "kind") v.kind = value as PwPaperKind; else if (k === "doc") v.doc = value; else if (k === "ends") v.ends = value; else if (k === "why") v.why[id] = value; else return false;
  return true;
}
/** One press: true when it was this part's. log gets the step with codes only. answers: what a test call gets here. */
export function hwAct(d: HwData, v: HwView, t: HwLook["t"], me: { staff: string; role: string }, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void, answers: "ok" | "silent" = "ok"): boolean {
  const [a, k = "", x = "", y = ""] = act.split(":"); if (a !== "hw") return false;
  const R = d.routes, day = Math.floor(at / 1440), part = d.partners.find((p) => p.id === x), ok = (): void => { v.msg = { level: "success", text: t("hub_done") }; };
  const need = (what: Parameters<typeof pwMay>[1]): boolean => { if (pwMay(me.role, what)) return true; v.msg = hwErr(t, "hub_err_not_yours"); return false; };
  const shown = (): { order: string[]; how: PwHow } => { const line = R.on[x]?.order ?? R.line(x), all = hwAt(d, x); return v.draft[x] ?? { order: [...line, ...all.filter((i) => !line.includes(i))], how: R.on[x]?.how ?? "order" }; };
  v.msg = null;
  if (k === "file") {
    const p = d.partners.find((q) => q.id === v.on), ends = v.ends ? Math.floor(Date.parse(`${v.ends}T00:00:00Z`) / 86_400_000) : 0;
    if (!need("file") || !p) return true;
    if (!v.doc.trim()) v.msg = hwErr(t, "hub_err_doc", "hwDoc");
    else if (Number.isNaN(ends) || (ends && ends < day)) v.msg = hwErr(t, "hub_err_date", "hwEnds");
    else { p.papers[v.kind] = { ends, by: me.staff, signed: "", document: v.doc.trim() }; v.doc = v.ends = ""; ok(); log("partner.paper_filed", { connection: p.id, paper: v.kind, ends }); }
  } else if (k === "sign" && part) {
    const kind = y as PwPaperKind, p = part.papers[kind]; if (!p) return true;
    if (!pwMaySign(me.role, kind)) v.msg = hwErr(t, "hub_err_not_yours"); else if (p.by === me.staff) v.msg = hwSecond(t); else { p.signed = me.staff; ok(); log("partner.paper_checked", { connection: x, paper: kind }); }
  } else if (k === "up" && need("route")) { const s = shown(), o = [...s.order], n = o.indexOf(y); if (n > 0) { o.splice(n - 1, 0, ...o.splice(n, 1)); v.draft[x] = { order: o, how: s.how }; } }
  else if (k === "way" && need("route")) v.draft[x] = { order: shown().order, how: y as PwHow };
  else if (k === "ask" && need("route")) { const s = shown(); if (!R.propose(x, s.order, s.how, me.staff)) { delete v.draft[x]; ok(); log("partner.route_asked", { place: x, how: s.how }); } }
  else if (k === "yes" && need("route")) { const r = R.approve(x, me.staff); if (r === "same_person") v.msg = hwSecond(t); else if (!r) { ok(); log("partner.route_approved", { place: x }); } }
  else if (k === "pause" && need("pause")) { if (!R.pause(x, me.staff, at)) { ok(); log("partner.paused", { connection: x }); } }
  else if (k === "try" && need("route")) { R.answer(x, at, answers); v.msg = answers === "ok" ? { level: "success", text: t("hub_test_ok") } : { level: "warning", text: t("hub_test_failed"), how: t("hub_err_try_first") }; }
  else if (k === "back" && need("route")) { const r = R.back(x); if (r === "try_first") v.msg = { level: "error", text: t("hub_err_try_first"), fix: { label: t("hub_p_test"), act: `hw:try:${x}` } }; else if (!r) { ok(); log("partner.resumed", { connection: x }); } }
  else if (k === "decide" && part && need("decide")) { const why = (v.why[x] ?? "").trim(); if (!why) v.msg = hwErr(t, "hub_err_why", `hwWhy-${x}`, "hub_sc_why"); else { part.decided = y as PwSuggest; delete v.why[x]; ok(); log("partner.decided", { connection: x, what: y }); } }
  return true;
}
