/** The LynkSaver orbit (SAVER parts 9b and 9c): the one picture of LynkSaver on every page, in three sizes. Large: the glowing number
 *  with a planet for each paid plan. Small: the number with the real saving, in the top bar. Line: words only, where nothing may move.
 *  A plan is a real button, so touch, mouse, keys and screen readers do the same. It draws after the page is ready, one orbit moves at
 *  a time, and it stands still when hidden, in light mode, on a low battery and for people who ask for less motion.
 *  The figures come from the host (ts/src/saver.ts); nothing is worked out here. */
export interface ObPlan { id: string; name: string; tier: 0 | 1 | 2; tierName: string; price: number; colour: number; mark?: string; ends?: string }
export interface ObView { count: number; price: number; normal: number; saved: number; percent: number; next: { more: number; up_to_bps: number } | null; most: number; state?: "late" | "going_down" | "landing" | "paused"; until?: string; then?: number }
export interface ObHost {
  t: (k: string, v?: Record<string, string | number>) => string;
  money: (n: number) => string; pct: (n: number) => string; num: (n: number) => string;
  plans: () => readonly ObPlan[]; view: () => ObView; without: (id: string) => number;
  best?: () => (ObPlan & { adds: number }) | null; steps: readonly (readonly [number, number])[];
  /** light mode, a low battery, or the person's own "Keep it still" */
  still: () => boolean; edit?: boolean; keepStill?: boolean;
}
const obEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const OB_ORBITS = [[.98, .36, -.14], [.88, .36, .17], [.93, .36, .02]] as const;
const OB_FULL = Math.PI * 2, OB_LIGHT_MS = 120_000;

/** The heading, always with the name's number and the real saving; before the second plan "up to". */
export function obTitle(h: ObHost, short = false): string {
  const v = h.view(), up = h.pct(v.most / 100);
  if (v.count < 1) return h.t(short ? "sb_short_zero" : "sb_zero", { pct: up });
  if (v.count < 2 || v.saved <= 0) return h.t(short ? "sb_short_one" : "sb_one");
  return short ? h.t("sb_short_on", { pct: h.pct(v.percent) }) : h.t("sb_on", { n: h.num(v.count), amount: h.money(v.saved), pct: h.pct(v.percent) });
}
export function orbNext(h: ObHost): string {
  const v = h.view();
  if (v.state === "late") return h.t("sb_late", { date: v.until ?? "", amount: h.money(v.saved) });
  if (v.state === "going_down") return h.t("sb_going", { amount: h.money(v.saved), date: v.until ?? "", then: h.money(v.then ?? 0) });
  if (v.state === "landing") return h.t("sb_landing", { date: v.until ?? "" });
  if (v.state === "paused") return h.t("sb_paused");
  if (v.count < 1) return h.t("sb_first", { pct: h.pct((h.steps[0]?.[1] ?? 0) / 100) });
  return v.next ? h.t("sb_next", { pct: h.pct(v.next.up_to_bps / 100) }) : h.t("sb_top");
}
/** Five pieces of a ring round the number: one lights up for each step. */
const obRing = (count: number, of: number): string => `<svg class="ob-ring" viewBox="0 0 100 100" aria-hidden="true">${Array.from({ length: of }, (_, k) => { const a = -Math.PI / 2 + (k * OB_FULL) / of + .1, b = a + OB_FULL / of - .2, p = (x: number): string => `${(50 + 46 * Math.cos(x)).toFixed(2)} ${(50 + 46 * Math.sin(x)).toFixed(2)}`; return `<path class="${k < count ? "on" : ""}" d="M${p(a)}A46 46 0 0 1 ${p(b)}"/>`; }).join("")}</svg>`;
const obCore = (h: ObHost): string => { const v = h.view(); return `<span class="ob-core${v.count ? " lit" : ""}">${obRing(v.count, h.steps.length + 1)}<b>${obEsc(h.num(v.count))}</b></span>`; };
const obPaths = (n: number): string => Array.from({ length: Math.max(1, Math.min(3, n || 3)) }, (_, k) => `<i class="ob-path p${k}${n ? "" : " empty"}"></i>`).join("");

