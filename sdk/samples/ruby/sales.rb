# Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit.
require_relative "lynkomni"

kit = LynkOmni::Client.new(base: ENV["LYNKOMNI_BASE"] || "https://api.lynkomni.com")
since = ARGV[0] ? { from: ARGV[0] } : {}
sums = Hash.new { |all, currency| all[currency] = { sales: 0, total: 0 } }
kit.pos.sales.each(**since) do |sale|
  next if sale["voided"]

  sums[sale["currency"]][:sales] += 1
  sums[sale["currency"]][:total] += sale["total_minor"]
end
sums.sort.each { |currency, sum| puts "#{currency}: #{sum[:sales]} sales, #{sum[:total]} in the smallest unit" }
