/** Own apps in LynkFlow: a change to a record starts an automation (its trigger "something happened", kind "app.table.what", with the step it is in), and
 *  an automation changes a record or moves it on, always with the rights of the person it runs for. A step that waits for a person's yes is never passed
 *  by an automation, what an automation changes starts no other one, and a field some role may not see is never read here. */
import type { FwDoor, FwEvent } from "./flowlive.js";
import type { LiveStudio, StVal } from "./studiolive.js";

/** One door for LynkFlow: own apps' records here, every other record through the business's other door. */
export function stFlowDoor(business: string, x: LiveStudio, emit: (e: FwEvent) => unknown, other?: FwDoor): FwDoor {
  let mine = false, n = 0; const was = x.on, row = (id: string): LiveStudio["rows"][number] | undefined => x.rows.find((r) => r.id === id);
  x.on = (e) => { was(e); if (!mine) emit({ id: `own:${e.row}:${x.notes.length}:${++n}`, kind: "flow_event", business, record: e.row, data: { kind: `${e.app}.${e.table}.${e.what}`, step: e.step } }); };
  return {
    business,
    list: (query, record) => { const [app, table, step] = query.split("/"); return x.app(app ?? "") ? x.rows.filter((r) => r.app === app && r.table === table && !r.gone && (!step || r.step === step)).map((r) => r.id) : other?.list(query, record) ?? []; },
    read: (record) => { const r = row(record), t = r && x.tableOf(r); if (!r) return other?.read(record) ?? null; return t && !r.gone ? { step: r.step, ...Object.fromEntries(t.fields.filter((f) => !f.hidden?.length).map((f) => [f.id, x.value(r, f)])) } : null; },
    act: (kind, args, key, as) => {
      const r = row(String(args["record"])), t = r && x.tableOf(r); if (!r) return other?.act(kind, args, key, as) ?? { ok: false, why: "missing" }; if (kind !== "update_field" || !t) return { ok: false, why: "missing" };
      const field = String(args["field"]), value = (args["value"] ?? null) as StVal; if (field === "step" && (r.step === value || t.steps.find((s) => s.id === r.step)?.approve)) return r.step === value ? { ok: true } : { ok: false, why: "rights" };
      mine = true; try { const d = field === "step" ? x.move(r.id, as, String(value)) : x.change(r.id, as, { [field]: value }, r.rev); return d.ok ? { ok: true } : { ok: false, why: ["role", "own", "locked"].includes(d.why) ? "rights" : "missing" }; } finally { mine = false; }
    },
  };
}
