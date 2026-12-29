# Your app's own events

Your app writes these itself, with its key. Never write a name or a contact.

```json
curl -X POST "https://api.lynkomni.com/v1/app/events" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"report.sent","about":"sample-1"}'
```

Read next: https://lynkomni.com/developers/docs/keys.md https://lynkomni.com/developers/docs/practice.md
