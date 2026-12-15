package com.seki999.cet4visualvocabulary

/** Pure speech text sanitizer: removes IPA transcriptions, bracketed annotations, and custom excludes. */
object SpeechTextFilter {
    private val ipaPattern = Regex("""(?:\b(?:UK|US)\s*)?/([a-zA-Z\u00c0-\u02ffˈˌ.()\s]+)/""")
    private val ipaCharPattern = Regex("""[\u0250-\u02ffˈˌ]""")
    private val bracketPattern = Regex("""\([^()]*\)|（[^（）]*）|\[[^\[\]]*\]|【[^【】]*】|\{[^{}]*\}""")
    private val symbolPattern = Regex("""[^\p{L}\p{N}\s.,!?，。！？、；;:'’\-]""")
    private val multiSpacePattern = Regex("""\s+""")

    fun filter(
        raw: String,
        filterIpa: Boolean = true,
        filterBrackets: Boolean = true,
        filterSymbols: Boolean = false,
        excludes: List<String> = emptyList()
    ): String {
        var text = raw
        if (filterIpa) {
            text = ipaPattern.replace(text) { match ->
                val whole = match.value
                val body = match.groupValues[1]
                if (ipaCharPattern.containsMatchIn(body) || whole.startsWith("UK ") || whole.startsWith("US ")) {
                    " "
                } else {
                    whole
                }
            }
        }
        if (filterBrackets) {
            var prev: String
            var guard = 0
            do {
                prev = text
                text = bracketPattern.replace(text, " ")
                guard++
            } while (text != prev && guard < 4)
        }
        if (filterSymbols) {
            text = symbolPattern.replace(text, " ")
        }
        for (term in excludes) {
            val trimmed = term.trim()
            if (trimmed.isNotEmpty()) {
                text = text.replace(Regex(Regex.escape(trimmed), RegexOption.IGNORE_CASE), " ")
            }
        }
        return multiSpacePattern.replace(text, " ")
            .replace(Regex("""\s+([，。！？；：、,.!?;:])"""), "$1")
            .trim()
    }
}
