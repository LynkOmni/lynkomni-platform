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
}
