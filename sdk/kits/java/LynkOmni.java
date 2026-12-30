/** LynkOmni's kit for Java (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
 *  Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970. */
import java.io.IOException;
import java.math.BigInteger;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Consumer;

public final class LynkOmni {
  // <register>
  // Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
  public static final String API_VERSION = "2026-12-23";
  public static final String KIT_VERSION = "1.1.0";
  static final int TRIES = 4;
  static final int FIRST_WAIT_MS = 500;
  static final int LONGEST_WAIT_MS = 8000;
  static final int TOLD_WAIT_S = 60;
  static final int TIMEOUT_S = 30;
  static final int KEPT = 100;
  static final int TOLERANCE_S = 300;
  static final Set<Integer> RETRY = Set.of(429, 500, 502, 503, 504);
  static final Set<String> RETRY_CODES = Set.of("repeat_running");
  static final Set<String> NEVER = Set.of("coming_soon", "day_used_up", "agent_day", "rule_day");
  static final Map<String, String[]> SAYS = Map.of("no_connection", new String[] {"LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."}, "not_whole", new String[] {"Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."}, "no_key", new String[] {"There is no key.", "Put the key in LYNKOMNI_KEY."}, "bad_notice", new String[] {"This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."}, "not_this_way", new String[] {"These records cannot be used that way.", "Look at the permission's page in the documentation."}, "bad_answer", new String[] {"The answer could not be read.", "Try again. A change is safe to send again."});
  public final class PosApi { public final Records catalog = new Records("pos", "catalog", "lgmc"); public final Records orders = new Records("pos", "orders", "lgmc"); public final Records sales = new Records("pos", "sales", "lg"); public final Records shifts = new Records("pos", "shifts", "lg"); }
  public final PosApi pos = new PosApi();
  public final class AccountingApi { public final Records books = new Records("accounting", "books", "lg"); public final Records journal = new Records("accounting", "journal", "m"); public final Records reports = new Records("accounting", "reports", "r"); }
  public final AccountingApi accounting = new AccountingApi();
  public final class InvoicingApi { public final Records invoices = new Records("invoicing", "invoices", "lgm"); public final Records creditNotes = new Records("invoicing", "credit_notes", "m"); }
  public final InvoicingApi invoicing = new InvoicingApi();
  public final class CrmApi { public final Records contacts = new Records("crm", "contacts", "lgmc"); public final Records partnersRegistrations = new Records("crm", "partners.registrations", "mc"); public final Records partnersUpdates = new Records("crm", "partners.updates", "lg"); public final Records tasks = new Records("crm", "tasks", "lgm"); }
  public final CrmApi crm = new CrmApi();
  public final class StockApi { public final Records stock = new Records("stock", "stock", "lg"); public final Records holds = new Records("stock", "holds", "lgmc"); public final Records transfers = new Records("stock", "transfers", "lgm"); public final Records reorders = new Records("stock", "reorders", "m"); }
  public final StockApi stock = new StockApi();
  public final class RewardsApi { public final Records points = new Records("rewards", "points", "lgmc"); }
  public final RewardsApi rewards = new RewardsApi();
  public final class AnalyticsApi { public final Records reports = new Records("analytics", "reports", "r"); public final Records exports = new Records("analytics", "exports", "lg"); }
  public final AnalyticsApi analytics = new AnalyticsApi();
  public final class GrowthApi { public final Records campaigns = new Records("growth", "campaigns", "lg"); public final Records audiences = new Records("growth", "audiences", "lg"); }
  public final GrowthApi growth = new GrowthApi();
  public final class ChatApi { public final Records conversations = new Records("chat", "conversations", "lgmc"); public final Records messages = new Records("chat", "messages", "m"); public final Records queues = new Records("chat", "queues", "lg"); public final Records statuses = new Records("chat", "statuses", "lgm"); public final Records notices = new Records("chat", "notices", "m"); }
  public final ChatApi chat = new ChatApi();
  public final class SupportApi { public final Records tickets = new Records("support", "tickets", "lgmc"); public final Records articles = new Records("support", "articles", "lgmc"); }
  public final SupportApi support = new SupportApi();
  public final class PaymentsApi { public final Records payments = new Records("payments", "payments", "lgmc"); public final Records refunds = new Records("payments", "refunds", "mc"); }
  public final PaymentsApi payments = new PaymentsApi();
  public final class RecoveryApi { public final Records retries = new Records("recovery", "retries", "lgmc"); }
  public final RecoveryApi recovery = new RecoveryApi();
  public final class CheckoutApi { public final Records paylinks = new Records("checkout", "paylinks", "lgmc"); }
  public final CheckoutApi checkout = new CheckoutApi();
  public final class AssistantApi { public final Records assist = new Records("assistant", "assist", "m"); public final Records drafts = new Records("assistant", "drafts", "m"); }
  public final AssistantApi assistant = new AssistantApi();
  public final class CardsApi { public final Records cards = new Records("cards", "cards", "mc"); public final Records limits = new Records("cards", "limits", "mc"); public final Records statements = new Records("cards", "statements", "lg"); }
  public final CardsApi cards = new CardsApi();
  public final class DeveloperApi { public final Records apps = new Records("developer", "apps", "lgmc"); public final Records plans = new Records("developer", "plans", "lg"); }
  public final DeveloperApi developer = new DeveloperApi();
  public final class BookingsApi { public final Records availability = new Records("bookings", "availability", "lg"); public final Records bookings = new Records("bookings", "bookings", "mc"); public final Records layouts = new Records("bookings", "layouts", "lg"); }
  public final BookingsApi bookings = new BookingsApi();
  public final class EssentialsApi { public final Records purchases = new Records("essentials", "purchases", "lgmc"); }
  public final EssentialsApi essentials = new EssentialsApi();
  public final class MotionLandApi { public final Records units = new Records("motion-land", "units", "lg"); public final Records trips = new Records("motion-land", "trips", "lg"); public final Records places = new Records("motion-land", "places", "lg"); public final Records routes = new Records("motion-land", "routes", "lg"); public final Records maps = new Records("motion-land", "maps", "lg"); }
  public final MotionLandApi motionLand = new MotionLandApi();
  public final class MotionSeaApi { public final Records units = new Records("motion-sea", "units", "lg"); public final Records voyages = new Records("motion-sea", "voyages", "lg"); public final Records places = new Records("motion-sea", "places", "lg"); public final Records maps = new Records("motion-sea", "maps", "lg"); }
  public final MotionSeaApi motionSea = new MotionSeaApi();
  public final class MotionAirApi { public final Records units = new Records("motion-air", "units", "lg"); public final Records flights = new Records("motion-air", "flights", "lg"); public final Records places = new Records("motion-air", "places", "lg"); public final Records maps = new Records("motion-air", "maps", "lg"); }
  public final MotionAirApi motionAir = new MotionAirApi();
  public final class MapApi { public final Records maps = new Records("map", "maps", "lg"); public final Records places = new Records("map", "places", "lgmc"); public final Records areas = new Records("map", "areas", "lgmc"); }
  public final MapApi map = new MapApi();
  public final class TraceApi { public final Records shipments = new Records("trace", "shipments", "lgm"); public final Records proof = new Records("trace", "proof", "lg"); public final Records passes = new Records("trace", "passes", "lgmc"); }
  public final TraceApi trace = new TraceApi();
  public final class GuardApi { public final Records assets = new Records("guard", "assets", "lg"); public final Records rules = new Records("guard", "rules", "lg"); }
  public final GuardApi guard = new GuardApi();
  public final class SentryApi { public final Records alerts = new Records("sentry", "alerts", "lg"); public final Records incidents = new Records("sentry", "incidents", "lg"); }
  public final SentryApi sentry = new SentryApi();
  public final class CctvApi { public final Records cameras = new Records("cctv", "cameras", "lg"); public final Records clips = new Records("cctv", "clips", "lg"); public final Records alarms = new Records("cctv", "alarms", "lg"); }
  public final CctvApi cctv = new CctvApi();
  public final class GateApi { public final Records lanes = new Records("gate", "lanes", "lg"); public final Records passages = new Records("gate", "passages", "lg"); public final Records passes = new Records("gate", "passes", "lgm"); }
  public final GateApi gate = new GateApi();
  public final class OpsApi { public final Records apps = new Records("ops", "apps", "lg"); public final Records records = new Records("ops", "records", "lgmc"); }
  public final OpsApi ops = new OpsApi();
  public final class StorefrontApi { public final Records listings = new Records("storefront", "listings", "lgmc"); public final Records orders = new Records("storefront", "orders", "lg"); public final Records reviews = new Records("storefront", "reviews", "lg"); public final Records returns = new Records("storefront", "returns", "lg"); public final Records problems = new Records("storefront", "problems", "lg"); public final Records deliveries = new Records("storefront", "deliveries", "lgmc"); }
  public final StorefrontApi storefront = new StorefrontApi();
  public final class TranslationApi { public final Records texts = new Records("translation", "texts", "m"); }
  public final TranslationApi translation = new TranslationApi();
  public final class IdentityApi { public final Records identity = new Records("identity", "identity", "lgmc"); }
  public final IdentityApi identity = new IdentityApi();
  public final class UsernamesApi { public final Records shops = new Records("usernames", "shops", "lg"); }
  public final UsernamesApi usernames = new UsernamesApi();
  public final class DocumentsApi { public final Records files = new Records("documents", "files", "lgm"); public final Records documents = new Records("documents", "documents", "lgmc"); public final Records signatures = new Records("documents", "signatures", "mc"); }
  public final DocumentsApi documents = new DocumentsApi();
  public final class AttendanceApi { public final Records people = new Records("attendance", "people", "lgmc"); public final Records checkins = new Records("attendance", "checkins", "lg"); public final Records visitors = new Records("attendance", "visitors", "lg"); public final Records hours = new Records("attendance", "hours", "lg"); }
  public final AttendanceApi attendance = new AttendanceApi();
  public final class QueueApi { public final Records places = new Records("queue", "places", "lg"); public final Records tickets = new Records("queue", "tickets", "lgm"); public final Records waits = new Records("queue", "waits", "lg"); }
  public final QueueApi queue = new QueueApi();
  public final class SurveyApi { public final Records surveys = new Records("survey", "surveys", "lgm"); public final Records answers = new Records("survey", "answers", "lg"); public final Records results = new Records("survey", "results", "lg"); }
  public final SurveyApi survey = new SurveyApi();
  public final class ExchangeApi { public final Records rates = new Records("exchange", "rates", "lg"); public final Records quotes = new Records("exchange", "quotes", "m"); public final Records requests = new Records("exchange", "requests", "lgmc"); public final Records transfers = new Records("exchange", "transfers", "lgmc"); public final Records recipients = new Records("exchange", "recipients", "lg"); }
  public final ExchangeApi exchange = new ExchangeApi();
  public final class BetApi { public final Records shops = new Records("bet", "shops", "lg"); public final Records bets = new Records("bet", "bets", "lg"); public final Records tickets = new Records("bet", "tickets", "lg"); public final Records payouts = new Records("bet", "payouts", "lg"); public final Records referrals = new Records("bet", "referrals", "lg"); public final Records settlements = new Records("bet", "settlements", "lg"); }
  public final BetApi bet = new BetApi();
  public final class VotingApi { public final Records votes = new Records("voting", "votes", "lgm"); public final Records rolls = new Records("voting", "rolls", "mc"); public final Records results = new Records("voting", "results", "lg"); public final Records proofs = new Records("voting", "proofs", "lg"); }
  public final VotingApi voting = new VotingApi();
  public final class CheckApi { public final Records checks = new Records("check", "checks", "lgm"); public final Records codes = new Records("check", "codes", "lgmc"); public final Records helpers = new Records("check", "helpers", "m"); }
  public final CheckApi check = new CheckApi();
  public final class HrApi { public final Records staff = new Records("hr", "staff", "lgm"); public final Records leave = new Records("hr", "leave", "lgm"); }
  public final HrApi hr = new HrApi();
  public final class ProjectsApi { public final Records projects = new Records("projects", "projects", "lgmc"); public final Records tasks = new Records("projects", "tasks", "lgmc"); public final Records time = new Records("projects", "time", "lg"); }
  public final ProjectsApi projects = new ProjectsApi();
  public final class SchoolApi { public final Records classes = new Records("school", "classes", "lg"); public final Records timetable = new Records("school", "timetable", "lg"); public final Records attendance = new Records("school", "attendance", "lg"); public final Records marks = new Records("school", "marks", "lg"); public final Records fees = new Records("school", "fees", "lg"); }
  public final SchoolApi school = new SchoolApi();
  public final class AcademyApi { public final Records courses = new Records("academy", "courses", "lgm"); public final Records learners = new Records("academy", "learners", "lg"); public final Records results = new Records("academy", "results", "lg"); }
  public final AcademyApi academy = new AcademyApi();
  public final class PropertyApi { public final Records properties = new Records("property", "properties", "lg"); public final Records units = new Records("property", "units", "lg"); public final Records leases = new Records("property", "leases", "lg"); public final Records repairs = new Records("property", "repairs", "lgm"); }
  public final PropertyApi property = new PropertyApi();
  public final class JobsApi { public final Records jobs = new Records("jobs", "jobs", "lgmc"); public final Records applications = new Records("jobs", "applications", "lg"); public final Records offers = new Records("jobs", "offers", "mc"); }
  public final JobsApi jobs = new JobsApi();
  public final class DevicesApi { public final Records devices = new Records("devices", "devices", "lg"); public final Records connections = new Records("devices", "connections", "lgmc"); }
  public final DevicesApi devices = new DevicesApi();
  // </register>

