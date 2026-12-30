/** A page that only one of the two apps has. It is written in that app's own folder and put in when its page is made; here stands only the place where it goes. */
import type { Bag } from "./app.js"; import type { Answer, Ask } from "./door.js"; import type { SampleDoor } from "./sample.js";
export interface OwnPage { icon: string; title: string; open(at: HTMLElement, bag: Bag, ask: Ask, to: { done(): void; mail(at: string): void; firm(domain: string): void; security(): void }): void }
export const OWN: { page: OwnPage | null; /** Made-up answers, for a preview. */ sample: ((name: string, a: Record<string, unknown>, door?: SampleDoor) => Answer | null) | null } = { page: null, sample: null };
