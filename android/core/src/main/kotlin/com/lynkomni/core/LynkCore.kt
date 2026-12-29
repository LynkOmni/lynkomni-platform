package com.lynkomni.core

import org.json.JSONArray
import org.json.JSONObject

/** The door to the Rust core (rust/lynk-offline/src/door.rs): text in, text out. The library is built with `--features android`. */
object LynkCore {
    init { System.loadLibrary("lynk_offline") }
    external fun call(text: String): String
}

/** The core answered that this is not possible; `why` is its own word, which the screen says in the person's language. */
class NotPossible(val why: String) : Exception(why)

/** Asks the core. A test hands in its own door. */
class Core(private val door: (String) -> String = LynkCore::call) {
    fun ask(what: String, vararg with: Pair<String, Any?>): Any {
        val q = JSONObject().put("do", what)
        for ((k, v) in with) q.put(k, v ?: JSONObject.NULL)
        val a = JSONObject(door(q.toString()))
        if (!a.getBoolean("ok")) throw NotPossible(a.getString("why"))
        return a.get("is")
    }
}

/** Whether the sensor is on, how often it is read, and why not. */
data class Plan(val on: Boolean, val everySeconds: Long, val why: String)

/** Tracking while the phone is in a pocket. The foreground service switches the sensor as `plan` says and hands each reading in; every rule
 *  is the core's. `save()` holds positions: keep it only in the encrypted database. */
class Tracker private constructor(private val core: Core, private val id: Long) {
    companion object {
        fun new(core: Core, device: String, subject: String, kind: String, tier: String) = Tracker(core, (core.ask("track.new", "device" to device, "subject" to subject, "kind" to kind, "tier" to tier) as Number).toLong())
        fun open(core: Core, saved: String) = Tracker(core, (core.ask("track.open", "saved" to saved) as Number).toLong())
    }
    private fun plan(a: Any): Plan { val p = a as JSONObject; return Plan(p.getBoolean("on"), p.getLong("every_s"), p.getString("why")) }
    fun plan() = plan(core.ask("track.plan", "id" to id))
    fun agree(yes: Boolean) = plan(core.ask("track.agree", "id" to id, "yes" to yes))
    fun shift(on: Boolean) = plan(core.ask("track.shift", "id" to id, "on" to on))
    fun phone(allowed: String, open: Boolean) = plan(core.ask("track.phone", "id" to id, "allowed" to allowed, "open" to open))
    /** Null when it was kept, or why it was not. */
    fun read(reading: JSONObject, now: Long): String? = try { core.ask("track.read", "id" to id, "reading" to reading, "now" to now); null } catch (e: NotPossible) { e.why }
    fun next(way: String) = core.ask("track.next", "id" to id, "way" to way) as JSONArray
    fun accepted(numbers: List<Long>) = (core.ask("track.accepted", "id" to id, "seqs" to JSONArray(numbers)) as Number).toInt()
    fun saveNow() = core.ask("track.save_now", "id" to id) as Boolean
    fun save() = core.ask("track.save", "id" to id) as String
    fun close() { core.ask("track.close", "id" to id) }
}
