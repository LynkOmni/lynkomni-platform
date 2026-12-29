/** Sorting the inbox: which tab an email belongs under, and whose email comes first. It goes only by how an email was made and by what this person does with it,
 * works inside their own mailbox, and what they decide for a sender always wins. */
import type { Parcel } from "./parcel.js";
import { domainOf, plain } from "./address.js";

export const TABS = ["main", "updates", "offers", "social", "forums"] as const;
export type Tab = typeof TABS[number];
/** Places where people meet, by the domain they write from. */
const SOCIAL = ["facebookmail.com", "facebook.com", "instagram.com", "linkedin.com", "x.com", "twitter.com", "tiktok.com", "pinterest.com", "reddit.com", "redditmail.com", "snapchat.com", "discord.com", "discordapp.com", "tumblr.com", "quora.com", "meetup.com", "nextdoor.com", "vk.com", "weibo.com", "threads.net", "bsky.app", "mastodon.social", "twitch.tv", "youtube.com", "strava.com", "xing.com", "badoo.com", "tinder.com", "flickr.com", "medium.com"];
/** What someone wrote you on such a place is news from people; everything about an order or an account is an update, also from a shop. */
const ACCOUNT = /\b(order|orders|receipt|invoice|payment|paid|refund|shipp(ed|ing)|deliver(y|ed)|booking|booked|reservation|itinerary|ticket|statement|password|verif(y|ication)|security|sign-?in|log-?in|account|confirm(ed|ation)?|reminder|renew(al|s)?|subscription|expires?|due|code)\b|commande|facture|reçu|paiement|livraison|réservation|confirmation|mot de passe|compte|rappel|bestellung|rechnung|zahlung|lieferung|buchung|konto|passwort|pedido|factura|pago|envío|reserva|cuenta|contraseña|fatura|encomenda|pagamento|conta|ordine|fattura|spedizione|prenotazione|طلب|فاتورة|دفع|订单|发票|付款|заказ|счёт|оплата/iu;
const OFFER = /\b(\d{1,2}\s?% ?(off|de)|sale|deals?|offers?|discount|coupon|voucher|save (up|big|\d)|free shipping|last chance|only today|black friday|shop now|new arrivals?|limited time|exclusive)\b|soldes|promo(tion)?s?\b|réduction|remise|rabatt|angebot|gutschein|oferta|descuento|rebajas|desconto|sconto|offerta|تخفيض|عرض خاص|折扣|优惠|скидк|распродаж/iu;
export function tabOf(p: Pick<Parcel, "machine" | "from" | "subject" | "words" | "unsubscribe" | "forum">): Tab {
  if (p.machine === "" || p.machine === "bounce") return "main"; const d = domainOf(plain(p.from.address));
  if (SOCIAL.some((x) => d === x || d.endsWith("." + x))) return "social"; if (p.forum) return "forums";
  if (p.machine === "auto" || ACCOUNT.test(p.subject)) return "updates"; if (OFFER.test(p.subject)) return "offers";
  return p.unsubscribe && OFFER.test(p.words.slice(0, 4000)) ? "offers" : "updates";
}
/** What is known of a sender. `first` is what the person themselves said: 1 always first, -1 never, 0 nothing yet. */
export interface Liking { vip: boolean; went: number; came: number; opened: number; liked: number; first: number; known: boolean }
/** Whose email comes first: those the person writes to, marks or keeps in the address book; and no longer those they stopped opening. */
export function comesFirst(k: Liking | undefined, tab: string): boolean {
  if (!k) return false; if (k.first) return k.first > 0; if (k.vip) return true; if (tab !== "main") return false;
  if (k.came >= 10 && k.opened * 5 < k.came && k.went < 3) return false; return k.went > 0 || k.liked >= 2 || k.known;
}
