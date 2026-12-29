/** An organisation's own fields, own kinds of record and industry packs (enterprise step 11; catalog/golive.v1.json shape and
 *  industry; EXT-001, IND-001, IND-002; Johnny's PLT-01). Everything is changed in a test copy, tried against the real records, and
 *  moved to the real settings only when someone else approves the exact version that was tried. What moved can be put back. A field
 *  that holds something is never deleted or changed into another type: it is retired, and what it holds stays. */
import { GOLIVE } from "./golive.generated.js";
import { fieldValueOk } from "./crm.js";
import { ChainLog, chPrint } from "./chainlog.js";
const SH_REG = GOLIVE.shape;
const shYes = (id) => ({ ok: true, ...(id ? { id } : {}) }), shNo = (why) => ({ ok: false, why });
const shClone = (x) => JSON.parse(JSON.stringify(x));
export const shEmpty = () => ({ fields: {}, objects: [], stages: {}, cases: [], pages: [], packs: [] });
export const shKey = (label) => label.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "").slice(0, 40);
export class LiveShape {
    people;
    now;
    records;
    versions = [];
    test = shEmpty();
    log = new ChainLog();
    lastBy = "";
    /** Told whenever the real settings change, so the services take the stages, case kinds and fields over. */
    onLive = () => { };
    values = {};
    own = {};
    constructor(people, now, records) {
        this.people = people;
        this.now = now;
        this.records = records;
    }
    may = (id, w) => GOLIVE.roles[w].includes(this.people.find((p) => p.id === id)?.role ?? "");
    note(what, ref, by) { this.log.add(what, ref, by, this.now()); }
    get liveVersion() { return this.versions.find((v) => v.state === "live"); }
    get live() { return this.liveVersion?.set ?? shEmpty(); }
    ids(rec) { return this.live.objects.some((o) => o.id === rec) ? Object.keys(this.values[rec] ?? {}) : this.records(rec); }
    takes = (set, rec) => SH_REG.records.includes(rec) || set.objects.some((o) => o.id === rec && !o.retired);
    filled = (rec, field) => Object.values(this.values[rec] ?? {}).some((v) => (v[field] ?? "") !== "");
    // ---- the test copy ----------------------------------------------------------------------------------------------------------------
    changed(what, ref, by) {
        this.lastBy = by;
        for (const v of this.versions)
            if (v.state === "draft" || v.state === "approved")
                v.state = "replaced"; // what was sent is no longer what is here
        this.note(what, ref, by);
        return shYes(ref);
    }
    addField(rec, f, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        if (!this.takes(this.test, rec))
            return shNo("gv_why_kind");
        const id = shKey(f.label), list = this.test.fields[rec] ??= [], had = list.find((x) => x.id === id);
        if (!id)
            return shNo("gv_why_name");
        if (!SH_REG.types.includes(f.type))
            return shNo("gv_why_details");
        const options = (f.options ?? []).map((o) => o.trim()).filter(Boolean);
        if (f.type === "choice" && (options.length < 2 || options.length > SH_REG.limits.options || new Set(options).size !== options.length))
            return shNo("gv_why_options");
        if (f.type === "link" && (!f.to || !this.takes(this.test, f.to)))
            return shNo("gv_why_link");
        if (had && !had.retired)
            return shNo("gv_why_twice");
        if (had && had.type !== f.type && this.filled(rec, id))
            return shNo("gv_why_holds");
        if (list.filter((x) => !x.retired).length >= SH_REG.limits.fields)
            return shNo("gv_why_many");
        const x = { id, label: f.label.trim(), type: f.type, ...(f.type === "choice" ? { options } : {}), ...(f.type === "link" ? { to: f.to } : {}), required: !!f.required, retired: false };
        if (had)
            Object.assign(had, x);
        else
            list.push(x);
        return this.changed("field", `${rec}:${id}`, by);
    }
    /** Taken off the forms. A field that holds nothing and was never live goes for good; any other keeps what it holds. */
    retireField(rec, id, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        const f = this.test.fields[rec]?.find((x) => x.id === id);
        if (!f)
            return shNo("gv_why_missing");
        if (!this.filled(rec, id) && !this.live.fields[rec]?.some((x) => x.id === id))
            this.test.fields[rec] = this.test.fields[rec].filter((x) => x !== f);
        else
            f.retired = true;
        return this.changed("field_retired", `${rec}:${id}`, by);
    }
    addObject(label, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        const id = shKey(label);
        if (!id)
            return shNo("gv_why_name");
        if (SH_REG.records.includes(id) || this.test.objects.some((o) => o.id === id))
            return shNo("gv_why_twice");
        if (this.test.objects.length >= SH_REG.limits.objects)
            return shNo("gv_why_many");
        this.test.objects.push({ id, label: label.trim(), retired: false });
        return this.changed("object", id, by);
    }
    /** An industry pack joins the test copy like any other change; what the organisation already made is never overwritten. */
    addPack(pack, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        const p = GOLIVE.industry[pack];
        if (!p)
            return shNo("gv_why_details");
        if (this.test.packs.includes(pack))
            return shNo("gv_why_twice");
        for (const [rec, fs] of Object.entries(p.fields))
            for (const f of fs) {
                const list = this.test.fields[rec] ??= [];
                if (!list.some((x) => x.id === f.id))
                    list.push({ id: f.id, label: "", word: `gvf_${f.id}`, type: f.type, ...(f.options ? { options: [...f.options] } : {}), required: !!f.required, retired: false, pack });
            }
        for (const c of p.cases)
            if (!this.test.cases.includes(c))
                this.test.cases.push(c);
        for (const g of p.pages)
            if (!this.test.pages.includes(g))
                this.test.pages.push(g);
        for (const [s, bp] of Object.entries(p.stages))
            this.test.stages[s] ??= bp;
        this.test.packs.push(pack);
        return this.changed("pack", pack, by);
    }
    /** The chance a pack set for a stage, changed to the organisation's own. */
    setStage(stage, bp, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        if (!["new", "qualified", "proposal"].includes(stage) || !Number.isInteger(bp) || bp < 0 || bp > 10000)
            return shNo("gv_why_details");
        this.test.stages[stage] = bp;
        return this.changed("stage", stage, by);
    }
    /** What is different between the test copy and the real settings. */
    diff(a = this.live, b = this.test) {
        const out = [];
        for (const rec of Object.keys(b.fields))
            for (const f of b.fields[rec]) {
                const was = a.fields[rec]?.find((x) => x.id === f.id);
                if (!was)
                    out.push({ what: "field", where: rec, id: f.id, change: "added" });
                else if (JSON.stringify(was) !== JSON.stringify(f))
                    out.push({ what: "field", where: rec, id: f.id, change: f.retired && !was.retired ? "retired" : "changed" });
            }
        for (const o of b.objects)
            if (!a.objects.some((x) => x.id === o.id))
                out.push({ what: "object", where: "", id: o.id, change: "added" });
        for (const [s, v] of Object.entries(b.stages))
            if (a.stages[s] !== v)
                out.push({ what: "stage", where: "", id: s, change: a.stages[s] === undefined ? "added" : "changed" });
        for (const c of b.cases)
            if (!a.cases.includes(c))
                out.push({ what: "case", where: "", id: c, change: "added" });
        for (const c of b.pages)
            if (!a.pages.includes(c))
                out.push({ what: "page", where: "", id: c, change: "added" });
        return out;
    }
    // ---- from the test copy to the real settings -----------------------------------------------------------------------------------------
    /** Sends the test copy as it is now, tried against every real record: a new required field that they do not have yet is said first. */
    send(why, by) {
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        if (!why.trim())
            return shNo("gv_why_reason");
        if (!this.diff().length)
            return shNo("gv_why_same");
        for (const v of this.versions)
            if (v.state === "draft" || v.state === "approved")
                v.state = "replaced";
        const set = shClone(this.test), problems = this.tryOn(set), n = this.versions.length + 1;
        this.versions.push({ n, set, print: chPrint(set), state: "draft", by, tried: { at: this.now(), ok: !problems.length, problems }, approvedBy: null, movedAt: null, why: why.trim() });
        this.note("sent", String(n), by);
        return shYes(String(n));
    }
    tryOn(set) {
        const out = [];
        for (const [rec, fs] of Object.entries(set.fields))
            for (const id of this.ids(rec))
                for (const f of fs) {
                    if (f.retired)
                        continue;
                    const v = this.values[rec]?.[id]?.[f.id] ?? "";
                    if (!v) {
                        if (f.required)
                            out.push({ rec, id, field: f.id, why: "required" });
                    }
                    else if (!this.fits(f, v))
                        out.push({ rec, id, field: f.id, why: "value" });
                }
        return out;
    }
    approve(n, by) {
        const v = this.versions.find((x) => x.n === n);
        if (!v || v.state !== "draft")
            return shNo("gv_why_state");
        if (!this.may(by, "approve"))
            return shNo("gv_why_role");
        if (v.by === by || this.lastBy === by)
            return shNo("gv_why_own");
        if (!v.tried?.ok)
            return shNo("gv_why_tried");
        v.state = "approved";
        v.approvedBy = by;
        this.note("approved", String(n), by);
        return shYes();
    }
    /** Moves the approved version. It is tried again first, and it must be exactly what was approved. */
    move(n, by) {
        const v = this.versions.find((x) => x.n === n);
        if (!v || v.state !== "approved")
            return shNo("gv_why_approve");
        if (!this.may(by, "prepare"))
            return shNo("gv_why_role");
        if (chPrint(v.set) !== v.print)
            return shNo("gv_why_changed");
        const problems = this.tryOn(v.set);
        if (problems.length) {
            v.tried = { at: this.now(), ok: false, problems };
            v.state = "draft";
            v.approvedBy = null;
            return shNo("gv_why_tried");
        }
        const was = this.liveVersion;
        if (was)
            was.state = "replaced";
        v.state = "live";
        v.movedAt = this.now();
        this.onLive(v.set);
        this.note("moved", String(n), by);
        return shYes();
    }
    /** Puts an earlier version back, with a reason: nothing any field holds is lost. */
    putBack(n, why, by) {
        const v = this.versions.find((x) => x.n === n);
        if (!v?.movedAt || v.state === "live")
            return shNo("gv_why_state");
        if (!this.may(by, "approve"))
            return shNo("gv_why_role");
        if (!why.trim())
            return shNo("gv_why_reason");
        const was = this.liveVersion;
        if (was)
            was.state = "replaced";
        v.state = "live";
        v.movedAt = this.now();
        this.test = shClone(v.set);
        this.onLive(v.set);
        this.note("put_back", `${n}:${why.trim()}`, by);
        return shYes();
    }
    // ---- what the fields hold --------------------------------------------------------------------------------------------------------------
    fits(f, v) {
        if (f.type === "choice")
            return f.options.includes(v);
        if (f.type === "link")
            return this.ids(f.to).includes(v);
        if (f.type === "number")
            return /^-?\d{1,15}(\.\d{1,6})?$/.test(v);
        if (f.type === "money")
            return /^-?\d{1,15}$/.test(v) && Number.isSafeInteger(Number(v));
        return fieldValueOk(f.type, f.type === "yes_no" ? v === "yes" || (v === "no" ? false : v) : v);
    }
    setValue(rec, id, field, value, by) {
        const f = this.live.fields[rec]?.find((x) => x.id === field && !x.retired);
        if (!f || !this.ids(rec).includes(id))
            return shNo("gv_why_missing");
        const v = value.trim();
        if (!v && f.required)
            return shNo("gv_why_required");
        if (v && !this.fits(f, v))
            return shNo("gv_why_value");
        ((this.values[rec] ??= {})[id] ??= {})[field] = v;
        this.note("value", `${rec}:${id}:${field}`, by);
        return shYes();
    }
    /** One record of an own kind: every required field first. */
    addRecord(object, values, by) {
        if (!this.live.objects.some((o) => o.id === object && !o.retired))
            return shNo("gv_why_kind");
        const fs = (this.live.fields[object] ?? []).filter((f) => !f.retired);
        if (Object.keys(values).some((k) => !fs.some((f) => f.id === k)))
            return shNo("gv_why_details");
        for (const f of fs) {
            const v = (values[f.id] ?? "").trim();
            if (!v) {
                if (f.required)
                    return shNo("gv_why_required");
            }
            else if (!this.fits(f, v))
                return shNo("gv_why_value");
        }
        const id = `${object}-${this.own[object] = (this.own[object] ?? 0) + 1}`;
        (this.values[object] ??= {})[id] = { ...values };
        this.note("record", id, by);
        return shYes(id);
    }
}
