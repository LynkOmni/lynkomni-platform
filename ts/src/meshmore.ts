/** More of LynkMesh for the owner (section 14, lane M4): which ways this device uses, what each device may see, files between devices and
 *  values that were written apart. Drawn only here, on ts/src/meshlive.ts; the cloud's part (a new notice) comes in through MeshMoreDoor. */
import { MESH } from "./mesh.generated.js";
import type { MeArea, MeRecordKind, MeValue, MeWay } from "./mesh.js";
import type { LiveMesh } from "./meshlive.js";
import { meEsc, meWayWord } from "./meshview.js";
import type { MeshLook } from "./meshview.js";
import { uploadHtml } from "./placeholder.js";

type MmT = MeshLook["t"];
export interface MeshMoreDoor { areas(id: string): readonly MeArea[]; change(id: string, areas: readonly MeArea[]): void; id(): string; lang(): string; error(text: string, fix: string): string }
const mmArea = (a: MeArea, t: MmT): string => (a === "sales" ? t("mh_a_sales") : a === "kitchen" ? t("mh_a_kitchen") : a === "stock" ? t("mh_a_stock") : a === "queue" ? t("mh_a_queue") : a === "tasks" ? t("mh_a_tasks") : t("mh_a_safety"));
/** Bytes as one character each, so the size is the file's own. */
const mmText = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const mmBytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
export const mmProgram = (b: Uint8Array): boolean => { const h = Array.from(b.subarray(0, 8), (x) => x.toString(16).padStart(2, "0")).join(""); return MESH.file.blocked.some((x) => h.startsWith(x)); };

