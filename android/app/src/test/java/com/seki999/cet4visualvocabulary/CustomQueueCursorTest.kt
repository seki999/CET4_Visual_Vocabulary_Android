package com.seki999.cet4visualvocabulary

import org.junit.Assert.*
import org.junit.Test

class CustomQueueCursorTest {
    private fun item(id: String, listId: String, wordId: String, repeat: Int = 1) = QueueEntry(
        id = id,
        listId = listId,
        wordId = wordId,
        wordIndex = 0,
        stepIndex = 0,
        title = wordId,
        subtitle = listId,
        speechText = id,
        lang = "en-US",
        speaker = "1",
        repeatCount = repeat,
        repeatPauseMs = 150,
        pauseAfterMs = 400
    )

    @Test
    fun advancesRepeatsWordLoopsAndMultiListLoops() {
        val entries = listOf(
            item("a1", "list01", "w1", repeat = 2),
            item("a2", "list01", "w1", repeat = 1),
            item("b1", "list02", "w2", repeat = 1)
        )
        val c = CustomQueueCursor()
        c.play(0, entries.size)
        val r1 = c.advance(entries, "word")
        assertTrue(r1.continuePlaying)
        assertEquals(150L, r1.delayMs)
        assertEquals(0, c.index)

        val r2 = c.advance(entries, "word")
        assertTrue(r2.continuePlaying)
        assertEquals(400L, r2.delayMs)
        assertEquals(1, c.index)

        // End of w1 group loops back to a1 in "word" mode
        val r3 = c.advance(entries, "word")
        assertTrue(r3.continuePlaying)
        assertEquals(0, c.index)

        // In "multiList" mode, advances across list01 -> list02 -> wraps to 0
        c.seek(1, entries.size)
        c.advance(entries, "multiList")
        assertEquals(2, c.index)
        val wrap = c.advance(entries, "multiList")
        assertTrue(wrap.continuePlaying)
        assertEquals(0, c.index)

        // In "none" mode, stops at end
        c.seek(2, entries.size)
        val end = c.advance(entries, "none")
        assertFalse(end.continuePlaying)
        assertEquals("stopped", c.status)
    }

    @Test
    fun stepsBetweenDistinctWordGroups() {
        val entries = listOf(
            item("a1", "list01", "w1"),
            item("a2", "list01", "w1"),
            item("b1", "list01", "w2"),
            item("c1", "list02", "w3")
        )
        val c = CustomQueueCursor()
        c.play(1, entries.size)
        assertEquals(2, c.stepGroup(entries, 1, wrap = false))
        c.seek(2, entries.size)
        assertEquals(0, c.stepGroup(entries, -1, wrap = false))
        assertEquals(3, c.stepGroup(entries, 1, wrap = false))
        c.seek(3, entries.size)
        assertEquals(0, c.stepGroup(entries, 1, wrap = true))
    }
}
