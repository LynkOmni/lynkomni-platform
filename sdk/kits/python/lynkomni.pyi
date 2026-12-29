# The types of LynkOmni's kit. Written by tools/sdk_kits.py: do not edit by hand.
from typing import Any, Generic, Iterator, Literal, NotRequired, Sequence, TypedDict, TypeVar
import os

class StockTransfersLinesNew(TypedDict):
    item: str
    quantity_thousandths: int
class StockReordersLinesNew(TypedDict):
    product: str
    on_hand_thousandths: int
    order_thousandths: int
class TraceShipmentsLegsNew(TypedDict):
    mode: str
    carrier: str
    leaves_from: str
    goes_to: str
    leave: int
    arrive: int
    cost_minor: int
    currency: str
class AcademyCoursesLessonsNew(TypedDict):
    title: str
    text: str
    minutes: NotRequired[int | None]
class InvoicingInvoicesTaxesNew(TypedDict):
    kind: str
    rate_bp: int
class PosSalesLines(TypedDict):
    product: str
    quantity_thousandths: int
    unit_minor: int
    total_minor: int
class InvoicingInvoicesLinesNew(TypedDict):
    quantity_thousandths: int
    unit_minor: int
    discount_minor: NotRequired[int | None]
class AccountingBooksLines(TypedDict):
    account: str
    debit_minor: int
    credit_minor: int
class AccountingJournalLinesNew(TypedDict):
    account: str
    debit_minor: int
    credit_minor: int
class MapAreasPointsNew(TypedDict):
    latitude_udeg: int
    longitude_udeg: int
class MapAreasPoints(TypedDict):
    latitude_udeg: int
    longitude_udeg: int
class SupportTicketsMessages(TypedDict):
    by: str
    text: str
    at: int
class ChatConversationsMessages(TypedDict):
    id: str
    by: str
    text: str
    at: int
class OpsAppsTables(TypedDict):
    id: str
    name: str
    can_write: bool
    fields: list[Any]
    steps: list[Any]
class StorefrontOrdersLines(TypedDict):
    listing: str
    name: str
    quantity_thousandths: int
    price_minor: int
class PosOrdersLinesNew(TypedDict):
    product: str
    quantity_thousandths: int
    unit_minor: int
class PosOrdersLines(TypedDict):
    product: str
    name: str
    quantity_thousandths: int
    unit_minor: int
    total_minor: int
class QueueWaitsSections(TypedDict):
    section: str
    waiting: int
    longest_wait_minutes: int
    open_counters: int
class SurveyAnswersAnswers(TypedDict):
    question: str
    number: int | None
    choice: str | None
    written: bool
class StorefrontDeliveries(TypedDict):
    id: str
    state: str
    ready: bool
    shop: str
    items: int
    fee_minor: int
    share_minor: int
    cash_minor: int
    currency: str
    rider: str | None
    arrives_at: int | None
    reason: str | None
    made_at: int
    changed_at: int
class MotionLandUnits(TypedDict):
    id: str
    name: str
    kind: str
    given_out: bool
    service: str
    unsafe: bool
class MotionLandTrips(TypedDict):
    id: str
    unit: str
    start: int
    end: int
    distance_m: int
    duration_s: int
    stops: int
    gaps: int
class MotionSeaUnits(TypedDict):
    id: str
    name: str
    capacity: int | None
class MotionSeaVoyages(TypedDict):
    id: str
    vessel: str
    ref: str
    state: str
    leave: int
    deadline: int
    left: int | None
    ended: int | None
    calls: list[Any]
    late: bool
class MotionAirUnits(TypedDict):
    id: str
    name: str
    kind: str
    airframe_s: int
    landings: int
class MotionAirFlights(TypedDict):
    id: str
    aircraft: str
    ref: str
    leaves_from: str
    goes_to: str
    state: str
    leave: int
    deadline: int
    took_off: int | None
    landed: int | None
    late: bool
class TraceShipments(TypedDict):
    id: str
    ref: str
    pieces: int
    delivered: int
    step: str
    arrive: int | None
    early: int | None
    late: int | None
    problems_open: list[Any]
    asked: str | None
    why: str | None
class TraceProof(TypedDict):
    id: str
    hand_overs: list[Any]
    gaps: int
    sealed: bool
class GuardAssets(TypedDict):
    id: str
    name: str
    kind: str
    watched: bool
    stolen: bool
    stolen_since: int | None
class GuardRules(TypedDict):
    id: str
    moved_m: int | None
    from_minute: int | None
    to_minute: int | None
    has_zone: bool
class SentryAlerts(TypedDict):
    id: str
    alert: str
    level: str
    at: int
class SentryIncidents(TypedDict):
    id: str
    kind: str
    level: str
    opened: int
    taken: bool
    closed: int | None
    outcome: str | None
    alerts: int
class GateLanes(TypedDict):
    id: str
    site: str
    name: str
    way: str
    turns: bool
    on_foot: bool
    shut: bool
    urgent: bool
class GatePassages(TypedDict):
    id: str
    lane: str
    site: str
    way: str
    at: int
    how: str
    kind: str
    flags: list[Any]
    price_minor: int
    paid_minor: int
    currency: str
class GatePasses(TypedDict):
    id: str
    kind: str
    site: str
    starts: int
    until: int
    entries: int | None
    used: int
    state: str
    asked: str | None
    why: str | None
class CctvCameras(TypedDict):
    id: str
    site: str
    name: str
    place: str
    state: str
    since: int
    off: bool
class CctvAlarms(TypedDict):
    id: str
    site: str
    camera: str | None
    kind: str
    level: str
    at: int
    times: int
    seen: bool
    done: bool
    outcome: str | None
class CctvClips(TypedDict):
    id: str
    camera: str
    start: int
    end: int
    size: int
    sha256: str
class SchoolClasses(TypedDict):
    id: str
    name: str
    learners: int | None
    subjects: list[Any]
class SchoolTimetable(TypedDict):
    id: str
    group: str
    subject: str
    room: str
    weekday: int
    period: int
class SchoolAttendance(TypedDict):
    id: str
    group: str
    day: str
    part: int
    here: int | None
    away: int | None
class SchoolMarks(TypedDict):
    id: str
    group: str
    subject: str
    term: str
    title: str
    most: int
    marked: int | None
    mean_bp: int | None
class SchoolFees(TypedDict):
    id: str
    term: str
    total_minor: int
    owed_minor: int
    currency: str
    next_due: str | None
class PropertyProperties(TypedDict):
    id: str
    name: str
    kind: str
    country: str
    currency: str
    units: int
class PropertyUnits(TypedDict):
    id: str
    property: str
    name: str
    kind: str
    area: int
    closed: bool
    let_now: bool
class PropertyLeases(TypedDict):
    id: str
    unit: str
    kind: str
    first_day: str
    last_day: str | None
    rent_minor: int
    every: str
    state: str
    owed_minor: int
    currency: str
class GrowthCampaigns(TypedDict):
    id: str
    name: str
    state: str
    audience: str
    sent: int | None
    reached: int | None
    launched: int | None
    closed: int | None
class GrowthAudiences(TypedDict):
    id: str
    name: str
    kind: str
    people: int | None
class AcademyCourses(TypedDict):
    id: str
    title: str
    state: str
    version: int
    langs: list[Any]
    lessons: int
class AcademyLearners(TypedDict):
    id: str
    course: str
    learner: str
    started: str
    done: str | None
    lessons_done: int
    lessons_all: int
class AcademyResults(TypedDict):
    id: str
    course: str
    learner: str
    kind: str
    lesson: str | None
    mark_bp: int | None
    passed: bool
    day: str
    until: str | None
    certificate: str | None
class BookingsLayouts(TypedDict):
    id: str
    service: str
    name: str
    set_by: str | None
    version: int
    places: int
    layout: dict[str, Any]
class PosSales(TypedDict):
    id: str
    made_at: int
    currency: str
    total_minor: int
    tax_minor: int
    discount_minor: int
    returned_minor: int
    voided: bool
    lines: list[PosSalesLines]
class PosCatalog(TypedDict):
    id: str
    name: str
    unit: str
    price_minor: int
    currency: str
    barcode: str | None
    sku: str | None
    tracks_stock: bool
    archived: bool
    waiting: bool
    changed_at: int
class StockHolds(TypedDict):
    id: str
    product: str
    quantity_thousandths: int
    order: str
    state: str
    ends_at: int
class PosShifts(TypedDict):
    id: str
    currency: str
    opened_at: int | None
    closed_at: int | None
    float_minor: int | None
    counted_minor: int | None
    expected_minor: int | None
class PosOrders(TypedDict):
    id: str
    channel: str
    number: str
    state: str
    way: str
    paid: str
    total_minor: int
    currency: str
    reason: str | None
    answer_by: int | None
    sale: str | None
    made_at: int
    changed_at: int
    lines: list[PosOrdersLines]
class PaymentsPayments(TypedDict):
    id: str
    sale: str | None
    method: str
    amount_minor: int
    currency: str
    state: str
    made_at: int
    changed_at: int
class StockStock(TypedDict):
    id: str
    quantity_thousandths: int
    below_nothing: bool
    changed_at: int
class InvoicingInvoices(TypedDict):
    id: str
    number: str
    customer: str
    state: str
    currency: str
    net_minor: int
    tax_minor: int
    total_minor: int
    paid_minor: int
    credited_minor: int
    owed_minor: int
    issued_at: int
    due_at: int
class CrmContacts(TypedDict):
    id: str
    kind: str
    tags: list[Any]
    fields: dict[str, Any]
    made_at: int
class AccountingBooks(TypedDict):
    id: str
    kind: str
    lines: list[AccountingBooksLines]
