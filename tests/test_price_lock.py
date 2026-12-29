"""Prices are LOCKED (version 3, 2026-11-08; BOOKING UPDATE 2026-11-18 set the LynkBooking membership to $0/$1.99/$3.99/$7.99 and locked the LynkBooking business tiers and commission: LynkStat $0/$12/$29/$79 took over LynkDash, LynkOps $0/$20/$49/$129 with four services; version 2 was 2026-11-07, version 1 2026-11-06). This test pins every standard USD price. To change a price on purpose:
change services/billing.py, change LOCKED_PRICES below, re-run finance/revenue_model.py (tests/test_revenue_model.py
pins its output), then update the blueprint (pricing tables, LynkSuite table, revenue model parts E, F and G), the
project status doc and CLAUDE.md in the same task."""
import json
import os
import unittest

from services import billing

LOCKED_PRICES = {
    "lynkpos": (0, 15, 35, 89), "lynkacc": (0, 6, 19, 49), "lynkinv": (0, 7, 19, 48), "lynkcrm": (0, 6, 19, 49),
    "lynkops": (0, 21, 51, 133), "lynkstock": (0, 3, 9, 22), "lynkrewards": (0, 3, 9, 22),
    "lynkstat": (0, 12, 29, 79), "lynkgrow": (0, 4, 12, 32), "lynkchat": (0, 4, 11, 27),
    "lynkassist": (0, 6, 15, 35), "lynkvcard": (0, 4, 12, 30),
    "lynkdev": (0, 500, 2500, 15000), "lynkbooking": (0, 1.99, 3.99, 7.99), "lynkessential": (0, 2.99, 5.99, 11.99),
    "lynksuite": (0, 32, 81, 205),
    "lynkguard": (0, 15, 49, 149),                                         # NEW UPDATE 1, 2026-11-10 (kept by the LOCATION UPDATE)
    # LOCATION UPDATE, owner approved 2026-11-26 (blueprint 91.6): LynkMotion's three ladders replace its $0/$9/$29/$79
    "lynkmotion_land": (0, 15, 49, 149), "lynkmotion_sea": (0, 19, 69, 199), "lynkmotion_air": (0, 29, 99, 299),
    "lynktrace": (0, 9, 29, 79), "lynksentry": (0, 9, 29, 79),
    # CCTV UPDATE and GATE UPDATE, owner approved 2026-11-26 (blueprint 89.6 and 90.5)
    "lynkcctv": (0, 19, 59, 149), "lynkgate": (0, 29, 89, 249),
    "lynkattend": (0, 49.5, 95, 179), "lynkqueue": (0, 55, 115, 249), "lynksurvey": (0, 59, 155, 249),   # NEW UPDATE 4, 2026-11-11
    # Section 4 part 1b, 2026-11-19 (owner approved 2026-11-18; blueprint 65.6, 68.11 and 69.11)
    "lynkexchange": (0, 9, 29, 79), "lynkvote": (0, 9, 29, 99), "lynkhr": (0, 9, 29, 79), "lynkproject": (0, 5, 15, 39),
    "lynkschool": (0, 19, 55, 139), "lynkproperty": (0, 9, 29, 79), "lynkfiles": (0, 4, 11, 29), "lynkjobs": (0, 15, 45, 129),
    # Section 4 part 1d, 2026-11-19 (owner "Price rise agreed", blueprint 78.12 and 78.18): LynkSchool Pro $55 (was $49) and Max $139
    # (was $129); the new LynkAcademy family
    "lynkacademy": (0, 19, 49, 129),
    # BETTING UPDATE, 2026-11-24 (owner "Apply all improvements", blueprint 86): LynkBet per shop, add-on outside LynkSuite
    "lynkbet": (0, 7, 19, 45),
    # CHECK UPDATE, owner approved 2026-12-23 (blueprint 117.13): LynkCheck per organisation, outside LynkSuite
    "lynkcheck": (0, 9, 29, 79),
    # MAP, owner approved and locked 2026-12-24: LynkMap per organisation, free for people, outside LynkSuite
    # SUPPORT, owner locked 2026-12-25: a business's own help desk, outside LynkSuite, the same LynkChat plan inside
    "lynksupport": (0, 15, 49, 149),
    "lynkmap": (0, 9, 29, 79),
    # MED, owner approved and locked 2026-12-24: LynkMedix per organisation; patients and insurance members never pay
    "lynkmedix_care": (0, 19, 59, 149),
    "lynkmedix_cover": (0, 19, 59, 149),
    "lynkmedix_supply": (0, 19, 59, 149),
}
# Section 4 part 1b (owner approved 2026-11-18): what each tier includes, every extra, the levels, the fees and the bundles.
LOCKED_NEW_FAMILIES = {
    "exchange_part_bps": (50, 40, 30, 20), "exchange_people": (1, 3, 10, None), "exchange_batch_payees": (0, 50, 1000, None),
    "exchange_scheduled": (1, 10, None, None), "exchange_rate_alerts": (3, 25, None, None),
    "exchange_levels": ((0, 50), (100_000, 40), (1_000_000, 30), (10_000_000, 20)), "exchange_crypto_referral_cents": 200,
    "vote_voters": (100, 1000, 10000, 100000), "vote_extra_1000_voters_cents": (None, 300, 200, 100), "vote_contest": (500, 10),
    "vote_government_guide_cents": 10, "vote_bundle": (("lynkattend", "lynkqueue", "lynksurvey", "lynkbooking"), 2000),
    "hr_staff": (5, 50, 250, 1000), "hr_extra_100_cents": (None, 400, 400, 400),
    "project_members": (5, 25, 100, 500), "project_extra_50_cents": (None, 300, 300, 300),
    "school_learners": (100, 500, 2500, 10000), "school_extra_500_cents": (None, 500, 500, 500),
    "property_units": (5, 50, 250, 1000), "property_extra_100_cents": (None, 500, 500, 500),
    "docs_storage_gb": (5, 100, 500, 2048), "docs_signatures": (5, 50, 500, None), "docs_extra_100_gb_cents": (None, 200, 200, 200),
    "jobs_open_jobs": (2, 10, 50, None), "jobs_extra_open_job_cents": (None, 300, 300, 300),
    "jobs_pass": (("free", "plus", "pro", "max"), (0, 1.99, 3.99, 7.99)), "jobs_featured_week_cents": 500, "jobs_freelance_bps": 500,
    "six_bundle_bps": 2000,
    "verified_school_free": {"lynkschool": ("plus", {"learners_included": 500}), "lynkvote": ("plus", {"voters_per_vote": 1000})},
    # Section 4 part 1d (blueprint 78.12, 78.17): LynkAcademy's units and extras, and the LynkAcademy tier each LynkSchool tier includes
    "academy_learners": (10, 50, 250, 1000), "academy_extra_100_cents": (None, 500, 500, 500), "academy_own_courses": (3, None, None, None),
    "school_includes_academy": {"plus": "plus", "pro": "pro", "max": "max"},
}
# NEW UPDATE 4 (owner locked 2026-11-11, blueprint 63.5): what each paid tier includes, the price of each extra, and the bundle discount.
LOCKED_PEOPLE = {"attend_people": (15, 50, 50, 50), "attend_extra_person_cents": (None, 150, 250, 400),
                 "queue_places": (1, 5, 5, 5), "queue_extra_place_cents": (None, 1000, 2000, 4000), "queue_extra_1000_tickets_cents": 200,
                 "survey_creators": (1, 5, 5, 5), "survey_extra_creator_cents": (None, 1000, 2500, 4000), "survey_extra_1000_answers_cents": 100,
                 "bundle_discount_bps": 2000}
