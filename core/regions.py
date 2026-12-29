"""Country configuration, geo resolution and feature flags.
Add a country by adding one entry. No code changes elsewhere."""
import os
import pathlib

SERVICES = ["pos", "accountant", "invoicing", "crm", "inventory", "dashboard", "intelligence", "payments",
            "recovery", "paylinks", "loyalty", "marketplace", "financing", "protection", "chat", "ads", "vcard", "registration",
            "agent", "collection", "delivery", "movement", "vehicle_data", "monitoring", "transport_data", "satellite", "iot_sim",
            "attendance", "queue", "survey", "people_messages", "survey_voice", "survey_rewards",
            "voting", "vote_identity", "vote_seal", "vote_post", "vote_mirror", "files", "sign_identity", "sign_qualified", "file_scan", "booking", "exchange",
            "hr_checks", "tenant_screening", "exam_boards", "notary", "pensions", "deposit_protection", "rent_insurance", "property_listings",
            "job_listings", "employer_of_record", "employment_services", "work_hold", "queue_video", "jobs_video",
            "chat_channels", "chat_calls", "pay_in_parts", "listing_sync", "outside_warehouses", "shop_plugins", "transport_bills", "government_fees",
            "betting", "phone_owner_match", "age_id_check", "outside_sign_in",
            "travel_flights", "travel_stays", "travel_cars", "travel_activities", "travel_rail", "travel_esim", "travel_cover",
            "travel_partner_pay", "supplier_screening", "payroll_engine", "bank_feeds", "weather_data", "drone_zones", "vehicle_register", "document_reading", "tax_filing", "mail_calendar", "official_warnings", "traffic_data",
            "campaign_email", "campaign_text", "ads_outside", "check_identity", "check_registry", "check_bank_account", "data_copy", "cloud_events", "app_charges", "toll_network", "emission_register"]
