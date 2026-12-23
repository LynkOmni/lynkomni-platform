// LynkAssist's answers to product questions on the website (catalog/automations.v1.json sales-questions, build section 5).
// A port of services/site_automations.py answer; both must agree with contract/vectors/sales-ask.v1.json. It only finds which
// product a question names or whether a person should answer; prices and pages are read by the page from its own data. The
// question is never kept.
export interface SaSales { larger_buyer: { people: number; places: number }; hand_over_page: string; next_pages: string[] }
export interface SaWords { family: string; words: string[] }
export interface SaAnswer { kind: "hand_over" | "product" | "not_sure"; family: string | null; reason: string | null; page: string | null; next: string[] | null }

/** The one product a question names, or null. A word inside a longer matched word does not count, and two are never guessed between. */
export function saMatch(words: SaWords[], question: string): string | null {
  const q = question.toLowerCase(), hits: [string, string][] = [];
  for (const p of words) for (const w of p.words) if (w && q.includes(w.toLowerCase())) hits.push([w.toLowerCase(), p.family]);
  const fams: string[] = [];
  for (const [w, fam] of hits) {
    if (hits.some(([o]) => w !== o && o.includes(w))) continue;
    if (!fams.includes(fam)) fams.push(fam);
  }
  return fams.length === 1 ? fams[0]! : null;
}
/** Why this visitor is a larger buyer, or null. Sizes are numbers the visitor gave, never guessed from words. */
export function saLarger(s: SaSales, question: string, people: number | null = null, places: number | null = null): string | null {
  if (Number.isInteger(people) && people! >= s.larger_buyer.people) return "people";
  if (Number.isInteger(places) && places! >= s.larger_buyer.places) return "places";
  return question.toLowerCase().includes("enterprise") ? "asked" : null;
}
export function salesAnswer(s: SaSales, words: SaWords[], question: string, people: number | null = null, places: number | null = null): SaAnswer {
  const why = saLarger(s, question, people, places);
  if (why) return { kind: "hand_over", family: null, reason: why, page: s.hand_over_page, next: null };
  const fam = saMatch(words, question);
  return fam ? { kind: "product", family: fam, reason: null, page: null, next: null } : { kind: "not_sure", family: null, reason: null, page: null, next: [...s.next_pages] };
}