# LOCATION UPDATE (owner approved 2026-11-26, blueprint 91.6): units included and the price of each extra, the LynkMotion area
# discount and the four-product discount; LynkGuard's vehicles are unchanged. CCTV and Gate (89.6 and 90.5): cameras, lanes,
# extras, all-day recording, the toll share and the discounts.
LOCKED_MOVEMENT = {"land": ((3, 10, 50, 250), (None, 200, 150, 100)), "sea": ((1, 3, 20, 100), (None, 500, 300, 200)),
                   "air": ((1, 3, 15, 75), (2, 10, 100, None), (None, 900, 600, 400)),
                   "trace": ((100, 1000, 10000, 100000), (None, None, None, 1)), "sentry_seats": (0, 1, 5, 25),
                   "guard_extra_asset_cents": (None, None, 150, 100), "guard_assets": (1, 3, 25, 100),
                   "area_bps": {2: 1500, 3: 2500}, "pair_bps": 1500, "many_bps": 2000}
LOCKED_SECURITY = {"cctv": ((4, 16, 64, 256), (None, 100, 100, 100), (1, 3, 10, None), (1, 7, 30, 90)),
                   "gate": ((1, 4, 12, None), (None, 500, 600, None), (1, 2, 10, None), (3, 12, 36, 84)),
                   "fees": {"cctv_all_day_7_days_cents": 200, "cctv_all_day_30_days_cents": 400, "cctv_all_day_90_days_cents": 900,
                            "gate_toll_share_bps": 50, "gate_toll_share_above_bps": 30, "gate_toll_above_usd_per_month": 1_000_000},
                   "discounts": {"cctv_with_gate": 2000, "cctv_with_station_property_school": 1500, "guard_with_cctv_or_gate": 1500, "sector": 3000}}
LOCKED_API = {"prices": {"tracking_shipment_cents": 1, "geocoding_per_1000_cents": 50, "routing_per_1000_cents": 50,   # MAP, owner approved 2026-12-24
                         "routing_25_stops_per_1000_cents": 200, "map_tiles_per_1000_cents": 10, "offline_region_month_cents": 1000,
                         "zone_events_per_1000_cents": 100, "lynkstat_queries_per_1000_cents": 100, "lynkassist_requests_per_1000_cents": 200,
                         "translation_per_million_chars_cents": 500},
              "free_monthly": {"tracked_shipments": 100, "geocoding": 100000, "routing": 100000, "map_tiles": 100000}, "business_discount_bps": 2000}


