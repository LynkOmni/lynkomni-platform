/// LynkOmni's kit for C# (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
/// Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970.
#nullable enable
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;

namespace LynkOmni;

// <register>
// Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
public static class Kit {
  public const string ApiVersion = "2026-12-23";
  public const string KitVersion = "1.1.0";
  public const int Tries = 4;
  public const int FirstWaitMs = 500;
  public const int LongestWaitMs = 8000;
  public const int ToldWaitS = 60;
  public const int TimeoutS = 30;
  public const int Kept = 100;
  public const int ToleranceS = 300;
  internal static readonly int[] Retry = { 429, 500, 502, 503, 504 };
  internal static readonly string[] RetryCodes = { "repeat_running" };
  internal static readonly string[] Never = { "coming_soon", "day_used_up", "agent_day", "rule_day" };
  internal static readonly Dictionary<string, string[]> Says = new() { ["no_connection"] = new[] { "LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later." }, ["not_whole"] = new[] { "Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths." }, ["no_key"] = new[] { "There is no key.", "Put the key in LYNKOMNI_KEY." }, ["bad_notice"] = new[] { "This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used." }, ["not_this_way"] = new[] { "These records cannot be used that way.", "Look at the permission's page in the documentation." }, ["bad_answer"] = new[] { "The answer could not be read.", "Try again. A change is safe to send again." } };
}
public sealed class PosApi { public Records Catalog { get; } public Records Orders { get; } public Records Sales { get; } public Records Shifts { get; } internal PosApi(LynkOmniClient k) { Catalog = new(k, "pos", "catalog", "lgmc"); Orders = new(k, "pos", "orders", "lgmc"); Sales = new(k, "pos", "sales", "lg"); Shifts = new(k, "pos", "shifts", "lg"); } }
public sealed class AccountingApi { public Records Books { get; } public Records Journal { get; } public Records Reports { get; } internal AccountingApi(LynkOmniClient k) { Books = new(k, "accounting", "books", "lg"); Journal = new(k, "accounting", "journal", "m"); Reports = new(k, "accounting", "reports", "r"); } }
public sealed class InvoicingApi { public Records Invoices { get; } public Records CreditNotes { get; } internal InvoicingApi(LynkOmniClient k) { Invoices = new(k, "invoicing", "invoices", "lgm"); CreditNotes = new(k, "invoicing", "credit_notes", "m"); } }
public sealed class CrmApi { public Records Contacts { get; } public Records PartnersRegistrations { get; } public Records PartnersUpdates { get; } public Records Tasks { get; } internal CrmApi(LynkOmniClient k) { Contacts = new(k, "crm", "contacts", "lgmc"); PartnersRegistrations = new(k, "crm", "partners.registrations", "mc"); PartnersUpdates = new(k, "crm", "partners.updates", "lg"); Tasks = new(k, "crm", "tasks", "lgm"); } }
public sealed class StockApi { public Records Stock { get; } public Records Holds { get; } public Records Transfers { get; } public Records Reorders { get; } internal StockApi(LynkOmniClient k) { Stock = new(k, "stock", "stock", "lg"); Holds = new(k, "stock", "holds", "lgmc"); Transfers = new(k, "stock", "transfers", "lgm"); Reorders = new(k, "stock", "reorders", "m"); } }
public sealed class RewardsApi { public Records Points { get; } internal RewardsApi(LynkOmniClient k) { Points = new(k, "rewards", "points", "lgmc"); } }
public sealed class AnalyticsApi { public Records Reports { get; } public Records Exports { get; } internal AnalyticsApi(LynkOmniClient k) { Reports = new(k, "analytics", "reports", "r"); Exports = new(k, "analytics", "exports", "lg"); } }
public sealed class GrowthApi { public Records Campaigns { get; } public Records Audiences { get; } internal GrowthApi(LynkOmniClient k) { Campaigns = new(k, "growth", "campaigns", "lg"); Audiences = new(k, "growth", "audiences", "lg"); } }
public sealed class ChatApi { public Records Conversations { get; } public Records Messages { get; } public Records Queues { get; } public Records Statuses { get; } public Records Notices { get; } internal ChatApi(LynkOmniClient k) { Conversations = new(k, "chat", "conversations", "lgmc"); Messages = new(k, "chat", "messages", "m"); Queues = new(k, "chat", "queues", "lg"); Statuses = new(k, "chat", "statuses", "lgm"); Notices = new(k, "chat", "notices", "m"); } }
public sealed class SupportApi { public Records Tickets { get; } public Records Articles { get; } internal SupportApi(LynkOmniClient k) { Tickets = new(k, "support", "tickets", "lgmc"); Articles = new(k, "support", "articles", "lgmc"); } }
public sealed class PaymentsApi { public Records Payments { get; } public Records Refunds { get; } internal PaymentsApi(LynkOmniClient k) { Payments = new(k, "payments", "payments", "lgmc"); Refunds = new(k, "payments", "refunds", "mc"); } }
public sealed class RecoveryApi { public Records Retries { get; } internal RecoveryApi(LynkOmniClient k) { Retries = new(k, "recovery", "retries", "lgmc"); } }
public sealed class CheckoutApi { public Records Paylinks { get; } internal CheckoutApi(LynkOmniClient k) { Paylinks = new(k, "checkout", "paylinks", "lgmc"); } }
public sealed class AssistantApi { public Records Assist { get; } public Records Drafts { get; } internal AssistantApi(LynkOmniClient k) { Assist = new(k, "assistant", "assist", "m"); Drafts = new(k, "assistant", "drafts", "m"); } }
public sealed class CardsApi { public Records Cards { get; } public Records Limits { get; } public Records Statements { get; } internal CardsApi(LynkOmniClient k) { Cards = new(k, "cards", "cards", "mc"); Limits = new(k, "cards", "limits", "mc"); Statements = new(k, "cards", "statements", "lg"); } }
public sealed class DeveloperApi { public Records Apps { get; } public Records Plans { get; } internal DeveloperApi(LynkOmniClient k) { Apps = new(k, "developer", "apps", "lgmc"); Plans = new(k, "developer", "plans", "lg"); } }
public sealed class BookingsApi { public Records Availability { get; } public Records Bookings { get; } public Records Layouts { get; } internal BookingsApi(LynkOmniClient k) { Availability = new(k, "bookings", "availability", "lg"); Bookings = new(k, "bookings", "bookings", "mc"); Layouts = new(k, "bookings", "layouts", "lg"); } }
public sealed class EssentialsApi { public Records Purchases { get; } internal EssentialsApi(LynkOmniClient k) { Purchases = new(k, "essentials", "purchases", "lgmc"); } }
public sealed class MotionLandApi { public Records Units { get; } public Records Trips { get; } public Records Places { get; } public Records Routes { get; } public Records Maps { get; } internal MotionLandApi(LynkOmniClient k) { Units = new(k, "motion-land", "units", "lg"); Trips = new(k, "motion-land", "trips", "lg"); Places = new(k, "motion-land", "places", "lg"); Routes = new(k, "motion-land", "routes", "lg"); Maps = new(k, "motion-land", "maps", "lg"); } }
public sealed class MotionSeaApi { public Records Units { get; } public Records Voyages { get; } public Records Places { get; } public Records Maps { get; } internal MotionSeaApi(LynkOmniClient k) { Units = new(k, "motion-sea", "units", "lg"); Voyages = new(k, "motion-sea", "voyages", "lg"); Places = new(k, "motion-sea", "places", "lg"); Maps = new(k, "motion-sea", "maps", "lg"); } }
public sealed class MotionAirApi { public Records Units { get; } public Records Flights { get; } public Records Places { get; } public Records Maps { get; } internal MotionAirApi(LynkOmniClient k) { Units = new(k, "motion-air", "units", "lg"); Flights = new(k, "motion-air", "flights", "lg"); Places = new(k, "motion-air", "places", "lg"); Maps = new(k, "motion-air", "maps", "lg"); } }
public sealed class MapApi { public Records Maps { get; } public Records Places { get; } public Records Areas { get; } internal MapApi(LynkOmniClient k) { Maps = new(k, "map", "maps", "lg"); Places = new(k, "map", "places", "lgmc"); Areas = new(k, "map", "areas", "lgmc"); } }
public sealed class TraceApi { public Records Shipments { get; } public Records Proof { get; } public Records Passes { get; } internal TraceApi(LynkOmniClient k) { Shipments = new(k, "trace", "shipments", "lgm"); Proof = new(k, "trace", "proof", "lg"); Passes = new(k, "trace", "passes", "lgmc"); } }
public sealed class GuardApi { public Records Assets { get; } public Records Rules { get; } internal GuardApi(LynkOmniClient k) { Assets = new(k, "guard", "assets", "lg"); Rules = new(k, "guard", "rules", "lg"); } }
public sealed class SentryApi { public Records Alerts { get; } public Records Incidents { get; } internal SentryApi(LynkOmniClient k) { Alerts = new(k, "sentry", "alerts", "lg"); Incidents = new(k, "sentry", "incidents", "lg"); } }
public sealed class CctvApi { public Records Cameras { get; } public Records Clips { get; } public Records Alarms { get; } internal CctvApi(LynkOmniClient k) { Cameras = new(k, "cctv", "cameras", "lg"); Clips = new(k, "cctv", "clips", "lg"); Alarms = new(k, "cctv", "alarms", "lg"); } }
public sealed class GateApi { public Records Lanes { get; } public Records Passages { get; } public Records Passes { get; } internal GateApi(LynkOmniClient k) { Lanes = new(k, "gate", "lanes", "lg"); Passages = new(k, "gate", "passages", "lg"); Passes = new(k, "gate", "passes", "lgm"); } }
public sealed class OpsApi { public Records Apps { get; } public Records Records { get; } internal OpsApi(LynkOmniClient k) { Apps = new(k, "ops", "apps", "lg"); Records = new(k, "ops", "records", "lgmc"); } }
public sealed class StorefrontApi { public Records Listings { get; } public Records Orders { get; } public Records Reviews { get; } public Records Returns { get; } public Records Problems { get; } public Records Deliveries { get; } internal StorefrontApi(LynkOmniClient k) { Listings = new(k, "storefront", "listings", "lgmc"); Orders = new(k, "storefront", "orders", "lg"); Reviews = new(k, "storefront", "reviews", "lg"); Returns = new(k, "storefront", "returns", "lg"); Problems = new(k, "storefront", "problems", "lg"); Deliveries = new(k, "storefront", "deliveries", "lgmc"); } }
public sealed class TranslationApi { public Records Texts { get; } internal TranslationApi(LynkOmniClient k) { Texts = new(k, "translation", "texts", "m"); } }
public sealed class IdentityApi { public Records Identity { get; } internal IdentityApi(LynkOmniClient k) { Identity = new(k, "identity", "identity", "lgmc"); } }
public sealed class UsernamesApi { public Records Shops { get; } internal UsernamesApi(LynkOmniClient k) { Shops = new(k, "usernames", "shops", "lg"); } }
public sealed class DocumentsApi { public Records Files { get; } public Records Documents { get; } public Records Signatures { get; } internal DocumentsApi(LynkOmniClient k) { Files = new(k, "documents", "files", "lgm"); Documents = new(k, "documents", "documents", "lgmc"); Signatures = new(k, "documents", "signatures", "mc"); } }
public sealed class AttendanceApi { public Records People { get; } public Records Checkins { get; } public Records Visitors { get; } public Records Hours { get; } internal AttendanceApi(LynkOmniClient k) { People = new(k, "attendance", "people", "lgmc"); Checkins = new(k, "attendance", "checkins", "lg"); Visitors = new(k, "attendance", "visitors", "lg"); Hours = new(k, "attendance", "hours", "lg"); } }
public sealed class QueueApi { public Records Places { get; } public Records Tickets { get; } public Records Waits { get; } internal QueueApi(LynkOmniClient k) { Places = new(k, "queue", "places", "lg"); Tickets = new(k, "queue", "tickets", "lgm"); Waits = new(k, "queue", "waits", "lg"); } }
public sealed class SurveyApi { public Records Surveys { get; } public Records Answers { get; } public Records Results { get; } internal SurveyApi(LynkOmniClient k) { Surveys = new(k, "survey", "surveys", "lgm"); Answers = new(k, "survey", "answers", "lg"); Results = new(k, "survey", "results", "lg"); } }
public sealed class ExchangeApi { public Records Rates { get; } public Records Quotes { get; } public Records Requests { get; } public Records Transfers { get; } public Records Recipients { get; } internal ExchangeApi(LynkOmniClient k) { Rates = new(k, "exchange", "rates", "lg"); Quotes = new(k, "exchange", "quotes", "m"); Requests = new(k, "exchange", "requests", "lgmc"); Transfers = new(k, "exchange", "transfers", "lgmc"); Recipients = new(k, "exchange", "recipients", "lg"); } }
public sealed class BetApi { public Records Shops { get; } public Records Bets { get; } public Records Tickets { get; } public Records Payouts { get; } public Records Referrals { get; } public Records Settlements { get; } internal BetApi(LynkOmniClient k) { Shops = new(k, "bet", "shops", "lg"); Bets = new(k, "bet", "bets", "lg"); Tickets = new(k, "bet", "tickets", "lg"); Payouts = new(k, "bet", "payouts", "lg"); Referrals = new(k, "bet", "referrals", "lg"); Settlements = new(k, "bet", "settlements", "lg"); } }
public sealed class VotingApi { public Records Votes { get; } public Records Rolls { get; } public Records Results { get; } public Records Proofs { get; } internal VotingApi(LynkOmniClient k) { Votes = new(k, "voting", "votes", "lgm"); Rolls = new(k, "voting", "rolls", "mc"); Results = new(k, "voting", "results", "lg"); Proofs = new(k, "voting", "proofs", "lg"); } }
public sealed class CheckApi { public Records Checks { get; } public Records Codes { get; } public Records Helpers { get; } internal CheckApi(LynkOmniClient k) { Checks = new(k, "check", "checks", "lgm"); Codes = new(k, "check", "codes", "lgmc"); Helpers = new(k, "check", "helpers", "m"); } }
public sealed class HrApi { public Records Staff { get; } public Records Leave { get; } internal HrApi(LynkOmniClient k) { Staff = new(k, "hr", "staff", "lgm"); Leave = new(k, "hr", "leave", "lgm"); } }
public sealed class ProjectsApi { public Records Projects { get; } public Records Tasks { get; } public Records Time { get; } internal ProjectsApi(LynkOmniClient k) { Projects = new(k, "projects", "projects", "lgmc"); Tasks = new(k, "projects", "tasks", "lgmc"); Time = new(k, "projects", "time", "lg"); } }
public sealed class SchoolApi { public Records Classes { get; } public Records Timetable { get; } public Records Attendance { get; } public Records Marks { get; } public Records Fees { get; } internal SchoolApi(LynkOmniClient k) { Classes = new(k, "school", "classes", "lg"); Timetable = new(k, "school", "timetable", "lg"); Attendance = new(k, "school", "attendance", "lg"); Marks = new(k, "school", "marks", "lg"); Fees = new(k, "school", "fees", "lg"); } }
public sealed class AcademyApi { public Records Courses { get; } public Records Learners { get; } public Records Results { get; } internal AcademyApi(LynkOmniClient k) { Courses = new(k, "academy", "courses", "lgm"); Learners = new(k, "academy", "learners", "lg"); Results = new(k, "academy", "results", "lg"); } }
public sealed class PropertyApi { public Records Properties { get; } public Records Units { get; } public Records Leases { get; } public Records Repairs { get; } internal PropertyApi(LynkOmniClient k) { Properties = new(k, "property", "properties", "lg"); Units = new(k, "property", "units", "lg"); Leases = new(k, "property", "leases", "lg"); Repairs = new(k, "property", "repairs", "lgm"); } }
public sealed class JobsApi { public Records Jobs { get; } public Records Applications { get; } public Records Offers { get; } internal JobsApi(LynkOmniClient k) { Jobs = new(k, "jobs", "jobs", "lgmc"); Applications = new(k, "jobs", "applications", "lg"); Offers = new(k, "jobs", "offers", "mc"); } }
public sealed class DevicesApi { public Records Devices { get; } public Records Connections { get; } internal DevicesApi(LynkOmniClient k) { Devices = new(k, "devices", "devices", "lg"); Connections = new(k, "devices", "connections", "lgmc"); } }
public sealed partial class LynkOmniClient {
  public PosApi Pos { get; private set; } = null!;
  public AccountingApi Accounting { get; private set; } = null!;
  public InvoicingApi Invoicing { get; private set; } = null!;
  public CrmApi Crm { get; private set; } = null!;
  public StockApi Stock { get; private set; } = null!;
  public RewardsApi Rewards { get; private set; } = null!;
  public AnalyticsApi Analytics { get; private set; } = null!;
  public GrowthApi Growth { get; private set; } = null!;
  public ChatApi Chat { get; private set; } = null!;
  public SupportApi Support { get; private set; } = null!;
  public PaymentsApi Payments { get; private set; } = null!;
  public RecoveryApi Recovery { get; private set; } = null!;
  public CheckoutApi Checkout { get; private set; } = null!;
  public AssistantApi Assistant { get; private set; } = null!;
  public CardsApi Cards { get; private set; } = null!;
  public DeveloperApi Developer { get; private set; } = null!;
  public BookingsApi Bookings { get; private set; } = null!;
  public EssentialsApi Essentials { get; private set; } = null!;
  public MotionLandApi MotionLand { get; private set; } = null!;
  public MotionSeaApi MotionSea { get; private set; } = null!;
  public MotionAirApi MotionAir { get; private set; } = null!;
  public MapApi Map { get; private set; } = null!;
  public TraceApi Trace { get; private set; } = null!;
  public GuardApi Guard { get; private set; } = null!;
  public SentryApi Sentry { get; private set; } = null!;
  public CctvApi Cctv { get; private set; } = null!;
  public GateApi Gate { get; private set; } = null!;
  public OpsApi Ops { get; private set; } = null!;
  public StorefrontApi Storefront { get; private set; } = null!;
  public TranslationApi Translation { get; private set; } = null!;
  public IdentityApi Identity { get; private set; } = null!;
  public UsernamesApi Usernames { get; private set; } = null!;
  public DocumentsApi Documents { get; private set; } = null!;
  public AttendanceApi Attendance { get; private set; } = null!;
  public QueueApi Queue { get; private set; } = null!;
  public SurveyApi Survey { get; private set; } = null!;
  public ExchangeApi Exchange { get; private set; } = null!;
  public BetApi Bet { get; private set; } = null!;
  public VotingApi Voting { get; private set; } = null!;
  public CheckApi Check { get; private set; } = null!;
  public HrApi Hr { get; private set; } = null!;
  public ProjectsApi Projects { get; private set; } = null!;
  public SchoolApi School { get; private set; } = null!;
  public AcademyApi Academy { get; private set; } = null!;
  public PropertyApi Property { get; private set; } = null!;
  public JobsApi Jobs { get; private set; } = null!;
  public DevicesApi Devices { get; private set; } = null!;
  void Fill() { Pos = new(this); Accounting = new(this); Invoicing = new(this); Crm = new(this); Stock = new(this); Rewards = new(this); Analytics = new(this); Growth = new(this); Chat = new(this); Support = new(this); Payments = new(this); Recovery = new(this); Checkout = new(this); Assistant = new(this); Cards = new(this); Developer = new(this); Bookings = new(this); Essentials = new(this); MotionLand = new(this); MotionSea = new(this); MotionAir = new(this); Map = new(this); Trace = new(this); Guard = new(this); Sentry = new(this); Cctv = new(this); Gate = new(this); Ops = new(this); Storefront = new(this); Translation = new(this); Identity = new(this); Usernames = new(this); Documents = new(this); Attendance = new(this); Queue = new(this); Survey = new(this); Exchange = new(this); Bet = new(this); Voting = new(this); Check = new(this); Hr = new(this); Projects = new(this); School = new(this); Academy = new(this); Property = new(this); Jobs = new(this); Devices = new(this); }
}
// </register>

