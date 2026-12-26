/** Speech for LynkAssist's chat (catalog/rian-speech.v1.json), the port of what a page needs of core/rian_speech.py: which languages may be spoken in,
 *  which figures of a heard text a person looks at, and the sound itself as 16-bit samples, 16,000 a second. It stays in memory and is gone once heard. */
import { RIAN_SPEECH } from "./rianspeech.generated.js";
import { openMicrophone } from "./permissions.js";
export const RJ_SECONDS = 40;                                                 // what the link to a shop's own computer carries at once (services/rian_host.py)
/** Whether a language passed its trial on enough real recordings; until then the microphone is not shown. */
export const rjMayHear = (lang: string): boolean => (RIAN_SPEECH.open as readonly string[]).includes(lang);
/** Every figure of a heard text, as [start, end]: a person looks at them before it is sent. */
export function rjLookAt(heard: string): [number, number][] { return [...heard.matchAll(/\p{Nd}(?:[\p{Nd}.,'\u2019\u00a0\u202f:/-]*\p{Nd})?/gu)].map((m) => [m.index, m.index + m[0].length]); }
/** Sound between -1 and 1 as whole 16-bit samples. */
export function rjSamples(x: Float32Array): Int16Array { return Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)))); }
export interface RjListening { stop: () => Promise<Int16Array>; drop: () => void }
/** Listens until stop() or drop(). The person has said yes on the shared card first (ts/src/permissions.ts). null: no microphone here. */
export async function rjListen(): Promise<RjListening | null> {
  const stream = await openMicrophone(); if (!stream || typeof MediaRecorder === "undefined") { stream?.getTracks().forEach((x) => x.stop()); return null; }
  const rec = new MediaRecorder(stream), got: Blob[] = [], end = (): void => stream.getTracks().forEach((x) => x.stop()); rec.ondataavailable = (e) => { got.push(e.data); }; rec.start();
  const done = new Promise<void>((ok) => { rec.onstop = () => ok(); });
  return {
    drop: () => { if (rec.state !== "inactive") rec.stop(); end(); got.length = 0; },
    stop: async () => {
      if (rec.state !== "inactive") rec.stop(); await done; end(); const c = new AudioContext({ sampleRate: RIAN_SPEECH.rate });
      try { const b = await c.decodeAudioData(await new Blob(got).arrayBuffer()); return rjSamples(b.getChannelData(0).subarray(0, RJ_SECONDS * RIAN_SPEECH.rate)); } catch { return new Int16Array(0); } finally { void c.close(); }
    },
  };
}
