import java.util.*;

/** Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit. */
class Sales {
  public static void main(String[] args) {
    var kit = new LynkOmni(new LynkOmni.Options().base(System.getenv().getOrDefault("LYNKOMNI_BASE", "https://api.lynkomni.com")));
    var sums = new TreeMap<String, long[]>();
    kit.pos.sales.each(args.length > 0 ? Map.of("from", args[0]) : Map.of(), (sale) -> {
      if ((Boolean) sale.get("voided")) return;
      var sum = sums.computeIfAbsent((String) sale.get("currency"), (currency) -> new long[2]);
      sum[0] += 1;
      sum[1] += (Long) sale.get("total_minor");
    });
    sums.forEach((currency, sum) -> System.out.println(currency + ": " + sum[0] + " sales, " + sum[1] + " in the smallest unit"));
  }
}
