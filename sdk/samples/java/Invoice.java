import java.nio.file.Path;
import java.util.*;

/** Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once. */
class Invoice {
  @SuppressWarnings("unchecked") public static void main(String[] args) throws Exception {
    var customer = args.length > 0 ? args[0] : "sample-4";
    var amount = args.length > 1 ? Long.parseLong(args[1]) : 1500L;
    var kit = new LynkOmni(new LynkOmni.Options().base(System.getenv().getOrDefault("LYNKOMNI_BASE", "https://api.lynkomni.com")));
    var box = kit.outbox(Path.of("waiting.json"));
    var before = box.refused().size();
    box.put("POST", "/v1/invoicing/invoices", Map.of("customer", customer, "lines", List.of(Map.of("quantity_thousandths", 1000L, "unit_minor", amount))));
    var sent = box.send();
    for (var done : (List<Map<String, Object>>) sent.get("accepted")) {
      var invoice = (Map<String, Object>) done.get("answer");
      System.out.println("Made " + invoice.get("number") + ": " + invoice.get("total_minor") + " " + invoice.get("currency"));
    }
    for (var no : box.refused().subList(before, box.refused().size())) System.out.println("Refused: " + no.get("why"));
    if ((Long) sent.get("waiting") > 0) System.out.println("No internet. Kept, and sent next time: " + sent.get("waiting"));
  }
}
