// Builds each interface emulator into ONE self-contained, offline HTML file in web/emulators/dist/.
// Run from the repo root:  node web/build.mjs          (writes)
//                          node web/build.mjs --check  (writes nothing; fails if a built file is out of date)
// Steps: compile the TypeScript (tsc), join the modules into one script, add the design tokens, the emulator's CSS and
// the brand, icon and picture data from web/emulators/build_data.py. No network, no outside libraries.
import { execFileSync } from "node:child_process";
import { deflateRawSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = dirname(fileURLToPath(import.meta.url));
delete process.env.LYNK_MODE;   // practice mode switches every partner on: a page is always built as real users see it
const ROOT = dirname(WEB);
const OUT = join(WEB, "emulators", "dist");
const DEVICE_MODULES = ["ts/src/brand.js", "ts/src/identitymark.js", "ts/src/payments.js", "ts/src/footer.js", "ts/src/pos.js", "ts/src/merchant.js", "ts/src/business.js", "ts/src/agent.js", "ts/src/restaurant.js", "ts/src/emulator.js", "SH=ts/src/usernames.generated.js+ts/src/usernames.js+ts/src/shell.js", "ts/src/parts.generated.js", "ts/src/signin.js", "ts/src/notice.generated.js", "ts/src/notice.js", "ts/src/notify.js", "ts/src/assist.js", "ts/src/breadcrumbs.js", "ts/src/devicekit.js", "ts/src/explain.js", "ts/src/learn.js", "ts/src/deviceshell.js", "ts/src/interfaces.generated.js", "ts/src/interfaces.js", "ts/src/devicemode.js"];
// every tracked thing is drawn the same way everywhere (owner, 9 November 2026): the engine, its register and the shared look
const TRACK_MODULES = ["ts/src/tracking.js", "ts/src/tracking.generated.js", "ts/src/trackview.js"];
const SHARED_PAGE_MODULES = ["ts/src/shared.generated.js", "ts/src/shared.js", "ts/src/sharedview.js"];   // the shared parts' pages (CONNECT UPDATE 71.3)
// every interface picks its view from the device register (DEVICE, 48.17) and supports touch gestures and arrow navigation
const INTERFACE_MODULES = ["ts/src/interfaces.generated.js", "ts/src/interfaces.js", "ts/src/gestures.js"];
// MASTER UPDATE, section 1: the shared sign-in parts (section 3 puts them on every device too, with ts/src/devicekit.js), the bell and message parts, LynkAssist and breadcrumbs, on their registers
const PARTS_MODULES = ["ts/src/parts.generated.js", "ts/src/signin.js", "ts/src/notice.generated.js", "ts/src/notice.js", "ts/src/notify.js", "ts/src/assist.js", "ts/src/breadcrumbs.js"];
// NEW UPDATE 4 (section 1): the shared parts of LynkAttend, LynkQueue and LynkSurvey with the rules they draw from
const PEOPLE_MODULES = ["ts/src/attendance.js", "ts/src/queue.js", "ts/src/peopleparts.js"];
// NEW UPDATE 4 (section 3): the Business app devices also run the people engine (setup, Add a device, door, reception, counter, rating)
const PEOPLE_DEVICE = ["ts/src/attendance.js", "ts/src/queue.js", "ts/src/survey.js", "ts/src/peopleparts.js", "ts/src/afterpay.js", "ts/src/attenddesk.js", "ts/src/queuedesk.js", "ts/src/queuejourneys.js", "ts/src/surveydesk.js", "ts/src/peoplehub.js"];
// the customer display carries only the rating after payment (ts/src/afterpay.js), not the whole people engine
// LynkDScreen, LynkCDisplay and the page on a person's phone carry only the queue engine and its words
const QUEUE_ONLY = ["ts/src/attendance.js", "ts/src/queue.js", "ts/src/peopleparts.js", "ts/src/queuedesk.js"];
/** The screens that show LynkQueue and LynkSurvey on a wall or above a counter (LynkDScreen, LynkCDisplay). */
const SCREENS = [...QUEUE_ONLY, "ts/src/survey.js", "ts/src/surveydesk.js"];
/** The person's phone answering a survey (no app, no account). */
const SURVEY_ONLY = ["ts/src/attendance.js", "ts/src/queue.js", "ts/src/survey.js", "ts/src/peopleparts.js", "ts/src/surveydesk.js"];
const AFTER_PAY = ["ts/src/attendance.js", "ts/src/queue.js", "ts/src/survey.js", "ts/src/peopleparts.js", "ts/src/afterpay.js"];
// build section 3A: the Emulator Panel's rules and register (ts/src/emulators.js), the device side every panel emulator carries (emkit),
// and the panel itself in the Business app (emulatorpanel)
const KIT = ["ts/src/placeholder.js", "ts/src/emulators.generated.js", "ts/src/emulators.js", "ts/src/keytones.js", "ts/src/soundprefs.js", "ts/src/drivers.js", "ts/src/drivers.generated.js", "ts/src/devicenote.js", "ts/src/hardware.js", "ts/src/keyboards.generated.js", "ts/src/keyboard.js", "ts/src/permissions.generated.js", "ts/src/permissions.js", "ts/src/emkit.js"];          // after ts/src/queue.js (the Lynk Code)
const HIST = ["ts/src/history.generated.js", "ts/src/history.js"];   // Back and Forward (NAVIGATION UPDATE 102): every device page joins through deviceTrail
const TRAIL_PAGES = ["stock-scanner", "rider-phone", "kitchen-screen"];   // device pages built by the shared map that join the trail
const PANEL_DEVICES = ["counter-tablet", "kitchen-screen", "customer-display", "rider-phone", "stock-scanner"];
// BETTING UPDATE (blueprint 86): the LynkBet betting counter on LynkPOS, with the betting rules and register
const BET_MODULES = ["ts/src/betting.generated.js", "ts/src/betting.js"];
const EMULATORS = [
  { id: "pos-terminal", out: "lynkomni-pos-terminal.html", modules: [...DEVICE_MODULES, ...PEOPLE_DEVICE, ...KIT, "ts/src/ads.generated.js", "ts/src/ads.js", ...HIST, "web/emulators/pos-terminal/app.js"] },
  { id: "merchant-phone", out: "lynkomni-merchant-phone.html", modules: [...SHARED_PAGE_MODULES, "ts/src/usernames.generated.js", "ts/src/usernames.js", ...DEVICE_MODULES, ...TRACK_MODULES, "ts/src/reservations.js", ...PEOPLE_DEVICE, ...KIT, "ts/src/emulatorpanel.js", "ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/turn.js", "ts/src/appshell.js", "ts/src/chat.js", "ts/src/chat.generated.js", "ts/src/chatview.js", "ts/src/assisttrust.js", "ts/src/assisttrust.generated.js", "ts/src/assistview.js", "ts/src/ads.generated.js", "ts/src/pagekit.js", "ts/src/books.generated.js", "ts/src/books.js", "ts/src/invoices.generated.js", "ts/src/invoices.js", "ts/src/crm.generated.js", "ts/src/crm.js", "ts/src/stats.generated.js", "ts/src/stats.js", "ts/src/enterprise.generated.js", "ts/src/enterprise.js", "ts/src/gl.generated.js", "ts/src/acclive.js", "ts/src/datagrid.js", "ts/src/outputs.js", "ts/src/sendout.js", "ts/src/statements.js", "ts/src/accview.js", "ts/src/idformat.js", "ts/src/crmlive.js", "ts/src/crmview.js", "ts/src/o2c.generated.js", "ts/src/taxlive.js", "ts/src/stock.generated.js", "ts/src/stocklive.js", "ts/src/saleslive.js", "ts/src/salesview.js", "ts/src/leadlive.js", "ts/src/deallive.js", "ts/src/pipeview.js", "ts/src/sha256.js", "ts/src/glcore.js", "ts/src/glclose.js", "ts/src/glbank.js", "ts/src/glreport.js", "ts/src/glview.js", "ts/src/p2p.generated.js", "ts/src/suplive.js", "ts/src/p2plive.js", "ts/src/aplive.js", "ts/src/buyview.js", "ts/src/billsinlive.js", "ts/src/billsinview.js", "ts/src/einvlive.js", "ts/src/einvview.js", "ts/src/dealroomlive.js", "ts/src/dealroomview.js", "ts/src/bankfeedlive.js", "ts/src/bankfeedview.js", "ts/src/taxreturnlive.js", "ts/src/taxreturnview.js", "ts/src/group.generated.js", "ts/src/grouplive.js", "ts/src/groupview.js", "ts/src/making.generated.js", "ts/src/makinglive.js", "ts/src/makingview.js", "ts/src/supply.generated.js", "ts/src/planlive.js", "ts/src/floorlive.js", "ts/src/carelive.js", "ts/src/qr.js", "ts/src/supplyview.js", "ts/src/grouppaylive.js", "ts/src/grouppayview.js", "ts/src/stockview.js", "ts/src/sourcing.generated.js", "ts/src/sourcelive.js", "ts/src/sourceview.js", "ts/src/expenses.generated.js", "ts/src/explive.js", "ts/src/expview.js", "ts/src/commission.generated.js", "ts/src/comlive.js", "ts/src/comview.js", "ts/src/revenue.generated.js", "ts/src/revlive.js", "ts/src/revview.js", "ts/src/fixed.generated.js", "ts/src/fixlive.js", "ts/src/fixview.js", "ts/src/officepages.js", "ts/src/later.js", "ts/src/officeview.js", "ts/src/hr.generated.js", "ts/src/hr.js", "ts/src/project.generated.js", "ts/src/project.js", "ts/src/files.generated.js", "ts/src/files.js", "ts/src/cpqlive.js", "ts/src/signlive.js", "ts/src/contractlive.js", "ts/src/contractview.js", "ts/src/agreelive.js", "ts/src/agreeview.js", "ts/src/fxsample.generated.js", "ts/src/samplefx.js", "ts/src/invlive.js", "ts/src/invview.js", "ts/src/workforce.generated.js", "ts/src/workforcelive.js", "ts/src/workforceview.js", "ts/src/payroll.generated.js", "ts/src/paylive.js", "ts/src/payview.js", "ts/src/talentlive.js", "ts/src/talentview.js", "ts/src/portfolio.generated.js", "ts/src/portlive.js", "ts/src/portview.js", "ts/src/demandlive.js", "ts/src/demandview.js", "ts/src/success.generated.js", "ts/src/successlive.js", "ts/src/successview.js", "ts/src/service.generated.js", "ts/src/bizcal.js", "ts/src/inboxlive.js", "ts/src/servicelive.js", "ts/src/golive.generated.js", "ts/src/serviceview.js", "ts/src/checks.generated.js", "ts/src/checkcode.generated.js", "ts/src/checkcode.js", "ts/src/checks.js", "ts/src/checksamples.generated.js", "ts/src/scanview.js", "ts/src/qrread.js", "ts/src/qrwatch.js", "ts/src/scancam.js", "ts/src/checklive.js", "ts/src/inspectlive.js", "ts/src/inspectview.js", "ts/src/checktrustlive.js", "ts/src/checkpage.js", "ts/src/checkhelper.js", "ts/src/checkflows.js", "ts/src/checkflowview.js", "ts/src/checkinsight.js", "ts/src/checkinsightview.js", "ts/src/yesno.generated.js", "ts/src/yesno.js", "ts/src/checkview.js", "ts/src/academy.generated.js", "ts/src/academy.js", "ts/src/academycode.js", "ts/src/academylive.js", "ts/src/academyassist.js", "ts/src/academyshop.js", "ts/src/academylearn.js", "ts/src/academyview.js", "ts/src/communitylive.js", "ts/src/communityview.js", "ts/src/chainlog.js", "ts/src/golivelive.js", "ts/src/golivedoors.js", "ts/src/trustlive.js", "ts/src/shapelive.js", "ts/src/hooklive.js", "ts/src/goliveview.js", "ts/src/chatassist.js", "ts/src/caview.js", "ts/src/ccview.js", "ts/src/chatworld.generated.js", "ts/src/chatreach.js", "ts/src/chatdeal.js", "ts/src/chatgroup.js", "ts/src/chattrust.js", "ts/src/chatlook.js", "ts/src/chatteam.js", "ts/src/cwview.js", "ts/src/cwmore.js", "ts/src/feedback.generated.js", "ts/src/feedlive.js", "ts/src/feedview.js", "ts/src/agents.generated.js", "ts/src/agentlive.js", "ts/src/agentview.js", "ts/src/readlive.js", "ts/src/readview.js", "ts/src/flows.generated.js", "ts/src/flowlive.js", "ts/src/flowview.js", "ts/src/campaigns.generated.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/guarding.generated.js", "ts/src/guardlive.js", "ts/src/guardcare.js", "ts/src/moveassist.js", "ts/src/guardview.js", "ts/src/shipping.generated.js", "ts/src/tracelive.js", "ts/src/tracewide.js", "ts/src/tracecare.js", "ts/src/tracepack.js", "ts/src/traceview.js", "ts/src/motion.generated.js", "ts/src/motionlive.js", "ts/src/coachlive.js", "ts/src/fleetlive.js", "ts/src/fleetview.js", "ts/src/coachview.js", "ts/src/trackers.generated.js", "ts/src/trackerin.js", "ts/src/broadcasts.generated.js", "ts/src/broadcasts.js", "ts/src/voyages.generated.js", "ts/src/sealive.js", "ts/src/flights.generated.js", "ts/src/airlive.js", "ts/src/seaairview.js", "ts/src/growlive.js", "ts/src/growtime.js", "ts/src/growsend.js", "ts/src/growview.js", "ts/src/growth.generated.js", "ts/src/growthlive.js", "ts/src/growthview.js", "ts/src/customerdata.generated.js", "ts/src/cdplive.js", "ts/src/cdpview.js", "ts/src/developers.generated.js", "ts/src/devrules.js", "ts/src/studio.generated.js", "ts/src/studiolive.js", "ts/src/studioapi.js", "ts/src/devfields.js", "ts/src/devplaces.js", "ts/src/devdoor.js", "ts/src/devfile.js", "ts/src/devauto.js", "ts/src/hublive.js", "ts/src/hubview.js", "ts/src/devdocs.generated.js", "ts/src/docslive.js", "ts/src/docsview.js", "ts/src/devlive.js", "ts/src/elsewhere.generated.js", "ts/src/elsewhere.js", "ts/src/signinbutton.generated.js", "ts/src/studiosync.js", "ts/src/studioview.js", "ts/src/devview.js", "ts/src/controlling.generated.js", "ts/src/colive.js", "ts/src/coview.js", "ts/src/forecast.generated.js", "ts/src/forecastlive.js", "ts/src/terrmap.js", "ts/src/forecastview.js", "ts/src/partners.generated.js", "ts/src/partnerlive.js", "ts/src/partnerview.js", "ts/src/board.generated.js", "ts/src/boardlive.js", "ts/src/boardview.js", "ts/src/treasury.generated.js", "ts/src/cashlive.js", "ts/src/cashview.js", "ts/src/trslive.js", "ts/src/trsview.js", "ts/src/c360.js", "ts/src/portal.generated.js", "ts/src/portallive.js", "ts/src/portalbuyer.js", "ts/src/portalview.js", "ts/src/supportal.js", "ts/src/supplierpage.js", "ts/src/supacclive.js", "ts/src/supacctpage.js", "ts/src/supacctpart.js", "ts/src/supplierview.js", "ts/src/supacctview.js", "ts/src/market.generated.js", "ts/src/market.js", "ts/src/marketdesk.js", "ts/src/deskdemo.js", "ts/src/outsideview.js", "ts/src/qr.js", "ts/src/checkout.generated.js", "ts/src/cart.js", "ts/src/cartdesk.js", "ts/src/cartdemo.js", "ts/src/marketpublic.js", "ts/src/workview.js", "ts/src/waysin.generated.js", "ts/src/waysin.js", "ts/src/waysview.js", "ts/src/history.generated.js", "ts/src/history.js", "ts/src/tokens.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/picturescan.js", "ts/src/brandview.js", "web/emulators/merchant-phone/app.js"] },
  { id: "browser-frame", out: "lynkomni-browser-frame.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", "ts/src/soundprefs.js", "ts/src/brand.js", "ts/src/identitymark.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", "ts/src/payments.js", "ts/src/footer.js", "ts/src/shell.js", ...INTERFACE_MODULES, ...PARTS_MODULES, ...PEOPLE_MODULES, "ts/src/history.generated.js", "ts/src/history.js", "ts/src/supportmail.js", "web/emulators/browser-frame/app.js"],
    extraCss: ["web/shell/shell.css"] },
  { id: "account-site", out: "lynkomni-account-site.html", modules: ["ts/src/sounds.generated.js", "ts/src/soundchoice.generated.js", "ts/src/sounds.js", "ts/src/soundedit.js", "ts/src/soundview.js", "ts/src/keyboards.generated.js", "ts/src/checks.generated.js", "ts/src/checks.js", "ts/src/sentme.generated.js", "ts/src/keyboard.js", "ts/src/soundprefs.js", "ts/src/brand.js", "ts/src/identitymark.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", "ts/src/payments.js", "ts/src/footer.js", "ts/src/shell.js", "ts/src/account.js", ...INTERFACE_MODULES, ...TRACK_MODULES, "ts/src/trackhome.generated.js", "ts/src/trackhome.js", ...PARTS_MODULES, "ts/src/protection.js", ...PEOPLE_MODULES, "ts/src/turn.js", "ts/src/waysin.generated.js", "ts/src/waysin.js", "ts/src/waysview.js", "ts/src/history.generated.js", "ts/src/history.js", "ts/src/portal.generated.js", "ts/src/tokens.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/portalbuyer.js", "ts/src/portalsample.generated.js", "ts/src/sourcing.generated.js", "ts/src/outputs.js", "ts/src/yesno.generated.js", "ts/src/yesno.js", "ts/src/mychecks.js", "ts/src/votehost.generated.js", "ts/src/myvotes.js", "ts/src/books.generated.js", "ts/src/books.js", "ts/src/sha256.js", "ts/src/academy.generated.js", "ts/src/academy.js", "ts/src/academycode.js", "ts/src/academylive.js", "ts/src/academyassist.js", "ts/src/academylearn.js", "ts/src/mydata.generated.js", "ts/src/mydata.js", "ts/src/takedata.js", "ts/src/supplierpage.js", "ts/src/hints.js", "ts/src/datagrid.js", "ts/src/supacctpage.js", "ts/src/supsample.generated.js", "ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/appshell.js", "ts/src/idformat.js", "ts/src/person.generated.js", "ts/src/personscan.js", "ts/src/qrread.js", "ts/src/qrwatch.js", "ts/src/personframe.js", "ts/src/keytones.js", "ts/src/chat.js", "ts/src/chat.generated.js", "ts/src/chatview.js", "ts/src/personchats.generated.js", "ts/src/personchats.js", "ts/src/blog.generated.js", "ts/src/elsewhereview.js", "ts/src/savedposts.js", "ts/src/savedsample.generated.js", "ts/src/sentme.js", "web/emulators/account-site/app.js"],
    extraCss: ["web/shell/shell.css"] },
  // build section 3: the Business app devices, all on the shared device runtime (ts/src/emulator.js) and words (web/pos)
  // build section 3B: LynkKiosk (LynkAttend's door, LynkQueue's tickets and LynkSurvey's answers on one self-service device)
  { id: "lynk-kiosk", out: "lynkomni-lynk-kiosk.html", modules: [...DEVICE_MODULES, ...PEOPLE_DEVICE, ...KIT, "ts/src/turn.js", ...HIST, "ts/src/channels.js", "ts/src/mapphone.js", "web/emulators/lynk-kiosk/app.js"], extraCss: ["web/device/device.css"] },
  // build section 3B: LynkQueue's own screens: the main calling screen, the small screen above each counter, and the page on a person's phone
  ...["lynk-dscreen", "lynk-cdisplay"].map((id) => ({ id, out: `lynkomni-${id}.html`, modules: [...DEVICE_MODULES, ...SCREENS, ...KIT, "ts/src/turn.js", `web/emulators/${id}/app.js`], extraCss: ["web/device/device.css"] })),
  { id: "bet-counter", out: "lynkomni-bet-counter.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, ...BET_MODULES, ...HIST, "web/emulators/bet-counter/app.js"], extraCss: ["web/device/device.css"] },
  { id: "queue-page", out: "lynkomni-queue-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, ...QUEUE_ONLY, "ts/src/queueask.js", "ts/src/turn.js", "web/emulators/queue-page/app.js"], extraCss: ["web/device/device.css"] },
  { id: "files-signing", out: "lynkomni-files-signing.html", modules: [...DEVICE_MODULES, "ts/src/files.generated.js", "ts/src/files.js", "ts/src/queue.js", ...KIT, "ts/src/turn.js", ...HIST, "web/emulators/files-signing/app.js"], extraCss: ["web/device/device.css"] },   // build section 4B: the LynkFiles signing tablet
  // build section 5: the website lynkomni.com in a computer's browser and on a phone, every page drawn by ts/src/site.ts from the registers
  { id: "website", out: "lynkomni-website.html", modules: ["ts/src/ads.generated.js", "ts/src/ads.js", "ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/plans.js", "ts/src/planfinder.js", "ts/src/salesask.js", "ts/src/queue.js", "ts/src/emulators.js", "ts/src/checks.generated.js", "ts/src/checks.js", "ts/src/verify.generated.js", "ts/src/verify.js", "ts/src/freetools.js", "ts/src/datagrid.js", "ts/src/outputs.js", "ts/src/doctemplates.js", "ts/src/later.js", "ts/src/lite.generated.js", "ts/src/lite.js", "ts/src/keytones.js", "ts/src/chat.generated.js", "ts/src/chat.js", "ts/src/chatview.js", "ts/src/site.js", "ts/src/sitechat.js", "ts/src/sitemotion.js", "ts/src/sha256.js", "ts/src/vote.generated.js", "ts/src/votecrypto.js", "ts/src/votedemo.js", "ts/src/turn.js", "ts/src/history.generated.js", "ts/src/history.js", "ts/src/developers.generated.js", "ts/src/devrules.js", "ts/src/studio.generated.js", "ts/src/studiolive.js", "ts/src/studioapi.js", "ts/src/devfields.js", "ts/src/devplaces.js", "ts/src/devdocs.generated.js", "ts/src/elsewhere.generated.js", "ts/src/docslive.js", "ts/src/docsview.js", "web/emulators/website/app.js"], extraCss: ["web/device/device.css", "web/shell/office.css"] },
  { id: "survey-page", out: "lynkomni-survey-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, ...SURVEY_ONLY, "ts/src/turn.js", ...HIST, "web/emulators/survey-page/app.js"], extraCss: ["web/device/device.css"] },
  // Partner Hub Connect (PROVIDER DIRECTORY UPDATE 105): LynkOmni's own staff screen on a staff laptop
  { id: "partner-hub", out: "lynkomni-partner-hub.html", modules: [...DEVICE_MODULES, "ts/src/partnerhub.generated.js", "ts/src/partnerhub.js", "ts/src/partnerwatch.generated.js", "ts/src/partnerwatch.js", "ts/src/partnerwatchview.js", "ts/src/history.generated.js", "ts/src/history.js", "web/emulators/partner-hub/app.js"], extraCss: ["web/device/device.css"] },
  // LynkBlog's staff desk (owner 2026-12-17): LynkOmni's own staff screen on a staff laptop, with the website parts its pages read
  { id: "blog-desk", out: "lynkomni-blog-desk.html", modules: ["ts/src/ads.generated.js", "ts/src/ads.js", ...DEVICE_MODULES, "ts/src/nameinfo.js", "ts/src/plans.js", "ts/src/planfinder.js", "ts/src/salesask.js", "ts/src/queue.js", "ts/src/emulators.js", "ts/src/qr.js", "ts/src/checks.generated.js", "ts/src/checks.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", "ts/src/outlink.generated.js", "ts/src/outlink.js", "ts/src/verify.generated.js", "ts/src/verify.js", "ts/src/freetools.js", "ts/src/datagrid.js", "ts/src/outputs.js", "ts/src/doctemplates.js", "ts/src/site.js", "ts/src/history.generated.js", "ts/src/history.js", "web/emulators/blog-desk/app.js"], extraCss: ["web/device/device.css"] },
  // LynkMotion driver phone (build section 7B, lane M4): the driver's phone on the real fleet and dispatch engines
  { id: "motion-driver-phone", out: "lynkomni-motion-driver-phone.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/motion.generated.js", "ts/src/motionlive.js", "ts/src/dispatchlive.js", ...HIST, "web/emulators/motion-driver-phone/app.js"], extraCss: ["web/device/device.css"] },
  { id: "trace-rider-phone", out: "lynkomni-trace-rider-phone.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/sha256.js", "ts/src/shipping.generated.js", "ts/src/tracelive.js", "ts/src/tracewide.js", "ts/src/tracecare.js", ...HIST, "web/emulators/trace-rider-phone/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-drone-pilot", out: "lynkomni-motion-drone-pilot.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/flights.generated.js", "ts/src/airlive.js", ...HIST, "web/emulators/motion-drone-pilot/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-crew-phone", out: "lynkomni-motion-crew-phone.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/voyages.generated.js", "ts/src/sha256.js", "ts/src/sealive.js", ...HIST, "web/emulators/motion-crew-phone/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-bridge", out: "lynkomni-motion-bridge.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/voyages.generated.js", "ts/src/sha256.js", "ts/src/sealive.js", ...HIST, "web/emulators/motion-bridge/app.js"], extraCss: ["web/device/device.css"] },
  { id: "guard-monitoring-wall", out: "lynkomni-guard-monitoring-wall.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/sha256.js", "ts/src/guarding.generated.js", "ts/src/sentrylive.js", "ts/src/sentrywall.js", "web/emulators/guard-monitoring-wall/app.js"], extraCss: ["web/device/device.css"] },
  { id: "guard-gate-post", out: "lynkomni-guard-gate-post.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/guarding.generated.js", "ts/src/gatepostlive.js", ...HIST, "web/emulators/guard-gate-post/app.js"], extraCss: ["web/device/device.css"] },
  { id: "gate-lane-booth", out: "lynkomni-gate-lane-booth.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/sha256.js", "ts/src/gate.generated.js", "ts/src/gate.js", "ts/src/gatelive.js", "ts/src/freetools.js", "ts/src/gateview.js", ...HIST, "web/emulators/gate-lane-booth/app.js"], extraCss: ["web/device/device.css"] },
  { id: "gate-guard", out: "lynkomni-gate-guard.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/sha256.js", "ts/src/gate.generated.js", "ts/src/gate.js", "ts/src/gatelive.js", "ts/src/gateplacelive.js", "ts/src/gateview.js", ...HIST, "web/emulators/gate-guard/app.js"], extraCss: ["web/device/device.css"] },
  { id: "guard-patrol-phone", out: "lynkomni-guard-patrol-phone.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/sha256.js", "ts/src/guarding.generated.js", "ts/src/roundlive.js", "ts/src/sentrylive.js", ...HIST, "web/emulators/guard-patrol-phone/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-map", out: "lynkomni-motion-map.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/motion.generated.js", "ts/src/map.generated.js", "ts/src/mapstyle.generated.js", "ts/src/mapgeo.js", "ts/src/mapdraw.js", "ts/src/mapnet.js", "ts/src/mapplace.js", "ts/src/mapui.js", "ts/src/motionstreets.generated.js", "ts/src/motionroads.js", "ts/src/fleetmap.js", ...HIST, "web/emulators/motion-map/app.js"], extraCss: ["web/device/device.css", "web/shell/fleetmap.css"] },
  { id: "motion-tracker-phone", out: "lynkomni-motion-tracker-phone.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/sha256.js", "ts/src/guarding.generated.js", "ts/src/sentrylive.js", "ts/src/sentryin.js", ...HIST, "web/emulators/motion-tracker-phone/app.js"], extraCss: ["web/device/device.css"] },
  { id: "sentry-control-room", out: "lynkomni-sentry-control-room.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/sha256.js", "ts/src/guarding.generated.js", "ts/src/guardlive.js", "ts/src/sentrylive.js", "ts/src/sentryin.js", "ts/src/sentryplans.js", "ts/src/moveassist.js", ...HIST, "web/emulators/sentry-control-room/app.js"], extraCss: ["web/device/device.css"] },
  { id: "health-my", out: "lynkomni-health-my.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/qr.js", "ts/src/health.generated.js", "ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/medcare.js", "ts/src/medlab.js", "ts/src/medsample.js", ...HIST, "web/emulators/health-my/app.js"], extraCss: ["web/device/device.css"] },
  { id: "health-laboratory", out: "lynkomni-health-laboratory.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/health.generated.js", "ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/medcare.js", "ts/src/medreach.js", "ts/src/medlab.js", "ts/src/medsample.js", ...HIST, "web/emulators/health-laboratory/app.js"], extraCss: ["web/device/device.css"] },
  { id: "health-ward", out: "lynkomni-health-ward.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/health.generated.js", "ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/medcare.js", "ts/src/medreach.js", "ts/src/medward.js", ...HIST, "web/emulators/health-ward/app.js"], extraCss: ["web/device/device.css"] },
  { id: "health-pharmacy", out: "lynkomni-health-pharmacy.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/health.generated.js", "ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/medcare.js", "ts/src/medreach.js", "ts/src/medpharm.js", "ts/src/medask.js", ...HIST, "web/emulators/health-pharmacy/app.js"], extraCss: ["web/device/device.css"] },
  { id: "health-clinic", out: "lynkomni-health-clinic.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/health.generated.js", "ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/medcare.js", "ts/src/medreach.js", "ts/src/medpharm.js", "ts/src/medlab.js", "ts/src/medsample.js", "ts/src/medask.js", ...HIST, "web/emulators/health-clinic/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-dispatch-desk", out: "lynkomni-motion-dispatch-desk.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/motion.generated.js", "ts/src/dispatchlive.js", "ts/src/map.generated.js", "ts/src/mapstyle.generated.js", "ts/src/mapgeo.js", "ts/src/mapdraw.js", "ts/src/mapnet.js", "ts/src/mapplace.js", "ts/src/mapui.js", "ts/src/motionstreets.generated.js", "ts/src/motionroads.js", "ts/src/fleetmap.js", ...HIST, "web/emulators/motion-dispatch-desk/app.js"], extraCss: ["web/device/device.css", "web/shell/fleetmap.css"] },
  { id: "motion-hangar", out: "lynkomni-motion-hangar.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/flights.generated.js", "ts/src/airlive.js", ...HIST, "web/emulators/motion-hangar/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-flight-ops", out: "lynkomni-motion-flight-ops.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/outputs.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/flights.generated.js", "ts/src/airlive.js", ...HIST, "web/emulators/motion-flight-ops/app.js"], extraCss: ["web/device/device.css", "web/shell/office.css"] },
  { id: "motion-cockpit", out: "lynkomni-motion-cockpit.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/turn.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/flights.generated.js", "ts/src/airlive.js", ...HIST, "web/emulators/motion-cockpit/app.js"], extraCss: ["web/device/device.css"] },
  { id: "motion-shore-office", out: "lynkomni-motion-shore-office.html", modules: [...DEVICE_MODULES, "ts/src/queue.js", ...KIT, "ts/src/outputs.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/voyages.generated.js", "ts/src/sha256.js", "ts/src/sealive.js", ...HIST, "web/emulators/motion-shore-office/app.js"], extraCss: ["web/device/device.css", "web/shell/office.css"] },
  ...["counter-tablet", "kitchen-screen", "customer-display", "rider-phone", "stock-scanner", "button-phone", "vcard-card", "mesh-relay", "owner-web", "track-page"]
    .map((id) => ({ id, out: `lynkomni-${id}.html`, modules: [...(id === "track-page" ? ["ts/src/keyboards.generated.js", "ts/src/keyboard.js"] : []), ...(id === "button-phone" ? ["ts/src/usernames.generated.js", "ts/src/usernames.js"] : []), ...DEVICE_MODULES, ...(["rider-phone", "track-page", "owner-web"].includes(id) ? TRACK_MODULES : []), ...(id === "track-page" || id === "owner-web" ? ["ts/src/errorbox.js", "ts/src/tracklinks.generated.js", "ts/src/tracklinks.js"] : []), ...(id === "owner-web" ? SHARED_PAGE_MODULES : []), ...(id === "vcard-card" ? ["ts/src/usernames.generated.js", "ts/src/usernames.js", "ts/src/phone.generated.js", "ts/src/codefield.js", "ts/src/errorbox.js", "ts/src/waysin.generated.js", "ts/src/waysin.js", "ts/src/waysview.js", ...HIST] : []), ...(id === "button-phone" ? ["ts/src/channels.js", "ts/src/mapphone.js", "ts/src/waysin.generated.js", "ts/src/waysin.js", "ts/src/basicphone.js", "ts/src/queue.js", "ts/src/queueask.js", "ts/src/sounds.generated.js", "ts/src/keytones.js", "ts/src/soundprefs.js"] : []), ...(id === "customer-display" ? AFTER_PAY : []), ...(PANEL_DEVICES.includes(id) ? [...(id === "customer-display" ? [] : ["ts/src/queue.js"]), ...KIT] : []), ...(id === "owner-web" ? ["ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/appshell.js", "ts/src/pagekit.js", "ts/src/books.generated.js", "ts/src/books.js", "ts/src/invoices.generated.js", "ts/src/invoices.js", "ts/src/crm.generated.js", "ts/src/crm.js", "ts/src/stats.generated.js", "ts/src/stats.js", "ts/src/enterprise.generated.js", "ts/src/enterprise.js", "ts/src/ads.generated.js", "ts/src/ads.js", "ts/src/gl.generated.js", "ts/src/acclive.js", "ts/src/datagrid.js", "ts/src/outputs.js", "ts/src/sendout.js", "ts/src/statements.js", "ts/src/drivers.generated.js", "ts/src/drivers.js", "ts/src/accview.js", "ts/src/idformat.js", "ts/src/crmlive.js", "ts/src/crmview.js", "ts/src/o2c.generated.js", "ts/src/taxlive.js", "ts/src/stock.generated.js", "ts/src/stocklive.js", "ts/src/saleslive.js", "ts/src/salesview.js", "ts/src/leadlive.js", "ts/src/deallive.js", "ts/src/pipeview.js", "ts/src/sha256.js", "ts/src/glcore.js", "ts/src/glclose.js", "ts/src/glbank.js", "ts/src/glreport.js", "ts/src/glview.js", "ts/src/p2p.generated.js", "ts/src/suplive.js", "ts/src/p2plive.js", "ts/src/aplive.js", "ts/src/buyview.js", "ts/src/billsinlive.js", "ts/src/billsinview.js", "ts/src/einvlive.js", "ts/src/einvview.js", "ts/src/dealroomlive.js", "ts/src/dealroomview.js", "ts/src/bankfeedlive.js", "ts/src/bankfeedview.js", "ts/src/taxreturnlive.js", "ts/src/taxreturnview.js", "ts/src/group.generated.js", "ts/src/grouplive.js", "ts/src/groupview.js", "ts/src/making.generated.js", "ts/src/makinglive.js", "ts/src/makingview.js", "ts/src/supply.generated.js", "ts/src/planlive.js", "ts/src/floorlive.js", "ts/src/carelive.js", "ts/src/supplyview.js", "ts/src/grouppaylive.js", "ts/src/grouppayview.js", "ts/src/stockview.js", "ts/src/sourcing.generated.js", "ts/src/sourcelive.js", "ts/src/sourceview.js", "ts/src/expenses.generated.js", "ts/src/explive.js", "ts/src/expview.js", "ts/src/commission.generated.js", "ts/src/comlive.js", "ts/src/comview.js", "ts/src/revenue.generated.js", "ts/src/revlive.js", "ts/src/revview.js", "ts/src/fixed.generated.js", "ts/src/fixlive.js", "ts/src/fixview.js", "ts/src/officepages.js", "ts/src/later.js", "ts/src/officeview.js", "ts/src/hr.generated.js", "ts/src/hr.js", "ts/src/project.generated.js", "ts/src/project.js", "ts/src/files.generated.js", "ts/src/files.js", "ts/src/cpqlive.js", "ts/src/signlive.js", "ts/src/contractlive.js", "ts/src/contractview.js", "ts/src/agreelive.js", "ts/src/agreeview.js", "ts/src/fxsample.generated.js", "ts/src/samplefx.js", "ts/src/invlive.js", "ts/src/invview.js", "ts/src/workforce.generated.js", "ts/src/workforcelive.js", "ts/src/workforceview.js", "ts/src/payroll.generated.js", "ts/src/paylive.js", "ts/src/payview.js", "ts/src/talentlive.js", "ts/src/talentview.js", "ts/src/portfolio.generated.js", "ts/src/portlive.js", "ts/src/portview.js", "ts/src/demandlive.js", "ts/src/demandview.js", "ts/src/demandlive.js", "ts/src/demandview.js", "ts/src/success.generated.js", "ts/src/successlive.js", "ts/src/successview.js", "ts/src/service.generated.js", "ts/src/bizcal.js", "ts/src/chat.generated.js", "ts/src/chat.js", "ts/src/inboxlive.js", "ts/src/servicelive.js", "ts/src/golive.generated.js", "ts/src/serviceview.js", "ts/src/checks.generated.js", "ts/src/checkcode.generated.js", "ts/src/checkcode.js", "ts/src/checks.js", "ts/src/checksamples.generated.js", "ts/src/scanview.js", "ts/src/qrread.js", "ts/src/qrwatch.js", "ts/src/scancam.js", "ts/src/checklive.js", "ts/src/inspectlive.js", "ts/src/inspectview.js", "ts/src/checktrustlive.js", "ts/src/checkpage.js", "ts/src/checkhelper.js", "ts/src/checkflows.js", "ts/src/checkflowview.js", "ts/src/checkinsight.js", "ts/src/checkinsightview.js", "ts/src/yesno.generated.js", "ts/src/yesno.js", "ts/src/checkview.js", "ts/src/academy.generated.js", "ts/src/academy.js", "ts/src/academycode.js", "ts/src/academylive.js", "ts/src/academyassist.js", "ts/src/academyshop.js", "ts/src/academylearn.js", "ts/src/academyview.js", "ts/src/communitylive.js", "ts/src/communityview.js", "ts/src/chainlog.js", "ts/src/golivelive.js", "ts/src/golivedoors.js", "ts/src/trustlive.js", "ts/src/shapelive.js", "ts/src/hooklive.js", "ts/src/goliveview.js", "ts/src/keytones.js", "ts/src/chatview.js", "ts/src/chatassist.js", "ts/src/caview.js", "ts/src/ccview.js", "ts/src/chatworld.generated.js", "ts/src/chatreach.js", "ts/src/chatdeal.js", "ts/src/chatgroup.js", "ts/src/chattrust.js", "ts/src/chatlook.js", "ts/src/chatteam.js", "ts/src/cwview.js", "ts/src/cwmore.js", "ts/src/feedback.generated.js", "ts/src/feedlive.js", "ts/src/feedview.js", "ts/src/agents.generated.js", "ts/src/agentlive.js", "ts/src/agentview.js", "ts/src/readlive.js", "ts/src/readview.js", "ts/src/flows.generated.js", "ts/src/flowlive.js", "ts/src/flowview.js", "ts/src/campaigns.generated.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/guarding.generated.js", "ts/src/guardlive.js", "ts/src/guardcare.js", "ts/src/moveassist.js", "ts/src/guardview.js", "ts/src/shipping.generated.js", "ts/src/tracelive.js", "ts/src/tracewide.js", "ts/src/tracecare.js", "ts/src/tracepack.js", "ts/src/traceview.js", "ts/src/motion.generated.js", "ts/src/motionlive.js", "ts/src/coachlive.js", "ts/src/fleetlive.js", "ts/src/fleetview.js", "ts/src/coachview.js", "ts/src/trackers.generated.js", "ts/src/trackerin.js", "ts/src/broadcasts.generated.js", "ts/src/broadcasts.js", "ts/src/voyages.generated.js", "ts/src/sealive.js", "ts/src/flights.generated.js", "ts/src/airlive.js", "ts/src/seaairview.js", "ts/src/growlive.js", "ts/src/growtime.js", "ts/src/growsend.js", "ts/src/growview.js", "ts/src/growth.generated.js", "ts/src/growthlive.js", "ts/src/growthview.js", "ts/src/customerdata.generated.js", "ts/src/cdplive.js", "ts/src/cdpview.js", "ts/src/developers.generated.js", "ts/src/devrules.js", "ts/src/studio.generated.js", "ts/src/studiolive.js", "ts/src/studioapi.js", "ts/src/devfields.js", "ts/src/devplaces.js", "ts/src/devdoor.js", "ts/src/devfile.js", "ts/src/devauto.js", "ts/src/hublive.js", "ts/src/hubview.js", "ts/src/devdocs.generated.js", "ts/src/docslive.js", "ts/src/docsview.js", "ts/src/devlive.js", "ts/src/elsewhere.generated.js", "ts/src/elsewhere.js", "ts/src/signinbutton.generated.js", "ts/src/studiosync.js", "ts/src/studioview.js", "ts/src/devview.js", "ts/src/controlling.generated.js", "ts/src/colive.js", "ts/src/coview.js", "ts/src/forecast.generated.js", "ts/src/forecastlive.js", "ts/src/terrmap.js", "ts/src/forecastview.js", "ts/src/partners.generated.js", "ts/src/partnerlive.js", "ts/src/partnerview.js", "ts/src/board.generated.js", "ts/src/boardlive.js", "ts/src/boardview.js", "ts/src/treasury.generated.js", "ts/src/cashlive.js", "ts/src/cashview.js", "ts/src/trslive.js", "ts/src/trsview.js", "ts/src/c360.js", "ts/src/portal.generated.js", "ts/src/portallive.js", "ts/src/tokens.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/portalbuyer.js", "ts/src/portalview.js", "ts/src/supportal.js", "ts/src/supplierpage.js", "ts/src/supacclive.js", "ts/src/supacctpage.js", "ts/src/supacctpart.js", "ts/src/supplierview.js", "ts/src/supacctview.js", "ts/src/workview.js", "ts/src/history.generated.js", "ts/src/history.js", "ts/src/waysin.generated.js", "ts/src/waysin.js", "ts/src/waysview.js"] : id === "counter-tablet" ? ["ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/turn.js", "ts/src/appshell.js", "ts/src/ads.generated.js", "ts/src/ads.js", ...HIST] : ["rider-phone", "track-page", "stock-scanner", "kitchen-screen", "customer-display"].includes(id) ? ["ts/src/turn.js"] : []), ...(TRAIL_PAGES.includes(id) ? HIST : []), `web/emulators/${id}/app.js`], extraCss: ["web/device/device.css"] })),
  // LynkStatus (build section 6, lane M2): the public status page on a person's own phone
  { id: "status-page", out: "lynkomni-status-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/status.generated.js", "ts/src/statuslive.js", "ts/src/statussignals.js", "ts/src/scorelive.js", "ts/src/statusview.js", "ts/src/checkreport.js", "web/emulators/status-page/app.js"], extraCss: ["web/device/device.css"] },
  { id: "shop-page", out: "lynkomni-shop-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/errorbox.js", "ts/src/hints.js", "ts/src/qr.js", "ts/src/outlink.generated.js", "ts/src/outlink.js", "ts/src/queue.js", "ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/appshell.js", "ts/src/person.generated.js", "ts/src/personscan.js", "ts/src/qrread.js", "ts/src/qrwatch.js", "ts/src/personframe.js", "ts/src/tokens.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/picturescan.js", "ts/src/brandview.js", ...HIST, "ts/src/picturefile.js", "ts/src/market.generated.js", "ts/src/market.js", "ts/src/marketorders.js", ...TRACK_MODULES, "ts/src/marketcare.js", "ts/src/markethelp.js", "ts/src/barread.js", "ts/src/picturelook.js", "ts/src/marketlook.js", "ts/src/marketview.js", "ts/src/drivers.generated.js", "ts/src/drivers.js", "ts/src/checks.generated.js", "ts/src/checks.js", "ts/src/sha256.js", "ts/src/checkcode.generated.js", "ts/src/checkcode.js", "ts/src/checksamples.generated.js", "ts/src/scanview.js", "ts/src/checktrustlive.js", "ts/src/checkpage.js", "web/emulators/shop-page/app.js"], extraCss: ["web/device/device.css"] },
  // LynkFAQ (build section 6, lane M2): the public help page on a person's own phone
  { id: "help-center", out: "lynkomni-help-center.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/help.generated.js", "ts/src/helplive.js", "ts/src/hardwarehelp.generated.js", "ts/src/hardwarehelp.js", "ts/src/soundprefs.js", "ts/src/readaloud.js", "ts/src/assisttrust.generated.js", "ts/src/wronglive.js", "ts/src/wrongview.js", "ts/src/helpview.js", "ts/src/assisthow.generated.js", "ts/src/assisthow.js", "web/emulators/help-center/app.js"], extraCss: ["web/device/device.css"] },
  { id: "support-page", out: "lynkomni-support-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/keytones.js", "ts/src/chat.js", "ts/src/chat.generated.js", "ts/src/chatview.js", "ts/src/bizcal.js", "ts/src/support.generated.js", "ts/src/idformat.js", "ts/src/supportroute.js", "ts/src/supportlive.js", "ts/src/supportfind.js", "ts/src/supporttalk.js", "ts/src/supportcare.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", "ts/src/outputs.js", "ts/src/emailfield.js", "ts/src/supportvisit.js", "ts/src/supportview.js", "ts/src/checks.generated.js", "ts/src/checks.js", "ts/src/checkhelp.js", "ts/src/checkhelpview.js", "web/emulators/support-page/app.js"], extraCss: ["web/device/device.css"] },
  { id: "support-own", out: "lynkomni-support-own.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/tokens.js", "ts/src/hints.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/picturescan.js", "ts/src/brandview.js", "ts/src/emailfield.js", "ts/src/support.generated.js", "ts/src/supportroute.js", "ts/src/supportcare.js", "ts/src/supportplans.generated.js", "ts/src/supportplan.js", "ts/src/supportvisit.js", "ts/src/supportownview.js", "web/emulators/support-own/app.js"], extraCss: ["web/device/device.css", "web/shell/brand.css"] },
  { id: "map-app", out: "lynkomni-map-app.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/soundprefs.js", ...HIST, "ts/src/plans.js", "ts/src/location.generated.js", "ts/src/location.js", "ts/src/map.generated.js", "ts/src/mapstyle.generated.js", "ts/src/mapgeo.js", "ts/src/mapdraw.js", "ts/src/mapnet.js", "ts/src/maplive.js", "ts/src/mapnames.js", "ts/src/mapwork.js", "ts/src/permissions.generated.js", "ts/src/permissions.js", "ts/src/errorbox.js", "ts/src/mapwhere.js", "ts/src/mapsave.js", "ts/src/mapmore.js", "ts/src/maparrive.js", "ts/src/mapui.js", "ts/src/mapplace.js", "ts/src/mapcountries.generated.js", "ts/src/mapcountry.js", "ts/src/mapask.js", "ts/src/mapteam.js", "ts/src/mapsample.generated.js", "ts/src/mapview.js", "web/emulators/map-app/app.js"], extraCss: ["web/device/device.css", "web/shell/map.css"] },   // MAP: LynkMap on a person's own phone, tablet or computer
  { id: "safety-page", out: "lynkomni-safety-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/safety.generated.js", "ts/src/safetylive.js", "ts/src/help.generated.js", "ts/src/soundprefs.js", "ts/src/readaloud.js", "ts/src/safetyview.js", "web/emulators/safety-page/app.js"], extraCss: ["web/device/device.css"] },
  // LynkSupport (build section 6, lane M2): the support team's desk on a staff laptop
  // the pay page, Fix my payment and the download page (section 7, blueprint 67.9 and 67.10): its own modules only
  // the voter's page (VOTE UPDATE 68.14, build section 7): vote.lynkomni.com on the voter's own phone
  { id: "vote-page", out: "lynkomni-vote-page.html", modules: ["ts/src/soundprefs.js", "ts/src/keyboards.generated.js", "ts/src/keyboard.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/errorbox.js", "ts/src/hints.js", "ts/src/qr.js", "ts/src/sha256.js", "ts/src/vote.generated.js", "ts/src/votecrypto.js", "ts/src/votevoter.js", "ts/src/voteview.js", "web/emulators/vote-page/app.js"], extraCss: ["web/device/device.css"] },
  { id: "pay-page", out: "lynkomni-pay-page.html", modules: ["ts/src/keyboards.generated.js", "ts/src/keyboard.js", "ts/src/usernames.generated.js", "ts/src/usernames.js", ...DEVICE_MODULES, "ts/src/turn.js", "ts/src/errorbox.js", "ts/src/hints.js", "ts/src/qr.js", "ts/src/outlink.generated.js", "ts/src/outlink.js", "ts/src/queue.js", "ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/appshell.js", "ts/src/person.generated.js", "ts/src/personscan.js", "ts/src/qrread.js", "ts/src/qrwatch.js", "ts/src/personframe.js", "ts/src/checkout.generated.js", "ts/src/checkout.js", "ts/src/checkoutview.js", "ts/src/cart.js", "ts/src/tokens.js", "ts/src/branding.generated.js", "ts/src/branding.js", "ts/src/cartview.js", "ts/src/fxsample.generated.js", "ts/src/samplefx.js", "web/emulators/pay-page/app.js"], extraCss: ["web/device/device.css"] },
  { id: "support-desk", out: "lynkomni-support-desk.html", modules: [...DEVICE_MODULES, "ts/src/keytones.js", "ts/src/chat.js", "ts/src/chat.generated.js", "ts/src/chatview.js", "ts/src/bizcal.js", "ts/src/support.generated.js", "ts/src/idformat.js", "ts/src/supportroute.js", "ts/src/supportlive.js", "ts/src/help.generated.js", "ts/src/helplive.js", "ts/src/status.generated.js", "ts/src/statuslive.js", "ts/src/supportauto.js", "ts/src/assisttrust.generated.js", "ts/src/wronglive.js", "ts/src/wrongview.js", "ts/src/ads.generated.js", "ts/src/addesk.js", "ts/src/addeskview.js", "ts/src/supportfind.js", "ts/src/supporttalk.js", "ts/src/supportcare.js", "ts/src/ticketboard.js", "ts/src/supportteam.js", "ts/src/supportleadview.js", "ts/src/supportdesk.js", "ts/src/history.generated.js", "ts/src/history.js", "web/emulators/support-desk/app.js"], extraCss: ["web/device/device.css"] },
  // LynkOmni Staff (build section 12, lane M2): the Control Center on a staff laptop, with the feedback desk as its first part
  { id: "control-center", out: "lynkomni-control-center.html", modules: [...DEVICE_MODULES, "ts/src/keytones.js", "ts/src/history.generated.js", "ts/src/history.js", "ts/src/ideasdesk.js", "ts/src/control.generated.js", "ts/src/controlwatch.js", "ts/src/controlview.js", "ts/src/assisttrust.generated.js", "ts/src/chat.js", "ts/src/assisttrust.js", "ts/src/assistquality.generated.js", "ts/src/assistquality.js", "ts/src/qualityview.js", "ts/src/checkdesk.generated.js", "ts/src/checkdesk.js", "ts/src/checkdeskview.js", "ts/src/elsewhere.generated.js", "ts/src/signindesk.js", "ts/src/checktrust.generated.js", "ts/src/checktrust.js", "ts/src/checkreport.js", "ts/src/checktrustview.js", "ts/src/tokens.js", "ts/src/lookreview.generated.js", "ts/src/lookreview.js", "ts/src/lookreviewview.js", "ts/src/legaldesk.generated.js", "ts/src/legaldesk.js", "ts/src/legaldeskview.js", "web/emulators/control-center/app.js"], extraCss: ["web/device/device.css"] },
];