# EMULATOR UPDATE (owner accepted 2026-11-18, blueprint 70.12; pinned in build section 3A): staff emulator slots per tier and the one
# new price, $2 a month for each extra slot on a paid tier. LynkAttend, LynkQueue and LynkSurvey keep their own locked units.
LOCKED_EMULATORS = {"ladder": (1, 2, 5, None), "lynkpos": (1, 2, 5, None), "own_units": ("lynkbooking", "lynksentry", "lynkattend", "lynkqueue", "lynksurvey", "lynkbet", "lynkhr", "lynkproject", "lynkfiles", "lynkschool", "lynkproperty", "lynkgate", "lynkcctv"),   # build section 4B (2026-11-25): their devices follow their own locked units, no new limit
                    # owner 2026-11-19: extra devices priced so the next tier stays the better deal, and a day pass for events
                    "extra_cents": {"lynkpos": 1000, "lynkstock": 300, "lynkrewards": 300, "lynkessential": 200,
                                    "lynkmotion_land": 1400, "lynkmotion_sea": 1900, "lynkmotion_air": 2700, "lynktrace": 800, "lynkguard": 1400, "lynkcheck": 800},
                    "day_pass": (100, 7)}


# Storefront plans (BIZZ & DEVICE, owner approved 2026-11-09): the external side's own locked price list, a plan type not a family.
LOCKED_STOREFRONT = {"tiers": ("free", "plus", "pro", "max", "enterprise"), "prices": (0, 12, 29, 79),
                     "share_bps": (800, 500, 300, 150), "cap_usd_cents": {"max": 5000}, "trial_days": {"plus": 14, "pro": 14}}


# BOOKING UPDATE (owner locked 2026-11-18, blueprint 64.7): the LynkBooking business tiers, their extras and the commission.
LOCKED_BOOKING = {"tiers": ("free", "plus", "pro", "max"), "prices": (0, 19, 49, 119), "places_included": (1, 3, 3, 3),
                  "extra_place_cents": (None, 500, 1000, 2000), "units_per_place": (3, 15, None, None),
                  "bookings_per_place": (150, 2000, 10000, 50000), "extra_1000_bookings_cents": 100, "bundle_discount_bps": 2000,
                  "commission": {"appointment_first_visit_bps": 500, "appointment_first_visit_cap_cents": 500, "stay_bps": 800,
                                 "tour_bps": 1000, "event_bps": 200, "event_ticket_cents": 25, "transport_bps": 300,
                                 "rental_and_space_bps": 600, "table_guest_cents": 25, "class_bps": 500, "own_customers_bps": 0}}


class ApprovedNotShown(unittest.TestCase):
    """LynkAds and LynkQuery (owner approved 2026-12-25): the prices are locked, and nothing shows or sells them before the lawyer clears the name."""

    def test_prices_and_limits_are_locked(self):
        a = billing.APPROVED_PLANS
        self.assertEqual({k: v["prices"] for k, v in a.items()}, {"lynkads": (0, 19, 59, 199), "lynkquery": (0, 29, 89, 249)})
        self.assertEqual({v["spend_share_bps"] for v in a.values()}, {0}, "no share of what a business spends elsewhere")
        self.assertEqual(a["lynkads"]["limits"], {"outside_platforms": (3, 5, 15, None), "running_campaigns": (3, 20, 200, None), "clients": (1, 1, 10, None), "team": (1, 3, 15, None),
                                                  "languages_in_one_advert": (2, 5, 20, None), "catalogue_products": (50, 1000, 50000, None), "assist_ideas_per_month": (20, 200, 1000, 5000)})
        self.assertEqual(a["lynkquery"]["limits"], {"keywords_followed": (100, 1000, 10000, 50000), "reports_per_month": (10, 500, 2500, 10000),
                                                    "pages_checked_per_month": (500, 50000, 250000, 1000000), "websites": (1, 3, 15, 40)})

    def test_not_shown_or_sold_until_the_lawyer_clears_the_name(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, "providers", "registry.v1.json"), encoding="utf-8") as f: later = {x["id"]: x for x in json.load(f)["later"]}
        with open(os.path.join(root, "catalog", "products.v1.json"), encoding="utf-8") as f: shown = {p["family"] for p in json.load(f)["products"]}
        for k, v in billing.APPROVED_PLANS.items():
            waiting = later[v["waits_for"]]["status"] != "done"
            self.assertEqual(waiting, k not in billing.FAMILIES, f"{k}: registered only once its name is cleared, and at once then")
            if waiting: self.assertNotIn(k, shown)


