# Ready-made kits

There is a kit for each of these languages. It needs no other package.

| Code language | Needs | File |
|---|---|---|
| C# | .NET 8 | /developers/sdks/csharp/LynkOmni.cs |
| Go | Go 1.24 | /developers/sdks/go/lynkomni.go /developers/sdks/go/go.mod |
| Java | Java 17 | /developers/sdks/java/LynkOmni.java |
| JavaScript | Node.js 20 | /developers/sdks/javascript/lynkomni.mjs /developers/sdks/javascript/lynkomni.d.mts |
| PHP | PHP 8.1 | /developers/sdks/php/lynkomni.php |
| Python | Python 3.10 | /developers/sdks/python/lynkomni.py /developers/sdks/python/lynkomni.pyi |
| Ruby | Ruby 3.0 | /developers/sdks/ruby/lynkomni.rb |

Use a kit on a server or a till, never in a page or app your customers have in their hands. The key is a secret.

```
import { LynkOmni } from "./lynkomni.mjs";

const kit = new LynkOmni();
for await (const product of kit.pos.catalog.each()) console.log(product.name, product.price_minor);
console.log((await kit.pos.catalog.make({ name: "Sample soap", price_minor: 1500 })).id);
```

Start from a small project that already works. Its folder holds the kit, the program and your practice key.

```
lynkdev sample invoice javascript
cd lynk-invoice-javascript
lynkdev run node invoice.mjs
```

Open that folder in your code editor. The practice shop and your program start together from there.

There is also an extension for your code editor. It shows each request of your program and marks a key written in code.

```
code --install-extension lynkomni.vsix

https://lynkomni.com/developers/editor/README.md
```

The kit tries again when the connection breaks, and never makes the same change twice.

Without internet, put a change in the outbox. It is sent later, in order and only once.

```
import { LynkOmni } from "./lynkomni.mjs";

const kit = new LynkOmni();
const box = kit.outbox("changes.json");
box.put("POST", "/v1/pos/catalog", { name: "Sample soap", price_minor: 1500 });
const sent = await box.send();
console.log(sent.accepted.length, sent.waiting, sent.refused);
```

You can set a proxy, another time limit for one call, and a function that is told of every try.

```
import { LynkOmni } from "./lynkomni.mjs";

const kit = new LynkOmni({
  proxy: process.env.MY_PROXY ?? "",
  watch: (tried) => console.log(tried.method, tried.path, tried.status, tried.ms, "ms"),
});
const page = await kit.with({ timeoutMs: 5000, tries: 2 }).pos.catalog.list();
console.log(page.records.length);
```

Read next: https://lynkomni.com/developers/docs/keys.md https://lynkomni.com/developers/docs/numbers.md https://lynkomni.com/developers/docs/repeat.md
