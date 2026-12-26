"""Subscription families, bundles and billing rules (blueprint section 14).
Rules: one subscription per product per account; the highest tier wins and tiers never stack; a bundle (LynkSuite, LynkOps)
replaces its member products at the matching tier; a product held above a bundle's tier is billed only for the difference;
LynkSuite also replaces LynkOps; add-on families are never inside LynkSuite; subscriptions never discount transaction fees;
a subscriber is counted once per paid subscription.
Prices are standard USD and LOCKED (version 3, 2026-11-08; pinned by tests/test_price_lock.py). They are not market-tested, so
adjust them later on purpose, together with the blueprint and finance/revenue_model.py. Regional price index comes from the country pack."""
from core.money import to_minor

# Every standard price in FAMILIES is in US dollars (the price list's own currency, never a guess about the customer).
PRICE_CURRENCY = "USD"
from core.regions import country
from core import names, saver
from services.control import COMPANY

MT = ("free", "plus", "pro", "max")
# id: full name, short name, tiers, standard USD price per tier, kind, inside LynkSuite?
FAMILIES = {
 "lynkpos":      ("LynkOmni Point of Sale", "LynkPOS", MT, (0, 15, 35, 89), "merchant", True),      # PAYMENTS INTERNAL top-up 2026-11-29 (was 12, 29, 79): carries payments
 "lynkacc":      ("LynkOmni Accounting", "LynkAcc", MT, (0, 6, 19, 49), "merchant", True),       # took over LynkLedger (2026-11-07); OFFICE UPDATE top-up 2026-11-18 (was 15, 40)
 "lynkinv":      ("LynkOmni Invoicing", "LynkInv", MT, (0, 7, 19, 48), "merchant", True),        # PAYMENTS INTERNAL top-up 2026-11-29 (was 5, 15, 39);        # moved out of LynkCart (2026-11-07); OFFICE UPDATE top-up (was 12, 32)
 "lynkcrm":      ("LynkOmni CRM", "LynkCRM", MT, (0, 6, 19, 49), "merchant", True),             # OFFICE UPDATE top-up 2026-11-18 (was 15, 40)
 "lynkstock":    ("LynkOmni Inventory and Reordering", "LynkStock", MT, (0, 3, 9, 22), "merchant", True),
 "lynkrewards":  ("LynkOmni Loyalty", "LynkRewards", MT, (0, 3, 9, 22), "merchant", True),
 "lynkstat":     ("LynkOmni Analytics", "LynkStat", MT, (0, 12, 29, 79), "merchant", True),      # took over LynkDash (2026-11-08)
 "lynkgrow":     ("LynkOmni Growth Engine", "LynkGrow", MT, (0, 4, 12, 32), "merchant", True),
 "lynkchat":     ("LynkOmni Chat", "LynkChat", MT, (0, 4, 11, 27), "merchant", True),
 "lynksupport":  ("LynkOmni Support", "LynkSupport", MT, (0, 15, 49, 149), "merchant", False),    # SUPPORT (owner locked 2026-12-25): a business's own help desk, per organisation with its helpers, outside LynkSuite; LynkOmni's own help stays free for everyone
 "lynkassist":   ("LynkOmni Assistant", "LynkAssist", MT, (0, 6, 15, 35), "merchant", False),
 "lynkvcard":    ("LynkOmni Virtual Card", "LynkVCard", MT, (0, 4, 12, 30), "merchant", False),   # add-on family, never inside LynkSuite
 "lynkdev":      ("LynkOmni Developer Infrastructure", "LynkDev", ("free", "starter", "business", "enterprise"), (0, 500, 2500, 15000), "developer", False),
 "lynkbooking":  ("LynkOmni Bookings Membership", "LynkBooking", MT, (0, 1.99, 3.99, 7.99), "consumer", False),   # BOOKING UPDATE (2026-11-18): the customer membership, shown as LynkBooking Pass; was 4.99, 9.99, 19.99
 "lynkessential": ("LynkOmni Essentials Membership", "LynkEssential", MT, (0, 2.99, 5.99, 11.99), "consumer", False),
 # LOCATION UPDATE (owner approved 2026-11-26, blueprint 91): four products on one shared location core, each its own family outside
 # LynkSuite. LynkMotion has three ladders (Land, Sea, Air) that replace its earlier $0/$9/$29/$79; LynkGuard is unchanged.
 "lynkmotion_land": ("LynkOmni Motion Land", "LynkMotion Land", MT, (0, 15, 49, 149), "movement", False),   # everyday tracking: vehicles, things, workers on shift
 "lynkmotion_sea":  ("LynkOmni Motion Sea", "LynkMotion Sea", MT, (0, 19, 69, 199), "movement", False),     # vessels
 "lynkmotion_air":  ("LynkOmni Motion Air", "LynkMotion Air", MT, (0, 29, 99, 299), "movement", False),     # aircraft and drones
 "lynkmap":      ("LynkOmni Maps", "LynkMap", MT, (0, 9, 29, 79), "movement", False),            # MAP (owner approved and locked 2026-12-24): per organisation, free for people, outside LynkSuite
 "lynktrace":    ("LynkOmni Trace", "LynkTrace", MT, (0, 9, 29, 79), "movement", False),         # order and delivery tracking
 "lynkguard":    ("LynkOmni Guard", "LynkGuard", MT, (0, 15, 49, 149), "movement", False),    # NEW UPDATE 1 (2026-11-10): vehicle and asset protection
 "lynksentry":   ("LynkOmni Sentry", "LynkSentry", MT, (0, 9, 29, 79), "movement", False),       # theft and incident alerts; safety alerts free for everyone
 "lynkcctv":     ("LynkOmni CCTV", "LynkCCTV", MT, (0, 19, 59, 149), "security", False),         # CCTV UPDATE (owner approved 2026-11-26, blueprint 89)
 "lynkgate":     ("LynkOmni Gate", "LynkGate", MT, (0, 29, 89, 249), "security", False),         # GATE UPDATE (owner approved 2026-11-26, blueprint 90)
 "lynkattend":   ("LynkOmni Attendance", "LynkAttend", MT, (0, 49.5, 95, 179), "people", False),   # NEW UPDATE 4 (LynkA, 2026-11-11)
 "lynkqueue":    ("LynkOmni Queue", "LynkQueue", MT, (0, 55, 115, 249), "people", False),           # NEW UPDATE 4 (LynkQ, 2026-11-11)
 "lynksurvey":   ("LynkOmni Survey", "LynkSurvey", MT, (0, 59, 155, 249), "people", False),         # NEW UPDATE 4 (LynkS, 2026-11-11)
 # Section 4 part 1b (19 November 2026): the families agreed on 18 November (blueprint 65, 68 and 69). Each is outside LynkSuite,
 # priced per organisation (never per user); the full services are built in their own build sections (4B, 8B, 9B, 10, 14).
 "lynkexchange": ("LynkOmni Exchange", "LynkExchange", MT, (0, 9, 29, 79), "money", False),         # EXCHANGE UPDATE (blueprint 65.6): business tiers
 "lynkvote":     ("LynkOmni Voting", "LynkVote", MT, (0, 9, 29, 99), "people", False),              # VOTE UPDATE (blueprint 68.11)
 "lynkcheck":    ("LynkOmni Check", "LynkCheck", MT, (0, 9, 29, 79), "people", False),             # CHECK UPDATE (owner approved 2026-12-23, blueprint 117.13): per organisation, outside LynkSuite
 "lynkhr":       ("LynkOmni People and HR", "LynkHR", MT, (0, 9, 29, 79), "office", False),        # SIX SERVICES UPDATE (blueprint 69.11)
 "lynkproject":  ("LynkOmni Projects", "LynkProj", MT, (0, 5, 15, 39), "office", False),
 "lynkschool":   ("LynkOmni School", "LynkSchool", MT, (0, 19, 55, 139), "office", False),   # Pro and Max topped up 2026-11-19 (blueprint 78.18)
 "lynkacademy":  ("LynkOmni Academy", "LynkAcademy", MT, (0, 19, 49, 129), "office", False),   # blueprint 78.12; per organisation, active learners only
 "lynkproperty": ("LynkOmni Property", "LynkProperty", MT, (0, 9, 29, 79), "office", False),
 "lynkfiles":     ("LynkOmni Files", "LynkFiles", MT, (0, 4, 11, 29), "office", False),
 "lynkjobs":     ("LynkOmni Jobs", "LynkJobs", MT, (0, 15, 45, 129), "office", False),            # employers; seekers' LynkJobs Pass: JOBS_PASS_PRICES
 "lynkbet":      ("LynkOmni Betting", "LynkBet", MT, (0, 7, 19, 45), "merchant", False),   # BETTING UPDATE (owner 2026-11-24, blueprint 86): per shop, add-on outside LynkSuite
 "lynkops":      ("LynkOmni Operations", "LynkOps", MT, (0, 21, 51, 133), "bundle", True),       # PAYMENTS INTERNAL top-up 2026-11-29 (was 20, 49, 129);       # a tier: LynkAcc, LynkInv, LynkCRM and LynkStat together
 "lynksuite":    ("LynkOmni Suite", "LynkSuite", MT, (0, 32, 81, 205), "suite", False),   # PAYMENTS INTERNAL top-up 2026-11-29 (was 29, 75, 195)
}
# PAYMENTS INTERNAL (owner 2026-11-29): LynkMPay, LynkCart and LynkRecover are LynkOmni's internal payment engines, never products:
# no plan, no price, no product page, no place in the website menus, footer or pricing. Each service that takes money uses them
# (PAYMENT_SERVICES) and gets their features at its OWN tier (owner: "assigned to the other services based on the tier of the
# services"); the services that carry payments were topped up to make up for the retired tiers. LynkOmni earns only its share of
# each payment, taken by the licensed partner (SERVICE_FEES payment_partner_share_bps, an assumption until contracts).
ENGINES = {
 "lynkmpay":     ("LynkOmni Merchant Payments", "LynkMPay", MT, "engine"),
 "lynkcheckout": ("LynkOmni Pay-by-Link and QR", "LynkCart", MT, "engine"),
 "lynkrecover":  ("LynkOmni Payment Failure Recovery", "LynkRecover", MT, "engine"),
}
SERVICES = {**{k: v[2] for k, v in FAMILIES.items()}, **{k: v[2] for k, v in ENGINES.items()}}   # every service id and its tiers
_ALL_ENGINES = ("lynkmpay", "lynkcheckout", "lynkrecover")
PAYMENT_SERVICES = {          # service: the engines it uses; the engines' features follow this service's own tier
    "lynkpos": _ALL_ENGINES, "lynkinv": _ALL_ENGINES, "lynkschool": _ALL_ENGINES, "lynkacademy": _ALL_ENGINES,
    "lynkproperty": _ALL_ENGINES, "lynkjobs": _ALL_ENGINES, "lynkbooking": ("lynkmpay", "lynkcheckout"),
    "lynkbet": ("lynkmpay",), "lynkessential": ("lynkmpay", "lynkrecover"),
}

BUNDLE_KINDS = ("bundle", "suite")
OPS_MEMBERS = ["lynkacc", "lynkinv", "lynkcrm", "lynkstat"]          # the four services inside LynkOps (LynkStat joined 2026-11-08)
SUITE_MEMBERS = [k for k, v in FAMILIES.items() if v[5] and v[4] not in BUNDLE_KINDS]   # the nine products inside LynkSuite
BUNDLES = {"lynkops": OPS_MEMBERS, "lynksuite": SUITE_MEMBERS + ["lynkops"]}             # LynkSuite also replaces LynkOps
# A tier of one product that includes a tier of another (never billed twice): LynkPOS Pro and Max include LynkRewards Plus and Pro;
# each LynkSchool tier includes the same LynkAcademy tier for that school's own enrolled learners and staff (blueprint 78.17).
INCLUDES = {("lynkpos", "pro"): {"lynkrewards": "plus"}, ("lynkpos", "max"): {"lynkrewards": "pro"},
            ("lynkschool", "plus"): {"lynkacademy": "plus"}, ("lynkschool", "pro"): {"lynkacademy": "pro"},
            ("lynkschool", "max"): {"lynkacademy": "max"},
            # SUPPORT (owner locked 2026-12-25): each LynkSupport plan includes the same LynkChat plan, never billed twice.
            ("lynksupport", "plus"): {"lynkchat": "plus"}, ("lynksupport", "pro"): {"lynkchat": "pro"}, ("lynksupport", "max"): {"lynkchat": "max"}}


