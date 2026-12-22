/** LynkQueue's journeys report (leader gap journey_analytics, section 6; queue.ts journeys): how people move through the sections,
 *  this place and, when it is one of several, the others side by side. Kept apart from ts/src/queuedesk.ts so its words
 *  (ppl_qu_j_*, ppl_qu_journeys*) travel only with the Business app devices that show reports, handed in as QuLook journeys. */
import { JOURNEY_MIN_GROUP } from "./queue.js";
import type { JourneyStep, JourneyRow } from "./queue.js";
import type { QueueDesk, QuLook } from "./queuedesk.js";
import { planPreviewHtml } from "./placeholder.js";
import { esc } from "./shell.js";

/** SANDBOX: a second branch's tickets for the "across places" comparison when the place is one of several (labelled Sample). */
const QU_SAMPLE_BRANCH: { steps: JourneyStep[] }[] = [
  ...Array.from({ length: 9 }, (_, i) => ({ steps: [{ section: "SRV", at: 600 + 7 * i, called: 611 + 7 * i, done: 617 + 7 * i, outcome: "served" }] })),
  ...Array.from({ length: 6 }, (_, i) => ({ steps: [{ section: "SRV", at: 640 + 5 * i, called: 655 + 5 * i, done: 660 + 5 * i, outcome: "sent" }, { section: "PAY", at: 660 + 5 * i, called: 668 + 5 * i, done: 671 + 5 * i, outcome: "served" }] })),
  ...Array.from({ length: 5 }, (_, i) => ({ steps: [{ section: "PAY", at: 700 + 3 * i, called: null, done: 725 + 3 * i, outcome: "left" }] })),
];
/** Journeys: how people move through the sections (paths of 5 or more, the usual whole visit, the slowest step, where people
 *  left), this place and, when it is one of several, the others side by side. Paid plans only (reports beyond the daily summary). */
export function quJourneysHtml(d: QueueDesk, L: QuLook): string {
  const t = L.t;
  if (d.plan.reports === "daily_summary") return planPreviewHtml(t, "ppl_qu_plan_journeys", "ppl_qu_what_journeys");
  const many = d.setup === "many_places", rows = d.journeyRows(many ? [{ place: "sample", tickets: QU_SAMPLE_BRANCH }] : []);
  const name = (r: JourneyRow): string => (r.place === d.placeId ? L.place : t("ppl_qu_j_sample_branch"));
  const one = (r: JourneyRow): string => {
    const head = `${esc(t("ppl_qu_r_tickets", { n: r.tickets }))} · ${esc(t("ppl_qu_r_served", { n: r.served }))} · ${esc(t("ppl_qu_r_left", { n: r.left }))} · ${esc(t("ppl_qu_r_missed", { n: r.missed }))}`;
    const usual = [r.journey_minutes !== null ? t("ppl_qu_j_visit", { m: r.journey_minutes }) : "", r.wait_minutes !== null ? t("ppl_qu_r_wait", { m: r.wait_minutes }) : "", r.serve_minutes !== null ? t("ppl_qu_j_serve", { m: r.serve_minutes }) : ""].filter(Boolean).map(esc).join(" · ");
    const paths = r.paths.map((p) => `<li><p><span dir="ltr">${esc(p.path.split(">").join(" → "))}</span></p><p class="sub">${esc(t("ppl_qu_j_path", { n: p.tickets, m: p.journey_minutes ?? 0, section: p.slowest ?? "" }))}</p></li>`).join("");
    const left = r.left_from.map(([sec, n]) => `<p class="sub">${esc(t("ppl_qu_j_left_from", { n, section: sec }))}</p>`).join("");
    return `<h4>${esc(name(r))}${r.place === d.placeId ? "" : ` ${`<span class="tag">${esc(t("bd_sample"))}</span>`}`}</h4><p>${head}</p>${usual ? `<p class="sub">${usual}</p>` : ""}${paths ? `<ul class="list">${paths}</ul>` : ""}${left}${r.hidden ? `<p class="sub">${esc(t("ppl_qu_j_hidden", { n: r.hidden }))}</p>` : ""}`;
  };
  return `${rows.map(one).join("")}<p class="sub">${esc(t("ppl_qu_journeys_note", { n: JOURNEY_MIN_GROUP }))}</p>`;
}