// Every Lynk name on every page carries its plain word (catalog/names.v1.json): the names part joins every page before the
// footer and the shells that use it; the pages with the launcher and search also carry the one-line descriptions.
const NAME_INFO = ["browser-frame", "account-site", "owner-web", "merchant-phone", "website"];
// PLACEHOLDER UPDATE 83: pages whose fields take hints carry the small hint part (ts/src/hints.ts) (format hints with the reader's own digits),
// so the part joins every page first (it imports nothing).
const HINTED = ["merchant-phone", "pos-terminal", "counter-tablet", "account-site", "files-signing"];
for (const e of EMULATORS) if (!e.modules.includes("ts/src/hints.js") && (HINTED.includes(e.id) || e.modules.some((m) => m === "ts/src/queuedesk.js" || m === "ts/src/surveydesk.js" || m === "ts/src/datagrid.js"))) e.modules.unshift("ts/src/hints.js");
// PLACEHOLDER UPDATE 83: every page waits well (ts/src/placeholder.ts PageWait: first open, skeletons, Updating, busy buttons).
// The shared emulator helpers use it, so the part joins every page first (it imports nothing).
for (const e of EMULATORS) { e.modules = e.modules.filter((m) => m !== "ts/src/placeholder.js"); e.modules.unshift("ts/src/placeholder.js"); }
// everything a page keeps on the device goes through the one storage part (COOKIE UPDATE 99; catalog/storage.v1.json)
for (const e of EMULATORS) { e.modules = e.modules.filter((m) => m !== "ts/src/storage.js" && m !== "ts/src/storage.generated.js"); e.modules.unshift("ts/src/storage.generated.js", "ts/src/storage.js"); }
const ALERT_VIEWS = ["ts/src/supportleadview.js", "ts/src/seaairview.js", "ts/src/medask.js", "ts/src/safetyview.js", "ts/src/workview.js", "ts/src/stockview.js", "ts/src/gateview.js", "ts/src/controlview.js", "ts/src/ideasdesk.js", "ts/src/supportview.js", "ts/src/supportvisit.js"];   // views that draw alerts themselves
for (const e of EMULATORS) {
  const at = e.modules.findIndex((m) => m === "ts/src/footer.js" || m.startsWith("SH="));
  // Section 4C point 1: every phone and email field is drawn by ts/src/fields.ts; a page whose screens have such a field carries
  // the part, its checks and the countries' phone rules (before the footer and the shells).
  const appSrc = readFileSync(join(ROOT, "web", "emulators", e.id, "app.ts"), "utf8");
  // Section 4C point 2: every page carries the shared message part (ts/src/errorbox.ts); the field parts build on it.
  const fields = appSrc.includes("ts/src/fields.js") ? ["ts/src/phone.generated.js", "ts/src/codefield.js", "ts/src/emailfield.js", "ts/src/phone.js", "ts/src/fields.js"]
    : appSrc.includes("ts/src/emailfield.js") ? ["ts/src/phone.generated.js", ...(appSrc.includes("ts/src/codefield.js") ? ["ts/src/codefield.js"] : []), "ts/src/emailfield.js"]
    : e.modules.includes("ts/src/surveydesk.js") ? ["ts/src/phone.generated.js", "ts/src/codefield.js"] : [];   // the survey page asks only for a code
  // MENU ORDER (owner 2026-12-18): every page sorts its menus and drop-downs in the reader's alphabet (the alphabets, the sorter
  // in the navigation part, and the shared menu part), ahead of the drop-downs and names that use them.
  const menu = ["ts/src/collation.generated.js", "ts/src/navigation.js", "ts/src/navigation.generated.js", "ts/src/menuorder.js"];
  for (const m of menu) { const k = e.modules.indexOf(m); if (k >= 0) e.modules.splice(k, 1); }
  // LIVE ALERTS (owner 2026-12-24): a page with an alert about real life carries the one alert part, its rules and its register
  const alerts = appSrc.includes("ts/src/alertcard.js") || e.modules.some((m) => m.startsWith("ts/src/") && ALERT_VIEWS.includes(m)) ? ["ts/src/alerts.generated.js", "ts/src/alerts.js", "ts/src/alertcard.js", ...(appSrc.includes("ts/src/medalert.js") ? ["ts/src/medalert.js"] : [])].filter((m) => !e.modules.includes(m)) : [];
  const add = ["ts/src/errorbox.js", ...alerts, ...fields, ...menu, "ts/src/chooser.js", "ts/src/devicenote.js", "ts/src/names.generated.js", "ts/src/names.js", ...(NAME_INFO.includes(e.id) ? ["ts/src/nameinfo.js"] : [])];
  e.modules.splice(at < 0 ? e.modules.length - 1 : at, 0, ...add);
  // EXTERNAL LINKS (owner 2026-12-08): a page that draws links leaving LynkOmni carries the one outside-link part, its QR and the
  // hosts inside LynkOmni (before the footer, which takes the part's link drawer)
  if (appSrc.includes("ts/src/outlink.js")) {
    const top = e.modules.includes("ts/src/usernames.js") ? [] : ["ts/src/usernames.generated.js", "ts/src/usernames.js"];
    const foot = e.modules.findIndex((m) => m === "ts/src/footer.js" || m.startsWith("SH="));
    e.modules.splice(foot < 0 ? e.modules.length - 1 : foot, 0, ...top, ...(e.modules.includes("ts/src/qr.js") ? [] : ["ts/src/qr.js"]), "ts/src/outlink.generated.js", "ts/src/outlink.js");
  }
  // PERMISSIONS UPDATE (owner 2026-12-08): a page that asks for device access or shows team roles carries the one permissions part
  if (appSrc.includes("ts/src/permissions.js") && !e.modules.includes("ts/src/permissions.js")) e.modules.splice(e.modules.length - 1, 0, "ts/src/permissions.generated.js", "ts/src/permissions.js");
  if (appSrc.includes("ts/src/workapps.js")) e.modules.splice(e.modules.length - 1, 0, ...["ts/src/elsewhere.generated.js", "ts/src/devrules.js", "ts/src/workapps.js"].filter((m) => !e.modules.includes(m)));   // work apps: the owner's page (Continue with LynkOmni)
  if (appSrc.includes("ts/src/passview.js")) e.modules.splice(e.modules.length - 1, 0, ...["ts/src/elsewhere.generated.js", "ts/src/qr.js", "ts/src/passview.js"].filter((m) => !e.modules.includes(m)));   // passes and certificates (Continue with LynkOmni)
  if (appSrc.includes("ts/src/suggestview.js") && !e.modules.includes("ts/src/suggestview.js")) e.modules.splice(e.modules.length - 1, 0, "ts/src/suggest.generated.js", "ts/src/suggest.js", "ts/src/suggestview.js");   // suggested connections: the rules, then the card part
  // DRIVER UPDATE D26: a page that shows the Hardware page carries its rules, its engine and its one view
  if (appSrc.includes("ts/src/hwview.js")) e.modules.splice(e.modules.length - 1, 0, ...["ts/src/sha256.js", "ts/src/drivers.generated.js", "ts/src/drivers.js", "ts/src/errorbox.js"].filter((m) => !e.modules.includes(m)), "ts/src/hwrules.generated.js", "ts/src/hwrules.js", "ts/src/hwlive.js", "ts/src/hwview.js");
  // FEEDBACK UPDATE (owner 2026-12-17): every device shell, and every page that draws the ideas board, carries LynkFeedback's one shared part
  { const ds = e.modules.indexOf("ts/src/deviceshell.js"), at = ds >= 0 ? ds : appSrc.includes("ts/src/ideasview.js") ? e.modules.length - 1 : -1;
    if (at >= 0 && !e.modules.includes("ts/src/ideasview.js")) e.modules.splice(at, 0, ...["ts/src/idformat.js", "ts/src/errorbox.js"].filter((m) => !e.modules.includes(m)), "ts/src/ideas.generated.js", "ts/src/ideaslive.js", "ts/src/ideasview.js"); }
  if (appSrc.includes("ts/src/blogview.js") && !e.modules.includes("ts/src/blogview.js")) e.modules.splice(e.modules.length - 1, 0, ...["ts/src/errorbox.js", "ts/src/phone.generated.js", "ts/src/emailfield.js", "ts/src/hints.js"].filter((m) => !e.modules.includes(m)), "ts/src/blog.generated.js", "ts/src/bloglive.js", ...["ts/src/sha256.js"].filter((m) => !e.modules.includes(m)), "ts/src/letter.generated.js", "ts/src/letterlive.js", "ts/src/blogview.js");   // LynkBlog: the register, the engine, LynkLetter's register and engine, then its pages
}

