/** The page behind the sign (LynkCCTV; catalog/cctv.v1.json requests; improvement 30): somebody who was filmed reads who films, why and
 *  how long video is kept, asks for their own video or to have it removed, and follows the answer with a code only they have. The
 *  site makes the copy: only that person can be seen in it, everybody else is blurred. Nobody needs an account, the page never says
 *  where a camera hangs, and what the person wrote about themself is deleted when it is no longer needed. */
import { CCTV_RULES } from "./cctv.generated.js";
import type { CmRes, LiveCameras } from "./camlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const CV_V = CCTV_RULES.requests, vNo = (why: string): CmRes => ({ ok: false, why });
export interface CvAsk { request: string; code: string; wear: string; /** The language they wrote in. */ lang: string; places: string[]; pack: string | null; until: number; opened: number[]; asked: number; over: number | null; gone: boolean }
export interface CvState { kind: "see" | "remove"; state: "asked" | "done" | "refused" | "taken_back"; due: number; answer: string; left: number; video: boolean; until: number }
/** What a site tells everybody it films: never a camera, a place of one or a number of them. */
export interface CvSign { who: string; why: string; contact: string; keep_days: number; answer_days: number; places: { id: string; name: string }[]; /** Number plates are read here. */ plates: boolean; /** False at a gate without cameras of its own: nobody is filmed and there is no video to ask for. */ films: boolean }

export class LiveVisitor {
  asks: CvAsk[] = []; signs: Record<string, { who: string; why: string; contact: string; places: { id: string; name: string; cameras: string[] }[] }> = {};
  private gates: Record<string, { who: string; why: string; contact: string }> = {};
  constructor(private readonly cams: LiveCameras, private readonly now: () => number, private readonly code: () => string) {}
  private key(c: string): string { return shaHex(sha256(shaUtf8(c.replace(/[\s-]/g, "").toUpperCase()))); }
  private find(c: string): CvAsk | undefined { const k = this.key(c); return this.asks.find((a) => a.code === k && !a.gone); }

  /** The owner writes what the sign says. A place is a word people know ("the entrance"); which cameras see it is never shown. */
  setSign(site: string, x: { who: string; why: string; contact: string; places: { id: string; name: string; cameras: string[] }[] }, by: string): CmRes {
    if (!this.cams.site(site)) return vNo("no_site"); if (!this.cams.may(by, "manage")) return vNo("not_allowed"); if (!x.who.trim() || !x.contact.trim()) return vNo("name_missing"); if (!x.why.trim()) return vNo("reason_missing");
    if (!x.places.length || x.places.some((p) => !p.name.trim() || !p.cameras.length || p.cameras.some((c) => this.cams.camera(c)?.site !== site))) return vNo("no_camera"); this.signs[site] = { ...x, places: x.places.map((p) => ({ ...p, cameras: [...p.cameras] })) }; return { ok: true, id: site };
  }
  /** A gate that reads number plates tells who is responsible and why, on the same page, when no camera of its own films there. */
  setGate(site: string, x: { who: string; why: string; contact: string }): void { this.gates[site] = { ...x }; }
  sign(site: string): CvSign | null { const s = this.signs[site], g = this.gates[site]; if (!s && g) return { ...g, keep_days: 0, answer_days: 0, places: [], plates: true, films: false }; return s ? { who: s.who, why: s.why, contact: s.contact, keep_days: this.cams.keepDays(site), answer_days: this.cams.law.request_days ?? CV_V.days_default, places: s.places.map((p) => ({ id: p.id, name: p.name })), plates: this.cams.has("plates"), films: true } : null; }

