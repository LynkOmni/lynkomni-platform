/** Emails and texts beside ads, only to a business's own people who said yes (LynkAds; build section 12): the TypeScript twin of core/ad_letters.py, on
 *  contract/vectors/ad-letters.v1.json. One offer at most twice, at most three messages in seven days, never at night, never after a no. Working values. */
export const AD_LETTERS = { offer: 2, week: 3, gap: 3, email: 2_000, text: 160 } as const;
export type AdLetterWhy = "" | "often" | "soon" | "week";

export class AdPost {
  private days = new Map<string, number[]>(); private times = new Map<string, [number, number]>();
  private at(offer: string, who: string): string { return JSON.stringify([offer, who]); }
  why(offer: string, who: string, day: number): AdLetterWhy {
    const [n, last] = this.times.get(this.at(offer, who)) ?? [0, 0]; if (n >= AD_LETTERS.offer) return "often"; if (n && day - last < AD_LETTERS.gap) return "soon";
    return (this.days.get(who) ?? []).filter((d) => day - d < 7).length >= AD_LETTERS.week ? "week" : "";
  }
  /** Returns what was before, for back(). */
  got(offer: string, who: string, day: number): [number, number] { const k = this.at(offer, who), was = this.times.get(k) ?? [0, 0]; this.times.set(k, [was[0] + 1, day]); this.days.set(who, [day, ...(this.days.get(who) ?? [])].slice(0, 3)); return was; }
  back(offer: string, who: string, was: [number, number]): void { const k = this.at(offer, who); this.days.set(who, (this.days.get(who) ?? []).slice(1)); if (was[0]) this.times.set(k, was); else this.times.delete(k); }
}
export function adLetterWay(yes: readonly string[], textsLeft: boolean): "" | "email" | "text" { return yes.includes("email") ? "email" : yes.includes("text") && textsLeft ? "text" : ""; }
