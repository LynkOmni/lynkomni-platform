/** Printing for the whole organisation, under the Hardware page (blueprint 95; words dq_ in web/hardware, styles web/shell/hardware.css): the
 *  papers that wait and why, this month's pages and costs by team, and how far an update has gone. Drawn only here, on ts/src/driverfleet.ts. */
import { FltUpdates, LiveDriverFleet, fltMay, fltMonth, fltPlace, fltSheets, type FltJob } from "./driverfleet.js";
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { dvEsc } from "./hwview.js";
import { DqFields, dqAt, dqForm, dqKindOf, mineHtml, saidHtml, setupAct, setupHtml, type DqForm, type DqLook } from "./printsetup.js";
import type { FltWho } from "./driverfleet.js";

export type { DqLook } from "./printsetup.js";
const FLT_SELF = DRIVER_FLEET.self_only;
export interface DqAll { F: LiveDriverFleet; U: FltUpdates; W: DqForm; me: FltWho; teams: readonly string[] }

/** What this person may see: their own papers, and what waits for a yes or for somebody to look. Another person's private paper is never listed. */
export function dqSeen(F: LiveDriverFleet, me: string, role: string): FltJob[] { return F.jobs.filter((j) => (j.waits !== "" && (j.by === me || (j.helper === me && j.waits === "owner"))) || (fltMay(role) && (j.waits === "yes" || j.waits === "printer")) || (j.waits === "look" && j.doc !== "payslip" && j.doc !== "health" && j.doc !== "identity")); }

