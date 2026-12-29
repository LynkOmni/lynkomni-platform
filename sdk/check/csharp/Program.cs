using System; using System.Collections.Generic; using System.Linq; using System.Text; using System.Text.Json.Nodes; using System.Threading.Tasks; using LynkOmni;
string E(string k) => Environment.GetEnvironmentVariable(k) ?? ""; string Camel(string s) => string.Concat(s.Split('.', '_', '-').Select((w) => char.ToUpperInvariant(w[0]) + w[1..])); JsonNode Copy(JsonNode n) => JsonNode.Parse(n.ToJsonString())!;
var kit = new LynkOmniClient(new() { Base = E("BASE"), Business = E("BUSINESS"), Tries = E("TRIES") == "" ? Kit.Tries : int.Parse(E("TRIES")), FirstWait = TimeSpan.FromMilliseconds(E("FIRST_WAIT") == "" ? Kit.FirstWaitMs : int.Parse(E("FIRST_WAIT"))), Timeout = TimeSpan.FromMilliseconds(E("TIMEOUT_MS") == "" ? 30000 : int.Parse(E("TIMEOUT_MS"))) });
Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
while (Console.ReadLine() is { } line) {
  JsonObject c = JsonNode.Parse(line)!.AsObject(); string S(string k) => c[k]?.GetValue<string>() ?? ""; var q = (c["query"] as JsonObject)?.ToDictionary((x) => x.Key, (x) => x.Value!.GetValue<string>()) ?? new(); object F() => c["fields"]!; var body = Encoding.UTF8.GetBytes(S("body")); var box = c["file"] is null ? null : kit.Outbox(S("file")); var rep = c["repeat"]?.GetValue<string>();
  Records R() { var a = typeof(LynkOmniClient).GetProperty(Camel(S("api")))!.GetValue(kit)!; return (Records)a.GetType().GetProperty(Camel(S("rec")))!.GetValue(a)!; }
  async Task<JsonNode?> Run() {
    switch (S("op")) {
      case "list": return await R().ListAsync(q); case "get": return await R().GetAsync(S("id"), q); case "read": return await R().ReadAsync(q); case "make": return await R().MakeAsync(F(), rep); case "change": return await R().ChangeAsync(S("id"), F(), rep);
      case "each": { var ids = new JsonArray(); await foreach (var r in R().EachAsync(q)) ids.Add(Copy(r["id"]!)); return ids; }
      case "float": return await R().MakeAsync(new { price_minor = 1.5 }); case "big": return await R().MakeAsync(new { lines = new[] { new { n = 1L << 53 } } });
      case "put": return box!.Put(S("method"), S("path"), F()); case "send": { var s = await box!.SendAsync(); return new JsonObject { ["accepted"] = new JsonArray(s.Accepted.Select((x) => (JsonNode)new JsonObject { ["repeat"] = x.Repeat, ["answer"] = Copy(x.Answer) }).ToArray()), ["waiting"] = s.Waiting, ["refused"] = s.Refused }; }
      case "box": return new JsonObject { ["waiting"] = Copy(box!.Waiting), ["refused"] = Copy(box.Refused) }; case "trusted": return Notices.Trusted(S("secret"), S("header"), body, c["now"]!.GetValue<long>()); case "notice": return Notices.Read(S("secret"), S("header"), body, c["now"]!.GetValue<long>());
      case "show": return kit.ToString() + System.Text.Json.JsonSerializer.Serialize(new LynkOmniOptions { Key = E("LYNKOMNI_KEY") }); case "sign": return Notices.Sign(S("secret"), body, c["now"]!.GetValue<long>()); case "raw": return await kit.RequestAsync(S("method"), S("path"), q, c["fields"]); case "proxied": return (await kit.With((x) => x with { Proxy = S("proxy") }).Pos.Sales.ListAsync())["records"]!.AsArray().Count;
      case "own": { var own = new Counted(); var r = (await kit.With((x) => x with { App = S("app"), Http = new(own) }).Pos.Sales.ListAsync())["records"]!.AsArray().Count; return new JsonArray(own.N, r); }
      case "watched": { var l = new JsonArray(); var k = kit.With((x) => x with { Business = S("business"), Tries = c["tries"]!.GetValue<int>(), Watch = (t) => { l.Add(new JsonArray(t.Method, t.Path, t.Status, t.Try, t.RequestId != "", t.Ms >= 0)); throw new InvalidOperationException("a watcher that breaks"); } }); try { await k.Pos.Sales.ListAsync(); } catch (LynkOmniException) { /* seen by the watcher */ } return l; }
      case "many": return (await Task.WhenAll(Enumerable.Range(0, c["n"]!.GetValue<int>()).Select((_) => R().ListAsync(q)))).Length; default: throw new ArgumentException(S("op"));
    }
  }
  JsonObject said; try { said = new() { ["ok"] = await Run() }; } catch (LynkOmniException e) { said = new() { ["error"] = new JsonObject { ["status"] = e.Status, ["code"] = e.Code, ["message"] = e.Reason, ["fix"] = e.Fix, ["fields"] = new JsonArray(e.Fields.Select((x) => (JsonNode)x).ToArray()), ["request_id"] = e.RequestId, ["text"] = e.ToString() } }; }
  Console.WriteLine(said.ToJsonString()); Console.Out.Flush();
}
sealed class Counted : System.Net.Http.DelegatingHandler { public int N; public Counted() : base(new System.Net.Http.SocketsHttpHandler { UseProxy = false }) { } protected override Task<System.Net.Http.HttpResponseMessage> SendAsync(System.Net.Http.HttpRequestMessage q, System.Threading.CancellationToken stop) { N++; return base.SendAsync(q, stop); } }
