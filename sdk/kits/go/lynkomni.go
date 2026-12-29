// Package lynkomni is LynkOmni's kit for Go (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
// Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970.
package lynkomni

import (
	"bytes"
	"context"
	"crypto/hmac"
	crand "crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"iter"
	"math/rand/v2"
	"net/http"
	"net/url"
	"os"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// <register>
// Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
const APIVersion = "2026-12-23"
const KitVersion = "1.0.0"
const tries = 4
const firstWaitMS = 500
const longestWaitMS = 8000
const toldWaitS = 60
const timeoutS = 30
const keptAnswers = 100
const toleranceS = 300

var retry = []int{429, 500, 502, 503, 504}
var retryCodes = []string{"repeat_running"}
var never = []string{"coming_soon", "day_used_up", "agent_day", "rule_day"}
var says = map[string][2]string{
	"no_connection": {"LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."},
	"not_whole":     {"Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."},
	"no_key":        {"There is no key.", "Put the key in LYNKOMNI_KEY."},
	"bad_notice":    {"This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."},
	"not_this_way":  {"These records cannot be used that way.", "Look at the permission's page in the documentation."},
	"bad_answer":    {"The answer could not be read.", "Try again. A change is safe to send again."},
}

// Apis are LynkOmni's APIs.
type Apis struct {
	Pos         PosAPI
	Accounting  AccountingAPI
	Invoicing   InvoicingAPI
	Crm         CrmAPI
	Stock       StockAPI
	Rewards     RewardsAPI
	Analytics   AnalyticsAPI
	Growth      GrowthAPI
	Chat        ChatAPI
	Support     SupportAPI
	Payments    PaymentsAPI
	Recovery    RecoveryAPI
	Checkout    CheckoutAPI
	Assistant   AssistantAPI
	Cards       CardsAPI
	Developer   DeveloperAPI
	Bookings    BookingsAPI
	Essentials  EssentialsAPI
	MotionLand  MotionLandAPI
	MotionSea   MotionSeaAPI
	MotionAir   MotionAirAPI
	Map         MapAPI
	Trace       TraceAPI
	Guard       GuardAPI
	Sentry      SentryAPI
	Cctv        CctvAPI
	Gate        GateAPI
	Ops         OpsAPI
	Storefront  StorefrontAPI
	Translation TranslationAPI
	Identity    IdentityAPI
	Usernames   UsernamesAPI
	Documents   DocumentsAPI
	Attendance  AttendanceAPI
	Queue       QueueAPI
	Survey      SurveyAPI
	Exchange    ExchangeAPI
	Bet         BetAPI
	Voting      VotingAPI
	Check       CheckAPI
	Hr          HrAPI
	Projects    ProjectsAPI
	School      SchoolAPI
	Academy     AcademyAPI
	Property    PropertyAPI
	Jobs        JobsAPI
	Devices     DevicesAPI
	MedixCare   MedixCareAPI
	MedixCover  MedixCoverAPI
	MedixSupply MedixSupplyAPI
}
type PosAPI struct {
	Catalog Records
	Orders  Records
	Sales   Records
	Shifts  Records
}
type AccountingAPI struct {
	Books   Records
	Journal Records
	Reports Records
}
type InvoicingAPI struct {
	Invoices    Records
	CreditNotes Records
}
type CrmAPI struct {
	Contacts              Records
	PartnersRegistrations Records
	PartnersUpdates       Records
	Tasks                 Records
}
type StockAPI struct {
	Stock     Records
	Holds     Records
	Transfers Records
	Reorders  Records
}
type RewardsAPI struct{ Points Records }
type AnalyticsAPI struct {
	Reports Records
	Exports Records
}
type GrowthAPI struct {
	Campaigns Records
	Audiences Records
}
type ChatAPI struct {
	Conversations Records
	Messages      Records
	Queues        Records
	Statuses      Records
	Notices       Records
}
type SupportAPI struct {
	Tickets  Records
	Articles Records
}
type PaymentsAPI struct {
	Payments Records
	Refunds  Records
}
type RecoveryAPI struct{ Retries Records }
type CheckoutAPI struct{ Paylinks Records }
type AssistantAPI struct {
	Assist Records
	Drafts Records
}
type CardsAPI struct {
	Cards      Records
	Limits     Records
	Statements Records
}
type DeveloperAPI struct {
	Apps  Records
	Plans Records
}
type BookingsAPI struct {
	Availability Records
	Bookings     Records
	Layouts      Records
}
type EssentialsAPI struct{ Purchases Records }
type MotionLandAPI struct {
	Units  Records
	Trips  Records
	Places Records
	Routes Records
	Maps   Records
}
type MotionSeaAPI struct {
	Units   Records
	Voyages Records
	Places  Records
	Maps    Records
}
type MotionAirAPI struct {
	Units   Records
	Flights Records
	Places  Records
	Maps    Records
}
type MapAPI struct {
	Maps   Records
	Places Records
	Areas  Records
}
type TraceAPI struct {
	Shipments Records
	Proof     Records
	Passes    Records
}
type GuardAPI struct {
	Assets Records
	Rules  Records
}
type SentryAPI struct {
	Alerts    Records
	Incidents Records
}
type CctvAPI struct {
	Cameras Records
	Clips   Records
	Alarms  Records
}
type GateAPI struct {
	Lanes    Records
	Passages Records
	Passes   Records
}
type OpsAPI struct {
	Apps    Records
	Records Records
}
type StorefrontAPI struct {
	Listings   Records
	Orders     Records
	Reviews    Records
	Returns    Records
	Problems   Records
	Deliveries Records
}
type TranslationAPI struct{ Texts Records }
type IdentityAPI struct{ Identity Records }
type UsernamesAPI struct{ Shops Records }
type DocumentsAPI struct {
	Files      Records
	Documents  Records
	Signatures Records
}
type AttendanceAPI struct {
	People   Records
	Checkins Records
	Visitors Records
	Hours    Records
}
type QueueAPI struct {
	Places  Records
	Tickets Records
	Waits   Records
}
type SurveyAPI struct {
	Surveys Records
	Answers Records
	Results Records
}
type ExchangeAPI struct {
	Rates      Records
	Quotes     Records
	Requests   Records
	Transfers  Records
	Recipients Records
}
type BetAPI struct {
	Shops       Records
	Bets        Records
	Tickets     Records
	Payouts     Records
	Referrals   Records
	Settlements Records
}
type VotingAPI struct {
	Votes   Records
	Rolls   Records
	Results Records
	Proofs  Records
}
type CheckAPI struct {
	Checks  Records
	Codes   Records
	Helpers Records
}
type HrAPI struct {
	Staff Records
	Leave Records
}
type ProjectsAPI struct {
	Projects Records
	Tasks    Records
	Time     Records
}
type SchoolAPI struct {
	Classes    Records
	Timetable  Records
	Attendance Records
	Marks      Records
	Fees       Records
}
type AcademyAPI struct {
	Courses  Records
	Learners Records
	Results  Records
}
type PropertyAPI struct {
	Properties Records
	Units      Records
	Leases     Records
	Repairs    Records
}
type JobsAPI struct {
	Jobs         Records
	Applications Records
	Offers       Records
}
type DevicesAPI struct {
	Devices     Records
	Connections Records
}
type MedixCareAPI struct {
	Visits  Records
	Records Records
	Counts  Records
}
type MedixCoverAPI struct {
	Plans   Records
	Members Records
	Cover   Records
	Claims  Records
}
type MedixSupplyAPI struct {
	Orders  Records
	Recalls Records
}

func apis(c *Client) Apis {
	r := func(api, name, ways string) Records { return Records{c, api, name, ways} }
	return Apis{
		Pos:         PosAPI{Catalog: r("pos", "catalog", "lgmc"), Orders: r("pos", "orders", "lgmc"), Sales: r("pos", "sales", "lg"), Shifts: r("pos", "shifts", "lg")},
		Accounting:  AccountingAPI{Books: r("accounting", "books", "lg"), Journal: r("accounting", "journal", "m"), Reports: r("accounting", "reports", "r")},
		Invoicing:   InvoicingAPI{Invoices: r("invoicing", "invoices", "lgm"), CreditNotes: r("invoicing", "credit_notes", "m")},
		Crm:         CrmAPI{Contacts: r("crm", "contacts", "lgmc"), PartnersRegistrations: r("crm", "partners.registrations", "mc"), PartnersUpdates: r("crm", "partners.updates", "lg"), Tasks: r("crm", "tasks", "lgm")},
		Stock:       StockAPI{Stock: r("stock", "stock", "lg"), Holds: r("stock", "holds", "lgmc"), Transfers: r("stock", "transfers", "lgm"), Reorders: r("stock", "reorders", "m")},
		Rewards:     RewardsAPI{Points: r("rewards", "points", "lgmc")},
		Analytics:   AnalyticsAPI{Reports: r("analytics", "reports", "r"), Exports: r("analytics", "exports", "lg")},
		Growth:      GrowthAPI{Campaigns: r("growth", "campaigns", "lg"), Audiences: r("growth", "audiences", "lg")},
		Chat:        ChatAPI{Conversations: r("chat", "conversations", "lgmc"), Messages: r("chat", "messages", "m"), Queues: r("chat", "queues", "lg"), Statuses: r("chat", "statuses", "lgm"), Notices: r("chat", "notices", "m")},
		Support:     SupportAPI{Tickets: r("support", "tickets", "lgmc"), Articles: r("support", "articles", "lgmc")},
		Payments:    PaymentsAPI{Payments: r("payments", "payments", "lgmc"), Refunds: r("payments", "refunds", "mc")},
		Recovery:    RecoveryAPI{Retries: r("recovery", "retries", "lgmc")},
		Checkout:    CheckoutAPI{Paylinks: r("checkout", "paylinks", "lgmc")},
		Assistant:   AssistantAPI{Assist: r("assistant", "assist", "m"), Drafts: r("assistant", "drafts", "m")},
		Cards:       CardsAPI{Cards: r("cards", "cards", "mc"), Limits: r("cards", "limits", "mc"), Statements: r("cards", "statements", "lg")},
		Developer:   DeveloperAPI{Apps: r("developer", "apps", "lgmc"), Plans: r("developer", "plans", "lg")},
		Bookings:    BookingsAPI{Availability: r("bookings", "availability", "lg"), Bookings: r("bookings", "bookings", "mc"), Layouts: r("bookings", "layouts", "lg")},
		Essentials:  EssentialsAPI{Purchases: r("essentials", "purchases", "lgmc")},
		MotionLand:  MotionLandAPI{Units: r("motion-land", "units", "lg"), Trips: r("motion-land", "trips", "lg"), Places: r("motion-land", "places", "lg"), Routes: r("motion-land", "routes", "lg"), Maps: r("motion-land", "maps", "lg")},
		MotionSea:   MotionSeaAPI{Units: r("motion-sea", "units", "lg"), Voyages: r("motion-sea", "voyages", "lg"), Places: r("motion-sea", "places", "lg"), Maps: r("motion-sea", "maps", "lg")},
		MotionAir:   MotionAirAPI{Units: r("motion-air", "units", "lg"), Flights: r("motion-air", "flights", "lg"), Places: r("motion-air", "places", "lg"), Maps: r("motion-air", "maps", "lg")},
		Map:         MapAPI{Maps: r("map", "maps", "lg"), Places: r("map", "places", "lgmc"), Areas: r("map", "areas", "lgmc")},
		Trace:       TraceAPI{Shipments: r("trace", "shipments", "lgm"), Proof: r("trace", "proof", "lg"), Passes: r("trace", "passes", "lgmc")},
		Guard:       GuardAPI{Assets: r("guard", "assets", "lg"), Rules: r("guard", "rules", "lg")},
		Sentry:      SentryAPI{Alerts: r("sentry", "alerts", "lg"), Incidents: r("sentry", "incidents", "lg")},
		Cctv:        CctvAPI{Cameras: r("cctv", "cameras", "lg"), Clips: r("cctv", "clips", "lg"), Alarms: r("cctv", "alarms", "lg")},
		Gate:        GateAPI{Lanes: r("gate", "lanes", "lg"), Passages: r("gate", "passages", "lg"), Passes: r("gate", "passes", "lgm")},
		Ops:         OpsAPI{Apps: r("ops", "apps", "lg"), Records: r("ops", "records", "lgmc")},
		Storefront:  StorefrontAPI{Listings: r("storefront", "listings", "lgmc"), Orders: r("storefront", "orders", "lg"), Reviews: r("storefront", "reviews", "lg"), Returns: r("storefront", "returns", "lg"), Problems: r("storefront", "problems", "lg"), Deliveries: r("storefront", "deliveries", "lgmc")},
		Translation: TranslationAPI{Texts: r("translation", "texts", "m")},
		Identity:    IdentityAPI{Identity: r("identity", "identity", "lgmc")},
		Usernames:   UsernamesAPI{Shops: r("usernames", "shops", "lg")},
		Documents:   DocumentsAPI{Files: r("documents", "files", "lgm"), Documents: r("documents", "documents", "lgmc"), Signatures: r("documents", "signatures", "mc")},
		Attendance:  AttendanceAPI{People: r("attendance", "people", "lgmc"), Checkins: r("attendance", "checkins", "lg"), Visitors: r("attendance", "visitors", "lg"), Hours: r("attendance", "hours", "lg")},
		Queue:       QueueAPI{Places: r("queue", "places", "lg"), Tickets: r("queue", "tickets", "lgm"), Waits: r("queue", "waits", "lg")},
		Survey:      SurveyAPI{Surveys: r("survey", "surveys", "lgm"), Answers: r("survey", "answers", "lg"), Results: r("survey", "results", "lg")},
		Exchange:    ExchangeAPI{Rates: r("exchange", "rates", "lg"), Quotes: r("exchange", "quotes", "m"), Requests: r("exchange", "requests", "lgmc"), Transfers: r("exchange", "transfers", "lgmc"), Recipients: r("exchange", "recipients", "lg")},
		Bet:         BetAPI{Shops: r("bet", "shops", "lg"), Bets: r("bet", "bets", "lg"), Tickets: r("bet", "tickets", "lg"), Payouts: r("bet", "payouts", "lg"), Referrals: r("bet", "referrals", "lg"), Settlements: r("bet", "settlements", "lg")},
		Voting:      VotingAPI{Votes: r("voting", "votes", "lgm"), Rolls: r("voting", "rolls", "mc"), Results: r("voting", "results", "lg"), Proofs: r("voting", "proofs", "lg")},
		Check:       CheckAPI{Checks: r("check", "checks", "lgm"), Codes: r("check", "codes", "lgmc"), Helpers: r("check", "helpers", "m")},
		Hr:          HrAPI{Staff: r("hr", "staff", "lgm"), Leave: r("hr", "leave", "lgm")},
		Projects:    ProjectsAPI{Projects: r("projects", "projects", "lgmc"), Tasks: r("projects", "tasks", "lgmc"), Time: r("projects", "time", "lg")},
		School:      SchoolAPI{Classes: r("school", "classes", "lg"), Timetable: r("school", "timetable", "lg"), Attendance: r("school", "attendance", "lg"), Marks: r("school", "marks", "lg"), Fees: r("school", "fees", "lg")},
		Academy:     AcademyAPI{Courses: r("academy", "courses", "lgm"), Learners: r("academy", "learners", "lg"), Results: r("academy", "results", "lg")},
		Property:    PropertyAPI{Properties: r("property", "properties", "lg"), Units: r("property", "units", "lg"), Leases: r("property", "leases", "lg"), Repairs: r("property", "repairs", "lgm")},
		Jobs:        JobsAPI{Jobs: r("jobs", "jobs", "lgm"), Applications: r("jobs", "applications", "lg"), Offers: r("jobs", "offers", "m")},
		Devices:     DevicesAPI{Devices: r("devices", "devices", "lg"), Connections: r("devices", "connections", "lgmc")},
		MedixCare:   MedixCareAPI{Visits: r("medix-care", "visits", "lgmc"), Records: r("medix-care", "records", "mc"), Counts: r("medix-care", "counts", "lg")},
		MedixCover:  MedixCoverAPI{Plans: r("medix-cover", "plans", "mc"), Members: r("medix-cover", "members", "mc"), Cover: r("medix-cover", "cover", "lg"), Claims: r("medix-cover", "claims", "lgmc")},
		MedixSupply: MedixSupplyAPI{Orders: r("medix-supply", "orders", "lgmc"), Recalls: r("medix-supply", "recalls", "mc")},
	}
}

type StockTransfersLinesNew struct {
	Item                string `json:"item"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
}
type StockReordersLinesNew struct {
	Product           string `json:"product"`
	OnHandThousandths int64  `json:"on_hand_thousandths"`
	OrderThousandths  int64  `json:"order_thousandths"`
}
type TraceShipmentsLegsNew struct {
	Mode       string `json:"mode"`
	Carrier    string `json:"carrier"`
	LeavesFrom string `json:"leaves_from"`
	GoesTo     string `json:"goes_to"`
	Leave      int64  `json:"leave"`
	Arrive     int64  `json:"arrive"`
	CostMinor  int64  `json:"cost_minor"`
	Currency   string `json:"currency"`
}
type AcademyCoursesLessonsNew struct {
	Title   string `json:"title"`
	Text    string `json:"text"`
	Minutes *int64 `json:"minutes,omitempty"`
}
type InvoicingInvoicesTaxesNew struct {
	Kind   string `json:"kind"`
	RateBp int64  `json:"rate_bp"`
}
type PosSalesLines struct {
	Product             string `json:"product"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	UnitMinor           int64  `json:"unit_minor"`
	TotalMinor          int64  `json:"total_minor"`
}
type InvoicingInvoicesLinesNew struct {
	QuantityThousandths int64  `json:"quantity_thousandths"`
	UnitMinor           int64  `json:"unit_minor"`
	DiscountMinor       *int64 `json:"discount_minor,omitempty"`
}
type AccountingBooksLines struct {
	Account     string `json:"account"`
	DebitMinor  int64  `json:"debit_minor"`
	CreditMinor int64  `json:"credit_minor"`
}
type AccountingJournalLinesNew struct {
	Account     string `json:"account"`
	DebitMinor  int64  `json:"debit_minor"`
	CreditMinor int64  `json:"credit_minor"`
}
type MapAreasPointsNew struct {
	LatitudeUdeg  int64 `json:"latitude_udeg"`
	LongitudeUdeg int64 `json:"longitude_udeg"`
}
type MapAreasPoints struct {
	LatitudeUdeg  int64 `json:"latitude_udeg"`
	LongitudeUdeg int64 `json:"longitude_udeg"`
}
type SupportTicketsMessages struct {
	By   string `json:"by"`
	Text string `json:"text"`
	At   int64  `json:"at"`
}
type ChatConversationsMessages struct {
	Id   string `json:"id"`
	By   string `json:"by"`
	Text string `json:"text"`
	At   int64  `json:"at"`
}
type OpsAppsTables struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	CanWrite bool   `json:"can_write"`
	Fields   []any  `json:"fields"`
	Steps    []any  `json:"steps"`
}
type StorefrontOrdersLines struct {
	Listing             string `json:"listing"`
	Name                string `json:"name"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	PriceMinor          int64  `json:"price_minor"`
}
type PosOrdersLinesNew struct {
	Product             string `json:"product"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	UnitMinor           int64  `json:"unit_minor"`
}
type PosOrdersLines struct {
	Product             string `json:"product"`
	Name                string `json:"name"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	UnitMinor           int64  `json:"unit_minor"`
	TotalMinor          int64  `json:"total_minor"`
}
type QueueWaitsSections struct {
	Section            string `json:"section"`
	Waiting            int64  `json:"waiting"`
	LongestWaitMinutes int64  `json:"longest_wait_minutes"`
	OpenCounters       int64  `json:"open_counters"`
}
type SurveyAnswersAnswers struct {
	Question string  `json:"question"`
	Number   *int64  `json:"number,omitempty"`
	Choice   *string `json:"choice,omitempty"`
	Written  bool    `json:"written"`
}
type StorefrontDeliveries struct {
	Id         string  `json:"id"`
	State      string  `json:"state"`
	Ready      bool    `json:"ready"`
	Shop       string  `json:"shop"`
	Items      int64   `json:"items"`
	FeeMinor   int64   `json:"fee_minor"`
	ShareMinor int64   `json:"share_minor"`
	CashMinor  int64   `json:"cash_minor"`
	Currency   string  `json:"currency"`
	Rider      *string `json:"rider,omitempty"`
	ArrivesAt  *int64  `json:"arrives_at,omitempty"`
	Reason     *string `json:"reason,omitempty"`
	MadeAt     int64   `json:"made_at"`
	ChangedAt  int64   `json:"changed_at"`
}
type MotionLandUnits struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	GivenOut bool   `json:"given_out"`
	Service  string `json:"service"`
	Unsafe   bool   `json:"unsafe"`
}
type MotionLandTrips struct {
	Id        string `json:"id"`
	Unit      string `json:"unit"`
	Start     int64  `json:"start"`
	End       int64  `json:"end"`
	DistanceM int64  `json:"distance_m"`
	DurationS int64  `json:"duration_s"`
	Stops     int64  `json:"stops"`
	Gaps      int64  `json:"gaps"`
}
type MotionSeaUnits struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	Capacity *int64 `json:"capacity,omitempty"`
}
type MotionSeaVoyages struct {
	Id       string `json:"id"`
	Vessel   string `json:"vessel"`
	Ref      string `json:"ref"`
	State    string `json:"state"`
	Leave    int64  `json:"leave"`
	Deadline int64  `json:"deadline"`
	Left     *int64 `json:"left,omitempty"`
	Ended    *int64 `json:"ended,omitempty"`
	Calls    []any  `json:"calls"`
	Late     bool   `json:"late"`
}
type MotionAirUnits struct {
	Id        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	AirframeS int64  `json:"airframe_s"`
	Landings  int64  `json:"landings"`
}
type MotionAirFlights struct {
	Id         string `json:"id"`
	Aircraft   string `json:"aircraft"`
	Ref        string `json:"ref"`
	LeavesFrom string `json:"leaves_from"`
	GoesTo     string `json:"goes_to"`
	State      string `json:"state"`
	Leave      int64  `json:"leave"`
	Deadline   int64  `json:"deadline"`
	TookOff    *int64 `json:"took_off,omitempty"`
	Landed     *int64 `json:"landed,omitempty"`
	Late       bool   `json:"late"`
}
type TraceShipments struct {
	Id           string  `json:"id"`
	Ref          string  `json:"ref"`
	Pieces       int64   `json:"pieces"`
	Delivered    int64   `json:"delivered"`
	Step         string  `json:"step"`
	Arrive       *int64  `json:"arrive,omitempty"`
	Early        *int64  `json:"early,omitempty"`
	Late         *int64  `json:"late,omitempty"`
	ProblemsOpen []any   `json:"problems_open"`
	Asked        *string `json:"asked,omitempty"`
	Why          *string `json:"why,omitempty"`
}
type TraceProof struct {
	Id        string `json:"id"`
	HandOvers []any  `json:"hand_overs"`
	Gaps      int64  `json:"gaps"`
	Sealed    bool   `json:"sealed"`
}
type GuardAssets struct {
	Id          string `json:"id"`
	Name        string `json:"name"`
	Kind        string `json:"kind"`
	Watched     bool   `json:"watched"`
	Stolen      bool   `json:"stolen"`
	StolenSince *int64 `json:"stolen_since,omitempty"`
}
type GuardRules struct {
	Id         string `json:"id"`
	MovedM     *int64 `json:"moved_m,omitempty"`
	FromMinute *int64 `json:"from_minute,omitempty"`
	ToMinute   *int64 `json:"to_minute,omitempty"`
	HasZone    bool   `json:"has_zone"`
}
type SentryAlerts struct {
	Id    string `json:"id"`
	Alert string `json:"alert"`
	Level string `json:"level"`
	At    int64  `json:"at"`
}
type SentryIncidents struct {
	Id      string  `json:"id"`
	Kind    string  `json:"kind"`
	Level   string  `json:"level"`
	Opened  int64   `json:"opened"`
	Taken   bool    `json:"taken"`
	Closed  *int64  `json:"closed,omitempty"`
	Outcome *string `json:"outcome,omitempty"`
	Alerts  int64   `json:"alerts"`
}
type GateLanes struct {
	Id     string `json:"id"`
	Site   string `json:"site"`
	Name   string `json:"name"`
	Way    string `json:"way"`
	Turns  bool   `json:"turns"`
	OnFoot bool   `json:"on_foot"`
	Shut   bool   `json:"shut"`
	Urgent bool   `json:"urgent"`
}
type GatePassages struct {
	Id         string `json:"id"`
	Lane       string `json:"lane"`
	Site       string `json:"site"`
	Way        string `json:"way"`
	At         int64  `json:"at"`
	How        string `json:"how"`
	Kind       string `json:"kind"`
	Flags      []any  `json:"flags"`
	PriceMinor int64  `json:"price_minor"`
	PaidMinor  int64  `json:"paid_minor"`
	Currency   string `json:"currency"`
}
type GatePasses struct {
	Id      string  `json:"id"`
	Kind    string  `json:"kind"`
	Site    string  `json:"site"`
	Starts  int64   `json:"starts"`
	Until   int64   `json:"until"`
	Entries *int64  `json:"entries,omitempty"`
	Used    int64   `json:"used"`
	State   string  `json:"state"`
	Asked   *string `json:"asked,omitempty"`
	Why     *string `json:"why,omitempty"`
}
type CctvCameras struct {
	Id    string `json:"id"`
	Site  string `json:"site"`
	Name  string `json:"name"`
	Place string `json:"place"`
	State string `json:"state"`
	Since int64  `json:"since"`
	Off   bool   `json:"off"`
}
type CctvAlarms struct {
	Id      string  `json:"id"`
	Site    string  `json:"site"`
	Camera  *string `json:"camera,omitempty"`
	Kind    string  `json:"kind"`
	Level   string  `json:"level"`
	At      int64   `json:"at"`
	Times   int64   `json:"times"`
	Seen    bool    `json:"seen"`
	Done    bool    `json:"done"`
	Outcome *string `json:"outcome,omitempty"`
}
type CctvClips struct {
	Id     string `json:"id"`
	Camera string `json:"camera"`
	Start  int64  `json:"start"`
	End    int64  `json:"end"`
	Size   int64  `json:"size"`
	Sha256 string `json:"sha256"`
}
type SchoolClasses struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	Learners *int64 `json:"learners,omitempty"`
	Subjects []any  `json:"subjects"`
}
type SchoolTimetable struct {
	Id      string `json:"id"`
	Group   string `json:"group"`
	Subject string `json:"subject"`
	Room    string `json:"room"`
	Weekday int64  `json:"weekday"`
	Period  int64  `json:"period"`
}
type SchoolAttendance struct {
	Id    string `json:"id"`
	Group string `json:"group"`
	Day   string `json:"day"`
	Part  int64  `json:"part"`
	Here  *int64 `json:"here,omitempty"`
	Away  *int64 `json:"away,omitempty"`
}
type SchoolMarks struct {
	Id      string `json:"id"`
	Group   string `json:"group"`
	Subject string `json:"subject"`
	Term    string `json:"term"`
	Title   string `json:"title"`
	Most    int64  `json:"most"`
	Marked  *int64 `json:"marked,omitempty"`
	MeanBp  *int64 `json:"mean_bp,omitempty"`
}
type SchoolFees struct {
	Id         string  `json:"id"`
	Term       string  `json:"term"`
	TotalMinor int64   `json:"total_minor"`
	OwedMinor  int64   `json:"owed_minor"`
	Currency   string  `json:"currency"`
	NextDue    *string `json:"next_due,omitempty"`
}
type PropertyProperties struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Country  string `json:"country"`
	Currency string `json:"currency"`
	Units    int64  `json:"units"`
}
type PropertyUnits struct {
	Id       string `json:"id"`
	Property string `json:"property"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Area     int64  `json:"area"`
	Closed   bool   `json:"closed"`
	LetNow   bool   `json:"let_now"`
}
type PropertyLeases struct {
	Id        string  `json:"id"`
	Unit      string  `json:"unit"`
	Kind      string  `json:"kind"`
	FirstDay  string  `json:"first_day"`
	LastDay   *string `json:"last_day,omitempty"`
	RentMinor int64   `json:"rent_minor"`
	Every     string  `json:"every"`
	State     string  `json:"state"`
	OwedMinor int64   `json:"owed_minor"`
	Currency  string  `json:"currency"`
}
type GrowthCampaigns struct {
	Id       string `json:"id"`
	Name     string `json:"name"`
	State    string `json:"state"`
	Audience string `json:"audience"`
	Sent     *int64 `json:"sent,omitempty"`
	Reached  *int64 `json:"reached,omitempty"`
	Launched *int64 `json:"launched,omitempty"`
	Closed   *int64 `json:"closed,omitempty"`
}
type GrowthAudiences struct {
	Id     string `json:"id"`
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	People *int64 `json:"people,omitempty"`
}
type AcademyCourses struct {
	Id      string `json:"id"`
	Title   string `json:"title"`
	State   string `json:"state"`
	Version int64  `json:"version"`
	Langs   []any  `json:"langs"`
	Lessons int64  `json:"lessons"`
}
type AcademyLearners struct {
	Id          string  `json:"id"`
	Course      string  `json:"course"`
	Learner     string  `json:"learner"`
	Started     string  `json:"started"`
	Done        *string `json:"done,omitempty"`
	LessonsDone int64   `json:"lessons_done"`
	LessonsAll  int64   `json:"lessons_all"`
}
type AcademyResults struct {
	Id          string  `json:"id"`
	Course      string  `json:"course"`
	Learner     string  `json:"learner"`
	Kind        string  `json:"kind"`
	Lesson      *string `json:"lesson,omitempty"`
	MarkBp      *int64  `json:"mark_bp,omitempty"`
	Passed      bool    `json:"passed"`
	Day         string  `json:"day"`
	Until       *string `json:"until,omitempty"`
	Certificate *string `json:"certificate,omitempty"`
}
type BookingsLayouts struct {
	Id      string         `json:"id"`
	Service string         `json:"service"`
	Name    string         `json:"name"`
	SetBy   *string        `json:"set_by,omitempty"`
	Version int64          `json:"version"`
	Places  int64          `json:"places"`
	Layout  map[string]any `json:"layout"`
}
type PosSales struct {
	Id            string          `json:"id"`
	MadeAt        int64           `json:"made_at"`
	Currency      string          `json:"currency"`
	TotalMinor    int64           `json:"total_minor"`
	TaxMinor      int64           `json:"tax_minor"`
	DiscountMinor int64           `json:"discount_minor"`
	ReturnedMinor int64           `json:"returned_minor"`
	Voided        bool            `json:"voided"`
	Lines         []PosSalesLines `json:"lines"`
}
type PosCatalog struct {
	Id          string  `json:"id"`
	Name        string  `json:"name"`
	Unit        string  `json:"unit"`
	PriceMinor  int64   `json:"price_minor"`
	Currency    string  `json:"currency"`
	Barcode     *string `json:"barcode,omitempty"`
	Sku         *string `json:"sku,omitempty"`
	TracksStock bool    `json:"tracks_stock"`
	Archived    bool    `json:"archived"`
	Waiting     bool    `json:"waiting"`
	ChangedAt   int64   `json:"changed_at"`
}
type StockHolds struct {
	Id                  string `json:"id"`
	Product             string `json:"product"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	Order               string `json:"order"`
	State               string `json:"state"`
	EndsAt              int64  `json:"ends_at"`
}
type PosShifts struct {
	Id            string `json:"id"`
	Currency      string `json:"currency"`
	OpenedAt      *int64 `json:"opened_at,omitempty"`
	ClosedAt      *int64 `json:"closed_at,omitempty"`
	FloatMinor    *int64 `json:"float_minor,omitempty"`
	CountedMinor  *int64 `json:"counted_minor,omitempty"`
	ExpectedMinor *int64 `json:"expected_minor,omitempty"`
}
type PosOrders struct {
	Id         string           `json:"id"`
	Channel    string           `json:"channel"`
	Number     string           `json:"number"`
	State      string           `json:"state"`
	Way        string           `json:"way"`
	Paid       string           `json:"paid"`
	TotalMinor int64            `json:"total_minor"`
	Currency   string           `json:"currency"`
	Reason     *string          `json:"reason,omitempty"`
	AnswerBy   *int64           `json:"answer_by,omitempty"`
	Sale       *string          `json:"sale,omitempty"`
	MadeAt     int64            `json:"made_at"`
	ChangedAt  int64            `json:"changed_at"`
	Lines      []PosOrdersLines `json:"lines"`
}
type PaymentsPayments struct {
	Id          string  `json:"id"`
	Sale        *string `json:"sale,omitempty"`
	Method      string  `json:"method"`
	AmountMinor int64   `json:"amount_minor"`
	Currency    string  `json:"currency"`
	State       string  `json:"state"`
	MadeAt      int64   `json:"made_at"`
	ChangedAt   int64   `json:"changed_at"`
}
type StockStock struct {
	Id                  string `json:"id"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	BelowNothing        bool   `json:"below_nothing"`
	ChangedAt           int64  `json:"changed_at"`
}
type InvoicingInvoices struct {
	Id            string `json:"id"`
	Number        string `json:"number"`
	Customer      string `json:"customer"`
	State         string `json:"state"`
	Currency      string `json:"currency"`
	NetMinor      int64  `json:"net_minor"`
	TaxMinor      int64  `json:"tax_minor"`
	TotalMinor    int64  `json:"total_minor"`
	PaidMinor     int64  `json:"paid_minor"`
	CreditedMinor int64  `json:"credited_minor"`
	OwedMinor     int64  `json:"owed_minor"`
	IssuedAt      int64  `json:"issued_at"`
	DueAt         int64  `json:"due_at"`
}
type CrmContacts struct {
	Id     string         `json:"id"`
	Kind   string         `json:"kind"`
	Tags   []any          `json:"tags"`
	Fields map[string]any `json:"fields"`
	MadeAt int64          `json:"made_at"`
}
type AccountingBooks struct {
	Id    string                 `json:"id"`
	Kind  string                 `json:"kind"`
	Lines []AccountingBooksLines `json:"lines"`
}
type DocumentsFiles struct {
	Id         string `json:"id"`
	Kind       string `json:"kind"`
	Type       string `json:"type"`
	RecordKind string `json:"record_kind"`
	Record     string `json:"record"`
	Version    int64  `json:"version"`
	Size       int64  `json:"size"`
	Sha256     string `json:"sha256"`
	OnHold     bool   `json:"on_hold"`
}
type HrStaff struct {
	Id         string  `json:"id"`
	Kind       string  `json:"kind"`
	Role       string  `json:"role"`
	StartDate  string  `json:"start_date"`
	Branch     *string `json:"branch,omitempty"`
	Department *string `json:"department,omitempty"`
	Left       bool    `json:"left"`
}
type HrLeave struct {
	Id       string `json:"id"`
	Staff    string `json:"staff"`
	Kind     string `json:"kind"`
	HalfDays int64  `json:"half_days"`
	FirstDay string `json:"first_day"`
	LastDay  string `json:"last_day"`
	State    string `json:"state"`
}
type JobsJobs struct {
	Id          string  `json:"id"`
	Title       string  `json:"title"`
	Kind        string  `json:"kind"`
	Where       string  `json:"where"`
	Country     string  `json:"country"`
	Town        string  `json:"town"`
	PayMinMinor int64   `json:"pay_min_minor"`
	PayMaxMinor int64   `json:"pay_max_minor"`
	Currency    string  `json:"currency"`
	Per         string  `json:"per"`
	Places      int64   `json:"places"`
	PlacesLeft  int64   `json:"places_left"`
	State       string  `json:"state"`
	LastDay     string  `json:"last_day"`
	OpenedDay   *string `json:"opened_day,omitempty"`
	Applied     int64   `json:"applied"`
}
type JobsApplications struct {
	Id         string  `json:"id"`
	Job        string  `json:"job"`
	Stage      string  `json:"stage"`
	Ended      *string `json:"ended,omitempty"`
	Reason     *string `json:"reason,omitempty"`
	Way        string  `json:"way"`
	SentDay    string  `json:"sent_day"`
	AnswerBy   string  `json:"answer_by"`
	ChangedDay string  `json:"changed_day"`
}
type ProjectsProjects struct {
	Id     string `json:"id"`
	Name   string `json:"name"`
	Method string `json:"method"`
}
type ProjectsTasks struct {
	Id       string `json:"id"`
	Project  string `json:"project"`
	Title    string `json:"title"`
	State    string `json:"state"`
	Priority string `json:"priority"`
	DueDay   *int64 `json:"due_day,omitempty"`
	Days     int64  `json:"days"`
	WaitsOn  []any  `json:"waits_on"`
}
type CheckoutPaylinks struct {
	Id         string  `json:"id"`
	Kind       string  `json:"kind"`
	Currency   string  `json:"currency"`
	TotalMinor *int64  `json:"total_minor,omitempty"`
	PaidMinor  int64   `json:"paid_minor"`
	State      string  `json:"state"`
	MadeAt     int64   `json:"made_at"`
	EndsAt     int64   `json:"ends_at"`
	Ref        *string `json:"ref,omitempty"`
}
type MapPlaces struct {
	Id            string  `json:"id"`
	Kind          string  `json:"kind"`
	Name          string  `json:"name"`
	LatitudeUdeg  int64   `json:"latitude_udeg"`
	LongitudeUdeg int64   `json:"longitude_udeg"`
	Landmark      *string `json:"landmark,omitempty"`
	Public        bool    `json:"public"`
	Version       int64   `json:"version"`
}
type MapAreas struct {
	Id         string           `json:"id"`
	Kind       string           `json:"kind"`
	Name       string           `json:"name"`
	Points     []MapAreasPoints `json:"points"`
	PriceMinor *int64           `json:"price_minor,omitempty"`
	Currency   *string          `json:"currency,omitempty"`
	State      string           `json:"state"`
	Version    int64            `json:"version"`
}
type MapMaps struct {
	Id      string `json:"id"`
	Place   string `json:"place"`
	Kind    string `json:"kind"`
	Lang    string `json:"lang"`
	Name    string `json:"name"`
	FromDay string `json:"from_day"`
}
type CheckCodes struct {
	Id     string `json:"id"`
	Sha256 string `json:"sha256"`
	Issuer string `json:"issuer"`
	State  string `json:"state"`
	MadeAt int64  `json:"made_at"`
}
type TracePasses struct {
	Id        string         `json:"id"`
	Goods     string         `json:"goods"`
	State     string         `json:"state"`
	Check     string         `json:"check"`
	Why       []any          `json:"why"`
	Lines     int64          `json:"lines"`
	Holder    *string        `json:"holder,omitempty"`
	Known     []any          `json:"known"`
	Record    map[string]any `json:"record"`
	ChangedAt int64          `json:"changed_at"`
}
type SupportTickets struct {
	Id         string                   `json:"id"`
	State      string                   `json:"state"`
	Kind       *string                  `json:"kind,omitempty"`
	Team       string                   `json:"team"`
	Channel    string                   `json:"channel"`
	Lang       string                   `json:"lang"`
	Customer   *string                  `json:"customer,omitempty"`
	Urgent     bool                     `json:"urgent"`
	WithPerson bool                     `json:"with_person"`
	AskedAt    int64                    `json:"asked_at"`
	PromisedAt int64                    `json:"promised_at"`
	AnsweredAt *int64                   `json:"answered_at,omitempty"`
	SolvedAt   *int64                   `json:"solved_at,omitempty"`
	InTime     *bool                    `json:"in_time,omitempty"`
	Passed     int64                    `json:"passed"`
	Stars      *int64                   `json:"stars,omitempty"`
	Messages   []SupportTicketsMessages `json:"messages,omitempty"`
}
type SupportArticles struct {
	Id         string         `json:"id"`
	Title      map[string]any `json:"title"`
	Text       map[string]any `json:"text"`
	Live       bool           `json:"live"`
	Helped     int64          `json:"helped"`
	DidNotHelp int64          `json:"did_not_help"`
}
type ChatConversations struct {
	Id         string                      `json:"id"`
	Channel    string                      `json:"channel"`
	Lang       string                      `json:"lang"`
	State      string                      `json:"state"`
	Priority   string                      `json:"priority"`
	Tags       []any                       `json:"tags"`
	Queue      string                      `json:"queue"`
	Customer   string                      `json:"customer"`
	WithPerson bool                        `json:"with_person"`
	Unanswered int64                       `json:"unanswered"`
	OpenedAt   int64                       `json:"opened_at"`
	LastAt     int64                       `json:"last_at"`
	Reply      *string                     `json:"reply,omitempty"`
	ReplyDueAt *int64                      `json:"reply_due_at,omitempty"`
	Messages   []ChatConversationsMessages `json:"messages,omitempty"`
}
type ChatQueues struct {
	Id             string `json:"id"`
	Name           string `json:"name"`
	Waiting        int64  `json:"waiting"`
	Offered        int64  `json:"offered"`
	LongestMinutes int64  `json:"longest_minutes"`
	AtRisk         int64  `json:"at_risk"`
	Missed         int64  `json:"missed"`
}
type ChatStatuses struct {
	Id       string  `json:"id"`
	Status   string  `json:"status"`
	Custom   *string `json:"custom,omitempty"`
	Load     int64   `json:"load"`
	Capacity int64   `json:"capacity"`
}
type OpsApps struct {
	Id      string          `json:"id"`
	Name    string          `json:"name"`
	Version int64           `json:"version"`
	Tables  []OpsAppsTables `json:"tables"`
}
type OpsRecords struct {
	Id        string         `json:"id"`
	App       string         `json:"app"`
	Table     string         `json:"table"`
	Number    int64          `json:"number"`
	Step      *string        `json:"step,omitempty"`
	Version   int64          `json:"version"`
	Fields    map[string]any `json:"fields"`
	MadeAt    int64          `json:"made_at"`
	ChangedAt int64          `json:"changed_at"`
}
type StorefrontListings struct {
	Id                string  `json:"id"`
	Name              string  `json:"name"`
	Text              *string `json:"text,omitempty"`
	Category          string  `json:"category"`
	PriceMinor        int64   `json:"price_minor"`
	Currency          string  `json:"currency"`
	Live              bool    `json:"live"`
	Ways              []any   `json:"ways"`
	Unit              *string `json:"unit,omitempty"`
	Product           *string `json:"product,omitempty"`
	Barcode           *string `json:"barcode,omitempty"`
	OnHandThousandths *int64  `json:"on_hand_thousandths,omitempty"`
}
type StorefrontOrders struct {
	Id         string                  `json:"id"`
	Code       string                  `json:"code"`
	State      string                  `json:"state"`
	Way        string                  `json:"way"`
	Pay        string                  `json:"pay"`
	TotalMinor int64                   `json:"total_minor"`
	Currency   string                  `json:"currency"`
	Refund     *string                 `json:"refund,omitempty"`
	PlacedAt   int64                   `json:"placed_at"`
	Lines      []StorefrontOrdersLines `json:"lines"`
}
type StorefrontReturns struct {
	Id      string  `json:"id"`
	Order   string  `json:"order"`
	Listing string  `json:"listing"`
	State   string  `json:"state"`
	WhoPays *string `json:"who_pays,omitempty"`
}
type StorefrontProblems struct {
	Id       string `json:"id"`
	Order    string `json:"order"`
	Kind     string `json:"kind"`
	Wants    string `json:"wants"`
	State    string `json:"state"`
	Listings []any  `json:"listings"`
	AnswerBy *int64 `json:"answer_by,omitempty"`
}
type StorefrontReviews struct {
	Id      string  `json:"id"`
	Listing string  `json:"listing"`
	Stars   int64   `json:"stars"`
	Text    *string `json:"text,omitempty"`
	Answer  *string `json:"answer,omitempty"`
}
type ProjectsTime struct {
	Id       string `json:"id"`
	Project  string `json:"project"`
	Minutes  int64  `json:"minutes"`
	Billable bool   `json:"billable"`
	Approved bool   `json:"approved"`
	Billed   bool   `json:"billed"`
}
type AttendanceHours struct {
	Id      string `json:"id"`
	FromDay string `json:"from_day"`
	ToDay   string `json:"to_day"`
	Minutes int64  `json:"minutes"`
}
type DocumentsDocuments struct {
	Id       string  `json:"id"`
	What     string  `json:"what"`
	State    string  `json:"state"`
	Document *string `json:"document,omitempty"`
	Wanted   *string `json:"wanted,omitempty"`
	DueDay   *string `json:"due_day,omitempty"`
	Signers  *int64  `json:"signers,omitempty"`
	Signed   *int64  `json:"signed,omitempty"`
}
type ExchangeRates struct {
	Id           string `json:"id"`
	FromCurrency string `json:"from_currency"`
	ToCurrency   string `json:"to_currency"`
	RateTop      int64  `json:"rate_top"`
	RateBottom   int64  `json:"rate_bottom"`
	At           int64  `json:"at"`
}
type ExchangeRequests struct {
	Id          string `json:"id"`
	State       string `json:"state"`
	AmountMinor int64  `json:"amount_minor"`
	Currency    string `json:"currency"`
	Until       int64  `json:"until"`
}
type ExchangeTransfers struct {
	Id            string `json:"id"`
	Kind          string `json:"kind"`
	State         string `json:"state"`
	AmountMinor   int64  `json:"amount_minor"`
	Currency      string `json:"currency"`
	ToAmountMinor int64  `json:"to_amount_minor"`
	ToCurrency    string `json:"to_currency"`
	PartMinor     int64  `json:"part_minor"`
	Practice      bool   `json:"practice"`
}
type ExchangeRecipients struct {
	Id string `json:"id"`
}
type AnalyticsExports struct {
	Id       string `json:"id"`
	Every    string `json:"every"`
	Format   string `json:"format"`
	NextDays []any  `json:"next_days"`
}
type SurveyAnswers struct {
	Id      string                 `json:"id"`
	Survey  string                 `json:"survey"`
	Way     string                 `json:"way"`
	At      int64                  `json:"at"`
	Answers []SurveyAnswersAnswers `json:"answers"`
}
type AttendancePeople struct {
	Id    string `json:"id"`
	Place string `json:"place"`
	State string `json:"state"`
}
type AttendanceCheckins struct {
	Id      string `json:"id"`
	Person  string `json:"person"`
	Place   string `json:"place"`
	InAt    int64  `json:"in_at"`
	OutAt   *int64 `json:"out_at,omitempty"`
	Minutes *int64 `json:"minutes,omitempty"`
}
type AttendanceVisitors struct {
	Id    string `json:"id"`
	Place string `json:"place"`
	InAt  int64  `json:"in_at"`
}
type QueuePlaces struct {
	Id       string `json:"id"`
	Sections []any  `json:"sections"`
}
type DevicesDevices struct {
	Id             string `json:"id"`
	Kind           string `json:"kind"`
	Online         bool   `json:"online"`
	WaitingRecords int64  `json:"waiting_records"`
}
type DevicesConnections struct {
	Id     string `json:"id"`
	Device string `json:"device"`
	Screen string `json:"screen"`
	State  string `json:"state"`
}
type QueueWaits struct {
	Id       string               `json:"id"`
	Sections []QueueWaitsSections `json:"sections"`
}
type QueueTickets struct {
	Id           string  `json:"id"`
	Number       string  `json:"number"`
	Section      string  `json:"section"`
	State        string  `json:"state"`
	Position     *int64  `json:"position,omitempty"`
	AboutMinutes *int64  `json:"about_minutes,omitempty"`
	Counter      *string `json:"counter,omitempty"`
}
type SurveySurveys struct {
	Id    string `json:"id"`
	Kind  string `json:"kind"`
	State string `json:"state"`
}
type VotingVotes struct {
	Id    string `json:"id"`
	Kind  string `json:"kind"`
	State string `json:"state"`
}
type CheckChecks struct {
	Id      string `json:"id"`
	Service string `json:"service"`
	Kind    string `json:"kind"`
	Result  string `json:"result"`
	Reasons []any  `json:"reasons"`
}
type DeveloperPlans struct {
	Id          string `json:"id"`
	Tier        string `json:"tier"`
	Every       string `json:"every"`
	NormalMinor int64  `json:"normal_minor"`
	PayMinor    int64  `json:"pay_minor"`
	Currency    string `json:"currency"`
}
type DeveloperApps struct {
	Id          string `json:"id"`
	Name        string `json:"name"`
	On          bool   `json:"on"`
	Permissions []any  `json:"permissions"`
	MadeAt      int64  `json:"made_at"`
}
type RewardsPoints struct {
	Id       string `json:"id"`
	Points   int64  `json:"points"`
	Level    *int64 `json:"level,omitempty"`
	Since    string `json:"since"`
	Vouchers int64  `json:"vouchers"`
}
type EssentialsPurchases struct {
	Id             string `json:"id"`
	Service        string `json:"service"`
	Country        string `json:"country"`
	State          string `json:"state"`
	AmountMinor    int64  `json:"amount_minor"`
	AmountCurrency string `json:"amount_currency"`
	TotalMinor     int64  `json:"total_minor"`
	Currency       string `json:"currency"`
	MadeAt         int64  `json:"made_at"`
	DeliveredAt    *int64 `json:"delivered_at,omitempty"`
}
type BetShops struct {
	Id        string `json:"id"`
	State     string `json:"state"`
	MostMinor int64  `json:"most_minor"`
	Currency  string `json:"currency"`
}
type BetBets struct {
	Id               string  `json:"id"`
	Operator         string  `json:"operator"`
	Kind             string  `json:"kind"`
	Selections       int64   `json:"selections"`
	StakeMinor       int64   `json:"stake_minor"`
	Currency         string  `json:"currency"`
	State            string  `json:"state"`
	Reason           *string `json:"reason,omitempty"`
	TicketEnd        *string `json:"ticket_end,omitempty"`
	PossibleWinMinor *int64  `json:"possible_win_minor,omitempty"`
	PaidMinor        *int64  `json:"paid_minor,omitempty"`
	Offline          bool    `json:"offline"`
	MadeAt           int64   `json:"made_at"`
}
type BetTickets struct {
	Id        string `json:"id"`
	TicketEnd string `json:"ticket_end"`
	Answer    string `json:"answer"`
	Day       string `json:"day"`
}
type BetPayouts struct {
	Id        string `json:"id"`
	TicketEnd string `json:"ticket_end"`
	PaidMinor int64  `json:"paid_minor"`
	Currency  string `json:"currency"`
	PaidFrom  string `json:"paid_from"`
	Day       string `json:"day"`
}
type BetReferrals struct {
	Id           string `json:"id"`
	Operator     string `json:"operator"`
	TicketEnd    string `json:"ticket_end"`
	Way          string `json:"way"`
	State        string `json:"state"`
	PayableMinor int64  `json:"payable_minor"`
	Currency     string `json:"currency"`
}
type BetSettlements struct {
	Id              string `json:"id"`
	Operator        string `json:"operator"`
	LastDay         string `json:"last_day"`
	StakesMinor     int64  `json:"stakes_minor"`
	PayoutsMinor    int64  `json:"payouts_minor"`
	CommissionMinor int64  `json:"commission_minor"`
	NetMinor        int64  `json:"net_minor"`
	Currency        string `json:"currency"`
	Agrees          bool   `json:"agrees"`
}
type RecoveryRetries struct {
	Id          string `json:"id"`
	Ref         string `json:"ref"`
	Kind        string `json:"kind"`
	AmountMinor int64  `json:"amount_minor"`
	Currency    string `json:"currency"`
	State       string `json:"state"`
	Reason      string `json:"reason"`
	Tries       int64  `json:"tries"`
	NextAt      *int64 `json:"next_at,omitempty"`
	OpenedAt    int64  `json:"opened_at"`
}
type StockTransfers struct {
	Id         string  `json:"id"`
	LeavesFrom string  `json:"leaves_from"`
	GoesTo     string  `json:"goes_to"`
	Day        *string `json:"day,omitempty"`
	Items      int64   `json:"items"`
	State      string  `json:"state"`
	Asked      *string `json:"asked,omitempty"`
	Why        *string `json:"why,omitempty"`
}
type CrmTasks struct {
	Id    string  `json:"id"`
	Deal  string  `json:"deal"`
	Due   string  `json:"due"`
	State string  `json:"state"`
	Asked *string `json:"asked,omitempty"`
	Why   *string `json:"why,omitempty"`
}
type PropertyRepairs struct {
	Id    string  `json:"id"`
	Place string  `json:"place"`
	State string  `json:"state"`
	Asked *string `json:"asked,omitempty"`
	Why   *string `json:"why,omitempty"`
}
type BookingsAvailability struct {
	Id         string `json:"id"`
	Name       string `json:"name"`
	Kind       string `json:"kind"`
	Way        string `json:"way"`
	Minutes    *int64 `json:"minutes,omitempty"`
	PriceMinor int64  `json:"price_minor"`
	Currency   string `json:"currency"`
	Place      string `json:"place"`
	Times      []any  `json:"times,omitempty"`
}
type GatePassesNew struct {
	Kind    string `json:"kind"`
	Site    string `json:"site"`
	Label   string `json:"label"`
	Starts  int64  `json:"starts"`
	Until   int64  `json:"until"`
	Entries *int64 `json:"entries,omitempty"`
}
type TraceShipmentsNew struct {
	Ref      string                  `json:"ref"`
	WeightsG []any                   `json:"weights_g"`
	Legs     []TraceShipmentsLegsNew `json:"legs"`
	Promised *int64                  `json:"promised,omitempty"`
}
type StockTransfersNew struct {
	LeavesFrom string                   `json:"leaves_from"`
	GoesTo     string                   `json:"goes_to"`
	Lines      []StockTransfersLinesNew `json:"lines"`
}
type CrmTasksNew struct {
	Deal  string `json:"deal"`
	Owner string `json:"owner"`
	Due   string `json:"due"`
	Text  string `json:"text"`
}
type PropertyRepairsNew struct {
	Place string  `json:"place"`
	Unit  *string `json:"unit,omitempty"`
	Kind  string  `json:"kind"`
	What  string  `json:"what"`
}
type AcademyCoursesNew struct {
	Title   string                     `json:"title"`
	Lang    string                     `json:"lang"`
	Lessons []AcademyCoursesLessonsNew `json:"lessons"`
}
type InvoicingInvoicesNew struct {
	Customer string                      `json:"customer"`
	Lines    []InvoicingInvoicesLinesNew `json:"lines"`
	DueDays  *int64                      `json:"due_days,omitempty"`
	Taxes    []InvoicingInvoicesTaxesNew `json:"taxes,omitempty"`
}
type InvoicingCreditNotesNew struct {
	Invoice     string `json:"invoice"`
	AmountMinor int64  `json:"amount_minor"`
	Reason      string `json:"reason"`
}
type CrmContactsNew struct {
	Kind   string         `json:"kind"`
	Name   *string        `json:"name,omitempty"`
	Email  *string        `json:"email,omitempty"`
	Phone  *string        `json:"phone,omitempty"`
	Tags   []any          `json:"tags,omitempty"`
	Fields map[string]any `json:"fields,omitempty"`
}
type AccountingJournalNew struct {
	Lines []AccountingJournalLinesNew `json:"lines"`
	Date  *string                     `json:"date,omitempty"`
}
type DocumentsFilesNew struct {
	RecordKind string `json:"record_kind"`
	Record     string `json:"record"`
	Kind       string `json:"kind"`
	Data       string `json:"data"`
}
type HrLeaveNew struct {
	Staff    string `json:"staff"`
	Kind     string `json:"kind"`
	HalfDays int64  `json:"half_days"`
	FirstDay string `json:"first_day"`
	LastDay  string `json:"last_day"`
}
type JobsJobsNew struct {
	Title         string  `json:"title"`
	Words         string  `json:"words"`
	Kind          string  `json:"kind"`
	Where         string  `json:"where"`
	Country       *string `json:"country,omitempty"`
	Town          *string `json:"town,omitempty"`
	PayMinMinor   *int64  `json:"pay_min_minor,omitempty"`
	PayMaxMinor   *int64  `json:"pay_max_minor,omitempty"`
	Currency      *string `json:"currency,omitempty"`
	Per           string  `json:"per"`
	Must          []any   `json:"must,omitempty"`
	Nice          []any   `json:"nice,omitempty"`
	Languages     []any   `json:"languages,omitempty"`
	Criteria      []any   `json:"criteria,omitempty"`
	HoursWeek     *int64  `json:"hours_week,omitempty"`
	StartDay      *string `json:"start_day,omitempty"`
	HideNames     *bool   `json:"hide_names,omitempty"`
	Places        *int64  `json:"places,omitempty"`
	LastDay       string  `json:"last_day"`
	FreeForPeople bool    `json:"free_for_people"`
}
type JobsOffersNew struct {
	Application string `json:"application"`
	AmountMinor int64  `json:"amount_minor"`
	StartDay    string `json:"start_day"`
	OpenDays    *int64 `json:"open_days,omitempty"`
}
type ProjectsProjectsNew struct {
	Name   string  `json:"name"`
	Method *string `json:"method,omitempty"`
}
type ProjectsTasksNew struct {
	Project  string  `json:"project"`
	Title    string  `json:"title"`
	Priority *string `json:"priority,omitempty"`
	DueDay   *int64  `json:"due_day,omitempty"`
	Days     *int64  `json:"days,omitempty"`
}
type CheckoutPaylinksNew struct {
	Kind        string  `json:"kind"`
	AmountMinor *int64  `json:"amount_minor,omitempty"`
	Days        *int64  `json:"days,omitempty"`
	Ref         *string `json:"ref,omitempty"`
}
type MapPlacesNew struct {
	Kind          string  `json:"kind"`
	Name          string  `json:"name"`
	LatitudeUdeg  int64   `json:"latitude_udeg"`
	LongitudeUdeg int64   `json:"longitude_udeg"`
	Landmark      *string `json:"landmark,omitempty"`
	Public        *bool   `json:"public,omitempty"`
}
type MapAreasNew struct {
	Kind       string              `json:"kind"`
	Name       string              `json:"name"`
	Points     []MapAreasPointsNew `json:"points"`
	PriceMinor *int64              `json:"price_minor,omitempty"`
	Currency   *string             `json:"currency,omitempty"`
}
type CheckCodesNew struct {
	Sha256 string `json:"sha256"`
}
type TracePassesNew struct {
	Pieces         *int64         `json:"pieces,omitempty"`
	WeightG        *int64         `json:"weight_g,omitempty"`
	ColdLowTenths  *int64         `json:"cold_low_tenths,omitempty"`
	ColdHighTenths *int64         `json:"cold_high_tenths,omitempty"`
	Record         map[string]any `json:"record,omitempty"`
}
type SupportTicketsNew struct {
	Customer string  `json:"customer"`
	Text     string  `json:"text"`
	Lang     *string `json:"lang,omitempty"`
	Kind     *string `json:"kind,omitempty"`
	Ref      *string `json:"ref,omitempty"`
}
type SupportArticlesNew struct {
	Title map[string]any `json:"title"`
	Text  map[string]any `json:"text"`
	Live  *bool          `json:"live,omitempty"`
}
type ChatConversationsNew struct {
	Channel  string  `json:"channel"`
	Customer string  `json:"customer"`
	Text     string  `json:"text"`
	Lang     *string `json:"lang,omitempty"`
	Subject  *string `json:"subject,omitempty"`
	Priority *string `json:"priority,omitempty"`
	Ref      *string `json:"ref,omitempty"`
}
type ChatMessagesNew struct {
	Conversation string  `json:"conversation"`
	Text         string  `json:"text"`
	Kind         *string `json:"kind,omitempty"`
}
type ChatStatusesNew struct {
	Person string  `json:"person"`
	Status string  `json:"status"`
	Custom *string `json:"custom,omitempty"`
}
type ChatNoticesNew struct {
	Person string `json:"person"`
	Kind   string `json:"kind"`
	About  string `json:"about"`
}
type OpsRecordsNew struct {
	App    string         `json:"app"`
	Table  string         `json:"table"`
	Fields map[string]any `json:"fields"`
}
type StorefrontListingsNew struct {
	Name              string  `json:"name"`
	Category          string  `json:"category"`
	PriceMinor        int64   `json:"price_minor"`
	Text              *string `json:"text,omitempty"`
	Ways              []any   `json:"ways,omitempty"`
	Unit              *string `json:"unit,omitempty"`
	Product           *string `json:"product,omitempty"`
	Barcode           *string `json:"barcode,omitempty"`
	OnHandThousandths *int64  `json:"on_hand_thousandths,omitempty"`
}
type HrStaffNew struct {
	Kind       string  `json:"kind"`
	StartDay   string  `json:"start_day"`
	Name       string  `json:"name"`
	Role       *string `json:"role,omitempty"`
	Branch     *string `json:"branch,omitempty"`
	Department *string `json:"department,omitempty"`
}
type DocumentsDocumentsNew struct {
	Wanted     string  `json:"wanted"`
	DueDay     string  `json:"due_day"`
	RecordKind *string `json:"record_kind,omitempty"`
	Record     *string `json:"record,omitempty"`
}
type PosCatalogNew struct {
	Name        string  `json:"name"`
	PriceMinor  int64   `json:"price_minor"`
	Unit        *string `json:"unit,omitempty"`
	Barcode     *string `json:"barcode,omitempty"`
	Sku         *string `json:"sku,omitempty"`
	TracksStock *bool   `json:"tracks_stock,omitempty"`
}
type PosOrdersNew struct {
	Channel string              `json:"channel"`
	Number  string              `json:"number"`
	Way     string              `json:"way"`
	Paid    string              `json:"paid"`
	Lines   []PosOrdersLinesNew `json:"lines"`
}
type TranslationTextsNew struct {
	To     string  `json:"to"`
	Source *string `json:"source,omitempty"`
	Texts  []any   `json:"texts"`
}
type AssistantAssistNew struct {
	Question string `json:"question"`
}
type AssistantDraftsNew struct {
	Invoice     string `json:"invoice"`
	Instalments *int64 `json:"instalments,omitempty"`
}
type SurveySurveysNew struct {
	Contact string `json:"contact"`
}
type StockHoldsNew struct {
	Product             string `json:"product"`
	QuantityThousandths int64  `json:"quantity_thousandths"`
	Order               string `json:"order"`
}
type QueueTicketsNew struct {
	Place    string  `json:"place"`
	Section  string  `json:"section"`
	Contact  string  `json:"contact"`
	Language *string `json:"language,omitempty"`
}
type DevicesConnectionsNew struct {
	Device string `json:"device"`
	Screen string `json:"screen"`
}
type VotingVotesNew struct {
	Kind    string `json:"kind"`
	Method  string `json:"method"`
	Choices []any  `json:"choices"`
}
type RewardsPointsNew struct {
	Member     string `json:"member"`
	Sale       string `json:"sale"`
	TotalMinor int64  `json:"total_minor"`
}
type CheckChecksNew struct {
	Country  string  `json:"country"`
	Flow     *string `json:"flow,omitempty"`
	Person   *string `json:"person,omitempty"`
	Purpose  *string `json:"purpose,omitempty"`
	Question *string `json:"question,omitempty"`
}
type ExchangeQuotesNew struct {
	FromCurrency string `json:"from_currency"`
	ToCurrency   string `json:"to_currency"`
	AmountMinor  int64  `json:"amount_minor"`
}
type ExchangeRequestsNew struct {
	AmountMinor int64  `json:"amount_minor"`
	Currency    string `json:"currency"`
	Days        int64  `json:"days"`
}
type BookingsBookingsNew struct {
	Service  string `json:"service"`
	Start    int64  `json:"start"`
	Guests   int64  `json:"guests"`
	Customer string `json:"customer"`
}
type StockReordersNew struct {
	AtOrBelowThousandths int64 `json:"at_or_below_thousandths"`
	UpToThousandths      int64 `json:"up_to_thousandths"`
}
type CheckHelpersNew struct {
	Shown    string  `json:"shown"`
	Nonce    string  `json:"nonce"`
	To       string  `json:"to"`
	Act      string  `json:"act"`
	Minor    *int64  `json:"minor,omitempty"`
	Currency *string `json:"currency,omitempty"`
}
type BookingsBookingsChange struct {
	State string `json:"state"`
}
type ExchangeRequestsChange struct {
	State string `json:"state"`
}
type StorefrontDeliveriesChange struct {
	To        string  `json:"to"`
	Rider     *string `json:"rider,omitempty"`
	ArrivesAt *int64  `json:"arrives_at,omitempty"`
	Reason    *string `json:"reason,omitempty"`
	Code      *string `json:"code,omitempty"`
}
type DevicesConnectionsChange struct {
	State string `json:"state"`
}
type CrmContactsChange struct {
	Fields map[string]any `json:"fields"`
}
type ProjectsTasksChange struct {
	State string `json:"state"`
}
type CheckoutPaylinksChange struct {
	State string `json:"state"`
}
type MapPlacesChange struct {
	Version       int64   `json:"version"`
	Kind          *string `json:"kind,omitempty"`
	Name          *string `json:"name,omitempty"`
	LatitudeUdeg  *int64  `json:"latitude_udeg,omitempty"`
	LongitudeUdeg *int64  `json:"longitude_udeg,omitempty"`
	Landmark      *string `json:"landmark,omitempty"`
	Public        *bool   `json:"public,omitempty"`
}
type MapAreasChange struct {
	Name       *string             `json:"name,omitempty"`
	Points     []MapAreasPointsNew `json:"points,omitempty"`
	PriceMinor *int64              `json:"price_minor,omitempty"`
	Currency   *string             `json:"currency,omitempty"`
	State      *string             `json:"state,omitempty"`
}
type CheckCodesChange struct {
	State string `json:"state"`
}
type TracePassesChange struct {
	Step    *string        `json:"step,omitempty"`
	At      *string        `json:"at,omitempty"`
	Country *string        `json:"country,omitempty"`
	Place   *string        `json:"place,omitempty"`
	To      *string        `json:"to,omitempty"`
	Epcis   map[string]any `json:"epcis,omitempty"`
}
type ProjectsProjectsChange struct {
	Calendar string `json:"calendar"`
}
type SupportTicketsChange struct {
	Text *string `json:"text,omitempty"`
	Note *string `json:"note,omitempty"`
	Ref  *string `json:"ref,omitempty"`
}
type SupportArticlesChange struct {
	Title map[string]any `json:"title,omitempty"`
	Text  map[string]any `json:"text,omitempty"`
	Live  *bool          `json:"live,omitempty"`
}
type ChatConversationsChange struct {
	State *string `json:"state,omitempty"`
	Tags  []any   `json:"tags,omitempty"`
	Group *string `json:"group,omitempty"`
	Note  *string `json:"note,omitempty"`
}
type OpsRecordsChange struct {
	Version int64          `json:"version"`
	Fields  map[string]any `json:"fields,omitempty"`
	Step    *string        `json:"step,omitempty"`
}
type StorefrontListingsChange struct {
	Name              *string `json:"name,omitempty"`
	Category          *string `json:"category,omitempty"`
	PriceMinor        *int64  `json:"price_minor,omitempty"`
	Text              *string `json:"text,omitempty"`
	Ways              []any   `json:"ways,omitempty"`
	Unit              *string `json:"unit,omitempty"`
	Product           *string `json:"product,omitempty"`
	Barcode           *string `json:"barcode,omitempty"`
	OnHandThousandths *int64  `json:"on_hand_thousandths,omitempty"`
	Live              *bool   `json:"live,omitempty"`
}
type PosCatalogChange struct {
	Name        *string `json:"name,omitempty"`
	PriceMinor  *int64  `json:"price_minor,omitempty"`
	Unit        *string `json:"unit,omitempty"`
	Barcode     *string `json:"barcode,omitempty"`
	Sku         *string `json:"sku,omitempty"`
	TracksStock *bool   `json:"tracks_stock,omitempty"`
}
type PosOrdersChange struct {
	State string `json:"state"`
}
type StockHoldsChange struct {
	State string `json:"state"`
}
type DocumentsDocumentsChange struct {
	State string `json:"state"`
}
type RewardsPointsChange struct {
	Sale          string  `json:"sale"`
	Voucher       *string `json:"voucher,omitempty"`
	ReturnedMinor *int64  `json:"returned_minor,omitempty"`
}