  public static final class Problem extends RuntimeException {
    private static final long serialVersionUID = 1L;
    public final int status; public final String code, reason, fix, requestId; public final transient List<String> fields;
    Problem(int status, String code, String reason, String fix, List<String> fields, String requestId) { super((reason + " " + fix).strip()); this.status = status; this.code = code; this.reason = reason; this.fix = fix; this.fields = fields; this.requestId = requestId; }
    static Problem own(String code) { var s = SAYS.get(code); return new Problem(0, code, s[0], s[1], List.of(), ""); }
  }
  /** What the kit needs, all optional: the key comes from LYNKOMNI_KEY when it is not given. */
  public static final class Options {
    String key = System.getenv("LYNKOMNI_KEY"), base = "https://api.lynkomni.com", business = "", version = API_VERSION; int tries = TRIES; long timeoutMs = TIMEOUT_S * 1000L, firstWaitMs = FIRST_WAIT_MS; java.net.URI proxy; Consumer<Tried> watch; String app = ""; HttpClient http;
    private Options copy() { var c = new Options(); c.key = key; c.base = base; c.business = business; c.version = version; c.tries = tries; c.timeoutMs = timeoutMs; c.firstWaitMs = firstWaitMs; c.proxy = proxy; c.watch = watch; c.app = app; c.http = http; return c; }
    /** The name and version of your app, such as MyShop/1.2: LynkOmni sees it beside your requests. */ public Options app(String v) { app = v; return this; }
    /** Your own http client, for your own certificates or tests. It must not follow redirects: a key is never carried to another address. */ public Options http(HttpClient v) { if (v != null && v.followRedirects() != HttpClient.Redirect.NEVER) throw new IllegalArgumentException("Redirect.NEVER"); http = v; return this; }
    /** The address of a proxy, such as http://proxy.example.com:3128. Java itself sends a proxy's name and word for https only when it is started with -Djdk.http.auth.tunneling.disabledSchemes= */ public Options proxy(String v) { proxy = v == null || v.isEmpty() ? null : java.net.URI.create(v); return this; }
    /** Told of every try; it never sees the key, and it never breaks a request. */ public Options watch(Consumer<Tried> v) { watch = v; return this; }
    public Options key(String v) { key = v; return this; } public Options base(String v) { base = v.replaceAll("/+$", ""); return this; } public Options business(String v) { business = v; return this; } public Options version(String v) { version = v; return this; }
    public Options tries(int v) { tries = v; return this; } public Options timeoutMs(long v) { timeoutMs = v; return this; } public Options firstWaitMs(long v) { firstWaitMs = v; return this; }
  }

