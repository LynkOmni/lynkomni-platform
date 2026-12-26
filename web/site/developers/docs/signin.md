# Continue with LynkOmni

1. Save your app's addresses in LynkDev and practise one sign-in.

2. Any OpenID Connect library works. It finds everything at https://account.lynkomni.com/.well-known/openid-configuration.

3. Make a new state, nonce and code challenge for every sign-in. Refuse an answer with another state.

4. Swap the code for the answer on your own server.

```
curl "https://account.lynkomni.com/token" \
  --data-urlencode "grant_type=authorization_code" \
  --data-urlencode "redirect_uri=https://app.example.com/back" \
  --data-urlencode "code=$CODE" \
  --data-urlencode "code_verifier=$CODE_VERIFIER" \
  --data-urlencode "client_id=$LYNKOMNI_APP" \
  --data-urlencode "client_secret=$LYNKOMNI_APP_SECRET"
```

5. Keep the number called sub with your account. An email address can change, sub never does.

Already have accounts? Let people sign in the old way first, then add LynkOmni. The same email address is never enough.

Read next: https://lynkomni.com/developers/docs/keys.md https://lynkomni.com/developers/docs/notices.md https://lynkomni.com/developers/docs/practice.md
