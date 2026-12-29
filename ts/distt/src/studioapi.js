/** What an outside app may see and do in a business's own apps (catalog/studio.v1.json outside): the same as core/studio.py app_shown, row_shown and
 *  app_writes. An app has the rights of a member of staff and never passes a step that waits for a person. */
import { STUDIO } from "./studio.generated.js";
export const ST_APP = "app";
const SAO = STUDIO.outside, SAS = SAO.says, SAR = SAO.role;
export function stAsApp(x) { if (!x.person(ST_APP))
    x.people.push({ id: ST_APP, name: "App", role: SAR, teams: [] }); return x; }
/** A live app's plan as an app sees it: only the tables and fields staff may see. */
export function stAppShown(x, a) {
    const v = x.live(a), calc = (f) => f.kind === "formula" || f.kind === "rollup";
    return { name: a.name, version: v.n, tables: v.def.tables.filter((t) => t.see[SAR] !== "none").map((t) => ({ id: t.id, name: t.name, can_write: t.edit.includes(SAR), fields: x.shownFields(t, ST_APP).map((f) => ({ id: f.id, name: f.name, kind: f.kind, required: !!f.required, places: f.kind === "money" || f.money ? 0 : f.places ?? 0, choices: [...(f.choices ?? [])], to: f.to ?? null, worked_out: calc(f) })),
            steps: t.steps.map((s) => ({ id: s.id, name: s.name, to: [...s.to], waits_for_person: !!s.approve || (!s.who.includes(SAR) && s.to.length > 0) })) })) };
}
export function stRowShown(x, r) { return { id: r.id, app: r.app, table: r.table, number: r.no, step: r.step || null, version: r.rev, fields: Object.fromEntries(x.shownFields(x.tableOf(r), ST_APP).map((f) => [f.id, x.value(r, f)])) }; }
/** Adds a record, or changes one as it stands now: the record, or why not in the words an app gets. */
export function stAppWrites(x, b, id = null) {
    const no = (why, status = 422) => ({ ok: false, status, why }), gone = no(SAS["missing"], 404), why = (r) => (r.ok ? gone : no(r.bad?.length ? r.bad.slice(0, 20).map((y) => `${y.field} ${SAS[y.why]}`).join("; ") : SAS[r.why]));
    if (id === null) {
        const a = x.app(String(b["app"])), t = a && x.live(a)?.def.tables.find((y) => y.id === b["table"]);
        if (!a || !t || t.see[SAR] === "none")
            return gone;
        const r = x.add(a.id, t.id, ST_APP, b["fields"]);
        return r.ok ? { ok: true, is: r.row } : why(r);
    }
    const r = x.rows.find((y) => y.id === id), t = r && x.tableOf(r), step = (b["step"] ?? null), fields = (b["fields"] ?? null);
    if (!r || !t || r.gone || !x.sees(t, r, ST_APP))
        return gone;
    if (b["version"] !== r.rev)
        return no(SAS["changed"]);
    if ((fields === null) === (step === null))
        return no(SAS["one"]);
    if (step !== null && t.steps.find((y) => y.id === r.step)?.approve)
        return no(SAS["person"]);
    const did = step !== null ? x.move(id, ST_APP, step) : x.change(id, ST_APP, fields, r.rev);
    return did.ok ? { ok: true, is: r } : why(did);
}