// </register>

// Rec is a record as it came: whole numbers are int64. To turns it into one of the typed records.
type Rec = map[string]any

// Error is a refusal a program can act on.
type Error struct {
	Status                        int
	Code, Message, Fix, RequestID string
	Fields                        []string
}

func (e *Error) Error() string { return strings.TrimSpace(e.Message + " " + e.Fix) }
func own(code string) *Error   { s := says[code]; return &Error{Code: code, Message: s[0], Fix: s[1]} }

const mostWhole = 1<<53 - 1

func whole(v reflect.Value) bool {
	switch v.Kind() {
	case reflect.Interface, reflect.Pointer:
		return v.IsNil() || whole(v.Elem())
	case reflect.Float32, reflect.Float64:
		return false
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return v.Int() <= mostWhole && v.Int() >= -mostWhole
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return v.Uint() <= mostWhole
	case reflect.Map:
		for _, k := range v.MapKeys() {
			if !whole(v.MapIndex(k)) {
				return false
			}
		}
	case reflect.Slice, reflect.Array:
		for i := range v.Len() {
			if !whole(v.Index(i)) {
				return false
			}
		}
	case reflect.Struct:
		for i := range v.NumField() {
			if !whole(v.Field(i)) {
				return false
			}
		}
	}
	return true
}

