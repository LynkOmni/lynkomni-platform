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
        s.attendance = Attendance(s.cloud, s, s.notifier, SandboxPeopleMessages())   # LynkAttend in full (build section 3B)
        from people.queue import Queue
        s.queue = Queue(s.cloud, s, s.notifier, SandboxPeopleMessages())             # LynkQueue in full (build section 3B)
        from people.survey import Survey
        from services.people_partners import SandboxSurveyRewards, SandboxSurveyVoice
        s.survey = Survey(s.cloud, s, s.notifier, SandboxPeopleMessages(), SandboxSurveyVoice(), SandboxSurveyRewards())   # LynkSurvey in full (build section 3B)
        from services.vehicle_checks import VehicleChecks
        s.vehicle_checks = VehicleChecks(s)                   # LynkCheck's vehicle ownership check for LynkMotion, through a register partner (blueprint 117; section 7B)
        from services.deliverers import Deliverers
        s.deliverers = Deliverers(s)                          # who may deliver for shops: every rider and company checked in full (blueprint 104.8)
        from services.checks import Checks
        from services.sealed_codes import SealedCodes
        from services.track_passes import TrackPasses
        s.track_passes = TrackPasses(s)                       # one record of goods from company to company, signed line by line
        s.sealed_codes = SealedCodes(s)                         # the codes a business seals its own documents with
        s.checks = Checks(s)                                  # LynkCheck's one check engine in the cloud (CHECK UPDATE, blueprint 117; the catch-up of v0.275.0)
        s.panel = EmulatorPanel(s.cloud, s, s.notifier)                                 # the Emulator Panel (build section 3A)
        register_section_3b(s.flow, s)
        from services.panel_automations import register as register_section_3a
        register_section_3a(s.flow, s)
        from services.office_automations import register as register_section_4
        register_section_4(s.flow, s)                         # the automations of build section 4 (catch-up 10)
        from services.shared import Shared
        s.shared = Shared(s)                                  # the parts every service shares (CONNECT UPDATE 71.3, section 4 row 71.9)
        s.flow.is_test = s.shared.is_test_copy               # a test copy never sends a customer a message
        from services.message_desk import MessageDesk
        s.message_desk = MessageDesk(s, s.notifier)            # broadcast, replies, email-in, wording, test mode (CONNECT UPDATE 71.7)
        s.message_desk.on_shift = s.attendance.in_now          # who holds a role now (link attend-messages)
        from services.tracking import PlatformTracking
        s.tracking = PlatformTracking(s)                      # one tracking engine for every service (catalog/tracking.v1.json)
        from services.track_links import TrackLinks
        s.track_links = TrackLinks(s)                         # private tracking links and requests from the tracker (catalog/track-links.v1.json)
        from services.person_chats import PersonChats
        s.person_chats = PersonChats(s)                       # a person's controls over a business in LynkChat (catalog/person-chats.v1.json)
        from services.track_automations import register as register_tracking_7
        register_tracking_7(s.flow, s)                        # the tracking automations of build section 7 (blueprint 72.4)
        from services.checkout import Checkout
        from services.checkout_automations import register as register_checkout_7
        s.checkout = Checkout(s)                              # LynkCart in the cloud and Fix my payment (blueprint 67.9, 67.10; section 7)
        register_checkout_7(s.flow, s)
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
        from services.booking_work import BookingWork
        s.booking_work = BookingWork(s)                        # a company's own rules for booking for work (section 8)
        from services.lines import LiveLines
        s.lines = LiveLines(s)                                      # buses, trains and boats on the live bookings (section 8)
        from services.rentals import Rentals
        s.rentals = Rentals(s)                                      # rented vehicles on the live bookings (section 8)
        from services.rides import Rides
        from services.booking_person import BookingPerson
        from services.booking_photos import BookingPhotos
        s.booking_photos = BookingPhotos(s)                         # a business's own photos on LynkBooking, through the one picture intake (section 8)
        s.booking_person = BookingPerson(s)                         # what lies with the person: saved things and followed prices, for all of LynkBooking (section 8)
        s.rides = Rides(s)                                          # taxis and airport transfers on the live bookings (section 8)
        from services.shows import Events
        s.shows = Events(s)                                         # events and cinema on the live bookings (section 8)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.lines.tick(now), s.rentals.tick(now), s.rides.tick(now), s.shows.tick(now), s.desk_records.tick(now)) and [])   # places nobody paid for are free again, and a pass is earned trip by trip
        from services.desk_records import DeskRecords
        s.desk_records = DeskRecords(s)                        # what the desks of a hotel or a host keep together beside the bookings (section 8)
        from services.village import Village
        s.village = Village(s)                                # a family of a village checks its share on a basic phone (section 8, HOM-28)
        from services.deposits import Deposits
        s.deposits = Deposits(s)                              # deposits the payment partner keeps free on a customer's card (section 8)
        s.flow.on_tick.append(lambda kind, subjects, now: s.deposits.tick(now) and [])
        from services.room_keys import RoomKeys
        s.room_keys = RoomKeys(s)                             # the guest's phone opens the door of their own room (section 8)
        s.flow.on_tick.append(lambda kind, subjects, now: s.room_keys.tick(now) and [])
        from services.booking_talk import BookingTalk
        s.booking_talk = BookingTalk(s)                       # messages between a guest and the business about one booking (section 8)
        s.flow.on_tick.append(lambda kind, subjects, now: s.booking_talk.tick(now) and [])
        from services.booking_people import BookingPeople
        s.booking_people = BookingPeople(s)                   # who a booking is for: names, contact and documents in the vault, for all of LynkBooking (section 8)
        s.flow.on_tick.append(lambda kind, subjects, now: s.booking_people.tick(now) and [])
        s.flow.on_tick.insert(0, lambda kind, subjects, now: s.bookings.tick(now) and [])   # first, so that the automations see what is free now
        s.flow.on_tick.append(lambda kind, subjects, now: s.booking_links.tick(now) and [])  # a link whose place is no longer kept stops by itself
        from services.travel import Travel
        s.travel = Travel(s)                                  # LynkBooking's flights in the cloud (blueprint 64.12, section 8); no supplier is signed
        from services.flight_trips import FlightTrips
        s.flight_trips = FlightTrips(s)                       # what a traveller does with a flight, on the same trips
        s.flow.on_tick.append(lambda kind, subjects, now: s.flight_trips.tick(now) and [])  # paid with no ticket in time is owed back; a hold that ran out ends
        from services.cold_goods import ColdGoods, register as register_cold
        s.cold = ColdGoods(s)                                 # cold goods in LynkStock: limits, readings and the alert (67.3; section 7B)
        register_cold(s.flow, s)
        from services.cart import Cart
        from services.domains import Domains
        s.domains = Domains(lambda m: bool(s.billing.entitlement(m, "lynkcheckout").get("custom_domain")))      # a business's own web addresses (section 7)
        s.cart = Cart(s)                                      # LynkCart's basket before paying (section 7)
        from services.market import Market
        s.market = Market(s)                                  # LynkMarket's orders, saved lists and buying again (blueprint 104; section 7)
        from services.market_pages import MarketPages
        s.market_pages = MarketPages(s)                       # a Storefront's public side: addresses, search, the feed and AI readers (110.9)
        from services.market_automations import register as register_market_7
        register_market_7(s.flow, s)
        from services.location import PositionStore
        s.location = PositionStore(s)                         # the one encrypted, time-limited place a position is kept (LOCATION UPDATE, section 7B)
        from services.safe_checks import SafeChecks
        s.safe_checks = SafeChecks(s)                         # LynkSentry's "are you safe?" sent to everyone in a place (catalog/protection.v1.json safe_check, section 7B)
        s.flow.on_tick.append(lambda kind, subjects, now: (s.safe_checks.tick(now), [])[1] if kind == "minutely" else [])
        from services.move_automations import register as register_moves_7b
        register_moves_7b(s.flow, s)                          # the automations of the location services (section 7B)
        from services.move_watch import register as register_watch_7b
        register_watch_7b(s.flow, s)                          # late flights and voyages, and the state LynkMotion reports (section 7B)
        from services.location_send import LocationSending
        s.sending = LocationSending(s)                        # how records reach it when there is no network (blueprint section 49)
        from services.map_cloud import MapCloud, register as register_map_7b
        s.map_cloud = MapCloud(s)                             # LynkMap in the cloud and its automations (MAP, section 7B)
        register_map_7b(s.flow, s)
        from services.site_automations import register as register_site_5
        register_site_5(s.flow, s)                            # the website's plan finder and sales questions (build section 5)
        from services.public_check import FakeReports, register as register_check_5
        s.fake_reports = FakeReports(s)                       # Report a fake on lynkomni.com/verify (LynkCheck, build section 5)
        register_check_5(s.flow, s)
        from services.developers import Developers, register as register_dev_11
        from services.docs import Docs, register as register_docs
        s.docs = Docs(s.c)                                    # LynkDoc: the open door for AI tools and the answers about the APIs (section 11)
        s.developers = Developers(s)                          # LynkDev: the one front door of every API (blueprint 50 and 92; section 11)
        register_dev_11(s.flow, s); register_docs(s.flow, s)
        from services.api_routes import register as register_apis
        register_apis(s)                                      # LynkAPI: what each permission really answers, from the service that owns the records (section 11)
    def mesh_for(s, ccbox, **kw):
        """A mesh relay whose state is saved in this platform's database."""
        from services.improvements import MeshRelay
        return MeshRelay(ccbox, db=s.c.store.db, **kw)
