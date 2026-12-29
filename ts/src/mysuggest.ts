/** Suggested connections on a person's own service pages (catalog/suggest.v1.json, blueprint 113; build table 113.4): the shared card
 *  after the person's own finished work, and "What else works with this?" at the end. One host for the whole account, so one card a day
 *  and three a week hold over every page together. Drawn only by ts/src/suggestview.ts, never while buying, paying or searching. */
import { SuggestHost, sgCardHtml, sgPanelHtml, type SgLook } from "./suggestview.js";

export class MySuggest {
  readonly host: SuggestHost;
  constructor(today: number, on: readonly string[], private readonly look: () => SgLook) { this.host = new SuggestHost(today, on, "household"); }
  /** The end of one service's first page. `counts` is the person's own finished work for each link, never an estimate. */
  end(service: string, counts: Record<string, number>): string {
    const place = `mine-${service}`, L = this.look(); this.host.card(place, service, "after_save", "owner", counts);
    return sgCardHtml(this.host, place, L, counts) + sgPanelHtml(this.host, service, L, counts);
  }
  act(a: string): boolean { return this.host.act(a, this.look().online); }
}