# LynkChat's plan (CHAT, owner locked 2026-12-25; project doc claude/lynkomni-support-chat-plans.md 3 and 4). Prices do not change.
# At a limit nothing is cut off: customers can always write and are always answered, the owner is told at 80 of 100 and nothing is
# charged without a yes. None is no limit. The conversation and assistant numbers are working values until the real server cost is
# known; a change needs the owner's yes. "extra_1000_cents" is the price of 1,000 more conversations (None: move up instead).
CHAT_LIMITS = {
    "free": dict(staff=1, conversations=500, extra_1000_cents=None, assistant_solved=20, history_months=6, links=1, file_mb=100, saved_replies=10, queues=1, paths=0,
                 shared_open=3, offer_people=100, side_threads=False, suppliers=False, calls=("voice_note",), ask_requests=5, basket=False, paid_advice=False, brands=1, api=False,
                 look=dict(colours=1, any_colour=False, ready=3, welcome=1, footers=3, own_footer="contact", powered_by="required", buttons=3, own_addresses=0, before=1)),
    "plus": dict(staff=2, conversations=3000, extra_1000_cents=300, assistant_solved=100, history_months=24, links=5, file_mb=500, saved_replies=None, queues=3, paths=1,
                 shared_open=20, offer_people=2000, side_threads=False, suppliers=False, calls=("voice_note", "call"), ask_requests=50, basket=True, paid_advice=True, brands=1, api=False,
                 look=dict(colours=1, any_colour=True, ready=12, welcome=3, footers=10, own_footer="links", powered_by="removable", buttons=10, own_addresses=0, before=3)),
    "pro": dict(staff=5, conversations=15000, extra_1000_cents=200, assistant_solved=300, history_months=60, links=50, file_mb=2048, saved_replies=None, queues=None, paths=20,
                shared_open=200, offer_people=20000, side_threads=True, suppliers=False, calls=("voice_note", "call", "video"), ask_requests=500, basket=True, paid_advice=True, brands=5, api=False,
                look=dict(colours=4, any_colour=True, ready=30, welcome=20, footers=25, own_footer="columns", powered_by="removable", buttons=None, own_addresses=1, before=10)),
    "max": dict(staff=None, conversations=100000, extra_1000_cents=100, assistant_solved=1000, history_months=None, links=None, file_mb=5120, saved_replies=None, queues=None, paths=None,
                shared_open=None, offer_people=200000, side_threads=True, suppliers=True, calls=("voice_note", "call", "video", "call_desk"), ask_requests=None, basket=True, paid_advice=True, brands=None, api=True,
                look=dict(colours=None, any_colour=True, ready=None, welcome=None, footers=None, own_footer="free", powered_by="removable", buttons=None, own_addresses=None, before=None)),
}

def bundle_price(bundle, tier):
    """What a bundle's members cost at this tier when bought separately (LynkOps counted at its own price inside LynkSuite)."""
    i = MT.index(tier)
    members = [m for m in BUNDLES[bundle] if not (bundle == "lynksuite" and m in OPS_MEMBERS)]
    return sum(FAMILIES[m][3][i] for m in members)