// read turns an answer into plain values; a number that is not whole is kept as text, never rounded.
func read(text []byte) (any, error) {
	d := json.NewDecoder(bytes.NewReader(text))
	d.UseNumber()
	var v any
	if err := d.Decode(&v); err != nil {
		return nil, err
	}
	return plain(v), nil
}
func plain(v any) any {
	switch x := v.(type) {
	case json.Number:
		if n, err := x.Int64(); err == nil {
			return n
		}
		return x.String()
	case []any:
		for i := range x {
			x[i] = plain(x[i])
		}
	case map[string]any:
		for k := range x {
			x[k] = plain(x[k])
		}
	}
	return v
}

// To reads a record into a typed one, such as To[InvoicingInvoices](rec).
func To[T any](r Rec) (T, error) {
	var out T
	b, err := json.Marshal(r)
	if err == nil {
		err = json.Unmarshal(b, &out)
	}
	return out, err
}

// Page is one page of records; Next is empty on the last one.
type Page struct {
	Records []Rec
	Next    string
}

// Records are the records of one kind, with the ways the API allows.
type Records struct {
	kit             *Client
	api, name, ways string
}

func (r Records) ask(ctx context.Context, way, method string, id *string, q url.Values, fields any, repeatKey string) (Rec, error) {
	if !strings.Contains(r.ways, way) || (id != nil && (*id == "" || *id == "." || *id == "..")) {
		return nil, own("not_this_way")
	}
	path := "/v1/" + r.api + "/" + r.name
	if id != nil {
		path += "/" + url.PathEscape(*id)
	}
	return r.kit.Request(ctx, method, path, q, fields, repeatKey)
}