# LYNKQUEUE: "queue_video" (being served by video, through the partner of the ledger item live_video); the queue itself needs no partner. LYNKJOBS: "jobs_video" (an interview by video) goes through the same partner.
# LYNKJOBS (section 8B): "work_hold" (the licensed partner that holds each part of freelance work until it is accepted; the client pays its fee,
# shown first) is off until one is signed in the country (services/six_partners.py); agreeing, delivering and shift work go on without it.
# LYNKADS (owner, 2026-12-25): "ads_outside" (adverts on Facebook, Google, TikTok and the other outside platforms, in the business's own
# account there) is off until a platform is signed (services/ad_platforms.py); adverts inside LynkOmni keep their own flag "ads".
# GATE UPDATE (blueprint 90, section 9): "toll_network" (one tag on other operators' toll roads) and "emission_register" (a vehicle's
# official emission class) are LynkGate's partner parts, off until signed in the country (services/gate_partners.py); every gate and car
# park works without them, and a zone keeps its own list of classes meanwhile.
# CAMPAIGNS (enterprise step 11, 2026-12-23): "campaign_email" and "campaign_text" (the partners that send a business's own marketing
# messages; the business pays) are off until one is signed in the country (services/campaign_partners.py); in-app messages work everywhere.
# LYNKID (section 7, 2026-12-24): "data_copy" (a copy of the person's own data sent to their own cloud storage; nobody pays, the storages' own
# interfaces are free) is off until the application is approved (services/data_copy_partners.py); downloading works everywhere meanwhile.
# CHECK UPDATE (blueprint 117, 2026-12-24): "check_identity", "check_registry" and "check_bank_account" (LynkCheck's licensed partners; whoever
# needs the check pays, shown first) are off until one is signed in the country (services/check_partners.py); LynkCheck's own steps, papers,
# tickets, labels and codes work everywhere meanwhile.
# TAX FILING (enterprise step 11, 2026-12-23): "tax_filing" (the tax authority's own filing connection or a certified filing partner; the
# business pays its fee, shown first or inside its plan) is off until one is signed in the country (services/tax_filing_partners.py);
# returns are prepared, agreed with the books, reviewed and printed everywhere meanwhile, and the business files them itself.
# EMAIL AND CALENDAR (enterprise step 11, 2026-12-23): "mail_calendar" (a person's own mailbox and calendar at their provider, each with
# its own consent; nobody pays, the providers' own interfaces are free) is off until the application is approved
# (services/mail_calendar_partners.py); the deal room's notes, tasks and planned meetings work everywhere meanwhile.
# BANK FEEDS (enterprise step 11, 2026-12-22): "bank_feeds" (the authorised account information provider that brings statement lines in
# under the business's own consent at its bank; the business pays its fee, shown first or inside its plan) is off until one is signed
# in the country (services/bank_feed_partners.py); statement files work everywhere meanwhile.
# LOCATION UPDATE (section 7B, lane M4): "official_warnings" (flood, storm, fire and other warnings from the national services that
# publish them in the open Common Alerting Protocol, read by core/hazards.py) is a partner part of "movement" too, off until its
# connection is agreed; without it LynkSentry says that nothing has come in, never that there is no danger.
# MAP (section 7B): "traffic_data" (live speeds by road for LynkMap from a traffic partner) is off until one is signed in the country; the
# map shows the speeds learned from LynkOmni's own vehicles meanwhile, and says so where nobody passed.
# CHECK UPDATE (blueprint 117, section 7B, lane M4): "vehicle_register" (is a vehicle in the business's name and not reported stolen) is
# off until an official register or its licensed partner is signed in the country (services/vehicle_checks.py).
# LOCATION UPDATE (section 7B, lane M4): "weather_data" (wind and wave forecasts for voyages and flights) and "drone_zones" (official
# no-fly zones for drones) are partner parts of "movement", off until signed (services/movement_partners.py). Without them a
# skipper or pilot types nothing in: the weather and the zones simply show as unknown.
# DOCUMENT READING (enterprise step 11, 2026-12-23): "document_reading" (the partner that reads a photo or PDF of a supplier's bill into
# suggested fields; the business pays its fee, shown first or inside its plan) is off until one is signed in the country
# (services/document_reading_partners.py); typing a bill and importing a file work everywhere meanwhile.
# APP CHARGES (build section 11, 2026-12-24): "app_charges" (paying for an app on LynkHub: the licensed merchant of record sells it, takes the
# payment and pays its developer) is off until one is signed in the country (services/hub_money.py); a price is agreed meanwhile, never charged.
# PAYROLL (enterprise step 5b, 2026-12-09): "payroll_engine" (the validated country payroll engine or licensed payroll partner that
# gives tax and social contributions; the business pays its fee, shown first or inside its plan) is off until one is signed in the
# country (services/payroll_partners.py); meanwhile the sandbox engine shows the steps with made-up rates, labelled Sample.
# SOURCING (enterprise step 4c, 2026-12-09): "supplier_screening" (the partner that checks a registering supplier against sanctions
# and watch lists; the business that asks pays its fee, shown first) is off until a partner is signed in the country
# (services/sourcing_partners.py); meanwhile an owner records the check by hand with a reason.
# PROFILE AND BRAND UPDATE (owner 2026-12-01): pictures are LynkOmni's own work (its own storage and its own safety scan in
# services/images.py), never a partner, so they are on in every country and are not a service here.
# TRAVEL BOOKING (owner 2026-12-01, master blueprint 64.12): flights, stays, cars, activities, rail and bus, travel eSIMs and travel
# cover inside LynkBooking each need their supplier, and every order LynkOmni approves needs the fraud partner; each stays off until
# signed in the country (services/travel_partners.py). Money: the airline, hotel or supplier takes the traveller's card (option A);
# where it cannot, "travel_partner_pay" (a licensed payment or travel partner that holds the money, option B). LynkOmni never holds it.
# NEUTRAL AGE GATE (2026-11-26): "age_id_check" (the licensed identity partner that clears a wrong under-age answer at sign-up; the
# person pays its fee, shown first) is off until a partner is signed in the country (services/age_partners.py).
# SECTION 4C point 4 (2026-11-26): "phone_owner_match" (the mobile network's KYC Match and SIM Swap for the phone owner check) is off
# until a network is signed in the country (services/phone_owner_partners.py); meanwhile the ID document check is used.
# BETTING UPDATE (2026-11-24, master blueprint section 86): "betting" (the betting counter at an agent point) needs a licensed betting
# operator per country and the lawyer's check of the country's law, and stays off until both are done (services/betting_partners.py).
# SERVICES UPDATE (67.18, section 4 row 67.17): the partner parts of the improved services, each off until its partner is signed
# (services/services_partners.py). Delivery firms use "delivery"; phone wallets come through the card issuer ("vcard").
# SIX SERVICES UPDATE (69.13, section 4 row 69.14): the six services' partner parts, each off until its partner is signed (services/six_partners.py).
# EXCHANGE UPDATE (2026-11-18, section 4 step E4b): "exchange" (LynkExchange conversions and transfers) needs a licensed currency or
# money-transfer partner per country and stays off until it is signed (services/exchange_partners.py; practice mode works everywhere).
# BOOKING UPDATE (2026-11-18, section 4 step E4a): "booking" (LynkBooking with direct listings) needs no partner and is on everywhere;
# partner supply, pay later and cancellation cover join with their own partner parts in their build sections (8 and 9).
# SIX SERVICES UPDATE (2026-11-18, section 4 step E3): "files" (LynkFiles' document engine) needs no partner and is on everywhere.
# Its partner parts are off until signed: "sign_identity" (identity-checked signatures), "sign_qualified" (qualified signatures)
# and "file_scan" (scanning office files and archives) (services/files_partners.py).
# VOTE UPDATE (2026-11-18, section 4 step E2): "voting" (LynkVote) needs no partner and is on everywhere. Its partner parts are off until
# signed: "vote_identity" (national identity connectors), "vote_seal" (the trust-service seal on results) and "vote_post" (printing and
# postal ballots) (services/vote_partners.py).
# NEW UPDATE 4 (2026-11-11): "attendance" (LynkAttend), "queue" (LynkQueue) and "survey" (LynkSurvey) need no partner and are on
# everywhere. Their partner parts are off until signed: "people_messages" (text and USSD), "survey_voice" (voice calls) and
# "survey_rewards" (reward and panel payments) (services/people_partners.py).
# NEW UPDATE 1 (2026-11-10), LOCATION UPDATE (2026-11-26): "movement" is the shared location core of LynkMotion, LynkTrace, LynkGuard and LynkSentry. It needs no partner (the phone is the
# tracker, maps are LynkOmni's own), so it is on everywhere. Its partner parts are off until signed: "vehicle_data" (connected cars),
# "monitoring" (24/7 monitoring centres), "transport_data" (ship and flight data), "satellite" (satellite messaging), "iot_sim" (tracker
# data plans). Partner carriers use "delivery"; the insurer pack uses "protection" (insurance).
# Live by default = Phase 1. The rest are built but OFF until a country integrates them.
# "accountant" is LynkAcc, "invoicing" LynkInv (issuing works without a provider; being paid uses "paylinks"), "crm" LynkCRM.
# "registration" is Start a business (N14, build section 2): a government gateway or bank in the Partner Hub; off until one is signed.
# "agent" (agent point services), "collection" (collection point and partner finance) and "delivery" (N8 partner deliveries) are build
# section 3: every one needs a licensed partner per country and stays off until it is signed; own riders and pickup codes never need one.
DEFAULT_FLAGS = {s: s in ("pos", "accountant", "invoicing", "crm", "inventory", "dashboard", "intelligence", "chat", "movement",
                                "attendance", "queue", "survey", "voting", "files", "booking") for s in SERVICES}

