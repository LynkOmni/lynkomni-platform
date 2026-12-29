# Devices

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| devices:devices.read | Reads only |
| devices:connections.read | Reads only |
| devices:connections.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/devices/devices | devices:devices.read |
| GET /v1/devices/devices/{record} | devices:devices.read |
| GET /v1/devices/connections | devices:connections.read |
| GET /v1/devices/connections/{record} | devices:connections.read |
| POST /v1/devices/connections | devices:connections.write |
| PATCH /v1/devices/connections/{record} | devices:connections.write |

```
curl "https://api.lynkomni.com/v1/devices/devices" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-13",
      "kind": "LynkTab",
      "online": true,
      "waiting_records": 0
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/devices/connections" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"device":"sample-13","screen":"pos.terminal"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/devices/devices?after= |
| only | GET /v1/devices/devices?only= |

## devices:devices.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| online | yesno | No |
| waiting_records | whole | No |

## devices:connections.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| device | text | No |
| screen | text | No |
| state | text | No |

## devices:connections.write

| Field | Type | Optional |
|---|---|---|
| device | text | No |
| screen | text | No |

## What your server can hear about

| Notice | Record |
|---|---|
| EmulatorConnected | device_id |
| EmulatorDisconnected | device_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
