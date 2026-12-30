/** Two soft notes when the person's own ticket is called (LynkQueue's page on a phone). Off with the person's own switch; the call always shows in
 *  words too, so a sound is never the only sign. catalog/sounds.v1.json: queue_my_turn. */
import { loadPrefs } from "./soundprefs.js";
export function callSound(): void {
  const p = loadPrefs(); if (!p.notification_sounds) return;
  try { if (p.vibration) navigator.vibrate?.([120, 80, 120]); } catch { /* no vibration here */ }
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), now = ac.currentTime, loud = { low: 0.08, medium: 0.2, high: 0.4 }[p.volume];
    for (const [i, f] of [660, 880].entries()) { const o = ac.createOscillator(), g = ac.createGain(), at = now + i * 0.22; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.22); }
  } catch { /* no sound on this device: the page still says it in words */ }
}
