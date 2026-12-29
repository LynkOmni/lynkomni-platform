/** Which pages a school's menu shows (build section 9B; blueprint 80.1; rules in catalog/school.v1.json menu): the school says what kind
 *  it is and sees what such a school needs. Nothing is deleted and no page is ever closed; prices, limits and rules never change by kind. */
import { SCHOOL } from "./school.generated.js";
const SNE = SCHOOL.menu, SNE_NEED = SNE.needed_by, SNE_KINDS = SCHOOL.kinds;
export const sneGroup = (kind) => Object.keys(SNE_KINDS).find((g) => SNE_KINDS[g].includes(kind)) ?? null;
/** Would a school of these kinds need this page? */
export const sneNeeds = (page, kinds) => SNE.always.includes(page) || !kinds.length || kinds.some((k) => SNE_NEED[page]?.some((x) => x === k || x === sneGroup(k)) ?? true);
export class LiveSchoolNeeds {
    school;
    kinds = []; /** Pages put in or taken out by hand. */
    hand = {};
    constructor(school) {
        this.school = school;
    }
    may(by) { return this.school.can(by, SNE.change); }
    addKind(by, kind) { if (!this.may(by))
        return { ok: false, why: "not_allowed" }; if (!sneGroup(kind))
        return { ok: false, why: "kind" }; if (!this.kinds.includes(kind))
        this.kinds.push(kind); return { ok: true }; }
    dropKind(by, kind) { if (!this.may(by))
        return { ok: false, why: "not_allowed" }; this.kinds = this.kinds.filter((k) => k !== kind); return { ok: true }; }
    /** Into or out of the menu by hand; what is always there stays. */
    put(by, page, on) {
        if (!this.may(by))
            return { ok: false, why: "not_allowed" };
        if (!SNE_NEED[page])
            return { ok: false, why: "state" };
        if (on === sneNeeds(page, this.kinds))
            delete this.hand[page];
        else
            this.hand[page] = on;
        return { ok: true };
    }
    shows(page) { return SNE.always.includes(page) || (this.hand[page] ?? sneNeeds(page, this.kinds)); }
    /** Every page that is not in the menu now, in the register's order. */
    outside() { return Object.keys(SNE_NEED).filter((p) => !this.shows(p)); }
}