public sealed class LynkOmniException : Exception {
  public int Status { get; } public string Code { get; } public string Reason { get; } public string Fix { get; } public IReadOnlyList<string> Fields { get; } public string RequestId { get; }
  internal LynkOmniException(int status, string code, string reason, string fix, IReadOnlyList<string>? fields = null, string requestId = "") : base($"{reason} {fix}".Trim()) { Status = status; Code = code; Reason = reason; Fix = fix; Fields = fields ?? Array.Empty<string>(); RequestId = requestId; }
  internal static LynkOmniException Own(string code) => new(0, code, Kit.Says[code][0], Kit.Says[code][1]);
}

/// The records of one kind, with the ways the API allows.
public sealed class Records {
  readonly LynkOmniClient kit; readonly string api, name, ways;
  internal Records(LynkOmniClient kit, string api, string name, string ways) { this.kit = kit; this.api = api; this.name = name; this.ways = ways; }
  Task<JsonObject> Ask(char way, string method, string? id, IReadOnlyDictionary<string, string>? query, object? fields, string? repeatKey, CancellationToken stop) =>
    ways.Contains(way) && id is not ("" or "." or "..") ? kit.RequestAsync(method, $"/v1/{api}/{name}{(id is null ? "" : "/" + Uri.EscapeDataString(id))}", query, fields, repeatKey, stop) : throw LynkOmniException.Own("not_this_way");
  /// One page: records and next. Ask for fewer fields with only = "id,total_minor".
  public Task<JsonObject> ListAsync(IReadOnlyDictionary<string, string>? query = null, CancellationToken stop = default) => Ask('l', "GET", null, query, null, null, stop);
  public Task<JsonObject> GetAsync(string id, IReadOnlyDictionary<string, string>? query = null, CancellationToken stop = default) => Ask('g', "GET", id, query, null, null, stop);
  /// A report has no list: it is read as one answer.
  public Task<JsonObject> ReadAsync(IReadOnlyDictionary<string, string>? query = null, CancellationToken stop = default) => Ask('r', "GET", null, query, null, null, stop);
  public Task<JsonObject> MakeAsync(object fields, string? repeatKey = null, CancellationToken stop = default) => Ask('m', "POST", null, null, fields, repeatKey, stop);
  public Task<JsonObject> ChangeAsync(string id, object fields, string? repeatKey = null, CancellationToken stop = default) => Ask('c', "PATCH", id, null, fields, repeatKey, stop);
  /// Every record, page after page.
  public async IAsyncEnumerable<JsonObject> EachAsync(IReadOnlyDictionary<string, string>? query = null, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken stop = default) {
    var q = new Dictionary<string, string>(query ?? new Dictionary<string, string>());
    while (true) { var page = await ListAsync(q, stop); foreach (var r in page["records"]!.AsArray()) yield return r!.AsObject(); var next = page["next"]?.GetValue<string>(); if (next is null || next == q.GetValueOrDefault("after")) yield break; q["after"] = next; }
  }
}