// List gives one page. Ask for fewer fields with url.Values{"only": {"id,total_minor"}}.
func (r Records) List(ctx context.Context, q url.Values) (Page, error) {
	out, err := r.ask(ctx, "l", "GET", nil, q, nil, "")
	p := Page{Records: []Rec{}}
	if err != nil {
		return p, err
	}
	l, _ := out["records"].([]any)
	for _, x := range l {
		if m, ok := x.(map[string]any); ok {
			p.Records = append(p.Records, m)
		}
	}
	p.Next, _ = out["next"].(string)
	return p, nil
}

func (r Records) Get(ctx context.Context, id string, q url.Values) (Rec, error) {
	return r.ask(ctx, "g", "GET", &id, q, nil, "")
}

// Read reads a report: it has no list and comes as one answer.
func (r Records) Read(ctx context.Context, q url.Values) (Rec, error) {
	return r.ask(ctx, "r", "GET", nil, q, nil, "")
}

// Make makes a record. An empty repeat key means a new one; the kit's own tries always carry the same.
func (r Records) Make(ctx context.Context, fields any, repeatKey string) (Rec, error) {
	return r.ask(ctx, "m", "POST", nil, nil, fields, repeatKey)
}
func (r Records) Change(ctx context.Context, id string, fields any, repeatKey string) (Rec, error) {
	return r.ask(ctx, "c", "PATCH", &id, nil, fields, repeatKey)
}

