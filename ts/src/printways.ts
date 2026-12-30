/** More ways to print, on screen (blueprint 95; words dq_ in web/hardware): a file from the browser, by email with guests, scans and copies, reports that
 *  come by themselves, and the code on a printer. Drawn only here, on ts/src/printmore.ts. */
import { copyFieldHtml } from "./copyfield.js";
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { fltMay, fltMonth, type FltDone, type FltWho, type LiveDriverFleet } from "./driverfleet.js";
import { emailFieldHtml } from "./emailfield.js";
import { dvEsc } from "./hwview.js";
import { late, lateReady } from "./later.js";
import type { PlacePlan } from "./placeplan.js";
import type { pdSvg } from "./plandraw.js";
import { uploadHtml } from "./placeholder.js";
import { pmDeep, pmPages, pmSniff, type LivePrintMore, type PmPlan, type PmScan, type PmState } from "./printmore.js";
import { DqFields, dqAt, type DqForm, type DqLook } from "./printsetup.js";
import { qrSvg } from "./qr.js";

const DWR = DRIVER_FLEET, DW_TABS = ["file", "mail", "scan", "plan", "reports"] as const;
const DW_ST: Record<PmState, string> = { queued: "st_queued", sent: "st_sent", accepted: "st_accepted", confirmed: "st_confirmed", failed: "st_failed" };
/** The file a person chose: kept here only until it is printed or they choose another. */
export interface DwFile { name: string; bytes: Uint8Array; pages: number | null }
/** The floor of one site, drawn with LynkLayout's own shared drawing: where each printer stands, and a picture of the floor under it. */
export interface DwFloor { P: PlacePlan; at: Map<string, string>; photo: { src: string; deep: number } | null }
export interface DwAll { floors: Map<string, DwFloor>; F: LiveDriverFleet; M: LivePrintMore; W: DqForm; me: FltWho; shop: string; file: DwFile | null; tab: string }
const dwBtn = (L: DqLook, act: string, word: string, main = false, on?: boolean): string => `<button type="button" class="${main ? L.primary : L.secondary}" data-act="dq:${dvEsc(act)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${dvEsc(L.t(word))}</button>`;
export const dwAddress = (shop: string): string => `${shop}+print@in.lynkomni.com`;
export const dwLink = (code: string): string => `https://app.lynkomni.com/business/devices?printer=${code}`;
export function dwHtml(A: DwAll, L: DqLook): string {
  const t = L.t, D = new DqFields(L, A.W), tabs = DW_TABS.filter((x) => (x !== "reports" || fltMay(L.role)) && (x !== "mail" || A.M.mailOn || fltMay(L.role)) && (x !== "scan" || dwPrinters(A, L, "office_printer").length > 0)), body = A.tab === "file" ? dwFile(A, L, D) : A.tab === "mail" ? dwMail(A, L, D) : A.tab === "scan" ? dwScan(A, L, D) : A.tab === "plan" ? dwPlan(A, L, D) : A.tab === "reports" && fltMay(L.role) ? dwReports(A, L, D) : "";
  return `<section class="dv-place dq-set"><h3>${dvEsc(t("dq_ways"))}</h3><div class="dv-row dq-tabs" role="group" aria-label="${dvEsc(t("dq_ways"))}">${tabs.map((x) => dwBtn(L, `way:${x}`, `dq_y_${x}`, false, A.tab === x)).join("")}</div>${body}</section>`;
}
const dwPrinters = (A: DwAll, L: DqLook, only = ""): (readonly [string, string])[] => A.F.printers.filter((p) => p.works && !p.hidden && (!only || p.role === only)).map((p) => [p.id, `${p.name} · ${L.t(`dv_p_${p.place}`)}`] as const);
function dwFile(A: DwAll, L: DqLook, D: DqFields): string {
  const t = L.t, f = A.file, sites = A.M.sites(), at = A.W.f["fat"] ?? "";
  return `<p class="dv-sub">${dvEsc(t("dq_file_rule"))}</p><label class="dq-field dq-wide" for="dq_file"><span>${dvEsc(t("gl_f_file"))}</span><input type="file" id="dq_file" data-file="dq:file" accept="application/pdf,image/png,image/jpeg,image/webp"></label>${f ? `${uploadHtml(f.name, 100, "queued", t)}${f.pages ? `<p class="dv-sub">${dvEsc(t("dq_n_pages", { n: L.n(f.pages) }))}</p>` : ""}
    <div class="dq-form">${f.pages ? "" : D.text("fpages", "gw_pages", "4", ' inputmode="numeric"')}${D.text("fcopies", "pp_copies", "1", ' inputmode="numeric"')}${D.pick("fat", "dq_where", [["", t("dq_near")], ...dwPrinters(A, L)])}${!at && sites.length > 1 ? D.pick("fsite", "dq_site", sites.map((s) => [s, s] as const)) : ""}</div><div class="dq-ticks">${D.tick("fcolor", t("dq_p2"))}${D.tick("fboth", t("dq_sides"))}${D.tick("fwait", t("dq_untilhere"))}</div><div class="dv-row">${dwBtn(L, "fprint", "emk_send_print", true)}</div>` : ""}`;
}
function dwMail(A: DwAll, L: DqLook, D: DqFields): string {
  const t = L.t, M = A.M, own = fltMay(L.role), sw = own ? `<div class="dv-row dq-mid"><span>${dvEsc(t("dq_y_mail"))}</span>${dwBtn(L, "mailon", "ppl_on", false, M.mailOn)}${dwBtn(L, "mailoff", "ppl_off", false, !M.mailOn)}</div>` : ""; if (!M.mailOn) return `${sw}`;
  const l = M.invited(A.me.id, L.role), a = dwAddress(A.shop);
  return `${sw}<p>${dvEsc(t("dq_mail_how"))}</p>${copyFieldHtml(t, { name: t("ppl_at_way_email"), value: a, ltr: true })}<p class="dv-sub">${dvEsc(t("dq_mail_who"))}${own && M.refused ? ` ${dvEsc(t("ppl_at_vstate_refused"))}: ${dvEsc(L.n(M.refused))}` : ""}</p>
    <h4>${dvEsc(t("bo_guests"))}</h4>${l.length ? `<ul class="dq-teams" data-order="alpha">${l.map((g) => `<li data-label="${dvEsc(g.email)}"><div><strong data-names="off" dir="ltr">${dvEsc(g.email)}</strong><p class="dv-sub">${dvEsc(t("pp_s_until", { date: L.day(g.until) }))}${g.host === A.me.id ? "" : ` · ${dvEsc(dqAt(g.host))}`}</p></div>${dwBtn(L, `unguest:${g.email}`, "dv_remove")}</li>`).join("")}</ul>` : ""}
    <div class="dq-form">${emailFieldHtml({ t }, { id: "dq_gemail", label: t("ppl_at_way_email"), text: A.W.f["gemail"] ?? "", dataIn: "dq:gemail" })}${D.pick("gdays", "dq_long", DWR.mail.guest_days.map((n) => [String(n), t("so_days", { n: L.n(n) })] as const), true)}</div><div class="dv-row">${dwBtn(L, "guest", "dv_add", true)}</div>`;
}
function dwScan(A: DwAll, L: DqLook, D: DqFields): string {
  const t = L.t, l = A.M.scans.filter((s) => s.by === A.me.id).slice(-5).reverse(), dev = dwPrinters(A, L, "office_printer"), one = (s: PmScan): string => `<li><strong>${dvEsc(t(s.to === "email" ? "dq_to_email" : "dq_to_files"))} · ${dvEsc(t("dq_n_pages", { n: L.n(s.pages) }))}</strong><span>${dvEsc(t(DW_ST[s.state]))}</span></li>`;
  return dev.length ? `<p class="dv-sub">${dvEsc(t("dq_scan_rule"))}</p><div class="dq-form">${D.pick("sat", "dq_where", dev)}${D.text("spages", "gw_pages", "4", ' inputmode="numeric"')}${D.text("scopies", "pp_copies", "1", ' inputmode="numeric"')}</div><div class="dv-row">${dwBtn(L, "scan:email", "dq_to_email", true)}${dwBtn(L, "scan:files", "dq_to_files")}${dwBtn(L, "copyit", "fd_copy")}</div>${l.length ? `<ul class="dq-teams" data-order="fixed" data-why="time_size">${l.map(one).join("")}</ul>` : ""}` : "";
}
const dwSite = (A: DwAll): string => { const l = A.M.sites(), s = A.W.f["psite"] ?? ""; return l.includes(s) ? s : l.includes(A.me.site) ? A.me.site : l[0] ?? ""; };
/** The floor of a site; the printers the owner has not put on it yet are not there. */
function dwFloor(A: DwAll, site: string): DwFloor { let f = A.floors.get(site); if (!f) { f = { P: new (late<typeof PlacePlan>("PlacePlan"))(), at: new Map(), photo: null }; A.floors.set(site, f); } for (const [id, part] of f.at) { const p = A.F.get(id); if (!p) { f.P.remove([part]); f.at.delete(id); } else if (f.P.part(part)?.name !== p.name) f.P.rename(part, p.name); } return f; }
function dwStand(f: DwFloor, id: string, name: string): void { const n = f.at.size; f.at.set(id, f.P.add("thing", ((n % 4) - 1) * 150, Math.floor(n / 4) * 100, { what: "object", obj: "other", name, w: 120, h: 60 })); }
function dwPlan(A: DwAll, L: DqLook, D: DqFields): string {
  const t = L.t, own = fltMay(L.role), sites = A.M.sites(), site = dwSite(A), f = lateReady() ? dwFloor(A, site) : null, here = A.F.printers.filter((p) => p.site === site && (own || !p.hidden)), on = here.filter((p) => f?.at.has(p.id)), off = here.filter((p) => !f?.at.has(p.id)), sel = on.find((p) => p.id === A.W.f["psel"]); if (!f) return `<div data-wait-area data-shape="media"></div>`;
  const name = new Map([...f.at].map(([a, b]) => [b, a])), pic = on.length || f.photo ? `<div class="pp"><div class="pp-box pp-see" tabindex="0" role="region" aria-label="${dvEsc(t("dq_y_plan"))}">${late<typeof pdSvg>("pdSvg")(f.P, { t, esc: dvEsc, num: L.n, see: true, on: new Set(sel ? [f.at.get(sel.id)!] : []), part: (p) => ` data-act="dq:psel:${dvEsc(name.get(p.id) ?? "")}" role="button" tabindex="0" aria-label="${dvEsc(p.name)}"`, ...(f.photo ? { under: { src: f.photo.src, k: f.photo.deep / 1000, size: 100, clear: 60 }, box: { x: -320, y: -Math.round(0.3 * f.photo.deep) - 20, w: 640, h: Math.round(0.6 * f.photo.deep) + 40 } } : {}) }, 100, t("dq_y_plan"))}</div></div>` : `<p>${dvEsc(t("dq_plan_none"))}</p>`;
  const act = sel ? `<p><strong data-names="off">${dvEsc(sel.name)}</strong>${sel.works ? "" : ` · ${dvEsc(t("emk_hwc_broken"))}`}</p><div class="dv-row">${sel.works ? dwBtn(L, `pfile:${sel.id}`, "dq_y_file", true) : ""}${A.F.offered(A.me).some((p) => p.id === sel.id) ? dwBtn(L, `padd:${sel.id}`, "dq_plan_add") : ""}</div>${own ? `<div class="dv-row">${(["left", "right", "up", "down"] as const).map((d) => dwBtn(L, `pgo:${d}`, DW_GO[d][0])).join("")}${dwBtn(L, `poff:${sel.id}`, "dv_remove")}</div>` : ""}` : "";
  return `${sites.length > 1 ? `<div class="dq-form">${D.pick("psite", "dq_site", sites.map((s) => [s, s] as const))}</div>` : ""}${pic}${act}${own ? `${off.length ? `<div class="dq-form">${D.pick("pnew", "dq_printers", off.map((p) => [p.id, p.name] as const))}</div><div class="dv-row">${dwBtn(L, "pput", "dv_add")}</div>` : ""}<label class="dq-field dq-wide" for="dq_floor"><span>${dvEsc(t("dq_plan_photo"))}</span><input type="file" id="dq_floor" data-file="dq:floor" accept="image/png,image/jpeg"></label>` : ""}`;
}
const DW_GO = { left: ["pp_to_left", -20, 0], right: ["pp_to_right", 20, 0], up: ["pp_to_up", 0, -20], down: ["pp_to_down", 0, 20] } as const;
function dwReports(A: DwAll, L: DqLook, D: DqFields): string {
  const t = L.t, M = A.M, every = (e: PmPlan["every"]): string => t(e === "week" ? "fw_often_week" : "dq_e_month"), sent = (p: PmPlan): string => { const s = M.sent.filter((x) => x.plan === p.id).at(-1); return s ? ` · ${dvEsc(s.period)}: ${dvEsc(t(DW_ST[s.state]))}` : ""; };
  return `<p class="dv-sub">${dvEsc(t("dq_rep_rule"))}</p>${M.plans.length ? `<ul class="dq-teams" data-order="alpha">${M.plans.map((p) => `<li data-label="${dvEsc(every(p.every))}"><div><strong>${dvEsc(every(p.every))}${sent(p)}</strong><p class="dv-sub" data-names="off">${p.to.map((x) => dvEsc(dqAt(x))).join(", ")}</p></div>${dwBtn(L, `unplan:${p.id}`, "dv_remove")}</li>`).join("")}</ul>` : ""}
    <div class="dq-form">${D.text("rto", "dq_who", "username, username", ' dir="ltr"')}${D.pick("revery", "dq_often", DWR.reports.every.map((e) => [e, every(e)] as const), true)}</div><div class="dv-row">${dwBtn(L, "plan", "dv_add", true)}</div>`;
}
/** The code that hangs on a printer; it opens this page with the printer chosen. */
export function dwCodeHtml(A: DwAll, id: string, L: DqLook): string { const t = L.t, c = A.M.code(id); return c ? `<h4>${dvEsc(t("dq_code"))}</h4><p class="dv-sub">${dvEsc(t("dq_code_rule"))}</p><div class="dq-code">${qrSvg(dwLink(c), t("dq_code"), dvEsc)}</div><div class="dv-row">${dwBtn(L, `cprint:${id}`, "emk_send_print")}</div>` : ""; }
/** Pages scanned in the month, beside the pages printed. */
export function dwScanned(A: DwAll, L: DqLook): string { const n = A.M.scanned(fltMonth(A.F.time())); return n ? `<div><dt>${dvEsc(L.t("dq_scanned"))}</dt><dd>${dvEsc(L.n(n))}</dd></div>` : ""; }
/** The chosen file; anything that is not a PDF or a picture is refused at once. */
export function dwChosen(A: DwAll, name: string, bytes: Uint8Array): void { const k = pmSniff(bytes), ok = !!k && bytes.length <= DWR.file.bytes_max; A.file = ok ? { name, bytes, pages: pmPages(bytes, k!) } : null; A.W.said = ok ? null : { ok: false, text: "dq_x_file" }; }
/** A picture of the floor to put the printers on; it stays with the floor plan and goes nowhere else. */
export function dwPicture(A: DwAll, b: Uint8Array): void { const deep = b.length <= DWR.file.floor_max ? pmDeep(b) : 0; if (!deep) { A.W.said = { ok: false, text: "dq_x_file" }; return; } let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); dwFloor(A, dwSite(A)).photo = { src: `data:image/${pmSniff(b)};base64,${btoa(s)}`, deep }; A.W.said = null; }
/** `whole` reads a whole number in any script's digits, -1 when it is none. */
export function dwAct(A: DwAll, k: string, v: string, role: string, whole: (s: string) => number): boolean {
  const { M, W, me } = A, f = W.f, num = (x: string, none: number): number => ((f[x] ?? "").trim() ? whole(f[x]!) : none), say = (r: FltDone, good = "dq_changed"): boolean => { W.said = { ok: r.ok, text: r.ok ? good : ({ file: "dq_x_file", too_many: "dq_x_number", already: "dq_x_already", person: "dq_x_person" } as Record<string, string>)[r.why] ?? "dq_x_other" }; return r.ok; };
  switch (k) {
    case "way": A.tab = A.tab === v ? "" : v; A.file = null; return true;
    case "fprint": { const x = A.file; if (!x) return true; const r = M.print(me, x.bytes, { pages: x.pages ?? num("fpages", -1), copies: num("fcopies", 1), color: W.tick.has("fcolor"), both: W.tick.has("fboth"), wait: W.tick.has("fwait"), site: f["fsite"] || me.site, printer: f["fat"] ?? "" }); if (say(r, r.ok && r.job.waits ? `dq_w_${r.job.waits}` : "st_sent")) { A.file = null; f["fpages"] = f["fcopies"] = ""; for (const y of ["fcolor", "fboth", "fwait"]) W.tick.delete(y); } return true; }
    case "mailon": case "mailoff": say(M.switchMail(k === "mailon", role)); return true;
    case "guest": { const r = M.invite(me, f["gemail"] ?? "", Number(f["gdays"] ?? 1)); if (!r.ok && r.why === "person") W.said = { ok: false, text: "fd_email_format" }; else if (say(r)) f["gemail"] = ""; return true; }
    case "unguest": say(M.uninvite(v, me.id, role)); return true;
    case "scan": say(M.scan(me, num("spages", 1), v === "files" ? "files" : "email", true), "st_sent"); return true;
    case "copyit": { const r = M.copy(me, num("spages", 1), num("scopies", 1), f["sat"] ?? ""); say(r, r.ok && r.job.waits ? `dq_w_${r.job.waits}` : "st_sent"); return true; }
    case "psel": f["psel"] = f["psel"] === v ? "" : v; return true;
    case "pfile": A.tab = "file"; f["fat"] = v; return true;
    case "padd": say(A.F.add(me, v)); return true;
    case "pput": { const p = A.F.get(f["pnew"] ?? ""); if (p && fltMay(role)) { dwStand(dwFloor(A, p.site), p.id, p.name); f["psel"] = p.id; } return true; }
    case "poff": { const p = A.F.get(v), x = p && dwFloor(A, p.site); if (x && fltMay(role)) { x.P.remove([x.at.get(v)!]); x.at.delete(v); f["psel"] = ""; } return true; }
    case "pgo": { const p = A.F.get(f["psel"] ?? ""), g = DW_GO[v as keyof typeof DW_GO], x = p && dwFloor(A, p.site); if (x && g && fltMay(role) && x.at.has(p.id)) x.P.move([x.at.get(p.id)!], g[1], g[2]); return true; }
    case "plan": if (say(M.plan(me.id, role, (f["rto"] ?? "").split(/[\s,;،、]+/), f["revery"] === "month" ? "month" : "week"))) f["rto"] = ""; return true;
    case "unplan": say(M.unplan(v, role)); return true;
    case "cprint": { const p = A.F.get(v); if (p) { const r = M.copy(me, 1, 1, v); say(r, r.ok && r.job.waits ? `dq_w_${r.job.waits}` : "st_sent"); } return true; }
    case "copen": { const p = M.opened(v); if (p) { A.tab = "file"; f["fat"] = p.id; W.open = ""; W.said = { ok: true, text: "dq_changed" }; } return true; }
    default: return false;
  }
}
