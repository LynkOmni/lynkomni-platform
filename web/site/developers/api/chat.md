# LynkChat

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| chat:conversations.read | Reads only |
| chat:messages.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/chat/conversations | chat:conversations.read |
| GET /v1/chat/conversations/{record} | chat:conversations.read |
| POST /v1/chat/messages | chat:messages.write |

```
curl "https://api.lynkomni.com/v1/chat/conversations" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## What your server can hear about

| Notice | Record |
|---|---|
| ConversationOpened | conversation_id |
| MessagePosted | message_id |
| ConversationClosed | conversation_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
