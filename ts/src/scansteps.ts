/** Handheld scanning (build section 13, row 72.9): a member of staff chooses the step once and scans one label after another; every scan
 *  marks that step on the tracker the label belongs to. Which steps may be scanned, what proof they need and what must come first is only
 *  in catalog/tracking.v1.json (Tracking.scan). It works without internet: the device writes its event and the cloud settles it. A label
 *  scanned twice is marked once. A hand-over with the customer's code asks for the code of that one label; five wrong ones stop it. */
import { readCode } from "./personscan.js";
import { noticeHtml } from "./errorbox.js";
import type { Tracking } from "./tracking.js";

export type ScT = (k: string, v?: Record<string, string | number>) => string;
export const SC_TRIES = 5;
export interface ScPort {
  track: Tracking; steps: readonly { kind: string; step: string }[];
  /** The tracker this label's number belongs to at this business, or null. */
  find: (code: string) => { kind: string; record: string } | null;
  /** The customer's code for one record, checked on the device against what it keeps scrambled. */
  codeRight: (record: string, code: string) => boolean;
  emit: (event: string, kind: string, record: string, step: string, proof: string | null) => void;
}
export type ScSaid = { how: "ok" | "same" | "unknown" | "refused"; code: string; why?: string } | null;
export class ScanSteps {
  chosen: { kind: string; step: string } | null = null; count = 0; said: ScSaid = null; done: string[] = [];
  /** The label that waits for the customer's code. */
  ask: { record: string; code: string } | null = null; typed = ""; private wrong: Record<string, number> = {}; bad: "" | "wrong" | "stop" = "";
  constructor(private p: ScPort) {}
  choose(kind: string, step: string): boolean { if (!this.p.steps.some((x) => x.kind === kind && x.step === step)) return false; this.clear(); this.chosen = { kind, step }; return true; }
  clear(): void { this.chosen = null; this.count = 0; this.said = null; this.done = []; this.ask = null; this.typed = ""; this.bad = ""; }
  /** The number on a label: the plain number, or an address of LynkOmni that carries it. Anybody else's code is unknown. */
  static number(raw: string): string { const s = raw.normalize("NFKC").trim(), bare = s.toUpperCase().replace(/\s+/g, ""); if (/^[A-Z0-9-]{3,40}$/.test(bare)) return bare; const r = readCode(s); return r.path.startsWith("/track/") ? r.value.toUpperCase() : ""; }
  scan(raw: string): ScSaid {
    if (!this.chosen) return null; this.ask = null; this.typed = ""; this.bad = ""; const code = ScanSteps.number(raw), hit = code ? this.p.find(code) : null, { kind, step } = this.chosen;
    if (!hit || hit.kind !== kind) return (this.said = { how: "unknown", code });
    if (this.p.track.view(kind, hit.record)?.steps.some((s) => s.id === step && s.at)) return (this.said = { how: "same", code });
    const r = this.p.track.scan(kind, hit.record, step, null);
    if (r.why.length === 1 && r.why[0] === "needs_proof") { this.ask = { record: hit.record, code }; this.bad = (this.wrong[hit.record] ?? 0) >= SC_TRIES ? "stop" : ""; return (this.said = null); }
    if (!r.ok || !r.event) return (this.said = { how: "refused", code, why: r.why.find((w) => w !== "needs_proof") ?? "" });
    return this.mark(r.event, hit.record, code, null);
  }
  private mark(event: string, record: string, code: string, proof: string | null): ScSaid { this.p.emit(event, this.chosen!.kind, record, this.chosen!.step, proof); this.count += 1; this.done = [code, ...this.done].slice(0, 5); this.ask = null; this.typed = ""; return (this.said = { how: "ok", code }); }
  /** The customer's code for the label that waits. */
  code(): ScSaid {
    const a = this.ask; if (!a || !this.chosen || this.bad === "stop" || !this.typed.trim()) return null;
    if (!this.p.codeRight(a.record, this.typed.trim())) { this.wrong[a.record] = (this.wrong[a.record] ?? 0) + 1; this.typed = ""; this.bad = this.wrong[a.record]! >= SC_TRIES ? "stop" : "wrong"; return null; }
    const r = this.p.track.scan(this.chosen.kind, a.record, this.chosen.step, "code"); return r.ok && r.event ? this.mark(r.event, a.record, a.code, "code") : (this.said = { how: "refused", code: a.code, why: r.why[0] ?? "" });
  }
  act(a: string): boolean { if (!a.startsWith("sc:")) return false; const [, what = "", kind = "", step = ""] = a.split(":"); if (what === "step") this.choose(kind, step); else if (what === "change") this.clear(); else if (what === "code") this.code(); else if (what === "next") { this.ask = null; this.typed = ""; this.bad = ""; } return true; }
  input(k: string, v: string): boolean { if (k !== "sc:code") return false; this.typed = v.replace(/\D/g, "").slice(0, 8); return true; }

