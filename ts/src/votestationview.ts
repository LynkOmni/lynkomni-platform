/** The screens where people come to vote and to watch (build section 13, row 68.14), on ts/src/votestation.ts: the booth's pass and the result
 *  sheet on LynkKiosk, and the chamber, results night and the key ceremony on LynkDScreen. No ad, no advice, and never who voted how unless the
 *  chamber voted by name. Words vs_ in web/votestation; acts and inputs start with vs:. */
import { noticeHtml } from "./errorbox.js";
import type { LiveChamber, LivePollingPlace, LiveSheets, VsAgent, VsKeys, VsNight, VsSheet } from "./votestation.js";

export interface VsLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; num: (n: number) => string; pct: (bp: number) => string; time: (ms: number) => string; clock: (seconds: number) => string }
const vsBtn = (L: VsLook, act: string, word: string, cls = "primary", about = ""): string => `<button type="button" class="${cls}" data-act="vs:${act}"${about ? ` aria-label="${L.esc(`${L.t(word)}: ${about}`)}"` : ""}>${L.esc(L.t(word))}</button>`;
const vsRow = (L: VsLook, name: string, value: string, strong = false): string => `<div${strong ? ' class="vs-sum"' : ""}><dt>${L.esc(name)}</dt><dd>${L.esc(value)}</dd></div>`;

// ---- LynkKiosk: the booth's pass ----
export interface VsForm { typed: string; why: string }
export const vsForm = (): VsForm => ({ typed: "", why: "" });
export function vsPassHtml(P: LivePollingPlace, f: VsForm, L: VsLook, now: number): string {
  const { t, esc } = L; if (P.closed) return `<div class="th vs" data-wait-area data-shape="form">${noticeHtml(t, { level: "info", text: t("vs_place_closed"), how: t("vs_ask_helper") })}</div>`;
  const wait = P.waits(), say = wait ? noticeHtml(t, { level: "warning", text: t("vs_pause"), how: t("vs_pause_how", { time: L.time(now + wait * 1000) }) }) : f.why ? noticeHtml(t, { level: "error", field: "vs-pass", text: t("vs_bad"), how: t("vs_bad_how") }) : "";
  return `<div class="th vs" data-wait-area data-shape="form"><label class="fld" for="vs-pass"><span>${esc(t("vs_pass"))}</span><input id="vs-pass" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-sensitive data-in="vs:pass" aria-label="${esc(t("vs_pass"))}" placeholder="000 000" value="${esc(f.typed)}"></label>${say}${vsBtn(L, "enter", "vs_start")}<p class="note">${L.icon("ui-lock")}<span>${esc(t("vs_secret"))}</span></p></div>`;
}
/** The booth's number once the pass is right. */
export function vsEnter(P: LivePollingPlace, f: VsForm): string | null { if (!f.typed.trim()) return null; const r = P.enter(f.typed); f.typed = ""; f.why = r.ok ? "" : r.why ?? "code"; return r.ok ? r.id! : null; }
/** The helper's side: the roll, and a pass that was just made, shown once. */
export function vsHelperHtml(P: LivePollingPlace, voters: readonly { ref: string; name: string }[], fresh: { ref: string; pass: string } | null, L: VsLook): string {
  const { t, esc } = L; return `<section class="kg-office" data-item="polling_place"><h2 dir="auto">${esc(P.place)}</h2><h3>${esc(t("vs_voters"))}</h3><ul class="kg-asks" data-order="alpha">${voters.map((v) => `<li data-label="${esc(v.name)}"><strong dir="auto">${esc(v.name)}</strong>${fresh?.ref === v.ref ? `<bdi class="st-code" dir="ltr">${esc(`${fresh.pass.slice(0, 3)} ${fresh.pass.slice(3)}`)}</bdi>` : ""}${P.letIn.has(v.ref) ? `<span>${L.icon("ui-check")} ${esc(t("vs_inside"))}</span>` : `<p class="kg-row">${vsBtn(L, `admit:${v.ref}`, "vs_admit", "secondary", v.name)}</p>`}</li>`).join("")}</ul></section>`;
}

