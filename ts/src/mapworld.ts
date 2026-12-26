/** The ground every service's map stands on (MAP): the same countries, towns, main roads and streets as LynkMap's own page, opened once and
 *  shared by every map of a page; the person's own choices for maps, kept once for all of them; and a larger town found by its exact name.
 *  A real app gets its areas from LynkOmni's map store; these pages carry the same sample. */
import { MapLand } from "./mapplace.js";
import type { MlSource } from "./mapplace.js";
import { MS_NAMES, MS_PICTURES, MS_ROADS, MS_STREETS, MS_TOWNS, MS_WORLD } from "./mapsample.generated.js";
import { keepValue, keptValue } from "./storage.js";
import type { LocPlace } from "./location.js";

const MW_KEY = "lynkomni.map.v1", MW_TOWN_SIZE = 100;
export const mwSource = (): MlSource => ({ world: MS_WORLD, towns: MS_TOWNS, names: MS_NAMES, roads: MS_ROADS, streets: MS_STREETS, made: "2026-12-24" });
let mwOne: MapLand | null = null, mwTowns: Map<string, LocPlace | null> | null = null;
export const mwLand = (): MapLand => (mwOne ??= new MapLand(mwSource(), () => null));
export const mwPictures = (): Readonly<Record<string, string>> => MS_PICTURES;

/** The areas kept for no internet: one list for every map of the device. */
const MW_AREAS = "lynkomni.map.areas.v1";
export const mwAreas = (): string | null => keptValue(MW_AREAS);
export const mwKeepAreas = (v: string): void => { keepValue(MW_AREAS, v === "[]" ? null : v); };

/** The country the business works in, for the distances on its maps; the page says it once, and until then kilometres are used. */
let mwCc: () => string = () => "";
export const mwCountry = (from?: () => string): string => { if (from) mwCc = from; return mwCc(); };

/** The person's own choices for maps (colours, distances, aids, voice): one key for every map of every service. */
export function mwKept(k: string): string | null { try { return (JSON.parse(keptValue(MW_KEY) ?? "{}") as Record<string, string | null>)[k] ?? null; } catch { return null; } }
export function mwKeep(k: string, v: string | null): void { let was: Record<string, string | null> = {}; try { was = JSON.parse(keptValue(MW_KEY) ?? "{}") as Record<string, string | null>; } catch { /* starts again */ } if (v === null) delete was[k]; else was[k] = v; keepValue(MW_KEY, Object.keys(was).length ? JSON.stringify(was) : null); }

/** A larger town written exactly like this; null when there is none, or more than one with the same name. */
export function mwTown(name: string): LocPlace | null {
  if (!mwTowns) { mwTowns = new Map(); for (const t of mwLand().towns) if (t.size >= MW_TOWN_SIZE) { const k = t.name.toLowerCase(); mwTowns.set(k, mwTowns.has(k) ? null : t.at); } }
  return mwTowns.get(name.normalize("NFKC").trim().toLowerCase()) ?? null;
}
