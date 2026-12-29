// Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once.
import { createServer } from "node:http";
import { LynkOmniError, notice } from "./lynkomni.mjs";

const port = Number(process.env.PORT || 4242), seen = new Set();
createServer(async (request, response) => {
  const parts = [];
  for await (const part of request) parts.push(part);
  let told;
  try {
    told = notice(process.env.LYNKOMNI_SECRET ?? "", request.headers["lynkomni-signature"], Buffer.concat(parts).toString("utf8"));
  } catch (error) {
    if (!(error instanceof LynkOmniError)) throw error;
    console.log("Refused: not signed by LynkOmni");
    return response.writeHead(400).end();
  }
  response.writeHead(204).end();
  if (seen.has(told.id)) return;
  seen.add(told.id);
  console.log(`New: ${told.type}`); // your own work starts here
}).listen(port, "localhost", () => console.log(`Listening at http://localhost:${port}/notices`));