  html(L: { t: ScT; esc: (s: string) => string; icon: (id: string) => string; digits: (n: number) => string }): string {
    const { t, esc } = L, c = this.chosen, word = (x: { kind: string; step: string }): string => t(`trk_${x.step}`), btn = (a: string, w: string, cls = "sc-btn"): string => `<button type="button" class="${cls}" data-act="${a}">${esc(w)}</button>`;
    if (!c) return `<div class="sc"><p>${esc(t("sc_how"))}</p><div class="sc-steps" data-order="fixed" data-why="steps">${this.p.steps.map((x) => `<button type="button" class="sc-btn" data-act="sc:step:${x.kind}:${x.step}"><small>${esc(t(`trk_k_${x.kind}`))}</small><strong>${esc(word(x))}</strong></button>`).join("")}</div></div>`;
    const s = this.said, step = word(c), item = s?.code ?? "", why = s?.why ?? "";
    const say = !s ? "" : s.how === "ok" ? noticeHtml(t, { level: "success", text: `${item} · ${step}` }) : s.how === "same" ? noticeHtml(t, { level: "info", text: t("sc_same", { item, step }) }) : s.how === "unknown" ? noticeHtml(t, { level: "error", text: t("sc_unknown"), fix: { label: t("sc_change"), act: "sc:change" } })
      : why.startsWith("after:") ? noticeHtml(t, { level: "error", text: t("trk_scan_why_after", { item, step, earlier: t(`trk_${why.slice(6)}`) }), how: t("trk_scan_how_wait", { step: t(`trk_${why.slice(6)}`) }) }) : why === "ended" ? noticeHtml(t, { level: "error", text: t("trk_scan_why_ended", { item }), how: t("trk_scan_fix_item") }) : noticeHtml(t, { level: "error", text: t("trk_scan_why_not_scannable", { step }), fix: { label: t("sc_change"), act: "sc:change" } });
    const ask = this.ask ? `<div class="sc-ask"><p><bdi dir="ltr">${esc(this.ask.code)}</bdi> · ${esc(step)}</p>${this.bad === "stop" ? noticeHtml(t, { level: "error", text: t("sc_stop"), how: t("fd_ask_manager") }) + btn("sc:next", t("trk_scan_fix_item")) : `<label class="fld" for="scCode"><span>${esc(t("sc_code"))}</span><input id="scCode" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-in="sc:code" data-sensitive aria-label="${esc(t("sc_code"))}" placeholder="••••" value="${esc(this.typed)}"></label>${this.bad ? noticeHtml(t, { level: "error", field: "scCode", text: t("sc_wrong"), how: t("fd_type_again") }) : ""}${btn("sc:code", t("trk_scan_go"), "save")}`}</div>` : "";
    return `<div class="sc"><p class="sc-now"><small>${esc(t(`trk_k_${c.kind}`))}</small><strong>${esc(step)}</strong><span>${esc(t("sc_count", { n: L.digits(this.count) }))}</span></p>${say}${ask || `<p class="big">${L.icon("ui-qr")}</p>`}${this.done.length && !this.ask ? `<ul class="sc-done" data-order="fixed" data-why="time_size">${this.done.map((x) => `<li>${L.icon("ui-check")}<bdi dir="ltr">${esc(x)}</bdi></li>`).join("")}</ul>` : ""}${btn("sc:change", t("sc_change"))}</div>`;
  }
}
