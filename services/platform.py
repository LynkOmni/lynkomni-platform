"""The full LynkOmni platform: v0.1 services plus Chat, the section 7 additions and the Control Center."""
from services.suite import DataRights, Platform as _Base, ServiceOff  # noqa: F401
from services.extras import Assistant, Chat, Credit, Receipts, ShopQR, Staff
from services.control import ControlCenter
from services.catalog import ServiceCatalog
from services.ads import Ads
from services.vcard import VCard
from services.billing import Billing
from services.emulator_panel import EmulatorPanel
from services.identity import StepUp
from services.devplatform import DevPlatform
from core.ids import IdAllocator
from core.capability import Capabilities
from services.privacy import PiiVault
from identity.platform import IdentityPlatform
from services.support import Disclosure, FAQ, Feedback, Safety, StatusBoard, Support

class Platform(_Base):
    def __init__(s, path=":memory:", fx=None, providers=None, ai=None):
        super().__init__(path, fx, providers)
        s.rights = DataRights(s.c)
        s.chat = Chat(s.c, s.paylinks, s.rights)
        s.credit, s.shopqr, s.receipts, s.staff = Credit(s.c), ShopQR(s.c), Receipts(s.c), Staff(s.c)
        s.assistant = Assistant(s.c, s.accountant, s.inventory, s.credit, s.rights, ai)
        s.control = ControlCenter(s.c)
        from services.assist_quality import AssistQuality
        from services.check_desk import CheckDesk
        from services.check_trust import CheckTrust
        from services.partner_watch import PartnerWatch
        s.check_desk = s.control.check_desk = CheckDesk(s)     # LynkCheck's staff review desk (build section 12, table 117.16)
        s.check_trust = CheckTrust(s)                          # LynkCheck's fairness file, regulator's view and yearly report (table 117.16)
        s.partner_watch = PartnerWatch(s)                      # partners' papers, scorecards and backups (build section 12, blueprint 44 G)
        s.assist_quality = AssistQuality(s)                    # LynkAssist's quality desk and safety switches (build section 12, table 75.9)
        s.services = ServiceCatalog(s.c, s.payments, s.rights, s.control)
        s.ads = Ads(s.c, s.control)
        s.billing = Billing(s.c, s.control)
        s.ads.billing = s.billing
        s.identity = StepUp()
        s.services.identity = s.identity
        from services.ad_sales import AdSales
        from services.ad_outside import AdOutside
        s.ad_outside = AdOutside(s)                            # LynkAds on outside platforms: one campaign, one budget, one honest count (build section 12)
        s.ad_sales = AdSales(s)                                # selling adverts: portal, looks, odd clicks and invoices (build section 12, 67.14 and 93.6)
        s.dev = DevPlatform(s.c, s.billing, s.rights)
        s.ids, s.vault, s.caps = IdAllocator(s.c.store.db), PiiVault(s.c.store.db), Capabilities(s.c.store.db)
        s.idp = IdentityPlatform(s.c, s.ids)
        s.chat.ids = s.ids
        s.support = Support(s.c, s.ids, s.idp, s.billing)
        s.faq, s.status = FAQ(), StatusBoard(s.c, s.ids)
        s.feedback, s.safety, s.disclosure = Feedback(s.c, s.ids, s.support), Safety(s.c, s.ids, s.support), Disclosure(s.c, s.ids, s.support)
        s.vcard = VCard(s)
        from services.newsletter import Newsletter
        s.newsletter = Newsletter(s)
        from services.improvements import (AuditExport, BusinessSettings, Edge, GuestCheckout, Meter, OfflineRisk, ProofPack, Seats, Split)
        s.risk_limits, s.proof, s.audit_export, s.split = OfflineRisk(s), ProofPack(s), AuditExport(s), Split(s)
        s.seats, s.meter, s.edge, s.guest, s.settings = Seats(s), Meter(s), Edge(s), GuestCheckout(s), BusinessSettings(s)
        from services.invoicing import Invoicing
        s.invoicing = Invoicing(s)
        from services.accounting import Books
        s.books = Books(s)                                    # LynkAcc in the cloud (OFFICE UPDATE, section 4 step D2b)
        s.ads.books = s.books                                 # ad earnings post to LynkAcc (ADS UPDATE 79.10)
        from services.crm import Customers
        s.crm = Customers(s)                                  # LynkCRM in the cloud (OFFICE UPDATE, section 4 step D3)
        from services.enterprise import MoveIn, Organisation
        s.enterprise, s.move_in = Organisation(s), MoveIn(s)   # the large-organisation set and Move in (section 4 step D4a)
        from services.stats import Analytics
        s.stats = Analytics(s)                                # LynkStat's additions in the cloud (section 4 step D4b)
        from services.booking_office import BookingOffice
        s.booking_office = BookingOffice(s)                   # LynkBooking in the office services (BOOKING UPDATE, section 4 step E4a)
        from services.exchange_office import ExchangeOffice
        s.exchange_office = ExchangeOffice(s)                 # LynkExchange in the office services (EXCHANGE UPDATE, section 4 step E4b)
        from services.office_money import OfficeMoney
        s.office_money = OfficeMoney(s)                       # gift cards, store credit, deposits, matching and payment costs in LynkAcc (67.17)
        from services.files import Files
        s.files = Files(s)                                    # LynkFiles' document engine (SIX SERVICES UPDATE, section 4 step E3)
        from services.hardware_intake import HardwareIntake
        s.hardware_intake = HardwareIntake(s)                 # when hardware fails: typing by hand, files, paper forms, memory (DRIVER UPDATE part C)
        from services.images import Images
        s.images = Images(s)                                  # pictures, logos, covers and brand colours (PROFILE AND BRAND UPDATE 106)
        from services.hr import People
        s.hr = People(s)                                      # LynkHR in the cloud (SIX SERVICES UPDATE 69.3, build section 4B)
        from services.projects import Projects
        s.projects = Projects(s)                              # LynkProj in the cloud (SIX SERVICES UPDATE 69.4, build section 4B)
        from services.vote import Voting
        s.vote = Voting(s)                                    # LynkVote in the cloud (VOTE UPDATE, section 4 step E2)
        from services.office_chat import OfficeChat
        s.office_chat = OfficeChat(s)                         # the office services in a customer conversation (section 4 step D4c)
        from services.attachments import Attachments
        s.attachments = Attachments(s)                        # files in every chat and support request (ATTACH UPDATE 94, build section 6)
        from services.flow import Flow
        from identity.account import Account
        from identity.automations import register as register_section_2
        s.flow = Flow(s.c)                                   # LynkFlow: every automation in catalog/automations.v1.json runs here
        s.account = Account(s, s.flow)                        # LynkOmni Account (build section 2)
        from services.vote_desk import VoteDesk
        from services.vote_voter import VoterSide
        s.vote_voter = VoterSide(s)                           # the voter's side of LynkVote (VOTE UPDATE 68.14, build section 7)
        s.vote_desk = VoteDesk(s)                             # the organiser's side of LynkVote (VOTE UPDATE 68.14, build section 14)
        register_section_2(s.flow, s.account, s)
        from merchant.cloud import Cloud
        from merchant.agent import AgentPoint
        from merchant.delivery import Deliveries
        from merchant.restaurant import Restaurant
        from merchant.buy_together import BuyTogether
        from merchant.devices import Devices
        from merchant.business import Business
        from merchant.automations import register as register_section_3
        s.cloud = Cloud(s, s.flow)                            # Business app server events (build section 3)
        s.agent, s.deliveries, s.restaurant = AgentPoint(s.cloud, s), Deliveries(s.cloud, s), Restaurant(s.cloud, s)
        s.buy_together, s.devices, s.business = BuyTogether(s.cloud, s), Devices(s.cloud, s), Business(s.cloud, s, s.account.usernames)
        register_section_3(s.flow, s.business, s.agent, s.deliveries, s.restaurant, s.devices, s)
        from services.messages import Notifier
        from services.people_partners import SandboxPeopleMessages
        from people.attendance import Attendance
        from people.automations import register as register_section_3b
        s.notifier = Notifier()                               # the one message engine (catalog/messages.v1.json)
        s.notifier.on_state = lambda line, state, channel: s.c.store.append(line["business"] or line["person"], "server", "notification.state",
                                                                            {"nid": line["nid"], "kind": line["kind"], "state": state, "channel": channel})
        from services.look_review import LookReview
        from services.legal_desk import LegalDesk
        s.legal_desk = LegalDesk(s)                           # legal requests, and a legal name with the person's own yes (build section 12, table 103.9)
        s.look_review = LookReview(s)                         # the staff review of display names and pictures (build section 12, tables 103.9 and 106.9)
        from services.notify_settings import Settings as NotifySettings
        s.notify_settings = NotifySettings(s.notifier)        # each person's own choices, asked by every message
        s.attendance = Attendance(s.cloud, s, s.notifier, SandboxPeopleMessages())   # LynkAttend in full (build section 3B)
        from people.phone_clock import PhoneClock
        s.phone_clock = PhoneClock(s)                         # checking in with one's own phone, inside the place's area (build section 7)
        from people.visitors import Visits, register as register_visits_13
        s.visits = Visits(s)                                  # visitors invited before the day (build section 13)
        register_visits_13(s.flow, s)
        from people.occupancy import Occupancy, register as register_occupancy_13
        s.occupancy = Occupancy(s)                            # how full a place is, as totals only (build section 13)
        register_occupancy_13(s.flow, s)
        from people.queue import Queue
        s.queue = Queue(s.cloud, s, s.notifier, SandboxPeopleMessages())             # LynkQueue in full (build section 3B)
        from people.survey import Survey
        from services.people_partners import SandboxSurveyRewards, SandboxSurveyVoice
        s.survey = Survey(s.cloud, s, s.notifier, SandboxPeopleMessages(), SandboxSurveyVoice(), SandboxSurveyRewards())   # LynkSurvey in full (build section 3B)
        from services.vehicle_checks import VehicleChecks
        s.vehicle_checks = VehicleChecks(s)                   # LynkCheck's vehicle ownership check for LynkMotion, through a register partner (blueprint 117; section 7B)
        from services.professionals import Professionals
        s.professionals = Professionals(s)                    # the licence check behind Ask a professional (CONNECT UPDATE 71.9; section 7)
        from services.deliverers import Deliverers
        s.deliverers = Deliverers(s)                          # who may deliver for shops: every rider and company checked in full (blueprint 104.8)
        from services.checks import Checks
        from services.sealed_codes import SealedCodes
        from services.track_passes import TrackPasses
        s.track_passes = TrackPasses(s)                       # one record of goods from company to company, signed line by line
        s.sealed_codes = SealedCodes(s)                         # the codes a business seals its own documents with
        from services.check_codes import CheckCodes
        s.check_codes = CheckCodes(s)                         # LynkCheck's signed check codes for documents, tickets and labels (117.3 C to E and H)
        from services.check_cases import CheckCases
        s.check_cases = CheckCases(s)                         # LynkCheck's flows, cases, partners, fees and review desk (117.4 to 117.6)
        from services.check_papers import CheckPapers
        from services.check_sealed import CheckSealed
        s.check_papers, s.check_sealed = CheckPapers(s), CheckSealed(s)      # LynkCheck's papers, badges, access reviews and inspections; sealed bids and fair draws
        from services.check_rounds import CheckRounds
        s.check_rounds = CheckRounds(s)                       # LynkCheck's rounds that confirm everyone on a list, vouching and the inspector's view (section 9)
        from services.check_trust_page import CheckTrustPage
        from services.check_yes import CheckYes
        from services.check_watch import CheckWatch
        s.check_trust_page = CheckTrustPage(s)                # LynkCheck's trust page and the list of checked issuers (117.8, 117.10)
        s.check_yes = CheckYes(s)                             # LynkCheck's yes or no questions
        from services.check_automations import register as register_check_7
        s.check_watch = CheckWatch(s)                         # LynkCheck's re-checks, registry changes, updates told once and software helpers
        register_check_7(s.flow, s)                           # LynkCheck's automations (blueprint 117.11)
        s.checks = Checks(s)                                  # LynkCheck's one check engine in the cloud (CHECK UPDATE, blueprint 117; the catch-up of v0.275.0)
        s.panel = EmulatorPanel(s.cloud, s, s.notifier)                                 # the Emulator Panel (build section 3A)
        register_section_3b(s.flow, s)
        from services.panel_automations import register as register_section_3a
        register_section_3a(s.flow, s)
        from services.chat_world import ChatWorld
        s.chat_world = ChatWorld(s)                           # LynkChat's CHAT additions in the cloud (catalog/chat-world.v1.json)
        from services.office_automations import register as register_section_4
        register_section_4(s.flow, s)                         # the automations of build section 4 (catch-up 10)
        from services.shared import Shared
        s.shared = Shared(s)                                  # the parts every service shares (CONNECT UPDATE 71.3, section 4 row 71.9)
        s.flow.is_test = s.shared.is_test_copy               # a test copy never sends a customer a message
        from services.message_desk import MessageDesk
        s.message_desk = MessageDesk(s, s.notifier)            # broadcast, replies, email-in, wording, test mode (CONNECT UPDATE 71.7)
        s.message_desk.places["sd"] = ("side_thread", s.chat_world._side_reply)   # a supplier's answer by email lands in its own side chat (CHAT)
        s.message_desk.on_shift = s.attendance.in_now          # who holds a role now (link attend-messages)
        from services.tracking import PlatformTracking
        s.tracking = PlatformTracking(s)                      # one tracking engine for every service (catalog/tracking.v1.json)
        from services.track_links import TrackLinks
        s.track_links = TrackLinks(s)                         # private tracking links and requests from the tracker (catalog/track-links.v1.json)
        from services.person_chats import PersonChats
        s.person_chats = PersonChats(s)                       # a person's controls over a business in LynkChat (catalog/person-chats.v1.json)
        from services.people_chats import PeopleChats
        s.people_chats = PeopleChats(s)                       # LynkChat for people: carries sealed messages it cannot read (catalog/people-chats.v1.json)
        s.flow.on_tick.append(lambda kind, subjects, now: s.account.elsewhere.tell(now) and [] if kind == "minutely" else [])      # apps signed in to with LynkOmni hear of a sign-out
        from services.contact_centre import ContactCentre, register as register_contact_11
        s.contact = ContactCentre(s)                          # LynkChat's contact centre: queues, people, reply times (build section 11)
        register_contact_11(s.flow, s)
        from services.chat_automations import register as register_chat
        register_chat(s.flow, s)                              # LynkChat's assistant, news draft and rating (CHAT; platform.chat_auto)
        from services.own_help import OwnHelpDesks, register as register_own_help
        s.own_help = OwnHelpDesks(s)                          # LynkSupport as a business's own help desk (SUPPORT; core/own_help.py)
        register_own_help(s.flow, s)
        from services.own_look import OwnLooks, register as register_own_look
        s.own_look = OwnLooks(s)                              # Your look: the page of a business's own help desk (core/own_look.py)
        register_own_look(s.flow, s)
        from services.leaders_watch import register as register_leaders
        register_leaders(s.flow, s)                           # the quarterly comparison with the leader, for staff (CHAT 75)
        from services.studio import OwnApps
        from services.outside_goods import OutsideGoods
        s.outside_goods = OutsideGoods(s)                     # products and stock holds from other sales channels (build section 11)
        from services.outside_orders import OutsideOrders
        s.outside_orders = OutsideOrders(s)                   # orders from other sales channels, on LynkMarket's steps (build section 11)
        s.own_apps = OwnApps(s)                               # own apps and spaces of LynkOps and LynkSuite (build section 11)
        from services.track_automations import register as register_tracking_7
        register_tracking_7(s.flow, s)                        # the tracking automations of build section 7 (blueprint 72.4)
        from services.checkout import Checkout
        from services.checkout_automations import register as register_checkout_7
        s.checkout = Checkout(s)                              # LynkCart in the cloud and Fix my payment (blueprint 67.9, 67.10; section 7)
        register_checkout_7(s.flow, s)
        from services.vote_automations import register as register_vote_7
        from services.vote_forward import Forward
        s.vote_forward = Forward(s)                           # putting people forward before a vote (LynkVote, every option on screen; section 7)
        from services.vote_running import Running
        s.vote_running = Running(s)                           # running a vote: messages, corrections by two people, the book, results (piece 3; section 7)
        from services.vote_room import Rooms
        s.vote_room = Rooms(s)                                # voting in a room, on paper and in a meeting, and the organisation's own page (piece 5; section 7)
        register_vote_7(s.flow, s)
        from services.short_pay import ShortPay
        s.short_pay = ShortPay(s)                             # what the QR code on a printed receipt, invoice or quote opens (blueprint 110.9; section 9)
        from services.booking_links import BookingLinks
        s.booking_links = BookingLinks(s)                     # one held booking paid by several people or by someone else (LynkBooking with LynkCart, section 8)
        from services.layouts import Layouts
        s.layouts = Layouts(s)                                # LynkLayout: which layout of seats, tables or places is used where, for every service (SEAT, section 8)
        from services.saved_layouts import SavedLayouts
        s.saved_layouts = SavedLayouts(s)                     # layouts somebody saved: as many as they want, each with the day it goes (LL, section 8)
        from services.supply_calendar import SupplyCalendar
        from services.seller_bill import SellerBill
        s.seller_bill = SellerBill(s)                          # a seller's one monthly LynkOmni bill, for every source (LL, SAVER)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.seller_bill.tick(now), [])[1])
        from services.layout_money import LayoutMoney
        s.layout_money = LayoutMoney(s)                        # what a sale that began from a layout brings LynkOmni (LL); a source, never a second amount
        from services.layout_books import LayoutBooks
        s.layout_books = LayoutBooks(s)                        # the company's own books for those shares, and the daily match (LL)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.layout_books.tick(now), [])[1])
        from services.layout_ways import LayoutWays
        s.layout_ways = LayoutWays(s)                          # each country's own way: if a supplier fails, and pay in parts (LL)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.layout_ways.tick(now), [])[1])
        from services.layout_links import LayoutLinks
        s.layout_links = LayoutLinks(s)                        # what LynkLayout works with, each to be switched off (LL)
        from services.layout_orders import LayoutOrders
        s.layout_orders = LayoutOrders(s)                      # one order with several sellers, begun from a layout (LL)
        from services.layout_sellers import LayoutSellers
        s.layout_sellers = LayoutSellers(s)                    # stalls, free places, templates, planners, workers, a hall's own page (LL)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.layout_sellers.tick(now), [])[1])
        from services.seat_orders import SeatOrders
        s.seat_orders = SeatOrders(s)                          # food and drinks brought to somebody's own place (LynkLayout 47)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.seat_orders.tick(now), [])[1])
        from services.layout_door import LayoutDoor
        s.layout_door = LayoutDoor(s)                          # the one door between LynkLayout's pages and the cloud (section 8)
        from services.layout_automations import LayoutAutomations
        s.layout_auto = LayoutAutomations(s)                   # what is told or asked around a layout, once each (LL)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.layout_auto.tick(now), [])[1])
        from services.layout_ads import LayoutAds
        s.layout_ads = LayoutAds(s)                            # ads paid ahead, travel partners' statements and plans that come through a layout (LL)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.layout_ads.tick(now), [])[1])
        s.supply = SupplyCalendar(s)                          # what suppliers hire out and how many are free on each day (LL, E16)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.supply.tick(now), [])[1])
        s.flow.on_tick.append(lambda kind, subjects, now: (s.saved_layouts.tick(now), [])[1] if kind == "daily" else [])
        from services.booking_automations import register as register_booking_8
        register_booking_8(s.flow, s)                         # LynkBooking's automations of build section 8 (blueprint 64.11, 64.12, 63.4)
        from services.booking_automations import FIND as BOOKING_FIND
        from services.bookings import LiveBookings
        s.booking_auto_most = BOOKING_FIND["trip"]["options"]
        s.bookings = LiveBookings(s)                           # every business's own bookings, kept in the cloud: one place decides (BOOKING UPDATE, section 8)
        s.flow.on_tick.insert(0, lambda kind, subjects, now: s.bookings.tick(now) and [])   # first, so that the automations see what is free now
        s.flow.on_tick.append(lambda kind, subjects, now: s.booking_links.tick(now) and [])  # a link whose place is no longer kept stops by itself
        from services.travel import Travel
        s.travel = Travel(s)                                  # LynkBooking's flights in the cloud (blueprint 64.12, section 8); no supplier is signed
        s.flow.on_tick.append(lambda kind, subjects, now: s.travel.tick(now) and [])  # paid with no ticket in time is owed back; a hold that ran out ends
        from services.cold_goods import ColdGoods, register as register_cold
        s.cold = ColdGoods(s)                                 # cold goods in LynkStock: limits, readings and the alert (67.3; section 7B)
        register_cold(s.flow, s)
        from services.cart import Cart
        from services.domains import Domains
        s.domains = Domains(lambda m: bool(s.billing.entitlement(m, "lynkcheckout").get("custom_domain")))      # a business's own web addresses (section 7)
        s.cart = Cart(s)                                      # LynkCart's basket before paying (section 7)
        from services.phone_self import PhoneSelf
        s.phone_self = PhoneSelf(s)                           # names, leave and bills on a phone with no apps (blueprint 103.9 and 69.14; section 9)
        from services.name_help import NameHelp
        s.name_help = NameHelp(s)                             # changing a name with help at a shop or agent point (blueprint 103.9; section 9)
        from services.interpreter import CounterInterpreter
        s.interpreter = CounterInterpreter(s)                 # typed words at the counter, translated and never kept (71.9; section 7)
        from services.my_addresses import MyAddresses
        s.my_addresses = MyAddresses(s)                       # a person's saved addresses and delivery wishes (MAP 120.12, TRACKING 72.3; section 7)
        from services.market import Market
        from services.reward_stand import RewardStand
        s.reward_stand = RewardStand(s)                        # the LynkRewards stand on a counter (core/reward_stand.py)
        from services.brand_care import BrandCare
        s.brand_care = BrandCare(s)                            # brand protection on LynkMarket (core/brand_care.py)
        from services.market_rules import MarketRules
        s.market_rules = MarketRules(s)                       # alcohol, pharmacy items, allergens, hot food and weights (blueprint 104.6 section 9)
        s.market = Market(s)                                  # LynkMarket's orders, saved lists and buying again (blueprint 104; section 7)
        s.account.take.join("orders", lambda person: [{"order_id": o["id"], "shop": s.market.shop_name(o["merchant"]), "total": o["total"], "paid": o["paid"], "currency": o["currency"], "step": o["step"]} for o in s.market.orders.values() if o["buyer"] == person] + s.person_side.wallet(person) + s.rewards.mine(person) + [s.wallet.mine(person)])      # the file a person takes away (LynkID)
        from services.ad_automations import register as register_ads_12
        register_ads_12(s.flow, s)                            # LynkAds' automations and its links with stock, the queue, orders and the books (build section 12)
        from services.market_offers import MarketOffers
        s.market_offers = MarketOffers(s)                     # a shop's own offers, codes and prices for larger numbers (LynkMarket options, piece 2)
        from services.market_talk import MarketTalk
        s.market_talk = MarketTalk(s)                         # reading reviews and public questions on an item (LynkMarket options, piece 3)
        from services.market_helps import MarketHelps
        s.market_helps = MarketHelps(s)                       # what a shop says goes well together (LynkMarket options, piece 4)
        from services.market_items import MarketItems
        from services.market_abroad import MarketAbroad
        from services.checkout_links import CheckoutLinks
        s.market_abroad = MarketAbroad(s)                     # buyers in other countries (LynkMarket options, piece 12)
        s.checkout_links = CheckoutLinks(s)                   # what a seller sets on a payment link and what a buyer tells the shop (LynkCart options, piece 1)
        from services.market_page import MarketPage
        s.market_page = MarketPage(s)                         # an item's details, its longer page and two versions (LynkMarket options, piece 10)
        s.market_items = MarketItems(s)                       # the shop's own items: one, many, changes to many (LynkMarket options, piece 9)
        from services.market_carry import MarketCarry
        s.market_carry = MarketCarry(s)                       # the buyer and whoever brings the order, without a number (LynkMarket options, piece 7)
        from services.market_ahead import MarketAhead
        s.market_ahead = MarketAhead(s)                       # ordering before an item is on sale (LynkMarket options, piece 6)
        from services.market_pay import MarketPay
        s.market_pay = MarketPay(s)                           # the shop's cards, a reward and a company's bill on an order (LynkMarket options, piece 6)
        from services.market_wishes import MarketWishes
        s.market_wishes = MarketWishes(s)                     # a day and time, a gift, a note, a shop away, changing an order (LynkMarket options, piece 5)
        from services.market_pages import MarketPages
        s.market_pages = MarketPages(s)                       # a Storefront's public side: addresses, search, the feed and AI readers (110.9)
        from services.essential import Essential
        s.essential = Essential(s)                            # Pay a provider: everything a person buys from a provider (LynkEssential, blueprint 85)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.essential.tick(now), [])[1] if kind == "minutely" else [])
        from services.essential_automations import register as register_essential_9
        register_essential_9(s.flow, s)                       # LynkEssential's automations (build section 9)
        from services.betting import Betting
        s.betting = Betting(s)                                # LynkBet: the shop's side of a licensed operator's bets (BETTING UPDATE 86)
        from services.betting_automations import register as register_betting_9
        register_betting_9(s.flow, s)
        from services.found import Found
        s.found = Found(s)                                    # how people find a shop: totals only, for LynkGrow's report (97.6)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.found.tick(now), [])[1] if kind == "daily" else [])
        from services.outside_orders import register as register_outside_orders
        from services.market_automations import register as register_market_7
        register_market_7(s.flow, s)
        from services.person_side import PersonSide
        from services.person_automations import register as register_person_7
        s.person_side = PersonSide(s)                         # a person's side of dealing with a business: hours, wallet, pre-orders, payslips told, payouts, cards (section 7)
        from services.rewards import Rewards
        s.rewards = Rewards(s)                                # LynkRewards for its members (SERVICES UPDATE 67.4; section 7)
        from services.mpay import MPay
        s.mpay = MPay(s)                                      # LynkMPay in depth (blueprint 67.8; section 14)
        from services.recovery import Recovery
        s.recovery = Recovery(s)                              # LynkRecover in depth (blueprint 67.9; section 14)
        from services.reward_offers import RewardOffers
        s.reward_offers = RewardOffers(s)                     # offers, challenges, referrals, care, liability and trials (section 14)
        from services.reward_run import RewardRun
        s.reward_run = RewardRun(s)                           # running a programme: members, levels by hand, joining two, months, branches, shops together
        from services.recovery_automations import register as register_recovery_14
        register_recovery_14(s.flow, s)
        from services.mpay_automations import register as register_mpay_14
        register_mpay_14(s.flow, s)
        from services.rewards_automations import register as register_rewards_14
        register_rewards_14(s.flow, s)
        from services.wallet import Wallet
        s.wallet = Wallet(s)                                  # gift cards, store credit, scan and pay yourself, orders waiting (SERVICES UPDATE 67.2; section 7)
        from services.card_side import CardSide
        s.card_side = CardSide(s)                             # a cardholder's own side of LynkVCard (SERVICES UPDATE 67.11; section 7)
        register_person_7(s.flow, s)
        register_outside_orders(s.flow, s)
        from services.location import PositionStore
        s.location = PositionStore(s)                         # the one encrypted, time-limited place a position is kept (LOCATION UPDATE, section 7B)
        from services.safe_checks import SafeChecks
        s.safe_checks = SafeChecks(s)                         # LynkSentry's "are you safe?" sent to everyone in a place (catalog/protection.v1.json safe_check, section 7B)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.safe_checks.tick(now), [])[1] if kind == "minutely" else [])
        from services.move_automations import register as register_moves_7b
        register_moves_7b(s.flow, s)                          # the automations of the location services (section 7B)
        from services.move_watch import register as register_watch_7b
        register_watch_7b(s.flow, s)                          # late flights and voyages, and the state LynkMotion reports (section 7B)
        from services.gate_cloud import register as register_gate_9
        register_gate_9(s.flow, s)                            # LynkGate in the cloud: its trackers, messages and automations (GATE UPDATE 90, section 9)
        from services.cctv_cloud import register as register_cctv_9
        register_cctv_9(s.flow, s)                            # LynkCCTV in the cloud: who is called, quiet cameras and sites, requests and shares (CCTV UPDATE 89, section 9)
        from services.shop_automations import register as register_shop_14
        register_shop_14(s.flow, s)                           # the shop's own automations: LynkPOS, LynkStock and LynkGrow (section 14)
        from services.exchange_cloud import register as register_exchange_10
        register_exchange_10(s.flow, s)                       # LynkExchange: alerts, held rates, standing instructions, asks, pauses and signs for the partner (EXCHANGE UPDATE 65, section 10)
        from services.location_send import LocationSending
        s.sending = LocationSending(s)                        # how records reach it when there is no network (blueprint section 49)
        from services.school import register as register_school_9b
        register_school_9b(s.flow, s)                         # LynkSchool: telling guardians of an absence, and draft comments (section 9B)
        from services.property import register as register_property_9b
        register_property_9b(s.flow, s)                       # LynkProperty: repair reports reach whoever looks after a place, and rent due soon (section 9B)
        from services.map_cloud import MapCloud, register as register_map_7b
        s.map_cloud = MapCloud(s)                             # LynkMap in the cloud and its automations (MAP, section 7B)
        register_map_7b(s.flow, s)
        from services.notice_care import NoticeCare
        s.notice_care = NoticeCare(s.notifier, s.notify_settings, lead=lambda b, p: next((k.split("|", 1)[1] for want in ("manager", "owner") for k, r in sorted(s.shared.roles.items()) if k.startswith(f"{b}|") and r["role"] == want and k.split("|", 1)[1] != p), None))   # NOTICE for people, teams and guests: how much, quiet times, one cause
        from services.message_care import MessageCare, register as register_messages_13
        s.message_care = MessageCare(s)                       # what keeps messages arriving: one door, emails that come back, leaving the news, the providers' reports (71.7; section 13)
        register_messages_13(s.flow, s)
        from services.health import HealthCloud
        s.health = HealthCloud(s)                             # LynkMedix in the cloud: one safe record per place, and letters to insurers and suppliers (MED, section 9C)
        from services.plan_calls import PlanCalls
        s.plan_calls = PlanCalls(s.health)                    # a clinic's medicine plan by phone call, for a person with a button phone (MED-31)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.plan_calls.tick(now), [])[1] if kind == "minutely" else [])
        from services.health_automations import register as register_health_9c
        register_health_9c(s.flow, s)                         # the fifty automations of the health service (MED, section 9C)
        from services.site_automations import register as register_site_5
        register_site_5(s.flow, s)                            # the website's plan finder and sales questions (build section 5)
        from services.public_check import FakeReports, register as register_check_5
        s.fake_reports = FakeReports(s)                       # Report a fake on lynkomni.com/verify (LynkCheck, build section 5)
        register_check_5(s.flow, s)
        from services.developers import Developers, register as register_dev_11
        from services.docs import Docs, register as register_docs
        from services.switches import ServiceSwitches
        s.switches = ServiceSwitches(s)                        # each service on, read only or off, and the masters (SWITCHES, owner 2026-12-29)
        s.docs = Docs(s.c)                                    # LynkDoc: the open door for AI tools and the answers about the APIs (section 11)
        s.translator = None                                   # the translation engine of texts people type; set where its server runs (ledger later item translation_server)
        s.developers = Developers(s)                          # LynkDev: the one front door of every API (blueprint 50 and 92; section 11)
        register_dev_11(s.flow, s); register_docs(s.flow, s)
        from services.api_routes import register as register_apis
        register_apis(s)                                      # LynkAPI: what each permission really answers, from the service that owns the records (section 11)
    def mesh_for(s, ccbox, **kw):
        """A mesh relay whose state is saved in this platform's database."""
        from services.improvements import MeshRelay
        return MeshRelay(ccbox, db=s.c.store.db, **kw)
    def mesh_cloud(s, deliver=None, **kw):
        """LynkMesh's cloud side: passes, keys and what other devices carry here (section 14)."""
        from services.mesh import MeshCloud
        return MeshCloud(s, deliver or s.chat_world.from_mesh, **kw)          # a chat answer another device carried goes to LynkChat (#505)