// NOTICE part 4 (owner 2026-12-25): every page that rings, chats or has Device settings plays the person's own sounds through the one
// player (ts/src/soundplay.ts), and Device settings carries the sound screen; the rules come first, straight after the storage part.
for (const e of EMULATORS) {
  const kit = e.modules.includes("ts/src/emkit.js") || e.modules.includes("ts/src/soundview.js"), src = readFileSync(join(ROOT, "web", "emulators", e.id, "app.ts"), "utf8");
  if (!kit && !e.modules.some((m) => m === "ts/src/chatview.js" || m === "ts/src/alertcard.js") && !src.includes("ts/src/soundplay.js")) continue;
  const part = ["ts/src/sounds.generated.js", "ts/src/soundchoice.generated.js", "ts/src/parts.generated.js", "ts/src/notice.generated.js", "ts/src/notice.js", "ts/src/sounds.js", "ts/src/keytones.js", "ts/src/soundprefs.js", "ts/src/soundplay.js", ...(kit ? ["ts/src/soundedit.js", "ts/src/soundmove.js", "ts/src/soundview.js"] : [])];

  e.modules = e.modules.filter((m) => !part.includes(m)); e.modules.splice(e.modules.indexOf("ts/src/storage.js") + 1, 0, ...part);
}

for (const e of EMULATORS) if (e.modules.includes("ts/src/sharedview.js") || readFileSync(join(ROOT, "web", "emulators", e.id, "app.ts"), "utf8").includes("ts/src/noticemore.js")) {
  const at = e.modules.indexOf("ts/src/sharedview.js"), part = ["ts/src/parts.generated.js", "ts/src/notice.generated.js", "ts/src/notice.js"].filter((m) => !e.modules.includes(m));
  e.modules.splice(at < 0 ? e.modules.length - 1 : at, 0, ...part, "ts/src/noticemore.js");   // what came, who may send, what rang most
}
// the device's own top bar and locked screen, on every device page (ts/src/noticedevice.ts)
for (const e of EMULATORS) if (e.modules.includes("ts/src/emkit.js") || e.modules.includes("ts/src/deviceshell.js")) {
  const first = Math.min(...["ts/src/emkit.js", "ts/src/deviceshell.js"].map((m) => e.modules.indexOf(m)).filter((i) => i >= 0));
  e.modules.splice(first, 0, ...["ts/src/parts.generated.js", "ts/src/notice.generated.js", "ts/src/notice.js"].filter((m) => !e.modules.includes(m)), "ts/src/noticeout.js", "ts/src/noticedevice.js");
}
// NOTICE's own cards: notification health, how much, quiet times and the privacy card (ts/src/noticecards.ts); installing alone is ts/src/noticeinstall.ts.
for (const e of EMULATORS) {
  const src = readFileSync(join(ROOT, "web", "emulators", e.id, "app.ts"), "utf8"), cards = src.includes("ts/src/noticecards.js"), kept = src.includes("ts/src/noticekept.js");
  if (!cards && !src.includes("ts/src/noticeinstall.js")) continue;
  e.modules.splice(e.modules.length - 1, 0, ...["ts/src/parts.generated.js", "ts/src/notice.generated.js", "ts/src/notice.js", "ts/src/noticeout.js", "ts/src/noticeinstall.js"].filter((m) => !e.modules.includes(m)), ...(cards ? ["ts/src/noticecards.js"] : []), ...(kept ? ["ts/src/noticekept.js"] : []));
}