class DocumentsFiles(TypedDict):
    id: str
    kind: str
    type: str
    record_kind: str
    record: str
    version: int
    size: int
    sha256: str
    on_hold: bool
class HrStaff(TypedDict):
    id: str
    kind: str
    role: str
    start_date: str
    branch: str | None
    department: str | None
    left: bool
class HrLeave(TypedDict):
    id: str
    staff: str
    kind: str
    half_days: int
    first_day: str
    last_day: str
    state: str
class JobsJobs(TypedDict):
    id: str
    title: str
    kind: str
    where: str
    country: str
    town: str
    pay_min_minor: int
    pay_max_minor: int
    currency: str
    per: str
    places: int
    places_left: int
    state: str
    last_day: str
    opened_day: str | None
    applied: int
class JobsApplications(TypedDict):
    id: str
    job: str
    stage: str
    ended: str | None
    reason: str | None
    way: str
    sent_day: str
    answer_by: str
    changed_day: str
class ProjectsProjects(TypedDict):
    id: str
    name: str
    method: str
class ProjectsTasks(TypedDict):
    id: str
    project: str
    title: str
    state: str
    priority: str
    due_day: int | None
    days: int
    waits_on: list[Any]
class CheckoutPaylinks(TypedDict):
    id: str
    kind: str
    currency: str
    total_minor: int | None
    paid_minor: int
    state: str
    made_at: int
    ends_at: int
    ref: str | None
class MapPlaces(TypedDict):
    id: str
    kind: str
    name: str
    latitude_udeg: int
    longitude_udeg: int
    landmark: str | None
    public: bool
    version: int
class MapAreas(TypedDict):
    id: str
    kind: str
    name: str
    points: list[MapAreasPoints]
    price_minor: int | None
    currency: str | None
    state: str
    version: int
class MapMaps(TypedDict):
    id: str
    place: str
    kind: str
    lang: str
    name: str
    from_day: str
class CheckCodes(TypedDict):
    id: str
    sha256: str
    issuer: str
    state: str
    made_at: int
class TracePasses(TypedDict):
    id: str
    goods: str
    state: str
    check: str
    why: list[Any]
    lines: int
    holder: str | None
    known: list[Any]
    record: dict[str, Any]
    changed_at: int
class SupportTickets(TypedDict):
    id: str
    state: str
    kind: str | None
    team: str
    channel: str
    lang: str
    customer: str | None
    urgent: bool
    with_person: bool
    asked_at: int
    promised_at: int
    answered_at: int | None
    solved_at: int | None
    in_time: bool | None
    passed: int
    stars: int | None
    messages: list[SupportTicketsMessages] | None
class SupportArticles(TypedDict):
    id: str
    title: dict[str, Any]
    text: dict[str, Any]
    live: bool
    helped: int
    did_not_help: int
class ChatConversations(TypedDict):
    id: str
    channel: str
    lang: str
    state: str
    priority: str
    tags: list[Any]
    queue: str
    customer: str
    with_person: bool
    unanswered: int
    opened_at: int
    last_at: int
    reply: str | None
    reply_due_at: int | None
    messages: list[ChatConversationsMessages] | None
class ChatQueues(TypedDict):
    id: str
    name: str
    waiting: int
    offered: int
    longest_minutes: int
    at_risk: int
    missed: int
class ChatStatuses(TypedDict):
    id: str
    status: str
    custom: str | None
    load: int
    capacity: int
class OpsApps(TypedDict):
    id: str
    name: str
    version: int
    tables: list[OpsAppsTables]
class OpsRecords(TypedDict):
    id: str
    app: str
    table: str
    number: int
    step: str | None
    version: int
    fields: dict[str, Any]
    made_at: int
    changed_at: int
class StorefrontListings(TypedDict):
    id: str
    name: str
    text: str | None
    category: str
    price_minor: int
    currency: str
    live: bool
    ways: list[Any]
    unit: str | None
    product: str | None
    barcode: str | None
    on_hand_thousandths: int | None
class StorefrontOrders(TypedDict):
    id: str
    code: str
    state: str
    way: str
    pay: str
    total_minor: int
    currency: str
    refund: str | None
    placed_at: int
    lines: list[StorefrontOrdersLines]
class StorefrontReturns(TypedDict):
    id: str
    order: str
    listing: str
    state: str
    who_pays: str | None
class StorefrontProblems(TypedDict):
    id: str
    order: str
    kind: str
    wants: str
    state: str
    listings: list[Any]
    answer_by: int | None
class StorefrontReviews(TypedDict):
    id: str
    listing: str
    stars: int
    text: str | None
    answer: str | None
class ProjectsTime(TypedDict):
    id: str
    project: str
    minutes: int
    billable: bool
    approved: bool
    billed: bool
class AttendanceHours(TypedDict):
    id: str
    from_day: str
    to_day: str
    minutes: int
class DocumentsDocuments(TypedDict):
    id: str
    what: str
    state: str
    document: str | None
    wanted: str | None
    due_day: str | None
    signers: int | None
    signed: int | None
class ExchangeRates(TypedDict):
    id: str
    from_currency: str
    to_currency: str
    rate_top: int
    rate_bottom: int
    at: int
class ExchangeRequests(TypedDict):
    id: str
    state: str
    amount_minor: int
    currency: str
    until: int
class ExchangeTransfers(TypedDict):
    id: str
    kind: str
    state: str
    amount_minor: int
    currency: str
    to_amount_minor: int
    to_currency: str
    part_minor: int
    practice: bool
class ExchangeRecipients(TypedDict):
    id: str
class AnalyticsExports(TypedDict):
    id: str
    every: str
    format: str
    next_days: list[Any]
class SurveyAnswers(TypedDict):
    id: str
    survey: str
    way: str
    at: int
    answers: list[SurveyAnswersAnswers]
class AttendancePeople(TypedDict):
    id: str
    place: str
    state: str
class AttendanceCheckins(TypedDict):
    id: str
    person: str
    place: str
    in_at: int
    out_at: int | None
    minutes: int | None
class AttendanceVisitors(TypedDict):
    id: str
    place: str
    in_at: int
class QueuePlaces(TypedDict):
    id: str
    sections: list[Any]
class DevicesDevices(TypedDict):
    id: str
    kind: str
    online: bool
    waiting_records: int
class DevicesConnections(TypedDict):
    id: str
    device: str
    screen: str
    state: str
class QueueWaits(TypedDict):
    id: str
    sections: list[QueueWaitsSections]
class QueueTickets(TypedDict):
    id: str
    number: str
    section: str
    state: str
    position: int | None
    about_minutes: int | None
    counter: str | None
class SurveySurveys(TypedDict):
    id: str
    kind: str
    state: str
class VotingVotes(TypedDict):
    id: str
    kind: str
    state: str
class CheckChecks(TypedDict):
    id: str
    service: str
    kind: str
    result: str
    reasons: list[Any]
class DeveloperPlans(TypedDict):
    id: str
    tier: str
    every: str
    normal_minor: int
    pay_minor: int
    currency: str
class DeveloperApps(TypedDict):
    id: str
    name: str
    on: bool
    permissions: list[Any]
    made_at: int
class RewardsPoints(TypedDict):
    id: str
    points: int
    level: int | None
    since: str
    vouchers: int
class EssentialsPurchases(TypedDict):
    id: str
    service: str
    country: str
    state: str
    amount_minor: int
    amount_currency: str
    total_minor: int
    currency: str
    made_at: int
    delivered_at: int | None
class BetShops(TypedDict):
    id: str
    state: str
    most_minor: int
    currency: str
class BetBets(TypedDict):
    id: str
    operator: str
    kind: str
    selections: int
    stake_minor: int
    currency: str
    state: str
    reason: str | None
    ticket_end: str | None
    possible_win_minor: int | None
    paid_minor: int | None
    offline: bool
    made_at: int
class BetTickets(TypedDict):
    id: str
    ticket_end: str
    answer: str
    day: str
class BetPayouts(TypedDict):
    id: str
    ticket_end: str
    paid_minor: int
    currency: str
    paid_from: str
    day: str
class BetReferrals(TypedDict):
    id: str
    operator: str
    ticket_end: str
    way: str
    state: str
    payable_minor: int
    currency: str
class BetSettlements(TypedDict):
    id: str
    operator: str
    last_day: str
    stakes_minor: int
    payouts_minor: int
    commission_minor: int
    net_minor: int
    currency: str
    agrees: bool
class RecoveryRetries(TypedDict):
    id: str
    ref: str
    kind: str
    amount_minor: int
    currency: str
    state: str
    reason: str
    tries: int
    next_at: int | None
    opened_at: int
class StockTransfers(TypedDict):
    id: str
    leaves_from: str
    goes_to: str
    day: str | None
    items: int
    state: str
    asked: str | None
    why: str | None
class CrmTasks(TypedDict):
    id: str
    deal: str
    due: str
    state: str
    asked: str | None
    why: str | None
class PropertyRepairs(TypedDict):
    id: str
    place: str
    state: str
    asked: str | None
    why: str | None
class BookingsAvailability(TypedDict):
    id: str
    name: str
    kind: str
    way: str
    minutes: int | None
    price_minor: int
    currency: str
    place: str
    times: list[Any] | None
class GatePassesNew(TypedDict):
    kind: Literal["visitor", "delivery", "taxi", "day"]
    site: str
    label: str
    starts: int
    until: int
    entries: NotRequired[int | None]
class TraceShipmentsNew(TypedDict):
    ref: str
    weights_g: list[Any]
    legs: list[TraceShipmentsLegsNew]
    promised: NotRequired[int | None]
class StockTransfersNew(TypedDict):
    leaves_from: str
    goes_to: str
    lines: list[StockTransfersLinesNew]
