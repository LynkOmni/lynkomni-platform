import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nightVolume, pickSound, recipeProblems, soundForMessage, soundProblem, withSet } from "../src/sounds.js";
import type { SoundPick, SoundPrefsFor, SoundRecipe, SoundSet } from "../src/sounds.js";
import { alike, applyRecipe, changePitch, changeSpeed, joinSounds, lessNoise, loudnessDb, peakDb, soundMs, soundPicture, toRate, toneControl, trimSilence, vibrationFrom, wavFile } from "../src/soundedit.js";

interface Vec { choices: SoundPick[]; problems: [number, string, string | null][]; prefs: SoundPrefsFor[]; pick: { prefs: number; group: string; kind: string | null; service: string | null; person: string | null; have: string[] | null; out: unknown }[];
  message: { prefs: number; kind: string; quiet: boolean; in_use: boolean; out: unknown }[]; recipes: SoundRecipe[]; recipe: [number, number, string[]][] }
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/sounds.v1.json`, "utf8")) as Vec;
const R = 44100;
const tone = (hz: number, ms: number, vol = 0.5): Float32Array => Float32Array.from({ length: Math.round((R * ms) / 1000) }, (_, i) => vol * Math.sin((2 * Math.PI * hz * i) / R));
const quiet = (ms: number): Float32Array => new Float32Array(Math.round((R * ms) / 1000));
const hzOf = (x: Float32Array): number => { let n = 0; const a = Math.floor(x.length * 0.2), b = Math.floor(x.length * 0.8); for (let i = a; i < b; i++) if ((x[i - 1] as number) < 0 && (x[i] as number) >= 0) n++; return (n * R) / (b - a); };
const near = (a: number, b: number, by: number, why = ""): void => assert.ok(Math.abs(a - b) <= by, `${why} ${a} is not within ${by} of ${b}`);

test("the sound of a message agrees with the Python reference", () => {
  for (const [i, g, out] of V.problems) assert.equal(soundProblem(V.choices[i] as SoundPick, g), out, `${i} ${g}`);
  for (const p of V.pick) assert.deepEqual(pickSound(V.prefs[p.prefs] as SoundPrefsFor, p.group, p), p.out, JSON.stringify(p));
  for (const m of V.message) assert.deepEqual(soundForMessage(V.prefs[m.prefs] as SoundPrefsFor, m.kind, { quiet: m.quiet, inUse: m.in_use }), m.out, JSON.stringify(m));
  for (const [i, n, out] of V.recipe) assert.deepEqual(recipeProblems(V.recipes[i] as SoundRecipe, n), out, `${i} ${n}`);
});
test("the device's own sound comes first, and danger can be changed but never silenced", () => {
  assert.deepEqual([pickSound({}, "orders").id, pickSound({}, "danger").id, pickSound({}, "call").id], ["notification", "alarm", "ringtone"]);
  const all: SoundPrefsFor = { all: { source: "silent" } };
  assert.equal(pickSound(all, "orders").source, "silent");
  assert.equal(pickSound(all, "danger").source, "device"); assert.equal(pickSound(all, "security").fallback, "never_silent");
});
test("a sound that is gone falls back to the device's own, never to silence", () => {
  const p = pickSound({ group: { orders: { source: "file", id: "x" } } }, "orders", { have: [] });
  assert.deepEqual([p.source, p.id, p.fallback], ["device", "notification", "gone"]);
});
test("crop, cut and join are exact and the original never changes", () => {
  const x = joinSounds([tone(440, 1000), tone(880, 1000), tone(1320, 1000)]), before = x.slice();
  assert.equal(soundMs(x), 3000);
  near(hzOf(applyRecipe(x, { start_ms: 1000, end_ms: 2000 })), 880, 4);
  const y = applyRecipe(x, { cuts: [[1000, 2000]] });
  assert.equal(soundMs(y), 2000); near(hzOf(y.slice(y.length / 2)), 1320, 6);
  assert.deepEqual(x, before);
});
test("silence goes, loudness is even, and louder never crackles", () => {
  assert.ok(Math.abs(soundMs(trimSilence(joinSounds([quiet(700), tone(500, 400), quiet(900)]))) - 460) <= 12);
  for (const v of [0.02, 0.2, 0.9]) near(loudnessDb(applyRecipe(tone(600, 1500, v), { even: true })), -16, 0.6, `volume ${v}`);
  const loud = applyRecipe(tone(600, 1500, 0.9), { gain_db: 24 });
  assert.ok(peakDb(loud) <= -0.99, `the ceiling holds: ${peakDb(loud)}`);
  const burst = joinSounds([tone(300, 300, 0.1), tone(300, 50, 1), tone(300, 600, 0.1)]), kept = applyRecipe(burst, { gain_db: 6 });
  assert.ok(peakDb(kept) <= -0.99); near(peakDb(kept.slice(-4000)), -14, 0.5, "the quiet part keeps its own level");
});
test("speed changes the length and not the pitch; pitch changes the pitch and not the length", () => {
  const x = tone(440, 2000);
  for (const pct of [50, 80, 150, 200]) { const y = changeSpeed(x, pct); near(soundMs(y), 200000 / pct, 2); near(hzOf(y), 440, 5, `${pct} %`); }
  for (const h of [-12, -5, 7, 12]) { const y = changePitch(x, h); assert.equal(y.length, x.length); near(hzOf(y), 440 * 2 ** (h / 12), 440 * 2 ** (h / 12) * 0.02, `${h} half tones`); }
});
test("bass, middle and treble move only their own part", () => {
  const at = (hz: number, o: object): number => loudnessDb(toneControl(tone(hz, 600, 0.2), o)) - loudnessDb(tone(hz, 600, 0.2));
  near(at(60, { bass: 12 }), 12, 1); near(at(6000, { bass: 12 }), 0, 0.5); near(at(1500, { middle: -9 }), -9, 0.5); near(at(14000, { treble: 6 }), 6, 0.7); near(at(200, { treble: 6 }), 0, 0.3);
});
test("steady noise between the words is turned down and the words stay", () => {
  let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const x = joinSounds([quiet(600), tone(700, 600, 0.5), quiet(600), tone(700, 600, 0.5), quiet(600)]).map((v) => v + rnd() * 0.04), y = lessNoise(x);
  const gap = (s: Float32Array): number => loudnessDb(s.slice(R * 1.4, R * 1.75)), word = (s: Float32Array): number => loudnessDb(s.slice(R * 0.7, R * 1.1));
  assert.ok(gap(x) - gap(y) > 12, `the gap is only ${gap(x) - gap(y)} dB quieter`); near(word(y), word(x), 0.5, "the word");
});
test("the picture, the vibration, the file and any rate", () => {
  const x = joinSounds([tone(500, 300, 0.8), quiet(200), tone(500, 300, 0.8)]);
  const pic = soundPicture(x, 8); assert.ok(pic.length === 8 && (pic[0] as number) >= 79 && pic[4] === 0 || (pic[3] as number) <= 80);
  assert.deepEqual(vibrationFrom(x), [300, 200, 300]); assert.deepEqual(vibrationFrom(quiet(500)), []);
  const f = wavFile(x), v = new DataView(f.buffer); assert.equal(new TextDecoder().decode(f.slice(0, 4)), "RIFF"); assert.equal(v.getUint32(24, true), R); assert.equal(f.length, 44 + x.length * 2);
  near(hzOf(toRate(Float32Array.from({ length: 96000 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000)), 48000)), 440, 3);
});
test("two sounds that are alike are told apart from two that are not", () => {
  assert.ok(alike(tone(800, 700), tone(810, 720)) > 85); assert.ok(alike(tone(800, 700), tone(300, 700)) < 60); assert.equal(alike(tone(800, 300), tone(800, 900)), 0);
});
test("ready sets and softer at night agree with core/sounds.py; danger always sounds and is never softened", () => {
  const W = V as unknown as { night: [number, string, number, number][]; sets: [number, SoundSet, SoundPrefsFor][]; prefs: SoundPrefsFor[] };
  for (const [v, g, h, want] of W.night) assert.equal(nightVolume(v, g, h), want, `${v} ${g} ${h}`);
  for (const [i, n, want] of W.sets) { const got = withSet(W.prefs[i]!, n); assert.deepEqual(got, want); if (i === 0) for (const g of ["danger", "security"]) assert.equal(soundProblem(got.group![g]!, g), null, `${n} ${g}`); }
  assert.deepEqual([nightVolume(100, "orders", 23), nightVolume(100, "danger", 23)], [50, 100]);
});
