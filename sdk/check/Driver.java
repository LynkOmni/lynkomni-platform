import java.io.*; import java.nio.charset.StandardCharsets; import java.nio.file.Path; import java.util.*;
class Driver {
  static LynkOmni kit;
  static String camel(String s) { var b = new StringBuilder(); for (var w : s.split("[._-]")) b.append(b.length() == 0 ? w : w.substring(0, 1).toUpperCase() + w.substring(1)); return b.toString(); }
  static LynkOmni.Records rec(Map<String, Object> c) throws Exception { var a = LynkOmni.class.getField(camel((String) c.get("api"))).get(kit); return (LynkOmni.Records) a.getClass().getField(camel((String) c.get("rec"))).get(a); }
  @SuppressWarnings("unchecked") static Object run(Map<String, Object> c) throws Exception {
    var q = (Map<String, Object>) Objects.requireNonNullElse(c.get("query"), Map.of()); var f = (Map<String, Object>) c.get("fields"); var file = c.get("file") == null ? null : Path.of((String) c.get("file")); var body = String.valueOf(c.get("body")).getBytes(StandardCharsets.UTF_8);
    return switch ((String) c.get("op")) {
      case "list" -> rec(c).list(q); case "get" -> rec(c).get((String) c.get("id"), q); case "read" -> rec(c).read(); case "make" -> rec(c).make(f, (String) c.get("repeat")); case "change" -> rec(c).change((String) c.get("id"), f, (String) c.get("repeat"));
      case "each" -> { var ids = new ArrayList<Object>(); rec(c).each(q, (r) -> ids.add(r.get("id"))); yield ids; }
      case "float" -> rec(c).make(Map.of("price_minor", 1.5)); case "big" -> rec(c).make(Map.of("lines", List.of(Map.of("n", 1L << 53))));
      case "put" -> kit.outbox(file).put((String) c.get("method"), (String) c.get("path"), f); case "send" -> kit.outbox(file).send(); case "box" -> Map.of("waiting", kit.outbox(file).waiting(), "refused", kit.outbox(file).refused());
      case "trusted" -> LynkOmni.trusted((String) c.get("secret"), (String) c.get("header"), body, (Long) c.get("now")); case "notice" -> LynkOmni.notice((String) c.get("secret"), (String) c.get("header"), body, (Long) c.get("now")); case "show" -> kit.toString();
      case "many" -> { int n = ((Long) c.get("n")).intValue(); var l = new ArrayList<Thread>(); var ok = new java.util.concurrent.atomic.AtomicInteger(); for (int i = 0; i < n; i++) { var t = new Thread(() -> { try { rec(c).list(q); ok.incrementAndGet(); } catch (Exception e) { throw new RuntimeException(e); } }); t.start(); l.add(t); } for (var t : l) t.join(); yield ok.get(); }
      case "sign" -> LynkOmni.sign((String) c.get("secret"), body, (Long) c.get("now")); case "raw" -> kit.request((String) c.get("method"), (String) c.get("path"), q, f, null); case "proxied" -> ((List<?>) kit.with((x) -> x.proxy((String) c.get("proxy"))).pos.sales.list().get("records")).size();
      case "own" -> { var n = new java.util.concurrent.atomic.AtomicInteger(); var own = java.net.http.HttpClient.newBuilder().proxy(new java.net.ProxySelector() { public List<java.net.Proxy> select(java.net.URI u) { n.incrementAndGet(); return List.of(java.net.Proxy.NO_PROXY); } public void connectFailed(java.net.URI u, java.net.SocketAddress a, IOException e) {} }).version(java.net.http.HttpClient.Version.HTTP_1_1).build(); var r = ((List<?>) kit.with((x) -> x.app((String) c.get("app")).http(own)).pos.sales.list().get("records")).size(); yield List.of(n.get(), r); }
      case "watched" -> { var l = new ArrayList<Object>(); var k = kit.with((x) -> x.business((String) c.get("business")).tries(((Long) c.get("tries")).intValue()).watch((t) -> { l.add(List.of(t.method(), t.path(), t.status(), t.attempt(), !t.requestId().isEmpty(), t.ms() >= 0)); throw new IllegalStateException("a watcher that breaks"); })); try { k.pos.sales.list(); } catch (LynkOmni.Problem e) { /* seen by the watcher */ } yield l; }
      default -> throw new IllegalArgumentException();
    };
  }
  @SuppressWarnings("unchecked") public static void main(String[] a) throws Exception {
    var E = System.getenv(); var o = new LynkOmni.Options().base(E.get("BASE")).business(E.getOrDefault("BUSINESS", "")); if (!E.getOrDefault("TRIES", "").isEmpty()) o.tries(Integer.parseInt(E.get("TRIES"))); if (!E.getOrDefault("FIRST_WAIT", "").isEmpty()) o.firstWaitMs(Long.parseLong(E.get("FIRST_WAIT"))); if (!E.getOrDefault("TIMEOUT_MS", "").isEmpty()) o.timeoutMs(Long.parseLong(E.get("TIMEOUT_MS")));
    kit = new LynkOmni(o); var in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); var out = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8); String line;
    while ((line = in.readLine()) != null) {
      var r = new LinkedHashMap<String, Object>();
      try { r.put("ok", run((Map<String, Object>) LynkOmni.parse(line))); } catch (LynkOmni.Problem e) { var s = new StringWriter(); e.printStackTrace(new PrintWriter(s)); r.put("error", new LinkedHashMap<>(Map.of("status", e.status, "code", e.code, "message", e.reason, "fix", e.fix, "fields", e.fields, "request_id", e.requestId, "text", s.toString()))); }
      out.println(LynkOmni.write(r));
    }
  }
}
