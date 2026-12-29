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

/// One open thing of the core, spoken to by its number.
public class CoreThing {
    let core: Core
    let id: Int
    private let part: String

    init(_ core: Core, _ part: String, _ start: String, _ with: [String: Any]) throws {
        guard let n = try core.ask(part + "." + start, with) as? Int else { throw NotPossible(why: "not_possible") }
        self.core = core
        self.id = n
        self.part = part
    }
    @discardableResult func ask(_ what: String, _ with: [String: Any] = [:]) throws -> Any { try core.ask(part + "." + what, with.merging(["id": id]) { a, _ in a }) }
    func text(_ what: String) throws -> String { try ask(what) as? String ?? "" }
    public func close() throws { try ask("close") }
}

/// "Are you OK?" after a hard knock. The app hands in each reading of the motion sensor, rings while it asks and sends what `tick` names.
public final class Knock: CoreThing {
    public init(core: Core) throws { try super.init(core, "knock", "new", [:]) }
    public init(core: Core, saved: String) throws { try super.init(core, "knock", "open", ["saved": saved]) }
    public func turn(_ on: Bool) throws { try ask("turn", ["on": on]) }
    /// True when it starts to ask. `pull` is in thousandths of the earth's pull, `t` in milliseconds.
    public func read(t: Int, pull: Int, speedMms: Int?) throws -> Bool {
        let speed: Any = speedMms.map { $0 as Any } ?? NSNull()
        return try ask("read", ["reading": ["t": t, "pull": pull, "speed_mms": speed] as [String: Any]]) as? Bool ?? false
    }
    public func answer(now: Int, fine: Bool) throws { try ask("answer", ["now": now, "fine": fine]) }
    public func fineAfterAll(now: Int) throws { try ask("fine_after_all", ["now": now]) }
    /// Every second while it asks: what still has to leave the phone, each as [number, "help" or "fine"].
    public func tick(now: Int) throws -> [[String]] { try ask("tick", ["now": now]) as? [[String]] ?? [] }
    public func sent(_ asked: String, what: String) throws { try ask("sent", ["ask": asked, "what": what]) }
    public func save() throws -> String { try text("save") }
}

/// This phone in LynkMesh. The radios carry `hello`, `offer` and what was taken between two phones; the core decides everything.
/// Keep `keys()` in the Keychain and `save()` in the encrypted database.
public final class MeshPhone: CoreThing {
    public init(core: Core, device: String) throws { try super.init(core, "device", "new", ["device": device]) }
    public init(core: Core, keys: String, saved: String) throws { try super.init(core, "device", "open", ["keys": keys, "saved": saved]) }
    private func part(_ what: String, _ with: [String: Any]) throws -> [String: Any] { try ask(what, with) as? [String: Any] ?? [:] }
    /// What the cloud is told when the owner adds this phone: box_pub and sign_pub.
    public func publicKeys() throws -> [String: Any] { try part("public", [:]) }
    public func called(now: Int) throws -> String { try ask("called", ["now": now]) as? String ?? "" }
    public func hello(way: String, now: Int) throws -> [String: Any] { try part("hello", ["way": way, "now": now]) }
    public func offer(to hello: [String: Any], budget: Int, now: Int) throws -> [String: Any] { try part("offer", ["hello": hello, "budget": budget, "now": now]) }
    public func take(from hello: [String: Any], gift: [String: Any], now: Int) throws -> [String: Any] { try part("take", ["hello": hello, "gift": gift, "now": now]) }
    public func gave(_ took: [String], now: Int) throws { try ask("gave", ["took": took, "now": now]) }
    /// "queued", "sent", "accepted" or "failed"; nil for a batch this phone did not make.
    public func state(_ batch: String, now: Int) throws -> String? { try ask("state", ["batch": batch, "now": now]) as? String }
    public func keys() throws -> String { try text("keys") }
    public func save() throws -> String { try text("save") }
}

/// Lost things and strange tags. `save()` holds the person's own places: keep it only in the encrypted database.
public final class TagEar: CoreThing {
    public init(core: Core) throws { try super.init(core, "find", "new", [:]) }
    public init(core: Core, saved: String) throws { try super.init(core, "find", "open", ["saved": saved]) }
    public func turn(_ on: Bool) throws { try ask("turn", ["on": on]) }
    /// Why it is or is not sent, and the tag its person must be warned of, if any.
    public func heard(number: String, key: String, apart: Bool, fix: [String: Any]?, battery: Int?, now: Int) throws -> (why: String, warned: String?) {
        let place: Any = fix.map { $0 as Any } ?? NSNull()
        let left: Any = battery.map { $0 as Any } ?? NSNull()
        let a = try ask("heard", ["number": number, "key": key, "apart": apart, "fix": place, "battery": left, "now": now]) as? [String: Any]
        return (a?["why"] as? String ?? "", a?["warned"] as? String)
    }
    public func lookedInto() throws { try ask("looked_into") }
    public func toSend(now: Int) throws -> [[String: Any]] { try ask("to_send", ["now": now]) as? [[String: Any]] ?? [] }
    public func sent(_ ids: [String]) throws { try ask("sent", ["ids": ids]) }
    public func save() throws -> String { try text("save") }
}
