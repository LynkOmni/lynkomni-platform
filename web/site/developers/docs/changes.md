# What changed

## 2026-12-26

| New |
|---|
| bookings:layouts.read:id |
| bookings:layouts.read:layout |
| bookings:layouts.read:name |
| bookings:layouts.read:places |
| bookings:layouts.read:service |
| bookings:layouts.read:set_by |
| bookings:layouts.read:version |
| cctv:alarms.read:at |
| cctv:alarms.read:camera |
| cctv:alarms.read:id |
| cctv:alarms.read:kind |
| cctv:alarms.read:level |
| cctv:alarms.read:outcome |
| cctv:alarms.read:site |
| cctv:alarms.read:state |
| cctv:cameras.read:id |
| cctv:cameras.read:place |
| cctv:cameras.read:since |
| cctv:cameras.read:site |
| cctv:cameras.read:state |
| cctv:clips.read:cameras |
| cctv:clips.read:from_at |
| cctv:clips.read:id |
| cctv:clips.read:made_at |
| cctv:clips.read:sha256 |
| cctv:clips.read:site |
| cctv:clips.read:to_at |
| exchange:quotes.write:amount_minor |
| exchange:quotes.write:currency |
| exchange:quotes.write:to_currency |
| exchange:rates.read:at |
| exchange:rates.read:currency |
| exchange:rates.read:id |
| exchange:rates.read:over |
| exchange:rates.read:times |
| exchange:rates.read:to_currency |
| exchange:transfers.write:quote |
| exchange:transfers.write:recipient |
| gate:lanes.read:closed_until |
| gate:lanes.read:direction |
| gate:lanes.read:id |
| gate:lanes.read:last_at |
| gate:lanes.read:passages |
| gate:lanes.read:state |
| gate:passages.read:at |
| gate:passages.read:charged_minor |
| gate:passages.read:currency |
| gate:passages.read:direction |
| gate:passages.read:flags |
| gate:passages.read:id |
| gate:passages.read:lane |
| gate:passages.read:opened_by |
| gate:passes.read:ends_at |
| gate:passes.read:id |
| gate:passes.read:kind |
| gate:passes.read:made_at |
| gate:passes.read:site |
| gate:passes.read:state |
| gate:passes.write:days |
| gate:passes.write:kind |
| gate:passes.write:site |
| gate:sites.read:heard_at |
| gate:sites.read:id |
| gate:sites.read:quiet |
| ExchangeOrderFailed |
| ExchangeOrderHeld |
| ExchangeOrderPaid |
| ExchangeOrderPlaced |
| ExchangeRefundDue |
| ExchangeRefunded |
| ExchangeSettled |
| GatePassageRecorded |
| LaneClosed |
| LaneDirectionChanged |
| LaneOpened |
| PassIssued |
| TollCharged |
| bookings:layouts.read |
| essentials:tracking.events |
| essentials:tracking.read |
| gate:sites.read |

## 2026-12-25