class SupportPlanLock(unittest.TestCase):
    """SUPPORT (owner locked 2026-12-25, claude/lynkomni-support-chat-plans.md): LynkSupport's plans; the screens' register holds the same limits."""
    LOCKED = {"helpers_included": (2, 5, 20, 75), "extra_helper_cents": (None, 400, 300, 200), "tickets_per_month": (100, 2000, 20000, None), "assistant_solved_per_month": (25, 100, 500, 2500),
              "ticket_history_months": (6, 24, 60, None), "help_pages": (1, 1, 5, None), "help_articles": (20, 200, None, None), "teams": (1, 5, 25, None), "opening_calendars": (1, 3, None, None),
              "ready_answers": (20, 200, None, None), "automation_rules": (3, 20, 200, None), "brands": (1, 1, 5, None), "own_addresses": (0, 0, 1, None),
              "powered_by": ("required", "removable", "removable", "removable"), "chat_included": ("free", "plus", "pro", "max")}
    SAME = {"helpers_included": "helpers", "tickets_per_month": "tickets_a_month", "assistant_solved_per_month": "assistant_solves_a_month", "ticket_history_months": "history_months",
            "help_pages": "help_pages", "help_articles": "articles", "teams": "teams", "opening_calendars": "calendars", "ready_answers": "ready_answers", "automation_rules": "rules",
            "brands": "brands", "own_addresses": "own_addresses"}
    FROM = {"linked_tickets": "linked_tickets", "side_tasks": "side_tasks", "ask_an_expert": "ask_an_expert", "conversation_reviews": "reviews", "custom_reports": "own_reports", "forecasting": "forecast",
            "change_history": "action_log", "company_login": "company_sign_in", "custom_roles": "custom_roles", "approval": "answer_approval", "routing_advice": "routing_advice",
            "try_changes": "try_changes", "stricter_rules": "stricter_rules"}

    @staticmethod
    def tiers(family, key):
        got, cur = [], None
        for d in billing.FEATURES[family]:
            cur = d.get(key, cur); got.append(cur)
        return tuple(got)

    def test_the_plans_are_locked(self):
        self.assertEqual(tuple(billing.FAMILIES["lynksupport"][3]), (0, 15, 49, 149)); self.assertNotIn("lynksupport", billing.SUITE_MEMBERS)
        for key, want in self.LOCKED.items():
            self.assertEqual(self.tiers("lynksupport", key), want, key)

    def test_the_screens_read_the_same_limits_and_features(self):
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "support-plans.v1.json"), encoding="utf-8") as f:
            plans = json.load(f)
        order = ("free", "plus", "pro", "max")
        for key, there in self.SAME.items():
            self.assertEqual(self.tiers("lynksupport", key), tuple(plans["limits"][there][t] for t in order), key)
        for key, there in self.FROM.items():
            at = order.index(plans["features"][there]); self.assertEqual([bool(v) for v in self.tiers("lynksupport", key)], [i >= at for i in range(4)], key)

    def test_lynkchat_is_inside_and_never_billed_twice(self):
        self.assertEqual([billing.INCLUDES[("lynksupport", t)] for t in ("plus", "pro", "max")], [{"lynkchat": t} for t in ("plus", "pro", "max")])

    def test_lynkchat_shows_its_locked_month_and_history(self):
        for key, want in {"conversations_per_month": (500, 3000, 15000, 100000), "extra_1000_conversations_cents": (None, 300, 200, 100), "assistant_solved_per_month": (20, 100, 300, 1000),
                          "chat_history_months": (6, 24, 60, None), "seats": (1, 2, 5, None)}.items():
            self.assertEqual(self.tiers("lynkchat", key), want, key)


