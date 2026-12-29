"""Subscription revenue model (blueprint section 14, part E, table 1) and the LynkVCard subscription lines.

Reproduces the blueprint's figures from its stated assumptions, so a price change can be re-run instead of re-typed.
Revenue for a line = subscribers x price x regional price index, summed over Plus, Pro and Max. Everything that is not a
subscription price (payments, commerce, booking, utility, advertising, infrastructure, card interchange and so on) is
carried over from the blueprint as stated, because those lines do not depend on subscription prices.

Scenarios, not forecasts: the adoption shares are assumptions to be replaced with pilot data.
"""
from decimal import Decimal, ROUND_HALF_UP

from core import saver
from services import billing

STAGES = ("stage1", "stage2", "stage3")
# The three stages are sizes, never countries (Step 0, blueprint 42 A): proving ground, regional scale, global scale.
STAGE_NAMES = {"stage1": "proving_ground", "stage2": "regional_scale", "stage3": "global_scale"}
MERCHANTS = {"stage1": 3_000, "stage2": 100_000, "stage3": 2_000_000}
INDEX = {"stage1": Decimal("0.35"), "stage2": Decimal("0.40"), "stage3": Decimal("0.55")}
CONVERSION = {"stage1": Decimal("0.6"), "stage2": Decimal("0.9"), "stage3": Decimal("1.0")}
PAYMENT_SHARE = {"stage1": Decimal("0.10"), "stage2": Decimal("0.25"), "stage3": Decimal("0.30")}   # merchants using payments
CONSUMERS = {"stage1": 15_000, "stage2": 500_000, "stage3": 10_000_000}

# Adoption before the conversion factor, Plus / Pro / Max, in percent. Same in every stage.
# LynkSaver (SAVER, owner 2026-12-26): LynkSuite and LynkOps are gone. The merchants the model had on them now hold single plans together,
# at LynkSaver's price. How many, and which plans, are ASSUMPTIONS (no pilot data): a shop set of four and an office set of three, all on
# the same tier. Merchants who hold their plans one by one below are still counted at the full price of each plan.
SETS = {                                            # Plus / Pro / Max, percent of all merchants, and the plans they hold together
    "saver_shop": ((8, 3, Decimal("0.5")), ("lynkpos", "lynkacc", "lynkstock", "lynkchat")),
    "saver_office": ((3, 1, Decimal("0.2")), ("lynkacc", "lynkinv", "lynkcrm")),
}
OLD_SETS = {"lynksuite": (8, 3, Decimal("0.5")), "lynkops": (3, 1, Decimal("0.2"))}      # the two old bundles, only for the old totals
PRODUCTS = {                                        # of all merchants (not already in a set)
    "lynkpos": (8, 3, Decimal("0.5")), "lynkacc": (5, 2, Decimal("0.3")), "lynkstock": (5, 2, Decimal("0.3")),
    "lynkstat": (4, Decimal("1.5"), Decimal("0.2")), "lynkrewards": (3, 1, Decimal("0.2")),
    "lynkgrow": (3, Decimal("1.5"), Decimal("0.3")), "lynkchat": (5, 2, Decimal("0.3")),
    # New on 2026-11-07 (ASSUMPTIONS, no pilot data): LynkAcc keeps LynkLedger's share; LynkInv and LynkCRM below.
    "lynkinv": (4, Decimal("1.5"), Decimal("0.2")), "lynkcrm": (3, 1, Decimal("0.2")),
}
ADDONS = {                                          # of merchants using payments; only for the old totals (see ENGINE_LINES)
    "lynkmpay": (8, 5, 2), "lynkrecover": (10, 5, 1), "lynkcheckout": (15, 6, 2),
}
# PAYMENTS INTERNAL (owner 2026-11-29): LynkMPay, LynkCart and LynkRecover are internal engines with no subscription. Their old
# subscription lines leave the table; LynkOmni's share of each payment stays in the "payments" group below (an assumption).
ENGINE_LINES = ("lynkmpay", "lynkrecover", "lynkcheckout")
ASSIST = (4, Decimal("1.5"), Decimal("0.3"))        # LynkAssist, of all merchants
# Consumer memberships, Plus / Pro / Max, of consumers (percent): Travel = LynkBooking, Connect = LynkEssential
TRAVEL = (Decimal("0.8"), Decimal("0.2"), Decimal("0.05"))
CONNECT = (Decimal("1.0"), Decimal("0.3"), Decimal("0.08"))
# LynkVCard subscribers at Stage 3 (Plus / Pro / Max), read back from the blueprint's card table at index 0.55
VCARD_STAGE3 = (28_000, 14_000, 3_000)

ORDER = ["saver_shop", "saver_office", "lynkpos", "lynkacc", "lynkinv", "lynkcrm", "lynkstock", "lynkstat", "lynkrewards", "lynkgrow", "lynkchat",
         "lynkassist", "travel", "connect"]
OLD_ORDER = list(OLD_SETS) + ORDER[2:11] + list(ENGINE_LINES) + ORDER[11:]     # the table as printed before 2026-11-29


