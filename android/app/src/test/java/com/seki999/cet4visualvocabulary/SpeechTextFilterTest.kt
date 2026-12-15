package com.seki999.cet4visualvocabulary

import org.junit.Assert.*
import org.junit.Test

class SpeechTextFilterTest {
    @Test
    fun stripsBracketedContentAndIpaWithoutDamagingRegularWords() {
        assertEquals(
            "放弃；抛弃",
            SpeechTextFilter.filter("放弃（某事）；抛弃(旧习惯)[高频]【考纲】", filterIpa = true, filterBrackets = true)
        )
        assertEquals(
            "abandon",
            SpeechTextFilter.filter("abandon UK /əˈbændən/ US /əˈbændən/", filterIpa = true, filterBrackets = true)
        )
        assertEquals(
            "input/output",
            SpeechTextFilter.filter("input/output", filterIpa = true, filterBrackets = true)
        )
    }

    @Test
    fun preservesBracketsWhenFilterDisabledAndAppliesExcludes() {
        assertEquals(
            "abandon (verb)",
            SpeechTextFilter.filter("abandon (verb)", filterIpa = true, filterBrackets = false)
        )
        assertEquals(
            "hello world",
            SpeechTextFilter.filter("hello CET4 world", filterIpa = true, filterBrackets = true, excludes = listOf("cet4"))
        )
    }
}