class CrmTasksNew(TypedDict):
    deal: str
    owner: str
    due: str
    text: str
class PropertyRepairsNew(TypedDict):
    place: str
    unit: NotRequired[str | None]
    kind: Literal["gas", "fire", "flood", "no_power", "no_water", "locked_out", "heating", "plumbing", "electric", "appliance", "door_window", "pest", "shared_area", "other"]
    what: str
class AcademyCoursesNew(TypedDict):
    title: str
    lang: str
    lessons: list[AcademyCoursesLessonsNew]
class InvoicingInvoicesNew(TypedDict):
    customer: str
    lines: list[InvoicingInvoicesLinesNew]
    due_days: NotRequired[int | None]
    taxes: NotRequired[list[InvoicingInvoicesTaxesNew] | None]
class InvoicingCreditNotesNew(TypedDict):
    invoice: str
    amount_minor: int
    reason: str
class CrmContactsNew(TypedDict):
    kind: Literal["citizen_case", "client", "contact", "customer", "donor", "guardian", "lead", "member", "partner", "payee", "pledge", "student", "supplier"]
    name: NotRequired[str | None]
    email: NotRequired[str | None]
    phone: NotRequired[str | None]
    tags: NotRequired[list[Any] | None]
    fields: NotRequired[dict[str, Any] | None]
class AccountingJournalNew(TypedDict):
    lines: list[AccountingJournalLinesNew]
    date: NotRequired[str | None]
class DocumentsFilesNew(TypedDict):
    record_kind: Literal["customer", "invoice", "bill", "expense", "staff", "project", "property", "school", "deal", "other"]
    record: str
    kind: Literal["bill", "receipt", "statement", "contract", "minutes", "certificate", "other"]
    data: str
class HrLeaveNew(TypedDict):
    staff: str
    kind: Literal["annual", "sick", "parental", "study", "unpaid", "public_holiday", "compassionate", "time_off_in_lieu"]
    half_days: int
    first_day: str
    last_day: str
class JobsJobsNew(TypedDict):
    title: str
    words: str
    kind: Literal["full_time", "part_time", "contract", "temporary", "seasonal", "shift", "day", "internship", "apprenticeship", "graduate", "volunteer", "household", "trade", "farm", "public", "executive"]
    where: Literal["on_site", "hybrid", "remote"]
    country: NotRequired[str | None]
    town: NotRequired[str | None]
    pay_min_minor: NotRequired[int | None]
    pay_max_minor: NotRequired[int | None]
    currency: NotRequired[str | None]
    per: Literal["hour", "day", "week", "month", "year", "piece", "none"]
    must: NotRequired[list[Any] | None]
    nice: NotRequired[list[Any] | None]
    languages: NotRequired[list[Any] | None]
    criteria: NotRequired[list[Any] | None]
    hours_week: NotRequired[int | None]
    start_day: NotRequired[str | None]
    hide_names: NotRequired[bool | None]
    places: NotRequired[int | None]
    last_day: str
    free_for_people: bool
class JobsOffersNew(TypedDict):
    application: str
    amount_minor: int
    start_day: str
    open_days: NotRequired[int | None]
class ProjectsProjectsNew(TypedDict):
    name: str
    method: NotRequired[Literal["list", "board", "agile", "phased", "construction", "grant"] | None]
class ProjectsTasksNew(TypedDict):
    project: str
    title: str
    priority: NotRequired[Literal["low", "normal", "high", "urgent"] | None]
    due_day: NotRequired[int | None]
    days: NotRequired[int | None]
class CheckoutPaylinksNew(TypedDict):
    kind: Literal["pay_link", "donation"]
    amount_minor: NotRequired[int | None]
    days: NotRequired[int | None]
    ref: NotRequired[str | None]
class MapPlacesNew(TypedDict):
    kind: Literal["home", "work", "shop", "branch", "gate", "warehouse", "clinic", "hospital", "pharmacy", "police", "fire", "safe_place", "repair", "fuel", "charger", "school", "market", "landmark", "site", "customer", "other"]
    name: str
    latitude_udeg: int
    longitude_udeg: int
    landmark: NotRequired[str | None]
    public: NotRequired[bool | None]
class MapAreasNew(TypedDict):
    kind: Literal["delivery", "sales", "field", "site", "no_go"]
    name: str
    points: list[MapAreasPointsNew]
    price_minor: NotRequired[int | None]
    currency: NotRequired[str | None]
class CheckCodesNew(TypedDict):
    sha256: str
class TracePassesNew(TypedDict):
    pieces: NotRequired[int | None]
    weight_g: NotRequired[int | None]
    cold_low_tenths: NotRequired[int | None]
    cold_high_tenths: NotRequired[int | None]
    record: NotRequired[dict[str, Any] | None]
class SupportTicketsNew(TypedDict):
    customer: str
    text: str
    lang: NotRequired[str | None]
    kind: NotRequired[str | None]
    ref: NotRequired[str | None]
class SupportArticlesNew(TypedDict):
    title: dict[str, Any]
    text: dict[str, Any]
    live: NotRequired[bool | None]
class ChatConversationsNew(TypedDict):
    channel: Literal["chat", "email", "portal", "phone", "text", "in_app"]
    customer: str
    text: str
    lang: NotRequired[str | None]
    subject: NotRequired[str | None]
    priority: NotRequired[Literal["low", "normal", "high", "urgent"] | None]
    ref: NotRequired[str | None]
class ChatMessagesNew(TypedDict):
    conversation: str
    text: str
    kind: NotRequired[Literal["public", "note"] | None]
class ChatStatusesNew(TypedDict):
    person: str
    status: Literal["online", "away", "offline"]
    custom: NotRequired[str | None]
class ChatNoticesNew(TypedDict):
    person: str
    kind: Literal["approval_waiting", "device_health", "task_assigned"]
    about: str
class OpsRecordsNew(TypedDict):
    app: str
    table: str
    fields: dict[str, Any]
class StorefrontListingsNew(TypedDict):
    name: str
    category: Literal["restaurants", "bakery_and_sweets", "drinks", "fresh_food", "pantry", "household_supplies", "fashion", "electronics", "home_and_garden", "beauty_and_care", "baby_and_kids", "sports_and_outdoors", "books_and_stationery", "tools_and_building", "farm_and_garden_supplies", "vehicles_and_parts", "art_and_crafts", "pets", "home_services", "repairs", "beauty_services", "lessons", "professional_services", "events", "ebooks_and_guides", "music_and_sound", "software_and_templates", "courses"]
    price_minor: int
    text: NotRequired[str | None]
    ways: NotRequired[list[Any] | None]
    unit: NotRequired[str | None]
    product: NotRequired[str | None]
    barcode: NotRequired[str | None]
    on_hand_thousandths: NotRequired[int | None]
class HrStaffNew(TypedDict):
    kind: Literal["permanent", "part_time", "casual", "seasonal", "intern", "volunteer", "contractor", "household_staff"]
    start_day: str
    name: str
    role: NotRequired[str | None]
    branch: NotRequired[str | None]
    department: NotRequired[str | None]
class DocumentsDocumentsNew(TypedDict):
    wanted: Literal["bill", "receipt", "statement", "contract", "minutes", "certificate", "other"]
    due_day: str
    record_kind: NotRequired[Literal["customer", "invoice", "bill", "expense", "staff", "project", "property", "school", "deal", "other"] | None]
    record: NotRequired[str | None]
class PosCatalogNew(TypedDict):
    name: str
    price_minor: int
    unit: NotRequired[Literal["piece", "kg", "g", "litre", "ml", "pack", "box", "other"] | None]
    barcode: NotRequired[str | None]
    sku: NotRequired[str | None]
    tracks_stock: NotRequired[bool | None]
class PosOrdersNew(TypedDict):
    channel: str
    number: str
    way: Literal["pickup", "delivery"]
    paid: Literal["elsewhere", "cash"]
    lines: list[PosOrdersLinesNew]
class TranslationTextsNew(TypedDict):
    to: str
    source: NotRequired[str | None]
    texts: list[Any]
class AssistantAssistNew(TypedDict):
    question: Literal["week", "owed", "due_soon"]
class AssistantDraftsNew(TypedDict):
    invoice: str
    instalments: NotRequired[int | None]
class SurveySurveysNew(TypedDict):
    contact: str
class StockHoldsNew(TypedDict):
    product: str
    quantity_thousandths: int
    order: str
class QueueTicketsNew(TypedDict):
    place: str
    section: str
    contact: str
    language: NotRequired[str | None]
class DevicesConnectionsNew(TypedDict):
    device: str
    screen: Literal["pos.terminal", "pos.counter_tablet", "pos.merchant_phone", "pos.kitchen_screen", "pos.rider_phone", "pos.customer_display", "bet.counter", "pos.order_board", "stock.scanner", "stock.receiving_station", "rewards.till", "rewards.stand", "pay.till", "pay.qr_stand", "essential.agent_counter", "attend.door", "attend.reception", "attend.visitor_kiosk", "queue.kiosk", "queue.reception", "queue.counter", "queue.counter_screen", "queue.board", "survey.rating_stand", "survey.kiosk", "survey.interviewer", "booking.front_desk", "booking.check_in_kiosk", "booking.ticket_checker", "booking.arrivals_board", "motion.driver_phone", "guard.patrol_phone", "guard.gate_post", "guard.monitoring_wall", "hr.people", "project.site_phone", "files.documents", "files.signing_tablet", "motion.map", "motion.tracker_phone", "motion.dispatch_desk", "motion.bridge", "motion.crew_phone", "motion.shore_office", "motion.cockpit", "motion.flight_ops", "motion.drone_pilot", "motion.hangar", "sentry.control_room", "trace.rider", "gate.lane_booth", "gate.guard", "gate.kiosk", "gate.sign", "gate.operator_desk", "school.staff_phone", "property.care_phone", "check.desk", "check.scanner", "check.inspector", "check.kiosk", "check.board", "gate.control_room", "cctv.control_room", "cctv.monitoring_desk", "cctv.recorder", "cctv.wall", "cctv.viewer", "cctv.guard", "cctv.camera"]