export class MeshMore {
  private open = ""; private pick = new Set<MeArea>(); private said = ""; private bad = ""; private fileArea: MeArea | null = null;
  constructor(readonly m: LiveMesh, private D: MeshMoreDoor) {}
  /** The button beside a nearby device of the place. */
  button(id: string, o: MeshLook): string { return `<button class="${o.btn}" data-act="${o.prefix}sees:${meEsc(id)}" aria-expanded="${this.open === id}">${meEsc(o.t("mh_sees_btn"))}</button>`; }
  private tick(o: MeshLook, inp: string, on: boolean, word: string): string { return `<label class="mh-carry"><input type="checkbox" data-in="${o.prefix}${inp}"${on ? " checked" : ""}> <span>${meEsc(word)}</span></label>`; }
  html(o: MeshLook): string {
    const t = o.t, m = this.m, p = o.prefix, who = this.open ? m.heard.get(this.open) : undefined, areas = m.areas(), size = (n: number): string => new Intl.NumberFormat(this.D.lang(), { style: "unit", unit: n < 1_000_000 ? "kilobyte" : "megabyte", unitDisplay: "short", maximumFractionDigits: 1 }).format(n < 1_000_000 ? Math.max(0.1, n / 1_000) : n / 1_000_000);
    const two = m.view().filter((r) => r.check), files = m.fileList();
    return `${who ? `<section class="mh"><fieldset><legend>${meEsc(t("mh_sees", { name: who.name }))}</legend>${MESH.areas.map((a) => this.tick(o, `area:${a}`, this.pick.has(a), mmArea(a, t))).join("")}</fieldset><p class="mh-sub">${meEsc(t("mh_sees_rule"))}</p><div class="mh-acts"><button class="${o.btn}" data-act="${p}sees_ok"${this.pick.size ? "" : ` disabled data-why="${meEsc(t("mh_sees_none"))}"`}>${meEsc(t("save"))}</button><button class="${o.btn}" data-act="${p}sees_no">${meEsc(t("cancel"))}</button></div></section>` : ""}${this.said ? `<p class="mh-told" role="status">${meEsc(this.said)}</p>` : ""}
    ${two.map((r) => `<section class="mh"><h2>${meEsc(t("mh_two", { what: r.key }))}</h2><div class="mh-acts" data-names="off">${[JSON.stringify(r.value), ...r.check!].map((v) => `<button class="${o.btn}" data-act="${p}two:${meEsc(encodeURIComponent(JSON.stringify([r.kind, r.key, JSON.parse(v)])))}">${meEsc(JSON.parse(v))}</button>`).join("")}</div></section>`).join("")}
    <section class="mh"><h2>${meEsc(t("mh_files"))}</h2><p class="mh-sub">${meEsc(t("mh_files_rule", { n: MESH.packet.live_s / 86_400 }))}</p>${this.bad}
      ${files.length ? `<ul class="mh-list">${files.map((f) => `<li><span class="mh-main"><strong data-names="off" dir="auto">${meEsc(f.name)}</strong><span class="mh-sub">${meEsc([t("mh_file_from", { name: f.by }), size(f.size), mmArea(f.area, t), o.time(f.at)].join(" · "))}</span>${f.percent < 100 ? uploadHtml(f.name, f.percent, "queued", t) : ""}</span>${f.percent === 100 ? `<button class="${o.btn}" data-act="${p}keep:${meEsc(f.id)}">${meEsc(t("mh_file_save"))}</button>` : ""}<button class="${o.btn}" data-act="${p}drop:${meEsc(f.id)}">${meEsc(t("mh_file_drop"))}</button></li>`).join("")}</ul>` : `<p>${meEsc(t("mh_files_none"))}</p>`}
      <fieldset role="radiogroup"><legend>${meEsc(t("mh_file_for"))}</legend>${areas.map((a) => `<label class="mh-carry"><input type="radio" name="mhArea" data-in="${p}for:${a}"${(this.fileArea ?? areas[0]) === a ? " checked" : ""}> <span>${meEsc(mmArea(a, t))}</span></label>`).join("")}</fieldset><label class="of-field" for="mhFile"><span>${meEsc(t("mh_file_add"))}</span><input id="mhFile" type="file" data-file="${p}file"></label></section>
    ${o.owner ? `<section class="mh"><fieldset><legend>${meEsc(t("mh_ways"))}</legend>${m.o.ways.map((w) => this.tick(o, `way:${w}`, !m.wayOff.has(w), meWayWord(w, t))).join("")}</fieldset>${m.ways().length ? "" : `<p class="mh-told" role="status">${meEsc(t("mh_ways_off"))}</p>`}</section>` : ""}`;
  }
  /** a: what follows the prefix. on: for a tick. */
  act(a: string, t: MmT, on = false, owner = true): boolean {
    const cut = a.indexOf(":"), k = cut < 0 ? a : a.slice(0, cut), v = cut < 0 ? "" : a.slice(cut + 1); if (!["sees", "area", "sees_ok", "sees_no", "two", "keep", "drop", "for", "way"].includes(k)) return false; this.said = ""; if (k !== "for") this.bad = "";
    if (k === "for") this.fileArea = v as MeArea;
    else if (k === "keep") this.keep(v); else if (k === "drop") this.m.dropFile(v);
    else if (k === "two") { const [kind, key, value] = JSON.parse(decodeURIComponent(v)) as [MeRecordKind, string, MeValue]; if (this.m.settle(kind, key, value).ok) this.said = t("mh_settled"); }
    else if (!owner) return true;
    else if (k === "way") { if (on) this.m.wayOff.delete(v as MeWay); else this.m.wayOff.add(v as MeWay); }
    else if (k === "sees") { this.open = this.open === v ? "" : v; this.pick = new Set(this.D.areas(v)); }
    else if (k === "area") { if (on) this.pick.add(v as MeArea); else this.pick.delete(v as MeArea); }
    else if (k === "sees_no") this.open = "";
    else if (this.pick.size && this.open) { const name = this.m.heard.get(this.open)?.name ?? ""; this.D.change(this.open, MESH.areas.filter((x) => this.pick.has(x))); this.open = ""; this.said = t("mh_sees_ok", { name }); }
    return true;
  }
  file(name: string, b: Uint8Array, t: MmT): void {
    this.said = ""; const area = this.fileArea ?? this.m.areas()[0], r = !area ? { ok: false, why: "area" } : mmProgram(b) ? { ok: false, why: "program" } : this.m.shareFile(this.D.id(), name, area, mmText(b));
    this.bad = r.ok ? "" : r.why === "size" ? this.D.error(t("mh_bad_size", { mb: MESH.file.max_bytes / 1_048_576 }), t("mh_fix_other")) : r.why === "name" ? this.D.error(t("mh_bad_name"), t("mh_fix_name")) : this.D.error(t("mh_bad_program"), t("mh_fix_other"));
  }
  private keep(id: string): void { const x = this.m.openFile(id), f = this.m.files.get(id); if (x === null || !f) return; const a = document.createElement("a"), u = URL.createObjectURL(new Blob([mmBytes(x) as unknown as BlobPart])); a.href = u; a.download = f.meta.name; a.click(); URL.revokeObjectURL(u); }
}
