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
}