class TestPriceLock(unittest.TestCase):
    def test_booking_update_prices_and_commission_are_locked(self):
        b = billing
        self.assertEqual({"tiers": b.BOOKING_BUSINESS_TIERS, "prices": b.BOOKING_BUSINESS_PRICES, "places_included": b.BOOKING_PLACES_INCLUDED,
                          "extra_place_cents": b.BOOKING_EXTRA_PLACE_CENTS, "units_per_place": b.BOOKING_UNITS_PER_PLACE,
                          "bookings_per_place": b.BOOKING_BOOKINGS_PER_PLACE, "extra_1000_bookings_cents": b.BOOKING_EXTRA_1000_BOOKINGS_CENTS,
                          "bundle_discount_bps": b.BOOKING_BUNDLE_DISCOUNT_BPS, "commission": b.BOOKING_COMMISSION}, LOCKED_BOOKING)
        self.assertNotIn("lynkbooking", b.SUITE_MEMBERS)                       # outside LynkSuite
        self.assertEqual(b.BOOKING_COMMISSION["own_customers_bps"], 0)         # never a commission on a business's own customers

    def test_lynka_lynkq_and_lynks_extras_and_bundle_are_locked(self):
        F = billing.FEATURES
        def col(fam, key):
            out, last = [], None
            for t in F[fam]:
                last = t.get(key, last); out.append(last)
            return tuple(out)
        self.assertEqual({"attend_people": col("lynkattend", "people_included"), "attend_extra_person_cents": col("lynkattend", "extra_person_cents"),
                          "queue_places": col("lynkqueue", "places_included"), "queue_extra_place_cents": col("lynkqueue", "extra_place_cents"),
                          "queue_extra_1000_tickets_cents": billing.SERVICE_FEES["queue_extra_1000_tickets_cents"],
                          "survey_creators": col("lynksurvey", "creators_included"), "survey_extra_creator_cents": col("lynksurvey", "extra_creator_cents"),
                          "survey_extra_1000_answers_cents": billing.SERVICE_FEES["survey_extra_1000_answers_cents"],
                          "bundle_discount_bps": billing.PEOPLE_BUNDLE_DISCOUNT_BPS}, LOCKED_PEOPLE)
        for f in billing.PEOPLE_FAMILIES: self.assertNotIn(f, billing.SUITE_MEMBERS)          # outside LynkSuite
        self.assertEqual(billing.people_bundle_discount_cents({"lynkattend": "plus", "lynkqueue": "pro"}), 990 + 2300)
        self.assertEqual(billing.people_bundle_discount_cents({"lynkattend": "max", "lynkqueue": "free"}), 0)   # two paid plans needed

    def test_storefront_plans_are_locked_too(self):
        self.assertEqual({"tiers": billing.STOREFRONT_TIERS, "prices": billing.STOREFRONT_PRICES, "share_bps": billing.STOREFRONT_SHARE_BPS,
                          "cap_usd_cents": billing.STOREFRONT_SHARE_CAP_USD_CENTS, "trial_days": billing.STOREFRONT_TRIAL_DAYS}, LOCKED_STOREFRONT)
        self.assertNotIn("storefront", billing.FAMILIES)                       # never a product family, never inside LynkSuite

    def test_movement_extras_and_api_prices_are_locked(self):
        F, col = billing.FEATURES, (lambda fam, k: tuple(t.get(k) for t in billing.FEATURES[fam]))
        self.assertEqual({"land": (col("lynkmotion_land", "units"), col("lynkmotion_land", "extra_unit_cents")),
                          "sea": (col("lynkmotion_sea", "vessels"), col("lynkmotion_sea", "extra_vessel_cents")),
                          "air": (col("lynkmotion_air", "aircraft"), col("lynkmotion_air", "drones"), col("lynkmotion_air", "extra_aircraft_cents")),
                          "trace": (col("lynktrace", "tracked_per_month"), col("lynktrace", "extra_shipment_cents")),
                          "sentry_seats": col("lynksentry", "alarm_desk_seats"),
                          "guard_extra_asset_cents": col("lynkguard", "extra_asset_cents"), "guard_assets": col("lynkguard", "assets"),
                          "area_bps": billing.MOTION_AREA_DISCOUNT_BPS, "pair_bps": billing.LOCATION_PAIR_DISCOUNT_BPS,
                          "many_bps": billing.LOCATION_MANY_DISCOUNT_BPS}, LOCKED_MOVEMENT)
        self.assertEqual({"cctv": (col("lynkcctv", "cameras"), col("lynkcctv", "extra_camera_cents"), col("lynkcctv", "sites"), col("lynkcctv", "clip_days")),
                          "gate": (col("lynkgate", "lanes"), col("lynkgate", "extra_lane_cents"), col("lynkgate", "sites"), col("lynkgate", "history_months")),
                          "fees": {k: billing.SERVICE_FEES[k] for k in LOCKED_SECURITY["fees"]}, "discounts": billing.SECURITY_DISCOUNTS_BPS}, LOCKED_SECURITY)
        self.assertEqual({"prices": billing.API_PRICES, "free_monthly": billing.API_FREE_MONTHLY, "business_discount_bps": billing.API_BUSINESS_DISCOUNT_BPS}, LOCKED_API)
        for fam in billing.MOVEMENT_FAMILIES + ("lynkcctv", "lynkgate"):
            self.assertNotIn(fam, billing.SUITE_MEMBERS)                              # all outside LynkSuite
        self.assertNotIn("lynkmotion", billing.FAMILIES)                              # replaced by its three ladders
        L = billing.location_discount_cents
        self.assertEqual(L({"lynkmotion_land": "pro", "lynkguard": "plus"}), 225)     # two products: 15% of the lower ($15)
        self.assertEqual(L({"lynkmotion_land": "plus", "lynkmotion_sea": "plus"}), 510)   # two areas: 15% off both
        self.assertEqual(L({"lynkmotion_land": "plus", "lynkmotion_sea": "plus", "lynkmotion_air": "plus"}), 1575)   # three areas: 25% off all
        self.assertEqual(L({"lynkmotion_land": "pro", "lynktrace": "pro", "lynksentry": "plus"}), 760)   # three products: 20% off all but the dearest
        self.assertEqual(L({"lynkmotion_land": "free", "lynkguard": "max"}), 0)       # only paid plans count

    def test_emulator_slots_and_the_extra_slot_are_locked(self):
        F = billing.FEATURES
        got = {"ladder": billing.EMULATOR_LADDER, "lynkpos": tuple(t["emulator_slots"] for t in F["lynkpos"]),
               "own_units": tuple(f for f in billing.EMULATOR_FAMILIES if F[f][0]["emulator_slots"] == "own_units"),
               "extra_cents": billing.EMULATOR_EXTRA_CENTS,
               "day_pass": (billing.SERVICE_FEES["emulator_day_pass_cents"], billing.SERVICE_FEES["emulator_day_pass_max_days"])}
        self.assertEqual(got, LOCKED_EMULATORS)
        from core import emulators as E
        for f in billing.EMULATOR_FAMILIES:
            if f not in LOCKED_EMULATORS["own_units"]:
                for t in ("plus", "pro"):      # stacking extras never beats the next tier
                    nxt = billing.MT[billing.MT.index(t) + 1]
                    i = billing.MT.index(t)
                    plus3 = round(billing.FAMILIES[f][3][i] * 100) + 3 * LOCKED_EMULATORS["extra_cents"][f]
                    if E.slots(f, t) + 3 >= (E.slots(f, nxt) or 99): self.assertGreater(plus3, round(billing.FAMILIES[f][3][i + 1] * 100), f"{f} {t}")
                self.assertEqual(tuple(t["emulator_slots"] for t in F[f]), LOCKED_EMULATORS["ladder"], f)

    def test_new_families_units_extras_levels_fees_and_bundles_are_locked(self):
        b, F = billing, billing.FEATURES
        def col(fam, key):
            out, last = [], None
            for t in F[fam]:
                last = t.get(key, last); out.append(last)
            return tuple(out)
        got = {
            "exchange_part_bps": col("lynkexchange", "lynkomni_part_bps"), "exchange_people": col("lynkexchange", "people"),
            "exchange_batch_payees": col("lynkexchange", "batch_payees"), "exchange_scheduled": col("lynkexchange", "scheduled_and_targets"),
            "exchange_rate_alerts": col("lynkexchange", "rate_alerts"), "exchange_levels": b.EXCHANGE_LEVELS,
            "exchange_crypto_referral_cents": b.EXCHANGE_CRYPTO_REFERRAL_CENTS,
            "vote_voters": col("lynkvote", "voters_per_vote"), "vote_extra_1000_voters_cents": col("lynkvote", "extra_1000_voters_cents"),
            "vote_contest": (b.VOTE_CONTEST_SHARE_BPS, b.VOTE_CONTEST_SHARE_CAP_CENTS), "vote_government_guide_cents": b.VOTE_GOVERNMENT_GUIDE_CENTS_PER_VOTER,
            "vote_bundle": (b.VOTE_BUNDLE_FAMILIES, b.VOTE_BUNDLE_DISCOUNT_BPS),
            "hr_staff": col("lynkhr", "staff_included"), "hr_extra_100_cents": col("lynkhr", "extra_100_staff_cents"),
            "project_members": col("lynkproject", "members_included"), "project_extra_50_cents": col("lynkproject", "extra_50_members_cents"),
            "school_learners": col("lynkschool", "learners_included"), "school_extra_500_cents": col("lynkschool", "extra_500_learners_cents"),
            "property_units": col("lynkproperty", "units_included"), "property_extra_100_cents": col("lynkproperty", "extra_100_units_cents"),
            "docs_storage_gb": col("lynkfiles", "storage_gb"), "docs_signatures": col("lynkfiles", "signature_requests"),
            "docs_extra_100_gb_cents": col("lynkfiles", "extra_100_gb_cents"),
            "jobs_open_jobs": col("lynkjobs", "open_jobs"), "jobs_extra_open_job_cents": col("lynkjobs", "extra_open_job_cents"),
            "jobs_pass": (b.JOBS_PASS_TIERS, b.JOBS_PASS_PRICES), "jobs_featured_week_cents": b.JOBS_FEATURED_FROM_CENTS_PER_WEEK,
            "jobs_freelance_bps": b.JOBS_FREELANCE_SHARE_BPS, "six_bundle_bps": b.SIX_BUNDLE_DISCOUNT_BPS,
            "verified_school_free": b.VERIFIED_SCHOOL_FREE,
            "academy_learners": col("lynkacademy", "learners_included"), "academy_extra_100_cents": col("lynkacademy", "extra_100_learners_cents"),
            "academy_own_courses": col("lynkacademy", "own_courses"),
            "school_includes_academy": {t: g["lynkacademy"] for (f, t), g in b.INCLUDES.items() if f == "lynkschool"},
        }
        self.assertEqual(got, LOCKED_NEW_FAMILIES)
        for f in ("lynkexchange", "lynkvote", "lynkacademy") + b.SIX_FAMILIES: self.assertNotIn(f, b.SUITE_MEMBERS)     # all outside LynkSuite
        self.assertEqual(b.exchange_part_bps("plus", 500_000), 40); self.assertEqual(b.exchange_part_bps("free", 20_000_000), 20)   # the lower of tier and level
        self.assertEqual(b.vote_contest_share_cents(1000), 10)                                    # 5%, capped at $0.10 a vote
        self.assertEqual(b.six_bundle_discount_cents({"lynkhr": "plus", "lynkfiles": "pro"}), 180 + 220)
        self.assertEqual(b.six_bundle_discount_cents({"lynkhr": "plus", "lynkattend": "plus"}), 180)      # one of the six with LynkAttend
        self.assertEqual(b.six_bundle_discount_cents({"lynkhr": "plus", "lynkfiles": "free"}), 0)           # two paid plans needed
        self.assertEqual(b.vote_bundle_discount_cents({"lynkvote": "pro", "lynkqueue": "plus"}), 580)

    def test_a_year_costs_ten_months(self):
        """Owner 2026-11-07: a year costs 10 months' price for every family (two months free); Free stays free."""
        self.assertEqual(billing.YEARLY_MONTHS, 10)
        for fam in billing.FAMILIES:
            for tier in billing.FAMILIES[fam][2]:
                self.assertEqual(billing.yearly_cents(fam, tier), int(round(billing.FAMILIES[fam][3][billing.FAMILIES[fam][2].index(tier)] * 100)) * 10)
        self.assertEqual(billing.yearly_cents("lynkpos", "plus"), 15000)

    def test_every_standard_price_matches_the_locked_list(self):
        self.assertEqual({k: v[3] for k, v in billing.FAMILIES.items()}, LOCKED_PRICES)

    def test_the_locked_list_covers_every_family(self):
        self.assertEqual(set(LOCKED_PRICES), set(billing.FAMILIES))

    def test_payment_engines_have_no_price(self):
        """PAYMENTS INTERNAL (owner 2026-11-29): LynkMPay, LynkCart and LynkRecover are internal engines with no plan or price;
        LynkOmni earns only its share of each payment, taken by the licensed partner."""
        self.assertEqual(set(billing.ENGINES), {"lynkmpay", "lynkcheckout", "lynkrecover"})
        self.assertFalse(set(billing.ENGINES) & set(billing.FAMILIES))
        self.assertFalse(set(billing.ENGINES) & set(billing.EMULATOR_EXTRA_CENTS))
        self.assertEqual(billing.SERVICE_FEES["payment_partner_share_bps"], 30)

    def test_the_ad_price_list(self):
        """ADS AND COVERAGE (owner 2026-11-26, blueprint 93.6): the lowest price of every ad stream, and the owner of the place's share."""
        self.assertEqual(billing.AD_PRICES, {"places": {"cpm": 100}, "receipts": {"cpm": 80}, "till": {"cpm": 100}, "dashboard": {"cpm": 200}, "screens": {"cpm": 150}, "listings": {"cpc": 10},
                                             "suppliers": {"cpc": 25, "share": 300}, "offers": {"share": 1000}, "sponsor": {"month": 20_000}, "bookings": {"share": 500}, "day_min": 100, "managed_bps": 1500})
        from core.ad_sales import S
        from services.ads import PLACES
        for stream, share in (("receipts", 4000), ("till", 3000), ("screens", 4000), ("places", 0), ("dashboard", 0), ("offers", 0)):
            self.assertEqual({PLACES[p]["share_bps"] for p in S[stream]["places"]}, {share}, stream)

    def test_delivery_share(self):
        """MARKETPLACE UPDATE (owner 2026-12-01, blueprint 104.7): 10% of the delivery fee, only on deliveries LynkOmni matched;
        it replaced the flat $0.10 a delivery."""
        from merchant.delivery import Deliveries
        self.assertEqual(billing.SERVICE_FEES["delivery_share_bps"], 1000)
        self.assertNotIn("delivery_share_cents", billing.SERVICE_FEES)
        self.assertEqual((Deliveries.lynkomni_share_cents(150), Deliveries.lynkomni_share_cents(150, matched=False)), (15, 0))