const read = (p) => readFileSync(p, "utf8");
const tsc = process.env.TSC || "tsc";
execFileSync(tsc, ["-p", join(WEB, "tsconfig.json")], { stdio: "inherit" });

// Comments are for people reading the source, not for phones downloading the file: whole-line // comments and /** ... */
// blocks that start a line are dropped (never inside code: a line that starts a comment holds no code, and TypeScript output
// keeps strings on their own lines). Trailing comments after code stay, which is always safe.
function stripComments(js) {
  return js.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n/gm, "").replace(/^[ \t]*\/\/.*\n/gm, "");
}
// Join ES modules into one script: drop import lines and the export keyword. Modules are listed in dependency order.
// A module listed as "NS=path" is joined in its own scope and reached through that name (import * as NS from "path"), so its
// names never clash with the device modules' own (ts/src/shell.ts and ts/src/emulator.ts both have esc, Link and state).
const MISSING = new Set();   // modules imported but not joined, reported together after every emulator is bundled
const DUPLICATES = new Set();
function bundle(list, opt = {}) {
  const mods = [...new Set(list)];                                   // a module listed twice (a page's own list and a shared kit) is joined once
  const flat = [...mods, ...(opt.also ?? [])].map((x) => (x.includes("=") ? x.split("=")[1].split("+").pop() : x));   // what the joined modules can reach (a group's files stay inside the group; a later part also reaches the first part's)
  const parts = mods.map((spec) => {
    const [ns, group] = spec.includes("=") ? spec.split("=") : [null, spec];
    if (ns && group.includes("+")) {           // "NS=a.js+b.js": a module with its own helpers, joined together in one scope
      const files = group.split("+"), last = files[files.length - 1];
      const inner = bundle.part(files, [...flat, ...files]);
      const names = [...read(join(WEB, ".build", last)).matchAll(/^export (?:const|function|class|let|async function) (\w+)/gm)].map((x) => x[1]);
      return `// ---- ${group} (as ${ns})\nconst ${ns} = (() => {\n${inner}\nreturn { ${names.join(", ")} };\n})();`;
    }
    const m = group;
    const js = read(join(WEB, ".build", m));
    // joining drops import lines, so a renamed import (import { A as B }) would leave B undefined at run time: refuse it here
    const renamed = [...js.matchAll(/^import\s*\{([^}]*)\}/gm)].map((x) => x[1]).join(",").split(",").map((x) => x.trim()).filter((x) => /\sas\s/.test(x) && !x.startsWith("type "));
    if (renamed.length) throw new Error(`${m}: renamed imports are not joined (${renamed.join(", ")}); import the name as it is exported`);
    // every module a file imports (values, not types) must be joined too, or its names are undefined at run time: refuse a missing one
    const listed = new Set(flat);
    for (const [, what, from] of js.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)";/gm).map((x) => [x[0], x[1], x[2]])) {
      if (what) continue;
      const target = join(dirname(m), from).replace(/\\/g, "/");
      if (!listed.has(target)) MISSING.add(`${m} imports ${target}`);
    }
    const body = stripComments(js).replace(/^import[^;]*;\s*$/gm, "").replace(/^export \{\s*\};?\s*$/gm, "").replace(/^export (?=(const|function|class|let|async))/gm, "");
    if (!ns) return `// ---- ${m}\n` + body;
    const names = [...js.matchAll(/^export (?:const|function|class|let|async function) (\w+)/gm)].map((x) => x[1]);
    return `// ---- ${m} (as ${ns})\nconst ${ns} = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();`;
  });
  // joined modules share one scope: two top-level declarations with one name would silently replace each other (a function)
  // or fail at load (a const), so refuse any name declared twice
  const seen = new Map(opt.taken ?? []);
  for (const [i, part] of parts.entries()) {
    if (/^const \w+ = \(\(\) => \{/m.test(part.split("\n")[1] ?? "")) continue;          // a namespaced group keeps its names inside
    for (const name of topNames(part)) {
      if (seen.has(name)) DUPLICATES.add(`${name} (${seen.get(name)} and ${mods[i]})`); else seen.set(name, mods[i]);
    }
  }
  // the names handed to a later part are only those really declared at the top (topNames reads loosely; a quote in a regular
  // expression can make it read a parameter as a name, which is harmless for the duplicate check but not here)
  const declared = (part, n) => new RegExp(`^(?:async )?(?:function\\*? |class )${n}\\b|^(?:const|let) (?:[^\\n]*?[,]\\s*)?${n}\\s*=`, "m").test(part);
  if (opt.names) for (const part of parts) if (!/^const \w+ = \(\(\) => \{/m.test(part.split("\n")[1] ?? "")) { for (const n of topNames(part)) if (declared(part, n)) opt.names.add(n); } else opt.names.add(/^const (\w+) =/m.exec(part)[1]);
  return `"use strict";\n(() => {\n${opt.head ?? ""}${parts.join("\n")}\n${opt.tail ?? ""}})();`;
}
// LITE UPDATE 96: the office and work views and their engines (LynkAcc, LynkInv, LynkCRM, LynkStat, LynkHR, LynkProj, LynkFiles)
// are a page's later part: joined into a second script after the other languages, run once the first screen is drawn, and
// reached by the first part only through ts/src/later.ts (late, madeLater). LATER_ROOTS are the names the later part hands over.
const LATER_ROOTS = { "ts/src/officeview.js": ["OfficeView"], "ts/src/workview.js": ["WorkView"], "ts/src/portlive.js": ["pfInvoicerFor"], "ts/src/deskdemo.js": ["DeskDemo"], "ts/src/outsideview.js": ["OutsideDesk", "otSample"], "ts/src/cartdemo.js": ["CartDemo"], "ts/src/marketpublic.js": ["PublicDemo"], "ts/src/noticeinstall.js": ["InstallHost", "installCardHtml", "installedHtml", "switchCardHtml"], "ts/src/docslive.js": ["docAt", "docPage"], "ts/src/docsview.js": ["DocsView", "docsKeep"] };
const valueImports = (m) => [...read(join(WEB, ".build", m)).matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)";/gm)].filter((x) => !x[1]).map((x) => join(dirname(m), x[2]).replace(/\\/g, "/"));
function splitLater(mods) {
  const plain = mods.filter((m) => !m.includes("="));
  if (!plain.some((m) => m in LATER_ROOTS)) return null;
  const reach = (from) => { const seen = new Set(), todo = [...from]; while (todo.length) { const m = todo.pop(); if (seen.has(m) || !plain.includes(m)) continue; seen.add(m); todo.push(...valueImports(m)); } return seen; };
  const fromLater = reach(Object.keys(LATER_ROOTS).filter((m) => plain.includes(m)));
  const early = reach(mods.filter((m) => m.includes("=") || !fromLater.has(m)).filter((m) => !m.includes("=")));
  const later = plain.filter((m) => !early.has(m));
  if (!later.length) return null;                           // a page whose own first screen is one of these parts (the developers' page) has no later part
  return { early: mods.filter((m) => !later.includes(m)), later, hand: Object.entries(LATER_ROOTS).filter(([m]) => later.includes(m)).flatMap(([, n]) => n) };
}
/** The first part's names a later part may not read: a `let` the first part may still change would reach it as an old copy. */
const LET_NAMES = (js) => [...js.matchAll(/^let (\w+)/gm)].map((x) => x[1]);
/** Every name a module declares at its top level, including the later names of one statement ("const A = 1, B = 2"):
 *  a scan that skips strings, comments and anything inside brackets, so only the statement's own names are read. */
function topNames(src) {
  const out = [];
  for (const m of src.matchAll(/^(?:async )?(?:function\*? |class )(\w+)/gm)) out.push(m[1]);
  for (const m of src.matchAll(/^(?:const|let) /gm)) {
    let i = m.index + m[0].length, depth = 0, expectName = true;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '"' || ch === "'" || ch === "`") { const q = ch; i++; while (i < src.length && src[i] !== q) { if (src[i] === "\\") i++; i++; } i++; continue; }
      if (ch === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (ch === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2); if (i < 0) break; i += 2; continue; }
      if ("([{".includes(ch)) depth++;
      else if (")]}".includes(ch)) depth--;
      else if (depth === 0 && ch === ";") break;
      else if (depth === 0 && ch === "\n" && /^\S/.test(src[i + 1] ?? "") && !/^[.?:+\-*/|&=,]/.test(src[i + 1] ?? "")) break;
      else if (depth === 0 && ch === ",") expectName = true;
      else if (expectName && /[A-Za-z_$]/.test(ch)) { const name = /^[A-Za-z_$][\w$]*/.exec(src.slice(i))[0]; out.push(name); i += name.length; expectName = false; continue; }
      else if (expectName && !/\s/.test(ch)) expectName = false;
      i++;
    }
  }
  return out;
}
// The plain bodies of a group of modules (for "NS=a.js+b.js"), checked like any other module.
bundle.part = (files, flat) => files.map((m) => {
  const js = read(join(WEB, ".build", m));
  for (const [, what, from] of js.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)";/gm).map((x) => [x[0], x[1], x[2]])) {
    if (!what && !flat.includes(join(dirname(m), from).replace(/\\/g, "/"))) MISSING.add(`${m} imports ${join(dirname(m), from)}`);
  }
  return `// ---- ${m}\n` + stripComments(js).replace(/^import[^;]*;\s*$/gm, "").replace(/^export \{\s*\};?\s*$/gm, "").replace(/^export (?=(const|function|class|let|async))/gm, "");
}).join("\n");

