require "json"
require "#{ENV["KIT"]}/lynkomni.rb"
E = ENV
o = { base: E["BASE"], business: E["BUSINESS"].to_s }; o[:tries] = E["TRIES"].to_i if E["TRIES"].to_s != ""; o[:first_wait_ms] = E["FIRST_WAIT"].to_i if E["FIRST_WAIT"].to_s != ""; o[:timeout_s] = E["TIMEOUT_MS"].to_i / 1000.0 if E["TIMEOUT_MS"].to_s != ""
KIT = LynkOmni::Client.new(**o)
def rec(c) = KIT.public_send(c["api"].tr("-", "_")).public_send(c["rec"].tr(".", "_"))
def q(c) = (c["query"] || {}).transform_keys(&:to_sym)
DO = { "list" => ->(c) { rec(c).list(**q(c)) }, "get" => ->(c) { rec(c).get(c["id"], **q(c)) }, "read" => ->(c) { rec(c).read(**q(c)) }, "make" => ->(c) { rec(c).make(c["fields"], repeat_key: c["repeat"]) }, "change" => ->(c) { rec(c).change(c["id"], c["fields"], repeat_key: c["repeat"]) },
  "each" => ->(c) { rec(c).each(**q(c)).map { |r| r["id"] } }, "float" => ->(c) { rec(c).make({ price_minor: 1.5 }) }, "big" => ->(c) { rec(c).make({ lines: [{ n: 2**53 }] }) }, "put" => ->(c) { KIT.outbox(c["file"]).put(c["method"], c["path"], c["fields"]) }, "send" => ->(c) { KIT.outbox(c["file"]).send },
  "box" => ->(c) { { waiting: KIT.outbox(c["file"]).waiting, refused: KIT.outbox(c["file"]).refused } }, "trusted" => ->(c) { LynkOmni.trusted(c["secret"], c["header"], c["body"], c["now"]) }, "notice" => ->(c) { LynkOmni.notice(c["secret"], c["header"], c["body"], c["now"]) }, "show" => ->(_) { KIT.inspect + KIT.to_s },
  "sign" => ->(c) { LynkOmni.sign(c["secret"], c["body"], c["now"]) }, "raw" => ->(c) { KIT.request(c["method"], c["path"], c["query"] || {}, c["fields"]) }, "proxied" => ->(c) { KIT.with(proxy: c["proxy"]).public_send(c["api"]).sales.list["records"].size },
  "own" => ->(c) { n = 0; k = KIT.with(app: c["app"], send: ->(m, u, h, b) { n += 1; Net::HTTP.start(u.host, u.port) { |x| x.send_request(m, u.request_uri, b, h) } }); r = k.pos.sales.list["records"].size; [n, r] },
  "watched" => ->(c) { l = []; k = KIT.with(business: c["business"], tries: c["tries"], watch: ->(t) { l << [t[:method], t[:path], t[:status], t[:try], t[:request_id] != "", t[:ms] >= 0]; raise "a watcher that breaks" }); begin k.public_send(c["api"]).sales.list; rescue LynkOmni::Error then nil end; l },
  "many" => ->(c) { c["n"].times.map { Thread.new { rec(c).list(**q(c)) } }.map(&:value).size } }.freeze
$stdin.each_line do |line|
  c = JSON.parse(line)
  out = begin { ok: DO[c["op"]].call(c) }
  rescue LynkOmni::Error => e then { error: { status: e.status, code: e.code, message: e.reason, fix: e.fix, fields: e.fields, request_id: e.request_id, text: e.full_message } }
  end
  puts JSON.generate(out); $stdout.flush
end