# CHECK UPDATE (owner approved 2026-12-23, blueprint 117.13): what each LynkCheck tier includes, its extras and the partner share.
LOCKED_CHECK = {"cases_per_month": (25, 500, 5000, 50000), "codes_per_month": (100, 5000, 50000, None), "flows": (1, 5, 25, None),
                "watched": (0, 100, 2500, 25000), "helper_proofs": (1, 5, 50, None), "records_months": (1, 12, 36, 84),
                "extra_500_cases_cents": (None, 300, 300, 300), "extra_5000_codes_cents": (None, 200, 200, 200),
                "support": ("help", "priority", "higher", "dedicated"), "partner_share_bps": 1000, "yearly_months": billing.YEARLY_MONTHS}


class CheckLock(unittest.TestCase):
    def test_lynkcheck_tiers_extras_and_the_partner_share_are_locked(self):
        def col(key):
            out, cur = [], None
            for d in billing.FEATURES["lynkcheck"]:
                cur = d.get(key, cur) if key in d else cur
                out.append(cur)
            return tuple(out)
        got = {k: col(k) for k in ("cases_per_month", "codes_per_month", "flows", "watched", "helper_proofs", "records_months",
                                   "extra_500_cases_cents", "extra_5000_codes_cents", "support")}
        got.update({"partner_share_bps": billing.SERVICE_FEES["check_partner_share_bps"], "yearly_months": billing.YEARLY_MONTHS})
        self.assertEqual(got, LOCKED_CHECK)

    def test_one_more_lynkcheck_device_is_eight_dollars_and_moving_up_stays_the_better_deal(self):
        plus, pro, top = billing.FAMILIES["lynkcheck"][3][1:]; one = billing.EMULATOR_EXTRA_CENTS["lynkcheck"]
        self.assertEqual((one, [t["emulator_slots"] for t in billing.FEATURES["lynkcheck"]]), (800, [1, 2, 5, None]))   # owner 2026-12-25
        self.assertGreater(plus * 100 + 3 * one, pro * 100)          # 9 + 3 x 8 = 33 for five devices on Plus; Pro has five for 29

    def test_lynkcheck_is_its_own_family_outside_lynksuite_and_never_an_engine(self):
        self.assertIn("lynkcheck", billing.FAMILIES); self.assertNotIn("lynkcheck", billing.SUITE_MEMBERS); self.assertNotIn("lynkcheck", billing.ENGINES)
        self.assertEqual(billing.FAMILIES["lynkcheck"][1], "LynkCheck")

