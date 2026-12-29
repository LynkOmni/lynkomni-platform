# What changed

Nothing here asks you to change your code.

## 2026-12-29

| Product | What it is | New |
|---|---|---|
| LynkAPI | Error | maintenance |
| LynkAcademy | Field | academy:courses.read (6), academy:courses.write (3), academy:courses.write lessons (3), academy:learners.read (7), academy:results.read (10) |
| LynkAcademy | Notice | CertificateIssued, CourseCompleted |
| LynkBet | Field | bet:bets.read (13), bet:payouts.read (6), bet:referrals.read (7), bet:settlements.read (9), bet:shops.read (4), bet:tickets.read (4) |
| LynkBooking | Field | bookings:availability.read (9), bookings:bookings.write (4) |
| LynkCCTV | Field | cctv:alarms.read (10), cctv:cameras.read (7), cctv:clips.read (6) |
| LynkCCTV | Notice | CameraAlarmClosed, CameraAlarmRaised, CameraHealthChanged |
| LynkCheck | Permission | check:helpers.ask |
| LynkCheck | Field | check:checks.write (5) |
| LynkCheck | Notice | CheckResultRecorded |
| LynkCRM | Permission | crm:tasks.read |
| LynkCRM | Field | crm:tasks.write (4) |
| LynkDev | Permission | developer:plans.read |
| LynkEssential | Field | essentials:purchases.read (10) |
| LynkExchange | Permission | exchange:requests.read, exchange:requests.write |
| LynkExchange | Field | exchange:quotes.write (3), exchange:rates.read (6) |
| LynkExchange | Notice | ExchangeAskStepped |
| LynkGate | Field | gate:lanes.read (8), gate:passages.read (11), gate:passes.read (10), gate:passes.write (6) |
| LynkGate | Notice | GatePassageRecorded, TollCharged |
| LynkGrow | Field | growth:audiences.read (4), growth:campaigns.read (8) |
| LynkGuard | Field | guard:assets.read (6), guard:rules.read (5) |
| LynkGuard | Notice | TheftModeOn |
| LynkJobs | Field | jobs:applications.read (9), jobs:jobs.read (16), jobs:jobs.write (20), jobs:offers.write (4) |
| LynkMedix Care | Permission | medix-care:counts.read, medix-care:records.read_with_consent, medix-care:visits.read, medix-care:visits.write |
| LynkMedix Cover | Permission | medix-cover:claims.decide, medix-cover:claims.read, medix-cover:cover.read, medix-cover:members.write, medix-cover:plans.write |
| LynkMedix Supply | Permission | medix-supply:orders.read, medix-supply:orders.write, medix-supply:recalls.write |
| LynkMotion API (Air) | Field | motion-air:flights.read (11), motion-air:units.read (5) |
| LynkMotion API (Air) | Notice | FlightOverdue, FlightPlanFiled |
| LynkMotion API (Land) | Field | motion-land:trips.read (8), motion-land:units.read (6) |
| LynkMotion API (Land) | Notice | TripEnded |
| LynkMotion API (Sea) | Field | motion-sea:units.read (3), motion-sea:voyages.read (10) |
| LynkProperty | Field | property:leases.read (10), property:properties.read (6), property:repairs.read (5), property:repairs.write (4), property:units.read (7) |
| LynkRecover | Field | recovery:retries.read (10) |
| LynkRewards | Field | rewards:points.read (5), rewards:points.write (3) |
| LynkSchool | Field | school:attendance.read (6), school:classes.read (4), school:fees.read (6), school:marks.read (8), school:timetable.read (6) |
| LynkSentry | Field | sentry:alerts.read (4), sentry:incidents.read (8) |
| LynkStock | Permission | stock:transfers.read |
| LynkStock | Field | stock:reorders.draft (2), stock:reorders.draft lines (3), stock:transfers.write (3), stock:transfers.write lines (2) |
| Storefront | Permission | storefront:deliveries.read, storefront:deliveries.write |
| Storefront | Notice | DeliveryJobMoved |
| LynkTrace | Field | trace:proof.read (4), trace:shipments.read (11), trace:shipments.write (4), trace:shipments.write legs (8) |
| LynkTrace | Notice | ShipmentScanned |

## 2026-12-26

| Product | What it is | New |
|---|---|---|
| LynkBooking | Permission | bookings:layouts.read |
| LynkEssential | Permission | essentials:tracking.events, essentials:tracking.read |

## 2026-12-25

| Product | What it is | New |
|---|---|---|
| LynkStat | Field | analytics:exports.read (4) |
| LynkAssist | Field | assistant:assist.ask (1), assistant:drafts.write (2) |
| LynkAttend | Field | attendance:checkins.read (6), attendance:hours.read (4), attendance:people.read (3), attendance:visitors.read (3) |
| LynkVCard | Permission | cards:tracking.events, cards:tracking.read |
| LynkChat | Permission | chat:notices.write |
| LynkCheck | Field | check:checks.read (5) |
| LynkDev | Field | developer:apps.read (5) |
| Devices | Permission | devices:connections.read, devices:connections.write, devices:devices.read |
| Devices | Notice | EmulatorConnected, EmulatorDisconnected |
| LynkFiles | Field | documents:documents.read (8), documents:documents.write (4) |
| LynkExchange | Field | exchange:recipients.read (1), exchange:transfers.read (9) |
| LynkGate | Permission | gate:tracking.events, gate:tracking.read |
| LynkHR | Field | hr:staff.write (6) |
| Own apps | Permission | ops:apps.read, ops:records.read, ops:records.write |
| Own apps | Notice | OwnRecordChanged |
| LynkMPay | Field | payments:payments.read (8) |
| LynkPOS | Permission | pos:orders.read |
| LynkPOS | Field | pos:catalog.read (1), pos:catalog.write (6), pos:orders.write (5), pos:orders.write lines (3) |
| LynkPOS | Notice | OutsideOrderMoved, OutsideOrderPlaced |
| LynkProj | Field | projects:time.read (6) |
| LynkProperty | Permission | property:tracking.events, property:tracking.read |
| LynkQueue | Field | queue:places.read (2), queue:tickets.read (7), queue:tickets.write (4), queue:waits.read (2), queue:waits.read sections (4) |
| LynkStock | Permission | stock:holds.read |
| LynkStock | Field | stock:holds.write (3) |
| Storefront | Field | storefront:listings.read (12), storefront:listings.write (9), storefront:orders.read (10), storefront:orders.read lines (4), storefront:problems.read (7), storefront:returns.read (5), storefront:reviews.read (5) |
| LynkSupport | Permission | support:articles.read, support:articles.write, support:tickets.read, support:tickets.write |
| LynkSurvey | Field | survey:answers.read (5), survey:answers.read answers (4), survey:surveys.read (3), survey:surveys.write (1) |
| Translation | Field | translation:texts.write (3) |
| LynkVote | Field | voting:votes.read (3), voting:votes.write (3) |

## 2026-12-24

The first version of these pages.

A version keeps working for at least 12 months after we announce its end.

Read next: https://lynkomni.com/developers/docs/versions.md
