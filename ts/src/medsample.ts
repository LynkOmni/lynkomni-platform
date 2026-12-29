/** Sample tests for the practice screens only (MED): never medical advice. In a real laboratory every range, limit and time is handed in by
 *  its own laboratory lead (catalog/health.v1.json handed_in), and nothing here is used. */
import type { MedLimits } from "./medcare.js";
import type { MedTest } from "./medlab.js";
import type { MedHomeRule } from "./medhomes.js";

export const MED_SAMPLE_TESTS: readonly MedTest[] = [
  { id: "glucose", unit: "mg/dL", places: 0, usual: { low: 70, high: 100 }, possible: { low: 10, high: 900 }, control: { low: 90, high: 110 }, control_minutes: 1440, minutes: 60, jump: 150 },
  { id: "haemoglobin", unit: "g/dL", places: 1, usual: { low: 120, high: 160 }, possible: { low: 20, high: 250 }, control: { low: 135, high: 145 }, control_minutes: 1440, minutes: 90, jump: 30 },
  { id: "potassium", unit: "mmol/L", places: 1, usual: { low: 35, high: 50 }, possible: { low: 10, high: 120 }, control: { low: 40, high: 44 }, control_minutes: 1440, minutes: 60, jump: 15 },
];
export const MED_SAMPLE_LIMITS: MedLimits = { potassium: { low: 30, high: 60 }, haemoglobin: { low: 70 } };
export const medSampleTest = (id: string): MedTest => MED_SAMPLE_TESTS.find((x) => x.id === id) ?? MED_SAMPLE_TESTS[0]!;
/** Sample rules for home visits (medhomes.ts): the signs, dates and waits of a real place come from its ministry and clinical lead. */
export const MED_SAMPLE_HOMES: MedHomeRule = { signs: [{ id: "wake", who: "all" }, { id: "breath", who: "all" }, { id: "feed", who: "child" }, { id: "fits", who: "child" }, { id: "bleed", who: "pregnant" }, { id: "head", who: "pregnant" }], child_days: 1826, visit_days: 30, retry: 720, look_again: 1440, back_after: 2880, vaccines: [{ vaccine: "Measles", dose: 1, day: 270 }, { vaccine: "Measles", dose: 2, day: 450 }], gap_days: 28 };
/** A talk for the listening card of the demo: no microphone is used there. In one sentence the two listeners differ, as they do in real life. */
export const MED_SAMPLE_TALK: Readonly<Record<string, readonly { who: "person" | "clinician"; text: string; other?: string }[]>> = {
  en: [{ who: "person", text: "I have had a cough for three days." }, { who: "person", text: "I have no fever." }, { who: "person", text: "It gets worse at night.", other: "It gets worse at nine." }, { who: "clinician", text: "Drink a lot of water and rest." }, { who: "clinician", text: "Please come back in two weeks." }],
  fr: [{ who: "person", text: "Je tousse depuis trois jours." }, { who: "person", text: "Je n'ai pas de fièvre." }, { who: "person", text: "C'est pire la nuit.", other: "C'est pire à midi." }, { who: "clinician", text: "Buvez beaucoup d'eau et reposez-vous." }, { who: "clinician", text: "Revenez dans deux semaines." }],
};
