# Orders from your ads, on your own website

LynkAds shows which of your ads brought an order. For your own website it needs one small file that you put there yourself. LynkOmni's own pages never carry it.

## 1. Add the file to every page

```html
<script src="https://lynkomni.com/developers/orders/lynk-orders.js" integrity="sha384-iSBeRWNZgwXzTjK2Mrak5NpWpPqQgCb6ntFMtWCkoAT/4522Y6Ywo5TZGUOe7Rzn" crossorigin="anonymous" data-site="your code" defer></script>
```

Your code is in LynkAds, under "Sales on my website".

## 2. Ask your visitor

Ask in your own words, beside your other questions about cookies. Yes and No must be as easy as each other.

```js
document.querySelector("#yes").onclick = () => lynkOrders.yes();
document.querySelector("#no").onclick = () => lynkOrders.no();
```

Without a yes, nothing is kept and nothing is sent. The answer holds until your visitor says no: call `lynkOrders.no()` whenever they change their mind.

## 3. Say when an order is paid

On the page after a paid order. The value is in the smallest units of the currency: 4500 is 45.00 dollars, or 4,500 francs.

```js
lynkOrders.order({ id: "1001", value: 4500, currency: "XAF" });
```

## If something else counts for you

An account opened, something put in the basket, a form sent or a call asked for. Give each one your own number, never a name, an email address or a phone number.

```js
lynkOrders.did("sign_up", "7001");
lynkOrders.did("basket", "7002");
lynkOrders.did("form", "7003");
lynkOrders.did("call", "7004");
```

Then choose in LynkAds, for each ad, which of them is its result. Your server can say the same with `"what": "sign_up"` beside the number.

## Better: from your own server

A browser can be closed too early, and anybody can call a page. Your server can say the same, and it can also say when an order comes back.

Send it only from your server, with the secret key from LynkAds. Never put that key in a web page.

```
POST https://api.lynkomni.com/ads/orders
Authorization: Bearer <your secret key>
Content-Type: application/json

{"id": "1001", "state": "paid", "value": 4500, "currency": "XAF", "ad": "<lynkOrders.code()>", "yes": true}
```

`state` is `paid`, `returned` or `cancelled`. For a part that comes back, send `paid` again with the value that is left. `ad` may stay empty. Leave it out when your visitor did not say yes; the order then counts without an ad.

Once your server is connected, an order that only the page told us about waits until your server says it too. The same number is always one order.

## What it does not do

- It never learns who your visitor is, and nobody gets a number to follow.
- An ad seen on a phone and an order made on a computer are not joined. LynkAds shows that order without an ad and guesses nothing.
- It sets no cookie. In the browser it keeps the ad's code, the day and the last five order numbers, on your website only. The code goes after 30 days.
