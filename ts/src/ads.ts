/** Ads on screens (ADS UPDATE, master blueprint 79; section 4 row 79.10): the device-side rules of services/ads.py (checked against
 *  contract/vectors/ads.v1.json) and the one shared ad slot every screen draws. The slot is drawn only after the screen is ready, from
 *  the device's cached bundle, never moves anything already on screen and leaves no gap and no message when there is no ad. It is
 *  always labelled, carries "Why am I seeing this?" and "Report this ad", has no animation, sound or pop-up, and lite mode hides it.
 *  Words live in web/pos (keys ad_*). */
import { ADS } from "./ads.generated.js";

export interface AdContext { screen?: string | null; audience?: string | null; workspace?: string | null; ad_free?: boolean; hosting?: boolean; lite?: boolean; country_on?: boolean; held?: { left: number; until: number } | null; at?: number }

/** The rule a screen asks before it draws an ad slot. Throws for a place that is not in the register (ads only where the allow-list says). */
export function mayShow(place: string, c: AdContext = {}): boolean {
  if (!(ADS.places as readonly string[]).includes(place)) throw new Error(`unknown ad place ${place}`);
  if ((c.screen && (ADS.never as readonly string[]).includes(c.screen)) || (c.audience && (ADS.never_audiences as readonly string[]).includes(c.audience))
      || (c.workspace && ((ADS.never_audiences as readonly string[]).includes(c.workspace) || c.workspace === "school"))) return false;
  if (c.held && (c.held.left <= 0 || (c.at ?? 0) > c.held.until)) return false;                 // without internet: only what is paid ahead, and not after its end time
  if (c.lite || c.ad_free || !c.country_on) return false;
  return (ADS.hosted_by_choice as readonly string[]).includes(place) ? Boolean(c.hosting) : true;
}

/** What a screen without internet may still show (core/ad_lent.py): the allowance it took while it was online. It counts by the hour, and tells each
 *  hour once when the line is back (services/ad_sales.py seen_offline). */
export class AdHold {
  left: number; readonly told: Record<number, number> = {}; private was = ""; private last = 0;
  constructor(n: number, readonly until: number) { this.left = n; }
  /** Drawn again within a minute, it is still the same showing. */
  private same(where: string, minute: number): boolean { return where === this.was && minute - this.last <= 1; }
  /** What mayShow() is asked with: the last showing may finish. */
  for(where: string, minute: number): { left: number; until: number } { return { left: this.same(where, minute) ? Math.max(1, this.left) : this.left, until: this.until }; }
  show(where: string, minute: number): void { if (!this.same(where, minute)) { if (this.left <= 0 || minute > this.until) return; this.left--; const h = Math.floor(minute / 60); this.told[h] = (this.told[h] ?? 0) + 1; this.was = where; } this.last = minute; }
}

/** An impression counts only when at least half the ad was on screen for at least a second. */
export const counts = (pct: number | null, ms: number | null): boolean => (pct ?? 0) >= ADS.min_visible_pct && (ms ?? 0) >= ADS.min_visible_ms;

/** art: the advert's photo, cover or cards as ts/src/admediaview.ts adMediaHtml drew it, only after a person approved it; a line (a receipt) never has one. */
export interface Ad { id: string; text: string; sample: boolean; art?: string; /** whole days that are left of an offer that counts down: 0 is its last day */ left?: number }
export interface AdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string }

/** The labelled ad slot, or "" (no gap) when there is none. The buttons carry data-act="ad:why:<id>" and "ad:report:<id>". */
export function slotHtml(place: string, ad: Ad | null, L: AdLook, kind: "card" | "line" = "card"): string {
  if (!ad) return "";
  const label = `<span class="ad-label">${L.esc(L.t("ad_sponsored"))}${ad.sample ? ` · ${L.esc(L.t("ad_sample"))}` : ""}</span>`;
  if (kind === "line") return `<p class="ad-line" data-ad="${L.esc(place)}">${label} ${L.esc(ad.text)}</p>`;
  return `<aside class="ad-slot" data-ad="${L.esc(place)}" aria-label="${L.esc(L.t("ad_sponsored"))}">${label}${ad.art ?? ""}<p class="ad-text">${L.esc(ad.text)}</p>${ad.left === undefined || ad.left < 0 ? "" : `<p class="ad-text"><strong>${L.esc(ad.left ? L.t("ad_left", { n: ad.left }) : L.t("ad_last"))}</strong></p>`}`
    + `<p class="ad-acts"><button type="button" class="linkbtn" data-act="ad:why:${L.esc(ad.id)}">${L.esc(L.t("ad_why"))}</button>`
    + `<button type="button" class="linkbtn" data-act="ad:report:${L.esc(ad.id)}">${L.esc(L.t("ad_report"))}</button></p></aside>`;
}

/** The answer under "Why am I seeing this?": contextual only, never who the person is. */
export const whyHtml = (L: AdLook): string => `<p class="ad-why" role="status">${L.esc(L.t("ad_why_text"))}</p>`;