def _r(x):
    return int(Decimal(x).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def prices(overrides=None):
    """Plus / Pro / Max USD prices per family from services/billing.py (or from `overrides`, for the old prices)."""
    p = {k: tuple(Decimal(str(x)) for x in v[3][1:]) for k, v in billing.FAMILIES.items()}
    p["travel"], p["connect"] = p["lynkbooking"], p["lynkessential"]
    p.update({k: tuple(Decimal(str(x)) for x in v) for k, v in (overrides or {}).items()})
    for k, (_share, held) in SETS.items():
        p[k] = tuple(_set_price([(f, p[f][t]) for f in held]) for t in range(3))
    return p


def _set_price(held):
    """What a set of plans costs a month with LynkSaver, in USD (core/saver.py, the price every customer pays)."""
    got = saver.price([{"id": f, "price": int(p * 100)} for f, p in held], saver.REGISTER["own"]["plans"]["steps"], rules=billing.PLAN_DEALS)
    return Decimal(got["pay"]) / 100


def subscribers(stage):
    """Subscribers per family and tier, before the regional index. Fractions are kept (the blueprint does the same)."""
    m, conv, pay = Decimal(MERCHANTS[stage]), CONVERSION[stage], MERCHANTS[stage] * PAYMENT_SHARE[stage]
    pct = Decimal("0.01")
    out = {k: tuple(m * Decimal(s) * pct * conv for s in shares) for k, shares in OLD_SETS.items()}
    for k, (shares, _held) in SETS.items():
        out[k] = tuple(m * Decimal(s) * pct * conv for s in shares)
    for k, shares in PRODUCTS.items():
        out[k] = tuple(m * Decimal(s) * pct * conv for s in shares)
    for k, shares in ADDONS.items():
        out[k] = tuple(pay * Decimal(s) * pct * conv for s in shares)
    out["lynkassist"] = tuple(m * Decimal(s) * pct * conv for s in ASSIST)
    c = Decimal(CONSUMERS[stage])
    out["travel"] = tuple(c * s * pct * conv for s in TRAVEL)
    out["connect"] = tuple(c * s * pct * conv for s in CONNECT)
    return out


def line(family, stage, price_table):
    subs = subscribers(stage)[family]
    return _r(sum(n * p for n, p in zip(subs, price_table[family])) * INDEX[stage])


def messaging(stage):
    """About $1 per Chat subscriber (LynkChat alone or in the shop set), not scaled by the index."""
    s = subscribers(stage)
    return _r(sum(s["saver_shop"]) + sum(s["lynkchat"]))


def table(price_table=None, order=None):
    pt = price_table or prices()
    rows = {f: {st: line(f, st, pt) for st in STAGES} for f in (order or ORDER)}
    rows["messaging"] = {st: messaging(st) for st in STAGES}
    rows["subtotal"] = {st: sum(r[st] for r in rows.values()) for st in STAGES}
    return rows


def vcard_subscriptions(price_table=None):
    """LynkVCard Plus, Pro and Max subscription lines at Stage 3 (index 0.55) and their sum."""
    pt = price_table or prices()
    lines = [_r(n * p * INDEX["stage3"]) for n, p in zip(VCARD_STAGE3, pt["lynkvcard"])]
    return lines + [sum(lines)]


# ---- Totals ---------------------------------------------------------------------------------------------------
# The blueprint's totals before the 2026-11-06 price update (Stage 1, 2, 3). Only subscription prices changed, so the
# new totals are these plus the change in the subscription lines and in the LynkVCard subscription lines.
OLD_PRICES = {
    "lynksuite": (12, 35, 89), "lynkpos": (3, 10, 25), "lynkacc": (2, 6, 15), "lynkstock": (2, 6, 15),
    "lynkinv": (0, 0, 0), "lynkcrm": (0, 0, 0), "lynkops": (0, 0, 0),             # LynkSuite and LynkOps only as they were; not in the original blueprint table: their whole line is new
    "lynkrewards": (2, 6, 15), "lynkstat": (2, 5, 12), "lynkgrow": (3, 9, 25), "lynkchat": (3, 8, 20),
    "lynkmpay": (4, 12, 30), "lynkrecover": (2, 5, 10), "lynkcheckout": (2, 5, 12), "lynkassist": (5, 12, 29),
    "lynkvcard": (3, 9, 25),
    "travel": ("4.99", "9.99", "19.99"),      # the LynkBooking membership before BOOKING UPDATE (2026-11-18); now LynkBooking Pass at billing's prices
}
OLD_SUBTOTAL = {"stage1": 4_146, "stage2": 250_211, "stage3": 7_664_363}      # table 1 subtotal as printed
OLD_GRAND = {"stage1": 8_322, "stage2": 820_206, "stage3": 30_561_663}        # grand total per month as printed
OTHER_GROUPS = {                                                               # per month, not affected by subscription prices
    "payments": {"stage1": 1_270, "stage2": 121_000, "stage3": 3_993_000},
    "commerce": {"stage1": 1_654, "stage2": 189_720, "stage3": 6_918_000},
    "booking": {"stage1": 303, "stage2": 76_855, "stage3": 4_212_000},
    "utility": {"stage1": 301, "stage2": 76_342, "stage3": 4_198_800},
    "advertising": {"stage1": 512, "stage2": 76_111, "stage3": 2_639_312},
    "infrastructure": {"stage1": 135, "stage2": 16_300, "stage3": 269_000},
}
VCARD_OLD = {"stage1": OLD_GRAND["stage1"] - 4_146 - sum(g["stage1"] for g in OTHER_GROUPS.values()),
             "stage2": OLD_GRAND["stage2"] - OLD_SUBTOTAL["stage2"] - sum(g["stage2"] for g in OTHER_GROUPS.values()),
             "stage3": 667_188}


def _exact_subscription_total(stage, price_table, order=None):
    s = subscribers(stage)
    total = sum(sum(n * p for n, p in zip(s[f], price_table[f])) for f in (order or ORDER)) * INDEX[stage]
    return total + sum(s["saver_shop"]) + sum(s["lynkchat"])


def subscription_change(stage):
    """Change in the monthly subscription lines (table 1) from the old prices to the current ones."""
    return _exact_subscription_total(stage, prices()) - _exact_subscription_total(stage, prices(OLD_PRICES), OLD_ORDER)


def vcard_change(stage):
    """LynkVCard subscription lines are itemised for Stage 3 only; Stages 1 and 2 keep their old value (the difference
    would be under $1,600 a month at Stage 2 and nothing at Stage 1)."""
    if stage != "stage3":
        return Decimal(0)
    new, old = vcard_subscriptions()[-1], vcard_subscriptions(prices({"lynkvcard": OLD_PRICES["lynkvcard"]}))[-1]
    return Decimal(new - old)


# BOOKING UPDATE (owner locked 2026-11-18, blueprint 64.7): the flat $0.25 for every appointment booking is replaced by the
# commission on bookings LynkBooking brings (the booking_update stream below), so its line leaves the Bookings group.
APPOINTMENT_FLAT_REMOVED = {"stage1": 4, "stage2": 1_000, "stage3": 40_000}


def booking_group(stage):
    """The Bookings group a month: partner supply as stated in the blueprint, without the old flat appointment fee."""
    return OTHER_GROUPS["booking"][stage] - APPOINTMENT_FLAT_REMOVED[stage]


def totals():
    """New per-month subtotal of table 1, LynkVCard group and grand total, per stage."""
    out = {}
    for st in STAGES:
        sub = _r(OLD_SUBTOTAL[st] + subscription_change(st))
        vc = _r(VCARD_OLD[st] + vcard_change(st))
        out[st] = {"subscriptions": sub, "vcard": vc,
                   "grand": _r(OLD_GRAND[st] + subscription_change(st) + vcard_change(st)) - APPOINTMENT_FLAT_REMOVED[st]}
    return out


# ---- Year-by-year path (blueprint part G) -----------------------------------------------------------------------
import math

OLD_YEAR_END = {3: 117_900, 5: 4_530_000, 6: 13_505_000}      # monthly run-rate at year end, the blueprint's "about" figures
YEAR_MERCHANTS = {1: 500, 2: 3_000, 3: 20_000, 4: 100_000, 5: 400_000, 6: 1_000_000, 7: 2_000_000}


def _uplift(merchants, grand):
    """Relative change of the monthly total between old and new prices, interpolated between the stages along the
    logarithm of the merchant count (the same smooth movement the blueprint assumes between stages)."""
    r = {st: Decimal(grand[st]) / Decimal(OLD_GRAND[st]) for st in STAGES}
    points = [(MERCHANTS[st], r[st]) for st in STAGES]
    for (m0, r0), (m1, r1) in zip(points, points[1:]):
        if m0 <= merchants <= m1:
            w = Decimal(str((math.log(merchants) - math.log(m0)) / (math.log(m1) - math.log(m0))))
            return r0 + (r1 - r0) * w
    raise ValueError("merchant count outside the modelled range")


def _round_to(x, step):
    return int((Decimal(x) / step).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * step)


def path():
    """Monthly revenue at each year end and revenue in the year, for years 1 to 7. Years 3, 5 and 6 are 'about'
    (the blueprint's own interpolated figures scaled by the change in the totals)."""
    grand = {st: totals()[st]["grand"] for st in STAGES}
    end = {1: Decimal(grand["stage1"]) * YEAR_MERCHANTS[1] / MERCHANTS["stage1"], 2: Decimal(grand["stage1"]),
           4: Decimal(grand["stage2"]), 7: Decimal(grand["stage3"])}
    steps = {3: 100, 5: 10_000, 6: 5_000}
    for y, old in OLD_YEAR_END.items():
        end[y] = Decimal(_round_to(Decimal(old) * _uplift(YEAR_MERCHANTS[y], grand), steps[y]))
    out, prev = {}, Decimal(0)
    for y in range(1, 8):
        in_year = (prev + end[y]) / 2 * 12
        out[y] = {"merchants": YEAR_MERCHANTS[y], "end": _r(end[y]), "year": _r(in_year) if y in (1, 2, 4, 7) else _round_to(in_year, 1000)}
        prev = end[y]
    return out


def summary():
    """Everything the blueprint prints from part E that moved with the prices."""
    t, p = totals(), path()
    g = {st: t[st]["grand"] for st in STAGES}
    groups = {}
    for st in STAGES:
        parts = {"subscriptions": t[st]["subscriptions"], "payments": OTHER_GROUPS["payments"][st],
                 "commerce": OTHER_GROUPS["commerce"][st], "booking": booking_group(st),
                 "utility": OTHER_GROUPS["utility"][st], "advertising": OTHER_GROUPS["advertising"][st],
                 "infrastructure": OTHER_GROUPS["infrastructure"][st], "vcard": t[st]["vcard"]}
        groups[st] = {k: round(100 * v / g[st]) for k, v in parts.items()}
    return {
        "monthly": g, "yearly": {st: g[st] * 12 for st in STAGES},
        "per_merchant": {st: round(Decimal(g[st]) / MERCHANTS[st], 2) for st in STAGES},
        "range": {st: (_r(Decimal(g[st]) / 2), _r(Decimal(g[st]) * Decimal("1.5"))) for st in STAGES},
        "groups": groups, "path": p, "cumulative": sum(v["year"] for v in p.values()),
    }


# ---- Whole-ecosystem total (review part 11, agreed 2026-11-07) -------------------------------------------------
# Streams the blueprint agreed but the model above did not count, plus the costs and discounts that go with them.
# EVERY rate below is an ASSUMPTION, labelled as such in the blueprint, until partner contracts or pilot data replace it.
ECO_ASSUMPTIONS = {
    "improvements_global": 24_825,                         # section 28 lines a month at global scale, scaled by merchants
    "agent_share": {"stage1": Decimal("0.05"), "stage2": Decimal("0.10"), "stage3": Decimal("0.15")},   # merchants running agent points
    "agent_services_per_day": 10, "agent_share_per_service": Decimal("0.02"),   # cash in and out, transfers, remittances,
                                                                                 # government, collections; airtime and bills are already in utilities
    "referral_rate": Decimal("0.005"), "referral_fee": 8,  # merchants a month referring one accepted partner product
    "hardware_rate": Decimal("0.002"), "hardware_margin": 15,
    "yearly_share": Decimal("0.30"),                       # payers on yearly billing at 10 months' price
    "partner_cost_share": Decimal("0.03"),                 # accountant share (2%) plus refer-and-earn credits (1%) of subscriptions
    # Second review (2026-11-08), ASSUMPTIONS:
    "exchange_users": Decimal("0.01"), "exchange_volume": 200, "exchange_share": Decimal("0.005"),   # currency exchange through a licensed partner
    "new_services_global": 4_710_000,                      # the 14 new services N1 to N14 at global scale (blueprint 44 H), scaled by merchants
    "stat_new_monthly": Decimal("0.03"), "stat_setup_take": Decimal("0.30"), "stat_setup_fee": 99,   # LynkStat Setup
}
ECO_ROWS = ("current_model", "improvements", "agent_commissions", "partner_referrals", "hardware", "exchange_currency", "new_services",
            "stat_setup", "yearly_billing", "partner_costs")


def ecosystem(stage):
    """Monthly USD per stream for one stage (whole dollars); the sum is the whole-ecosystem total."""
    a, m, t = ECO_ASSUMPTIONS, MERCHANTS[stage], totals()[stage]
    subs = Decimal(t["subscriptions"])
    rows = {
        "current_model": Decimal(t["grand"]),
        "improvements": Decimal(a["improvements_global"]) * m / MERCHANTS["stage3"],
        "agent_commissions": m * a["agent_share"][stage] * a["agent_services_per_day"] * 30 * a["agent_share_per_service"],
        "partner_referrals": m * a["referral_rate"] * a["referral_fee"],
        "hardware": m * a["hardware_rate"] * a["hardware_margin"],
        "exchange_currency": CONSUMERS[stage] * a["exchange_users"] * a["exchange_volume"] * a["exchange_share"],
        "new_services": Decimal(a["new_services_global"]) * m / MERCHANTS["stage3"],
        "stat_setup": sum(subscribers(stage)["lynkstat"]) * a["stat_new_monthly"] * a["stat_setup_take"] * a["stat_setup_fee"],
        "yearly_billing": -subs * a["yearly_share"] * 2 / 12,
        "partner_costs": -subs * a["partner_cost_share"],
    }
    return {k: _r(v) for k, v in rows.items()}


def second_review_uplift(stage):
    """Monthly revenue the second review added (2026-11-08): LynkStat at price lock version 3, LynkStat Setup and the new services
    (its LynkOps part left with LynkOps)."""
    rows = ecosystem(stage)
    return line("lynkstat", stage, prices()) - line("lynkstat", stage, prices({"lynkstat": (3, 7, 17)})) + rows["stat_setup"] + rows["new_services"]


def ecosystem_totals():
    """Per stage: the total a day, a month and a year (a day = a month x 12 / 365), and per merchant a month."""
    out = {}
    for st in STAGES:
        month = sum(ecosystem(st).values())
        out[st] = {"day": _r(Decimal(month) * 12 / 365), "month": month, "year": month * 12,
                   "per_merchant": (Decimal(month) / MERCHANTS[st]).quantize(Decimal("0.01"))}
    return out


def ecosystem_path():
    """Years 1 to 7: the section 14 G path scaled by each stage's whole-ecosystem total (log-interpolated like _uplift)."""
    base, eco = path(), ecosystem_totals()
    ratio = [(MERCHANTS[st], Decimal(eco[st]["month"]) / Decimal(totals()[st]["grand"])) for st in STAGES]
    def up(n):
        if n <= ratio[0][0]: return ratio[0][1]
        for (m0, r0), (m1, r1) in zip(ratio, ratio[1:]):
            if m0 <= n <= m1:
                w = Decimal(str((math.log(n) - math.log(m0)) / (math.log(m1) - math.log(m0))))
                return r0 + (r1 - r0) * w
        raise ValueError("merchant count outside the modelled range")
    out, prev = {}, Decimal(0)
    for y in range(1, 8):
        end = Decimal(base[y]["end"]) * up(base[y]["merchants"])
        out[y] = {"merchants": base[y]["merchants"], "end_month": _r(end), "end_day": _r(end * 12 / 365), "year": _r((prev + end) / 2 * 12)}
        prev = end
    return out


# ---- Storefront (BIZZ & DEVICE, owner approved 2026-11-09) ---------------------------------------------------------
# The external side: anyone offering to others through a Storefront pays a Storefront plan and LynkOmni's share of each
# Storefront sale (services/billing.py). Shown as its OWN stream, kept OUTSIDE the totals above until pilot data exists, so
# no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such wherever it is shown.
STOREFRONT_ASSUMPTIONS = {
    "sellers": {"stage1": Decimal("0.05"), "stage2": Decimal("0.08"), "stage3": Decimal("0.10")},   # of merchants with a Storefront
    "mix": (Decimal("0.70"), Decimal("0.18"), Decimal("0.09"), Decimal("0.03")),                      # free, plus, pro, max
    "sales_usd": (60, 400, 1_500, 6_000),                                                            # Storefront sales a seller a month, per plan
    "max_cap_share": Decimal("0.02"),                                                                # Max sales above the $50 cap, a share of Max sales
}


def storefront(stage):
    """Monthly USD for one stage (whole dollars): plans (with the stage's price index and conversion) and shares on sales.
    An ASSUMPTION, outside the ecosystem totals."""
    from services.billing import STOREFRONT_PRICES, STOREFRONT_SHARE_BPS
    a = STOREFRONT_ASSUMPTIONS
    sellers = MERCHANTS[stage] * a["sellers"][stage]
    plans = sum(sellers * mix * price * INDEX[stage] * CONVERSION[stage] for mix, price in zip(a["mix"], STOREFRONT_PRICES))
    shares = sum(sellers * mix * sales * Decimal(bps) / 10_000 for mix, sales, bps in zip(a["mix"], a["sales_usd"], STOREFRONT_SHARE_BPS))
    shares -= sellers * a["mix"][3] * a["sales_usd"][3] * Decimal(STOREFRONT_SHARE_BPS[3]) / 10_000 * a["max_cap_share"]
    return {"sellers": _r(sellers), "plans": _r(plans), "shares": _r(shares), "month": _r(plans + shares), "assumption": True}


# ---- Location products, CCTV, Gate and open APIs (NEW UPDATE 1, 2026-11-10; LOCATION, CCTV and GATE UPDATES, 2026-11-26) -------
# LynkMotion Land, Sea and Air, LynkTrace, LynkGuard and LynkSentry on one shared core, LynkCCTV, LynkGate and usage prices for
# APIs. Shown as their OWN stream, kept OUTSIDE the agreed totals until pilot data exists, so no agreed figure moves. EVERY number
# below is an ASSUMPTION, labelled as such. LynkMotion Land and LynkTrace start from the earlier LynkMotion shares (the deliveries
# and the fleet halves of the old plan); the discounts of blueprint 91.6 and 89.6 are taken off as a share of the plans.
MOVEMENT_ASSUMPTIONS = {
    "land": (Decimal("2.5"), Decimal("1"), Decimal("0.2")),            # Plus / Pro / Max, percent of all merchants
    "sea": (Decimal("0.2"), Decimal("0.05"), Decimal("0.01")),
    "air": (Decimal("0.1"), Decimal("0.03"), Decimal("0.01")),
    "trace": (Decimal("3"), Decimal("1"), Decimal("0.2")),
    "guard": (Decimal("2"), Decimal("0.8"), Decimal("0.2")),
    "sentry": (Decimal("1"), Decimal("0.3"), Decimal("0.1")),
    "cctv": (Decimal("2"), Decimal("0.8"), Decimal("0.2")),
    "gate": (Decimal("0.5"), Decimal("0.2"), Decimal("0.05")),
    "guard_extra_assets": (0, 5, 40),                                  # extra vehicles above the included ones, per Plus / Pro / Max account
    "land_extra_units": (2, 10, 50),                                   # extra units above the included ones, per Plus / Pro / Max account
    "cctv_extra_cameras": (2, 10, 40),                                 # extra cameras above the included ones, per Plus / Pro / Max account
    "consumer_land_plus": Decimal("0.3"),                              # percent of consumers on LynkMotion Land Plus (families, travellers)
    "bundle_share": Decimal("0.25"),                                   # share of these plans held with another one, at the 15% discount
    "api_developer_share": Decimal("0.002"),                           # merchants with a developer app that pays API usage
    "api_usd_per_app": 40,                                             # monthly API usage per paying app
}
MOVEMENT_STREAMS = (("land", "lynkmotion_land", "land_extra_units", "extra_unit_cents"), ("sea", "lynkmotion_sea", None, None),
                    ("air", "lynkmotion_air", None, None), ("trace", "lynktrace", None, None),
                    ("guard", "lynkguard", "guard_extra_assets", "extra_asset_cents"), ("sentry", "lynksentry", None, None),
                    ("cctv", "lynkcctv", "cctv_extra_cameras", "extra_camera_cents"), ("gate", "lynkgate", None, None))


def movement(stage):
    """Monthly USD for one stage (whole dollars): every location product, LynkCCTV and LynkGate (price index and conversion applied,
    extras included, less the bundle discount on the assumed share held together) and API usage. An ASSUMPTION, outside the
    ecosystem totals."""
    a, pct = MOVEMENT_ASSUMPTIONS, Decimal("0.01")
    m, c, idx, conv = Decimal(MERCHANTS[stage]), Decimal(CONSUMERS[stage]), INDEX[stage], CONVERSION[stage]
    off = 1 - a["bundle_share"] * Decimal(billing.LOCATION_PAIR_DISCOUNT_BPS) / 10_000
    out = {}
    for name, fam, extra_key, cents_key in MOVEMENT_STREAMS:
        prices = [Decimal(str(x)) for x in billing.FAMILIES[fam][3][1:]]
        subs = [m * s * pct * conv for s in a[name]]
        plans = sum(n * p for n, p in zip(subs, prices))
        if name == "land":
            plans += c * a["consumer_land_plus"] * pct * conv * prices[0]
        extras = Decimal(0)
        if extra_key:
            cents = [t.get(cents_key) or 0 for t in billing.FEATURES[fam][1:]]
            extras = sum(n * x * Decimal(e) / 100 for n, x, e in zip(subs, a[extra_key], cents))
        out[name] = (plans * off + extras) * idx
    api = m * a["api_developer_share"] * a["api_usd_per_app"]
    res = {k: _r(v) for k, v in out.items()}
    return {**res, "api": _r(api), "month": _r(sum(out.values()) + api), "assumption": True}


# ---- LynkAttend, LynkQueue and LynkSurvey (NEW UPDATE 4, owner locked 2026-11-11) --------------------------------------
# Three standalone plans outside LynkSuite, with included people, places and creators and a price for each extra. Shown as their
# OWN stream, kept OUTSIDE the agreed totals until pilot data exists, so no agreed figure moves. EVERY number below is an
# ASSUMPTION, labelled as such.
PEOPLE_ASSUMPTIONS = {
    "attend": (Decimal("3"), Decimal("1"), Decimal("0.2")),            # Plus / Pro / Max, percent of all merchants
    "queue": (Decimal("1.5"), Decimal("0.6"), Decimal("0.15")),        # Plus / Pro / Max, percent of all merchants
    "survey": (Decimal("2"), Decimal("0.6"), Decimal("0.1")),          # Plus / Pro / Max, percent of all merchants
    "attend_extra_people": (10, 60, 300),                              # people above the 50 included, per Plus / Pro / Max account
    "queue_extra_places": (0, 2, 10),                                  # places above the 5 included
    "survey_extra_creators": (0, 1, 4),                                # creators above the 5 included
    "bundle_share": Decimal("0.3"),                                    # share of these plans held with another of the three (20% off)
}


def people(stage):
    """Monthly USD for one stage (whole dollars): LynkAttend, LynkQueue and LynkSurvey plans and extras (price index and conversion
    applied), less the 20% bundle discount on the share held together. An ASSUMPTION, outside the ecosystem totals."""
    a, pct = PEOPLE_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    out = {}
    for name, fam, extra_key, cents_key in (("attend", "lynkattend", "attend_extra_people", "extra_person_cents"),
                                            ("queue", "lynkqueue", "queue_extra_places", "extra_place_cents"),
                                            ("survey", "lynksurvey", "survey_extra_creators", "extra_creator_cents")):
        prices = [Decimal(str(x)) for x in billing.FAMILIES[fam][3][1:]]
        subs = [m * s * pct * conv for s in a[name]]
        cents, last = [], 0
        for t in billing.FEATURES[fam][1:]:
            last = t.get(cents_key, last) or 0; cents.append(last)
        plans = sum(n * p for n, p in zip(subs, prices))
        extras = sum(n * x * Decimal(c) / 100 for n, x, c in zip(subs, a[extra_key], cents))
        out[name] = (plans * (1 - a["bundle_share"] * Decimal(billing.PEOPLE_BUNDLE_DISCOUNT_BPS) / 10_000) + extras) * idx
    return {"attend": _r(out["attend"]), "queue": _r(out["queue"]), "survey": _r(out["survey"]),
            "month": _r(sum(out.values())), "assumption": True}


# ---- Emulator Panel extra devices and day passes (EMULATOR UPDATE; owner 2026-11-19: more revenue from extra devices) --------
# Plus and Pro can add one more staff device a month at its family's price (services.billing EMULATOR_EXTRA_CENTS, priced so the
# next tier stays the better deal), and any tier can take a day pass for an event or a market day (SERVICE_FEES). Shown as its OWN
# stream, kept OUTSIDE the agreed totals until pilot data exists, so no agreed figure moves. EVERY number below is an ASSUMPTION.
EMULATOR_ASSUMPTIONS = {
    "buyers": {"lynkpos": Decimal("2"), "lynkstock": Decimal("0.5"), "lynkrewards": Decimal("0.3"),
               "lynkessential": Decimal("0.2")},   # percent of all merchants buying monthly extra devices (payment screens count under LynkPOS since 2026-11-29)
    "slots_each": Decimal("1.5"),                                      # extra devices per buying merchant
    "day_pass_users": Decimal("3"),                                    # percent of all merchants taking day passes
    "day_passes_each": Decimal("4"),                                   # device-days a month per day-pass user (market days, events)
}


def emulator_slots(stage):
    """Monthly USD for one stage (whole dollars): extra Emulator Panel devices and day passes (price index and conversion applied).
    An ASSUMPTION, outside the ecosystem totals."""
    a, pct = EMULATOR_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    slots = sum(m * share * pct * conv * a["slots_each"] for share in a["buyers"].values())
    extra = sum(m * share * pct * conv * a["slots_each"] * Decimal(billing.EMULATOR_EXTRA_CENTS[f]) / 100 for f, share in a["buyers"].items())
    passes = m * a["day_pass_users"] * pct * a["day_passes_each"] * Decimal(billing.SERVICE_FEES["emulator_day_pass_cents"]) / 100
    return {"slots": _r(slots), "extra": _r(extra * idx), "day_passes": _r(passes * idx), "month": _r((extra + passes) * idx), "assumption": True}


# ---- BOOKING UPDATE: the LynkBooking business tiers and commission (owner locked 2026-11-18) ---------------------------
# The business side of LynkBooking: one plan per organisation with places included and a price for each extra place, and a
# commission only on bookings that LynkBooking itself brings. Shown as its OWN stream, kept OUTSIDE the agreed totals until
# pilot data exists, so no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such. (The customer
# membership, LynkBooking Pass, is the "travel" line of the subscription table above and IS inside the totals.)
BOOKING_ASSUMPTIONS = {
    "tiers": (Decimal("3"), Decimal("1"), Decimal("0.2")),              # Plus / Pro / Max, percent of all merchants
    "extra_places": (0, 1, 5),                                          # places above the 3 included, per Plus / Pro / Max account
    "bundle_share": Decimal("0.3"),                                     # share of these plans held with LynkQueue, LynkAttend or LynkSurvey (20% off)
    "listed": {"stage1": Decimal("0.03"), "stage2": Decimal("0.05"), "stage3": Decimal("0.08")},   # merchants listed in the LynkBooking search
    "found_bookings": 20,                                               # bookings a listed business gets through the search a month
    "commission_usd": Decimal("0.50"),                                  # average commission on such a booking, across every kind
}


def booking_update(stage):
    """Monthly USD for one stage (whole dollars): LynkBooking business plans and extra places (price index and conversion applied,
    less the 20% bundle discount on the share held together) and the commission on bookings found through the LynkBooking search.
    An ASSUMPTION, outside the ecosystem totals."""
    a, pct = BOOKING_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    prices_ = [Decimal(str(x)) for x in billing.BOOKING_BUSINESS_PRICES[1:]]
    subs = [m * s * pct * conv for s in a["tiers"]]
    plans = sum(n * p for n, p in zip(subs, prices_))
    extras = sum(n * x * Decimal(c) / 100 for n, x, c in zip(subs, a["extra_places"], billing.BOOKING_EXTRA_PLACE_CENTS[1:]))
    plans_total = (plans * (1 - a["bundle_share"] * Decimal(billing.BOOKING_BUNDLE_DISCOUNT_BPS) / 10_000) + extras) * idx
    commission = m * a["listed"][stage] * a["found_bookings"] * a["commission_usd"]
    return {"plans": _r(plans_total), "commission": _r(commission), "month": _r(plans_total + commission), "assumption": True}


# ---- Section 4 part 1b: the eight new families (owner approved 2026-11-18; blueprint 65, 68 and 69) ----------------------------
# LynkExchange business tiers (with LynkOmni's part of their own exchanges), LynkVote, LynkHR, LynkProj, LynkSchool,
# LynkProperty, LynkFiles and LynkJobs, plus LynkJobs Pass for job seekers. Shown as their OWN stream, kept OUTSIDE the agreed
# totals until pilot data exists, so no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such. Extras,
# featured jobs, freelance work, paid contest votes and government agreements are left out until there is pilot data.
NEW_FAMILY_ASSUMPTIONS = {
    "tiers": {                                                          # Plus / Pro / Max, percent of all merchants
        "lynkexchange": (Decimal("1.5"), Decimal("0.5"), Decimal("0.1")), "lynkvote": (Decimal("1"), Decimal("0.3"), Decimal("0.05")),
        "lynkhr": (Decimal("2"), Decimal("0.8"), Decimal("0.15")), "lynkproject": (Decimal("2.5"), Decimal("1"), Decimal("0.2")),
        "lynkschool": (Decimal("0.5"), Decimal("0.2"), Decimal("0.05")), "lynkproperty": (Decimal("1"), Decimal("0.4"), Decimal("0.1")),
        "lynkfiles": (Decimal("3"), Decimal("1"), Decimal("0.2")), "lynkjobs": (Decimal("1"), Decimal("0.3"), Decimal("0.05")),
        "lynkacademy": (Decimal("1"), Decimal("0.3"), Decimal("0.05")),   # organisations that are not schools (a school gets it with LynkSchool)
    },
    "exchange_volume_usd": (5_000, 25_000, 150_000),                    # a Plus / Pro / Max business's own exchanges a month
    "six_bundle_share": Decimal("0.3"),                                 # share of the six held with another of them or LynkAttend (20% off)
    "vote_bundle_share": Decimal("0.2"),                                # share of LynkVote held with LynkAttend, LynkQueue, LynkSurvey or LynkBooking
    "jobs_pass": (Decimal("0.5"), Decimal("0.2"), Decimal("0.05")),     # Plus / Pro / Max seekers, as a percent of all merchants (a proxy)
}


def new_families(stage):
    """Monthly USD for one stage (whole dollars): the eight new families' plans (price index and conversion applied, less the 20%
    bundle discounts on the assumed shares), LynkOmni's part of LynkExchange business exchanges, and LynkJobs Pass. An ASSUMPTION,
    outside the ecosystem totals."""
    a, pct = NEW_FAMILY_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    out = {}
    for fam, shares in a["tiers"].items():
        subs = [m * s * pct * conv for s in shares]
        plans = sum(n * Decimal(str(p)) for n, p in zip(subs, billing.FAMILIES[fam][3][1:]))
        if fam in billing.SIX_FAMILIES:
            plans *= 1 - a["six_bundle_share"] * Decimal(billing.SIX_BUNDLE_DISCOUNT_BPS) / 10_000
        if fam == "lynkvote":
            plans *= 1 - a["vote_bundle_share"] * Decimal(billing.VOTE_BUNDLE_DISCOUNT_BPS) / 10_000
        if fam == "lynkexchange":
            plans += sum(n * v * Decimal(billing.exchange_part_bps(t, v * 100)) / 10_000
                         for n, v, t in zip(subs, a["exchange_volume_usd"], ("plus", "pro", "max")))
        out[fam] = plans * idx
    seekers = [m * s * pct * conv for s in a["jobs_pass"]]
    out["jobs_pass"] = sum(n * Decimal(str(p)) for n, p in zip(seekers, billing.JOBS_PASS_PRICES[1:])) * idx
    res = {k.replace("lynk", ""): _r(v) for k, v in out.items()}
    res.update(month=_r(sum(out.values())), assumption=True)
    return res


# ---- BETTING UPDATE: LynkBet (owner 2026-11-24, master blueprint section 86) -------------------------------------------------
# LynkBet's shop plans (per shop, with extra counters and kiosks) and the licensed operators' share of the money they keep on bets
# taken through LynkBet shops (1.5% of each month's first $1,000,000 and 1% above). LynkOmni never takes a cut of a shop's
# commission. Shown as its OWN stream, kept OUTSIDE the agreed totals until pilot data exists, so no agreed figure moves. EVERY
# number below is an ASSUMPTION, labelled as such.
BET_ASSUMPTIONS = {
    "tiers": (Decimal("0.5"), Decimal("0.2"), Decimal("0.05")),        # Plus / Pro / Max betting shops, percent of all merchants
    "extra_counters": (1, 2, 0),                                        # extra counters per Plus / Pro / Max shop
    "extra_kiosks": (0, 0, 1),                                          # extra kiosks per Plus / Pro / Max shop
    "pos_bundle_share": Decimal("0.4"),                                 # share of LynkBet plans held with a paid LynkPOS plan (20% off)
    "operators": {"stage1": 1, "stage2": 5, "stage3": 25},              # licensed operators signed through the Partner Hub
    "ggr_per_operator_usd": {"stage1": 20_000, "stage2": 150_000, "stage3": 1_200_000},   # money each keeps a month through LynkBet shops
}


def betting(stage):
    """Monthly USD for one stage (whole dollars): LynkBet shop plans with their extras (price index and conversion applied, less the
    20% LynkPOS bundle discount on the assumed share) and the operators' share. An ASSUMPTION, outside the ecosystem totals."""
    a, pct = BET_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    subs = [m * s * pct * conv for s in a["tiers"]]
    plans = sum(n * Decimal(str(p)) for n, p in zip(subs, billing.FAMILIES["lynkbet"][3][1:]))
    plans *= 1 - a["pos_bundle_share"] * Decimal(billing.BET_BUNDLE_DISCOUNT_BPS) / 10_000
    extras = sum(n * x * Decimal(c or 0) / 100 for n, x, c in zip(subs, a["extra_counters"], billing.BET_EXTRA_COUNTER_CENTS[1:]))
    extras += sum(n * x * Decimal(c or 0) / 100 for n, x, c in zip(subs, a["extra_kiosks"], billing.BET_EXTRA_KIOSK_CENTS[1:]))
    shops = (plans + extras) * idx
    share = Decimal(a["operators"][stage] * billing.bet_operator_share_cents(a["ggr_per_operator_usd"][stage] * 100)) / 100
    return {"plans": _r(shops), "operator_share": _r(share), "month": _r(shops + share), "assumption": True}


# ---- CHECK UPDATE: LynkCheck (owner 2026-12-23, master blueprint section 117) -----------------------------------------------------
# LynkCheck's plans per organisation ($0/$9/$29/$79) and LynkOmni's 10% on top of partner checks (the partner's price is carried by
# whoever needs the check and never LynkOmni's money). Shown as its OWN stream, kept OUTSIDE the agreed totals until real data
# exists, so no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such.
CHECK_ASSUMPTIONS = {
    "tiers": (Decimal("2"), Decimal("0.6"), Decimal("0.1")),            # Plus / Pro / Max LynkCheck plans, percent of all merchants
    "partner_checks": (20, 150, 1500),                                  # paid partner checks a month per Plus / Pro / Max plan
    "partner_price_usd": Decimal("1.00"),                               # average partner price of a check before the price index
}


def checking(stage):
    """Monthly USD for one stage (whole dollars): LynkCheck plans (price index and conversion applied) and LynkOmni's share on
    partner checks. An ASSUMPTION, outside the ecosystem totals."""
    a, pct = CHECK_ASSUMPTIONS, Decimal("0.01")
    m, idx, conv = Decimal(MERCHANTS[stage]), INDEX[stage], CONVERSION[stage]
    subs = [m * s * pct * conv for s in a["tiers"]]
    plans = sum(n * Decimal(str(p)) for n, p in zip(subs, billing.FAMILIES["lynkcheck"][3][1:])) * idx
    fees = sum(n * c for n, c in zip(subs, a["partner_checks"])) * a["partner_price_usd"] * idx
    share = fees * Decimal(billing.SERVICE_FEES["check_partner_share_bps"]) / 10_000
    return {"plans": _r(plans), "partner_share": _r(share), "month": _r(plans + share), "assumption": True}


# ---- MAP: LynkMap (owner approved and locked 2026-12-24) ------------------------------------------------------------------------
# LynkMap's plans per organisation ($0/$9/$29/$79; free for people) and the map API. Shown as its OWN stream, kept OUTSIDE the agreed
# totals until real data exists, so no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such.
MAP_ASSUMPTIONS = {
    "tiers": (Decimal("2"), Decimal("0.6"), Decimal("0.1")),            # Plus / Pro / Max LynkMap plans, percent of all merchants
    "api_calls": (0, 2_000_000, 200_000_000),                           # paid map, search and route calls a month above the free ones, per stage
    "api_mix": (Decimal("0.8"), Decimal("0.1"), Decimal("0.1")),        # map pieces, searches, routes
}


def mapping(stage):
    """Monthly USD for one stage (whole dollars): LynkMap plans (price index and conversion applied) and the map API. An
    ASSUMPTION, outside the ecosystem totals."""
    a, i = MAP_ASSUMPTIONS, list(MERCHANTS).index(stage)
    subs = [Decimal(MERCHANTS[stage]) * s * Decimal("0.01") * CONVERSION[stage] for s in a["tiers"]]
    plans = sum(n * Decimal(str(p)) for n, p in zip(subs, billing.FAMILIES["lynkmap"][3][1:])) * INDEX[stage]
    P = billing.API_PRICES
    api = Decimal(a["api_calls"][i]) / 1000 * sum(m * P[k] for m, k in zip(a["api_mix"], ("map_tiles_per_1000_cents", "geocoding_per_1000_cents", "routing_per_1000_cents"))) / 100
    return {"plans": _r(plans), "api": _r(api), "month": _r(plans + api), "assumption": True}


# ---- SUPPORT: LynkSupport as a business's own help desk (owner locked 2026-12-25) ----------------------------------------------
# LynkSupport's plans per organisation ($0/$15/$49/$149) with extra helpers. Shown as its OWN stream, kept OUTSIDE the agreed totals
# until real data exists, so no agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such.
SUPPORT_ASSUMPTIONS = {
    "tiers": (Decimal("2"), Decimal("0.6"), Decimal("0.1")),            # Plus / Pro / Max LynkSupport plans, percent of all merchants
    "extra_helpers": (1, 3, 20),                                        # helpers above the included ones per Plus / Pro / Max plan
}


def supporting(stage):
    """Monthly USD for one stage (whole dollars): LynkSupport plans and extra helpers (price index and conversion applied). An
    ASSUMPTION, outside the ecosystem totals."""
    a, idx = SUPPORT_ASSUMPTIONS, INDEX[stage]
    subs = [Decimal(MERCHANTS[stage]) * s * Decimal("0.01") * CONVERSION[stage] for s in a["tiers"]]
    plans = sum(n * Decimal(str(p)) for n, p in zip(subs, billing.FAMILIES["lynksupport"][3][1:])) * idx
    each = [d["extra_helper_cents"] for d in billing.FEATURES["lynksupport"][1:]]
    helpers = sum(n * h * Decimal(c) / 100 for n, h, c in zip(subs, a["extra_helpers"], each)) * idx
    return {"plans": _r(plans), "extra_helpers": _r(helpers), "month": _r(plans + helpers), "assumption": True}


# ---- MARKETPLACE UPDATE: LynkOmni's share of delivery fees (owner 2026-12-01, master blueprint 104.7) ------------
# 10% of the delivery fee, only on deliveries by companies or riders signed up on LynkOmni (0% on a seller's own riders or outside
# company), taken by the payment partner. Shown as its OWN stream, kept OUTSIDE the agreed totals until pilot data exists, so no
# agreed figure moves. EVERY number below is an ASSUMPTION, labelled as such.
DELIVERY_ASSUMPTIONS = {
    "sellers": {"stage1": Decimal("0.02"), "stage2": Decimal("0.05"), "stage3": Decimal("0.08")},   # merchants using LynkOmni's deliverers
    "deliveries": 150,                                                   # matched deliveries such a merchant sends a month
    "fee_usd": Decimal("1.50"),                                          # average delivery fee before the price index
}


def delivery_update(stage):
    """Monthly USD for one stage (whole dollars): LynkOmni's share of the fees of matched deliveries (price index applied). An
    ASSUMPTION, outside the ecosystem totals."""
    a = DELIVERY_ASSUMPTIONS
    fees = Decimal(MERCHANTS[stage]) * a["sellers"][stage] * a["deliveries"] * a["fee_usd"] * INDEX[stage]
    share = fees * Decimal(billing.SERVICE_FEES["delivery_share_bps"]) / 10_000
    return {"deliveries": _r(Decimal(MERCHANTS[stage]) * a["sellers"][stage] * a["deliveries"]), "month": _r(share), "assumption": True}
