/** Alerts of the mail apps, on LynkOmni's own bell, banner, sounds and quiet hours (ts/src/notify.ts, ts/src/soundprefs.ts). They are built into the page, so nothing
 * else has to be running. An email never alerts twice, a sound is never the only sign, and a locked phone shows no name, subject or words of an email. */
import { AREA_ICON, badge, banner, bell, count, feelFor, whySheet, priorityOf, type Filter, type Line, type Priority } from "../../ts/src/notify.js";
import { MESSAGES } from "../../ts/src/parts.generated.js";
import { alertSounds, loadPrefs } from "../../ts/src/soundprefs.js";
import type { T } from "../../ts/src/shell.js";

export type MailAlert = "mail_new" | "mail_vip" | "mail_failed" | "mail_team" | "mail_sign_in" | "mail_file_seen";
const KINDS: Record<MailAlert, [string, Priority, string, boolean]> = { mail_new: ["mail", "normal", "opt_in", true], mail_vip: ["mail", "high", "opt_in", true], mail_team: ["mail", "normal", "opt_in", true], mail_failed: ["mail", "high", "transaction", false], mail_file_seen: ["mail", "low", "opt_in", true], mail_sign_in: ["security", "critical", "security", false] };
for (const [id, [area, priority, basis, off]] of Object.entries(KINDS)) (MESSAGES.kinds as Record<string, unknown>)[id] ??= { area, priority, basis, can_turn_off: off, lock_screen: "neutral", actions: [] };
AREA_ICON["mail"] = "ui-mail";
export interface AlertLook { alerts: "all" | "vip" | "none"; quiet: boolean; quiet_from: number; quiet_to: number; /** New emails wait outside the inbox until the quiet hours end. */ hold: boolean }
export const ALERT_LOOK: AlertLook = { alerts: "all", quiet: false, quiet_from: 21, quiet_to: 7, hold: true };
/** When the quiet hours that run now began and when they end, or null outside them. */
export function quietNow(l: AlertLook, now: Date): { from: number; to: number } | null { if (!isQuiet(l, now.getHours())) return null; const at = (h: number, d: number): number => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h).getTime(), from = at(l.quiet_from, 0) > now.getTime() ? at(l.quiet_from, -1) : at(l.quiet_from, 0), to = at(l.quiet_to, 0) > now.getTime() ? at(l.quiet_to, 0) : at(l.quiet_to, 1); return { from, to }; }
/** Whether this hour is inside the quiet hours, also when they pass midnight. */
export const isQuiet = (l: AlertLook, hour: number): boolean => l.quiet && l.quiet_from !== l.quiet_to && (l.quiet_from < l.quiet_to ? hour >= l.quiet_from && hour < l.quiet_to : hour >= l.quiet_from || hour < l.quiet_to);

export class Alerts {
  lines: Line[] = []; filter: Filter = "all"; opened = 0; private sound: AudioContext | null = null;
  constructor(private t: T, private icon: (id: string) => string, private when: (at: number) => string, private look: () => AlertLook) {}
  /** Adds one alert. It says whether to show a banner now; the same thing twice counts up on its own line instead of a second one. */
  add(kind: MailAlert, x: { title: string; body?: string; record?: string; at: number }): string {
    const l = this.look(), must = !KINDS[kind][3], urgent = priorityOf(kind) === "critical"; if (!must && (l.alerts === "none" || (l.alerts === "vip" && kind !== "mail_vip"))) return "";
    const same = x.record ? this.lines.find((y) => y.record === x.record && y.kind === kind) : undefined; if (same) { same.count = (same.count ?? 1) + 1; same.at = x.at; same.read = same.seen = false; } const line: Line = same ?? { nid: `${kind}-${this.lines.length}-${x.at}`, kind, ...x }; if (!same) this.lines.unshift(line); this.lines.length = Math.min(this.lines.length, 200);
    const quiet = isQuiet(l, new Date(x.at).getHours()) && !urgent && kind !== "mail_vip"; this.feel(kind, quiet); return quiet ? "" : banner(line, this.t, this.icon);
  }
  get unseen(): number { return count(this.lines); }
  get mark(): string { return badge(this.unseen); }
  html(): string { return bell(this.lines.map((l) => ({ ...l, record: undefined }) as Line), { filter: this.filter, lastOpened: this.opened, areas: [] }, this.t, this.icon, this.when); }
  why(id: string): string { const l = this.lines.find((x) => x.nid === id); return l ? whySheet(l, this.t, this.icon) : ""; }
  line(id: string): Line | undefined { return this.lines.find((x) => x.nid === id); }
  see(): void { for (const l of this.lines) l.seen = true; }
  /** An email read anywhere is read here too. */
  readMail(record: string): void { for (const l of this.lines) if (l.record === record) l.read = l.seen = true; }
  /** Rings and buzzes as LynkOmni does for this priority, by the person's own sound choice. A browser that hasn't been touched yet stays silent. */
  feel(kind: MailAlert, quiet: boolean): void {
    const p = loadPrefs(), f = feelFor(priorityOf(kind), { quiet, silent: false, lowData: false }); if (p.vibration && f.vibrate.length) try { navigator.vibrate?.(f.vibrate); } catch { /* no motor */ } if (!f.tones.length || !alertSounds(p, KINDS[kind][0]) || !(navigator.userActivation?.hasBeenActive ?? false)) return;
    try { const a = (this.sound ??= new AudioContext()); let at = a.currentTime; const loud = { low: 0.04, medium: 0.09, high: 0.18 }[p.volume]; for (const [hz, ms] of f.tones) { if (hz) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000); o.connect(g).connect(a.destination); o.start(at); o.stop(at + ms / 1000); } at += ms / 1000; } } catch { /* no sound here: the banner and the bell still say it */ }
  }
}
