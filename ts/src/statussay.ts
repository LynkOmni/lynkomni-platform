/** The words of the service line (ts/src/statusline.ts), made where the status is known: in the cloud, once for each language, so a device only
 *  shows them. From LynkStatus's own answer for one person's services and country (ts/src/statuslive.ts line). Words: web/statusline. */
import { STATUS } from "./status.generated.js";
import { LiveStatus, stWorst } from "./statuslive.js";
import type { StKind, StLine } from "./statuslive.js";
import { setStatusLine } from "./statusline.js";
import type { SlSaid } from "./statusline.js";

type SsT = (k: string, v?: Record<string, string | number>) => string;
const ssKind = (k: StKind | null, t: SsT): string => (k ? t(`stu_k_${k}`) : "");
/** One line, the worst first; the services with the same problem are told once; what still works is only what works for all of them. */
export function statusSay(lines: readonly StLine[], t: SsT): SlSaid | null {
  if (!lines.length) return null; const worst = lines.reduce((w, l) => stWorst(w, l.state), "normal" as StLine["state"]); if (worst === "normal") return null;
  const by = [...lines].sort((a, b) => STATUS.rank[b.state] - STATUS.rank[a.state]), said = [...new Set(by.map((l) => ssKind(l.kind, t)).filter(Boolean))], works = by[0]!.works.filter((w) => by.every((l) => l.works.includes(w)));
  return { level: worst, state: t(`stu_s_${worst}`), head: said[0] ?? "", more: said.slice(1), works: t("stu_works"), list: works.map((w) => t(`stu_w_${w}`)), address: "status.lynkomni.com" };
}
/** The same for a basic phone: one short sentence, with cash because it always works. */
export const statusShort = (x: SlSaid | null): string => (x ? x.head || x.state : "");

/** For the review panel only: a problem of each kind, made by the engine's own steps. */
export const SS_SAMPLES = ["", "planned_work", "slow", "partly_down", "down"] as const;
export type SsSample = (typeof SS_SAMPLES)[number];
export function ssSample(k: SsSample, services: readonly string[], country: string): StLine[] {
  if (!k) return []; const S = new LiveStatus({ rui: "status_lead", yan: "engineer_on_call" }, 0), at = 5000, list = [...services];
  if (k === "planned_work") return list.map((service) => ({ service, state: k, kind: null, works: ["offline", "cash"] }));
  const kind: StKind = k === "slow" ? "messages_late" : k === "partly_down" ? "payments_waiting" : "sign_in", r = S.suggest("yan", { kind, state: k, services: list, countries: [], partner: "", at: at - 20 });
  S.confirm("yan", r.id ?? "", at - 10); return S.line(services, country, at);
}
export const ssPanelHtml = (t: SsT, now: SsSample): string => `<label class="center"><span>${t("stu_heading")}</span> <select data-ctl="svc" data-order="fixed" data-why="safety">${SS_SAMPLES.map((k) => `<option value="${k}"${k === now ? " selected" : ""}>${t(`stu_s_${k || "normal"}`)}</option>`).join("")}</select></label>`;

/** The review panel's choice on a page that shows the line: call refresh() at the start of every draw. In real use the cloud sends the words. */
export class StatusDemo {
  private k: SsSample = ""; private wired = false;
  constructor(private readonly o: { panel: string; t: SsT; services: readonly string[]; country: () => string; redraw: () => void }) {}
  said(): SlSaid | null { return statusSay(ssSample(this.k, this.o.services, this.o.country()), this.o.t); }
  refresh(): void {
    setStatusLine(this.said()); const panel = document.querySelector(this.o.panel); if (!panel) return;
    const box = ssPanelHtml(this.o.t, this.k), had = panel.querySelector<HTMLElement>("[data-ss]"); if (had?.dataset["ss"] !== box) { had?.remove(); panel.insertAdjacentHTML("beforeend", `<div data-ss="">${box}</div>`); panel.querySelector<HTMLElement>("[data-ss]")!.dataset["ss"] = box; }
    if (!this.wired) { this.wired = true; document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset?.["ctl"] !== "svc") return; this.k = (SS_SAMPLES as readonly string[]).includes(el.value) ? el.value as SsSample : ""; this.o.redraw(); }); }
  }
}