/** The small orbit: one button, the same corner of the top bar on every page. */
export function orbitSmallHtml(h: ObHost, open: boolean): string {
  const p = h.plans().slice(0, 8);
  return `<button type="button" class="ob-small" data-act="ob:panel" aria-expanded="${open}" aria-controls="obPanel" aria-label="${obEsc(obTitle(h))}"><span class="ob-mini" data-ob="small" aria-hidden="true">${obPaths(p.length)}${p.map((x, i) => `<i class="ob-dot c${x.colour} t${x.tier}" data-obp="${obEsc(x.id)}" data-k="${i}"></i>`).join("")}${obCore(h)}<i class="ob-light"></i></span><span class="ob-words" data-names="off"><small>LynkSaver</small><strong>${obEsc(obTitle(h, true))}</strong></span></button>`;
}
/** Words only, for a footer, a side bar, a bill or a screen where nothing may move. */
export const orbitLineHtml = (h: ObHost): string => `<p class="ob-line">${obEsc(obTitle(h))}</p>`;
/** The large orbit with its planets; each is a button. */
export function orbitLargeHtml(h: ObHost, o: { said?: string; heading?: "h2" | "h3" } = {}): string {
  const p = h.plans(), b = h.best?.() ?? null, H = o.heading ?? "h2", v = h.view();
  const planet = (x: ObPlan, i: number): string => `<button type="button" class="ob-planet c${x.colour} t${x.tier}${x.ends ? " ends" : ""}" data-obp="${obEsc(x.id)}" data-k="${i}" data-act="ob:plan:${obEsc(x.id)}" aria-label="${obEsc(`${x.name} ${x.tierName}, ${h.money(x.price)}${x.ends ? `, ${h.t("sb_ends", { date: x.ends })}` : ""}`)}"><span class="ob-ball">${x.mark ?? ""}</span><span class="ob-name" aria-hidden="true">${obEsc(x.name)}${x.ends ? `<em>${obEsc(h.t("sb_ends", { date: x.ends }))}</em>` : ""}</span></button><i class="ob-spark c${x.colour}" data-obs="${obEsc(x.id)}" aria-hidden="true"></i>`;
  return `<div class="ob-large"><div class="ob-stage" data-ob="large" role="group" aria-label="${obEsc(h.t("sb_pic"))}">${obPaths(p.length)}${p.map(planet).join("")}${b ? `<button type="button" class="ob-planet ob-ghost c${b.colour}" data-obp="+${obEsc(b.id)}" data-k="ghost" data-act="ob:add:${obEsc(b.id)}" aria-label="${obEsc(h.t("sb_adds", { plan: b.name, price: h.money(b.adds) }))}"><span class="ob-ball" aria-hidden="true">+</span><span class="ob-name" aria-hidden="true">${obEsc(b.name)}</span></button>` : ""}${obCore(h)}<i class="ob-light"></i></div>
    <div class="ob-cap"><${H} data-names="off">${obEsc(obTitle(h))}</${H}><p>${obEsc(orbNext(h))}</p><p class="ob-said" role="status">${o.said ? obEsc(o.said) : ""}</p>${v.count < 2 ? `<p class="ob-not">${obEsc(h.t("sb_not_savings"))}</p>` : ""}</div></div>`;
}
/** What tapping a planet says. */
export function obPlanSays(h: ObHost, id: string): string {
  const x = h.plans().find((p) => p.id === id);
  return x ? h.t("sb_plan_says", { plan: `${x.name} ${x.tierName}`, price: h.money(x.price), rest: h.money(h.without(id)) }) : "";
}
/** The panel that opens from the small orbit (10.7): the same on every device; without the picture in light mode and offline. */
export function orbitPanelHtml(h: ObHost, o: { try?: string } = {}): string {
  const v = h.view(), p = h.plans(), row = (a: string, b: string, c = ""): string => `<div class="ob-row${c}"><span>${obEsc(a)}</span><strong>${obEsc(b)}</strong></div>`;
  return `<section class="ob-panel" id="obPanel" aria-label="LynkSaver"><div class="ob-phead"><h2 data-names="off">${obEsc(obTitle(h))}</h2><button type="button" class="ob-x" data-act="ob:close" aria-label="${obEsc(h.t("sb_close"))}">×</button></div><p>${obEsc(orbNext(h))}</p>
    <ol class="ob-steps" data-order="fixed" data-why="steps">${[[1, 0] as const, ...h.steps].map(([n, bps], i) => `<li class="${i < v.count ? "on" : ""}"><b>${obEsc(h.num(n))}${i === h.steps.length ? "+" : ""}</b><span>${bps ? obEsc(h.t("sb_up_to", { pct: h.pct(bps / 100) })) : "–"}</span></li>`).join("")}</ol>
    ${p.length ? `<ul class="ob-list" data-order="fixed" data-why="steps">${p.map((x) => `<li><i class="ob-key c${x.colour}" aria-hidden="true"></i><span><strong>${obEsc(x.name)}</strong> ${obEsc(x.tierName)}${x.ends ? `<small>${obEsc(h.t("sb_ends", { date: x.ends }))}</small>` : ""}</span><span>${obEsc(h.money(x.price))}</span>${h.edit ? `<button type="button" class="ob-x" data-act="ob:drop:${obEsc(x.id)}" aria-label="${obEsc(h.t("sb_remove", { plan: x.name }))}">×</button>` : ""}</li>`).join("")}</ul>
    ${v.saved > 0 ? row(h.t("sb_normal"), h.money(v.normal)) + row(h.t("sb_saved"), h.money(v.saved)) : ""}${row(h.t("sb_month"), h.money(v.price), " ob-sum")}
    ${v.saved > 0 ? `<details class="ob-why"><summary>${obEsc(h.t("sb_why"))}</summary><p>${obEsc(h.t("sb_why_text", { n: h.num(v.count), normal: h.money(v.normal), pct: h.pct((h.steps.filter((s) => v.count >= s[0]).pop()?.[1] ?? 0) / 100), amount: h.money(v.saved), real: h.pct(v.percent), price: h.money(v.price) }))}</p></details>` : ""}` : `<p>${obEsc(h.t("sb_line"))}</p>`}
    <p class="ob-not">${obEsc(h.t("sb_not_savings"))}</p><button type="button" class="ob-go" data-act="${obEsc(o.try ?? "ob:try")}">${obEsc(h.t("sb_try"))}</button>${h.keepStill === undefined ? "" : `<label class="ob-still"><input type="checkbox" data-act="ob:still"${h.keepStill ? " checked" : ""}> ${obEsc(h.t("sb_still"))}</label>`}</section>`;
}