class VotingVotesNew(TypedDict):
    kind: Literal["election_one_seat", "election_many_seats", "party_list", "slate", "primary", "run_off", "by_election", "staged", "multi_ballot", "yes_no", "motion", "amendment", "resolution", "bylaw", "referendum", "confidence", "recall", "written_resolution", "consent", "consensus_round", "text_amendments", "meeting", "roll_call", "delegated", "double_majority", "reserved_seats", "nomination", "consultation", "budget", "petition", "initiative", "deliberation", "lots", "poll", "contest", "recurring", "conflict_of_interest"]
    method: Literal["plurality", "two_round", "approval", "yes_no", "cumulative", "score", "weighted", "quadratic", "star", "majority_judgment", "irv", "stv", "borda", "bucklin", "ranked_pairs", "schulze", "dhondt", "sainte_lague", "modified_sainte_lague", "largest_remainder_hare", "largest_remainder_droop", "largest_remainder_imperiali"]
    choices: list[Any]
class RewardsPointsNew(TypedDict):
    member: str
    sale: str
    total_minor: int
class CheckChecksNew(TypedDict):
    country: str
    flow: NotRequired[str | None]
    person: NotRequired[str | None]
    purpose: NotRequired[str | None]
    question: NotRequired[Literal["adult", "lives", "work", "qualified", "person"] | None]
class ExchangeQuotesNew(TypedDict):
    from_currency: str
    to_currency: str
    amount_minor: int
class ExchangeRequestsNew(TypedDict):
    amount_minor: int
    currency: str
    days: int
class BookingsBookingsNew(TypedDict):
    service: str
    start: int
    guests: int
    customer: str
class StockReordersNew(TypedDict):
    at_or_below_thousandths: int
    up_to_thousandths: int
class CheckHelpersNew(TypedDict):
    shown: str
    nonce: str
    to: str
    act: Literal["ask", "book", "order", "change", "cancel", "receive"]
    minor: NotRequired[int | None]
    currency: NotRequired[str | None]
class BookingsBookingsChange(TypedDict):
    state: str
class ExchangeRequestsChange(TypedDict):
    state: str
class StorefrontDeliveriesChange(TypedDict):
    to: str
    rider: NotRequired[str | None]
    arrives_at: NotRequired[int | None]
    reason: NotRequired[str | None]
    code: NotRequired[str | None]
class DevicesConnectionsChange(TypedDict):
    state: str
class CrmContactsChange(TypedDict):
    fields: dict[str, Any]
class ProjectsTasksChange(TypedDict):
    state: str
class CheckoutPaylinksChange(TypedDict):
    state: str
class MapPlacesChange(TypedDict):
    version: int
    kind: NotRequired[str | None]
    name: NotRequired[str | None]
    latitude_udeg: NotRequired[int | None]
    longitude_udeg: NotRequired[int | None]
    landmark: NotRequired[str | None]
    public: NotRequired[bool | None]
class MapAreasChange(TypedDict):
    name: NotRequired[str | None]
    points: NotRequired[list[MapAreasPointsNew] | None]
    price_minor: NotRequired[int | None]
    currency: NotRequired[str | None]
    state: NotRequired[str | None]
class CheckCodesChange(TypedDict):
    state: str
class TracePassesChange(TypedDict):
    step: NotRequired[str | None]
    at: NotRequired[str | None]
    country: NotRequired[str | None]
    place: NotRequired[str | None]
    to: NotRequired[str | None]
    epcis: NotRequired[dict[str, Any] | None]
class ProjectsProjectsChange(TypedDict):
    calendar: str
class SupportTicketsChange(TypedDict):
    text: NotRequired[str | None]
    note: NotRequired[str | None]
    ref: NotRequired[str | None]
class SupportArticlesChange(TypedDict):
    title: NotRequired[dict[str, Any] | None]
    text: NotRequired[dict[str, Any] | None]
    live: NotRequired[bool | None]
class ChatConversationsChange(TypedDict):
    state: NotRequired[str | None]
    tags: NotRequired[list[Any] | None]
    group: NotRequired[str | None]
    note: NotRequired[str | None]
class OpsRecordsChange(TypedDict):
    version: int
    fields: NotRequired[dict[str, Any] | None]
    step: NotRequired[str | None]
class StorefrontListingsChange(TypedDict):
    name: NotRequired[str | None]
    category: NotRequired[str | None]
    price_minor: NotRequired[int | None]
    text: NotRequired[str | None]
    ways: NotRequired[list[Any] | None]
    unit: NotRequired[str | None]
    product: NotRequired[str | None]
    barcode: NotRequired[str | None]
    on_hand_thousandths: NotRequired[int | None]
    live: NotRequired[bool | None]
class PosCatalogChange(TypedDict):
    name: NotRequired[str | None]
    price_minor: NotRequired[int | None]
    unit: NotRequired[str | None]
    barcode: NotRequired[str | None]
    sku: NotRequired[str | None]
    tracks_stock: NotRequired[bool | None]
class PosOrdersChange(TypedDict):
    state: str
class StockHoldsChange(TypedDict):
    state: str
class DocumentsDocumentsChange(TypedDict):
    state: str
class RewardsPointsChange(TypedDict):
    sale: str
    voucher: NotRequired[str | None]
    returned_minor: NotRequired[int | None]

G = TypeVar("G")
class Page(TypedDict, Generic[G]):
    records: list[G]
    next: str | None

class _PosCatalog:
    def list(self, **query: Any) -> Page[PosCatalog]: ...
    def each(self, **query: Any) -> Iterator[PosCatalog]: ...
    def get(self, id: str, **query: Any) -> PosCatalog: ...
    def make(self, fields: PosCatalogNew, repeat_key: str | None = None) -> PosCatalog: ...
    def change(self, id: str, fields: PosCatalogChange, repeat_key: str | None = None) -> PosCatalog: ...
class _PosOrders:
    def list(self, **query: Any) -> Page[PosOrders]: ...
    def each(self, **query: Any) -> Iterator[PosOrders]: ...
    def get(self, id: str, **query: Any) -> PosOrders: ...
    def make(self, fields: PosOrdersNew, repeat_key: str | None = None) -> PosOrders: ...
    def change(self, id: str, fields: PosOrdersChange, repeat_key: str | None = None) -> PosOrders: ...
class _PosSales:
    def list(self, **query: Any) -> Page[PosSales]: ...
    def each(self, **query: Any) -> Iterator[PosSales]: ...
    def get(self, id: str, **query: Any) -> PosSales: ...
class _PosShifts:
    def list(self, **query: Any) -> Page[PosShifts]: ...
    def each(self, **query: Any) -> Iterator[PosShifts]: ...
    def get(self, id: str, **query: Any) -> PosShifts: ...
class _Pos:
    catalog: _PosCatalog
    orders: _PosOrders
    sales: _PosSales
    shifts: _PosShifts
class _AccountingBooks:
    def list(self, **query: Any) -> Page[AccountingBooks]: ...
    def each(self, **query: Any) -> Iterator[AccountingBooks]: ...
    def get(self, id: str, **query: Any) -> AccountingBooks: ...