// Each gives every record, page after page.
func (r Records) Each(ctx context.Context, q url.Values) iter.Seq2[Rec, error] {
	return func(yield func(Rec, error) bool) {
		w := url.Values{}
		for k, v := range q {
			w[k] = v
		}
		for {
			p, err := r.List(ctx, w)
			if err != nil {
				yield(nil, err)
				return
			}
			for _, x := range p.Records {
				if !yield(x, nil) {
					return
				}
			}
			if p.Next == "" || p.Next == w.Get("after") {
				return
			}
			w.Set("after", p.Next)
		}
	}
}

// Options are all optional: the key comes from LYNKOMNI_KEY when it is not given.
type Options struct {
	Key, Base, Business, Version string
	Tries                        int
	Timeout, FirstWait           time.Duration
}
type kept struct {
	mark string
	text []byte
}

// Client is the kit. It may be used from many goroutines at once.
type Client struct {
	Apis
	key   string
	opt   Options
	http  *http.Client
	mu    sync.Mutex
	kept  map[string]kept
	order []string
}

// New makes a client.
func New(o Options) (*Client, error) {
	key := o.Key
	o.Key = ""
	if key == "" {
		key = os.Getenv("LYNKOMNI_KEY")
	}
	if key == "" {
		return nil, own("no_key")
	}
	if o.Base == "" {
		o.Base = "https://api.lynkomni.com"
	}
	o.Base = strings.TrimRight(o.Base, "/")
	if o.Version == "" {
		o.Version = APIVersion
	}
	if o.Tries == 0 {
		o.Tries = tries
	}
	if o.Timeout == 0 {
		o.Timeout = timeoutS * time.Second
	}
	if o.FirstWait == 0 {
		o.FirstWait = firstWaitMS * time.Millisecond
	}
	c := &Client{key: key, opt: o, kept: map[string]kept{}, http: &http.Client{Timeout: o.Timeout, CheckRedirect: func(*http.Request, []*http.Request) error {
		return errors.New("a key is never carried to another address")
	}}}
	c.Apis = apis(c)
	return c, nil
}

