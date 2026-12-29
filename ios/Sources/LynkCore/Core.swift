import Foundation

/// The core answered that this is not possible; `why` is its own word, which the screen says in the person's language.
public struct NotPossible: Error, Equatable {
    public let why: String
}

/// Asks the Rust core (rust/lynk-offline/src/door.rs): text in, text out. The app hands in `lynk_call` from the static library and gives its
/// answer back with `lynk_free`; a test hands in its own door.
public struct Core {
    private let door: (String) -> String
    public init(door: @escaping (String) -> String) { self.door = door }

    public func ask(_ what: String, _ with: [String: Any] = [:]) throws -> Any {
        var q = with
        q["do"] = what
        let text = String(decoding: try JSONSerialization.data(withJSONObject: q), as: UTF8.self)
        guard let a = try JSONSerialization.jsonObject(with: Data(door(text).utf8)) as? [String: Any] else { throw NotPossible(why: "not_json") }
        guard a["ok"] as? Bool == true, let answer = a["is"] else { throw NotPossible(why: a["why"] as? String ?? "not_possible") }
        return answer
    }
}

/// Whether the sensor is on, how often it is read, and why not.
public struct Plan: Equatable {
    public let on: Bool
    public let everySeconds: Int
    public let why: String

    init(_ answer: Any) throws {
        guard let a = answer as? [String: Any], let on = a["on"] as? Bool, let every = a["every_s"] as? Int, let why = a["why"] as? String else { throw NotPossible(why: "not_possible") }
        self.on = on
        self.everySeconds = every
        self.why = why
    }
}

/// Tracking while the phone is in a pocket. The app switches the sensor as `plan` says and hands each reading in; every rule is the core's.
/// `save()` holds positions: keep it only in the encrypted database.
public final class Tracker {
    private let core: Core
    private let id: Int

    private init(_ core: Core, _ id: Any) throws {
        guard let n = id as? Int else { throw NotPossible(why: "not_possible") }
        self.core = core
        self.id = n
    }
    public convenience init(core: Core, device: String, subject: String, kind: String, tier: String) throws {
        try self.init(core, core.ask("track.new", ["device": device, "subject": subject, "kind": kind, "tier": tier]))
    }
    public convenience init(core: Core, saved: String) throws { try self.init(core, core.ask("track.open", ["saved": saved])) }

    private func ask(_ what: String, _ with: [String: Any] = [:]) throws -> Any { try core.ask("track." + what, with.merging(["id": id]) { a, _ in a }) }
    public func plan() throws -> Plan { try Plan(ask("plan")) }
    public func agree(_ yes: Bool) throws -> Plan { try Plan(ask("agree", ["yes": yes])) }
    public func shift(_ on: Bool) throws -> Plan { try Plan(ask("shift", ["on": on])) }
    public func phone(allowed: String, open: Bool) throws -> Plan { try Plan(ask("phone", ["allowed": allowed, "open": open])) }
    /// Nil when it was kept, or why it was not.
    public func read(_ reading: [String: Any], now: Int) throws -> String? {
        do { _ = try ask("read", ["reading": reading, "now": now]); return nil } catch let e as NotPossible { return e.why }
    }
    public func save() throws -> String { try ask("save") as? String ?? "" }
}
