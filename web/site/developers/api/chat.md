# LynkChat

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| chat:conversations.read | Reads only |
| chat:conversations.write | Makes changes |
| chat:messages.write | Makes changes |
| chat:queues.read | Reads only |
| chat:statuses.read | Reads only |
| chat:statuses.write | Makes changes |
| chat:notices.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/chat/conversations | chat:conversations.read |
| GET /v1/chat/conversations/{record} | chat:conversations.read |
| POST /v1/chat/conversations | chat:conversations.write |
| PATCH /v1/chat/conversations/{record} | chat:conversations.write |
| POST /v1/chat/messages | chat:messages.write |
| GET /v1/chat/queues | chat:queues.read |
| GET /v1/chat/queues/{record} | chat:queues.read |
| GET /v1/chat/statuses | chat:statuses.read |
| GET /v1/chat/statuses/{record} | chat:statuses.read |
| POST /v1/chat/statuses | chat:statuses.write |
| POST /v1/chat/notices | chat:notices.write |

```
curl "https://api.lynkomni.com/v1/chat/conversations" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-10",
      "channel": "chat",
      "lang": "en",
      "state": "new",
      "priority": "normal",
      "tags": [],
      "queue": "standard",
      "customer": "sample-4",
      "with_person": false,
      "unanswered": 1,
      "opened_at": 1800000000,
      "last_at": 1800000000,
      "reply": "running",
      "reply_due_at": 1800014400,
      "messages": null
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/chat/conversations" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"channel":"chat","customer":"sample-4","text":"Where is my order?"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/chat/conversations?after= |
| only | GET /v1/chat/conversations?only= |

## chat:conversations.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| channel | text | No |
| lang | text | No |
| state | text | No |
| priority | text | No |
| tags | list | No |
| queue | text | No |
| customer | text | No |
| with_person | yesno | No |
| unanswered | whole | No |
| opened_at | time | No |
| last_at | time | No |
| reply | text | Yes |
| reply_due_at | time | Yes |
| messages | list | Yes |

## chat:conversations.write

| Field | Type | Optional |
|---|---|---|
| channel | text | No |
| customer | text | No |
| text | text | No |
| lang | text | Yes |
| subject | text | Yes |
| priority | text | Yes |
| ref | text | Yes |

## chat:messages.write

| Field | Type | Optional |
|---|---|---|
| conversation | text | No |
| text | text | No |
| kind | text | Yes |

## chat:queues.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| waiting | whole | No |
| offered | whole | No |
| longest_minutes | whole | No |
| at_risk | whole | No |
| missed | whole | No |

## chat:statuses.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| status | text | No |
| custom | text | Yes |
| load | whole | No |
| capacity | whole | No |

## chat:statuses.write

| Field | Type | Optional |
|---|---|---|
| person | text | No |
| status | text | No |
| custom | text | Yes |

## chat:notices.write

| Field | Type | Optional |
|---|---|---|
| person | text | No |
| kind | text | No |
| about | text | No |

## What your server can hear about

| Notice | Record |
|---|---|
| ConversationOpened | conversation_id |
| MessagePosted | message_id |
| ConversationClosed | conversation_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
