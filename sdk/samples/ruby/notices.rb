# Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once.
require "socket"
require_relative "lynkomni"

$stdout.sync = true
port = Integer(ENV["PORT"] || 4242)
seen = {}
server = TCPServer.new("localhost", port)
puts "Listening at http://localhost:#{port}/notices"
loop do
  line = server.accept
  line.gets
  headers = {}
  while (header = line.gets.to_s.chomp) != ""
    name, value = header.split(": ", 2)
    headers[name.downcase] = value
  end
  body = line.read(headers["content-length"].to_i)
  begin
    told = LynkOmni.notice(ENV["LYNKOMNI_SECRET"].to_s, headers["lynkomni-signature"], body)
    line.write("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n")
    next if seen[told["id"]]

    seen[told["id"]] = true
    puts "New: #{told["type"]}" # your own work starts here
  rescue LynkOmni::Error
    puts "Refused: not signed by LynkOmni"
    line.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
  ensure
    line.close
  end
end
