# Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once.
require_relative "lynkomni"

customer, amount = ARGV[0] || "sample-4", ARGV[1] || "1500"
kit = LynkOmni::Client.new(base: ENV["LYNKOMNI_BASE"] || "https://api.lynkomni.com")
box = kit.outbox("waiting.json")
before = box.refused.size
box.put("POST", "/v1/invoicing/invoices", { customer: customer, lines: [{ quantity_thousandths: 1000, unit_minor: Integer(amount) }] })
sent = box.send
sent["accepted"].each { |done| puts "Made #{done["answer"]["number"]}: #{done["answer"]["total_minor"]} #{done["answer"]["currency"]}" }
box.refused.drop(before).each { |no| puts "Refused: #{no["why"]}" }
puts "No internet. Kept, and sent next time: #{sent["waiting"]}" if sent["waiting"] > 0
