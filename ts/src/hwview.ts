/** The Hardware page (DRIVER UPDATE D26 and D27, blueprint 95): every device by place with its state, its warnings and how to fix them, the
 *  morning line, Find my devices, moving, replacing and blocking. Drawn only here (words dv_ in web/hardware, styles web/shell/hardware.css)
 *  on ts/src/hwlive.ts; a screen never draws its own. */
import { HARDWARE_REG } from "./hwrules.generated.js";
import { hwMayAllowAgain, hwMayChange } from "./hwrules.js";
import type { HwDevice, HwDone, LiveHardware } from "./hwlive.js";
import { noticeHtml } from "./errorbox.js";

type DvT = (k: string, v?: Record<string, string | number>) => string;
export interface DvLook { t: DvT; icon: (id: string) => string; when: (at: number) => string; role: string; primary: string; secondary: string; n: (x: number) => string }
export interface DvState { finding: boolean; adding: string; open: string; mode: "" | "move" | "replace" | "remove"; tested: string }
export const dvState = (): DvState => ({ finding: false, adding: "", open: "", mode: "", tested: "" });
export const dvEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c] as string));
/** The word for a kind that fills no role of its own is its first role's word: people see "Receipt printer", never an id. */
const dvName = (t: DvT, role: string): string => t(`emk_hw_${role}`);
const DV_BY: Record<string, string> = { usb: "USB", bluetooth: "Bluetooth", network: "dv_network" };

