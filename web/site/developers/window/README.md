# LynkOmni in its own window

Your customer pays, chats, tracks an order or checks a document without leaving your website. The LynkOmni page opens in its own window over yours.

## Add it

1. Put a normal link where you want it, with `data-lynk`:

   ```html
   <a href="https://pay.lynkomni.com/link#..." data-lynk>Pay</a>
   ```

2. Add the file once, before `</body>`:

   ```html
   <script src="https://lynkomni.com/developers/window/lynk-window.js" integrity="sha384-fO5SgFNO68bS4bfwm5hcnH0/MSOH5sEEepvzY7GMxTVgji5Y25WZwz/uQKtw4nQZ" crossorigin="anonymous" defer></script>
   ```

The link takes your website's own look. It also works when scripts are off: it then opens the page in the usual way.

## Know when the window closes

```js
document.addEventListener("lynk:closed", (e) => {
  // Ask your own server now. It asks the API whether the payment is confirmed.
});
```

`lynk:closed` never means "paid". Hand something over only after the API, or LynkOmni's signed notice, says the payment is confirmed.

## Why a window and not a box inside your page

A box inside another website cannot show the customer whose page it is, so false ones are easy to make. In its own window, the browser shows the real address, and nothing on your website can read or change what the customer types.

## What it does not do

- It sets no cookie, keeps nothing and sends nothing.
- It opens only LynkOmni's own addresses. `data-lynk` on any other link changes nothing.
- It never replaces your link: `Ctrl` or `Cmd` and a click still open a new tab.
