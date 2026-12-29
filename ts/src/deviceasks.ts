/** What another tool asks of a service that lives on the business's own devices (build section 11; services/device_records.py): a gate pass, a
 *  shipment, a repair, a transfer between warehouses or a task on a deal. The service makes it here by its own rules, in the name of the person who connected the tool, or refuses it with its
 *  own reason. The same request is made once, however often it arrives, and nothing here opens a gate, pays or changes a record. */
import type { LiveBooks } from "./acclive.js";
import type { LiveDealRoom } from "./dealroomlive.js";
import type { LiveGate } from "./gatelive.js";
import type { LiveUpkeep } from "./propertycare.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveTrace } from "./tracelive.js";

export type DaScope = "gate:passes.write" | "trace:shipments.write" | "property:repairs.write" | "stock:transfers.write" | "crm:tasks.write";
export interface DaAsk { id: string; scope: string; body: Record<string, unknown> }
export interface DaAnswer { id: string; made?: string; why?: string }
export interface DaDoors { gate?: LiveGate; trace?: LiveTrace; upkeep?: LiveUpkeep; stock?: LiveStock; books?: LiveBooks; deals?: LiveDealRoom; today?: () => string }
type DaLeg = { mode: string; carrier: string; leaves_from: string; goes_to: string; leave: number; arrive: number; cost_minor: number; currency: string };

export class LiveDeviceAsks {
  /** What was answered, kept on the device: a request that comes again after a lost answer is not made twice. */
  done = new Map<string, DaAnswer>();
  constructor(private readonly doors: DaDoors, private readonly by: string) {}
  answer(a: DaAsk): DaAnswer {
    const had = this.done.get(a.id); if (had) return had; const r = this.make(a), x: DaAnswer = r.ok && r.id ? { id: a.id, made: r.id } : { id: a.id, why: r.why ?? "refused" }; this.done.set(a.id, x); return x;
  }
  private make({ scope, body: b }: DaAsk): { ok: boolean; why?: string; id?: string } {
    const s = (k: string): string => String(b[k] ?? ""), n = (k: string): number => b[k] as number, off = { ok: false, why: "not_on_this_device" };
    switch (scope as DaScope) {
      case "gate:passes.write": return this.doors.gate?.invite({ kind: s("kind") as Parameters<LiveGate["invite"]>[0]["kind"], site: s("site"), name: s("label"), from: n("starts"), until: n("until"), entries: (b["entries"] ?? 1) as number }, this.by) ?? off;
      case "trace:shipments.write": return this.doors.trace?.send({ ref: s("ref"), weights: b["weights_g"] as number[], by: this.by, ...((b["promised"] ?? null) === null ? {} : { promised: n("promised") }), legs: (b["legs"] as DaLeg[]).map((l) => ({ mode: l.mode as "road", carrier: l.carrier, from: l.leaves_from, to: l.goes_to, leave: l.leave, arrive: l.arrive, cost: l.cost_minor, currency: l.currency })) }) ?? off;
      case "property:repairs.write": return this.doors.upkeep?.report(this.by, { place: s("place"), kind: s("kind") as Parameters<LiveUpkeep["report"]>[1]["kind"], what: s("what"), ...(b["unit"] ? { unit: s("unit") } : {}) }) ?? off;
      case "stock:transfers.write": {
        const { stock, books, today } = this.doors; if (!stock || !today) return off; const day = today();
        const r = stock.ship({ from: s("leaves_from"), to: s("goes_to"), day, lines: (b["lines"] as { item: string; quantity_thousandths: number }[]).map((l) => ({ sku: l.item, qty: l.quantity_thousandths })) }, this.by);
        if (r.ok && r.id) books?.stockTransfer({ date: day, ref: r.id, amount: r.value!, dir: "out", by: this.by }); return r;      // the books see it once, by the transfer's own number
      }
      case "crm:tasks.write": return this.doors.deals?.task(s("deal"), { text: s("text"), owner: s("owner"), due: s("due") }, this.by) ?? off;
      default: return { ok: false, why: "not_known" };
    }
  }
}
