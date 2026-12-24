/**
 * The shared hardware part (DRIVER UPDATE D12, D13, D18; blueprint 95): what each piece of hardware on a device is doing, and the
 * tester's Hardware control that plugs, unplugs, empties or breaks each one so the stand-in can be seen taking over. Every emulator
 * gets it through the device kit (ts/src/emkit.ts); its rules come only from catalog/drivers.v1.json through ts/src/drivers.ts.
 * A piece of hardware never stops the work: when it is down, its stand-in takes over, or the work goes on by hand.
 */
import { DRIVERS } from "./drivers.generated.js";
import { checkIntake, fixSteps, ladderWalk, paperForm, roleKind, conditionsFor, roleStatus, type IntakeReport, type RoleStatus } from "./drivers.js";
import { noticeHtml } from "./errorbox.js";
import { hardwareNoneHtml } from "./devicenote.js";

type T = (k: string, v?: Record<string, string | number>) => string;
const hwEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** Every condition a tester can give a piece of hardware, in the register's order. */
export const HW_CONDITIONS: string[] = Object.keys(DRIVERS.conditions);

/** A file, photo or paper form being sent instead of a piece of hardware (D19 to D21): the sample chosen, its check report and its state. */
export interface HwIntake { role: string; kind: string; came_in: "file" | "paper"; sample: string | null; report: IntakeReport | null; state: "" | "queued" | "sent" | "accepted" | "failed" }
/** The labelled samples an emulator offers in place of a real file (owner rule: a scan or file button always leads somewhere). They go
 *  through the real check of ts/src/drivers.ts. */
const SAMPLE_BYTES: Record<string, number[]> = {
  csv: [...new TextEncoder().encode("at,seq,qty\n1,1,2\n")], png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0],
  mp4: [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], program: [0x4d, 0x5a, 0x90, 0x00, 0x03],
};

/** Fix this for one piece (D25, D30, D76): the steps ticked, whether it was checked again and still fails, and the report to LynkSupport. */
export interface HwFix { role: string; condition: string; tried: string[]; still: boolean; report: "" | "shown" | "queued" | "sent" }

/** The hardware of one device and the condition of each piece (all connected to begin with). */
export class HwSim {
  intake: HwIntake | null = null;
  fix: HwFix | null = null;
  cond: Record<string, string> = {};
  constructor(public roles: string[]) { for (const r of roles) this.cond[r] = "connected"; }
  set(role: string, condition: string): boolean {
    if (!this.roles.includes(role) || !conditionsFor(DRIVERS, role).includes(condition)) return false;
    this.cond[role] = condition; return true;
  }
  status(role: string): RoleStatus { return roleStatus(DRIVERS, role, this.cond[role] ?? "connected"); }
  /** The pieces that are not simply connected and fine: they get a line on the device. */
  problems(): RoleStatus[] { return this.roles.map((r) => this.status(r)).filter((s) => s.state !== "connected" || s.warning); }
  /** True when a role's work goes to its stand-in or by hand right now. */
  down(role: string): boolean { return this.status(role).next !== null; }
  /** What may be sent instead of this piece at the ladder's last step: a file and or a paper form (D19, D21). */
  instead(role: string): { file: string | null; paper: string | null } {
    const s = ladderWalk(DRIVERS, role, { stand_in: false, by_hand: false });
    return { file: s.file ?? null, paper: s.paper ?? null };
  }
  /** Opens the intake for a piece (D19, D21); nothing opens for a piece that has no file or paper way in. */
  open(role: string, cameIn: "file" | "paper"): boolean {
    const w = this.instead(role);
    if (!this.roles.includes(role) || !(cameIn === "file" ? w.file : w.paper)) return false;
    this.intake = { role, kind: roleKind(DRIVERS, role) ?? role, came_in: cameIn, sample: null, report: null, state: "" };
    return true;
  }
  /** A sample through the real check: "good" is the right kind of file for this piece, "program" shows a refused file. */
  sample(which: "good" | "program"): void {
    const i = this.intake; if (!i) return;
    const types = i.came_in === "paper" ? (DRIVERS.files?.photo_types ?? []) : (DRIVERS.files?.types[this.instead(i.role).file ?? ""] ?? []);
    const kind = which === "program" ? "program" : (["csv", "png", "mp4"].find((x) => types.includes(x)) ?? "png");
    i.sample = which; i.state = "";
    i.report = checkIntake(DRIVERS, i.kind, i.came_in, new Uint8Array(SAMPLE_BYTES[kind] ?? []), [{ at: 1, seq: 1, device: "sample", qty: 2 }, { at: 2, seq: 2, device: "sample", qty: 5 }]);
  }
  /** Send: refused with errors; offline it waits sealed (queued); online it is sent, and accepted unless a second person must check it. */
  send(online: boolean): void {
    const i = this.intake; if (!i?.report) return;
    i.state = i.report.errors.length ? "failed" : !online ? "queued" : i.report.needs_second ? "sent" : "accepted";
  }
  close(): void { this.intake = null; this.fix = null; }
  /** Fix this: opens the steps for a piece that has a warning. */
  openFix(role: string): boolean {
    const c = this.cond[role] ?? "connected";
    if (!this.roles.includes(role) || !fixSteps(DRIVERS, role, c).length) return false;
    this.intake = null; this.fix = { role, condition: c, tried: [], still: false, report: "" }; return true;
  }
  /** A step ticked or unticked by the person who did it. */
  tick(step: string): void {
    const f = this.fix; if (!f || f.report === "queued" || f.report === "sent") return;
    f.tried = fixSteps(DRIVERS, f.role, f.condition).filter((s) => (s === step) !== f.tried.includes(s));
  }
  /** Check again: reads the piece itself. Working again closes the sheet; nothing is ever called fixed on a tick alone. */
  recheck(): boolean {
    const f = this.fix; if (!f) return false;
    const c = this.cond[f.role] ?? "connected";
    if (!fixSteps(DRIVERS, f.role, c).length) { this.fix = null; return true; }
    if (c !== f.condition) this.fix = { role: f.role, condition: c, tried: [], still: true, report: "" }; else f.still = true;
    return false;
  }
  /** Report a problem: first the facts are shown in full, then the person sends them; offline they wait on the device. */
  report(online: boolean): void {
    const f = this.fix; if (!f) return;
    if (f.report === "") f.report = "shown"; else if (f.report === "shown") f.report = online ? "sent" : "queued";
  }
}

