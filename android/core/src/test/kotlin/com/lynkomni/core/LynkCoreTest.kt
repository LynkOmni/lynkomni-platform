package com.lynkomni.core

import org.json.JSONObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class LynkCoreTest {
    private val asked = mutableListOf<JSONObject>()
    private fun core(vararg answers: String): Core { val left = answers.toMutableList(); return Core { asked.add(JSONObject(it)); left.removeAt(0) } }

    @Test fun aTrackerAsksTheCoreAndDecidesNothingItself() {
        val t = Tracker.new(core("""{"ok":true,"is":7}""", """{"ok":true,"is":{"on":false,"every_s":0,"why":"off_shift"}}""", """{"ok":false,"why":"off_shift"}"""), "p", "worker", "vehicle", "pro")
        assertEquals(Plan(false, 0, "off_shift"), t.agree(true))
        assertEquals("off_shift", t.read(JSONObject().put("t", 1), 1))
        assertEquals(listOf("track.new", "track.agree", "track.read"), asked.map { it.getString("do") })
        assertEquals(7, asked[2].getInt("id"))
    }

    @Test fun aChildIsNeverTracked() {
        assertEquals("never", assertFailsWith<NotPossible> { Tracker.new(core("""{"ok":false,"why":"never"}"""), "p", "child", "person", "max") }.why)
    }

    @Test fun aKnockAsksAndTheAnswerGoesToTheCore() {
        val k = Knock.new(core("""{"ok":true,"is":1}""", """{"ok":true,"is":true}""", """{"ok":true,"is":[["k1","help"]]}"""))
        assertEquals(true, k.read(5, 9000, null))
        assertEquals("help", k.tick(70).getJSONArray(0).getString(1))
        assertEquals(true, asked[1].getJSONObject("reading").isNull("speed_mms"))
    }

    @Test fun aPhoneInTheMeshSaysOnlyWhatTheCoreSays() {
        val m = MeshPhone.new(core("""{"ok":true,"is":2}""", """{"ok":false,"why":"not_joined"}""", """{"ok":true,"is":null}"""), "p")
        assertEquals("not_joined", assertFailsWith<NotPossible> { m.called(1) }.why)
        assertEquals(null, m.state("b1", 1))
    }

    @Test fun aStrangeTagIsToldToItsPerson() {
        val e = TagEar.new(core("""{"ok":true,"is":3}""", """{"ok":true,"is":{"why":"travels_with_me","warned":"ab"}}"""))
        assertEquals("ab", e.heard("ab", "09", true, null, null, 1).getString("warned"))
        assertEquals(true, asked[1].isNull("fix"))
    }
}
