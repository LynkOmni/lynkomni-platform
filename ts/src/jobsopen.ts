/** LynkJobs in the open (build section 8B): what anybody may read of a job without an account, and the same job as search engines
 *  and other job sites read it. The rules are catalog/jobs.v1.json "public". Nothing about who applied, who wrote it or which
 *  answer the business hopes for ever leaves here: every field is named one by one, never copied whole. */
import { JOBS } from "./jobs.generated.js";
import type { JbJob, JbPay, LiveJobs } from "./jobslive.js";
import type { LiveSeek } from "./jobseek.js";

export interface JoOpen { title: string; words: string; org: string; checked: boolean; client: string | null; kind: JbJob["kind"]; where: JbJob["where"]; country: string; town: string; pay: JbPay; must: string[]; nice: string[]; langs: string[]; hours: number | null;
  start: string | null; last: string; opened: string; places: number; asks: string[]; blind: boolean; permit: boolean; access: string[]; abroad: { from: string; says: Record<string, string>; lang: string } | null; answerDays: number; rate: number | null; stars: { all: number; from: number } | null }
/** open: everything; paused and ended: only that it is not taking people; none: as if it never was. */
export type JoPage = { state: "open"; job: JoOpen } | { state: "paused" | "ended"; title: string; org: string } | { state: "none" };

const seen = (H: LiveJobs, j: JbJob): boolean => j.opened !== null && j.state !== "removed" && !(j.staffFirst !== null && H.today() <= j.staffFirst);
export function joPage(H: LiveJobs, S: LiveSeek, id: string): JoPage {
  const j = H.job(id), o = j && H.org(j.org); if (!j || !o || !seen(H, j)) return { state: "none" };
  if (!S.open(j)) return { state: j.state === "paused" && j.last >= H.today() ? "paused" : "ended", title: j.title, org: o.name };
  const r = S.rating(j.org);
  return { state: "open", job: { title: j.title, words: j.words, org: o.name, checked: o.checked, client: j.client, kind: j.kind, where: j.where, country: j.country, town: j.town, pay: { ...j.pay }, must: [...j.must], nice: [...j.nice], langs: [...j.langs], hours: j.hours, start: j.start, last: j.last, opened: j.opened!,
    places: j.places, asks: j.asks.map((q) => q.text), blind: j.blind, permit: j.permit, access: [...j.access], abroad: j.abroad && { from: j.abroad.from, says: { ...j.abroad.says }, lang: j.abroad.lang }, answerDays: o.answerDays, rate: H.answerRate(j.org), stars: r && { all: r.all, from: r.from } } };
}
/** The other open jobs of the same business, the newest first. */
export function joMore(H: LiveJobs, S: LiveSeek, id: string): { id: string; title: string }[] {
  const j = H.job(id); if (!j || !seen(H, j)) return [];
  return H.jobs.filter((x) => x.org === j.org && x.id !== id && seen(H, x) && S.open(x)).sort((a, b) => (a.opened! < b.opened! ? 1 : a.opened! > b.opened! ? -1 : a.title < b.title ? -1 : 1)).slice(0, JOBS.public.more_most).map((x) => ({ id: x.id, title: x.title }));
}

/** Whole minor units as an exact written number: 1250 with two digits is "12.50". Never a float. */
export function joWritten(minor: number, digits: number): string { const s = String(minor).padStart(digits + 1, "0"); return digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s; }
/** The job as search engines and other job sites read it (the open JobPosting words), or null when it is not open. The pay is left out where
 *  it has no word there (paid by the piece); it is still on the page. ref: the job's public id, once there is one. */
export function joPosting(p: JoPage, digits: (currency: string) => number, ref: string | null = null, url: string | null = null): Record<string, unknown> | null {
  if (p.state !== "open") return null; const j = p.job, P = JOBS.public, unit = (P.posting_units as Record<string, string>)[j.pay.per], d = digits(j.pay.currency), home = j.where === "remote";
  return { "@context": "https://schema.org", "@type": "JobPosting", title: j.title, description: j.words, datePosted: j.opened, validThrough: `${j.last}T23:59:59Z`, employmentType: P.posting_kinds[j.kind], totalJobOpenings: j.places, directApply: true,
    hiringOrganization: { "@type": "Organization", name: j.client ?? j.org }, ...(ref ? { identifier: { "@type": "PropertyValue", name: "LynkOmni", value: ref } } : {}), ...(url ? { url } : {}),
    ...(home ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: j.country } } : { jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: j.town, addressCountry: j.country } } }),
    ...(unit ? { baseSalary: { "@type": "MonetaryAmount", currency: j.pay.currency, value: { "@type": "QuantitativeValue", unitText: unit, ...(j.pay.min === j.pay.max ? { value: joWritten(j.pay.min, d) } : { minValue: joWritten(j.pay.min, d), maxValue: joWritten(j.pay.max, d) }) } } } : {}),
    ...(j.must.length ? { skills: j.must.join(", ") } : {}), ...(j.hours !== null ? { workHours: String(j.hours) } : {}), ...(j.start ? { jobStartDate: j.start } : {}) };
}
/** The same words safe inside a page's script tag: nothing typed by a business can end the tag. */
export const joScript = (x: Record<string, unknown>): string => JSON.stringify(x).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