/// What the kit needs, all optional: the key comes from LYNKOMNI_KEY when it is not given.
/// One try of a request: status 0 means there was no connection.
public sealed record Tried(string Method, string Path, int Status, long Ms, int Try, string RequestId);
public sealed record LynkOmniOptions {
  public string? Key { internal get; init; } public string Base { get; init; } = "https://api.lynkomni.com"; public string Business { get; init; } = ""; public string Version { get; init; } = Kit.ApiVersion; public int Tries { get; init; } = Kit.Tries;
  public TimeSpan Timeout { get; init; } = TimeSpan.FromSeconds(Kit.TimeoutS); public TimeSpan FirstWait { get; init; } = TimeSpan.FromMilliseconds(Kit.FirstWaitMs);
  /// The address of a proxy, such as http://proxy.example.com:3128.
  public string Proxy { get; init; } = ""; /// Told of every try; it never sees the key, and it never breaks a request.
  public Action<Tried>? Watch { get; init; } /// The name and version of your app, such as MyShop/1.2: LynkOmni sees it beside your requests.
  public string App { get; init; } = ""; /// Your own http client, for your own certificates or tests.
  public HttpClient? Http { get; init; }
  public override string ToString() => $"LynkOmniOptions({Base})";
}

public sealed partial class LynkOmniClient {
  static readonly JsonSerializerOptions Json = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
  static readonly System.Collections.Concurrent.ConcurrentDictionary<string, HttpClient> Lines = new();
  static HttpClient Line(string proxy) => Lines.GetOrAdd(proxy, (p) => { var h = new SocketsHttpHandler { AllowAutoRedirect = false, PooledConnectionLifetime = TimeSpan.FromMinutes(5) }; if (p != "") { var u = new Uri(p); var w = new System.Net.WebProxy(u.GetLeftPart(UriPartial.Authority).Replace(u.UserInfo + "@", "")); if (u.UserInfo.Split(':') is [var name, var word]) w.Credentials = new System.Net.NetworkCredential(Uri.UnescapeDataString(name), Uri.UnescapeDataString(word)); h.Proxy = w; } return new(h) { Timeout = System.Threading.Timeout.InfiniteTimeSpan }; });
  readonly string key, at; readonly LynkOmniOptions o; readonly Dictionary<string, (string Mark, string Text)> kept = new(); readonly Queue<string> order = new();
  public LynkOmniClient(LynkOmniOptions? options = null) { o = options ?? new(); key = string.IsNullOrEmpty(o.Key) ? Environment.GetEnvironmentVariable("LYNKOMNI_KEY") ?? "" : o.Key; if (key == "") throw LynkOmniException.Own("no_key"); at = o.Base.TrimEnd('/'); Fill(); }
  public override string ToString() => $"LynkOmniClient({at})";
  internal static string Write(object? fields) {
    var n = fields as JsonNode ?? JsonSerializer.SerializeToNode(fields, Json); Whole(n is null ? default : JsonSerializer.SerializeToElement(n, Json)); return n?.ToJsonString(Json) ?? "null";
  }
  static void Whole(JsonElement v) {
    if (v.ValueKind == JsonValueKind.Number && (v.GetRawText().Any((c) => c is '.' or 'e' or 'E') || !v.TryGetInt64(out var n) || Math.Abs(n) > (1L << 53) - 1)) throw LynkOmniException.Own("not_whole");
    if (v.ValueKind == JsonValueKind.Object) foreach (var p in v.EnumerateObject()) Whole(p.Value); if (v.ValueKind == JsonValueKind.Array) foreach (var x in v.EnumerateArray()) Whole(x);
  }
  static JsonNode? Read(string text) { try { return JsonNode.Parse(text); } catch (JsonException) { return null; } }