  /** Asking: where, when, and what helps to find them. The code is given once and kept only as its fingerprint. */
  ask(site: string, x: { kind: "see" | "remove"; places: readonly string[]; start: number; end: number; wear: string; lang?: string }): CmRes & { code?: string } {
    const s = this.signs[site], T = this.now(), wear = x.wear.trim(); if (!s) return vNo("no_site"); const L = s.places.filter((p) => x.places.includes(p.id)); if (!L.length || L.length !== x.places.length) return vNo("no_camera");
    if (![x.start, x.end].every((n) => Number.isSafeInteger(n) && n > 0) || x.end <= x.start || x.start > T || x.end - x.start > CV_V.span_max_s) return vNo("times"); if (wear.length < CV_V.wear_least || wear.length > CV_V.wear_most) return vNo("wear");
    if (x.start < T - this.cams.keepDays(site) * 86_400) return vNo("deleted"); const code = this.code().replace(/[\s-]/g, "").toUpperCase(); if (code.length < CV_V.code_length || this.asks.some((a) => a.code === this.key(code))) return vNo("code");
    const r = this.cams.ask({ site, kind: x.kind, cameras: [...new Set(L.flatMap((p) => p.cameras))], start: x.start, end: Math.min(x.end, T) }); if (!r.ok) return r;
    this.asks.push({ request: r.id!, code: this.key(code), wear, lang: x.lang ?? "en", places: [...x.places], pack: null, until: 0, opened: [], asked: T, over: null, gone: false }); return { ok: true, id: r.id!, code };
  }
  /** What the person sees with their code. */
  look(code: string): CvState | null {
    const a = this.find(code), r = a && this.cams.requests.find((q) => q.id === a.request); if (!a || !r) return null;
    return { kind: r.kind, state: a.over !== null && r.state === "asked" ? "taken_back" : r.state, due: r.due, answer: r.answer, left: r.left, video: !!a.pack && this.now() < a.until, until: a.until };
  }
  /** They changed their mind: the request ends and what they wrote is deleted at once. */
  takeBack(code: string): CmRes { const a = this.find(code), r = a && this.cams.requests.find((q) => q.id === a.request); if (!a || r?.state !== "asked" || a.over !== null) return vNo("ended"); a.over = this.now(); a.wear = ""; return { ok: true, id: a.request }; }

  /** True once the person took this request back. */
  dropped(request: string): boolean { return this.asks.some((a) => a.request === request && a.over !== null) && this.cams.requests.find((r) => r.id === request)?.state === "asked"; }

  /** For the staff who look for them: what they wrote, while the request is open. */
  open(site: string, by: string): { request: string; wear: string; places: string[]; due: number }[] {
    if (!this.cams.may(by, "decide")) return []; return this.asks.filter((a) => a.over === null && !a.gone).flatMap((a) => { const r = this.cams.requests.find((q) => q.id === a.request && q.site === site && q.state === "asked"); return r ? [{ request: r.id, wear: a.wear, places: a.places.map((p) => this.signs[site]?.places.find((x) => x.id === p)?.name ?? p), due: r.due }] : []; });
  }
  /** The copy goes to the person: blurred, with nobody clear but the one a member of staff picked, only from the time and places asked. */
  give(request: string, pack: string, words: string, by: string): CmRes {
    const a = this.asks.find((q) => q.request === request && !q.gone), r = this.cams.requests.find((q) => q.id === request), p = this.cams.packs.find((q) => q.id === pack); if (!a || a.over !== null || r?.state !== "asked" || r.kind !== "see") return vNo("no_request"); if (!p) return vNo("no_pack");
    if (!p.blur || p.clear_why) return vNo("others_seen"); if (!p.only.trim()) return vNo("nobody_picked"); if (p.start < r.start || p.end > r.end || p.cameras.some((c) => !r.cameras.includes(c))) return vNo("more_than_asked"); if (!this.cams.genuine(p)) return vNo("video_changed");
    const d = this.cams.answer(request, true, words, by); if (!d.ok) return d; a.pack = pack; a.until = this.now() + CV_V.link_hours * 3_600; a.over = this.now(); return { ok: true, id: pack };
  }
  /** Another answer in words: nothing found, not possible and why, or removed. A yes to a wish to see video is only `give`. */
  reply(request: string, yes: boolean, words: string, by: string): CmRes & { left?: number } {
    const a = this.asks.find((q) => q.request === request && !q.gone), r = this.cams.requests.find((q) => q.id === request); if (!a || a.over !== null || !r) return vNo("no_request"); if (yes && r.kind === "see") return vNo("no_pack"); const d = this.cams.answer(request, yes, words, by); if (d.ok) a.over = this.now(); return d;
  }
  /** Watching it: every time is written down, and the link ends. */
  watch(code: string): CmRes { const a = this.find(code); if (!a?.pack || this.now() >= a.until) return vNo("ended"); a.opened.push(this.now()); return { ok: true, id: a.pack }; }
  /** Once a day: what people wrote about themselves goes when it is not needed any more. */
  tidy(): number { let n = 0; for (const a of this.asks) if (a.over !== null && !a.gone && this.now() >= a.over + CV_V.after_days * 86_400) { a.wear = ""; a.code = ""; a.gone = true; n++; } return n; }
}