// ---- LynkKiosk: the result sheet its agents sign ----
export interface VsSignForm { party: string; no: boolean; reason: string; bad: boolean }
export const vsSignForm = (): VsSignForm => ({ party: "", no: false, reason: "", bad: false });
export function vsSheetHtml(S: LiveSheets, s: VsSheet, agents: readonly VsAgent[], f: VsSignForm, L: VsLook): string {
  const { t, esc, num } = L, state = (a: VsAgent): string => { const x = s.signs.find((y) => y.who === a.id); return x ? (x.ok ? `${L.icon("ui-check")}<span>${esc(t("vs_signed"))}</span>` : `<span dir="auto">${esc(t("vs_not_signed", { reason: x.reason }))}</span>`) : `<span>${esc(t("vs_no_answer"))}</span>`; };
  const open = !s.head && !s.replacedBy, form = (a: VsAgent): string => (!f.no ? `<p class="kg-row">${vsBtn(L, `sign:${a.id}`, "vs_sign", "primary", a.party)}${vsBtn(L, `no:${a.id}`, "vs_refuse", "secondary", a.party)}</p>`
    : `<label class="fld" for="vs-why"><span>${esc(t("vs_why_not"))}</span><input id="vs-why" type="text" autocomplete="off" data-in="vs:why" aria-label="${esc(t("vs_why_not"))}" placeholder="…" value="${esc(f.reason)}"></label>${f.bad ? noticeHtml(t, { level: "error", field: "vs-why", text: t("vs_why_not"), how: t("vs_reason") }) : ""}<p class="kg-row">${vsBtn(L, `refuse:${a.id}`, "vs_refuse", "primary", a.party)}</p>`);
  return `<div class="vs vs-sheet" data-wait-area data-shape="list"><h3 dir="auto">${esc(s.place)} · ${esc(t("vs_sheet_n", { n: num(s.version) }))}</h3><dl>${s.rows.map((r) => vsRow(L, r.name, num(r.votes))).join("")}${vsRow(L, t("vs_blank"), num(s.blank))}${vsRow(L, t("vs_aside"), num(s.aside))}${vsRow(L, t("vs_cast"), num(s.cast), true)}${vsRow(L, t("vs_let_in"), num(s.letIn))}</dl>
    ${s.why ? `<p><strong>${esc(t("vs_why_differs"))}:</strong> <span dir="auto">${esc(s.why)}</span></p>` : ""}<h3>${esc(t("vs_agents"))}</h3><ul class="kg-asks" data-order="alpha">${agents.map((a) => `<li data-label="${esc(a.party)}"><strong dir="auto">${esc(a.party)}</strong><span class="vs-state">${state(a)}</span>${!open || s.signs.some((x) => x.who === a.id) ? "" : f.party === a.id ? form(a) : `<p class="kg-row">${vsBtn(L, `party:${a.id}`, "vs_answer", "secondary", a.party)}</p>`}</li>`).join("")}</ul>
    ${s.head ? noticeHtml(t, { level: "success", text: t("vs_final") }) : open ? `<p class="kg-row">${vsBtn(L, "finish", "vs_finish", S.missing(s.id).length ? "secondary" : "primary")}</p>` : ""}</div>`;
}
export function vsSheetAct(a: string, S: LiveSheets, s: VsSheet, f: VsSignForm, head: string): boolean {
  const [x, what = "", id = ""] = a.split(":"); if (x !== "vs") return false;
  if (what === "party") Object.assign(f, vsSignForm(), { party: id }); else if (what === "no") f.no = true;
  else if (what === "sign" || what === "refuse") { const r = S.sign(id, s.id, s.print, what === "sign", f.reason); if (r.ok) Object.assign(f, vsSignForm()); else f.bad = true; }
  else if (what === "finish") S.finish(head, s.id); else return false; return true;
}

