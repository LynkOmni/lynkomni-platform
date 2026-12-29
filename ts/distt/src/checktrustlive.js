/** LynkCheck's trust page and the list of checked issuers on a device (CHECK UPDATE, blueprint 117.8 and 117.10; catalog/checks.v1.json trust;
 *  services/check_trust_page.py is the cloud side): only checks that passed, are still good and that the business chose are ever shown. */
import { CHECKS_REG } from "./checks.generated.js";
const KT_REG = CHECKS_REG.trust;
export const KT_SHOW = KT_REG.may_show;
export const KT_KINDS = KT_REG.issuers.kinds;
export class LiveCheckTrust {
    name;
    handle;
    own;
    today;
    shown = new Set();
    issuer = null;
    constructor(name, handle, own, today) {
        this.name = name;
        this.handle = handle;
        this.own = own;
        this.today = today;
    }
    /** The business's own checks that may be shown today. */
    mine() { return KT_SHOW.flatMap((w) => this.own.filter((m) => m.what === w && m.until > this.today())); }
    set = (role) => role === "owner" || role === "manager";
    show(role, what) {
        if (!this.set(role))
            return { ok: false, why: "ki_err_role" };
        if (!this.mine().some((m) => m.what === what))
            return { ok: false, why: "kt_only_good" };
        if (this.shown.has(what))
            this.shown.delete(what);
        else
            this.shown.add(what);
        return { ok: true, word: "of_done" };
    }
    ask(role, kind, proof) {
        if (!this.set(role))
            return { ok: false, why: "ki_err_role" };
        if (!this.mine().some((m) => m.what === KT_REG.issuers.needs))
            return { ok: false, why: "kt_err_registry" };
        if (!KT_KINDS.includes(kind) || !proof)
            return { ok: false, why: "kt_err_proof" };
        this.issuer = { kind, state: "asked", since: "" };
        return { ok: true, word: "kt_asked" };
    }
    leave(role) { if (!this.set(role))
        return { ok: false, why: "ki_err_role" }; this.issuer = null; return { ok: true, word: "of_done" }; }
    page() { return { business: this.name, handle: this.handle, marks: this.mine().filter((m) => this.shown.has(m.what)), issuer: this.issuer?.state === "listed" && this.mine().some((m) => m.what === KT_REG.issuers.needs) ? { kind: this.issuer.kind, since: this.issuer.since } : null }; }
}
/** The public list by name, whatever the letter case or the marks on the letters. */
const ktPlain = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const ktFind = (rows, find, kind = "") => rows.filter((r) => (!kind || r.kind === kind) && ktPlain(r.business).includes(ktPlain(find))).sort((a, b) => a.business.localeCompare(b.business));
