// Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once.
using LynkOmni;

var customer = args.Length > 0 ? args[0] : "sample-4";
var amount = args.Length > 1 ? long.Parse(args[1]) : 1500;
var kit = new LynkOmniClient(new() { Base = Environment.GetEnvironmentVariable("LYNKOMNI_BASE") ?? "https://api.lynkomni.com" });
var box = kit.Outbox("waiting.json");
var before = box.Refused.Count;
box.Put("POST", "/v1/invoicing/invoices", new { customer, lines = new[] { new { quantity_thousandths = 1000, unit_minor = amount } } });
var sent = await box.SendAsync();
foreach (var done in sent.Accepted) Console.WriteLine($"Made {done.Answer["number"]}: {done.Answer["total_minor"]} {done.Answer["currency"]}");
foreach (var no in box.Refused.Skip(before)) Console.WriteLine($"Refused: {no!["why"]}");
if (sent.Waiting > 0) Console.WriteLine($"No internet. Kept, and sent next time: {sent.Waiting}");