# What each tier adds. Higher tiers include everything below. None means unlimited.
FEATURES = {
 "lynkpos": [dict(devices=1, users=1, products=100, history_months=3, ads=True, sales_per_month=None, agent_services=True, agent_partners=1, outlets=1,
                  receipts=("print", "qr"), customer_credit="view", daily_close="screen", stock_at_till="counts", staff="owner", rewards_included=None, pickup_orders=False),
             dict(devices=2, users=3, products=None, history_months=24, ads=False, agent_partners=3, receipts=("print", "qr", "message"), customer_credit="full",
                  daily_close="nightly_summary", staff="shifts_cash_counts"),
             dict(devices=5, users=10, branches=3, history_months=None, discount_rules=True, staff_cash_controls=True, agent_partners=None, outlets=3,
                  stock_at_till="barcodes_variants_alerts", staff="tracking", rewards_included="plus", pickup_orders=True, staff_commissions=True),
             dict(devices=None, users=None, branches=None, outlets=None, custom_roles=True, api=True, custom_domain=True, several_businesses=True,
                  rewards_included="pro", payroll_lite=True, custom_receipts=True, dedicated_manager=True)],   # seat price and hardware are PLACEHOLDERS
 "lynkacc": [dict(users=1, daily_profit=True, monthly_profit=True, cash_and_mobile_money=True, accountant_access="view", audit_fee_cents=250,
                  gift_cards_and_deposits=True, payment_costs=True, matching_centre="by_hand", auto_match=False),   # 67.17: the office side on every tier
             dict(users=3, full_books=True, tax_estimate=True, bank_accounts=True, statement_import=True, weekly_report=True, accountant_access="full",
                  matching_centre="automatic", auto_match=True),
             dict(users=10, multi_branch_totals=True, credit_ledger=True, collections=True, full_statements=True, journal=True, tax_presets=True, several_currencies=True, audit_fee_cents=150),
             dict(users=None, exports=True, integrations=True, consolidation=True, payroll_lite=True, api=True, audit_fee_cents=0)],   # LynkAudit exports; included at Max
 "lynkinv": [dict(powered_by="required", users=1, invoices_per_month=5, invoice_branding="lynkomni", invoice_series=1, quotes=True, credit_notes=True, pay_link=True,
                  sending=("link", "qr", "email"), auto_reminders=False, partial_payments=False, recurring_invoices=False),
             dict(powered_by="removable", users=3, invoices_per_month=None, invoice_branding="logo", sending=("link", "qr", "email", "chat", "message"), auto_reminders=True),
             dict(users=10, invoice_branding="full", invoice_series=3, recurring=True, recurring_invoices=True, partial_payments=True, deposits=True),
             dict(users=None, invoice_series=None, customer_portal=True, custom_domain=True, invoice_api=True)],   # limits are PLACEHOLDERS; credit notes and a pay link at every tier
 "lynkcrm": [dict(users=1, customers=50, timeline=True, notes=True),
             dict(users=3, customers=500, follow_ups=True, reminders=True, groups=True, consented_messages=True),
             dict(users=10, customers=None, leads=True, pipeline=True, tasks=True, roles=("owner", "accountant", "sales", "viewer")),
             dict(users=None, pipelines=None, staff_sales=True, api=True)],
 "lynkstock": [dict(products=100), dict(products=None, low_stock_alerts=True, supplier_comparison=True), dict(reorder_drafts=True, batch_expiry=True, multi_location=True), dict(auto_reorder=True, forecasting=True)],
 "lynkrewards": [dict(members=50, points=True), dict(members=500), dict(members=5000, coupons=True, referrals=True), dict(members=None, brand_offers=True, segments=True)],
 "lynkstat": [dict(businesses=1, viewers=1, imported_records_per_month=1000, outside_sources=1, history_months=3, today_view=True, daily_close=True, score=True, exports=True,
                   analytics=("business_basics",), reports=("daily_summary",), forecasts=False),
              dict(viewers=3, imported_records_per_month=25000, outside_sources=3, history_months=24, analytics=("business", "customers"), score_details=True,
                   reports=("daily_summary", "daily_alert", "weekly"), simple_alerts=True, full_reports=True, setup_fee_cents=9900),
              dict(businesses=3, viewers=10, imported_records_per_month=250000, outside_sources=10, history_months=60, multi_branch=True, team_comparison=True,
                   analytics=("business", "customers", "products", "marketing", "money"), custom_dashboards=True, benchmark=True, sell_through=True,
                   reports=("daily_summary", "daily_alert", "weekly", "monthly", "assist_weekly_insight"), forecasts=True),
              dict(businesses=None, viewers=None, imported_records_per_month=1000000, outside_sources=None, history_months=None, predictions=True,
                   custom_ai_reports=True, consolidation=True, white_label=True, api=True, webhooks=True, custom_reports=True, scheduled_reports=True)],   # LynkStat (took over LynkDash); LynkOmni's own data is never counted
 "lynkgrow": [dict(found_report="month_total", daily_insight=True), dict(found_report="monthly", weekly_insights=True), dict(found_report="weekly", full_intelligence=True, marketplace_tools=True, financing_access=True), dict(found_report="daily", business_protection=True, priority_financing=True)],
 # LynkChat's month and history are CHAT_LIMITS above, shown on the plan cards from here (owner locked 2026-12-25; prices unchanged).
 "lynkchat": [dict(seats=1, customer_messaging=True, conversations_per_month=CHAT_LIMITS["free"]["conversations"], extra_1000_conversations_cents=None,
                   assistant_solved_per_month=CHAT_LIMITS["free"]["assistant_solved"], chat_history_months=CHAT_LIMITS["free"]["history_months"]),
              dict(seats=2, shared_inbox=True, saved_replies=True, conversations_per_month=CHAT_LIMITS["plus"]["conversations"], extra_1000_conversations_cents=CHAT_LIMITS["plus"]["extra_1000_cents"],
                   assistant_solved_per_month=CHAT_LIMITS["plus"]["assistant_solved"], chat_history_months=CHAT_LIMITS["plus"]["history_months"]),
              dict(seats=5, team_inbox=True, automation=True, conversations_per_month=CHAT_LIMITS["pro"]["conversations"], extra_1000_conversations_cents=CHAT_LIMITS["pro"]["extra_1000_cents"],
                   assistant_solved_per_month=CHAT_LIMITS["pro"]["assistant_solved"], chat_history_months=CHAT_LIMITS["pro"]["history_months"]),
              dict(seats=None, api=True, priority_messaging=True, conversations_per_month=CHAT_LIMITS["max"]["conversations"], extra_1000_conversations_cents=CHAT_LIMITS["max"]["extra_1000_cents"],
                   assistant_solved_per_month=CHAT_LIMITS["max"]["assistant_solved"], chat_history_months=CHAT_LIMITS["max"]["history_months"])],
 # LynkSupport (owner locked 2026-12-25, claude/lynkomni-support-chat-plans.md; LOCKED by tests/test_price_lock.py): per organisation.
 # The same limits as catalog/support-plans.v1.json, which the screens read (tests/test_price_lock.py compares the two). Nobody is ever
 # cut off at a limit. The same LynkChat plan is inside for support conversations, never billed twice.
 "lynksupport": [dict(chat_included="free", helpers_included=2, extra_helper_cents=None, tickets_per_month=100, assistant_solved_per_month=25, ticket_history_months=6, help_pages=1,
                      help_articles=20, teams=1, opening_calendars=1, ready_answers=20, automation_rules=3, brands=1, own_addresses=0, promised_times=True, own_logo=True, powered_by="required",
                      linked_tickets=False, side_tasks=False, ask_an_expert=False, conversation_reviews=False, custom_reports=False, forecasting=False, change_history=False, api=False,
                      company_login=False, custom_roles=False, approval=False, routing_advice=False, try_changes=False, stricter_rules=False),
                 dict(chat_included="plus", helpers_included=5, extra_helper_cents=400, tickets_per_month=2000, assistant_solved_per_month=100, ticket_history_months=24,
                      help_articles=200, teams=5, opening_calendars=3, ready_answers=200, automation_rules=20, powered_by="removable", linked_tickets=True, side_tasks=True),
                 dict(chat_included="pro", helpers_included=20, extra_helper_cents=300, tickets_per_month=20000, assistant_solved_per_month=500, ticket_history_months=60, help_pages=5,
                      help_articles=None, teams=25, opening_calendars=None, ready_answers=None, automation_rules=200, brands=5, own_addresses=1, ask_an_expert=True, conversation_reviews=True,
                      custom_reports=True, forecasting=True, change_history=True, api="read"),
                 dict(chat_included="max", helpers_included=75, extra_helper_cents=200, tickets_per_month=None, assistant_solved_per_month=2500, ticket_history_months=None, help_pages=None,
                      teams=None, automation_rules=None, brands=None, own_addresses=None, api=True, company_login=True, custom_roles=True, approval=True, routing_advice=True,
                      try_changes=True, stricter_rules=True)],
 "lynkmpay": [dict(providers=1, proof_packs_per_month=3, proof_fee_cents=500, split_max_legs=0, split_discount_pct=0),
              dict(providers=2, higher_limits=True, proof_packs_per_month=20, split_max_legs=2),
              dict(providers=None, auto_routing=True, fast_reconciliation=True, proof_packs_per_month=100, proof_fee_cents=400, split_max_legs=5),
              dict(custom_limits=True, dedicated_support=True, proof_packs_per_month=None, proof_fee_cents=300, split_max_legs=None, split_discount_pct=20)],   # LynkProof and LynkSplit live here; numbers are PLACEHOLDERS
 "lynkrecover": [dict(retry_prompt=True), dict(auto_retries=True), dict(rerouting=True), dict(recovery_analytics=True, priority_handling=True)],
 "lynkcheckout": [dict(powered_by="required", static_qr=True),
                  dict(powered_by="removable", payment_links=True),
                  dict(powered_by="removable", branded_links=True, recurring=True),
                  dict(powered_by="removable", api=True, custom_domain=True)],   # invoicing moved to LynkInv (2026-11-07); powered_by: the small "Powered by LynkOmni" wordmark is required on Free and removable on paid tiers (DECIDED 2026-11-06: Plus is the first tier that removes it; pinned by tests/test_brand.py)
 "lynkops": [dict(contains="free"), dict(contains="plus"), dict(contains="pro"), dict(contains="max")],   # a tier: its members carry the features
 "lynkassist": [dict(ai_questions=10, custom_automations=0, drafts=True, explain=True, weekly_insight=False, automation_builder=False),
                dict(ai_questions=100, custom_automations=3, weekly_insight=True),
                dict(ai_questions=500, custom_automations=20, automation_builder=True, chat_suggested_replies=True),
                dict(ai_questions=None, custom_automations=None, custom_ai_reports=True)],   # LynkAssist everywhere (blueprint 45); built-in automations come with each family
 # LynkVCard (MASTER UPDATE section 61): one plan covers the prepaid, debit and credit groups; card counts and the monthly cap are
 # shared across the groups; credit_kinds are what a lender may offer on that tier (the lender alone decides); physical debit and
 # credit cards are on demand at the issuer's fee on HUB and CORE and included on OMNI; EDGE stays virtual. Placeholders until a contract.
 "lynkvcard": [dict(card_groups=("prepaid", "debit", "credit"), credit_kinds=("secured",), physical_groups=(), single_use_group="prepaid", active_cards=1, new_cards_per_month=6, monthly_cap_usd=500, users=1, single_use_only=True, manual_freeze=True, card_expiry_hours=24, fx_fee_pct=1.5),
               dict(card_groups=("prepaid", "debit", "credit"), credit_kinds=("secured", "charge"), physical_groups=("debit", "credit"), physical_included=False, active_cards=3, new_cards_per_month=20, monthly_cap_usd=3000, users=3, single_use_only=False, team_cards=True, supplier_auto_cards=True, category_locks=True, card_expiry_hours=90 * 24, fx_fee_pct=1.0),
               dict(card_groups=("prepaid", "debit", "credit"), credit_kinds=("secured", "charge", "credit"), physical_groups=("debit", "credit"), physical_included=False, active_cards=15, new_cards_per_month=60, monthly_cap_usd=20000, users=10, pan_masking_roles=True, approvals=True, time_locked=True, supplier_locked=True, shift_locked=True, recurring=True, card_expiry_hours=1095 * 24, fx_fee_pct=0.5, cashback_bps=5),
               dict(card_groups=("prepaid", "debit", "credit"), credit_kinds=("secured", "charge", "credit"), physical_groups=("prepaid", "debit", "credit"), physical_included=True, active_cards=None, new_cards_per_month=500, monthly_cap_usd=100000, users=None, branch_cards=True, two_step_roles=True, physical_companion=True, founders_edition=True, custom_limits=True, fx_fee_pct=0.25, cashback_bps=10)],  # prices and limits are PLACEHOLDERS set against competitor plans
 "lynkdev": [dict(sandbox=True, api_calls_per_day=1000, bandwidth_gb=10, bandwidth_cents_per_gb=8), dict(production=True, api_calls_per_day=50000, bandwidth_gb=50, bandwidth_cents_per_gb=7),
             dict(api_calls_per_day=500000, sla=True, bandwidth_gb=250, bandwidth_cents_per_gb=6), dict(api_calls_per_day=None, custom_terms=True, bandwidth_gb=None)],   # LynkEdge bandwidth and metering live here  # call limits are PLACEHOLDERS
 # LOCATION UPDATE (owner approved 2026-11-26, blueprint 91.6): LynkMotion Land, Sea and Air count units (vehicles and things,
 # vessels, aircraft and drones) with a price for each extra; LynkTrace counts shipments a month; LynkSentry counts alarm desk seats.
 # Safety is never paywalled: any of the four switches on LynkSentry Free (SOS, crash, man overboard, overdue, gone silent). Phones are
 # the tracker; hardware, SIM data, monitoring and satellite airtime are charged only when chosen, by the partner at its price.
 "lynkmotion_land": [dict(units=3, extra_unit_cents=None, history_days=7, places=2, drivers=2, offline_regions=0, route_stops_per_day=0, api=False,
                          sos=True, safe_arrival=True, trip_plan=True, unknown_tracker_alerts=True, store_and_forward=True, mesh_relay=True, text_tracking=True),
                     dict(units=10, extra_unit_cents=200, history_days=30, places=25, drivers=5, offline_regions=1, route_stops_per_day=25, rider_checkins=True),
                     dict(units=50, extra_unit_cents=150, history_days=365, places=250, drivers=50, offline_regions=5, route_stops_per_day=300, dispatch_board=True,
                          maintenance=True, fuel_and_costs=True, coaching_scores=True, api=True, webhooks=True),
                     dict(units=250, extra_unit_cents=100, history_days=1095, places=None, drivers=None, offline_regions=None, route_stops_per_day=None, control_tower=True)],
 "lynkmotion_sea": [dict(vessels=1, extra_vessel_cents=None, history_days=7, voyages=True, anchor_and_mooring_watch=True, sos=True, man_overboard=True,
                         store_and_forward=True, text_tracking=True, api=False),
                    dict(vessels=3, extra_vessel_cents=500, history_days=30, crew=True, port_calls=True),
                    dict(vessels=20, extra_vessel_cents=300, history_days=365, shore_office=True, fuel_and_costs=True, maintenance=True, api=True, webhooks=True),
                    dict(vessels=100, extra_vessel_cents=200, history_days=1095, control_tower=True)],
 "lynkmotion_air": [dict(aircraft=1, drones=2, extra_aircraft_cents=None, history_days=7, flight_plans=True, overdue_alerts=True, drone_zones=True, advisory_only=True, api=False),
                    dict(aircraft=3, drones=10, extra_aircraft_cents=900, history_days=30, hangar=True, documents=True),
                    dict(aircraft=15, drones=100, extra_aircraft_cents=600, history_days=365, flight_ops=True, maintenance=True, api=True, webhooks=True),
                    dict(aircraft=75, drones=None, extra_aircraft_cents=400, history_days=1095, control_tower=True)],
 "lynktrace": [dict(tracked_per_month=100, extra_shipment_cents=None, live=2, history_days=7, branded_page=False, proof=("code",), receiver_choices=False,
                    partner_carriers=False, multi_leg=False, multimodal=False, api=False),
               dict(tracked_per_month=1000, live=10, history_days=30, branded_page=True, proof=("code", "photo", "signature"), receiver_choices=True, hidden_numbers=True),
               dict(tracked_per_month=10000, live=50, history_days=365, proof_chain=True, partner_carriers=True, multi_leg=True, api=True, webhooks=True, fraud_checks=True),
               dict(tracked_per_month=100000, extra_shipment_cents=1, live=250, history_days=1095, multimodal=True, customs_documents=True, predicted_arrival=True,
                    control_tower=True, seals_on_demand=True, insurer_pack=True, ship_and_flight_data=True, stop_and_port_boards=True)],
 "lynksentry": [dict(alarm_desk_seats=0, safety_alerts=True, sos=True, crash_detection=True, man_overboard=True, overdue=True, gone_silent=True, incident_files=False, api=False),
                dict(alarm_desk_seats=1, incident_files=True, escalation_chain=True),
                dict(alarm_desk_seats=5, control_room=True, disaster_mode=True, api=True, webhooks=True),
                dict(alarm_desk_seats=25, monitoring_partner=True, control_room_wall=True)],
 # MAP (owner approved and locked 2026-12-24): agrees with catalog/map.v1.json plans; LOCKED by tests/test_price_lock.py. Maps, search, navigation, offline areas
 # and sharing are free for people, always; the map inside every other service costs nothing extra. None = unlimited.
 "lynkmap": [dict(map_people=3, map_places=250, delivery_areas=1, offline_countries=0, map_own_place=True, map_sharing=True, map_team_routes=False, map_area_prices=False, map_sales_heat_reach=False, map_many_stops=False, map_on_website=False, map_pin_colour=False, map_inside_buildings=False, map_files_api=False, map_roles_records=False),
             dict(map_people=10, map_places=2500, delivery_areas=25, offline_countries=1, map_team_routes=True, map_area_prices=True),
             dict(map_people=50, map_places=25000, delivery_areas=500, offline_countries=5, map_sales_heat_reach=True, map_many_stops=True, map_on_website=True, map_pin_colour=True),
             dict(map_people=250, map_places=250000, delivery_areas=None, offline_countries=None, map_inside_buildings=True, map_files_api=True, map_roles_records=True)],
 "lynkguard": [dict(assets=1, extra_asset_cents=None, tracker="phone", history_days=7, zones=1, crash_detection=True, sos=True, moved_without_you=True,
                    trusted_contacts=True, trip_plan=True, store_and_forward=True, mesh_relay=True, text_tracking=True, gone_silent=False, api=False),
               dict(assets=3, connected_car=True, history_days=90, zones=10, theft_and_tow_alerts=True, after_hours_alerts=True, police_report_pack=True,
                    gone_silent=True, driver_sharing=True),
               dict(assets=25, extra_asset_cents=150, trackers_on_demand=True, history_days=365, zones=100, tamper_and_jamming_alerts=True, curfews=True,
                    rental_mode=True, fleet_tools=True, driver_identity=True, driver_hours=True, safety_scores=True, incident_room=True,
                    power_cut_alerts=True, satellite_on_demand=True, api=True, webhooks=True),
               dict(assets=100, extra_asset_cents=100, seals_and_sensors=True, history_days=1095, zones=None, control_room_wall=True, cargo_custody=True,
                    safe_stop=True, monitoring_partner=True, insurer_sharing=True, ship_and_flight_data=True)],
 # CCTV UPDATE and GATE UPDATE (owner approved 2026-11-26, blueprint 89.6 and 90.5): per organisation; no fee per camera view or
 # per private passage. Feature detail by tier: the project doc lynkomni-cctv-and-gate, E1 and E2.
 "lynkcctv": [dict(cameras=4, extra_camera_cents=None, sites=1, clip_days=1, plate_recognition=False, search_by_words=False, control_room=False,
                   facial_recognition=False, api=False),
              dict(cameras=16, extra_camera_cents=100, sites=3, clip_days=7, api="read"),
              dict(cameras=64, extra_camera_cents=100, sites=10, clip_days=30, plate_recognition=True, search_by_words=True, control_room=True, api=True),
              dict(cameras=256, extra_camera_cents=100, sites=None, clip_days=90, facial_recognition="law_permitting")],
 "lynkgate": [dict(lanes=1, extra_lane_cents=None, sites=1, history_months=3, tags_plates_contactless=False, weight_distance_fleet_dynamic=False,
                   free_flow_and_zones=False, api=False),
              dict(lanes=4, extra_lane_cents=500, sites=2, history_months=12, tags_plates_contactless=True),
              dict(lanes=12, extra_lane_cents=600, sites=10, history_months=36, weight_distance_fleet_dynamic=True, api=True),
              dict(lanes=None, extra_lane_cents=None, sites=None, history_months=84, free_flow_and_zones=True)],
 # NEW UPDATE 4 (owner locked 2026-11-11, blueprint section 63): LynkA, LynkQ and LynkS. Safety is never a paid extra: every tier has
 # the full check-in protections, the fair queue and one person one answer. Only active units are counted (people who checked in,
 # places that gave a ticket, creators who built or sent a survey). Pro and Max carry the ecosystem links (blueprint 63.4).
 "lynkattend": [dict(people_included=15, extra_person_cents=None, branches=1, managers=1, door_devices=2, history_months=3, shifts="basic",
                     own_hardware=False, events_at_once=1, certificates=False, links=(), api=False, several_countries=False, reports="monthly_summary",
                     sets=("face_finger_idcn", "face_idcn", "finger_idcn", "idcn"), visitors=True, fire_list=True, was_this_you=True, offline=True),
                dict(people_included=50, extra_person_cents=150, branches=3, managers=3, door_devices=None, history_months=24, shifts="full",
                     own_hardware=True, events_at_once=5, links=("lynkacc",), reports="full"),
                dict(extra_person_cents=250, branches=None, managers=10, deputy_managers=True, history_months=60, events_at_once=None, certificates=True,
                     links=("lynkacc", "lynkstat", "ecosystem"), api="read", reports="by_email"),
                dict(extra_person_cents=400, managers=None, history_months=None, links=("all",), api="full", several_countries=True, reports="custom")],
 "lynkqueue": [dict(places_included=1, extra_place_cents=None, max_places=1, tickets_per_place_month=500, sections_per_place=3, counters_per_place=3,
                    staff_accounts=3, basic_phone=False, lynkchat_way=False, appointments=False, send_to=False, own_hardware=False, busy_forecast=False,
                    own_logo=False, powered_by="required", api=False, reports="daily_summary", history_months=3, several_countries=False, links=(),
                    queue_keeper=True, check_ticket=True, public_queue_page=True, running_late=True, offline=True),
               dict(places_included=5, extra_place_cents=1000, max_places=10, tickets_per_place_month=3000, sections_per_place=None, counters_per_place=15,
                    staff_accounts=15, basic_phone=True, lynkchat_way=True, send_to=True, own_hardware=True, busy_forecast=True, own_logo=True,
                    powered_by="removable", reports="full", history_months=24, links=("lynkattend", "lynksurvey")),
               dict(extra_place_cents=2000, max_places=None, tickets_per_place_month=10000, counters_per_place=None, staff_accounts=None, appointments=True,
                    api="read", reports="by_email", history_months=60, links=("lynkattend", "lynksurvey", "lynkcrm", "lynkstat", "ecosystem")),
               dict(extra_place_cents=4000, tickets_per_place_month=50000, api="full", reports="custom", history_months=None, several_countries=True, links=("all",))],
 "lynksurvey": [dict(creators_included=1, extra_creator_cents=None, answers_per_month=300, live_surveys=3, places=1, org_tree=None, lynkchat_way=False,
                     basic_phone=False, field_and_paper=False, voice_call=False, write_it_for_me=False, logic="basic", repeating=False, automatic=(),
                     staff_journey=False, experience_dashboards=False, library_and_brand_kit=False, approval=False, call_back=False, rewards=False,
                     panel=False, own_hardware=False, company_login=False, own_logo=False, powered_by="required", api=False,
                     research=("margins", "sample_size", "research_record"), downloads=(), reports="summary", history_months=3, several_countries=False,
                     answer_rules=("open", "one_per_phone", "invited", "verified"), anonymity_min_group=5, real_answers_check=True, verified_results=True, offline=True),
                dict(creators_included=5, extra_creator_cents=1000, answers_per_month=10000, live_surveys=None, places=10, lynkchat_way=True, basic_phone=True,
                     field_and_paper=True, write_it_for_me=True, logic="full", repeating=True, automatic=("lynkpos", "lynkqueue", "lynkchat"), call_back=True,
                     rewards=True, own_hardware=True, own_logo=True, powered_by="removable",
                     research=("margins", "sample_size", "research_record", "compare_groups", "before_after", "themes_basic"), downloads=("spreadsheet", "csv"),
                     reports="full", history_months=24),
                dict(extra_creator_cents=2500, answers_per_month=50000, places=None, org_tree="branches_departments", voice_call=True, automatic=("all", "api"),
                     staff_journey=True, experience_dashboards=True, library_and_brand_kit=True, approval=True, panel=True, api="read",
                     research=("margins", "sample_size", "research_record", "compare_groups", "before_after", "themes", "real_difference", "groups_to_fill",
                               "balancing", "what_matters_most", "trade_off"), downloads=("spreadsheet", "csv", "spss", "stata", "r"), reports="by_email",
                     history_months=60),
                dict(extra_creator_cents=4000, answers_per_month=250000, org_tree="full", company_login=True, api="full", reports="custom", history_months=None,
                     several_countries=True)],
 # Section 4 part 1b (owner approved 18 November 2026; LOCKED by tests/test_price_lock.py). Only what was agreed is a number here;
 # each service's full features are added in its own build section. Extras are possible on paid tiers only (None on Free). The same
 # safety and security core is on every tier: it is never a paid extra.
 "lynkexchange": [dict(lynkomni_part_bps=50, people=1, batch_payees=0, scheduled_and_targets=1, rate_alerts=3, templates=False,
                       several_receivers=False, hold_rate=False, large_amounts_desk=False, api=False, protections=True),
                  dict(lynkomni_part_bps=40, people=3, batch_payees=50, scheduled_and_targets=10, rate_alerts=25, templates=True, several_receivers=True),
                  dict(lynkomni_part_bps=30, people=10, batch_payees=1000, scheduled_and_targets=None, rate_alerts=None, hold_rate=True,
                       large_amounts_desk=True, api="read"),
                  dict(lynkomni_part_bps=20, people=None, batch_payees=None, api="full")],
 "lynkvote": [dict(voters_per_vote=100, extra_1000_voters_cents=None, votes=None, security_core=True, receipts=True, public_checking=True),
              dict(voters_per_vote=1000, extra_1000_voters_cents=300),
              dict(voters_per_vote=10000, extra_1000_voters_cents=200),
              dict(voters_per_vote=100000, extra_1000_voters_cents=100)],
 # CHECK UPDATE (owner approved 2026-12-23, blueprint 117.13; LOCKED by tests/test_price_lock.py; agrees with catalog/checks.v1.json tiers).
 # None = unlimited for a limit and "not offered" for an extra price. Opening a check page, scanning a code, checking a message,
 # Report a fake and a person's My checks are free on every tier and never counted (catalog/checks.v1.json always_free).
 "lynkcheck": [dict(cases_per_month=25, extra_500_cases_cents=None, codes_per_month=100, extra_5000_codes_cents=None, flows=1, watched=0, helper_proofs=1,
                    records_months=1, templates_rules_practice=True, bulk_from_file=False, review_desk_two_person=False, spending_cap=False,
                    check_button=False, inspections_badges_access_rounds=False, risk_levels_compare_partners=False, sealed_bids_fair_draws=False,
                    check_page_look="lynkcheck", large_org_keys_regulator=False),
               dict(cases_per_month=500, extra_500_cases_cents=300, codes_per_month=5000, extra_5000_codes_cents=200, flows=5, watched=100, helper_proofs=5,
                    records_months=12, bulk_from_file=True, review_desk_two_person=True, spending_cap=True, check_button=True,
                    inspections_badges_access_rounds=True, check_page_look="logo"),
               dict(cases_per_month=5000, codes_per_month=50000, flows=25, watched=2500, helper_proofs=50, records_months=36,
                    risk_levels_compare_partners=True, sealed_bids_fair_draws=True),
               dict(cases_per_month=50000, codes_per_month=None, flows=None, watched=25000, helper_proofs=None, records_months=84,
                    check_page_look="logo_and_address", large_org_keys_regulator=True)],
 "lynkhr": [dict(staff_included=5, extra_100_staff_cents=None,   # SIX SERVICES UPDATE 8.2, agrees with catalog/hr.v1.json tiers (build section 4B)
                 records=True, org_chart=True, self_service=True, leave_basic=True, expiry_reminders=True, handbook=True, help_desk=True, leave_rules=False, joining_leaving=False, documents_signing=False, overtime_rules=False, recognition=False, staff_id_cards=False, reviews=False, goals=False, pay_reviews=False, cases=False, surveys=False, branches=False, internal_jobs=False, referrals=False, contractors_volunteers=False, pay_guide=False, entities_countries=False, workforce_plans=False, succession=False, audit_files=False, own_roles=False, pay_equity_reports=False),
            dict(staff_included=50, extra_100_staff_cents=400, leave_rules=True, joining_leaving=True, documents_signing=True, overtime_rules=True, recognition=True, staff_id_cards=True),
            dict(staff_included=250, reviews=True, goals=True, pay_reviews=True, cases=True, surveys=True, branches=True, internal_jobs=True, referrals=True, contractors_volunteers=True, pay_guide=True),
            dict(staff_included=1000, entities_countries=True, workforce_plans=True, succession=True, audit_files=True, own_roles=True, pay_equity_reports=True)],
 "lynkproject": [dict(members_included=5, extra_50_members_cents=None,   # agrees with catalog/project.v1.json tiers
                      tasks=True, lists=True, board=True, my_work=True, late_view=True, comments=True, files=True, offline=True, request_forms_basic=True, timeline=False, calendar=False, forms=False, rules=False, time_tracking=False, milestones=False, guests=False, whiteboards=False, wiki=False, workload=False, portfolios=False, budgets=False, customer_pages=False, agile=False, baselines=False, risks=False, design_review=False, change_requests=False, bug_tracking=False, equipment_rooms=False, programmes=False, resource_planning=False, own_fields=False, own_roles=False, import_tools=False, tenders=False),
                 dict(members_included=25, extra_50_members_cents=300, timeline=True, calendar=True, forms=True, rules=True, time_tracking=True, milestones=True, guests=True, whiteboards=True, wiki=True),
                 dict(members_included=100, workload=True, portfolios=True, budgets=True, customer_pages=True, agile=True, baselines=True, risks=True, design_review=True, change_requests=True, bug_tracking=True, equipment_rooms=True),
                 dict(members_included=500, programmes=True, resource_planning=True, own_fields=True, own_roles=True, import_tools=True, tenders=True)],
 "lynkschool": [dict(learners_included=100, extra_500_learners_cents=None, classes_and_homework=True, joined_marks=False, curriculum_library=False,
                     voice_lessons=False, exam_tools=False, entrance_tests=False, head_reports=False, groups_of_schools=False, api=False,
                     # SCHOOL UPDATE 80.13 (section 4 row 80.15): on every tier, every kind of school, the school year, offline working and every safety rule
                     every_kind_of_school=True, school_year=True, offline_keeper=True, safety_rules=True,
                     learner_tools_full=False, guardian_tools_full=False, safety_tools_full=False, meals=False, transport=False, school_property=False,
                     sponsors_and_grants=False, vocational_university_centres=False, staff_and_quality=False, ministries_and_groups=False),
                dict(learners_included=500, extra_500_learners_cents=500, joined_marks=True, curriculum_library=True, voice_lessons=True,
                     learner_tools_full=True, guardian_tools_full=True, safety_tools_full=True, meals=True, transport=True, school_property=True,
                     sponsors_and_grants=True),
                dict(learners_included=2500, exam_tools=True, entrance_tests=True, head_reports=True, api="read",
                     vocational_university_centres=True, staff_and_quality=True),
                dict(learners_included=10000, groups_of_schools=True, api="full", ministries_and_groups=True)],   # blueprint 78.18 and 80.13; LynkAcademy comes with it (INCLUDES)
 "lynkacademy": [dict(learners_included=10, extra_100_learners_cents=None, own_courses=3, assigned_training=False, learning_paths=False,
                      storefront_seats=False, supervised_exams=False, org_tree=None, skills_records=False, company_login=False, api=False,
                      learners_never_pay=True),
                 dict(learners_included=50, extra_100_learners_cents=500, own_courses=None, assigned_training=True, learning_paths=True,
                      storefront_seats=True),
                 dict(learners_included=250, supervised_exams=True, org_tree="branches", skills_records=True, api="read"),
                 dict(learners_included=1000, org_tree="full", company_login=True, api="full")],   # blueprint 78.12; counts learners who opened a lesson that month
 "lynkproperty": [dict(units_included=5, extra_100_units_cents=None), dict(units_included=50, extra_100_units_cents=500),
                  dict(units_included=250), dict(units_included=1000)],
 "lynkfiles": [dict(storage_gb=5, signature_requests=5, extra_100_gb_cents=None), dict(storage_gb=100, signature_requests=50, extra_100_gb_cents=200),
              dict(storage_gb=500, signature_requests=500), dict(storage_gb=2048, signature_requests=None)],
 "lynkjobs": [dict(open_jobs=2, extra_open_job_cents=None, seekers_never_pay=True), dict(open_jobs=10, extra_open_job_cents=300),
              dict(open_jobs=50), dict(open_jobs=None)],
 "lynkbooking": [dict(standard_fees=True, ads=True), dict(ads=False, priority_support=True, price_alerts=True), dict(higher_priority_support=True, group_trips=True),
                  dict(dedicated_concierge=True, dedicated_support=True, traveler_profiles=5)],
 "lynkessential": [dict(standard_fees=True, ads=True), dict(ads=False, priority_support=True, reminders=True), dict(higher_priority_support=True, scheduled_payments=True, household_members=3),
                    dict(dedicated_support=True, household_members=8, bulk_topups=True)],
}
# Second review (owner approved 2026-11-08): limits of the 14 new services, added inside existing families. PLACEHOLDERS until
# partner contracts and the pilot set them; partner-backed parts stay off per country until the partner is live (providers.ready).
_NEW = {
 "lynkpos": [dict(tables=5, kitchen_screens=0, split_bills=True, tips=False, table_qr_ordering=False, time_clock=True, partner_deliveries_per_month=20, own_riders=0, delivery_routing=False),
             dict(tables=20, kitchen_screens=1, tips=True, partner_deliveries_per_month=None, own_riders=1),
             dict(tables=None, kitchen_screens=3, table_qr_ordering=True, own_riders=5, delivery_routing=True),
             dict(central_menu=True, kitchen_screens=None, own_riders=None)],
 "lynkcheckout": [dict(partner_deliveries_per_month=20, own_riders=0, delivery_routing=False), dict(partner_deliveries_per_month=None, own_riders=1),
                  dict(own_riders=5, delivery_routing=True), dict(own_riders=None)],
 "lynkacc": [dict(payroll="time_clock", payroll_staff_included=0, tax_summary=True, tax_return_prepared=False, tax_filing=False),
             dict(payroll="lite", payroll_staff_included=3, payroll_payouts=True, tax_return_prepared=True),
             dict(payroll="full", payroll_staff_included=10, payroll_extra_staff_cents=100, tax_filing=True, tax_filing_fee_cents=500),
             dict(payroll_staff_included=50, tax_filing_fee_cents=0)],
 "lynkinv": [dict(standing_payments=0, quote_accept_tap=True, esignatures_per_month=0, get_paid_early=False),
             dict(esignatures_per_month=10, esignature_extra_cents=20, get_paid_early=True),
             dict(standing_payments=100, esignatures_per_month=50),
             dict(standing_payments=None, esignatures_per_month=250)],
 "lynkcrm": [dict(warranties=True, returns="till", repair_tickets=0, extended_warranty_offer=False),
             dict(returns="full", repair_tickets=20), dict(repair_tickets=None, extended_warranty_offer=True), dict(service_centre=True)],
 "lynkgrow": [dict(verified_reviews=True, review_replies=False, review_requests=False, promoted_listings=False),
              dict(review_replies=True, review_requests=True, promoted_listings=True, promoted_listing_from_cents=1000), dict(), dict(promoted_all_outlets=True)],
 "lynkstock": [dict(buy_together_join=True, buy_together_start=False), dict(), dict(buy_together_start=True), dict(buy_together_branches=True)],
}
for _f, _tiers in _NEW.items():
    for _i, _d in enumerate(_tiers):
        for _k, _v in _d.items():
            FEATURES[_f][_i].setdefault(_k, _v)