# MED (owner approved and locked 2026-12-24): what each LynkMedix tier includes, the same numbers as its register.
class MedLock(unittest.TestCase):
    def test_lynkmedix_tiers_are_locked_and_agree_with_the_register(self):
        reg = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "health.v1.json"), encoding="utf-8"))["tiers"]
        for fam, key, want in (("care", "visits_per_month", (100, 2000, 10000, 50000)), ("cover", "members", (100, 1000, 10000, 50000)), ("cover", "claims_per_month", (100, 1000, 5000, 20000)), ("supply", "orders_per_month", (20, 500, 5000, 50000))):
            self.assertEqual(tuple(t[key] for t in billing.FEATURES["lynkmedix_" + fam]), want)
            r = reg["cover"]["claims"] if key == "claims_per_month" else reg[fam]
            self.assertEqual(tuple(r[t] for t in billing.MT), want)
            self.assertNotIn("lynkmedix_" + fam, billing.SUITE_MEMBERS)
        C, V = billing.FEATURES["lynkmedix_care"], billing.FEATURES["lynkmedix_cover"]
        self.assertEqual((C[1]["extra_1000_visits_cents"], C[1]["extra_10_beds_cents"], C[1]["extra_1000_listening_minutes_cents"], V[1]["extra_1000_members_cents"], V[1]["extra_claim_cents"]), (300, 500, 500, 1000, 5))


