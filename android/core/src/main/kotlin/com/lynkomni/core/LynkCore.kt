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

/** "Are you OK?" after a hard knock. The app hands in each reading of the motion sensor, rings while it asks and sends what `tick` names. */
class Knock private constructor(private val core: Core, private val id: Long) {
    companion object {
        fun new(core: Core) = Knock(core, (core.ask("knock.new") as Number).toLong())
        fun open(core: Core, saved: String) = Knock(core, (core.ask("knock.open", "saved" to saved) as Number).toLong())
    }
    fun turn(on: Boolean) { core.ask("knock.turn", "id" to id, "on" to on) }
    /** True when it starts to ask. `pull` is in thousandths of the earth's pull, `t` in milliseconds. */
    fun read(t: Long, pull: Long, speedMms: Long?) = core.ask("knock.read", "id" to id, "reading" to JSONObject().put("t", t).put("pull", pull).put("speed_mms", speedMms ?: JSONObject.NULL)) as Boolean
    fun answer(now: Long, fine: Boolean) = core.ask("knock.answer", "id" to id, "now" to now, "fine" to fine) as Boolean
    fun fineAfterAll(now: Long) = core.ask("knock.fine_after_all", "id" to id, "now" to now) as Boolean
    /** Every second while it asks: what still has to leave the phone, each as [number, "help" or "fine"]. */
    fun tick(now: Long) = core.ask("knock.tick", "id" to id, "now" to now) as JSONArray
    fun sent(ask: String, what: String) = core.ask("knock.sent", "id" to id, "ask" to ask, "what" to what) as JSONArray
    fun save() = core.ask("knock.save", "id" to id) as String
    fun close() { core.ask("knock.close", "id" to id) }
}

/** This phone in LynkMesh. The radios carry `hello`, `offer` and what was taken between two phones; the core decides everything.
 *  Keep `keys()` behind the Android Keystore and `save()` in the encrypted database. */
class MeshPhone private constructor(private val core: Core, private val id: Long) {
    companion object {
        fun new(core: Core, device: String) = MeshPhone(core, (core.ask("device.new", "device" to device) as Number).toLong())
        fun open(core: Core, keys: String, saved: String) = MeshPhone(core, (core.ask("device.open", "keys" to keys, "saved" to saved) as Number).toLong())
    }
    private fun ask(what: String, vararg with: Pair<String, Any?>) = core.ask("device.$what", "id" to id, *with)
    /** What the cloud is told when the owner adds this phone: box_pub and sign_pub. */
    fun publicKeys() = ask("public") as JSONObject
    fun called(now: Long) = ask("called", "now" to now) as String
    fun hello(way: String, now: Long) = ask("hello", "way" to way, "now" to now) as JSONObject
    fun offer(hello: JSONObject, budget: Long, now: Long) = ask("offer", "hello" to hello, "budget" to budget, "now" to now) as JSONObject
    fun take(hello: JSONObject, gift: JSONObject, now: Long) = ask("take", "hello" to hello, "gift" to gift, "now" to now) as JSONObject
    fun gave(took: JSONArray, now: Long) { ask("gave", "took" to took, "now" to now) }
    /** "queued", "sent", "accepted" or "failed"; null for a batch this phone did not make. */
    fun state(batch: String, now: Long) = ask("state", "batch" to batch, "now" to now) as? String
    fun keys() = ask("keys") as String
    fun save() = ask("save") as String
    fun close() { ask("close") }
}

/** Lost things and strange tags. `save()` holds the person's own places: keep it only in the encrypted database. */
class TagEar private constructor(private val core: Core, private val id: Long) {
    companion object {
        fun new(core: Core) = TagEar(core, (core.ask("find.new") as Number).toLong())
        fun open(core: Core, saved: String) = TagEar(core, (core.ask("find.open", "saved" to saved) as Number).toLong())
    }
    fun turn(on: Boolean) { core.ask("find.turn", "id" to id, "on" to on) }
    /** The answer's `warned` names the tag its person must be warned of, or is null. */
    fun heard(number: String, key: String, apart: Boolean, fix: JSONObject?, battery: Int?, now: Long) =
        core.ask("find.heard", "id" to id, "number" to number, "key" to key, "apart" to apart, "fix" to fix, "battery" to battery, "now" to now) as JSONObject
    fun lookedInto() { core.ask("find.looked_into", "id" to id) }
    fun toSend(now: Long) = core.ask("find.to_send", "id" to id, "now" to now) as JSONArray
    fun sent(ids: JSONArray) = (core.ask("find.sent", "id" to id, "ids" to ids) as Number).toInt()
    fun save() = core.ask("find.save", "id" to id) as String
    fun close() { core.ask("find.close", "id" to id) }
}