# OFFICE UPDATE (owner 2026-11-18, blueprint 66.7; section 4 step D1): where each LynkAcc addition sits by tier. What the law
# requires (tax held back, keeping records for the legal period) and offline working, import and the full change history are on
# every tier, Free included. Live bank connections stay off per country until the bank partner is signed (providers.ready).
_OFFICE_ACC = [
    dict(bills_to_pay="one_person", expense_claims="one_person", entity_tools="small", withholding_tax=True, legal_keeping=True,
         offline=True, import_records=True, change_history=True),
    dict(approval_steps=True, payment_runs=True, recurring_bills=True, bank_connections=True, budgets=True, expense_claims="team",
         card_matching=True),
    dict(assets=True, loans=True, dimensions=True, project_costing=True, period_close=True, spread_entries=True, multi_tax=True,
         revaluation=True, stock_value=True, official_layouts=True, report_builder=True, entity_tools="full"),
    dict(group_books=True, intercompany_mirror=True, chart_mapping=True, auditor_role=True, audit_files=True, payroll_countries=True),
]
for _i, _d in enumerate(_OFFICE_ACC):
    for _k, _v in _d.items():
        FEATURES["lynkacc"][_i][_k] = _v
# OFFICE UPDATE 66.7 for LynkInv (section 4 step D2a). Government e-invoices, tax held back and keeping invoices for the legal
# period are on every tier; e-invoices go out only through the signed connector (provider ledger e_invoice_network).
_OFFICE_INV = [
    dict(pro_forma=True, receipts=True, delivery_notes=True, customer_order_number=True, e_invoices=True, withholding_tax=True,
         legal_keeping=True, offline=True, import_records=True, change_history=True),
    dict(any_currency=True, statements_of_account=True, terms_library=True, stepped_reminders=True, late_fees_by_law=True,
         batch_sending=True, sales_orders=True, debit_notes=True),
    dict(credit_limits=True, disputes=True, collections=True, write_offs=True, subscriptions=True, project_stages=True, retainers=True,
         instalment_plans=True, approval_before_sending=True, two_languages=True),
    dict(usage_billing=True, time_and_costs=True, bulk_import=True, pay_several_portal=True),
]
for _i, _d in enumerate(_OFFICE_INV):
    for _k, _v in _d.items():
        FEATURES["lynkinv"][_i][_k] = _v