| New |
|---|
| devices |
| support |
| analytics:exports.read:every |
| analytics:exports.read:format |
| analytics:exports.read:id |
| analytics:exports.read:next_days |
| assistant:assist.ask:question |
| assistant:drafts.write:instalments |
| assistant:drafts.write:invoice |
| attendance:checkins.read:id |
| attendance:checkins.read:in_at |
| attendance:checkins.read:minutes |
| attendance:checkins.read:out_at |
| attendance:checkins.read:person |
| attendance:checkins.read:place |
| attendance:hours.read:from_day |
| attendance:hours.read:id |
| attendance:hours.read:minutes |
| attendance:hours.read:to_day |
| attendance:people.read:id |
| attendance:people.read:place |
| attendance:people.read:state |
| attendance:visitors.read:id |
| attendance:visitors.read:in_at |
| attendance:visitors.read:place |
| chat:notices.write:about |
| chat:notices.write:kind |
| chat:notices.write:person |
| check:checks.read:id |
| check:checks.read:kind |
| check:checks.read:reasons |
| check:checks.read:result |
| check:checks.read:service |
| developer:apps.read:id |
| developer:apps.read:made_at |
| developer:apps.read:name |
| developer:apps.read:on |
| developer:apps.read:permissions |
| devices:connections.read:device |
| devices:connections.read:id |
| devices:connections.read:screen |
| devices:connections.read:state |
| devices:connections.write:device |
| devices:connections.write:screen |
| devices:devices.read:id |
| devices:devices.read:kind |
| devices:devices.read:online |
| devices:devices.read:waiting_records |
| documents:documents.read:document |
| documents:documents.read:due_day |
| documents:documents.read:id |
| documents:documents.read:signed |
| documents:documents.read:signers |
| documents:documents.read:state |
| documents:documents.read:wanted |
| documents:documents.read:what |
| documents:documents.write:due_day |
| documents:documents.write:record |
| documents:documents.write:record_kind |
| documents:documents.write:wanted |
| exchange:recipients.read:id |
| exchange:transfers.read:amount_minor |
| exchange:transfers.read:currency |
| exchange:transfers.read:id |
| exchange:transfers.read:kind |
| exchange:transfers.read:part_minor |
| exchange:transfers.read:practice |
| exchange:transfers.read:state |
| exchange:transfers.read:to_amount_minor |
| exchange:transfers.read:to_currency |
| hr:staff.write:branch |
| hr:staff.write:department |
| hr:staff.write:kind |
| hr:staff.write:name |
| hr:staff.write:role |
| hr:staff.write:start_day |
| ops:apps.read tables:can_write |
| ops:apps.read tables:fields |
| ops:apps.read tables:id |
| ops:apps.read tables:name |
| ops:apps.read tables:steps |
| ops:apps.read:id |
| ops:apps.read:name |
| ops:apps.read:tables |
| ops:apps.read:version |
| ops:records.read:app |
| ops:records.read:changed_at |
| ops:records.read:fields |
| ops:records.read:id |
| ops:records.read:made_at |
| ops:records.read:number |
| ops:records.read:step |
| ops:records.read:table |
| ops:records.read:version |
| ops:records.write:app |
| ops:records.write:fields |
| ops:records.write:table |
| payments:payments.read:amount_minor |
| payments:payments.read:changed_at |
| payments:payments.read:currency |
| payments:payments.read:id |
| payments:payments.read:made_at |
| payments:payments.read:method |
| payments:payments.read:sale |
| payments:payments.read:state |
| pos:catalog.read:waiting |
| pos:catalog.write:barcode |
| pos:catalog.write:name |
| pos:catalog.write:price_minor |
| pos:catalog.write:sku |
| pos:catalog.write:tracks_stock |
| pos:catalog.write:unit |
| pos:orders.read lines:name |
| pos:orders.read lines:product |
| pos:orders.read lines:quantity_thousandths |
| pos:orders.read lines:total_minor |
| pos:orders.read lines:unit_minor |
| pos:orders.read:answer_by |
| pos:orders.read:changed_at |
| pos:orders.read:channel |
| pos:orders.read:currency |
| pos:orders.read:id |
| pos:orders.read:lines |
| pos:orders.read:made_at |
| pos:orders.read:number |
| pos:orders.read:paid |
| pos:orders.read:reason |
| pos:orders.read:sale |
| pos:orders.read:state |
| pos:orders.read:total_minor |
| pos:orders.read:way |
| pos:orders.write lines:product |
| pos:orders.write lines:quantity_thousandths |
| pos:orders.write lines:unit_minor |
| pos:orders.write:channel |
| pos:orders.write:lines |
| pos:orders.write:number |
| pos:orders.write:paid |
| pos:orders.write:way |
| projects:time.read:approved |
| projects:time.read:billable |
| projects:time.read:billed |
| projects:time.read:id |
| projects:time.read:minutes |
| projects:time.read:project |
| queue:places.read:id |
| queue:places.read:sections |
| queue:tickets.read:about_minutes |
| queue:tickets.read:counter |
| queue:tickets.read:id |
| queue:tickets.read:number |
| queue:tickets.read:position |
| queue:tickets.read:section |
| queue:tickets.read:state |
| queue:tickets.write:contact |
| queue:tickets.write:language |
| queue:tickets.write:place |
| queue:tickets.write:section |
| queue:waits.read sections:longest_wait_minutes |
| queue:waits.read sections:open_counters |
| queue:waits.read sections:section |
| queue:waits.read sections:waiting |
| queue:waits.read:id |
| queue:waits.read:sections |
| stock:holds.read:ends_at |
| stock:holds.read:id |
| stock:holds.read:order |
| stock:holds.read:product |
| stock:holds.read:quantity_thousandths |
| stock:holds.read:state |
| stock:holds.write:order |
| stock:holds.write:product |
| stock:holds.write:quantity_thousandths |
| storefront:listings.read:barcode |
| storefront:listings.read:category |
| storefront:listings.read:currency |
| storefront:listings.read:id |
| storefront:listings.read:live |
| storefront:listings.read:name |
| storefront:listings.read:on_hand_thousandths |
| storefront:listings.read:price_minor |
| storefront:listings.read:product |
| storefront:listings.read:text |
| storefront:listings.read:unit |
| storefront:listings.read:ways |
| storefront:listings.write:barcode |
| storefront:listings.write:category |
| storefront:listings.write:name |
| storefront:listings.write:on_hand_thousandths |
| storefront:listings.write:price_minor |
| storefront:listings.write:product |
| storefront:listings.write:text |
| storefront:listings.write:unit |
| storefront:listings.write:ways |
| storefront:orders.read lines:listing |
| storefront:orders.read lines:name |
| storefront:orders.read lines:price_minor |
| storefront:orders.read lines:quantity_thousandths |
| storefront:orders.read:code |
| storefront:orders.read:currency |
| storefront:orders.read:id |
| storefront:orders.read:lines |
| storefront:orders.read:pay |
| storefront:orders.read:placed_at |
| storefront:orders.read:refund |
| storefront:orders.read:state |
| storefront:orders.read:total_minor |
| storefront:orders.read:way |
| storefront:problems.read:answer_by |
| storefront:problems.read:id |
| storefront:problems.read:kind |
| storefront:problems.read:listings |
| storefront:problems.read:order |
| storefront:problems.read:state |
| storefront:problems.read:wants |
| storefront:returns.read:id |
| storefront:returns.read:listing |
| storefront:returns.read:order |
| storefront:returns.read:state |
| storefront:returns.read:who_pays |
| storefront:reviews.read:answer |
| storefront:reviews.read:id |
| storefront:reviews.read:listing |
| storefront:reviews.read:stars |
| storefront:reviews.read:text |
| support:articles.read:did_not_help |
| support:articles.read:helped |
| support:articles.read:id |
| support:articles.read:live |
| support:articles.read:text |
| support:articles.read:title |
| support:articles.write:live |
| support:articles.write:text |
| support:articles.write:title |
| support:tickets.read messages:at |
| support:tickets.read messages:by |
| support:tickets.read messages:text |
| support:tickets.read:answered_at |
| support:tickets.read:asked_at |
| support:tickets.read:channel |
| support:tickets.read:customer |
| support:tickets.read:id |
| support:tickets.read:in_time |
| support:tickets.read:kind |
| support:tickets.read:lang |
| support:tickets.read:messages |
| support:tickets.read:passed |
| support:tickets.read:promised_at |
| support:tickets.read:solved_at |
| support:tickets.read:stars |
| support:tickets.read:state |
| support:tickets.read:team |
| support:tickets.read:urgent |
| support:tickets.read:with_person |
| support:tickets.write:customer |
| support:tickets.write:kind |
| support:tickets.write:lang |
| support:tickets.write:ref |
| support:tickets.write:text |
| survey:answers.read answers:choice |
| survey:answers.read answers:number |
| survey:answers.read answers:question |
| survey:answers.read answers:written |
| survey:answers.read:answers |
| survey:answers.read:at |
| survey:answers.read:id |
| survey:answers.read:survey |
| survey:answers.read:way |
| survey:surveys.read:id |
| survey:surveys.read:kind |
| survey:surveys.read:state |
| survey:surveys.write:contact |
| translation:texts.write:source |
| translation:texts.write:texts |
| translation:texts.write:to |
| voting:votes.read:id |
| voting:votes.read:kind |
| voting:votes.read:state |
| voting:votes.write:choices |
| voting:votes.write:kind |
| voting:votes.write:method |
| EmulatorConnected |
| EmulatorDisconnected |
| OutsideOrderMoved |
| OutsideOrderPlaced |
| OwnRecordChanged |
| cards:tracking.events |
| cards:tracking.read |
| chat:notices.write |
| devices:connections.read |
| devices:connections.write |
| devices:devices.read |
| gate:tracking.events |
| gate:tracking.read |
| ops:apps.read |
| ops:records.read |
| ops:records.write |
| pos:orders.read |
| property:tracking.events |
| property:tracking.read |
| stock:holds.read |
| support:articles.read |
| support:articles.write |
| support:tickets.read |
| support:tickets.write |

## 2026-12-24

The first version of these pages.

A version keeps working for at least 12 months after we announce its end.

Read next: https://lynkomni.com/developers/docs/versions.md
