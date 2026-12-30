# Keys

A test key reaches sample data only. A live key reaches the businesses that said yes.

Send the key in the Authorization header of every request.

Never put a key in public code or in an app that people install. A key seen in public is stopped at once.

It is shown only this once. Copy it and keep it in a safe place.

After you rotate a key, the old one works for 24 more hours.

Optional. The key then works only from these IP addresses.

A token does part of what its key does and expires by itself. Give it to a program instead of the key.

```json
curl -X POST "https://api.lynkomni.com/v1/pass" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -d '{"scopes":["pos:sales.read"],"minutes":15}'

{"pass":"lk_pass_...","scopes":["pos:sales.read"],"ends":"2026-12-29T14:15:00Z"}
```

Every change to this app, its keys, team and addresses. Kept for one year.

Read next: https://lynkomni.com/developers/docs/permissions.md https://lynkomni.com/developers/docs/errors.md
