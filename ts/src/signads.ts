/** Adverts on screens many people look at (build section 13, blueprint 79.10): the customer display while no sale is open, LynkDScreen
 *  between the business's own content, and the stop board when the departures leave room. Whether an advert may show at all is only
 *  mayShow (catalog/ads.v1.json): the business joins each place itself and the country is open. This part only keeps time: one advert,
 *  for a short while, then the business's own content again, never more in an hour than the register allows, and the screen's own work
 *  always takes it back at once. It is chosen from the device's own copy; nothing about the people in front of the screen is used. */
import { counts, mayShow, slotHtml, whyHtml } from "./ads.js";
import type { Ad, AdContext, AdLook } from "./ads.js";
import { ADS } from "./ads.generated.js";

/** Placeholders, like the other seconds of shared screens. */
export const SA_SHOW_S = 12, SA_REST_S = 48;
export interface SaPort { now: () => number; /** The adverts on this device for this place. */ ads: () => readonly Ad[]; /** An advert was really seen: the device says it once; it never bills. */ seen: (ad: string, ms: number) => void }
export class SignAds {
  why = ""; reported: string[] = []; private at: number | null = null; private shown: { ad: Ad; from: number } | null = null; private hour: number[] = []; private n = 0;
  constructor(readonly place: string, private p: SaPort) {}
  /** The screen is needed for its own work, or adverts are off: the advert goes at once. */
  stop(): void { const s = this.shown; this.shown = null; this.why = ""; if (s) { const ms = this.p.now() - s.from; if (counts(100, ms)) this.p.seen(s.ad.id, ms); } }
  /** The advert to show now, or null. free: nothing of the screen's own needs the place. */
  current(c: AdContext, free: boolean): Ad | null {
    const now = this.p.now(); if (!free || !mayShow(this.place, c)) { this.stop(); this.at = null; return null; }
    if (this.shown) { if (now - this.shown.from < SA_SHOW_S * 1000 || this.why) return this.shown.ad; this.stop(); this.at = now; return null; }
    this.at ??= now; if (now - this.at < SA_REST_S * 1000) return null;
    this.hour = this.hour.filter((x) => now - x < 3_600_000); const l = this.p.ads().filter((x) => !this.reported.includes(x.id)); if (!l.length || this.hour.length >= ADS.per_device_per_hour) return null;
    const ad = l[this.n++ % l.length]!; this.hour.push(now); this.shown = { ad, from: now }; return ad;
  }
  /** The review panel shows one at once. */
  show(): void { const ad = this.p.ads().find((x) => !this.reported.includes(x.id)); if (ad) this.shown = { ad, from: this.p.now() }; }
  act(a: string): boolean {
    if (!a.startsWith("ad:")) return false; const [, what = "", ...id] = a.split(":"), s = this.shown; if (!s || s.ad.id !== id.join(":")) return true;
    if (what === "why") this.why = this.why ? "" : s.ad.id; else if (what === "report") { this.reported.push(s.ad.id); this.stop(); this.at = this.p.now(); } return true;
  }
  html(ad: Ad | null, L: AdLook): string { return ad ? `<div class="sa">${slotHtml(this.place, ad, L)}${this.why ? whyHtml(L) : ""}</div>` : ""; }
}
