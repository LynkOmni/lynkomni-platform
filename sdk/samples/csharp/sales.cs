// Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit.
using LynkOmni;

var kit = new LynkOmniClient(new() { Base = Environment.GetEnvironmentVariable("LYNKOMNI_BASE") ?? "https://api.lynkomni.com" });
var since = args.Length > 0 ? new Dictionary<string, string> { ["from"] = args[0] } : new();
var sums = new SortedDictionary<string, (long Sales, long Total)>(StringComparer.Ordinal);
await foreach (var sale in kit.Pos.Sales.EachAsync(since)) {
  if (sale["voided"]!.GetValue<bool>()) continue;
  var currency = sale["currency"]!.GetValue<string>();
  var sum = sums.GetValueOrDefault(currency);
  sums[currency] = (sum.Sales + 1, sum.Total + sale["total_minor"]!.GetValue<long>());
}
foreach (var (currency, sum) in sums) Console.WriteLine($"{currency}: {sum.Sales} sales, {sum.Total} in the smallest unit");