// ---- LynkDScreen: a chamber, results night and the key ceremony ----
const vsBar = (bp: number): string => `<i class="vs-bar" style="inline-size:${Math.max(0, Math.min(100, bp / 100))}%"></i>`;
export function vsChamberHtml(C: LiveChamber, L: VsLook, now: number): string {
  const { t, esc, num } = L, m = C.live(); const here = `<p class="vs-foot">${L.icon("ui-user")}<span>${esc(t("vs_here", { n: num(C.here.size), all: num(C.members.length) }))}</span></p>`; if (!m) return `<div class="vs-wall">${here}</div>`;
  const need = `<p class="vs-need">${esc(t(`vs_${m.majority}`))}</p>`, r = m.result, by = C.byName();
  const body = !m.closed ? `<p class="vs-big">${esc(t("vs_voted", { n: num(C.voted()), all: num(C.here.size) }))}</p><p class="vs-clock" role="timer">${L.icon("ui-clock")}<span>${esc(t("vs_ends", { time: L.clock(Math.max(0, Math.ceil((m.until - now) / 1000))) }))}</span></p>`
    : `<p class="vs-big ${r!.passed ? "vs-yes" : ""}">${r!.passed ? L.icon("ui-check") : L.icon("ui-close")}<span>${esc(t(r!.passed ? "vs_passed" : "vs_not_passed"))}</span></p><dl class="vs-three">${(["yes", "no", "abstain"] as const).map((k) => vsRow(L, t(`vs_${k}`), num(r![k]))).join("")}</dl>${by ? `<ul class="vs-names" data-order="alpha">${by.map((x) => `<li data-label="${esc(x.name)}"><strong dir="auto">${esc(x.name)}</strong><span>${esc(t(`vs_${x.say}`))}</span></li>`).join("")}</ul>` : ""}`;
  return `<div class="vs-wall" data-wait-area data-shape="list"><h3 dir="auto">${esc(m.title)}</h3>${need}${body}${here}</div>`;
}
export function vsNightHtml(n: VsNight, title: string, L: VsLook): string {
  const { t, esc, num } = L, all = n.in >= n.places;
  return `<div class="vs-wall vs-night" data-wait-area data-shape="list"><h3 dir="auto">${esc(title)}</h3><p class="vs-need"><strong class="vs-tag">${esc(t("vs_not_final"))}</strong> <span>${esc(t("vs_places", { n: num(n.in), all: num(n.places) }))}</span></p>
    ${n.rows.length ? `<ol class="vs-rows" data-order="fixed" data-why="time_size">${n.rows.map((r) => `<li><span class="vs-who" dir="auto">${esc(r.name)}</span><b>${esc(L.pct(r.bp))}</b><small>${esc(num(r.votes))}</small><span class="vs-track">${vsBar(r.bp)}</span></li>`).join("")}</ol>` : ""}
    <p class="vs-foot"><span>${esc(t("vs_blank"))}: ${esc(num(n.blank))}</span>${n.at === null ? "" : `<span>${esc(t("vs_at", { time: L.time(n.at) }))}</span>`}${n.small && !all ? `<span>${esc(t("vs_small"))}</span>` : ""}${all ? `<span>${esc(t("vs_all_in"))}</span>` : ""}</p></div>`;
}
export function vsKeysHtml(k: VsKeys, L: VsLook): string {
  const { t, esc, num } = L;
  return `<div class="vs-wall vs-keys" data-wait-area data-shape="list"><h3>${esc(t("vs_keys"))}</h3><p class="vs-need">${esc(t("vs_keys_how"))}</p><ul class="vs-names" data-order="alpha">${k.done.map((x) => `<li data-label="${esc(x.name)}"><strong dir="auto">${esc(x.name)}</strong><span class="vs-state">${x.ok ? L.icon("ui-check") : L.icon("ui-clock")}<span>${esc(t(x.ok ? "vs_part" : "vs_waiting"))}</span></span></li>`).join("")}</ul>${k.ready ? noticeHtml(t, { level: "success", text: t("vs_ready", { n: num(k.needed), all: num(k.all) }) }) : ""}</div>`;
}
