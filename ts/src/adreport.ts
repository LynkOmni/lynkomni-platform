/** Report this ad (blueprint 79.10): the one report form (ts/src/reportform.ts) with the ad attached, so every report carries what is wrong. An ad
 *  goes to LynkAds' own desk (core/ad_desk.py: reports only pause, a person decides) with the reason that desk knows; danger to a person goes to
 *  LynkSafety as well. The mapping is catalog/safety.v1.json ad_reasons. */
import { SAFETY_RULES } from "./safety.generated.js";
import { saUrgent } from "./safetylive.js";
import { ReportHost } from "./reportform.js";
import type { SfLook } from "./reportform.js";
import type { SaReason } from "./safetylive.js";

export const adReason = (r: SaReason): (typeof SAFETY_RULES.ad_reasons)[SaReason] => SAFETY_RULES.ad_reasons[r];
export class AdReport {
  private readonly host: ReportHost;
  constructor(o: { look: () => SfLook; online: () => boolean; redraw: () => void; mint: () => string; lang: () => string; log: (type: string, payload: Record<string, unknown>) => void }) {
    this.lang = o.lang;
    this.host = new ReportHost({ look: o.look, account: () => "", online: o.online, redraw: o.redraw, mint: o.mint, sent: (r) => { o.log("ad.reported", { campaign_id: r.target.ref, reason: adReason(r.reason) }); if (saUrgent(r.reason)) o.log("SafetyReportFiled", { report_id: r.id, reason: r.reason }); } });
  }
  private readonly lang: () => string;
  /** Under the ad, only while it is open. */
  html(): string { return this.host.html(); }
  close(): void { this.host.close(); }
  /** One press; true when it was this part's. text: the ad's own words, to say what is reported. */
  act(a: string, text: string): boolean { if (a.startsWith("ad:report:")) { this.host.start({ kind: "advert", ref: a.slice(10), label: text, owner: "", lang: this.lang() }); return true; } return this.host.act(a); }
}