// String never shows the key.
func (c *Client) String() string   { return fmt.Sprintf("lynkomni.Client(%s)", c.opt.Base) }
func (c *Client) GoString() string { return c.String() }

// Request sends one request, tried again when that is safe: a change always carries one repeat key, so it is never done twice.
func (c *Client) Request(ctx context.Context, method, path string, q url.Values, fields any, repeatKey string) (Rec, error) {
	var body []byte
	if fields != nil {
		if !whole(reflect.ValueOf(fields)) {
			return nil, own("not_whole")
		}
		var b bytes.Buffer
		e := json.NewEncoder(&b)
		e.SetEscapeHTML(false)
		if err := e.Encode(fields); err != nil {
			return nil, err
		}
		body = bytes.TrimRight(b.Bytes(), "\n")
	}
	w := url.Values{}
	if c.opt.Business != "" {
		w.Set("business", c.opt.Business)
	}
	for k, v := range q {
		w[k] = v
	}
	at := c.opt.Base + path
	if len(w) > 0 {
		at += "?" + w.Encode()
	}
	c.mu.Lock()
	old, has := c.kept[at]
	c.mu.Unlock()
	if method != "GET" {
		has = false
		if repeatKey == "" {
			repeatKey = newKey()
		}
	}
	for n := 1; ; n++ {
		out, told, problem, err := c.once(ctx, method, at, body, repeatKey, old, has)
		if err != nil {
			return nil, err
		}
		if problem == nil {
			return out, nil
		}
		again := !slices.Contains(never, problem.Code) && (problem.Status == 0 || slices.Contains(retry, problem.Status) || slices.Contains(retryCodes, problem.Code))
		s, bad := strconv.Atoi(told)
		if !again || n >= c.opt.Tries || (bad == nil && s > toldWaitS) {
			return nil, problem
		}
		wait := time.Duration(float64(min(longestWaitMS*time.Millisecond, c.opt.FirstWait<<(n-1))) * (0.5 + rand.Float64()/2))
		if bad == nil {
			wait = time.Duration(s) * time.Second
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(wait):
		}
	}
}
func newKey() string { return crand.Text() }