# OFFICE UPDATE 66.7 for LynkCRM (section 4 step D3). Consent records, a person's data requests, offline working, import,
# duplicate merging and the full change history are on every tier; own fields count against crm_field_limit (catalog/crm.v1.json).
_OFFICE_CRM = [
    dict(organisations=True, record_kinds=True, tags=True, full_picture=True, consent_records=True, data_requests=True, offline=True,
         import_records=True, duplicate_merge=True, change_history=True, own_fields=0),
    dict(own_fields=20, layouts=True, saved_segments=True, lead_forms=True, referrals=True, message_templates=True),
    dict(own_fields=100, deals_with_products=True, quote_from_deal=True, teams=True, territories=True, email_calendar=True, cases=True,
         journeys=True, handover=True),
    dict(own_fields=None, own_record_kinds=True, hidden_fields=True, promised_times=True, sales_targets=True, lead_scores=True),
]
for _i, _d in enumerate(_OFFICE_CRM):
    for _k, _v in _d.items():
        FEATURES["lynkcrm"][_i][_k] = _v
# SERVICES UPDATE 67.5 for LynkStat (section 4 step D4b). Freshness (when a figure was last updated and what is missing) is on
# every tier; no price changes. The rules are in catalog/stats.v1.json.
_OFFICE_STAT = [
    dict(freshness=True, chart_notes=True),
    dict(cohorts=True, goals=True, public_reports=True),
    dict(what_if=True, own_measures=True, scope_by_branch=True),
    dict(scheduled_exports=True),
]
for _i, _d in enumerate(_OFFICE_STAT):
    for _k, _v in _d.items():
        FEATURES["lynkstat"][_i][_k] = _v
# BETTING UPDATE (owner 2026-11-24, master blueprint section 86; LOCKED by tests/test_price_lock.py): LynkBet per shop. Taking bets,
# checking tickets, paying winnings and the whole safety core (age, personal limits, self-exclusion, paid once, the help line) are on
# every tier and never a paid extra. Counters are LynkBet's own units for the Emulator Panel. Rules: catalog/betting.v1.json.
FEATURES["lynkbet"] = [
    dict(operators=1, counters=1, kiosks=0, boards=0, history_months=1, staff_limits="basic", two_person_approval=True, offline_slips=True,
         flags="basic", head_office=False, regulator_exports=False, inspector_view=False, move_in=False, api=False, safety_core=True,
         powered_by="required"),
    dict(operators=3, counters=3, boards=1, history_months=12, staff_limits="full", flags="full", move_in=True, powered_by="removable"),
    dict(operators=None, counters=10, kiosks=2, boards=3, history_months=36, inspector_view=True, api="read"),
    dict(counters=None, kiosks=10, boards=None, history_months=84, head_office=True, regulator_exports=True, api="full"),
]
# EMULATOR UPDATE (owner accepted 2026-11-18, blueprint 70.12; build section 3A): staff emulator slots, the number of staff emulators
# of a family connected at the same time. Every number already locked stays: LynkPOS keeps its devices (1, 2, 5, unlimited);
# LynkAttend, LynkQueue and LynkSurvey keep their own locked units ("own_units": places, counters, creators) and are not limited
# again. A family with no device number gets the LynkPOS ladder. Customer-facing screens are free and unlimited and practice mode
# never counts (core/emulators.py). Extra devices on Plus and Pro: EMULATOR_EXTRA_CENTS; a day pass for events: SERVICE_FEES.
EMULATOR_LADDER = (1, 2, 5, None)
EMULATOR_FAMILIES = ("lynkpos", "lynkstock", "lynkrewards", "lynkessential", "lynkbooking", "lynkmotion_land", "lynkmotion_sea", "lynkmotion_air", "lynktrace", "lynkguard", "lynksentry",
                     "lynkattend", "lynkqueue", "lynksurvey", "lynkbet", "lynkhr", "lynkproject", "lynkfiles", "lynkschool", "lynkproperty", "lynkgate", "lynkcctv",   # build sections 4B and 9B (LynkSchool: its learners; LynkProperty: its units) LynkGate and LynkCCTV: no new limit, their own locked units
                     "lynkcheck")   # CHECK UPDATE 117: no device number of its own, so the LynkPOS ladder; one more device $8 a month on Plus and Pro (owner 2026-12-25)
for _f in EMULATOR_FAMILIES:
    for _i in range(len(MT)):
        if _f == "lynkpos":
            _v = [d["devices"] for d in FEATURES[_f][: _i + 1] if "devices" in d][-1]     # the locked device numbers
        elif _f in ("lynkattend", "lynkqueue", "lynksurvey", "lynkbooking", "lynkbet", "lynkhr", "lynkproject", "lynkfiles", "lynkschool", "lynkproperty", "lynksentry", "lynkgate", "lynkcctv"):    # own locked units (lanes, cameras, places, counters, creators, booking places, betting counters, staff, members, storage, learners, homes and units, alarm desk seats)
            _v = "own_units"
        else:
            _v = EMULATOR_LADDER[_i]
        FEATURES[_f][_i]["emulator_slots"] = _v