class _AccountingJournal:
    def make(self, fields: AccountingJournalNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _AccountingReports:
    def read(self, **query: Any) -> dict[str, Any]: ...
class _Accounting:
    books: _AccountingBooks
    journal: _AccountingJournal
    reports: _AccountingReports
class _InvoicingInvoices:
    def list(self, **query: Any) -> Page[InvoicingInvoices]: ...
    def each(self, **query: Any) -> Iterator[InvoicingInvoices]: ...
    def get(self, id: str, **query: Any) -> InvoicingInvoices: ...
    def make(self, fields: InvoicingInvoicesNew, repeat_key: str | None = None) -> InvoicingInvoices: ...
class _InvoicingCreditNotes:
    def make(self, fields: InvoicingCreditNotesNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Invoicing:
    invoices: _InvoicingInvoices
    credit_notes: _InvoicingCreditNotes
class _CrmContacts:
    def list(self, **query: Any) -> Page[CrmContacts]: ...
    def each(self, **query: Any) -> Iterator[CrmContacts]: ...
    def get(self, id: str, **query: Any) -> CrmContacts: ...
    def make(self, fields: CrmContactsNew, repeat_key: str | None = None) -> CrmContacts: ...
    def change(self, id: str, fields: CrmContactsChange, repeat_key: str | None = None) -> CrmContacts: ...
class _CrmPartnersRegistrations:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _CrmPartnersUpdates:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _CrmTasks:
    def list(self, **query: Any) -> Page[CrmTasks]: ...
    def each(self, **query: Any) -> Iterator[CrmTasks]: ...
    def get(self, id: str, **query: Any) -> CrmTasks: ...
    def make(self, fields: CrmTasksNew, repeat_key: str | None = None) -> CrmTasks: ...
class _Crm:
    contacts: _CrmContacts
    partners_registrations: _CrmPartnersRegistrations
    partners_updates: _CrmPartnersUpdates
    tasks: _CrmTasks
class _StockStock:
    def list(self, **query: Any) -> Page[StockStock]: ...
    def each(self, **query: Any) -> Iterator[StockStock]: ...
    def get(self, id: str, **query: Any) -> StockStock: ...
class _StockHolds:
    def list(self, **query: Any) -> Page[StockHolds]: ...
    def each(self, **query: Any) -> Iterator[StockHolds]: ...
    def get(self, id: str, **query: Any) -> StockHolds: ...
    def make(self, fields: StockHoldsNew, repeat_key: str | None = None) -> StockHolds: ...
    def change(self, id: str, fields: StockHoldsChange, repeat_key: str | None = None) -> StockHolds: ...
class _StockTransfers:
    def list(self, **query: Any) -> Page[StockTransfers]: ...
    def each(self, **query: Any) -> Iterator[StockTransfers]: ...
    def get(self, id: str, **query: Any) -> StockTransfers: ...
    def make(self, fields: StockTransfersNew, repeat_key: str | None = None) -> StockTransfers: ...
class _StockReorders:
    def make(self, fields: StockReordersNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Stock:
    stock: _StockStock
    holds: _StockHolds
    transfers: _StockTransfers
    reorders: _StockReorders
class _RewardsPoints:
    def list(self, **query: Any) -> Page[RewardsPoints]: ...
    def each(self, **query: Any) -> Iterator[RewardsPoints]: ...
    def get(self, id: str, **query: Any) -> RewardsPoints: ...
    def make(self, fields: RewardsPointsNew, repeat_key: str | None = None) -> RewardsPoints: ...
    def change(self, id: str, fields: RewardsPointsChange, repeat_key: str | None = None) -> RewardsPoints: ...
class _Rewards:
    points: _RewardsPoints
class _AnalyticsReports:
    def read(self, **query: Any) -> dict[str, Any]: ...
class _AnalyticsExports:
    def list(self, **query: Any) -> Page[AnalyticsExports]: ...
    def each(self, **query: Any) -> Iterator[AnalyticsExports]: ...
    def get(self, id: str, **query: Any) -> AnalyticsExports: ...
class _Analytics:
    reports: _AnalyticsReports
    exports: _AnalyticsExports
class _GrowthCampaigns:
    def list(self, **query: Any) -> Page[GrowthCampaigns]: ...
    def each(self, **query: Any) -> Iterator[GrowthCampaigns]: ...
    def get(self, id: str, **query: Any) -> GrowthCampaigns: ...
class _GrowthAudiences:
    def list(self, **query: Any) -> Page[GrowthAudiences]: ...
    def each(self, **query: Any) -> Iterator[GrowthAudiences]: ...
    def get(self, id: str, **query: Any) -> GrowthAudiences: ...
class _Growth:
    campaigns: _GrowthCampaigns
    audiences: _GrowthAudiences
class _ChatConversations:
    def list(self, **query: Any) -> Page[ChatConversations]: ...
    def each(self, **query: Any) -> Iterator[ChatConversations]: ...
    def get(self, id: str, **query: Any) -> ChatConversations: ...
    def make(self, fields: ChatConversationsNew, repeat_key: str | None = None) -> ChatConversations: ...
    def change(self, id: str, fields: ChatConversationsChange, repeat_key: str | None = None) -> ChatConversations: ...
class _ChatMessages:
    def make(self, fields: ChatMessagesNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _ChatQueues:
    def list(self, **query: Any) -> Page[ChatQueues]: ...
    def each(self, **query: Any) -> Iterator[ChatQueues]: ...
    def get(self, id: str, **query: Any) -> ChatQueues: ...
class _ChatStatuses:
    def list(self, **query: Any) -> Page[ChatStatuses]: ...
    def each(self, **query: Any) -> Iterator[ChatStatuses]: ...
    def get(self, id: str, **query: Any) -> ChatStatuses: ...
    def make(self, fields: ChatStatusesNew, repeat_key: str | None = None) -> ChatStatuses: ...
class _ChatNotices:
    def make(self, fields: ChatNoticesNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Chat:
    conversations: _ChatConversations
    messages: _ChatMessages
    queues: _ChatQueues
    statuses: _ChatStatuses
    notices: _ChatNotices
class _SupportTickets:
    def list(self, **query: Any) -> Page[SupportTickets]: ...
    def each(self, **query: Any) -> Iterator[SupportTickets]: ...
    def get(self, id: str, **query: Any) -> SupportTickets: ...
    def make(self, fields: SupportTicketsNew, repeat_key: str | None = None) -> SupportTickets: ...
    def change(self, id: str, fields: SupportTicketsChange, repeat_key: str | None = None) -> SupportTickets: ...
class _SupportArticles:
    def list(self, **query: Any) -> Page[SupportArticles]: ...
    def each(self, **query: Any) -> Iterator[SupportArticles]: ...
    def get(self, id: str, **query: Any) -> SupportArticles: ...
    def make(self, fields: SupportArticlesNew, repeat_key: str | None = None) -> SupportArticles: ...
    def change(self, id: str, fields: SupportArticlesChange, repeat_key: str | None = None) -> SupportArticles: ...
class _Support:
    tickets: _SupportTickets
    articles: _SupportArticles
class _PaymentsPayments:
    def list(self, **query: Any) -> Page[PaymentsPayments]: ...
    def each(self, **query: Any) -> Iterator[PaymentsPayments]: ...
    def get(self, id: str, **query: Any) -> PaymentsPayments: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> PaymentsPayments: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> PaymentsPayments: ...
class _PaymentsRefunds:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _Payments:
    payments: _PaymentsPayments
    refunds: _PaymentsRefunds
class _RecoveryRetries:
    def list(self, **query: Any) -> Page[RecoveryRetries]: ...
    def each(self, **query: Any) -> Iterator[RecoveryRetries]: ...
    def get(self, id: str, **query: Any) -> RecoveryRetries: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> RecoveryRetries: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> RecoveryRetries: ...
class _Recovery:
    retries: _RecoveryRetries
class _CheckoutPaylinks:
    def list(self, **query: Any) -> Page[CheckoutPaylinks]: ...
    def each(self, **query: Any) -> Iterator[CheckoutPaylinks]: ...
    def get(self, id: str, **query: Any) -> CheckoutPaylinks: ...
    def make(self, fields: CheckoutPaylinksNew, repeat_key: str | None = None) -> CheckoutPaylinks: ...
    def change(self, id: str, fields: CheckoutPaylinksChange, repeat_key: str | None = None) -> CheckoutPaylinks: ...
class _Checkout:
    paylinks: _CheckoutPaylinks
class _AssistantAssist:
    def make(self, fields: AssistantAssistNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _AssistantDrafts:
    def make(self, fields: AssistantDraftsNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Assistant:
    assist: _AssistantAssist
    drafts: _AssistantDrafts
class _CardsCards:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _CardsLimits:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _CardsStatements:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _Cards:
    cards: _CardsCards
    limits: _CardsLimits
    statements: _CardsStatements
class _DeveloperApps:
    def list(self, **query: Any) -> Page[DeveloperApps]: ...
    def each(self, **query: Any) -> Iterator[DeveloperApps]: ...
    def get(self, id: str, **query: Any) -> DeveloperApps: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> DeveloperApps: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> DeveloperApps: ...
class _DeveloperPlans:
    def list(self, **query: Any) -> Page[DeveloperPlans]: ...
    def each(self, **query: Any) -> Iterator[DeveloperPlans]: ...
    def get(self, id: str, **query: Any) -> DeveloperPlans: ...
class _Developer:
    apps: _DeveloperApps
    plans: _DeveloperPlans
class _BookingsAvailability:
    def list(self, **query: Any) -> Page[BookingsAvailability]: ...
    def each(self, **query: Any) -> Iterator[BookingsAvailability]: ...
    def get(self, id: str, **query: Any) -> BookingsAvailability: ...
class _BookingsBookings:
    def make(self, fields: BookingsBookingsNew, repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: BookingsBookingsChange, repeat_key: str | None = None) -> dict[str, Any]: ...
class _BookingsLayouts:
    def list(self, **query: Any) -> Page[BookingsLayouts]: ...
    def each(self, **query: Any) -> Iterator[BookingsLayouts]: ...
    def get(self, id: str, **query: Any) -> BookingsLayouts: ...
class _Bookings:
    availability: _BookingsAvailability
    bookings: _BookingsBookings
    layouts: _BookingsLayouts
class _EssentialsPurchases:
    def list(self, **query: Any) -> Page[EssentialsPurchases]: ...
    def each(self, **query: Any) -> Iterator[EssentialsPurchases]: ...
    def get(self, id: str, **query: Any) -> EssentialsPurchases: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> EssentialsPurchases: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> EssentialsPurchases: ...
class _Essentials:
    purchases: _EssentialsPurchases
class _MotionLandUnits:
    def list(self, **query: Any) -> Page[MotionLandUnits]: ...
    def each(self, **query: Any) -> Iterator[MotionLandUnits]: ...
    def get(self, id: str, **query: Any) -> MotionLandUnits: ...
class _MotionLandTrips:
    def list(self, **query: Any) -> Page[MotionLandTrips]: ...
    def each(self, **query: Any) -> Iterator[MotionLandTrips]: ...
    def get(self, id: str, **query: Any) -> MotionLandTrips: ...
class _MotionLandPlaces:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionLandRoutes:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionLandMaps:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionLand:
    units: _MotionLandUnits
    trips: _MotionLandTrips
    places: _MotionLandPlaces
    routes: _MotionLandRoutes
    maps: _MotionLandMaps
class _MotionSeaUnits:
    def list(self, **query: Any) -> Page[MotionSeaUnits]: ...
    def each(self, **query: Any) -> Iterator[MotionSeaUnits]: ...
    def get(self, id: str, **query: Any) -> MotionSeaUnits: ...
class _MotionSeaVoyages:
    def list(self, **query: Any) -> Page[MotionSeaVoyages]: ...
    def each(self, **query: Any) -> Iterator[MotionSeaVoyages]: ...
    def get(self, id: str, **query: Any) -> MotionSeaVoyages: ...
class _MotionSeaPlaces:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionSeaMaps:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionSea:
    units: _MotionSeaUnits
    voyages: _MotionSeaVoyages
    places: _MotionSeaPlaces
    maps: _MotionSeaMaps
class _MotionAirUnits:
    def list(self, **query: Any) -> Page[MotionAirUnits]: ...
    def each(self, **query: Any) -> Iterator[MotionAirUnits]: ...
    def get(self, id: str, **query: Any) -> MotionAirUnits: ...
class _MotionAirFlights:
    def list(self, **query: Any) -> Page[MotionAirFlights]: ...
    def each(self, **query: Any) -> Iterator[MotionAirFlights]: ...
    def get(self, id: str, **query: Any) -> MotionAirFlights: ...
class _MotionAirPlaces:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionAirMaps:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MotionAir:
    units: _MotionAirUnits
    flights: _MotionAirFlights
    places: _MotionAirPlaces
    maps: _MotionAirMaps
class _MapMaps:
    def list(self, **query: Any) -> Page[MapMaps]: ...
    def each(self, **query: Any) -> Iterator[MapMaps]: ...
    def get(self, id: str, **query: Any) -> MapMaps: ...
class _MapPlaces:
    def list(self, **query: Any) -> Page[MapPlaces]: ...
    def each(self, **query: Any) -> Iterator[MapPlaces]: ...
    def get(self, id: str, **query: Any) -> MapPlaces: ...
    def make(self, fields: MapPlacesNew, repeat_key: str | None = None) -> MapPlaces: ...
    def change(self, id: str, fields: MapPlacesChange, repeat_key: str | None = None) -> MapPlaces: ...
class _MapAreas:
    def list(self, **query: Any) -> Page[MapAreas]: ...
    def each(self, **query: Any) -> Iterator[MapAreas]: ...
    def get(self, id: str, **query: Any) -> MapAreas: ...
    def make(self, fields: MapAreasNew, repeat_key: str | None = None) -> MapAreas: ...
    def change(self, id: str, fields: MapAreasChange, repeat_key: str | None = None) -> MapAreas: ...
class _Map:
    maps: _MapMaps
    places: _MapPlaces
    areas: _MapAreas
class _TraceShipments:
    def list(self, **query: Any) -> Page[TraceShipments]: ...
    def each(self, **query: Any) -> Iterator[TraceShipments]: ...
    def get(self, id: str, **query: Any) -> TraceShipments: ...
    def make(self, fields: TraceShipmentsNew, repeat_key: str | None = None) -> TraceShipments: ...
class _TraceProof:
    def list(self, **query: Any) -> Page[TraceProof]: ...
    def each(self, **query: Any) -> Iterator[TraceProof]: ...
    def get(self, id: str, **query: Any) -> TraceProof: ...
class _TracePasses:
    def list(self, **query: Any) -> Page[TracePasses]: ...
    def each(self, **query: Any) -> Iterator[TracePasses]: ...
    def get(self, id: str, **query: Any) -> TracePasses: ...
    def make(self, fields: TracePassesNew, repeat_key: str | None = None) -> TracePasses: ...
    def change(self, id: str, fields: TracePassesChange, repeat_key: str | None = None) -> TracePasses: ...
class _Trace:
    shipments: _TraceShipments
    proof: _TraceProof
    passes: _TracePasses
class _GuardAssets:
    def list(self, **query: Any) -> Page[GuardAssets]: ...
    def each(self, **query: Any) -> Iterator[GuardAssets]: ...
    def get(self, id: str, **query: Any) -> GuardAssets: ...
class _GuardRules:
    def list(self, **query: Any) -> Page[GuardRules]: ...
    def each(self, **query: Any) -> Iterator[GuardRules]: ...
    def get(self, id: str, **query: Any) -> GuardRules: ...
class _Guard:
    assets: _GuardAssets
    rules: _GuardRules
class _SentryAlerts:
    def list(self, **query: Any) -> Page[SentryAlerts]: ...
    def each(self, **query: Any) -> Iterator[SentryAlerts]: ...
    def get(self, id: str, **query: Any) -> SentryAlerts: ...
class _SentryIncidents:
    def list(self, **query: Any) -> Page[SentryIncidents]: ...
    def each(self, **query: Any) -> Iterator[SentryIncidents]: ...
    def get(self, id: str, **query: Any) -> SentryIncidents: ...
class _Sentry:
    alerts: _SentryAlerts
    incidents: _SentryIncidents
class _CctvCameras:
    def list(self, **query: Any) -> Page[CctvCameras]: ...
    def each(self, **query: Any) -> Iterator[CctvCameras]: ...
    def get(self, id: str, **query: Any) -> CctvCameras: ...
class _CctvClips:
    def list(self, **query: Any) -> Page[CctvClips]: ...
    def each(self, **query: Any) -> Iterator[CctvClips]: ...
    def get(self, id: str, **query: Any) -> CctvClips: ...
class _CctvAlarms:
    def list(self, **query: Any) -> Page[CctvAlarms]: ...
    def each(self, **query: Any) -> Iterator[CctvAlarms]: ...
    def get(self, id: str, **query: Any) -> CctvAlarms: ...
class _Cctv:
    cameras: _CctvCameras
    clips: _CctvClips
    alarms: _CctvAlarms
class _GateLanes:
    def list(self, **query: Any) -> Page[GateLanes]: ...
    def each(self, **query: Any) -> Iterator[GateLanes]: ...
    def get(self, id: str, **query: Any) -> GateLanes: ...
class _GatePassages:
    def list(self, **query: Any) -> Page[GatePassages]: ...
    def each(self, **query: Any) -> Iterator[GatePassages]: ...
    def get(self, id: str, **query: Any) -> GatePassages: ...
class _GatePasses:
    def list(self, **query: Any) -> Page[GatePasses]: ...
    def each(self, **query: Any) -> Iterator[GatePasses]: ...
    def get(self, id: str, **query: Any) -> GatePasses: ...
    def make(self, fields: GatePassesNew, repeat_key: str | None = None) -> GatePasses: ...
class _Gate:
    lanes: _GateLanes
    passages: _GatePassages
    passes: _GatePasses
class _OpsApps:
    def list(self, **query: Any) -> Page[OpsApps]: ...
    def each(self, **query: Any) -> Iterator[OpsApps]: ...
    def get(self, id: str, **query: Any) -> OpsApps: ...
class _OpsRecords:
    def list(self, **query: Any) -> Page[OpsRecords]: ...
    def each(self, **query: Any) -> Iterator[OpsRecords]: ...
    def get(self, id: str, **query: Any) -> OpsRecords: ...
    def make(self, fields: OpsRecordsNew, repeat_key: str | None = None) -> OpsRecords: ...
    def change(self, id: str, fields: OpsRecordsChange, repeat_key: str | None = None) -> OpsRecords: ...
class _Ops:
    apps: _OpsApps
    records: _OpsRecords
class _StorefrontListings:
    def list(self, **query: Any) -> Page[StorefrontListings]: ...
    def each(self, **query: Any) -> Iterator[StorefrontListings]: ...
    def get(self, id: str, **query: Any) -> StorefrontListings: ...
    def make(self, fields: StorefrontListingsNew, repeat_key: str | None = None) -> StorefrontListings: ...
    def change(self, id: str, fields: StorefrontListingsChange, repeat_key: str | None = None) -> StorefrontListings: ...
class _StorefrontOrders:
    def list(self, **query: Any) -> Page[StorefrontOrders]: ...
    def each(self, **query: Any) -> Iterator[StorefrontOrders]: ...
    def get(self, id: str, **query: Any) -> StorefrontOrders: ...
class _StorefrontReviews:
    def list(self, **query: Any) -> Page[StorefrontReviews]: ...
    def each(self, **query: Any) -> Iterator[StorefrontReviews]: ...
    def get(self, id: str, **query: Any) -> StorefrontReviews: ...
class _StorefrontReturns:
    def list(self, **query: Any) -> Page[StorefrontReturns]: ...
    def each(self, **query: Any) -> Iterator[StorefrontReturns]: ...
    def get(self, id: str, **query: Any) -> StorefrontReturns: ...
class _StorefrontProblems:
    def list(self, **query: Any) -> Page[StorefrontProblems]: ...
    def each(self, **query: Any) -> Iterator[StorefrontProblems]: ...
    def get(self, id: str, **query: Any) -> StorefrontProblems: ...
class _StorefrontDeliveries:
    def list(self, **query: Any) -> Page[StorefrontDeliveries]: ...
    def each(self, **query: Any) -> Iterator[StorefrontDeliveries]: ...
    def get(self, id: str, **query: Any) -> StorefrontDeliveries: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> StorefrontDeliveries: ...
    def change(self, id: str, fields: StorefrontDeliveriesChange, repeat_key: str | None = None) -> StorefrontDeliveries: ...
class _Storefront:
    listings: _StorefrontListings
    orders: _StorefrontOrders
    reviews: _StorefrontReviews
    returns: _StorefrontReturns
    problems: _StorefrontProblems
    deliveries: _StorefrontDeliveries
class _TranslationTexts:
    def make(self, fields: TranslationTextsNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Translation:
    texts: _TranslationTexts
class _IdentityIdentity:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _Identity:
    identity: _IdentityIdentity
class _UsernamesShops:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _Usernames:
    shops: _UsernamesShops
class _DocumentsFiles:
    def list(self, **query: Any) -> Page[DocumentsFiles]: ...
    def each(self, **query: Any) -> Iterator[DocumentsFiles]: ...
    def get(self, id: str, **query: Any) -> DocumentsFiles: ...
    def make(self, fields: DocumentsFilesNew, repeat_key: str | None = None) -> DocumentsFiles: ...
class _DocumentsDocuments:
    def list(self, **query: Any) -> Page[DocumentsDocuments]: ...
    def each(self, **query: Any) -> Iterator[DocumentsDocuments]: ...
    def get(self, id: str, **query: Any) -> DocumentsDocuments: ...
    def make(self, fields: DocumentsDocumentsNew, repeat_key: str | None = None) -> DocumentsDocuments: ...
    def change(self, id: str, fields: DocumentsDocumentsChange, repeat_key: str | None = None) -> DocumentsDocuments: ...
class _DocumentsSignatures:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _Documents:
    files: _DocumentsFiles
    documents: _DocumentsDocuments
    signatures: _DocumentsSignatures
class _AttendancePeople:
    def list(self, **query: Any) -> Page[AttendancePeople]: ...
    def each(self, **query: Any) -> Iterator[AttendancePeople]: ...
    def get(self, id: str, **query: Any) -> AttendancePeople: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> AttendancePeople: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> AttendancePeople: ...
class _AttendanceCheckins:
    def list(self, **query: Any) -> Page[AttendanceCheckins]: ...
    def each(self, **query: Any) -> Iterator[AttendanceCheckins]: ...
    def get(self, id: str, **query: Any) -> AttendanceCheckins: ...
class _AttendanceVisitors:
    def list(self, **query: Any) -> Page[AttendanceVisitors]: ...
    def each(self, **query: Any) -> Iterator[AttendanceVisitors]: ...
    def get(self, id: str, **query: Any) -> AttendanceVisitors: ...
class _AttendanceHours:
    def list(self, **query: Any) -> Page[AttendanceHours]: ...
    def each(self, **query: Any) -> Iterator[AttendanceHours]: ...
    def get(self, id: str, **query: Any) -> AttendanceHours: ...
class _Attendance:
    people: _AttendancePeople
    checkins: _AttendanceCheckins
    visitors: _AttendanceVisitors
    hours: _AttendanceHours
class _QueuePlaces:
    def list(self, **query: Any) -> Page[QueuePlaces]: ...
    def each(self, **query: Any) -> Iterator[QueuePlaces]: ...
    def get(self, id: str, **query: Any) -> QueuePlaces: ...
class _QueueTickets:
    def list(self, **query: Any) -> Page[QueueTickets]: ...
    def each(self, **query: Any) -> Iterator[QueueTickets]: ...
    def get(self, id: str, **query: Any) -> QueueTickets: ...
    def make(self, fields: QueueTicketsNew, repeat_key: str | None = None) -> QueueTickets: ...
class _QueueWaits:
    def list(self, **query: Any) -> Page[QueueWaits]: ...
    def each(self, **query: Any) -> Iterator[QueueWaits]: ...
    def get(self, id: str, **query: Any) -> QueueWaits: ...
class _Queue:
    places: _QueuePlaces
    tickets: _QueueTickets
    waits: _QueueWaits
class _SurveySurveys:
    def list(self, **query: Any) -> Page[SurveySurveys]: ...
    def each(self, **query: Any) -> Iterator[SurveySurveys]: ...
    def get(self, id: str, **query: Any) -> SurveySurveys: ...
    def make(self, fields: SurveySurveysNew, repeat_key: str | None = None) -> SurveySurveys: ...
class _SurveyAnswers:
    def list(self, **query: Any) -> Page[SurveyAnswers]: ...
    def each(self, **query: Any) -> Iterator[SurveyAnswers]: ...
    def get(self, id: str, **query: Any) -> SurveyAnswers: ...
class _SurveyResults:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _Survey:
    surveys: _SurveySurveys
    answers: _SurveyAnswers
    results: _SurveyResults
class _ExchangeRates:
    def list(self, **query: Any) -> Page[ExchangeRates]: ...
    def each(self, **query: Any) -> Iterator[ExchangeRates]: ...
    def get(self, id: str, **query: Any) -> ExchangeRates: ...
class _ExchangeQuotes:
    def make(self, fields: ExchangeQuotesNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _ExchangeRequests:
    def list(self, **query: Any) -> Page[ExchangeRequests]: ...
    def each(self, **query: Any) -> Iterator[ExchangeRequests]: ...
    def get(self, id: str, **query: Any) -> ExchangeRequests: ...
    def make(self, fields: ExchangeRequestsNew, repeat_key: str | None = None) -> ExchangeRequests: ...
    def change(self, id: str, fields: ExchangeRequestsChange, repeat_key: str | None = None) -> ExchangeRequests: ...
class _ExchangeTransfers:
    def list(self, **query: Any) -> Page[ExchangeTransfers]: ...
    def each(self, **query: Any) -> Iterator[ExchangeTransfers]: ...
    def get(self, id: str, **query: Any) -> ExchangeTransfers: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> ExchangeTransfers: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> ExchangeTransfers: ...
class _ExchangeRecipients:
    def list(self, **query: Any) -> Page[ExchangeRecipients]: ...
    def each(self, **query: Any) -> Iterator[ExchangeRecipients]: ...
    def get(self, id: str, **query: Any) -> ExchangeRecipients: ...
class _Exchange:
    rates: _ExchangeRates
    quotes: _ExchangeQuotes
    requests: _ExchangeRequests
    transfers: _ExchangeTransfers
    recipients: _ExchangeRecipients
class _BetShops:
    def list(self, **query: Any) -> Page[BetShops]: ...
    def each(self, **query: Any) -> Iterator[BetShops]: ...
    def get(self, id: str, **query: Any) -> BetShops: ...
class _BetBets:
    def list(self, **query: Any) -> Page[BetBets]: ...
    def each(self, **query: Any) -> Iterator[BetBets]: ...
    def get(self, id: str, **query: Any) -> BetBets: ...
class _BetTickets:
    def list(self, **query: Any) -> Page[BetTickets]: ...
    def each(self, **query: Any) -> Iterator[BetTickets]: ...
    def get(self, id: str, **query: Any) -> BetTickets: ...
class _BetPayouts:
    def list(self, **query: Any) -> Page[BetPayouts]: ...
    def each(self, **query: Any) -> Iterator[BetPayouts]: ...
    def get(self, id: str, **query: Any) -> BetPayouts: ...
class _BetReferrals:
    def list(self, **query: Any) -> Page[BetReferrals]: ...
    def each(self, **query: Any) -> Iterator[BetReferrals]: ...
    def get(self, id: str, **query: Any) -> BetReferrals: ...
class _BetSettlements:
    def list(self, **query: Any) -> Page[BetSettlements]: ...
    def each(self, **query: Any) -> Iterator[BetSettlements]: ...
    def get(self, id: str, **query: Any) -> BetSettlements: ...
class _Bet:
    shops: _BetShops
    bets: _BetBets
    tickets: _BetTickets
    payouts: _BetPayouts
    referrals: _BetReferrals
    settlements: _BetSettlements
class _VotingVotes:
    def list(self, **query: Any) -> Page[VotingVotes]: ...
    def each(self, **query: Any) -> Iterator[VotingVotes]: ...
    def get(self, id: str, **query: Any) -> VotingVotes: ...
    def make(self, fields: VotingVotesNew, repeat_key: str | None = None) -> VotingVotes: ...
class _VotingRolls:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _VotingResults:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _VotingProofs:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _Voting:
    votes: _VotingVotes
    rolls: _VotingRolls
    results: _VotingResults
    proofs: _VotingProofs
class _CheckChecks:
    def list(self, **query: Any) -> Page[CheckChecks]: ...
    def each(self, **query: Any) -> Iterator[CheckChecks]: ...
    def get(self, id: str, **query: Any) -> CheckChecks: ...
    def make(self, fields: CheckChecksNew, repeat_key: str | None = None) -> CheckChecks: ...
class _CheckCodes:
    def list(self, **query: Any) -> Page[CheckCodes]: ...
    def each(self, **query: Any) -> Iterator[CheckCodes]: ...
    def get(self, id: str, **query: Any) -> CheckCodes: ...
    def make(self, fields: CheckCodesNew, repeat_key: str | None = None) -> CheckCodes: ...
    def change(self, id: str, fields: CheckCodesChange, repeat_key: str | None = None) -> CheckCodes: ...
class _CheckHelpers:
    def make(self, fields: CheckHelpersNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Check:
    checks: _CheckChecks
    codes: _CheckCodes
    helpers: _CheckHelpers
class _HrStaff:
    def list(self, **query: Any) -> Page[HrStaff]: ...
    def each(self, **query: Any) -> Iterator[HrStaff]: ...
    def get(self, id: str, **query: Any) -> HrStaff: ...
    def make(self, fields: HrStaffNew, repeat_key: str | None = None) -> HrStaff: ...
class _HrLeave:
    def list(self, **query: Any) -> Page[HrLeave]: ...
    def each(self, **query: Any) -> Iterator[HrLeave]: ...
    def get(self, id: str, **query: Any) -> HrLeave: ...
    def make(self, fields: HrLeaveNew, repeat_key: str | None = None) -> HrLeave: ...
class _Hr:
    staff: _HrStaff
    leave: _HrLeave
class _ProjectsProjects:
    def list(self, **query: Any) -> Page[ProjectsProjects]: ...
    def each(self, **query: Any) -> Iterator[ProjectsProjects]: ...
    def get(self, id: str, **query: Any) -> ProjectsProjects: ...
    def make(self, fields: ProjectsProjectsNew, repeat_key: str | None = None) -> ProjectsProjects: ...
    def change(self, id: str, fields: ProjectsProjectsChange, repeat_key: str | None = None) -> ProjectsProjects: ...
class _ProjectsTasks:
    def list(self, **query: Any) -> Page[ProjectsTasks]: ...
    def each(self, **query: Any) -> Iterator[ProjectsTasks]: ...
    def get(self, id: str, **query: Any) -> ProjectsTasks: ...
    def make(self, fields: ProjectsTasksNew, repeat_key: str | None = None) -> ProjectsTasks: ...
    def change(self, id: str, fields: ProjectsTasksChange, repeat_key: str | None = None) -> ProjectsTasks: ...
class _ProjectsTime:
    def list(self, **query: Any) -> Page[ProjectsTime]: ...
    def each(self, **query: Any) -> Iterator[ProjectsTime]: ...
    def get(self, id: str, **query: Any) -> ProjectsTime: ...
class _Projects:
    projects: _ProjectsProjects
    tasks: _ProjectsTasks
    time: _ProjectsTime
class _SchoolClasses:
    def list(self, **query: Any) -> Page[SchoolClasses]: ...
    def each(self, **query: Any) -> Iterator[SchoolClasses]: ...
    def get(self, id: str, **query: Any) -> SchoolClasses: ...
class _SchoolTimetable:
    def list(self, **query: Any) -> Page[SchoolTimetable]: ...
    def each(self, **query: Any) -> Iterator[SchoolTimetable]: ...
    def get(self, id: str, **query: Any) -> SchoolTimetable: ...
class _SchoolAttendance:
    def list(self, **query: Any) -> Page[SchoolAttendance]: ...
    def each(self, **query: Any) -> Iterator[SchoolAttendance]: ...
    def get(self, id: str, **query: Any) -> SchoolAttendance: ...
class _SchoolMarks:
    def list(self, **query: Any) -> Page[SchoolMarks]: ...
    def each(self, **query: Any) -> Iterator[SchoolMarks]: ...
    def get(self, id: str, **query: Any) -> SchoolMarks: ...
class _SchoolFees:
    def list(self, **query: Any) -> Page[SchoolFees]: ...
    def each(self, **query: Any) -> Iterator[SchoolFees]: ...
    def get(self, id: str, **query: Any) -> SchoolFees: ...
class _School:
    classes: _SchoolClasses
    timetable: _SchoolTimetable
    attendance: _SchoolAttendance
    marks: _SchoolMarks
    fees: _SchoolFees
class _AcademyCourses:
    def list(self, **query: Any) -> Page[AcademyCourses]: ...
    def each(self, **query: Any) -> Iterator[AcademyCourses]: ...
    def get(self, id: str, **query: Any) -> AcademyCourses: ...
    def make(self, fields: AcademyCoursesNew, repeat_key: str | None = None) -> AcademyCourses: ...
class _AcademyLearners:
    def list(self, **query: Any) -> Page[AcademyLearners]: ...
    def each(self, **query: Any) -> Iterator[AcademyLearners]: ...
    def get(self, id: str, **query: Any) -> AcademyLearners: ...
class _AcademyResults:
    def list(self, **query: Any) -> Page[AcademyResults]: ...
    def each(self, **query: Any) -> Iterator[AcademyResults]: ...
    def get(self, id: str, **query: Any) -> AcademyResults: ...
class _Academy:
    courses: _AcademyCourses
    learners: _AcademyLearners
    results: _AcademyResults
class _PropertyProperties:
    def list(self, **query: Any) -> Page[PropertyProperties]: ...
    def each(self, **query: Any) -> Iterator[PropertyProperties]: ...
    def get(self, id: str, **query: Any) -> PropertyProperties: ...
class _PropertyUnits:
    def list(self, **query: Any) -> Page[PropertyUnits]: ...
    def each(self, **query: Any) -> Iterator[PropertyUnits]: ...
    def get(self, id: str, **query: Any) -> PropertyUnits: ...
class _PropertyLeases:
    def list(self, **query: Any) -> Page[PropertyLeases]: ...
    def each(self, **query: Any) -> Iterator[PropertyLeases]: ...
    def get(self, id: str, **query: Any) -> PropertyLeases: ...
class _PropertyRepairs:
    def list(self, **query: Any) -> Page[PropertyRepairs]: ...
    def each(self, **query: Any) -> Iterator[PropertyRepairs]: ...
    def get(self, id: str, **query: Any) -> PropertyRepairs: ...
    def make(self, fields: PropertyRepairsNew, repeat_key: str | None = None) -> PropertyRepairs: ...
class _Property:
    properties: _PropertyProperties
    units: _PropertyUnits
    leases: _PropertyLeases
    repairs: _PropertyRepairs
class _JobsJobs:
    def list(self, **query: Any) -> Page[JobsJobs]: ...
    def each(self, **query: Any) -> Iterator[JobsJobs]: ...
    def get(self, id: str, **query: Any) -> JobsJobs: ...
    def make(self, fields: JobsJobsNew, repeat_key: str | None = None) -> JobsJobs: ...
class _JobsApplications:
    def list(self, **query: Any) -> Page[JobsApplications]: ...
    def each(self, **query: Any) -> Iterator[JobsApplications]: ...
    def get(self, id: str, **query: Any) -> JobsApplications: ...
class _JobsOffers:
    def make(self, fields: JobsOffersNew, repeat_key: str | None = None) -> dict[str, Any]: ...
class _Jobs:
    jobs: _JobsJobs
    applications: _JobsApplications
    offers: _JobsOffers
class _DevicesDevices:
    def list(self, **query: Any) -> Page[DevicesDevices]: ...
    def each(self, **query: Any) -> Iterator[DevicesDevices]: ...
    def get(self, id: str, **query: Any) -> DevicesDevices: ...
class _DevicesConnections:
    def list(self, **query: Any) -> Page[DevicesConnections]: ...
    def each(self, **query: Any) -> Iterator[DevicesConnections]: ...
    def get(self, id: str, **query: Any) -> DevicesConnections: ...
    def make(self, fields: DevicesConnectionsNew, repeat_key: str | None = None) -> DevicesConnections: ...
    def change(self, id: str, fields: DevicesConnectionsChange, repeat_key: str | None = None) -> DevicesConnections: ...
class _Devices:
    devices: _DevicesDevices
    connections: _DevicesConnections
class _MedixCareVisits:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixCareRecords:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixCareCounts:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MedixCare:
    visits: _MedixCareVisits
    records: _MedixCareRecords
    counts: _MedixCareCounts
class _MedixCoverPlans:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixCoverMembers:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixCoverCover:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
class _MedixCoverClaims:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixCover:
    plans: _MedixCoverPlans
    members: _MedixCoverMembers
    cover: _MedixCoverCover
    claims: _MedixCoverClaims
class _MedixSupplyOrders:
    def list(self, **query: Any) -> Page[dict[str, Any]]: ...
    def each(self, **query: Any) -> Iterator[dict[str, Any]]: ...
    def get(self, id: str, **query: Any) -> dict[str, Any]: ...
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixSupplyRecalls:
    def make(self, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
    def change(self, id: str, fields: dict[str, Any], repeat_key: str | None = None) -> dict[str, Any]: ...
class _MedixSupply:
    orders: _MedixSupplyOrders
    recalls: _MedixSupplyRecalls

API_VERSION: str
KIT_VERSION: str
class LynkOmniError(Exception):
    status: int
    code: str
    reason: str
    fix: str
    fields: list[str]
    request_id: str
class Sent(TypedDict):
    accepted: list[dict[str, Any]]
    waiting: int
    refused: int
class Outbox:
    def put(self, method: Literal["POST", "PATCH"], path: str, fields: Any) -> str: ...
    @property
    def waiting(self) -> list[dict[str, Any]]: ...
    @property
    def refused(self) -> list[dict[str, Any]]: ...
    def send(self) -> Sent: ...
class LynkOmni:
    pos: _Pos
    accounting: _Accounting
    invoicing: _Invoicing
    crm: _Crm
    stock: _Stock
    rewards: _Rewards
    analytics: _Analytics
    growth: _Growth
    chat: _Chat
    support: _Support
    payments: _Payments
    recovery: _Recovery
    checkout: _Checkout
    assistant: _Assistant
    cards: _Cards
    developer: _Developer
    bookings: _Bookings
    essentials: _Essentials
    motion_land: _MotionLand
    motion_sea: _MotionSea
    motion_air: _MotionAir
    map: _Map
    trace: _Trace
    guard: _Guard
    sentry: _Sentry
    cctv: _Cctv
    gate: _Gate
    ops: _Ops
    storefront: _Storefront
    translation: _Translation
    identity: _Identity
    usernames: _Usernames
    documents: _Documents
    attendance: _Attendance
    queue: _Queue
    survey: _Survey
    exchange: _Exchange
    bet: _Bet
    voting: _Voting
    check: _Check
    hr: _Hr
    projects: _Projects
    school: _School
    academy: _Academy
    property: _Property
    jobs: _Jobs
    devices: _Devices
    medix_care: _MedixCare
    medix_cover: _MedixCover
    medix_supply: _MedixSupply
    base: str
    business: str
    def __init__(self, key: str | None = None, base: str = ..., business: str = ..., version: str = ..., tries: int = ..., timeout_s: float = ..., first_wait_ms: int = ...) -> None: ...
    def request(self, method: str, path: str, query: dict[str, Any] | None = None, fields: Any = None, repeat_key: str | None = None) -> dict[str, Any]: ...
    def outbox(self, file: str | os.PathLike[str]) -> Outbox: ...
def trusted(secret: str, header: str | None, body: str | bytes, now: float | None = None) -> bool: ...
def notice(secret: str, header: str | None, body: str | bytes, now: float | None = None) -> dict[str, Any]: ...
