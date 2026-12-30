/** Which automatic emails of the other services (receipts, orders, bills, bookings) go out from the business's own address, from which mailbox and under which name. */
import { esc } from "./app.js"; import { Rooming } from "./rooming.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js";
interface Kind { kind: string; mailbox: string; name: string; week: number } export interface AutoPage { kinds: Kind[]; boxes: { id: string; name: string; address: string }[]; waiting: boolean }
const PIC: Record<string, string> = { receipts: "check", orders: "archive", invoices: "note", bookings: "calendar", notices: "info" };
export abstract class Autos extends Rooming {
  private autos: AutoPage | null = null;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["auto"] && this.may("ways") && !this.run!.only.length ? [...super.lawLines(), ["autos", "send", "hz_title", this.t("hz_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "autos") { this.autos = null; void this.gets<AutoPage>("run.auto", {}, (x) => { this.autos = x; }); } if (v === "auto") this.fill(); }
  private fill(): void { const k = this.autos?.kinds.find((x) => x.kind === this.at); this.v = { hz_box: k?.mailbox ?? "", hz_name: k?.name ?? "" }; }
  private same(k: Kind): boolean { return (this.v["hz_box"] ?? "") === k.mailbox && (!k.mailbox || (this.v["hz_name"] ?? "").trim() === k.name); }
  protected override lawAct(a: string, v: string): boolean {
    const name = (): string => this.t(`hz_${this.at}` as Word); switch (a) {
      case "auto": this.to("auto", v); return true;
      case "auto_go": { const mailbox = this.v["hz_box"] ?? ""; void this.go(a, "run.auto.set", { kind: this.at, mailbox, name: (this.v["hz_name"] ?? "").trim() }, "", (x: AutoPage) => { this.autos = x; this.fill(); this.note = { level: "success", text: this.t(mailbox ? "hz_done" : "hz_done_off") }; }); return true; }
      case "auto_try": void this.go(a, "run.auto.try", { kind: this.at, subject: this.t("hz_try_subject", { x: name() }), text: this.t("hz_try_text") }, "", (x: { to: string }) => { this.note = { level: "success", text: this.t("hz_tried", { x: esc(x.to) }) }; }); return true;
      default: return super.lawAct(a, v);
    }
  }
  protected override lawChosen(name: string, v: string): boolean { if (name !== "auto_box:") return super.lawChosen(name, v); const b = this.autos?.boxes.find((x) => x.id === v); this.v = { hz_box: v, hz_name: this.v["hz_name"] || (b?.name ?? "") }; this.note = null; this.draw(); this.root.querySelector<HTMLElement>("[data-pick='auto_box:']")?.focus(); return true; }
  protected override lawBody(): string | null {
    if (this.view !== "autos" && this.view !== "auto") return super.lawBody(); const t = this.t, p = this.autos; if (!p) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const box = (id: string): AutoPage["boxes"][number] | undefined => p.boxes.find((b) => b.id === id);
    if (this.view === "autos") return `<p class="hint">${t("hz_say")}</p><ul class="lines" data-order="fixed" data-why="most_used">${p.kinds.map((k) => this.item(PIC[k.kind] ?? "send", t(`hz_${k.kind}` as Word), !k.mailbox ? t("hz_theirs") : `${t("hz_from", { x: esc(k.name), a: esc(box(k.mailbox)?.address ?? "") })}${k.week ? `. ${t(k.week === 1 ? "hz_week_one" : "hz_week", { n: k.week })}` : ""}`, "auto", k.kind)).join("")}</ul>`;
    const k = p.kinds.find((x) => x.kind === this.at); if (!k) return ""; const now = this.v["hz_box"] ?? "", b = box(now), l = [...p.boxes].sort((x, y) => x.name.localeCompare(y.name));
    if (!l.length) return `<p class="hint">${t(`hz_${k.kind}_say` as Word)}</p><div class="note">${this.i("info")}<span>${t(p.waiting ? "hz_wait" : "hz_none")}</span><button type="button" class="btn" data-act="to" data-v="domains">${t("fm_domains")}</button></div>`;
    return `<p class="hint">${t(`hz_${k.kind}_say` as Word)}</p>${this.pick("auto_box:", t("hz_where"), [["", t("hz_theirs")], ...l.map((x): [string, string] => [x.id, `${x.name}, ${x.address}`])], now, true)}${b ? `${this.line("hz_name", t("hz_name"), b.name, 'maxlength="80"')}<p class="hint">${t("hz_back")}</p>` : `<p class="hint">${t("hz_off_say")}</p>`}<div class="two">${this.btn("auto_go", t("sx_save"), true)}${k.mailbox && this.same(k) ? this.btn("auto_try", t("hz_try")) : ""}</div>`;
  }
}