import json, glob
def _load_packs():
    """Country packs are JSON files shared by every language (contract/country-packs). Adding XX.json is the whole job of adding a country."""
    d, packs = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "country-packs"), {}
    for f in sorted(glob.glob(os.path.join(d, "*.json"))):
        p = json.loads(pathlib.Path(f).read_text()); p["bbox"] = tuple(p["bbox"]) if p.get("bbox") else None; p.setdefault("flags", {}); packs[p["code"]] = p
    return packs
_PACKS = _load_packs()
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "countries.v1.json"), encoding="utf-8") as _f:
    _COUNTRY_LIST = json.load(_f)["countries"]      # every ISO country: names in every interface language, currencies, time zones, official languages (tools/country_packs.py)
def countries_list(): return _COUNTRY_LIST
GENERIC = _PACKS.pop("XX")
COUNTRIES = _PACKS

def country(code):
    return COUNTRIES.get((code or "").upper(), GENERIC)

def business_currency(book_currency=None, code=None):
    """A business's currency: its books' own when kept, else its country's (the pack), else the one named fallback when neither is
    known. The Python twin of ts/src/glcore.ts businessCurrency; never type a currency in its place (tests/test_country_defaults.py)."""
    from core.money import CURRENCIES, FALLBACK_CURRENCY
    if book_currency in CURRENCIES:
        return book_currency
    pack = COUNTRIES.get((code or "").upper())
    return (pack or {}).get("currency") or FALLBACK_CURRENCY


def resolve_country(lat=None, lon=None, hint=None):
    """Explicit choice (hint) always wins. Otherwise the smallest matching bounding box.
    Boxes are CRUDE and overlap at borders: replace with a real geo lookup (and keep the merchant's
    explicit choice as the source of truth) before relying on this for tax or payments."""
    if hint and hint.upper() in COUNTRIES:
        return hint.upper()
    if lat is None or lon is None:
        return None
    hits = [(abs((c["bbox"][1] - c["bbox"][0]) * (c["bbox"][3] - c["bbox"][2])), k)
            for k, c in COUNTRIES.items() if c["bbox"] and c["bbox"][0] <= lat <= c["bbox"][1] and c["bbox"][2] <= lon <= c["bbox"][3]]
    return min(hits)[1] if hits else None

def ui_language(code):
    """The interface language a country opens in: its first official language that the interface supports, else the pack's fallback.
    The person can change it with one tap; a country's own language arrives with its wave (design/fonts/language_waves.v1.json)."""
    p = country(code)
    if p.get("ui_language"): return p["ui_language"]
    return _COUNTRY_LIST.get((code or "").upper(), {}).get("ui_language") or (p.get("languages") or ["en"])[0]

def enabled(code, service):
    if os.environ.get("LYNK_MODE") == "sandbox":  # dev: everything on, providers are simulators
        return True
    on = {**DEFAULT_FLAGS, **country(code)["flags"]}.get(service, False)
    if on:   # a flag alone is not enough: the providers the service needs must be signed for this country (providers/registry.v1.json)
        from providers import ready
        on = ready(service, (code or "").upper())[0]
    return on