func (c *Client) once(ctx context.Context, method, at string, body []byte, repeatKey string, old kept, has bool) (Rec, string, *Error, error) {
	req, err := http.NewRequestWithContext(ctx, method, at, bytes.NewReader(body))
	if err != nil {
		return nil, "", nil, err
	}
	h := req.Header
	h.Set("Authorization", "Bearer "+c.key)
	h.Set("LynkOmni-Version", c.opt.Version)
	h.Set("User-Agent", "lynkomni-go/"+KitVersion)
	if body != nil {
		h.Set("Content-Type", "application/json")
	}
	if method != "GET" {
		h.Set("Idempotency-Key", repeatKey)
	}
	if has {
		h.Set("If-None-Match", old.mark)
	}
	res, err := c.http.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, "", nil, ctx.Err()
		}
		return nil, "", own("no_connection"), nil
	}
	defer res.Body.Close()
	text, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, "", own("no_connection"), nil
	}
	if res.StatusCode == 304 && has {
		text, res.StatusCode = old.text, 200
	}
	v, bad := read(text)
	out, ok := v.(map[string]any)
	told := res.Header.Get("Retry-After")
	if res.StatusCode < 300 {
		if bad != nil || !ok {
			return nil, told, own("bad_answer"), nil
		}
		if mark := res.Header.Get("ETag"); method == "GET" && mark != "" {
			c.keep(at, kept{mark, text})
		}
		return out, "", nil, nil
	}
	p := &Error{Status: res.StatusCode, Code: "refused", Message: fmt.Sprintf("The answer was %d.", res.StatusCode), RequestID: res.Header.Get("Request-Id")}
	if e, ok := out["error"].(map[string]any); ok {
		for k, to := range map[string]*string{"code": &p.Code, "message": &p.Message, "fix": &p.Fix, "request_id": &p.RequestID} {
			if s, ok := e[k].(string); ok {
				*to = s
			}
		}
		l, _ := e["fields"].([]any)
		for _, x := range l {
			p.Fields = append(p.Fields, fmt.Sprint(x))
		}
	}
	return nil, told, p, nil
}
func (c *Client) keep(at string, k kept) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, has := c.kept[at]; !has {
		c.order = append(c.order, at)
	}
	c.kept[at] = k
	if len(c.order) > keptAnswers {
		delete(c.kept, c.order[0])
		c.order = c.order[1:]
	}
}

