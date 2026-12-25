# The Continue with LynkOmni button

Copy the link LynkDev shows you and give it the class `lynk-continue`. There is no script, no cookie, and nothing is sent to LynkOmni before the visitor taps.

```html
<link rel="stylesheet" href="https://lynkomni.com/developers/signin-button/lynk-button.css" integrity="sha384-Lnx2DkTC8Cg8tzT27A5jG+F/4p7NFcFrcUo7tTR79Kwfl/RxCM1IjBvgOkk/sZvW" crossorigin="anonymous">

<a class="lynk-continue" lang="en" href="THE LINK FROM LYNKDEV">Continue with LynkOmni</a>
```

- **Light and dark:** the button follows the visitor. `data-theme="light"` or `data-theme="dark"` fixes it.
- **Full width:** `data-size="full"`.
- **Languages:** `words.json` holds the words in every language of LynkOmni, each with its reading direction. Put `lang` and `dir` on the link.
- **Always these words.** Never draw the emblem yourself, change its colours or put another logo inside the button.

## On a phone

Open the sign-in page in the phone's own secure browser window, never in a web view inside your app: the page refuses to open there, because another app's window could read what a person types. Any OpenID Connect library for Android or iPhone that uses the system browser does this for you. Register your app as one that cannot keep a secret; it then needs none.

## With a library

Every standard OpenID Connect library works. Give it this address and your app's id:

`https://account.lynkomni.com/.well-known/openid-configuration`

A library that only knows RS256: tick that choice on your app's sign-in page in LynkDev. The word `profile` works too; it means those of the display name, username, picture and language that your app registered.

## Someone with a button phone

On a TV, a kiosk or a counter screen, also offer a box for a username. Send it as `login_hint` with the ordinary device request and show the `number` you get back in large figures. The person dials the LynkOmni menu on their own phone, chooses that number and types their PIN. You get the same answer whether or not the username exists, so say only "Look at your phone". This opens in a country once its text and USSD partner is signed.