  /** One try of a request: status 0 means there was no connection. */
  public record Tried(String method, String path, int status, long ms, int attempt, String requestId) {}

  private final Options o; private final HttpClient http;
  private final Map<String, String[]> kept = Collections.synchronizedMap(new LinkedHashMap<>() { @Override protected boolean removeEldestEntry(Map.Entry<String, String[]> e) { return size() > KEPT; } });
  public LynkOmni() { this(new Options()); }
  public LynkOmni(Options o) {
    if (o.key == null || o.key.isEmpty()) throw Problem.own("no_key"); this.o = o;
    var h = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(o.timeoutMs)).followRedirects(HttpClient.Redirect.NEVER); if (o.proxy != null) h.proxy(java.net.ProxySelector.of(new java.net.InetSocketAddress(o.proxy.getHost(), o.proxy.getPort() < 0 ? 80 : o.proxy.getPort()))); http = o.http != null ? o.http : h.build();
  }
  /** The same kit with something else for one call or one business: kit.with((x) -> x.timeoutMs(5000)).pos.sales.list(). The first one stays as it was. */
  public LynkOmni with(java.util.function.UnaryOperator<Options> other) { return new LynkOmni(other.apply(o.copy())); }
  @Override public String toString() { return "LynkOmni(" + o.base + ")"; }

  /** The records of one kind, with the ways the API allows. */
  public final class Records {
    private final String api, name, ways;
    Records(String api, String name, String ways) { this.api = api; this.name = name; this.ways = ways; }
    private Map<String, Object> ask(char way, String method, String id, Map<String, ?> query, Map<String, ?> fields, String repeatKey) {
      if (ways.indexOf(way) < 0 || (id != null && Set.of("", ".", "..").contains(id))) throw Problem.own("not_this_way");
      return request(method, "/v1/" + api + "/" + name + (id == null ? "" : "/" + enc(id)), query, fields, repeatKey);
    }
    /** One page: records and next. Ask for fewer fields with Map.of("only", "id,total_minor"). */
    public Map<String, Object> list(Map<String, ?> query) { return ask('l', "GET", null, query, null, null); }
    public Map<String, Object> list() { return list(Map.of()); }
    public Map<String, Object> get(String id) { return ask('g', "GET", Objects.requireNonNull(id), Map.of(), null, null); }
    public Map<String, Object> get(String id, Map<String, ?> query) { return ask('g', "GET", Objects.requireNonNull(id), query, null, null); }
    /** A report has no list: it is read as one answer. */
    public Map<String, Object> read() { return ask('r', "GET", null, Map.of(), null, null); }
    public Map<String, Object> make(Map<String, ?> fields) { return make(fields, null); }
    public Map<String, Object> make(Map<String, ?> fields, String repeatKey) { return ask('m', "POST", null, Map.of(), fields, repeatKey); }
    public Map<String, Object> change(String id, Map<String, ?> fields) { return change(id, fields, null); }
    public Map<String, Object> change(String id, Map<String, ?> fields, String repeatKey) { return ask('c', "PATCH", Objects.requireNonNull(id), Map.of(), fields, repeatKey); }
    /** Every record, page after page. */
    @SuppressWarnings("unchecked") public void each(Map<String, ?> query, Consumer<Map<String, Object>> take) {
      var q = new HashMap<String, Object>(query);
      while (true) { var page = list(q); for (var r : (List<Object>) page.get("records")) take.accept((Map<String, Object>) r); var next = page.get("next"); if (next == null || next.equals(q.get("after"))) return; q.put("after", next); }
    }
    public void each(Consumer<Map<String, Object>> take) { each(Map.of(), take); }
  }
  private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20"); }

  /** One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice. */
  @SuppressWarnings("unchecked") public Map<String, Object> request(String method, String path, Map<String, ?> query, Map<String, ?> fields, String repeatKey) {
    var q = new TreeMap<String, Object>(); if (!o.business.isEmpty()) q.put("business", o.business); q.putAll(query == null ? Map.of() : query); q.values().removeIf(Objects::isNull);
    var at = new StringJoiner("&"); q.forEach((k, v) -> at.add(enc(k) + "=" + enc(String.valueOf(v)))); var url = o.base + path + (q.isEmpty() ? "" : "?" + at); var get = method.equals("GET"); var old = get ? kept.get(url) : null;
    var b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(o.timeoutMs)).header("Authorization", "Bearer " + o.key).header("LynkOmni-Version", o.version).header("User-Agent", "lynkomni-java/" + KIT_VERSION + (o.app.isEmpty() ? "" : " " + o.app.replaceAll("[^ -~]", ""))); if (o.proxy != null && o.proxy.getUserInfo() != null) b.header("Proxy-Authorization", "Basic " + Base64.getEncoder().encodeToString(o.proxy.getUserInfo().getBytes(StandardCharsets.UTF_8)));
    if (fields != null) b.header("Content-Type", "application/json"); if (!get) b.header("Idempotency-Key", repeatKey == null ? UUID.randomUUID().toString() : repeatKey); if (old != null) b.header("If-None-Match", old[0]);
    var req = b.method(method, fields == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(write(fields))).build();
    for (int n = 1; ; n++) {
      Problem problem; String told = "", id = ""; int got = 0; long began = System.nanoTime();
      try {
        var r = http.send(req, HttpResponse.BodyHandlers.ofString()); int status = r.statusCode(); got = status; id = r.headers().firstValue("Request-Id").orElse(""); told = r.headers().firstValue("Retry-After").orElse("");
        if (status == 304 && old != null) return (Map<String, Object>) parse(old[1]);
        Object v = null; try { v = parse(r.body()); } catch (IllegalArgumentException e) { /* said below */ }
        if (status < 300 && v instanceof Map) { var mark = r.headers().firstValue("ETag"); if (get && mark.isPresent()) { kept.remove(url); kept.put(url, new String[] {mark.get(), r.body()}); } return (Map<String, Object>) v; }
        var e = v instanceof Map<?, ?> m && m.get("error") instanceof Map<?, ?> x ? (Map<String, Object>) x : Map.<String, Object>of(); var f = new ArrayList<String>(); if (e.get("fields") instanceof List<?> l) l.forEach((x) -> f.add(String.valueOf(x)));
        problem = status < 300 ? Problem.own("bad_answer") : new Problem(status, String.valueOf(e.getOrDefault("code", "refused")), String.valueOf(e.getOrDefault("message", "The answer was " + status + ".")), String.valueOf(e.getOrDefault("fix", "")), f, String.valueOf(e.getOrDefault("request_id", r.headers().firstValue("Request-Id").orElse(""))));
      } catch (IOException e) { problem = Problem.own("no_connection"); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw Problem.own("no_connection"); }
      finally { if (o.watch != null) try { o.watch.accept(new Tried(method, path, got, (System.nanoTime() - began) / 1_000_000, n, id)); } catch (RuntimeException e) { /* a watcher never breaks a request */ } }
      boolean again = !NEVER.contains(problem.code) && (problem.status == 0 || RETRY.contains(problem.status) || RETRY_CODES.contains(problem.code)); long wait = told.matches("[0-9]{1,9}") ? Long.parseLong(told) : -1;
      if (!again || n >= o.tries || wait > TOLD_WAIT_S) throw problem;
      try { Thread.sleep(wait >= 0 ? wait * 1000 : (long) (Math.min(LONGEST_WAIT_MS, o.firstWaitMs << (n - 1)) * (0.5 + ThreadLocalRandom.current().nextDouble() / 2))); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw problem; }
    }
  }

  /** Changes made without a connection, kept in one file and sent later in their order, each only once. */
  public Outbox outbox(Path file) { return new Outbox(file); }
  public final class Outbox {
    private final Path file; Outbox(Path file) { this.file = file; }
    @SuppressWarnings("unchecked") private Map<String, List<Map<String, Object>>> load() throws IOException {
      if (Files.exists(file)) return (Map<String, List<Map<String, Object>>>) (Map<?, ?>) (Map<String, Object>) parse(Files.readString(file));
      var d = new LinkedHashMap<String, List<Map<String, Object>>>(); d.put("waiting", new ArrayList<>()); d.put("refused", new ArrayList<>()); return d;
    }
    private void keep(Map<String, ?> d) throws IOException {
      var next = Path.of(file + ".new"); Files.deleteIfExists(next); try { Files.createFile(next, java.nio.file.attribute.PosixFilePermissions.asFileAttribute(java.nio.file.attribute.PosixFilePermissions.fromString("rw-------"))); } catch (UnsupportedOperationException e) { Files.createFile(next); }
      Files.writeString(next, write(d)); try (var c = FileChannel.open(next, StandardOpenOption.WRITE)) { c.force(true); } Files.move(next, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }
    /** Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered. */
    public synchronized String put(String method, String path, Map<String, ?> fields) throws IOException { write(fields); var d = load(); var repeat = UUID.randomUUID().toString(); var x = new LinkedHashMap<String, Object>(); x.put("method", method); x.put("path", path); x.put("fields", fields); x.put("repeat", repeat); d.get("waiting").add(x); keep(d); return repeat; }
    public List<Map<String, Object>> waiting() throws IOException { return load().get("waiting"); }
    public List<Map<String, Object>> refused() throws IOException { return load().get("refused"); }
    /** Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason. */
    @SuppressWarnings("unchecked") public synchronized Map<String, Object> send() throws IOException {
      var accepted = new ArrayList<Object>(); var d = load();
      while (!d.get("waiting").isEmpty()) {
        var x = d.get("waiting").get(0);
        try { accepted.add(Map.of("repeat", x.get("repeat"), "answer", request((String) x.get("method"), (String) x.get("path"), Map.of(), (Map<String, Object>) x.get("fields"), (String) x.get("repeat")))); }
        catch (Problem e) { if (e.status == 0 || e.status == 401 || e.status == 402 || e.status == 429 || e.status >= 500) break; var no = new LinkedHashMap<>(x); no.put("code", e.code); no.put("why", e.getMessage()); d.get("refused").add(no); }
        d.get("waiting").remove(0); keep(d);
      }
      return Map.of("accepted", accepted, "waiting", (long) d.get("waiting").size(), "refused", (long) d.get("refused").size());
    }
  }

  /** Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON. */
  public static boolean trusted(String secret, String header, byte[] body, long now) {
    String t = null; for (var p : (header == null ? "" : header).split(",")) if (p.startsWith("t=")) { t = p.substring(2); break; }
    if (t == null || !t.matches("[0-9]{1,15}") || Math.abs(now - Long.parseLong(t)) > TOLERANCE_S) return false;
    try {
      var mac = javax.crypto.Mac.getInstance("HmacSHA256"); mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256")); mac.update((Long.parseLong(t) + ".").getBytes(StandardCharsets.UTF_8)); var want = HexFormat.of().formatHex(mac.doFinal(body)).getBytes(StandardCharsets.UTF_8);
      for (var p : header.split(",")) if (p.startsWith("v1=") && MessageDigest.isEqual(p.substring(3).getBytes(StandardCharsets.UTF_8), want)) return true; return false;
    } catch (java.security.GeneralSecurityException e) { throw new IllegalStateException(e); }
  }
  /** A signature as LynkOmni makes it, for your own tests: send your server a notice with this header. */
  public static String sign(String secret, byte[] body, long now) {
    try { var mac = javax.crypto.Mac.getInstance("HmacSHA256"); mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256")); mac.update((now + ".").getBytes(StandardCharsets.UTF_8)); return "t=" + now + ",v1=" + HexFormat.of().formatHex(mac.doFinal(body)); } catch (java.security.GeneralSecurityException e) { throw new IllegalStateException(e); }
  }
  /** The notice itself, once its signature is right. */
  @SuppressWarnings("unchecked") public static Map<String, Object> notice(String secret, String header, byte[] body, long now) { if (!trusted(secret, header, body, now)) throw Problem.own("bad_notice"); return (Map<String, Object>) parse(new String(body, StandardCharsets.UTF_8)); }

  // ---- JSON with whole numbers only: a number that is not whole is refused when it is sent and kept as text when it is read
  static String write(Object v) { var b = new StringBuilder(); write(v, b); return b.toString(); }
  private static void write(Object v, StringBuilder b) {
    if (v == null || v instanceof Boolean) b.append(v);
    else if (v instanceof Long || v instanceof Integer || v instanceof Short || v instanceof Byte) { long n = ((Number) v).longValue(); if (Math.abs(n) > (1L << 53) - 1) throw Problem.own("not_whole"); b.append(n); }
    else if (v instanceof Number) throw Problem.own("not_whole");
    else if (v instanceof Map<?, ?> m) { b.append('{'); boolean first = true; for (var e : m.entrySet()) { if (!first) b.append(','); first = false; text(String.valueOf(e.getKey()), b); b.append(':'); write(e.getValue(), b); } b.append('}'); }
    else if (v instanceof Iterable<?> l) { b.append('['); boolean first = true; for (var x : l) { if (!first) b.append(','); first = false; write(x, b); } b.append(']'); }
    else text(v.toString(), b);
  }
  private static void text(String s, StringBuilder b) { b.append('"'); for (char c : s.toCharArray()) { if (c == '"' || c == '\\') b.append('\\').append(c); else if (c < 32) b.append(String.format("\\u%04x", (int) c)); else b.append(c); } b.append('"'); }
  static Object parse(String s) { var p = new Reader(s); var v = p.value(0); p.space(); if (p.i != s.length()) throw new IllegalArgumentException("JSON"); return v; }
  private static final class Reader {
    final String s; int i; Reader(String s) { this.s = s; }
    void space() { while (i < s.length() && " \t\r\n".indexOf(s.charAt(i)) >= 0) i++; }
    char next() { if (i >= s.length()) throw new IllegalArgumentException("JSON"); return s.charAt(i++); }
    void want(String w) { if (!s.startsWith(w, i)) throw new IllegalArgumentException("JSON"); i += w.length(); }
    Object value(int deep) {
      if (deep > 200) throw new IllegalArgumentException("JSON"); space(); char c = next();
      switch (c) {
        case '{': { var m = new LinkedHashMap<String, Object>(); space(); if (i < s.length() && s.charAt(i) == '}') { i++; return m; } while (true) { space(); want("\""); var k = string(); space(); want(":"); m.put(k, value(deep + 1)); space(); c = next(); if (c == '}') return m; if (c != ',') throw new IllegalArgumentException("JSON"); } }
        case '[': { var l = new ArrayList<Object>(); space(); if (i < s.length() && s.charAt(i) == ']') { i++; return l; } while (true) { l.add(value(deep + 1)); space(); c = next(); if (c == ']') return l; if (c != ',') throw new IllegalArgumentException("JSON"); } }
        case '"': return string();
        case 't': want("rue"); return true;
        case 'f': want("alse"); return false;
        case 'n': want("ull"); return null;
        default: { int from = i - 1; while (i < s.length() && "+-.eE0123456789".indexOf(s.charAt(i)) >= 0) i++; var n = s.substring(from, i); if (n.matches("-?(0|[1-9][0-9]*)")) { var big = new BigInteger(n); return big.bitLength() < 64 ? (Object) big.longValue() : n; } if (n.matches("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?")) return n; throw new IllegalArgumentException("JSON"); }
      }
    }
    String string() {
      var b = new StringBuilder();
      while (true) { char c = next(); if (c == '"') return b.toString(); if (c < 32) throw new IllegalArgumentException("JSON"); if (c != '\\') { b.append(c); continue; } c = next(); int k = "\"\\/bfnrt".indexOf(c); if (k >= 0) b.append("\"\\/\b\f\n\r\t".charAt(k)); else if (c == 'u' && i + 4 <= s.length()) { try { b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); } catch (NumberFormatException e) { throw new IllegalArgumentException("JSON"); } i += 4; } else throw new IllegalArgumentException("JSON"); }
    }
  }
}
