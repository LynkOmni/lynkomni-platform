// Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once.
using System.Net;
using LynkOmni;

var port = Environment.GetEnvironmentVariable("PORT") ?? "4242";
var secret = Environment.GetEnvironmentVariable("LYNKOMNI_SECRET") ?? "";
var seen = new HashSet<string>();
var server = new HttpListener { Prefixes = { $"http://localhost:{port}/" } };
server.Start();
Console.WriteLine($"Listening at http://localhost:{port}/notices");
while (true) {
  var call = await server.GetContextAsync();
  using var body = new MemoryStream();
  await call.Request.InputStream.CopyToAsync(body);
  try {
    var told = Notices.Read(secret, call.Request.Headers["LynkOmni-Signature"], body.ToArray());
    call.Response.StatusCode = 204;
    call.Response.Close();
    if (seen.Add(told["id"]!.GetValue<string>())) Console.WriteLine($"New: {told["type"]}"); // your own work starts here
  } catch (LynkOmniException) {
    Console.WriteLine("Refused: not signed by LynkOmni");
    call.Response.StatusCode = 400;
    call.Response.Close();
  }
}