// Waiting is a change in the outbox.
type Waiting struct {
	Method string          `json:"method"`
	Path   string          `json:"path"`
	Fields json.RawMessage `json:"fields"`
	Repeat string          `json:"repeat"`
	Code   string          `json:"code,omitempty"`
	Why    string          `json:"why,omitempty"`
}
type box struct {
	Waiting []Waiting `json:"waiting"`
	Refused []Waiting `json:"refused"`
}

// Accepted is a change the cloud has answered.
type Accepted struct {
	Repeat string
	Answer Rec
}

// Sent says what became of the outbox.
type Sent struct {
	Accepted         []Accepted
	Waiting, Refused int
}

// Outbox holds changes made without a connection in one file; they are sent later in their order, each only once.
type Outbox struct {
	kit  *Client
	file string
	mu   sync.Mutex
}

func (c *Client) Outbox(file string) *Outbox { return &Outbox{kit: c, file: file} }
func (o *Outbox) load() (box, error) {
	d := box{Waiting: []Waiting{}, Refused: []Waiting{}}
	b, err := os.ReadFile(o.file)
	if errors.Is(err, os.ErrNotExist) {
		return d, nil
	}
	if err == nil {
		err = json.Unmarshal(b, &d)
	}
	return d, err
}
func (o *Outbox) keep(d box) error {
	b, err := json.Marshal(d)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(o.file+".new", os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err = errors.Join(err, f.Sync(), f.Close()); err != nil {
		return err
	}
	return os.Rename(o.file+".new", o.file)
}

// Put keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered.
func (o *Outbox) Put(method, path string, fields any) (string, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if !whole(reflect.ValueOf(fields)) {
		return "", own("not_whole")
	}
	b, err := json.Marshal(fields)
	if err != nil {
		return "", err
	}
	d, err := o.load()
	if err != nil {
		return "", err
	}
	x := Waiting{Method: method, Path: path, Fields: b, Repeat: newKey()}
	d.Waiting = append(d.Waiting, x)
	return x.Repeat, o.keep(d)
}

// Look gives what waits and what was refused.
func (o *Outbox) Look() (waiting, refused []Waiting, err error) {
	d, err := o.load()
	return d.Waiting, d.Refused, err
}

// Send sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason.
func (o *Outbox) Send(ctx context.Context) (Sent, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	s := Sent{Accepted: []Accepted{}}
	d, err := o.load()
	for err == nil && len(d.Waiting) > 0 {
		x := d.Waiting[0]
		out, no := o.kit.Request(ctx, x.Method, x.Path, nil, x.Fields, x.Repeat)
		var e *Error
		if no != nil && !errors.As(no, &e) {
			return s, no
		}
		if e != nil && (e.Status == 0 || e.Status == 401 || e.Status == 402 || e.Status == 429 || e.Status >= 500) {
			break
		}
		if e != nil {
			x.Code, x.Why = e.Code, e.Error()
			d.Refused = append(d.Refused, x)
		} else {
			s.Accepted = append(s.Accepted, Accepted{x.Repeat, out})
		}
		d.Waiting = d.Waiting[1:]
		err = o.keep(d)
	}
	s.Waiting, s.Refused = len(d.Waiting), len(d.Refused)
	return s, err
}

// Trusted says whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON.
func Trusted(secret, header string, body []byte, now time.Time) bool {
	t, signs := "", []string{}
	for _, p := range strings.Split(header, ",") {
		if k, v, ok := strings.Cut(p, "="); ok && k == "t" && t == "" {
			t = v
		} else if ok && k == "v1" {
			signs = append(signs, v)
		}
	}
	if len(t) > 15 || strings.Trim(t, "0123456789") != "" {
		return false
	}
	at, err := strconv.ParseInt(t, 10, 64)
	if age := now.Unix() - at; err != nil || age > toleranceS || age < -toleranceS {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strconv.FormatInt(at, 10) + "."))
	mac.Write(body)
	want := []byte(hex.EncodeToString(mac.Sum(nil)))
	for _, v := range signs {
		if hmac.Equal([]byte(v), want) {
			return true
		}
	}
	return false
}

// Notice gives the notice itself, once its signature is right.
func Notice(secret, header string, body []byte, now time.Time) (Rec, error) {
	if !Trusted(secret, header, body, now) {
		return nil, own("bad_notice")
	}
	v, err := read(body)
	out, _ := v.(map[string]any)
	return out, err
}
