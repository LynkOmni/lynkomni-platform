# LynkOmni's kit for Ruby (LynkSDK). For a server or a till, never for an app in a customer's hands: the key is a secret.
# Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970.
require "json"
require "net/http"
require "openssl"
require "securerandom"

module LynkOmni
  # <register>
  # Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
  API_VERSION = "2026-12-23".freeze
  KIT_VERSION = "1.1.0".freeze
  TRIES = 4
  FIRST_WAIT_MS = 500
  LONGEST_WAIT_MS = 8000
  TOLD_WAIT_S = 60
  TIMEOUT_S = 30
  KEPT = 100
  TOLERANCE_S = 300
  RETRY = [429, 500, 502, 503, 504].freeze
  RETRY_CODES = ["repeat_running"].freeze
  NEVER = ["coming_soon", "day_used_up", "agent_day", "rule_day"].freeze
  SAYS = { "no_connection" => ["LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."], "not_whole" => ["Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."], "no_key" => ["There is no key.", "Put the key in LYNKOMNI_KEY."], "bad_notice" => ["This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."], "not_this_way" => ["These records cannot be used that way.", "Look at the permission's page in the documentation."], "bad_answer" => ["The answer could not be read.", "Try again. A change is safe to send again."] }.freeze
  APIS = {
    "pos" => { "catalog" => "lgmc", "orders" => "lgmc", "sales" => "lg", "shifts" => "lg" }.freeze,
    "accounting" => { "books" => "lg", "journal" => "m", "reports" => "r" }.freeze,
    "invoicing" => { "invoices" => "lgm", "credit_notes" => "m" }.freeze,
    "crm" => { "contacts" => "lgmc", "partners.registrations" => "mc", "partners.updates" => "lg", "tasks" => "lgm" }.freeze,
    "stock" => { "stock" => "lg", "holds" => "lgmc", "transfers" => "lgm", "reorders" => "m" }.freeze,
    "rewards" => { "points" => "lgmc" }.freeze,
    "analytics" => { "reports" => "r", "exports" => "lg" }.freeze,
    "growth" => { "campaigns" => "lg", "audiences" => "lg" }.freeze,
    "chat" => { "conversations" => "lgmc", "messages" => "m", "queues" => "lg", "statuses" => "lgm", "notices" => "m" }.freeze,
    "support" => { "tickets" => "lgmc", "articles" => "lgmc" }.freeze,
    "payments" => { "payments" => "lgmc", "refunds" => "mc" }.freeze,
    "recovery" => { "retries" => "lgmc" }.freeze,
    "checkout" => { "paylinks" => "lgmc" }.freeze,
    "assistant" => { "assist" => "m", "drafts" => "m" }.freeze,
    "cards" => { "cards" => "mc", "limits" => "mc", "statements" => "lg" }.freeze,
    "developer" => { "apps" => "lgmc", "plans" => "lg" }.freeze,
    "bookings" => { "availability" => "lg", "bookings" => "mc", "layouts" => "lg" }.freeze,
    "essentials" => { "purchases" => "lgmc" }.freeze,
    "motion-land" => { "units" => "lg", "trips" => "lg", "places" => "lg", "routes" => "lg", "maps" => "lg" }.freeze,
    "motion-sea" => { "units" => "lg", "voyages" => "lg", "places" => "lg", "maps" => "lg" }.freeze,
    "motion-air" => { "units" => "lg", "flights" => "lg", "places" => "lg", "maps" => "lg" }.freeze,
    "map" => { "maps" => "lg", "places" => "lgmc", "areas" => "lgmc" }.freeze,
    "trace" => { "shipments" => "lgm", "proof" => "lg", "passes" => "lgmc" }.freeze,
    "guard" => { "assets" => "lg", "rules" => "lg" }.freeze,
    "sentry" => { "alerts" => "lg", "incidents" => "lg" }.freeze,
    "cctv" => { "cameras" => "lg", "clips" => "lg", "alarms" => "lg" }.freeze,
    "gate" => { "lanes" => "lg", "passages" => "lg", "passes" => "lgm" }.freeze,
    "ops" => { "apps" => "lg", "records" => "lgmc" }.freeze,
    "storefront" => { "listings" => "lgmc", "orders" => "lg", "reviews" => "lg", "returns" => "lg", "problems" => "lg", "deliveries" => "lgmc" }.freeze,
    "translation" => { "texts" => "m" }.freeze,
    "identity" => { "identity" => "lgmc" }.freeze,
    "usernames" => { "shops" => "lg" }.freeze,
    "documents" => { "files" => "lgm", "documents" => "lgmc", "signatures" => "mc" }.freeze,
    "attendance" => { "people" => "lgmc", "checkins" => "lg", "visitors" => "lg", "hours" => "lg" }.freeze,
    "queue" => { "places" => "lg", "tickets" => "lgm", "waits" => "lg" }.freeze,
    "survey" => { "surveys" => "lgm", "answers" => "lg", "results" => "lg" }.freeze,
    "exchange" => { "rates" => "lg", "quotes" => "m", "requests" => "lgmc", "transfers" => "lgmc", "recipients" => "lg" }.freeze,
    "bet" => { "shops" => "lg", "bets" => "lg", "tickets" => "lg", "payouts" => "lg", "referrals" => "lg", "settlements" => "lg" }.freeze,
    "voting" => { "votes" => "lgm", "rolls" => "mc", "results" => "lg", "proofs" => "lg" }.freeze,
    "check" => { "checks" => "lgm", "codes" => "lgmc", "helpers" => "m" }.freeze,
    "hr" => { "staff" => "lgm", "leave" => "lgm" }.freeze,
    "projects" => { "projects" => "lgmc", "tasks" => "lgmc", "time" => "lg" }.freeze,
    "school" => { "classes" => "lg", "timetable" => "lg", "attendance" => "lg", "marks" => "lg", "fees" => "lg" }.freeze,
    "academy" => { "courses" => "lgm", "learners" => "lg", "results" => "lg" }.freeze,
    "property" => { "properties" => "lg", "units" => "lg", "leases" => "lg", "repairs" => "lgm" }.freeze,
    "jobs" => { "jobs" => "lgmc", "applications" => "lg", "offers" => "mc" }.freeze,
    "devices" => { "devices" => "lg", "connections" => "lgmc" }.freeze,
  }.freeze
  # </register>

  class Error < StandardError
    attr_reader :status, :code, :reason, :fix, :fields, :request_id
    def initialize(status, code, message, fix, fields = [], request_id = "")
      super("#{message} #{fix}".strip); @status, @code, @reason, @fix, @fields, @request_id = status, code, message, fix, fields, request_id
    end
  end
  def self.own(code) = Error.new(0, code, *SAYS[code])
  def self.whole(v)
    raise own("not_whole") if v.is_a?(Integer) ? v.abs > 2**53 - 1 : v.is_a?(Numeric)
    (v.is_a?(Hash) ? v.values : v.is_a?(Array) ? v : []).each { |x| whole(x) }
  end

  class Records
    def initialize(kit, api, name, ways) = (@kit, @api, @name, @ways = kit, api, name, ways)
    # One page: {"records" => [...], "next" => ...}. Ask for fewer fields with only: "id,total_minor".
    def list(**query) = ask("l", "GET", nil, query)
    def get(id, **query) = ask("g", "GET", id, query)
    # A report has no list: it is read as one answer.
    def read(**query) = ask("r", "GET", nil, query)
    def make(fields, repeat_key: nil) = ask("m", "POST", nil, {}, fields, repeat_key)
    def change(id, fields, repeat_key: nil) = ask("c", "PATCH", id, {}, fields, repeat_key)
    # Every record, page after page.
    def each(**query)
      return enum_for(:each, **query) unless block_given?
      loop do
        page = list(**query); page["records"].each { |r| yield r }
        break if page["next"].nil? || page["next"] == query[:after]
        query[:after] = page["next"]
      end
    end
    private def ask(way, method, id, query, fields = nil, repeat_key = nil)
      raise LynkOmni.own("not_this_way") if !@ways.include?(way) || ("gc".include?(way) && ["", ".", ".."].include?(id.to_s))
      @kit.request(method, "/v1/#{@api}/#{@name}#{id.nil? ? "" : "/" + URI.encode_www_form_component(id.to_s).gsub("+", "%20")}", query, fields, repeat_key)
    end
  end

  class Client
    LOST = [SystemCallError, SocketError, IOError, Timeout::Error, OpenSSL::SSL::SSLError, Net::ProtocolError, Net::HTTPBadResponse].freeze
    attr_reader :base, :business, :version
    def initialize(key: ENV["LYNKOMNI_KEY"], base: "https://api.lynkomni.com", business: "", version: API_VERSION, tries: TRIES, timeout_s: TIMEOUT_S, first_wait_ms: FIRST_WAIT_MS, proxy: "", watch: nil, app: "", send: nil)
      raise LynkOmni.own("no_key") if key.to_s.empty?
      @key, @base, @business, @version, @tries, @timeout_s, @first_wait_ms, @kept = key, base.sub(%r{/+\z}, ""), business, version, tries, timeout_s, first_wait_ms, {}
      @proxy, @watch, @app, @send = proxy.to_s, watch, app.to_s, send; w = URI(@proxy) unless @proxy.empty?; @way = w ? [w.host, w.port, w.user && URI.decode_www_form_component(w.user), w.password && URI.decode_www_form_component(w.password)] : [:ENV]
      APIS.each do |api, records|
        a = Object.new; records.each { |n, ways| r = Records.new(self, api, n, ways); a.define_singleton_method(n.tr(".", "_")) { r } }
        define_singleton_method(api.tr("-", "_")) { a }
      end
    end
    def inspect = "#<LynkOmni::Client base=#{@base.inspect} business=#{@business.inspect}>"
    # The same kit with something else for one call or one business: kit.with(timeout_s: 5).pos.sales.list. The first one stays as it was.
    def with(**other) = Client.new(**{ key: @key, base: @base, business: @business, version: @version, tries: @tries, timeout_s: @timeout_s, first_wait_ms: @first_wait_ms, proxy: @proxy, watch: @watch, app: @app, send: @send }, **other)
    # One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice.
    def request(method, path, query = {}, fields = nil, repeat_key = nil)
      LynkOmni.whole(fields) unless fields.nil?
      q = URI.encode_www_form((@business.empty? ? {} : { business: @business }).merge(query).compact); uri = URI("#{@base}#{path}#{q.empty? ? "" : "?#{q}"}"); kept = method == "GET" ? @kept[uri.to_s] : nil
      headers = { "Authorization" => "Bearer #{@key}", "LynkOmni-Version" => @version, "User-Agent" => "lynkomni-ruby/#{KIT_VERSION}#{@app.empty? ? "" : " " + @app.gsub(/[^ -~]/, "")}" }
      headers["Content-Type"] = "application/json" unless fields.nil?
      headers["Idempotency-Key"] = repeat_key || SecureRandom.uuid unless method == "GET"
      headers["If-None-Match"] = kept[0] if kept
      n = 0
      loop do
        n += 1; told = nil; status = 0; id = ""; began = Process.clock_gettime(Process::CLOCK_MONOTONIC)
        begin
          r = @send ? @send.call(method, uri, headers, fields.nil? ? nil : JSON.generate(fields)) : Net::HTTP.start(uri.host, uri.port, *@way, use_ssl: uri.scheme == "https", open_timeout: @timeout_s, read_timeout: @timeout_s, max_retries: 0) { |h| h.send_request(method, uri.request_uri, fields.nil? ? nil : JSON.generate(fields), headers) }
          id = r["Request-Id"].to_s; status, text, told = r.code.to_i, r.body.to_s.dup.force_encoding("UTF-8"), r["Retry-After"]
          return JSON.parse(kept[1]) if status == 304 && kept
          out = begin
            JSON.parse(text)
          rescue JSON::ParserError then nil
          end
          if status < 300 && !out.nil?
            if method == "GET" && r["ETag"] then @kept.delete(uri.to_s); @kept[uri.to_s] = [r["ETag"], text]; @kept.shift if @kept.size > KEPT end
            return out
          end
          e = out.is_a?(Hash) && out["error"].is_a?(Hash) ? out["error"] : {}
          problem = status < 300 ? LynkOmni.own("bad_answer") : Error.new(status, e["code"] || "refused", e["message"] || "The answer was #{status}.", e["fix"] || "", e["fields"] || [], e["request_id"] || r["Request-Id"].to_s)
        rescue *LOST then problem = LynkOmni.own("no_connection")
        ensure tell({ method: method, path: path, status: status, ms: ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - began) * 1000).round, try: n, request_id: id })
        end
        again = !NEVER.include?(problem.code) && (problem.status == 0 || RETRY.include?(problem.status) || RETRY_CODES.include?(problem.code)); wait = told.to_s.match?(/\A[0-9]+\z/) ? told.to_i : nil
        raise problem if !again || n >= @tries || (wait && wait > TOLD_WAIT_S)
        sleep(wait || [LONGEST_WAIT_MS, @first_wait_ms * 2**(n - 1)].min * (0.5 + rand / 2) / 1000.0)
      end
    end
    # A watcher never breaks a request.
    private def tell(what)
      @watch&.call(what)
    rescue StandardError then nil
    end
    # Changes made without a connection, kept in one file and sent later in their order, each only once.
    def outbox(file) = Outbox.new(self, file)
  end

  class Outbox
    def initialize(kit, file) = (@kit, @file = kit, file.to_s)
    # Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered.
    def put(method, path, fields)
      LynkOmni.whole(fields); d = load; repeat = SecureRandom.uuid; d["waiting"] << { "method" => method, "path" => path, "fields" => fields, "repeat" => repeat }; keep(d); repeat
    end
    def waiting = load["waiting"]
    def refused = load["refused"]
    # Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason.
    def send
      accepted = []
      until (d = load)["waiting"].empty?
        x = d["waiting"][0]
        begin accepted << { "repeat" => x["repeat"], "answer" => @kit.request(x["method"], x["path"], {}, x["fields"], x["repeat"]) }
        rescue Error => e
          break if [0, 401, 402, 429].include?(e.status) || e.status >= 500
          d["refused"] << x.merge("code" => e.code, "why" => e.message)
        end
        d["waiting"].shift; keep(d)
      end
      d = load; { "accepted" => accepted, "waiting" => d["waiting"].size, "refused" => d["refused"].size }
    end
    private def load = File.exist?(@file) ? JSON.parse(File.read(@file, encoding: "UTF-8")) : { "waiting" => [], "refused" => [] }
    private def keep(d)
      File.open("#{@file}.new", File::WRONLY | File::CREAT | File::TRUNC, 0o600) { |f| f.write(JSON.generate(d)); f.fsync }; File.rename("#{@file}.new", @file)
    end
  end

  # Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON.
  def self.trusted(secret, header, body, now = Time.now.to_i)
    parts = header.to_s.split(",").select { |p| p.include?("=") }.map { |p| p.split("=", 2) }; t = parts.find { |k, _| k == "t" }&.last.to_s
    return false unless t.match?(/\A[0-9]{1,15}\z/) && (now.to_i - t.to_i).abs <= TOLERANCE_S
    want = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{t.to_i}.".b + body.b); parts.any? { |k, v| k == "v1" && v.bytesize == want.bytesize && OpenSSL.fixed_length_secure_compare(v, want) }
  end
  # A signature as LynkOmni makes it, for your own tests: send your server a notice with this header.
  def self.sign(secret, body, now = Time.now.to_i) = "t=#{now.to_i},v1=#{OpenSSL::HMAC.hexdigest("SHA256", secret, "#{now.to_i}.".b + body.b)}"
  # The notice itself, once its signature is right.
  def self.notice(secret, header, body, now = Time.now.to_i)
    raise own("bad_notice") unless trusted(secret, header, body, now)
    JSON.parse(body)
  end
end