  /// The same kit with something else for one call or one business: kit.With((x) => x with { Timeout = TimeSpan.FromSeconds(5) }). The first one stays as it was.
  public LynkOmniClient With(Func<LynkOmniOptions, LynkOmniOptions> other) => new(other(o with { Key = key }));
  /// One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice.
  public async Task<JsonObject> RequestAsync(string method, string path, IReadOnlyDictionary<string, string>? query = null, object? fields = null, string? repeatKey = null, CancellationToken stop = default) {
    var body = fields is null ? null : Write(fields); var q = new SortedDictionary<string, string>(StringComparer.Ordinal); if (o.Business != "") q["business"] = o.Business; foreach (var (k, v) in query ?? new Dictionary<string, string>()) if (v is not null) q[k] = v;
    var url = at + path + (q.Count == 0 ? "" : "?" + string.Join("&", q.Select((x) => $"{Uri.EscapeDataString(x.Key)}={Uri.EscapeDataString(x.Value)}"))); (string Mark, string Text) old = default; var has = false; if (method == "GET") lock (kept) has = kept.TryGetValue(url, out old); var repeat = repeatKey ?? Guid.NewGuid().ToString();
    for (var n = 1; ; n++) {
      LynkOmniException problem; int? told = null; var got = 0; var id = ""; var began = System.Diagnostics.Stopwatch.GetTimestamp();
      try {
        using var req = new HttpRequestMessage(new HttpMethod(method), url); var h = req.Headers; h.TryAddWithoutValidation("Authorization", $"Bearer {key}"); h.TryAddWithoutValidation("LynkOmni-Version", o.Version); h.TryAddWithoutValidation("User-Agent", $"lynkomni-csharp/{Kit.KitVersion}{(o.App == "" ? "" : " " + string.Concat(o.App.Where((c) => c is >= ' ' and <= '~')))}");
        if (body is not null) { req.Content = new ByteArrayContent(Encoding.UTF8.GetBytes(body)); req.Content.Headers.TryAddWithoutValidation("Content-Type", "application/json"); } if (method != "GET") h.Add("Idempotency-Key", repeat); if (has) h.TryAddWithoutValidation("If-None-Match", old.Mark);
        using var late = CancellationTokenSource.CreateLinkedTokenSource(stop); late.CancelAfter(o.Timeout); using var r = await (o.Http ?? Line(o.Proxy)).SendAsync(req, late.Token); var text = await r.Content.ReadAsStringAsync(late.Token); var status = (int)r.StatusCode;
        string First(string name) => r.Headers.TryGetValues(name, out var v) ? v.First() : ""; got = status; id = First("Request-Id"); if (First("Retry-After") is { Length: > 0 and < 10 } w && w.All(char.IsAsciiDigit)) told = int.Parse(w);
        if (status == 304 && has) return JsonNode.Parse(old.Text!)!.AsObject();
        var v = Read(text) as JsonObject; if (status < 300 && v is not null) { if (method == "GET" && First("ETag") is { Length: > 0 } mark) lock (kept) { if (!kept.ContainsKey(url)) order.Enqueue(url); kept[url] = (mark, text); if (order.Count > Kit.Kept) kept.Remove(order.Dequeue()); } return v; }
        var e = v?["error"] as JsonObject; string Of(string k, string or) => e?[k] is JsonValue x && x.TryGetValue<string>(out var s) ? s : or;
        problem = status < 300 ? LynkOmniException.Own("bad_answer") : new(status, Of("code", "refused"), Of("message", $"The answer was {status}."), Of("fix", ""), (e?["fields"] as JsonArray)?.Select((x) => x!.ToString()).ToArray(), Of("request_id", First("Request-Id")));
      } catch (Exception e) when (e is HttpRequestException or IOException || (e is OperationCanceledException && !stop.IsCancellationRequested)) { problem = LynkOmniException.Own("no_connection"); }
      finally { if (o.Watch is not null) try { o.Watch(new(method, path, got, (long)System.Diagnostics.Stopwatch.GetElapsedTime(began).TotalMilliseconds, n, id)); } catch (Exception) { /* a watcher never breaks a request */ } }
      var again = !Kit.Never.Contains(problem.Code) && (problem.Status == 0 || Kit.Retry.Contains(problem.Status) || Kit.RetryCodes.Contains(problem.Code)); if (!again || n >= o.Tries || told > Kit.ToldWaitS) throw problem;
      await Task.Delay(told is int s ? TimeSpan.FromSeconds(s) : TimeSpan.FromMilliseconds(Math.Min(Kit.LongestWaitMs, o.FirstWait.TotalMilliseconds * Math.Pow(2, n - 1)) * (0.5 + Random.Shared.NextDouble() / 2)), stop);
    }
  }
  /// Changes made without a connection, kept in one file and sent later in their order, each only once.
  public Outbox Outbox(string file) => new(this, file);
}

