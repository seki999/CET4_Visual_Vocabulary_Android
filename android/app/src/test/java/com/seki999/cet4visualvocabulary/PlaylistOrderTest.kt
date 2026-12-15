package com.seki999.cet4visualvocabulary

import org.junit.Assert.*
import org.junit.Test

class PlaylistOrderTest {
    @Test
    fun resolvesManifestOrderAndIgnoresDeletedOrDuplicateSelections() {
        assertEquals(
            listOf("list02", "list08"),
            PlaylistOrder.resolve(
                listOf("list01", "list02", "list08"),
                listOf("list08", "deleted", "list02", "list02")
            )
        )
    }

    @Test
    fun wrapsBothDirectionsAndHandlesRemovedCurrentList() {
        val ids = listOf("list01", "list02", "list03")
        assertEquals("list02", PlaylistOrder.next(ids, "list01"))
        assertEquals("list01", PlaylistOrder.next(ids, "list03"))
        assertEquals("list03", PlaylistOrder.next(ids, "list01", -1))
        assertEquals("list01", PlaylistOrder.next(ids, "removed"))
    }
}