export function hardwarePageHtml(H: LiveHardware, PV: DvState, L: DvLook): string {
  const t = L.t, may = hwMayChange(L.role), m = H.morning(), by = (b: string): string => { const w = DV_BY[b] ?? "dv_network"; return w.startsWith("dv_") ? t(w) : w; };
  const btn = (act: string, word: string, main = false): string => `<button type="button" class="${main ? L.primary : L.secondary}" data-act="dv:${dvEsc(act)}">${dvEsc(t(word))}</button>`;
  const places = (act: string): string => `<p class="dv-ask" id="dvWhere">${dvEsc(t("dv_where"))}</p><div class="dv-row" role="group" aria-labelledby="dvWhere">${HARDWARE_REG.places.map((p) => btn(`${act}:${p}`, `dv_p_${p}`)).join("")}</div>`;
  const line = `<p class="dv-morning${m.ready ? "" : " dv-fix"}" role="status">${L.icon(m.ready ? "ui-check" : "ui-warning")}<span>${dvEsc(!H.devices.length ? t("dv_empty") : m.ready ? t("dv_ready") : t("dv_fix_n", { n: L.n(m.fix.length) }))}</span></p>`;
  const found = !PV.finding ? "" : ((l) => `<section class="dv-found" aria-labelledby="dvFound"><h3 id="dvFound">${dvEsc(t("dv_found"))}</h3>${l.length ? `<ul>${l.map((f) => `<li><div class="dv-head"><strong>${dvEsc(dvName(t, H.roleFor(f)))}</strong><span>${dvEsc(by(f.by))}</span></div>${PV.adding === f.serial ? places(`add:${f.serial}`) : `<div class="dv-row">${btn(`pick:${f.serial}`, "dv_add")}</div>`}</li>`).join("")}</ul>` : `<p>${dvEsc(t("dv_none_found"))}</p>`}</section>`)(H.find());
  const card = (d: HwDevice): string => {
    const w = H.warnings(d), open = PV.open === d.serial, plain = H.can(d).plain;
    const notes = (d.broken ? [noticeHtml(t, { level: "error", text: t("dv_test_fail"), how: t("dv_f_quiet") })] : []).concat(w.map((x) => noticeHtml(t, { level: "warning", text: t(x === "battery_low" ? "emk_hwc_battery_low" : `dv_w_${x}`), how: t(`dv_f_${x}`) }))).join("");
    const same = H.find().filter((f) => f.kind === d.kind);
    const ask = !open ? "" : PV.mode === "move" ? places(`moveto:${d.serial}`) : PV.mode === "replace" ? `<p>${dvEsc(t("dv_replace_note"))}</p>${same.length ? `<div class="dv-row">${same.map((f) => `<button type="button" class="${L.secondary}" data-act="dv:swap:${dvEsc(d.serial)}:${dvEsc(f.serial)}">${dvEsc(`${dvName(t, H.roleFor(f))} · ${by(f.by)}`)}</button>`).join("")}</div>` : `<p>${dvEsc(t("dv_none_found"))}</p>`}`
      : PV.mode === "remove" ? `<p>${dvEsc(t("dv_lost_note"))}</p><div class="dv-row">${btn(`drop:${d.serial}:removed`, "dv_remove")}${btn(`drop:${d.serial}:lost`, "dv_lost")}</div>` : "";
    const log = open ? `<h4>${dvEsc(t("dv_history"))}</h4><ol class="dv-log" data-order="fixed" data-why="time_size">${d.history.slice(-5).reverse().map((h) => `<li><span>${dvEsc(t(`dv_h_${h.what}`))}</span><span>${dvEsc(L.when(h.at))}</span></li>`).join("")}</ol>` : "";
    return `<li class="dv-card"><div class="dv-head"><strong>${dvEsc(dvName(t, d.role))}</strong><span>${dvEsc(t(d.broken ? "emk_hwc_broken" : "emk_hwc_connected"))}</span></div><p class="dv-sub">${dvEsc(by(d.by))} · ${dvEsc(t("dv_seen", { when: L.when(d.last_seen) }))}</p>${plain ? `<p class="dv-sub">${dvEsc(t("dv_plain"))}</p>` : ""}${notes}${PV.tested === d.serial && !d.broken ? `<p class="dv-ok" role="status">${L.icon("ui-check")}<span>${dvEsc(t("dv_test_ok"))}</span></p>` : ""}
      <div class="dv-row">${btn(`test:${d.serial}`, "dv_test")}${may ? `${btn(`mode:${d.serial}:move`, "dv_move")}${btn(`mode:${d.serial}:replace`, "dv_replace")}${btn(`mode:${d.serial}:remove`, "dv_remove")}` : ""}</div>${ask}${log}</li>`;
  };
  const groups = H.byPlace().map((g) => `<section class="dv-place"><h3>${dvEsc(t(`dv_p_${g.place}`))}</h3><ul class="dv-list">${g.devices.map(card).join("")}</ul></section>`).join("");
  const blocked = !H.blocked.length ? "" : `<section class="dv-place"><h3>${dvEsc(t("dv_lost_list"))}</h3><ul class="dv-list">${H.blocked.map((b) => `<li class="dv-card"><div class="dv-head"><strong>${dvEsc(dvName(t, H.roleFor({ serial: b.serial, kind: b.kind, by: "", model: b.model, settings: null })))}</strong><span>${dvEsc(L.when(b.at))}</span></div><p>${dvEsc(t("dv_lost_note"))}</p>${hwMayAllowAgain(L.role) ? `<div class="dv-row">${btn(`allow:${b.serial}`, "dv_allow")}</div>` : ""}</li>`).join("")}</ul></section>`;
  return `<div class="dv-page">${H.bus.practice ? `<p class="dv-practice">${dvEsc(t("dv_sample"))}</p>` : ""}${line}${may ? `<div class="dv-row">${btn("find", "dv_find", true)}</div>` : `<p class="dv-sub">${dvEsc(t("dv_only"))}</p>`}${found}${groups}${blocked}</div>`;
}
/** Every act of the page. True when something changed and the screen is drawn again. */
export function hardwareAct(H: LiveHardware, PV: DvState, act: string, role: string): boolean {
  const [p, k, a = "", b = ""] = act.split(":"); if (p !== "dv") return false;
  const done = (r: HwDone): void => { if (r.ok) { PV.mode = ""; PV.adding = ""; PV.open = ""; } };
  PV.tested = "";
  if (k === "find") { PV.finding = !PV.finding; PV.adding = ""; }
  else if (k === "pick") PV.adding = a;
  else if (k === "add") { done(H.add(a, b, role)); if (!H.find().length) PV.finding = false; }
  else if (k === "test") { PV.open = a; PV.mode = ""; H.test(a, role); PV.tested = a; }
  else if (k === "mode") { const same = PV.open === a && PV.mode === b; PV.open = same ? "" : a; PV.mode = same ? "" : b as DvState["mode"]; }
  else if (k === "moveto") done(H.move(a, b, role));
  else if (k === "swap") done(H.replace(a, b, role));
  else if (k === "drop") done(H.remove(a, b === "lost" ? "lost" : "removed", role));
  else if (k === "allow") H.allowAgain(a, role);
  return true;
}