/** The sheet for sending a file, photo or paper form instead (D19 to D21): what to send, labelled samples, the check report with its fix,
 *  the second person's check for money and stock, and the state in the five user words. Nothing when no intake is open. */
export function intakeSheetHtml(t: T, sim: HwSim): string {
  const i = sim.intake; if (!i) return "";
  const w = sim.instead(i.role), form = i.came_in === "paper" ? (w.paper ?? paperForm(DRIVERS, i.kind)) : null;
  const what = i.came_in === "paper" ? t("emk_fi_paper_ready", { form: t(`emk_fi_form_${form ?? ""}`) }) : t(`emk_fi_what_${w.file ?? ""}`);
  const r = i.report;
  const report = !r ? "" : r.errors.length
    ? noticeHtml(t, { level: "error", text: t(r.errors.some((e) => e.code === "type_refused") ? "emk_fi_refused" : r.errors.some((e) => e.code === "type_not_allowed") ? "emk_fi_wrong_type" : "emk_fi_rows_wrong"), how: t("emk_fi_fix") })
    : noticeHtml(t, { level: "success", text: t("emk_fi_rows_ok", { n: String(r.accepted) }), ...(r.needs_second ? { how: t("emk_fi_second") } : {}) });
  const chip = i.state ? `<p class="emk-note" role="status"><span class="chip st-${i.state}">${hwEsc(t(`st_${i.state}`))}</span></p>` : "";
  return `<div class="emk-sheet" role="dialog" aria-label="${hwEsc(t(i.came_in === "paper" ? "emk_fi_paper" : "emk_fi_send"))}"><h2>${hwEsc(t(i.came_in === "paper" ? "emk_fi_paper" : "emk_fi_send"))}</h2>
    <p>${hwEsc(what)}</p><div class="emk-choices"><button type="button" class="emk-choice" data-act="emk:fisample:good" aria-pressed="${i.sample === "good"}"><strong>${hwEsc(t(i.came_in === "paper" ? "emk_fi_sample_photo" : "emk_fi_sample_file"))}</strong></button>
    <button type="button" class="emk-choice" data-act="emk:fisample:program" aria-pressed="${i.sample === "program"}"><strong>${hwEsc(t("emk_fi_sample_program"))}</strong></button></div>
    ${report}${chip}<div class="emk-tabs"><button type="button" class="emk-btn primary" data-act="emk:fisend" ${r && !i.state ? "" : "disabled"} data-why="${hwEsc(t("emk_fi_pick_first"))}">${hwEsc(t("emk_fi_send_now"))}</button>
    <button type="button" class="emk-btn" data-act="emk:ficlose">${hwEsc(t("emk_close"))}</button></div></div>`;
}