// Country packs travel compact (build_data.py): inflate each pack's service states and payment readiness before the app starts.
// The data travels compressed (owner speed budget): only the English words stay plain, so the checks in tests/test_emulators.py
// can read them and the file stays small. Everything else (other languages, country packs, pictures, brand) is
// deflate-compressed, about a quarter of its size, and unpacked by the browser's own DecompressionStream before the app
// starts. A real app downloads one language and one country at a time; this demo file carries them all.
function packData(D) {
  const { i18n = {}, ...rest } = D;
  const { en, ...langs } = i18n;
  // Each language's words are packed on their own (section 4C, 25 November 2026): a page shows one language, so it unpacks only
  // that one, the moment it is first used; the names and writing direction of every language stay ready for the pickers.
  // The word names are written once (K); each language is the list of its words in that order (null where it has none).
  const meta = {}, L = {}, K = [...new Set(Object.values(langs).flatMap((p) => Object.keys(p.texts ?? {})))];
  for (const [k, p] of Object.entries(langs)) { const { texts = {}, ...m } = p; meta[k] = m; L[k] = deflateRawSync(Buffer.from(JSON.stringify(K.map((w) => (w in texts ? texts[w] : null)))), { level: 9 }).toString("base64"); }
  const Z = deflateRawSync(Buffer.from(JSON.stringify({ ...rest, i18n: meta, K })), { level: 9 }).toString("base64");
  return { i18n: en ? { en } : {}, Z, L };
}
/** The other languages travel after the app script, in a <template> the parser reaches after the first screen is drawn, so they never
 *  hold up the first screen (owner speed budget); a language is unpacked from there the first time it is chosen. */