/** Moves whatever orbit is on the page. Call wire(root) after every draw; planets go on from where they were. */
export class OrbitMotion {
  private at = new Map<string, number>(); private grown = new Map<string, number>(); /** Placed just before the page is painted: measuring in the middle of a draw made every press wait for a second layout. */ private soon = 0; private run = 0; private lit = 0; private last = 0; private root: ParentNode | null = null;
  constructor(private still: () => boolean) { if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => this.kick()); }
  wire(root: ParentNode): void { this.root = root; this.soon ||= requestAnimationFrame(() => { this.soon = 0; this.place(0, undefined, true); setTimeout(() => this.place(0)); }); this.kick(); if (!this.lit) this.light(); }
  /** The quiet ring of light: when the page opens, after a change, and then at most once in two minutes, never while somebody types. */
  light(): void { this.lit = Date.now(); if (this.calm()) return; for (const e of this.shown()) { const l = e.querySelector<HTMLElement>(".ob-light"); if (l) { l.classList.remove("go"); void l.offsetWidth; l.classList.add("go"); } } }
  private calm(): boolean { return this.still() || matchMedia("(prefers-reduced-motion: reduce)").matches; }
  private shown(): HTMLElement[] {
    const all = [...(this.root?.querySelectorAll<HTMLElement>("[data-ob]") ?? [])].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
    const big = all.filter((e) => e.dataset.ob === "large"); return big.length ? big.slice(0, 1) : all.slice(0, 1);
  }
  private kick(): void { if (this.run || document.hidden || this.calm()) return; this.last = 0; const step = (now: number): void => { this.run = 0; if (document.hidden || this.calm()) return; const e = this.shown(); if (now - this.last >= 30) { this.place(this.last ? Math.min(100, now - this.last) / 1000 : 0, e); this.last = now; }
      const busy = document.activeElement?.matches("input,textarea,[contenteditable]") ?? false; if (Date.now() - this.lit > OB_LIGHT_MS && !busy) this.light();
      if (e.length) this.run = requestAnimationFrame(step); else setTimeout(() => this.kick(), 600); }; this.run = requestAnimationFrame(step); }
  private sizes = new Map<string, [number, number]>();
  /** known: use the size this orbit had before; it is measured again right after the page is painted, when measuring costs nothing. */
  private place(dt: number, only?: HTMLElement[], known = false): void {
    for (const e of only ?? [...(this.root?.querySelectorAll<HTMLElement>("[data-ob]") ?? [])]) {
      const kind = e.dataset.ob ?? "", had = this.sizes.get(kind); if (known && !had) continue; const [W, H] = known ? had! : [e.clientWidth, e.clientHeight], big = kind === "large"; if (!W) continue; this.sizes.set(kind, [W, H]);
      const all = [...e.querySelectorAll<HTMLElement>("[data-obp]")], n = all.length, slim = W < 560, rx = big ? Math.min(W / 2 - 46, 310) : W * .46, high = (k: number): number => (big ? (slim ? H * .37 : Math.min(rx * OB_ORBITS[k % 3]![1], H * .33)) : W * .2);
      e.querySelectorAll<HTMLElement>(".ob-path").forEach((x, k) => { x.style.width = `${(2 * rx * OB_ORBITS[k % 3]![0]).toFixed(0)}px`; x.style.height = `${(2 * high(k)).toFixed(0)}px`; });   // the drawn path is the one the planets follow
      for (const x of all) {
        const id = `${e.dataset.ob}:${x.dataset.obp}`, ghost = x.dataset.k === "ghost", k = ghost ? n - 1 : Number(x.dataset.k), home = (k * OB_FULL) / Math.max(1, n);
        let a = this.at.get(id) ?? home; if (dt) { a += dt * .42; const want = (this.at.get(`${e.dataset.ob}:0`) ?? 0) + home; a += Math.atan2(Math.sin(want - a), Math.cos(want - a)) * Math.min(1, dt * 3); } this.at.set(id, a);
        const g = this.calm() ? 1 : Math.min(1, (this.grown.get(id) ?? 0) + dt * 2.2); this.grown.set(id, g);
        const o = OB_ORBITS[k % 3]!, ry = high(k), tilt = o[2] * (big && slim ? .4 : 1), far = 2 - g, turn = big && !slim ? a + .2 * Math.sin(2 * a) : a, ex = Math.cos(turn) * rx * o[0] * far, ey = Math.sin(turn) * ry * far, X = ex * Math.cos(tilt) - ey * Math.sin(tilt), Y = ex * Math.sin(tilt) + ey * Math.cos(tilt), z = Math.sin(a);
        x.style.transform = `translate(-50%,-50%) translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) scale(${((1 + z * .2) * Math.max(.2, g)).toFixed(3)})`; x.style.zIndex = z < 0 ? "1" : "3"; x.style.opacity = String(Math.min(1, g + .2));
        const s = big ? e.querySelector<HTMLElement>(`[data-obs="${CSS.escape(x.dataset.obp!)}"]`) : null; if (s) { const f = this.calm() ? .45 : (a * 1.1) % 1; s.style.transform = `translate(-50%,-50%) translate(${(X * (1 - f)).toFixed(1)}px,${(Y * (1 - f)).toFixed(1)}px)`; }
      }
      if (dt) { const z = `${e.dataset.ob}:0`; this.at.set(z, (this.at.get(z) ?? 0) + dt * .42); }
    }
  }
}
