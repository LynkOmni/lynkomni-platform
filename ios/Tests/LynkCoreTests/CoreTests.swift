import XCTest
@testable import LynkCore

final class CoreTests: XCTestCase {
    func testATrackerAsksTheCoreAndDecidesNothingItself() throws {
        var asked: [String] = []
        var left = [#"{"ok":true,"is":7}"#, #"{"ok":true,"is":{"on":false,"every_s":0,"why":"off_shift"}}"#, #"{"ok":false,"why":"off_shift"}"#]
        let core = Core { asked.append($0); return left.removeFirst() }
        let t = try Tracker(core: core, device: "p", subject: "worker", kind: "vehicle", tier: "pro")
        XCTAssertEqual(try t.agree(true).why, "off_shift")
        XCTAssertEqual(try t.read(["t": 1], now: 1), "off_shift")
        XCTAssertEqual(asked.count, 3)
        XCTAssertTrue(asked[2].contains("\"id\":7"))
    }

    func testAChildIsNeverTracked() {
        let core = Core { _ in #"{"ok":false,"why":"never"}"# }
        XCTAssertThrowsError(try Tracker(core: core, device: "p", subject: "child", kind: "person", tier: "max")) { XCTAssertEqual($0 as? NotPossible, NotPossible(why: "never")) }
    }

    private func core(_ answers: [String], _ asked: @escaping (String) -> Void = { _ in }) -> Core { var left = answers; return Core { asked($0); return left.removeFirst() } }

    func testAKnockAsksAndTheAnswerGoesToTheCore() throws {
        let k = try Knock(core: core([#"{"ok":true,"is":1}"#, #"{"ok":true,"is":true}"#, #"{"ok":true,"is":[["k1","help"]]}"#]))
        XCTAssertTrue(try k.read(t: 5, pull: 9000, speedMms: nil))
        XCTAssertEqual(try k.tick(now: 70), [["k1", "help"]])
    }

    func testAPhoneInTheMeshSaysOnlyWhatTheCoreSays() throws {
        let m = try MeshPhone(core: core([#"{"ok":true,"is":2}"#, #"{"ok":false,"why":"not_joined"}"#, #"{"ok":true,"is":null}"#]), device: "p")
        XCTAssertThrowsError(try m.called(now: 1)) { XCTAssertEqual($0 as? NotPossible, NotPossible(why: "not_joined")) }
        XCTAssertNil(try m.state("b1", now: 1))
    }

    func testAStrangeTagIsToldToItsPerson() throws {
        let e = try TagEar(core: core([#"{"ok":true,"is":3}"#, #"{"ok":true,"is":{"why":"travels_with_me","warned":"ab"}}"#]))
        let a = try e.heard(number: "ab", key: "09", apart: true, fix: nil, battery: nil, now: 1)
        XCTAssertEqual(a.warned, "ab")
    }
}
