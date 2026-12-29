# LynkFiles

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| documents:files.read | Reads only |
| documents:files.write | Makes changes |
| documents:documents.read | Reads only |
| documents:documents.write | Makes changes |
| documents:signatures.write | Makes changes |
| documents:webhooks | Reads only |
| documents:tracking.read | Reads only |
| documents:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/documents/files | documents:files.read |
| GET /v1/documents/files/{record} | documents:files.read |
| POST /v1/documents/files | documents:files.write |
| GET /v1/documents/documents | documents:documents.read |
| GET /v1/documents/documents/{record} | documents:documents.read |
| POST /v1/documents/documents | documents:documents.write |
| PATCH /v1/documents/documents/{record} | documents:documents.write |
| POST /v1/documents/signatures | documents:signatures.write |
| PATCH /v1/documents/signatures/{record} | documents:signatures.write |

```
curl "https://api.lynkomni.com/v1/documents/files" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/documents/files" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"record_kind":"invoice","record":"sample-7","kind":"receipt","data":"U2FtcGxlIHJlY2VpcHQ="}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/documents/files?after= |
| only | GET /v1/documents/files?only= |

## documents:files.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| type | text | No |
| record_kind | text | No |
| record | text | No |
| version | whole | No |
| size | whole | No |
| sha256 | text | No |
| on_hold | yesno | No |

## documents:files.write

| Field | Type | Optional |
|---|---|---|
| record_kind | text | No |
| record | text | No |
| kind | text | No |
| data | text | No |

## documents:documents.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| what | text | No |
| state | text | No |
| document | text | Yes |
| wanted | text | Yes |
| due_day | day | Yes |
| signers | whole | Yes |
| signed | whole | Yes |

## documents:documents.write

| Field | Type | Optional |
|---|---|---|
| wanted | text | No |
| due_day | day | No |
| record_kind | text | Yes |
| record | text | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| DocumentSigned | request_id |
| SignatureCompleted | document_id |
| SignatureDeclined | request_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
