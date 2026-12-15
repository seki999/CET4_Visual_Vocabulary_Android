package com.seki999.cet4visualvocabulary

import android.content.Context
import com.getcapacitor.JSObject
import org.json.JSONArray
import java.io.File

/** Only touched on Android's main thread. Subscribers never own playback. */
object PlaybackHub {
    const val PREFS = "cet4_playback"
    @Volatile var service: PlaybackService? = null
    val observers = linkedSetOf<(JSObject) -> Unit>()
    private var revision = System.currentTimeMillis()
    @Volatile var cachedQueue: List<QueueEntry> = emptyList()

    fun snapshot(context: Context): JSObject {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("state", null)
        return if (raw != null) {
            JSObject(raw)
        } else {
            JSObject()
                .put("mode", "vocabulary")
                .put("sessionKey", "reader")
                .put("status", "stopped")
                .put("index", 0)
                .put("listId", "")
                .put("wordId", "")
                .put("itemId", "")
                .put("wordIndex", 0)
                .put("stepIndex", 0)
                .put("charIndex", -1)
                .put("revision", 0)
                .put("error", "")
        }
    }

    fun emit(context: Context, state: JSObject, persist: Boolean = true) {
        revision = maxOf(revision + 1, System.currentTimeMillis())
        state.put("revision", revision)
        if (persist) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString("state", state.toString())
                .apply()
        }
        observers.toList().forEach { it(state) }
    }

    fun saveQueue(context: Context, array: JSONArray): List<QueueEntry> {
        val entries = parseQueue(array)
        cachedQueue = entries
        try {
            File(context.filesDir, "native_queue.json").writeText(array.toString())
        } catch (_: Exception) {
            // Keep in-memory cache if disk write fails.
        }
        return entries
    }

    fun loadQueue(context: Context): List<QueueEntry> {
        if (cachedQueue.isNotEmpty()) return cachedQueue
        return try {
            val file = File(context.filesDir, "native_queue.json")
            if (!file.exists()) return emptyList()
            val entries = parseQueue(JSONArray(file.readText()))
            cachedQueue = entries
            entries
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun parseQueue(array: JSONArray): List<QueueEntry> {
        val list = ArrayList<QueueEntry>(array.length())
        for (i in 0 until array.length()) {
            val obj = array.optJSONObject(i) ?: continue
            list.add(
                QueueEntry(
                    id = obj.optString("id", "item-$i"),
                    listId = obj.optString("listId", ""),
                    wordId = obj.optString("wordId", ""),
                    wordIndex = obj.optInt("wordIndex", 0),
                    stepIndex = obj.optInt("stepIndex", 0),
                    title = obj.optString("title", "CET-4"),
                    subtitle = obj.optString("subtitle", ""),
                    speechText = obj.optString("speechText", ""),
                    lang = obj.optString("lang", "en-US"),
                    speaker = obj.optString("speaker", "1"),
                    repeatCount = obj.optInt("repeatCount", 1).coerceIn(1, 20),
                    repeatPauseMs = obj.optLong("repeatPauseMs", 300L).coerceIn(0L, 60000L),
                    pauseAfterMs = obj.optLong("pauseAfterMs", 300L).coerceIn(0L, 60000L),
                    speak = obj.optBoolean("speak", true),
                    fallbackMs = obj.optLong("fallbackMs", 1600L).coerceIn(200L, 30000L)
                )
            )
        }
        return list
    }
}
