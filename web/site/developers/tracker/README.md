# A LynkOmni tracker on your own page

Your customer follows an order, a delivery, a repair or a return on your website, in your website's own look.

## Add it

1. On your own server, ask the API for the tracker with your key, and pass on only the `tracker` part:

   ```
   GET https://api.lynkomni.com/v1/pos/tracking/ORDER
   ```

   Check first that the customer may see this order. Your key stays on your server.

2. Put the tracker where you want it. `src` is the address on your own server:

   ```html
   <lynk-tracker src="/my-orders/1042/tracker"></lynk-tracker>
   ```

3. Add the file once, before `</body>`, in the language of your page:

   ```html
   <script src="https://lynkomni.com/developers/tracker/lynk-tracker.en.js" integrity="sha384-F4n6dvgHu3KEwHQP0/Rv2bq2Ap1Te8MkZd6hrsSAchCZJ/9qZn5VbW+fGyFmzBAC" crossorigin="anonymous" defer></script>
   ```

   For another language, change `en` in the address and take its fingerprint from `integrity.json` beside the file. All languages: `am`, `ar`, `be`, `bg`, `bn`, `bs`, `ckb`, `de`, `el`, `en`, `es`, `fa`, `fil`, `fr`, `ha`, `he`, `hi`, `hr`, `hu`, `id`, `it`, `ja`, `ko`, `ms`, `nb`, `nl`, `pl`, `ps`, `pt`, `qu`, `ro`, `ru`, `rw`, `sd`, `sm`, `sr`, `sr-Latn`, `sv`, `sw`, `ta`, `th`, `tr`, `ug`, `uk`, `ur`, `vi`, `yi`, `yo`, `zh-Hans`, `zh-Hant`, `zu`.

## Your own look

The tracker takes the font and the colour of your page. To change a part, name it:

```css
lynk-tracker::part(title) { font-size: 1.25rem; }
lynk-tracker::part(current) { color: rebeccapurple; }
```

Parts: `tracker`, `title`, `time`, `late`, `progress`, `steps`, `step`, `done`, `current`, `when`. The attribute `name` puts your own title, such as an order number.

## What it does

- It asks your address again every minute while the page is open and seen, and stops when the item has ended.
- When your address does not answer, what was shown stays, and it asks again later. Your page gets the event `lynk:unreachable`.
- When a step is reached, your page gets the event `lynk:moved`.

## What it does not do

- It sets no cookie, keeps nothing and asks nobody but your own server.
- It never shows a name, an address, a phone number or where a rider is. The API does not give them.
- It takes no payment and no answer from the customer. For that, open the LynkOmni page in its own window: https://lynkomni.com/developers/window/README.md