public sealed class Outbox {
  readonly LynkOmniClient kit; readonly string file; internal Outbox(LynkOmniClient kit, string file) { this.kit = kit; this.file = file; }
  JsonObject Load() => File.Exists(file) ? JsonNode.Parse(File.ReadAllText(file))!.AsObject() : new JsonObject { ["waiting"] = new JsonArray(), ["refused"] = new JsonArray() };
  void Keep(JsonObject d) {
    var next = file + ".new"; File.Delete(next); var how = new FileStreamOptions { Mode = FileMode.CreateNew, Access = FileAccess.Write }; if (!OperatingSystem.IsWindows()) how.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
    using (var f = new FileStream(next, how)) { f.Write(Encoding.UTF8.GetBytes(LynkOmniClient.Write(d))); f.Flush(true); } File.Move(next, file, true);
  }
  /// Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered.
  public string Put(string method, string path, object fields) { var f = JsonNode.Parse(LynkOmniClient.Write(fields)); var d = Load(); var repeat = Guid.NewGuid().ToString(); d["waiting"]!.AsArray().Add(new JsonObject { ["method"] = method, ["path"] = path, ["fields"] = f, ["repeat"] = repeat }); Keep(d); return repeat; }
  public JsonArray Waiting => Load()["waiting"]!.AsArray();
  public JsonArray Refused => Load()["refused"]!.AsArray();
  /// Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason.
  public async Task<(List<(string Repeat, JsonObject Answer)> Accepted, int Waiting, int Refused)> SendAsync(CancellationToken stop = default) {
    var accepted = new List<(string, JsonObject)>(); var d = Load();
    while (d["waiting"]!.AsArray() is { Count: > 0 } l) {
      var x = l[0]!.AsObject(); string Of(string k) => x[k]!.GetValue<string>();
      try { accepted.Add((Of("repeat"), await kit.RequestAsync(Of("method"), Of("path"), null, x["fields"], Of("repeat"), stop))); }
      catch (LynkOmniException e) { if (e.Status is 0 or 401 or 402 or 429 or >= 500) break; var no = JsonNode.Parse(x.ToJsonString())!.AsObject(); no["code"] = e.Code; no["why"] = e.Message; d["refused"]!.AsArray().Add(no); }
      l.RemoveAt(0); Keep(d);
    }
    return (accepted, d["waiting"]!.AsArray().Count, d["refused"]!.AsArray().Count);
  }
}