# MAP (owner approved and locked 2026-12-24): what each LynkMap tier includes. None = unlimited.
LOCKED_MAP = {"map_people": (3, 10, 50, 250), "map_places": (250, 2500, 25000, 250000), "delivery_areas": (1, 25, 500, None), "offline_countries": (0, 1, 5, None)}


class MapLock(unittest.TestCase):
    def test_lynkmap_tiers_are_locked_and_agree_with_the_register(self):
        F, cur, got = billing.FEATURES["lynkmap"], {}, {k: [] for k in LOCKED_MAP}
        for d in F:
            cur.update(d)
            for k in got:
                got[k].append(cur[k])
        self.assertEqual({k: tuple(v) for k, v in got.items()}, LOCKED_MAP)
        reg = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "map.v1.json"), encoding="utf-8"))
        self.assertEqual({t: (v["people"], v["places"], v["areas"]) for t, v in reg["plans"].items()}, {t: (LOCKED_MAP["map_people"][i], LOCKED_MAP["map_places"][i], LOCKED_MAP["delivery_areas"][i]) for i, t in enumerate(billing.MT)})
        self.assertNotIn("lynkmap", billing.SUITE_MEMBERS)


# BETTING UPDATE (owner 2026-11-24, blueprint 86): what each LynkBet tier includes, its extras, the bundle and the operator's share.
LOCKED_BET = {"operators": (1, 3, None, None), "counters": (1, 3, 10, None), "kiosks": (0, 0, 2, 10), "boards": (0, 1, 3, None),
              "history_months": (1, 12, 36, 84), "extra_counter_cents": (None, 300, 300, None), "extra_kiosk_cents": (None, None, 900, 900),
              "bundle_bps": 2000, "operator_share": {"bps": 150, "above_monthly_cents": 100_000_000, "above_bps": 100, "setup_fee_cents": 0, "monthly_minimum_cents": 0}}


class BetLock(unittest.TestCase):
    def test_lynkbet_tiers_extras_bundle_and_operator_share_are_locked(self):
        def col(key):
            out, cur = [], None
            for d in billing.FEATURES["lynkbet"]:
                cur = d.get(key, cur) if key in d else cur
                out.append(cur)
            return tuple(out)
        got = {k: col(k) for k in ("operators", "counters", "kiosks", "boards", "history_months")}
        got.update({"extra_counter_cents": billing.BET_EXTRA_COUNTER_CENTS, "extra_kiosk_cents": billing.BET_EXTRA_KIOSK_CENTS,
                    "bundle_bps": billing.BET_BUNDLE_DISCOUNT_BPS, "operator_share": billing.BET_OPERATOR_SHARE})
        self.assertEqual(got, LOCKED_BET)

    def test_lynkbet_never_takes_a_cut_of_a_shop_and_the_share_steps_down(self):
        self.assertEqual(billing.bet_operator_share_cents(0), 0)
        self.assertEqual(billing.bet_operator_share_cents(-500), 0)
        self.assertEqual(billing.bet_operator_share_cents(100_000_000), 1_500_000)
        self.assertEqual(billing.bet_operator_share_cents(200_000_000), 2_500_000)
        self.assertFalse(billing.FAMILIES["lynkbet"][5])                     # never inside LynkSuite
        self.assertTrue(all(d.get("safety_core", True) for d in billing.FEATURES["lynkbet"]))


if __name__ == "__main__":
    unittest.main()