# Fees that are not tier limits (second review; assumptions until contracts): shares are paid by partners, never by merchants.
SERVICE_FEES = {
    # MARKETPLACE UPDATE (owner 2026-12-01, blueprint 104.7): delivery_share_bps is LynkOmni's share of the delivery fee, only on
    # deliveries by companies or riders signed up on LynkOmni (0% on a seller's own or outside delivery), taken by the payment partner.
    "check_partner_share_bps": 1000,   # CHECK UPDATE (blueprint 117.13): LynkOmni's 10% on top of a partner check's price, taken by the payment partner, shown before the check starts (an assumption per country until a partner is signed)
    "payment_partner_share_bps": 30,   # LynkOmni's share of each electronic payment, taken by the licensed partner (an assumption)
    "standing_payment_share_bps": 30, "get_paid_early_referral_bps": 50, "delivery_share_bps": 1000, "extended_warranty_referral_cents": 100,
    "lease_margin_cents_per_month": 100, "registration_referral_cents": 500, "academy_certificate_cents": 1000,
    "lynkstat_setup_cents": 9900,      # LynkOps Setup includes it, so it is never charged twice
    # LOCATION UPDATE (2026-11-26): extras are tier features (extra_unit_cents, extra_vessel_cents, extra_aircraft_cents, extra_shipment_cents,
    # LynkGuard's extra_asset_cents); the earlier LynkMotion extras per 1,000 tracked and per live share are gone.
    # CCTV UPDATE (2026-11-26, blueprint 89.6): all-day cloud recording per camera a month, by days kept.
    "cctv_all_day_7_days_cents": 200, "cctv_all_day_30_days_cents": 400, "cctv_all_day_90_days_cents": 900,
    # GATE UPDATE (2026-11-26, blueprint 90.5): toll roads and congestion or low-emission zones paid through LynkOmni only; private
    # gates and car parks pay no fee per passage; no setup fee, no minimum.
    "gate_toll_share_bps": 50, "gate_toll_share_above_bps": 30, "gate_toll_above_usd_per_month": 1_000_000,
    # NEW UPDATE 4 (2026-11-11): extra queue tickets and survey answers above a paid tier (nobody is turned away; no survey stops).
    "queue_extra_1000_tickets_cents": 200, "survey_extra_1000_answers_cents": 100,
    # EMULATOR UPDATE, owner 2026-11-19 (more revenue from extra devices): a day pass adds one staff device for an event or a market
    # day on any tier, at most 7 days in a row (then the monthly extra device or the next tier is the better deal). LOCKED.
    "emulator_day_pass_cents": 100, "emulator_day_pass_max_days": 7,
}
# One more staff device a month, per family, on Plus and Pro (Max has no limit; Free upgrades or takes a day pass). Owner 2026-11-19:
# each is the Pro price per device times 1.35, rounded up to whole dollars (at least $2), so stacking extras never beats the next
# tier and the panel says so when the next tier costs less. LOCKED with the prices (tests/test_price_lock.py).
EMULATOR_EXTRA_CENTS = {"lynkpos": 1000, "lynkstock": 300, "lynkrewards": 300, "lynkessential": 200,
                        "lynkmotion_land": 1400, "lynkmotion_sea": 1900, "lynkmotion_air": 2700, "lynktrace": 800, "lynkguard": 1400, "lynkcheck": 800}   # LynkCheck: owner 2026-12-25, the same rule (29 / 5 x 1.35, rounded up)
# LynkBooking: its devices follow its own places (BOOKING_PLACES_INCLUDED). LOCATION UPDATE (2026-11-26): LynkMotion's three ladders and
# LynkTrace follow the same locked rule (Pro price / 5 devices x 1.35, rounded up); LynkTrace keeps LynkMotion's earlier 800.
# LynkA, LynkQ and LynkS: any two or all three paid plans held together take 20% off each of them (a bundle discount, not a link;
# owner locked 2026-11-11). LOCKED with the prices.
PEOPLE_FAMILIES = ("lynkattend", "lynkqueue", "lynksurvey")
PEOPLE_BUNDLE_DISCOUNT_BPS = 2000