export function printingHtml(A: DqAll, L: DqLook): string {
  const t = L.t, { F, U, W } = A, D = new DqFields(L, W), btn = (act: string, word: string, main = false): string => `<button type="button" class="${main ? L.primary : L.secondary}" data-act="dq:${act}">${dvEsc(t(word))}</button>`;
  const card = (j: FltJob): string => { const mine = j.by === L.me, fetch = j.waits === "owner" && (mine || j.helper === L.me), ask = mine && fetch && !(FLT_SELF as readonly string[]).includes(j.doc), act = fetch ? btn(`here:${j.n}`, "dq_here", true) + (ask ? btn(`ask:${j.n}`, "dq_helpset") : "") + (mine ? btn(`drop:${j.n}`, "dq_delete") : "") : j.waits === "yes" ? (fltMay(L.role) && !mine ? btn(`yes:${j.n}`, "dq_approve", true) + btn(`no:${j.n}`, "dq_refuse") : "") : j.waits === "look" ? btn(`came:${j.n}`, "dq_yes") + btn(`again:${j.n}`, "dq_again") : mine ? btn(`drop:${j.n}`, "dq_delete") : "";
    return `<li class="dv-card"><div class="dv-head"><strong>${dvEsc(t(`dq_d_${j.doc}`))}</strong><span>${dvEsc(L.when(j.at))}</span></div><p>${dvEsc(t(`dq_w_${j.waits}`))}</p><p class="dv-sub">${dvEsc(t("dq_n_pages", { n: L.n(fltSheets(j)) }))} · ${dvEsc(L.team(j.team))}</p>${fetch && many ? D.tick(`j${j.n}`, t("dq_choose")) : ""}${mine && j.helper ? `<p>${dvEsc(t("dq_helped", { name: j.helper }).replace(`@${j.helper}`, dqAt(j.helper)))}</p>` : ""}${W.open === `job${j.n}` ? `${D.text("helper", "dq_helper", "username", ' dir="ltr"')}<div class="dv-row">${btn(`help:${j.n}`, "ppl_sv_save", true)}${j.helper ? btn(`alone:${j.n}`, "dv_remove") : ""}</div>` : ""}${act ? `<div class="dv-row">${act}</div>` : ""}</li>`; };
  const l = dqSeen(F, L.me, L.role), many = l.filter((j) => j.waits === "owner" && (j.by === L.me || j.helper === L.me)).length > 1, at = F.printers.filter((p) => p.works), r = F.report(fltMonth(A.F.time())), few = `<span class="dv-sub">${dvEsc(t("dq_few"))}</span>`;
  const month = !fltMay(L.role) ? "" : `<section class="dv-place"><h3>${dvEsc(t("dq_month"))}</h3><dl class="dq-facts"><div><dt>${dvEsc(t("dq_pages"))}</dt><dd>${dvEsc(L.n(r.sheets))}</dd></div>${r.cost === null ? "" : `<div><dt>${dvEsc(t("dq_cost"))}</dt><dd>${dvEsc(L.money(r.cost))}</dd></div>`}<div><dt>${dvEsc(t("dq_saved"))}</dt><dd>${dvEsc(L.n(r.saved))}</dd></div></dl>
    <ul class="dq-teams" data-order="fixed" data-why="most_used">${[...r.teams].sort((a, b) => (b.sheets ?? -1) - (a.sheets ?? -1) || (a.team < b.team ? -1 : 1)).map((x) => `<li><strong>${dvEsc(L.team(x.team))}</strong>${x.sheets === null ? few : `<span>${dvEsc(t("dq_n_pages", { n: L.n(x.sheets) }))}${x.cost === null ? "" : ` · ${dvEsc(L.money(x.cost))}`}</span>`}</li>`).join("")}</ul></section>`;
  const u = U.roll, have = u ? U.units.filter((x) => x.version === u.version).length : 0, update = !u || !fltMay(L.role) ? "" : `<section class="dv-place"><h3>${dvEsc(t("dq_update"))}</h3><p class="dv-morning${u.state === "stopped" ? " dv-fix" : ""}" role="status">${L.icon(u.state === "stopped" ? "ui-warning" : "ui-check")}<span>${dvEsc(u.state === "stopped" ? t("dq_u_stopped") : t("dq_u_going", { n: L.n(have), all: L.n(U.units.length) }))}</span></p></section>`;
  return `<section class="dv-page dq" aria-labelledby="dqTitle"><h2 id="dqTitle">${dvEsc(t("dq_title"))}</h2>${saidHtml(W, L)}<section class="dv-place"><h3>${dvEsc(t("dq_waits"))}</h3>${l.length ? `<ul class="dv-list" data-order="fixed" data-why="time_size">${l.map(card).join("")}</ul>` : `<p>${dvEsc(t("dq_none"))}</p>`}${many ? `<div class="dq-form">${D.pick("at", "dq_where", [["", t("dq_near")], ...at.map((p) => [p.id, `${p.name} · ${t(`dv_p_${p.place}`)}`] as const)])}</div><div class="dv-row">${btn("chosen", "dq_chosen")}</div>` : ""}<p class="dv-sub">${dvEsc(t("dq_kept"))}</p></section>${mineHtml(F, W, A.me, L)}${month}${update}${setupHtml(F, W, A.me, L, A.teams)}</section>`;
}
/** Every act of this part. The person is already signed in with their own PIN here; a shared printer asks for it again itself. */
export function printingAct(A: DqAll, act: string, me: string, role: string, L: Pick<DqLook, "t" | "decimals">): boolean {
  const [p, k = "", ...rest] = act.split(":"), a = rest.join(":"), n = Number(a), F = A.F, W = A.W; if (p !== "dq") return false; W.said = null; if (k !== "movein") W.rows = [];
  const nearest = (i: number): string => { const j = F.job(i); return W.f["at"] || (j && (F.best({ ...j, tried: [] })?.id ?? F.printers.find((x) => x.works)?.id)) || ""; };
  if (k === "chosen") { const l = F.jobs.filter((j) => W.tick.has(`j${j.n}`)); for (const j of l) F.release(me, true, nearest(j.n), [j.n]); W.said = l.length ? { ok: true, text: "dq_changed" } : { ok: false, text: "dq_x_choose" }; W.tick.clear(); }
  else if (k === "ask") { W.open = W.open === `job${n}` ? "" : `job${n}`; W.f["helper"] = F.job(n)?.helper ?? ""; }
  else if (k === "help" || k === "alone") { const r = F.help(n, k === "help" ? W.f["helper"] || "?" : "", me); W.said = r.ok ? { ok: true, text: "dq_changed" } : { ok: false, text: r.why === "self_only" ? "dq_x_self_only" : "dq_x_person" }; if (r.ok) W.open = ""; }
  else if (setupAct(F, W, A.me, k, a, role, L.decimals, dqKindOf(L as DqLook))) return true;
  else if (k === "here") F.release(me, true, nearest(n), [n]);
  else if (k === "yes" || k === "no") F.say(n, k === "yes", me, role); else if (k === "came" || k === "again") F.looked(n, k === "came", me); else if (k === "drop") F.cancel(n, me, role);
  for (const j of F.jobs) if (j.state === "sent") { F.answer(j.n, "accepted"); F.answer(j.n, "confirmed"); } return true;                       // practice printers answer at once
}
/** What a person types or chooses here. True when the page is drawn again, because another field depends on it. */
export function printingInput(A: DqAll, key: string, value: string): boolean { if (!key.startsWith("dq:")) return false; const k = key.slice(3); A.W.f[k] = value; return ["gkind", "lkind", "lby"].includes(k); }
/** Practice printing: three teams, four papers that wait and an update on its way. */
export function practicePrinting(now: () => number, me: string): DqAll {
  const at = { t: now() - 7200 }, F = new LiveDriverFleet(() => at.t), P = (id: string, name: string, role: string, place: string, color = false): void => { F.put({ id, name, site: "main", place, role, model: "Sample", color, works: true, cost: { mono: 12_500, color: 87_500 } }, "sample", "owner"); }; P("p1", "Till 1", "receipt_printer", "front"); P("p2", "Office 1", "office_printer", "office"); P("p3", "Office 2", "office_printer", "office", true); F.give({ printer: "p2", kind: "all", to: "", first: true }, true, "sample", "owner"); F.print({ key: "a", by: "sample", team: "stock", site: "main", role: "label_printer", doc: "label", pages: 1, copies: 1, color: false, data: new Uint8Array([1]), source: "app:Stock Labels" });
  let k = 0; const job = (by: string, team: string, doc: FltJob["doc"], pages: number, role = "office_printer"): number => { const r = F.print({ key: `s${++k}`, by, team, site: "main", role, doc, pages, copies: 1, color: false, data: new Uint8Array([k & 255, k >> 8]), source: "lynkomni" }); return r.ok ? r.job.n : 0; }, out = (n: number): void => { F.answer(n, "accepted"); F.answer(n, "confirmed"); };
  for (const [team, people, pages] of [["front", 12, 18], ["kitchen", 9, 6], ["office", 6, 41], ["stock", 2, 5]] as const) for (let i = 0; i < people; i++) out(job(`${team}${i}`, team, "invoice", pages));
  F.limit("kitchen", 60, "sample", "owner"); job(me, "office", "payslip", 2); job(me, "office", "contract", 12); job("kitchen1", "kitchen", "report", 30); const r = job("front1", "front", "receipt", 1, "receipt_printer"); F.answer(r, "accepted"); F.works("p1", false);
  const start = now(); F.clock(() => start + Math.max(0, now() - start));
  const U = new FltUpdates(() => at.t); U.units = Array.from({ length: 40 }, (_, i) => ({ id: `d${i}`, version: "1.4.0", busy: "", open: false, battery: null, charging: true, metered: false })); U.units.sort((a, b) => (fltPlace(a.id, "1.5.0") < fltPlace(b.id, "1.5.0") ? -1 : 1)); U.start("1.5.0", "normal", true, "sample"); U.due().forEach((x) => U.told(x.id, true)); at.t += 86_400; U.step(); U.due().forEach((x) => U.told(x.id, true));
  return { F, U, W: dqForm(), me: { id: me, team: "office", place: "office", site: "main" }, teams: ["front", "kitchen", "office", "stock"] };
}