public static class Notices {
  /// Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON.
  public static bool Trusted(string secret, string? header, byte[] body, long? now = null) {
    var parts = (header ?? "").Split(',').Select((p) => p.Split('=', 2)).Where((p) => p.Length == 2).ToArray(); var t = parts.FirstOrDefault((p) => p[0] == "t")?[1] ?? "";
    if (t.Length is 0 or > 15 || !t.All(char.IsAsciiDigit) || Math.Abs((now ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds()) - long.Parse(t)) > Kit.ToleranceS) return false;
    var want = Encoding.ASCII.GetBytes(Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{long.Parse(t)}.").Concat(body).ToArray())).ToLowerInvariant()); var ok = false;
    foreach (var p in parts) if (p[0] == "v1") ok |= CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(p[1]), want); return ok;
  }
  /// A signature as LynkOmni makes it, for your own tests: send your server a notice with this header.
  public static string Sign(string secret, byte[] body, long? now = null) { var t = now ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds(); return $"t={t},v1={Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{t}.").Concat(body).ToArray())).ToLowerInvariant()}"; }
  /// The notice itself, once its signature is right.
  public static JsonObject Read(string secret, string? header, byte[] body, long? now = null) => Trusted(secret, header, body, now) ? JsonNode.Parse(body)!.AsObject() : throw LynkOmniException.Own("bad_notice");
}