def people_bundle_discount_cents(tiers):
    """The monthly discount, in US cents, for an account holding two or three of LynkAttend, LynkQueue and LynkSurvey on paid tiers:
    20% of each paid plan's price. tiers maps a family to its tier; families not held are left out."""
    paid = [int(round(FAMILIES[f][3][MT.index(t)] * 100)) for f, t in tiers.items() if f in PEOPLE_FAMILIES]
    paid = [c for c in paid if c > 0]
    if len(paid) < 2:
        return 0
    return sum((c * PEOPLE_BUNDLE_DISCOUNT_BPS + 5000) // 10000 for c in paid)
# LOCATION UPDATE (owner approved 2026-11-26, blueprint 91.6). Two of LynkMotion's Land, Sea and Air: 15% off both; all three: 25%.
# Two of the four products (LynkMotion, LynkTrace, LynkGuard, LynkSentry): 15% off the lower; three or four: 20% off all but the
# dearest. The bigger discount applies, never both. LOCKED with the prices.
MOTION_FAMILIES = ("lynkmotion_land", "lynkmotion_sea", "lynkmotion_air")
LOCATION_PRODUCTS = {"motion": MOTION_FAMILIES, "trace": ("lynktrace",), "guard": ("lynkguard",), "sentry": ("lynksentry",)}
MOVEMENT_FAMILIES = MOTION_FAMILIES + ("lynktrace", "lynkguard", "lynksentry")
MOTION_AREA_DISCOUNT_BPS = {2: 1500, 3: 2500}
LOCATION_PAIR_DISCOUNT_BPS = 1500       # two of the four: off the lower
LOCATION_MANY_DISCOUNT_BPS = 2000       # three or four: off all but the dearest
# CCTV and Gate (blueprint 89.6 and 90.5): 20% off LynkCCTV with LynkGate; 15% off LynkCCTV with LynkStation, LynkProperty or
# LynkSchool; 15% off LynkGuard with LynkCCTV or LynkGate; 30% off for schools, hospitals, charities and rescue services. The bigger
# discount applies. LOCKED with the prices; applied in billing when each service's screens are built (section 9).
SECURITY_DISCOUNTS_BPS = {"cctv_with_gate": 2000, "cctv_with_station_property_school": 1500, "guard_with_cctv_or_gate": 1500, "sector": 3000}


def _price_cents(family, tier):
    return int(round(FAMILIES[family][3][MT.index(tier)] * 100))


# Paying yearly (owner 2026-11-07, shown on the website 2026-11-29): a year costs 10 months' price for every family, so two months
# are free (about 17% off, the common global standard). Whole cents only; Free stays free.
YEARLY_MONTHS = 10


def yearly_cents(family, tier):
    """The price of one year of a plan, in whole US cents: 10 months' price."""
    _, _, tiers, prices = FAMILIES[family][:4]
    return int(round(prices[tiers.index(tier)] * 100)) * YEARLY_MONTHS


def location_discount_cents(tiers):
    """The monthly discount, in US cents, for an account holding location products on paid tiers (tiers maps a family to its tier).
    The bigger of the LynkMotion area discount and the four-product discount applies, never both."""
    paid = {f: _price_cents(f, t) for f, t in tiers.items() if f in MOVEMENT_FAMILIES and _price_cents(f, t) > 0}
    areas = [c for f, c in paid.items() if f in MOTION_FAMILIES]
    area = 0
    if len(areas) >= 2:
        area = sum((c * MOTION_AREA_DISCOUNT_BPS[min(len(areas), 3)] + 5000) // 10000 for c in areas)
    per_product = {}
    for prod, fams in LOCATION_PRODUCTS.items():
        held = [paid[f] for f in fams if f in paid]
        if held:
            per_product[prod] = sum(held)
    four = 0
    if len(per_product) == 2:
        four = (min(per_product.values()) * LOCATION_PAIR_DISCOUNT_BPS + 5000) // 10000
    elif len(per_product) >= 3:
        rest = sorted(per_product.values())[:-1]
        four = sum((c * LOCATION_MANY_DISCOUNT_BPS + 5000) // 10000 for c in rest)
    return max(area, four)


# Open APIs for every service (NEW UPDATE 1, blueprint section 50; catalog/apis.v1.json lists each API). Usage prices in US cents,
# charged only where a service has a real running cost; LOCKED with the prices. Money services add no fee beyond their tiers.
API_PRICES = {
    "tracking_shipment_cents": 1,                 # each tracked shipment
    "geocoding_per_1000_cents": 50, "routing_per_1000_cents": 50, "routing_25_stops_per_1000_cents": 200,
    "map_tiles_per_1000_cents": 10,   # MAP, owner approved 2026-12-24 (map, search and routes were 50, 100 and 100)
    "offline_region_month_cents": 1000, "zone_events_per_1000_cents": 100,
    "lynkstat_queries_per_1000_cents": 100,       # above the plan
    "lynkassist_requests_per_1000_cents": 200,    # above the plan
    "translation_per_million_chars_cents": 500,
}
API_FREE_MONTHLY = {"tracked_shipments": 100, "geocoding": 100000, "routing": 100000, "map_tiles": 100000}   # on a LynkDev production plan
API_BUSINESS_DISCOUNT_BPS = 2000                  # LynkDev Business; Enterprise is by contract
API_OWN_ACCOUNT = {"pro": ("read", "webhooks"), "max": ("read", "write", "webhooks")}   # a business's own apps on its own data

# Prices the owner approved for services that may not be shown yet (LynkAds 2026-12-25 02:04, LynkQuery 2026-12-25 02:30): no name,
# mark, page or advert before the lawyer clears each name (ledger item in "waits_for"). They are LOCKED here by tests/test_price_lock.py
# and nothing sells or shows them; when the ledger item is done they move into FAMILIES with their features. None = no limit.
APPROVED_PLANS = {
 "lynkads":   dict(name="LynkAds", prices=(0, 19, 59, 199), home_section="12", waits_for="lynkads_name_clearance", spend_share_bps=0,
                   limits=dict(outside_platforms=(3, 5, 15, None), running_campaigns=(3, 20, 200, None), clients=(1, 1, 10, None), team=(1, 3, 15, None),
                               languages_in_one_advert=(2, 5, 20, None), catalogue_products=(50, 1000, 50000, None), assist_ideas_per_month=(20, 200, 1000, 5000))),
 "lynkquery": dict(name="LynkQuery", prices=(0, 29, 89, 249), home_section="12", waits_for="lynkquery_name_clearance", spend_share_bps=0,
                   limits=dict(keywords_followed=(100, 1000, 10000, 50000), reports_per_month=(10, 500, 2500, 10000), pages_checked_per_month=(500, 50000, 250000, 1000000), websites=(1, 3, 15, 40))),
}

# Support level per tier (review P3, 2026-11-07): every family's Free is help center and chat, Plus priority, Pro higher
# priority and Max a dedicated manager. A business with several plans gets its highest level; LynkSuite and LynkOps
# give their members' levels through the bundle.
SUPPORT_LEVELS = ("help", "priority", "higher", "dedicated")
for _tiers in FEATURES.values():
    for _i, _d in enumerate(_tiers):
        _d.setdefault("support", SUPPORT_LEVELS[min(_i, len(SUPPORT_LEVELS) - 1)])
# The ad price list (owner, 2026-11-26, blueprint 93.6), LOCKED (tests/test_price_lock.py): the lowest price of each stream in US cents,
# times the country's regional price index; cpm = 1,000 adverts really seen, cpc = a real click, month = a sponsored category in one
# country, share = hundredths of a percent of a confirmed order, booking or funded offer (the same in every country). An assumption
# in the revenue model until advertisers sign.
AD_PRICES = {"places": {"cpm": 100}, "receipts": {"cpm": 80}, "till": {"cpm": 100}, "dashboard": {"cpm": 200}, "screens": {"cpm": 150},
             "listings": {"cpc": 10}, "suppliers": {"cpc": 25, "share": 300}, "offers": {"share": 1000}, "sponsor": {"month": 20_000},
             "bookings": {"share": 500}, "day_min": 100, "managed_bps": 1500}
ADS_PRODUCT = {"pos": "lynkpos", "dash": "lynkstat", "stock": "lynkstock"}

# BOOKING UPDATE (owner locked 2026-11-18, master blueprint section 64): the business side of LynkBooking. One price per
# organisation, never per staff member; outside LynkSuite; commission only when LynkBooking brings the customer (0% on a
# business's own link, QR, front desk and returning customers). LOCKED with the other prices (tests/test_price_lock.py). The
# billing family, its features, places and screens are built from build section 4 onward (blueprint 64.11); until then these
# numbers are the single source for the revenue model and the blueprint.
BOOKING_BUSINESS_TIERS = ("free", "plus", "pro", "max")
BOOKING_BUSINESS_PRICES = (0, 19, 49, 119)                    # standard USD per month
BOOKING_PLACES_INCLUDED = (1, 3, 3, 3)
BOOKING_EXTRA_PLACE_CENTS = (None, 500, 1000, 2000)           # each place above the included ones; not possible on Free
BOOKING_UNITS_PER_PLACE = (3, 15, None, None)                 # staff, rooms, vehicles or tables per place; None = unlimited
BOOKING_BOOKINGS_PER_PLACE = (150, 2000, 10000, 50000)        # bookings a month, per place
BOOKING_EXTRA_1000_BOOKINGS_CENTS = 100                       # paid tiers only; nobody is turned away
BOOKING_BUNDLE_DISCOUNT_BPS = 2000                            # 20% off when held with LynkQueue, LynkAttend or LynkSurvey
BOOKING_COMMISSION = {                                        # only on bookings found through the LynkBooking search
    "appointment_first_visit_bps": 500, "appointment_first_visit_cap_cents": 500,
    "stay_bps": 800, "tour_bps": 1000, "event_bps": 200, "event_ticket_cents": 25, "transport_bps": 300,
    "rental_and_space_bps": 600, "table_guest_cents": 25, "class_bps": 500, "own_customers_bps": 0,
}

# EXCHANGE UPDATE (owner accepted 2026-11-18, blueprint 65.6; pinned in section 4 part 1b). LynkOmni's part of each exchange sits
# inside the one full price and is collected by the licensed partner; LynkOmni never holds the money. Exchange levels are free and
# automatic by the last 30 days' volume; a customer pays the lower of their tier's part and their level's part. LOCKED.
EXCHANGE_LEVELS = ((0, 50), (100_000, 40), (1_000_000, 30), (10_000_000, 20))   # (30-day volume from, in US cents; LynkOmni's part in bps)
EXCHANGE_CRYPTO_REFERRAL_CENTS = 200        # about $2 per verified sign-up at a licensed exchange; $0 until the lawyer approves (an assumption)


def exchange_part_bps(tier, volume_30d_cents):
    """LynkOmni's part of one exchange, in basis points: the lower of the tier's part and the level reached by 30-day volume."""
    level = [bps for start, bps in EXCHANGE_LEVELS if volume_30d_cents >= start][-1]
    tier_bps = [d["lynkomni_part_bps"] for d in FEATURES["lynkexchange"][: MT.index(tier) + 1] if "lynkomni_part_bps" in d][-1]
    return min(tier_bps, level)


# BETTING UPDATE (owner 2026-11-24, master blueprint section 86). LynkBet's extras, bundle and the operator's share. LynkOmni never takes
# a cut of a shop's commission. The operator pays LynkOmni a share of the money it keeps (stakes minus winnings, its GGR) on bets taken
# through LynkBet shops: 1.5% of each month's first $1,000,000 and 1% above, with no setup fee and no monthly minimum, below the
# market's platform shares (10 to 25% of GGR) and aggregator shares (3 to 8%). Collected by agreement, never from stakes. LOCKED.
BET_EXTRA_COUNTER_CENTS = (None, 300, 300, None)   # one more counter a month on Plus and Pro (Max has no limit)
BET_EXTRA_KIOSK_CENTS = (None, None, 900, 900)     # one more self-service kiosk a month on Pro and Max
BET_BUNDLE_DISCOUNT_BPS = 2000                     # 20% off LynkBet when held with a paid LynkPOS plan
BET_OPERATOR_SHARE = {"bps": 150, "above_monthly_cents": 100_000_000, "above_bps": 100, "setup_fee_cents": 0, "monthly_minimum_cents": 0}


def bet_operator_share_cents(monthly_ggr_cents):
    """LynkOmni's monthly share from an operator, in US cents: 1.5% of the first $1,000,000 of its GGR through LynkBet shops and 1% of
    the rest, rounded down. A month with no GGR (or a loss) costs nothing."""
    if monthly_ggr_cents <= 0:
        return 0
    r = BET_OPERATOR_SHARE
    low = min(monthly_ggr_cents, r["above_monthly_cents"])
    return low * r["bps"] // 10_000 + max(0, monthly_ggr_cents - r["above_monthly_cents"]) * r["above_bps"] // 10_000


def bet_bundle_discount_cents(tiers):
    """20% off a paid LynkBet plan held with a paid LynkPOS plan, in US cents a month."""
    bet, pos = tiers.get("lynkbet", "free"), tiers.get("lynkpos", "free")
    if bet == "free" or pos == "free":
        return 0
    return int(round(FAMILIES["lynkbet"][3][MT.index(bet)] * 100)) * BET_BUNDLE_DISCOUNT_BPS // 10_000


# VOTE UPDATE (owner approved 2026-11-18, blueprint 68.11; pinned in section 4 part 1b). Paid contest votes go through the provider;
# governments are by agreement after certification (the guide below; pilots free). LOCKED.
VOTE_CONTEST_SHARE_BPS = 500                # 5% of each paid contest vote ...
VOTE_CONTEST_SHARE_CAP_CENTS = 10           # ... capped at $0.10 a vote
VOTE_GOVERNMENT_GUIDE_CENTS_PER_VOTER = 10  # $0.10 per registered voter for each election; each agreement sets the final price
VOTE_BUNDLE_FAMILIES = ("lynkattend", "lynkqueue", "lynksurvey", "lynkbooking")
VOTE_BUNDLE_DISCOUNT_BPS = 2000             # 20% off the LynkVote plan when held with one of these on a paid tier (their own discounts stay their own)
VERIFIED_SCHOOL_FREE = {"lynkschool": ("plus", {"learners_included": 500}), "lynkvote": ("plus", {"voters_per_vote": 1000})}   # Plus at no charge for a verified school


def vote_contest_share_cents(vote_price_cents):
    """LynkOmni's share of one paid contest vote, in US cents: 5% rounded half up, never above $0.10."""
    return min((vote_price_cents * VOTE_CONTEST_SHARE_BPS + 5000) // 10000, VOTE_CONTEST_SHARE_CAP_CENTS)


# SIX SERVICES UPDATE (owner approved 2026-11-18, blueprint 69.11; pinned in section 4 part 1b). Job seekers never pay to search,
# apply or be hired: LynkJobs Pass sells tools only. Freelance work is paid by the client through the licensed provider. LOCKED.
JOBS_PASS_TIERS = ("free", "plus", "pro", "max")
JOBS_PASS_PRICES = (0, 1.99, 3.99, 7.99)    # standard USD per month, for job seekers (tools only)
JOBS_FEATURED_FROM_CENTS_PER_WEEK = 500     # featured jobs from $5 a week
JOBS_FREELANCE_SHARE_BPS = 500              # 5% of freelance work, paid by the client through the provider
SIX_FAMILIES = ("lynkhr", "lynkproject", "lynkschool", "lynkproperty", "lynkfiles", "lynkjobs")
SIX_BUNDLE_DISCOUNT_BPS = 2000              # 20% off each when two or more of the six (or one with LynkAttend) are held on paid tiers


def _paid_cents(tiers, families):
    out = [int(round(FAMILIES[f][3][MT.index(t)] * 100)) for f, t in tiers.items() if f in families]
    return [c for c in out if c > 0]


def six_bundle_discount_cents(tiers):
    """The monthly discount, in US cents, for an account holding two or more of the six services, or one of them with LynkAttend,
    on paid tiers: 20% off each of those plans (LynkAttend's own discount comes from people_bundle_discount_cents)."""
    six = _paid_cents(tiers, SIX_FAMILIES)
    if len(six) >= 2 or (six and _paid_cents(tiers, ("lynkattend",))):
        return sum((c * SIX_BUNDLE_DISCOUNT_BPS + 5000) // 10000 for c in six)
    return 0


def vote_bundle_discount_cents(tiers):
    """The monthly discount, in US cents, for LynkVote held on a paid tier with a paid LynkAttend, LynkQueue, LynkSurvey or
    LynkBooking plan: 20% off the LynkVote plan."""
    vote = _paid_cents(tiers, ("lynkvote",))
    if vote and _paid_cents(tiers, VOTE_BUNDLE_FAMILIES):
        return (vote[0] * VOTE_BUNDLE_DISCOUNT_BPS + 5000) // 10000
    return 0

# SAVER (owner locked 2026-12-26): the other deals between plans in the one form LynkSaver's sum reads (core/saver.py deal_of): off (whose
# price goes down), with (what switches it on), others (how many of those), bps. On each plan the bigger discount wins, never two.
# The percentages stay the ones above; nothing is typed again here. "kinds": the others are other products, one of them dearer.
BOOKING_BUSINESS = "lynkbooking_business"   # LynkBooking's business tiers in this list (the family lynkbooking is the customer's Pass)
_LOCATION_KIND = {f: kind for kind, fams in LOCATION_PRODUCTS.items() for f in fams}
PLAN_DEALS = (
    {"id": "people", "off": PEOPLE_FAMILIES, "with": PEOPLE_FAMILIES, "others": 1, "bps": PEOPLE_BUNDLE_DISCOUNT_BPS},
    {"id": "six", "off": SIX_FAMILIES, "with": SIX_FAMILIES + ("lynkattend",), "others": 1, "bps": SIX_BUNDLE_DISCOUNT_BPS},
    {"id": "booking", "off": (BOOKING_BUSINESS,), "with": PEOPLE_FAMILIES, "others": 1, "bps": BOOKING_BUNDLE_DISCOUNT_BPS},
    {"id": "vote", "off": ("lynkvote",), "with": PEOPLE_FAMILIES + (BOOKING_BUSINESS,), "others": 1, "bps": VOTE_BUNDLE_DISCOUNT_BPS},
    {"id": "bet", "off": ("lynkbet",), "with": ("lynkpos",), "others": 1, "bps": BET_BUNDLE_DISCOUNT_BPS},
    {"id": "motion_two", "off": MOTION_FAMILIES, "with": MOTION_FAMILIES, "others": 1, "bps": MOTION_AREA_DISCOUNT_BPS[2]},
    {"id": "motion_three", "off": MOTION_FAMILIES, "with": MOTION_FAMILIES, "others": 2, "bps": MOTION_AREA_DISCOUNT_BPS[3]},
    {"id": "location_two", "off": MOVEMENT_FAMILIES, "with": MOVEMENT_FAMILIES, "others": 1, "bps": LOCATION_PAIR_DISCOUNT_BPS, "kinds": _LOCATION_KIND},
    {"id": "location_many", "off": MOVEMENT_FAMILIES, "with": MOVEMENT_FAMILIES, "others": 2, "bps": LOCATION_MANY_DISCOUNT_BPS, "kinds": _LOCATION_KIND},
    {"id": "cctv_gate", "off": ("lynkcctv",), "with": ("lynkgate",), "others": 1, "bps": SECURITY_DISCOUNTS_BPS["cctv_with_gate"]},
    {"id": "cctv_place", "off": ("lynkcctv",), "with": ("lynkstation", "lynkproperty", "lynkschool"), "others": 1, "bps": SECURITY_DISCOUNTS_BPS["cctv_with_station_property_school"]},
    {"id": "guard", "off": ("lynkguard",), "with": ("lynkcctv", "lynkgate"), "others": 1, "bps": SECURITY_DISCOUNTS_BPS["guard_with_cctv_or_gate"]},
)
SECTOR_FAMILIES = ("lynkcctv", "lynkgate")   # 30% off for schools, hospitals, charities and rescue services: a deal the plan has anyway

# Storefront plans (BIZZ & DEVICE, owner approved 2026-11-09): the external side of every service, where anyone offers to others
# and earns. A plan type, not a product family: one Storefront plan per account covers every service's Storefront, the
# highest plan wins and nothing is billed twice; outside LynkSuite. Workspace prices above never change. LOCKED with the
# other prices (tests/test_price_lock.py). Enterprise is by contract.
STOREFRONT_TIERS = ("free", "plus", "pro", "max", "enterprise")
STOREFRONT_PRICES = (0, 12, 29, 79)                # standard USD per month for free, plus, pro, max (the same ladder as the plans)
STOREFRONT_SHARE_BPS = (800, 500, 300, 150)        # LynkOmni's share of each Storefront sale, in basis points: 8%, 5%, 3%, 1.5%
STOREFRONT_SHARE_CAP_USD_CENTS = {"max": 5000}     # Max: the share of one sale never exceeds $50 (converted by the provider)
STOREFRONT_TRIAL_DAYS = {"plus": 14, "pro": 14}
STOREFRONT_FEATURES = [
    dict(items=3, storage_gb=1, team=1, reports="basic", powered_by="required", own_logo=False, discount_codes=False, live_seats=0, certificates=False, support="help"),
    dict(items=25, storage_gb=20, team=2, reports="full", powered_by="removable", own_logo=True, discount_codes=True, live_seats=50, certificates=True, support="priority"),
    dict(items=250, storage_gb=200, team=5, reports="buyer_insights", powered_by="removable", own_logo=True, discount_codes=True, live_seats=500, certificates=True, support="higher"),
    dict(items=None, storage_gb=1000, team=20, reports="exports", powered_by="removable", own_logo=True, discount_codes=True, live_seats=5000, certificates=True, support="dedicated"),
    dict(items=None, storage_gb="agreed", team=None, reports="custom", powered_by="removable", own_logo=True, discount_codes=True, live_seats="agreed", certificates=True, support="dedicated"),
]
STOREFRONT_RULES = (
    "The share applies only to sales made through a Storefront, never to a business's own till sales, invoices or pay links.",
    "The licensed provider takes the share at the moment of sale and pays the seller the rest; LynkOmni never holds money.",
    "Free material is never charged; there is no minimum fee; the share is refunded with a refund and held during a dispute.",
    "Before publishing and on every sale the seller sees the price, the provider's charges, the share and what they receive.",
    "Items over the limit after a downgrade are hidden, never deleted.",
)


def storefront_share(tier, sale_minor, free_item=False, cap_minor=None):
    """LynkOmni's share of one Storefront sale, in the sale's minor units (integers only, half up). cap_minor is the $50 Max
    cap already converted to the sale's currency by the provider; Enterprise shares come from its contract (None here)."""
    if tier not in STOREFRONT_TIERS:
        raise ValueError(f"{tier} is not a Storefront plan")
    if isinstance(sale_minor, bool) or not isinstance(sale_minor, int) or sale_minor < 0:
        raise ValueError("a sale is a whole number of minor units")
    if free_item or sale_minor == 0:
        return 0
    if tier == "enterprise":
        return None
    share = (sale_minor * STOREFRONT_SHARE_BPS[STOREFRONT_TIERS.index(tier)] + 5000) // 10000
    if tier in STOREFRONT_SHARE_CAP_USD_CENTS and cap_minor is not None:
        share = min(share, cap_minor)
    return share

class Billing:
    def __init__(s, c, control=None): s.c, s.control = c, control
    def set_plan(s, account, family, tier):
        if family not in FAMILIES or tier not in FAMILIES[family][2]:
            raise ValueError(f"{tier} is not a plan of {family}")
        s.c.store.append(account, "server", "subscription.set", {"family": family, "tier": tier})
    def cancel(s, account, family): s.set_plan(account, family, "free")
    def _held(s, account):
        h = {}
        for e in s.c.store.of(account, "subscription.set"):
            h[e["payload"]["family"]] = e["payload"]["tier"]
        return h
    def _idx(s, family, tier): return SERVICES[family].index(tier)
    def _usd(s, family, tier): return FAMILIES[family][3][s._idx(family, tier)]
    def _covered(s, held, fam):
        """The tier of `fam` that bundles and inclusions already provide, from what the account holds."""
        best = "free"
        for b, members in BUNDLES.items():
            t = held.get(b, "free")
            if fam in members and s._idx(fam, t) > s._idx(fam, best):
                best = t
        if fam in OPS_MEMBERS:                                               # LynkSuite replaces LynkOps, so it covers LynkOps' members
            t = held.get("lynksuite", "free")
            if s._idx(fam, t) > s._idx(fam, best):
                best = t
        for (src, src_tier), gives in INCLUDES.items():
            if fam in gives:
                have = max(held.get(src, "free"), held.get("lynksuite", "free") if src in SUITE_MEMBERS else "free", key=lambda t: s._idx(src, t))
                if s._idx(src, have) >= s._idx(src, src_tier) and s._idx(fam, gives[fam]) > s._idx(fam, best):
                    best = gives[fam]
        return best
    def effective(s, account):
        """The highest of the product's own tier and the tier a bundle or inclusion provides. Tiers never stack."""
        held, out = s._held(account), {}
        for fam, v in FAMILIES.items():
            if v[4] in BUNDLE_KINDS:
                continue
            own, via = held.get(fam, "free"), s._covered(held, fam)
            top = own if s._idx(fam, own) > s._idx(fam, via) else via
            out[fam] = {"tier": top, "source": "bundle" if (via != "free" and s._idx(fam, via) >= s._idx(fam, own)) else "standalone"}
        return out
    def tier(s, account, family, service=None):
        """A product's tier. For an internal payment engine: the tier of the service using it (`service`), or, when no service is
        named, the highest tier among the account's services that use that engine (an engine has no plan of its own)."""
        if family in ENGINES:
            eff = s.effective(account)
            users = [service] if service else [f for f, e in PAYMENT_SERVICES.items() if family in e]
            for u in users:
                if family not in PAYMENT_SERVICES.get(u, ()):
                    raise ValueError(f"{u} does not use {family}")
            return MT[max(MT.index(eff[u]["tier"]) for u in users)]
        return s.effective(account)[family]["tier"]
    def entitlement(s, account, family, service=None):
        ent = {}
        for d in FEATURES[family][: s._idx(family, s.tier(account, family, service)) + 1]:
            ent.update(d)
        return ent
    def support_level(s, account):
        """The highest support level across every plan the account has (help, priority, higher, dedicated), the Storefront
        plan included: the channel follows the side, the priority follows the highest plan (BIZZ & DEVICE)."""
        levels = [s.entitlement(account, f)["support"] for f, v in FAMILIES.items() if v[4] not in BUNDLE_KINDS]
        levels.append(s.storefront_entitlement(account)["support"])
        return max(levels, key=SUPPORT_LEVELS.index)
    def set_storefront_plan(s, account, tier):
        """One Storefront plan per account, covering every service's Storefront (never billed per service)."""
        if tier not in STOREFRONT_TIERS:
            raise ValueError(f"{tier} is not a Storefront plan")
        s.c.store.append(account, "server", "storefront.plan_set", {"tier": tier, "side": "external"})
    def storefront_tier(s, account):
        t = "free"
        for e in s.c.store.of(account, "storefront.plan_set"):
            t = e["payload"]["tier"]
        return t
    def storefront_entitlement(s, account):
        return dict(STOREFRONT_FEATURES[STOREFRONT_TIERS.index(s.storefront_tier(account))])
    def ads_enabled(s, account, product):  # ads show only while the surface's product is on its Free tier
        return s.tier(account, ADS_PRODUCT.get(product, product)) == "free"   # a short product key or a billing family (catalog/ads.v1.json)
    def _money(s, account, family, usd):
        pr = s.c.profile(account); idx = 1 if FAMILIES[family][4] == "developer" else country(pr["country"]).get("price_index", 1.0)
        return s.c.fx.convert(to_minor(usd * idx, PRICE_CURRENCY), PRICE_CURRENCY, s.bill_currency(account))
    def bill_currency(s, account):
        """The account's own currency when a rate is known; otherwise the price list's US dollars, never a made-up rate."""
        cur = s.c.profile(account)["currency"]
        return cur if s.c.fx.has(cur) else PRICE_CURRENCY
    def bill(s, account):
        held, lines, credits = s._held(account), [], []
        st = held.get("lynksuite", "free")
        if st != "free":
            lines.append({"family": "lynksuite", "tier": st, "amount_minor": s._money(account, "lynksuite", s._usd("lynksuite", st))})
        for fam in FAMILIES:
            own = held.get(fam, "free")
            if fam == "lynksuite" or own == "free":
                continue
            covered = st if fam == "lynkops" else s._covered(held, fam)
            if s._idx(fam, own) > s._idx(fam, covered):  # only the difference above what a bundle or inclusion already provides
                lines.append({"family": fam, "tier": own, "amount_minor": s._money(account, fam, s._usd(fam, own) - s._usd(fam, covered))})
            else:
                credits.append(fam)
        for l in lines:
            l["side"] = "internal"                                           # workspace plans: today's locked prices
        sf = s.storefront_tier(account)
        if sf not in ("free", "enterprise"):                                 # one Storefront line, never per service; Enterprise is by contract
            pr = s.c.profile(account)
            usd = STOREFRONT_PRICES[STOREFRONT_TIERS.index(sf)] * country(pr["country"]).get("price_index", 1.0)
            lines.append({"family": "storefront", "tier": sf, "side": "external", "amount_minor": s.c.fx.convert(to_minor(usd, PRICE_CURRENCY), PRICE_CURRENCY, s.bill_currency(account))})
        # LynkSaver (SAVER): the whole set is priced by the one sum of core/saver.py; each line keeps its own part of the saving, so
        # refunds and books are exact. A plan by agreement is not counted. While a bundle is still held, the bundle is the only discount.
        r = saver.plans([], saver.REGISTER["own"]["plans"]["steps"])
        if not any(held.get(b, "free") != "free" for b in BUNDLES):
            things = []
            for l in lines:
                own = {l["tier"]: l["amount_minor"]}
                if l["family"] in FAMILIES:
                    own = {t: s._money(account, l["family"], usd) for t, usd in zip(FAMILIES[l["family"]][2], FAMILIES[l["family"]][3])}
                things.append({"id": l["family"], "tier": l["tier"], "tiers": own})
            deal = [i for i, l in enumerate(lines) if l["tier"] != "enterprise"]
            r = saver.plans([things[i] for i in deal], saver.REGISTER["own"]["plans"]["steps"], rules=PLAN_DEALS, includes=INCLUDES)
            for k, i in enumerate(deal):
                lines[i].update(amount_minor=r["lines"][k], normal_minor=r["prices"][k], saved_minor=r["prices"][k] - r["lines"][k])
        return {"currency": s.bill_currency(account), "lines": lines, "credited": credits, "total_minor": sum(l["amount_minor"] for l in lines),
                "saver": {"count": r["count"], "normal_minor": r["normal"], "saved_minor": r["saved"], "percent": saver.shown_percent(r), "next": r["next"]}}
    def invoice(s, account, period):
        """One invoice per account per period. Revenue is recorded once per paid line, by family."""
        if any(e["payload"]["period"] == period for e in s.c.store.of(account, "billing.invoiced")):
            return {"status": "already_invoiced", "period": period}
        b, pr = s.bill(account), s.c.profile(account)
        s.c.store.append(account, "server", "billing.invoiced", {"period": period, "total_minor": b["total_minor"], "currency": b["currency"]})
        if s.control:
            for l in b["lines"]:
                s.control.record_revenue(account, f"storefront:plan" if l["side"] == "external" else f"subscription:{l['family']}", l["amount_minor"], b["currency"], pr["country"])
        # Each line names what it is for: "LynkStat Plus (Analytics)" (catalog/names.v1.json outside: bills); the words are
        # drawn in the reader's language from the plain-word key; the Storefront plan is already a plain word.
        for l in b["lines"]:
            n = names.for_family(l["family"])
            l["name"], l["plain_key"] = n, (names.plain_key(n) if n else None)
        return {"status": "invoiced", "period": period, **b}
    def counts(s):
        """Paid subscribers per family and tier. Each is counted once; LynkSuite Free and Free tiers are not paid."""
        out = {}
        for acct in {e["merchant"] for e in s.c.store.all_of("subscription.set")}:
            for l in s.bill(acct)["lines"]:
                out.setdefault(l["family"], {}).setdefault(l["tier"], 0)
                out[l["family"]][l["tier"]] += 1
        return out