const langBlock = (L) => `<template id="lynk-langs">${JSON.stringify(L).replace(/</g, "\\u003c")}</template>`;
// A small raw-deflate reader (the format of RFC 1951), so a language's words unpack the moment they are first needed, without
// waiting: the browser's own DecompressionStream only answers later.
const INFLATE_RAW = `function inflateRaw(src) {
  const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577], DE = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const ORD = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
  let pos = 0, buf = 0, cnt = 0, out = new Uint8Array(src.length * 6 + 1024), o = 0;
  const bit = () => { if (!cnt) { buf = src[pos++]; cnt = 8; } const b = buf & 1; buf >>= 1; cnt--; return b; };
  const bits = (n) => { let v = 0; for (let i = 0; i < n; i++) v |= bit() << i; return v; };
  const room = (n) => { if (o + n > out.length) { const g = new Uint8Array(Math.max(out.length * 2, o + n)); g.set(out); out = g; } };
  const table = (len, n) => { const c = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(n); for (let i = 0; i < n; i++) c[len[i]]++; c[0] = 0; for (let i = 1; i < 16; i++) off[i] = off[i - 1] + c[i - 1]; for (let i = 0; i < n; i++) if (len[i]) sym[off[len[i]]++] = i; return { c, sym }; };
  const decode = (t) => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bit(); const n = t.c[l]; if (code - first < n) return t.sym[index + code - first]; index += n; first = (first + n) << 1; code <<= 1; } throw new Error("bad code"); };
  let fin;
  do {
    fin = bit(); const type = bits(2);
    if (type === 0) { cnt = 0; const n = src[pos] | (src[pos + 1] << 8); pos += 4; room(n); out.set(src.subarray(pos, pos + n), o); o += n; pos += n; continue; }
    let lt, dt;
    if (type === 1) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); lt = table(l, 288); dt = table(new Uint8Array(30).fill(5), 30); }
    else { const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19); for (let i = 0; i < hc; i++) cl[ORD[i]] = bits(3);
      const ct = table(cl, 19), l = new Uint8Array(hl + hd); let i = 0;
      while (i < hl + hd) { const s = decode(ct); if (s < 16) l[i++] = s; else if (s === 16) { const p = l[i - 1], r = 3 + bits(2); for (let k = 0; k < r; k++) l[i++] = p; } else { const r = s === 17 ? 3 + bits(3) : 11 + bits(7); for (let k = 0; k < r; k++) l[i++] = 0; } }
      lt = table(l.subarray(0, hl), hl); dt = table(l.subarray(hl), hd); }
    for (;;) { let s = decode(lt); if (s < 256) { room(1); out[o++] = s; continue; } if (s === 256) break; s -= 257; const n = LB[s] + bits(LE[s]); const d = decode(dt); const dist = DB[d] + bits(DE[d]); room(n); for (let k = 0; k < n; k++, o++) out[o] = out[o - dist]; }
  } while (!fin);
  return out.subarray(0, o);
}`;
// a plain loop turns the packed text into bytes about ten times faster than Uint8Array.from with a callback (LynkPOS start-up, 19 November 2026)
const UNPACK = `try { const s = atob(DATA.Z), z = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) z[i] = s.charCodeAt(i); const x = JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()); const en = DATA.i18n; Object.assign(DATA, x); DATA.i18n = { ...en, ...x.i18n }; delete DATA.Z; let LJ = null; const LL = () => { if (!LJ) { const el = document.getElementById("lynk-langs"); if (el && document.readyState !== "loading") LJ = JSON.parse(el.content.textContent || "{}"); } return LJ; }; for (const k of Object.keys(DATA.i18n)) { if (k === "en") continue; const p = DATA.i18n[k]; let v; Object.defineProperty(p, "texts", { enumerable: true, configurable: true, get() { const b = LL()?.[k]; if (b === undefined) return {}; if (v === undefined) { const s2 = atob(b), z2 = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) z2[i] = s2.charCodeAt(i); const a = JSON.parse(new TextDecoder().decode(inflateRaw(z2))); v = {}; for (let i = 0; i < a.length; i++) if (a[i] !== null) v[DATA.K[i]] = a[i]; } return v; } }); } delete DATA.L; } catch { document.body.textContent = "This browser is too old for this demo. Please open it in a current browser."; return; }`;
const INFLATE = `for (const p of Object.values(DATA.packs)) { p.services = DATA.serviceCatalog.map((s, i) => ({ ...s, state: p.st[i] === "a" ? "available" : "coming_soon" })); p.ready = Object.fromEntries(DATA.methods.map((m, i) => [m, { ok: p.ok[i] === "1", message: DATA.offMessage }])); }`;
const tokens = read(join(ROOT, "design", "generated", "tokens.css"));
// Brand fonts travel inside the file (offline, no font site). Only the Latin files: other scripts use the device font.
const fontCss = read(join(ROOT, "design", "fonts.css")).match(/@font-face\s*\{[^}]*\}/g)
  .filter((b) => /-latin\.woff2/.test(b))
  .map((b) => b.replace(/url\('\/fonts\/([\w-]+\.woff2)'\)/, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, "design", "fonts", f)).toString("base64")})`))
  .join("\n")
  // and every script rule of the font register (taller lines for Arabic and Indian scripts, never spacing or capitalising letters
  // that join or ideographs, right to left): they apply whatever font the device uses (owner check, 19 November 2026)
  + "\n" + read(join(ROOT, "design", "fonts.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*\{[^}]*\}/g, "").split("\n").filter((l) => l.trim()).join("\n");
// The page's own tab icon (brand surface "favicon"): the light-theme emblem when the browser is light, the dark-theme emblem when it is dark.
// a small data address: double quotes become single quotes and only the characters an address cannot carry are escaped
// (far smaller than escaping everything, so the two favicons cost little in every file)
const svgUri = (svg) => `data:image/svg+xml,${svg.replace(/\s+(role|aria-label|focusable)="[^"]*"/g, "").replace(/"/g, "'").replace(/\s+/g, " ").replace(/[%#<>{}|\\^`[\]]/g, (c) => encodeURIComponent(c))}`;
const faviconLinks = (f) => `<link rel="icon" type="image/svg+xml" media="(prefers-color-scheme: light)" href="${svgUri(f.light)}">\n<link rel="icon" type="image/svg+xml" media="(prefers-color-scheme: dark)" href="${svgUri(f.dark)}">`;
// Safe page settings (MASTER UPDATE 59, web/pagesafety.v1.json, the same file core/pagesafety.py reads): nothing loads from
// elsewhere and only this page's own script runs, pinned by its SHA-256 hash. The policy goes right after the charset line.
const SAFETY = JSON.parse(read(join(WEB, "pagesafety.v1.json")));
function withPolicy(html) {
  const hashes = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => `'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`).join(" ") || "'none'";
  const csp = Object.entries(SAFETY.directives).map(([k, v]) => `${k} ${v === "HASHES" ? hashes : v}`).join("; ");
  if (!html.includes('<meta charset="utf-8">')) throw new Error("every page starts with <meta charset=\"utf-8\">");
  return html.replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
}
// The font register's script rules sit on the element that carries lang and are inherited. A page's own rules that space out or
// capitalise letters (badges, small headings) would beat inheritance, so each page gets the script rule again for exactly those
// selectors: letters that join and ideographs are never spaced or capitalised anywhere, and the rule stays as fast as the page's
// own rules (owner font check, 19 November 2026; tests/test_emulators.py ScriptRules).
const SCRIPT_RULES = [...read(join(ROOT, "design", "fonts.css")).matchAll(/^((?:\[lang\|="[\w-]+"\](?:, )?)+) (\{[^}]*!important[^}]*\})$/gm)]
  .map((m) => ({ langs: m[1].split(", "), body: m[2] }));
