/** Reading reviews and public questions on an item (catalog/market.v1.json talk). The Python reference is core/market_talk.py;
 *  contract/vectors/market.v1.json (talk) proves both agree. */
import { MARKET } from "./market.generated.js";
import { mkReviewProblem } from "./market.js";

const TALK = MARKET.talk;
export type MtSort = (typeof TALK.sorts)[number];
export interface MtReview { id: string; stars: number; at: number; pictures: number }
export interface MtAnswer { id: string; by: "shop" | "buyer"; text: string; at: number; mine?: boolean }
/** A public question. `mine`: the reader asked it; `may`: the reader can answer it; nobody sees who asked or who answered. */
export interface MtQuestion { id: string; text: string; at: number; answers: MtAnswer[]; mine?: boolean; may?: boolean }
export const mtSpread = (reviews: readonly { stars: number }[]): [number, number][] => Array.from({ length: MARKET.reviews.stars }, (_, i) => MARKET.reviews.stars - i).map((n) => [n, reviews.filter((r) => r.stars === n).length]);
/** The reviews a reader asked for, in order. Same stars: the newest first. */
export function mtPick(reviews: readonly MtReview[], sort: MtSort = "newest", stars = 0, pictures = false): string[] {
  const turn = sort === "highest" ? -1 : sort === "lowest" ? 1 : 0;
  return reviews.filter((r) => (!stars || r.stars === stars) && (!pictures || r.pictures > 0)).sort((a, b) => turn * (a.stars - b.stars) || b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((r) => r.id);
}
/** Why a question or an answer cannot be public, or null. */
export function mtWordsProblem(text: string, kind: "question" | "answer"): "short" | "long" | "contact_details" | null {
  const s = text.trim(), n = [...s].length; return n < (kind === "question" ? TALK.question.shortest : 1) ? "short" : n > TALK[kind].longest ? "long" : mkReviewProblem(1, s) === "contact_details" ? "contact_details" : null;
}
/** The answered ones first, then the rest; the newest first in each part. */
export const mtOrder = (q: readonly Pick<MtQuestion, "id" | "at" | "answers">[]): string[] => [...q].sort((a, b) => Number(!a.answers.length) - Number(!b.answers.length) || b.at - a.at || (a.id < b.id ? -1 : 1)).map((x) => x.id);
