/** The kinds of desk a product has, for the made-up answers: the server's own list lies in group.ts, which no page takes along. */
import type { Desk } from "../group.js";
export const DESK_KINDS: readonly Desk[] = ["help", "security", "privacy", "press", "investors", "law", "copyright", "abuse"]; export const HOURS: Record<Desk, number> = { help: 4, security: 4, privacy: 72, press: 8, investors: 24, law: 24, copyright: 48, abuse: 24 };