function withScriptCover(html) {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const sels = new Set();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decl = m[2], sel = m[1].trim();
    if (sel.startsWith("@") || /^(from|to|[\d.]+%)/.test(sel) || sel.includes("[lang|=")) continue;
    const spaced = /letter-spacing\s*:\s*(?!0\b|0\s*!|normal)[^;]+/.test(decl), caps = /text-transform\s*:\s*(uppercase|capitalize)/.test(decl);
    if (spaced || caps) for (const s of sel.split(",")) if (s.trim()) sels.add(s.trim());
  }
  if (!sels.size) return html;
  const cover = SCRIPT_RULES.map((r) => `:is(${r.langs.join(", ")}) :is(${[...sels].join(", ")}) ${r.body}`).join("\n");
  return html.replace("</style>", () => `/* script cover */\n${cover}\n</style>`);
}
// The first part hands every name it declares to the later part (window.__lynkEarly) and starts it once both are there; the later
// part reads them, joins its modules, hands LATER_ROOTS' names back (window.__lynkLate) and tells the page ("lynk-late"). It runs
// after the first screen whichever arrives first, and only once.
const LATE_START = `if (globalThis.__lynkLateRun) setTimeout(globalThis.__lynkLateRun, 0);`;
let LATER_NAMES = null;
function laterFirst(split, all) {
  const names = new Set();
  bundle(all);                                              // the whole page is still checked as one: nothing missing, no name twice
  const code = bundle(split.early, { names, tail: "" });
  LATER_NAMES = { early: names, lets: new Set(split.early.filter((m) => !m.includes("=")).flatMap((m) => LET_NAMES(read(join(WEB, ".build", m))))) };
  return code.replace(/\n\}\)\(\);$/, `\nglobalThis.__lynkEarly = { ${[...names].join(", ")} };\n${LATE_START}\n})();`);
}
function laterSecond(split) {
  const { early, lets } = LATER_NAMES;
  const body = bundle(split.later, { also: split.early, taken: [...early].map((n) => [n, "the first part"]), head: `const { ${[...early].join(", ")} } = globalThis.__lynkEarly;\n`, tail: `globalThis.__lynkLate = { ${split.hand.join(", ")} };\ndispatchEvent(new Event("lynk-late"));\n` });
  const code = body.slice(body.indexOf("\n", body.indexOf("globalThis.__lynkEarly;"))).replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');   // strings never count
  for (const n of lets) if (new RegExp(`(?<![\\w$.])${n}(?![\\w$]|\\s*:(?!:))`).test(code) && !new RegExp(`\\b(?:const|let|var|function)\\s+${n}\\b|[(,]\\s*${n}\\s*[,)=]`).test(code)) MISSING.add(`the later part reads ${n}, which the first part may still change (a let): hand it over through a function`);
  return `\n<script>"use strict";\nglobalThis.__lynkLateRun = () => { if (globalThis.__lynkLateDone) return; globalThis.__lynkLateDone = true;\n${body}\n};\nif (globalThis.__lynkEarly) setTimeout(globalThis.__lynkLateRun, 0);</script>`;
}
const EARLY_FIT = `(() => { const r = document.getElementById("rig"); const w = r ? Number(r.dataset.width) : 0; if (w) document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / w))); })();`;
let stale = [];
let GALLERY_DATA = null;   // the Business app's build data: its icons and product names fill the part gallery
// The website's first download counts most (catalog/lite.v1.json): it carries only the modules its own page reaches, or that its later part does.
{ const site = EMULATORS.find((e) => e.id === "website"), app = "web/emulators/website/app.js", seen = new Set(), todo = [app, ...Object.keys(LATER_ROOTS).filter((m) => site.modules.includes(m)), ...site.modules.filter((m) => m.includes("=")).flatMap((m) => m.split("=")[1].split("+"))];
  while (todo.length) { const m = todo.pop(); if (seen.has(m) || !existsSync(join(WEB, ".build", m))) continue; seen.add(m); todo.push(...valueImports(m)); }
  site.styles = site.modules;                               // its look stays whole: some shared rules live in another part's style file
  site.modules = site.modules.filter((m) => m.includes("=") || seen.has(m)); }