/** The Fix this sheet (D30, D76): the steps to tick, Check again, and Report a problem with every fact shown before it is sent (D25). */
export function fixSheetHtml(t: T, sim: HwSim, device: string): string {
  const f = sim.fix; if (!f) return "";
  const done = f.report === "queued" || f.report === "sent", title = t(f.report ? "emk_fx_report" : "emk_fx_title"), step = (s: string): string => hwEsc(t(`emk_fx_s_${s}`));
  const piece = `<p><strong>${hwEsc(t(`emk_hw_${f.role}`))}:</strong> ${hwEsc(t(`emk_hwc_${f.condition}`))}.</p>`;
  const body = !f.report
    ? `${piece}<ol class="emk-steps">${fixSteps(DRIVERS, f.role, f.condition).map((s) => `<li><button type="button" class="emk-choice" data-act="emk:fxtick:${s}" aria-pressed="${f.tried.includes(s)}">${step(s)}</button></li>`).join("")}</ol>
      ${f.still ? noticeHtml(t, { level: "warning", text: t("emk_fx_still"), fix: { act: "emk:fxreport", label: t("emk_fx_report") } }) : ""}`
    : `${piece}<p class="emk-note">LynkDriver ${hwEsc(DRIVERS.pack.version)} · ${hwEsc(t(`emk_em_${device.replace(".", "_")}`))}</p>${f.tried.length ? `<p class="emk-note">${hwEsc(t("emk_fx_tried"))}</p><ul class="emk-steps">${f.tried.map((s) => `<li>${step(s)}</li>`).join("")}</ul>` : ""}
      <p>${hwEsc(t(done ? "emk_fx_person" : "emk_fx_facts"))}</p>${done ? `<p role="status"><span class="chip st-${f.report}">${hwEsc(t(`st_${f.report}`))}</span></p>` : ""}`;
  const go = done ? "" : f.report ? ["emk:fxreport", "emk_fx_send"] : ["emk:fxcheck", "emk_fx_check"];
  return `<div class="emk-sheet" role="dialog" aria-label="${hwEsc(title)}"><h2>${hwEsc(title)}</h2>${body}<div class="emk-tabs">${go ? `<button type="button" class="emk-btn primary" data-act="${go[0]}">${hwEsc(t(go[1] ?? ""))}</button>` : ""}
    <button type="button" class="emk-btn" data-act="emk:ficlose">${hwEsc(t("emk_close"))}</button></div></div>`;
}

/** The tester's Hardware control in the panel, or the plain line when the device uses no extra hardware. */
export function hardwarePanelHtml(t: T, sim: HwSim): string {
  if (!sim.roles.length) return hardwareNoneHtml(t);
  return `<div class="ctl-extra" data-ctl="hardware" role="group" aria-label="${hwEsc(t("emk_hw_panel"))}"><p class="plabel">${hwEsc(t("emk_hw_panel"))}</p>${sim.roles.map((r) =>
    `<label><span>${hwEsc(t(`emk_hw_${r}`))}</span> <select data-kit="hw:${r}">${conditionsFor(DRIVERS, r).map((c) =>
      `<option value="${c}"${sim.cond[r] === c ? " selected" : ""}>${hwEsc(t(`emk_hwc_${c}`))}</option>`).join("")}</select></label>`).join("")}</div>`;
}

/** The line on the device's own screen for each piece that is not fine: what happened and what is used instead. Nothing when all is fine. */
export function hardwareLineHtml(t: T, sim: HwSim, signedIn = true, staff = true): string {
  const p = sim.problems();
  if (!p.length) return "";
  return `<div class="hwd-line" role="status">${p.map((s) => {
    const instead = s.stand_in ? ` ${hwEsc(t("emk_hw_using").replace("{x}", t(`emk_hws_${s.stand_in}`)))}` : s.next === "by_hand" ? ` ${hwEsc(t("emk_hw_by_hand"))}` : "";
    const w = s.next && signedIn ? sim.instead(s.role) : { file: null, paper: null };   // the ladder's last step (D19, D21): only after a staff PIN
    const acts = (signedIn && staff && fixSteps(DRIVERS, s.role, sim.cond[s.role] ?? "").length ? `<button type="button" class="emk-btn" data-act="emk:fix:${s.role}">${hwEsc(t("emk_fx_title"))}</button>` : "")
      + (w.file ? `<button type="button" class="emk-btn" data-act="emk:intake:${s.role}">${hwEsc(t("emk_fi_send"))}</button>` : "")
      + (w.paper ? `<button type="button" class="emk-btn" data-act="emk:paper:${s.role}">${hwEsc(t("emk_fi_paper"))}</button>` : "");
    return `<p><strong>${hwEsc(t(`emk_hw_${s.role}`))}:</strong> ${hwEsc(t(`emk_hwc_${sim.cond[s.role]}`))}.${instead}</p>${acts ? `<p class="hwd-acts">${acts}</p>` : ""}`;
  }).join("")}</div>`;
}
