package com.seki999.cet4visualvocabulary

data class QueueEntry(
    val id: String,
    val listId: String,
    val wordId: String,
    val wordIndex: Int,
    val stepIndex: Int,
    val title: String,
    val subtitle: String,
    val speechText: String,
    val lang: String,
    val speaker: String,
    val repeatCount: Int,
    val repeatPauseMs: Long,
    val pauseAfterMs: Long,
    val speak: Boolean = true,
    val fallbackMs: Long = 1600L
)

data class QueueAdvanceResult(
    val continuePlaying: Boolean,
    val delayMs: Long
)

/** Pure queue cursor for structured learning modules (roots, dialogue, scenarios, listening, 3D visual). */
class CustomQueueCursor {
    var index = 0
    var repetition = 0
    var generation = 0L
        private set
    var status = "stopped"
        private set

    fun play(start: Int, size: Int) {
        invalidate()
        index = if (size > 0) start.coerceIn(0, size - 1) else 0
        repetition = 0
        status = if (size > 0) "playing" else "stopped"
    }

    fun seek(start: Int, size: Int) {
        invalidate()
        index = if (size > 0) start.coerceIn(0, size - 1) else 0
        repetition = 0
    }

    fun invalidate() {
        generation++
    }

    fun pause() {
        if (status == "playing") {
            invalidate()
            status = "paused"
        }
    }

    fun resume() {
        if (status == "paused") {
            invalidate()
            status = "playing"
        }
    }

    fun stop() {
        invalidate()
        status = "stopped"
        repetition = 0
    }

    fun accepts(token: Long) = status == "playing" && generation == token

    fun advance(entries: List<QueueEntry>, loopMode: String): QueueAdvanceResult {
        if (status != "playing" || entries.isEmpty()) {
            return QueueAdvanceResult(false, 0L)
        }
        val current = entries.getOrNull(index) ?: run {
            stop()
            return QueueAdvanceResult(false, 0L)
        }
        val repeats = current.repeatCount.coerceIn(1, 20)
        repetition++
        if (repetition < repeats) {
            return QueueAdvanceResult(true, current.repeatPauseMs.coerceIn(0L, 60000L))
        }
        repetition = 0
        val delay = current.pauseAfterMs.coerceIn(0L, 60000L)
        val groupKey = groupKey(current)
        val next = entries.getOrNull(index + 1)
        if (loopMode == "word" && (next == null || groupKey(next) != groupKey)) {
            val firstInGroup = entries.indexOfFirst { groupKey(it) == groupKey }
            index = if (firstInGroup >= 0) firstInGroup else index
            return QueueAdvanceResult(true, delay)
        }
        index++
        if (index >= entries.size) {
            if (loopMode == "list" || loopMode == "multiList") {
                index = 0
                return QueueAdvanceResult(true, delay)
            } else {
                index = (entries.size - 1).coerceAtLeast(0)
                stop()
                return QueueAdvanceResult(false, 0L)
            }
        }
        return QueueAdvanceResult(true, delay)
    }

    /** Jumps to the start of the previous (-1) or next (+1) word/group boundary. */
    fun stepGroup(entries: List<QueueEntry>, direction: Int, wrap: Boolean): Int {
        if (entries.isEmpty()) return 0
        val starts = mutableListOf<Int>()
        for (i in entries.indices) {
            if (i == 0 || groupKey(entries[i]) != groupKey(entries[i - 1])) {
                starts.add(i)
            }
        }
        val currentGroup = starts.indexOfLast { it <= index }.coerceAtLeast(0)
        val targetGroup = if (wrap) {
            Math.floorMod(currentGroup + direction, starts.size)
        } else {
            (currentGroup + direction).coerceIn(0, starts.size - 1)
        }
        return starts[targetGroup]
    }

    private fun groupKey(entry: QueueEntry): String {
        return if (entry.wordId.isNotEmpty()) "${entry.listId}:${entry.wordId}"
        else "${entry.listId}:${entry.id}"
    }
}
