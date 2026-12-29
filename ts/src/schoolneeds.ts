/** Which pages a school's menu shows (build section 9B; blueprint 80.1; rules in catalog/school.v1.json menu): the school says what kind
 *  it is and sees what such a school needs. Nothing is deleted and no page is ever closed; prices, limits and rules never change by kind. */
import { SCHOOL } from "./school.generated.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SNE = SCHOOL.menu, SNE_NEED: Readonly<Record<string, readonly string[]>> = SNE.needed_by, SNE_KINDS: Readonly<Record<string, readonly string[]>> = SCHOOL.kinds;
export const sneGroup = (kind: string): string | null => Object.keys(SNE_KINDS).find((g) => SNE_KINDS[g]!.includes(kind)) ?? null;
/** Would a school of these kinds need this page? */
export const sneNeeds = (page: string, kinds: readonly string[]): boolean => (SNE.always as readonly string[]).includes(page) || !kinds.length || kinds.some((k) => SNE_NEED[page]?.some((x) => x === k || x === sneGroup(k)) ?? true);

export class LiveSchoolNeeds {
  kinds: string[] = []; /** Pages put in or taken out by hand. */ hand: Record<string, boolean> = {};
  constructor(private school: LiveSchool) {}
  private may(by: string): boolean { return this.school.can(by, SNE.change); }
  addKind(by: string, kind: string): ScRes { if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (!sneGroup(kind)) return { ok: false, why: "kind" }; if (!this.kinds.includes(kind)) this.kinds.push(kind); return { ok: true }; }
  dropKind(by: string, kind: string): ScRes { if (!this.may(by)) return { ok: false, why: "not_allowed" }; this.kinds = this.kinds.filter((k) => k !== kind); return { ok: true }; }
  /** Into or out of the menu by hand; what is always there stays. */
  put(by: string, page: string, on: boolean): ScRes {
    if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (!SNE_NEED[page]) return { ok: false, why: "state" };
    if (on === sneNeeds(page, this.kinds)) delete this.hand[page]; else this.hand[page] = on; return { ok: true };
  }
  shows(page: string): boolean { return (SNE.always as readonly string[]).includes(page) || (this.hand[page] ?? sneNeeds(page, this.kinds)); }
  /** Every page that is not in the menu now, in the register's order. */
  outside(): string[] { return Object.keys(SNE_NEED).filter((p) => !this.shows(p)); }
}