for (const e of EMULATORS) {
  if (process.env.LYNK_ONLY && !process.env.LYNK_ONLY.split(",").includes(e.id)) continue;       // while working: only these pages (a finished piece is always built whole)
  const D = JSON.parse(execFileSync("python3", [join(WEB, "emulators", "build_data.py"), e.id], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }));
  if (e.id === "merchant-phone") GALLERY_DATA = D;
  const dir = join(WEB, "emulators", e.id);
  // The device drawing is scaled to the window before the first paint, so nothing jumps while the page loads (speed target, INTERFACE UPDATE 73.8)
  let html = read(join(dir, "shell.html")).replace("<script>/*@SCRIPT@*/</script>", () => `<script>${EARLY_FIT}</script>\n<script>/*@SCRIPT@*/</script>`).replace("</head>", () => "<style>html:not([data-shown]) body { visibility: hidden; }</style>\n</head>")
    .replace("/*@TOKENS@*/", () => fontCss + "\n" + tokens)
    .replace("/*@STYLE@*/", () => ["web/shell/iconsize.css", "web/shell/layout.css", "web/shell/menuorder.css", ...(/setIdentityPictures\(DATA|setChatPictures\(DATA/.test(readFileSync(join(ROOT, `web/emulators/${e.id}/app.ts`), "utf8")) ? ["web/shell/identity.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/keyboard.js") ? ["web/shell/keyboard.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/hwview.js") ? ["web/shell/hardware.css"] : []), ...(e.extraCss ?? []), ...((e.styles ?? e.modules).includes("ts/src/footer.js") ? ["web/footer/footer.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/names.js") ? ["web/shell/names.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/blogview.js") ? ["web/shell/blog.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/docsview.js") ? ["web/shell/docs.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/ideasview.js") ? ["web/shell/ideas.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/errorbox.js") ? ["web/shell/fields.css"] : []), ...((e.styles ?? e.modules).some((m) => m.endsWith("ts/src/usernames.js")) ? ["web/shell/handle.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/deviceshell.js") ? ["web/device/deviceshell.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/devicemode.js") ? ["web/device/devicemode.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/trackview.js") ? ["web/tracking/tracking.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/notify.js") || (e.styles ?? e.modules).includes("ts/src/queuedesk.js") || (e.styles ?? e.modules).includes("ts/src/surveydesk.js") ? ["web/shell/parts.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/devicekit.js") ? ["web/device/deviceparts.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/placeholder.js") ? ["web/shell/placeholder.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/ads.js") ? ["web/shell/ads.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/emkit.js") ? ["web/device/emkit.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/appshell.js") ? ["web/shell/appshell.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/personframe.js") ? ["web/shell/person.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/alertcard.js") ? ["web/shell/alerts.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/mydata.js") ? ["web/shell/mydata.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/mychecks.js") || (e.styles ?? e.modules).includes("ts/src/checkpage.js") || (e.styles ?? e.modules).includes("ts/src/checkview.js") ? ["web/shell/mychecks.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/academylearn.js") ? ["web/shell/academy.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/chatview.js") ? ["web/shell/chat.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/assistview.js") ? ["web/shell/assist.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/pagekit.js") ? ["web/shell/pagekit.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/officeview.js") || (e.styles ?? e.modules).includes("ts/src/portalbuyer.js") ? ["web/shell/office.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/sharedview.js") ? ["web/shell/sharedview.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/waysview.js") ? ["web/shell/waysin.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/site.js") ? ["web/shell/site.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/history.js") ? ["web/shell/history.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/brandview.js") ? ["web/shell/brand.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/outlink.js") ? ["web/shell/outlink.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/permissions.js") ? ["web/shell/permissions.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/soundview.js") ? ["web/shell/sounds.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/noticedevice.js") || (e.styles ?? e.modules).includes("ts/src/noticeinstall.js") || (e.styles ?? e.modules).includes("ts/src/noticemore.js") ? ["web/shell/notice.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/suggestview.js") ? ["web/shell/suggest.css"] : []), ...((e.styles ?? e.modules).includes("ts/src/checkreport.js") ? ["web/shell/checkreport.css"] : [])].map((c) => read(join(ROOT, c))).join("\n") + "\n" + read(join(dir, "style.css")))   // the footer's styles travel with the footer module
    .replace("/*@BODYMARK@*/", () => D.brand.body)
    .replace("/*@FAVICON@*/", () => `<span class="fav-l">${D.brand.favicon.light}</span><span class="fav-d">${D.brand.favicon.dark}</span>`)
    .replace("</head>", () => `${faviconLinks(D.brand.favicon)}\n</head>`)
    .replace(/\/\*@I:([a-z0-9-]+)@\*\//g, (_, id) => `<span class="ic" aria-hidden="true">${D.icons[id] ?? (() => { throw new Error(`unknown icon ${id}`); })()}</span>`)
    .replace("<script>/*@SCRIPT@*/</script>", () => { const { L, ...P } = packData(D); const all = ["ts/src/inpage.js", ...e.modules], split = splitLater(all); return `<script>const DATA = ${JSON.stringify(P).replace(/</g, "\\u003c")};\n(async () => {\n${INFLATE_RAW}\n${UNPACK}\n${INFLATE}\n${split ? laterFirst(split, all) : bundle(all)}\ndocument.documentElement.dataset.shown = "1"; window.__readyAt = performance.now();\nconst R = () => { document.documentElement.dataset.ready = "1"; }; if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", R, { once: true }); else R();\n})();</script>\n${langBlock(L)}${split ? laterSecond(split) : ""}`; });
  html = withScriptCover(html);
  html = withPolicy(html);
  const target = join(OUT, e.out);
  if (process.argv.includes("--check")) {
    if (!existsSync(target) || read(target) !== html) stale.push(e.out);
  } else {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(target, html);
    console.log(`wrote web/emulators/dist/${e.out} (${Math.round(html.length / 1024)} KB)`);
    if (e.id === "website") {   // the full-screen copy: the same page, opened with no frame or panel (data-view="site")
      mkdirSync(join(OUT, "full"), { recursive: true });
      writeFileSync(join(OUT, "full", e.out), html.replace('<html lang="en">', '<html lang="en" data-view="site">'));
      console.log(`wrote web/emulators/dist/full/${e.out} (the website full screen)`);
    }
  }
}
if (process.env.LYNK_ONLY) process.exit(0);
// The part gallery of the showcase (INTERFACE UPDATE 73.8): every app-shell and page-template part, drawn by the real parts.
{
  const { galleryHtml } = await import(join(WEB, ".build", "ts", "src", "gallery.js"));
  const { NAV } = await import(join(WEB, ".build", "ts", "src", "navigation.generated.js"));
  const { DEVICES } = await import(join(WEB, ".build", "ts", "src", "interfaces.generated.js"));
  const words = { ...JSON.parse(read(join(WEB, "navigation", "strings.en.json"))), ...JSON.parse(read(join(WEB, "chat", "strings.en.json"))), ...JSON.parse(read(join(WEB, "assist", "strings.en.json"))) };
    const names = Object.fromEntries(GALLERY_DATA.launcher.map((x) => [x.family, x.name]));
  // LynkAssist's and LynkSupport's profile pictures (CHAT IDENTITY 119), from the brand module like every page that draws a chat
  const pictures = JSON.parse(execFileSync("python3", ["-c", "import json,sys; sys.path.insert(0,'.'); sys.path.insert(0,'web/emulators'); import build_data; print(json.dumps(build_data.identity_pictures()))"], { cwd: ROOT, encoding: "utf8" }));
  const icons = JSON.parse(execFileSync("python3", ["-c", "import json,sys; sys.path.insert(0,'.'); import brand; print(json.dumps({i: brand.icon_svg(i) for i in sys.argv[1:]}))", ...new Set([...galleryHtml(NAV, DEVICES, words, names, pictures).matchAll(/\/\*@I:([a-z0-9-]+)@\*\//g)].map((m) => m[1]))], { cwd: ROOT, encoding: "utf8" }));
  const html = "<!-- GENERATED by web/build.mjs from ts/src/gallery.ts. Do not edit by hand. -->\n" + galleryHtml(NAV, DEVICES, words, names, pictures).replace(/\/\*@I:([a-z0-9-]+)@\*\//g, (_, id) => icons[id]) + "\n";
  const target = join(WEB, "showcase", "gallery.generated.html");
  if (process.argv.includes("--check")) { if (!existsSync(target) || read(target) !== html) stale.push("web/showcase/gallery.generated.html"); }
  else { writeFileSync(target, html); console.log("wrote web/showcase/gallery.generated.html"); }
}
if (MISSING.size) { console.error(`imported but not joined (add them to the emulator's modules):\n  ${[...MISSING].join("\n  ")}`); process.exit(1); }
if (DUPLICATES.size) { console.error(`declared twice in one joined scope (rename one):\n  ${[...DUPLICATES].join("\n  ")}`); process.exit(1); }
if (stale.length) { console.error(`out of date (run node web/build.mjs): ${stale.join(", ")}`); process.exit(1); }
if (process.argv.includes("--check")) console.log("emulators are up to date");
