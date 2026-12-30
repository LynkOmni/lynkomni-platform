import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.ConcurrentHashMap;

/** Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once. */
class Notices {
  public static void main(String[] args) throws Exception {
    var port = Integer.parseInt(System.getenv().getOrDefault("PORT", "4242"));
    var secret = System.getenv().getOrDefault("LYNKOMNI_SECRET", "");
    var seen = ConcurrentHashMap.<Object>newKeySet();
    var server = HttpServer.create(new InetSocketAddress("localhost", port), 0);
    server.createContext("/notices", (call) -> {
      try (call) {
        var body = call.getRequestBody().readAllBytes();
        var told = LynkOmni.notice(secret, call.getRequestHeaders().getFirst("LynkOmni-Signature"), body, System.currentTimeMillis() / 1000);
        call.sendResponseHeaders(204, -1);
        if (seen.add(told.get("id"))) System.out.println("New: " + told.get("type")); // your own work starts here
      } catch (LynkOmni.Problem no) {
        System.out.println("Refused: not signed by LynkOmni");
        call.sendResponseHeaders(400, -1);
      }
    });
    server.start();
    System.out.println("Listening at http://localhost:" + port + "/notices");
  }
}
