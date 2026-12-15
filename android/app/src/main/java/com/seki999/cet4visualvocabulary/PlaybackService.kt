package com.seki999.cet4visualvocabulary

import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.media.*
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.*
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** The sole playback owner across Vocabulary Reader and all 6-dimension & 3D learning modules. */
class PlaybackService : Service() {
    val cursor = QueueCursor()
    val queueCursor = CustomQueueCursor()

    private val handler = Handler(Looper.getMainLooper())
    private lateinit var tts: TextToSpeech
    private lateinit var audio: AudioManager
    private lateinit var session: MediaSession
    private lateinit var wakeLock: PowerManager.WakeLock
    private lateinit var focusRequest: AudioFocusRequest

    private var ready = false
    private var destroyed = false
    private var foreground = false
    private var focusHeld = false
    private var resumeOnFocus = false

    private var mode = "vocabulary" // "vocabulary" | "queue"
    private var sessionKey = "reader"

    // Vocabulary mode state
    private var listId = ""
    private var items = JSONArray()
    private var settings = JSONObject()
    private var pendingSettings: JSONObject? = null

    // Structured queue mode state (listening, roots, roots-visual, dialogue, scenarios, speaking, toeic)
    private var queueEntries: List<QueueEntry> = emptyList()
    private var queueLoopMode = "none"
    private var queueSettings = JSONObject()
    private var pendingQueueSettings: JSONObject? = null

    private var error = ""
    private var delayPending = false
    private var delayMs = 0L
    private var utteranceId = ""
    private var serial = 0L
    private var currentCharIndex = -1

    private val manifestEntries: List<JSONObject> by lazy {
        val manifest = JSONObject(
            assets.open("public/data/manifest.json").bufferedReader().use { it.readText() }
        ).getJSONArray("lists")
        (0 until manifest.length()).map { manifest.getJSONObject(it) }
    }

    private val allowed = setOf(
        "word",
        "meaning",
        "collocation.en",
        "collocation.zh",
        "example.en",
        "example.zh"
    )

    private val prefs get() = getSharedPreferences(PlaybackHub.PREFS, MODE_PRIVATE)

    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                pause(true)
            }
        }
    }

    fun isPlaying(): Boolean = currentStatus() == "playing"

    fun currentStatus(): String = if (mode == "queue") queueCursor.status else cursor.status

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        PlaybackHub.service = this
        settings = JSONObject(prefs.getString("settings", "{}") ?: "{}")
        audio = getSystemService(AudioManager::class.java)
        wakeLock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:tts")
        wakeLock.setReferenceCounted(false)

        val attributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()

        focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attributes)
            .setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener({ change ->
                when (change) {
                    AudioManager.AUDIOFOCUS_GAIN -> {
                        if (resumeOnFocus && currentStatus() == "paused") {
                            resumeOnFocus = false
                            resume()
                        }
                    }
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                        resumeOnFocus = isPlaying()
                        pause(false)
                    }
                    AudioManager.AUDIOFOCUS_LOSS -> {
                        resumeOnFocus = false
                        pause(true)
                    }
                }
            }, handler)
            .build()

        session = MediaSession(this, "CET4VocabularyTTS").apply {
            setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS or MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS)
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { resume() }
                override fun onPause() { pause(true) }
                override fun onStop() { finishPlayback() }
                override fun onSkipToNext() { handleSkip(1) }
                override fun onSkipToPrevious() { handleSkip(-1) }
            }, handler)
            isActive = true
        }

        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("cet4_reading", "CET-4 词汇朗读", NotificationManager.IMPORTANCE_LOW)
        )

        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(
                noisy,
                IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                RECEIVER_NOT_EXPORTED
            )
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
        }

        tts = TextToSpeech(this) { result ->
            handler.post {
                if (destroyed) return@post
                if (result != TextToSpeech.SUCCESS) {
                    fail("Android TTS 初始化失败，请检查系统文字转语音引擎")
                    return@post
                }
                ready = true
                tts.setAudioAttributes(attributes)
                tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onRangeStart(id: String?, start: Int, end: Int, frame: Int) {
                        handler.post {
                            if (id != null && id == utteranceId && isPlaying()) {
                                currentCharIndex = start
                                emitCurrentState(persist = false)
                            }
                        }
                    }
                    override fun onDone(id: String?) {
                        handler.post { complete(id) }
                    }
                    @Deprecated("TTS legacy callback")
                    override fun onError(id: String?) {
                        handler.post {
                            if (id == utteranceId) fail("TTS 朗读失败，请检查离线语言包")
                        }
                    }
                    override fun onError(id: String?, code: Int) {
                        handler.post {
                            if (id == utteranceId) fail("TTS 朗读失败（$code），请检查离线语言包")
                        }
                    }
                })
                if (isPlaying()) speakCurrent()
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            val action = intent?.action ?: return START_NOT_STICKY
            if (action == "play" || action == "playQueue" || action == "resume") {
                promote()
            }
            when (action) {
                "play" -> {
                    intent.getStringExtra("settings")?.let { configure(JSONObject(it)) }
                    invalidateSpeech()
                    queueCursor.stop()
                    mode = "vocabulary"
                    sessionKey = "reader"
                    settings = pendingSettings ?: settings
                    pendingSettings = null

                    val requested = intent.getStringExtra("listId") ?: ""
                    val playlist = selectedLists()
                    val startList = if (playlist.isNotEmpty() && requested !in playlist) {
                        playlist.first()
                    } else {
                        requested
                    }
                    loadList(startList)
                    val startIdx = if (startList == requested) intent.getIntExtra("index", 0) else 0
                    cursor.play(startIdx.coerceIn(0, items.length() - 1))
                    error = ""
                    currentCharIndex = -1
                    if (!hasContent()) {
                        require(playlist.isNotEmpty()) { "所选字段没有可朗读内容" }
                        movePlaylist(playlist)
                    }
                    if (!requestFocus()) return START_NOT_STICKY
                    holdWake()
                    publish()
                    if (ready) speakCurrent()
                    else handler.postDelayed({ if (!ready && !destroyed) fail("TTS 引擎初始化超时") }, 15000)
                }

                "playQueue" -> {
                    invalidateSpeech()
                    cursor.stop()
                    mode = "queue"
                    sessionKey = intent.getStringExtra("sessionKey") ?: "learning"
                    queueLoopMode = intent.getStringExtra("loopMode") ?: "none"
                    intent.getStringExtra("settings")?.let {
                        queueSettings = JSONObject(it)
                        pendingQueueSettings = null
                    }
                    queueEntries = PlaybackHub.loadQueue(this)
                    require(queueEntries.isNotEmpty()) { "当前学习模块没有可朗读内容" }
                    val startIdx = intent.getIntExtra("index", 0).coerceIn(0, queueEntries.size - 1)
                    queueCursor.play(startIdx, queueEntries.size)
                    error = ""
                    currentCharIndex = -1
                    if (!requestFocus()) return START_NOT_STICKY
                    holdWake()
                    publish()
                    if (ready) speakCurrent()
                    else handler.postDelayed({ if (!ready && !destroyed) fail("TTS 引擎初始化超时") }, 15000)
                }

                "resume" -> {
                    intent.getStringExtra("settings")?.let {
                        if (mode == "queue") configureQueue(JSONObject(it)) else configure(JSONObject(it))
                    }
                    if (mode == "vocabulary" && items.length() == 0) {
                        val saved = PlaybackHub.snapshot(this)
                        val savedMode = saved.optString("mode", "vocabulary")
                        if (savedMode == "queue") {
                            mode = "queue"
                            sessionKey = saved.optString("sessionKey", "learning")
                            queueEntries = PlaybackHub.loadQueue(this)
                            if (queueEntries.isNotEmpty()) {
                                queueCursor.play(saved.optInt("index", 0), queueEntries.size)
                                queueCursor.pause()
                            }
                        } else {
                            val savedList = saved.optString("listId")
                            if (savedList.isNotEmpty()) {
                                loadList(savedList)
                                val stable = (0 until items.length()).firstOrNull {
                                    items.getJSONObject(it).optString("id") == saved.optString("wordId")
                                }
                                cursor.play(stable ?: saved.optInt("index").coerceIn(0, items.length() - 1))
                                cursor.pause()
                            }
                        }
                    }
                    resume()
                }

                "pause" -> pause(true)
                "stop" -> finishPlayback()

                "select" -> {
                    invalidateSpeech()
                    mode = "vocabulary"
                    sessionKey = "reader"
                    queueCursor.stop()
                    val targetList = intent.getStringExtra("listId") ?: listId
                    if (targetList.isNotEmpty()) {
                        loadList(targetList)
                        cursor.seek(intent.getIntExtra("index", 0).coerceIn(0, items.length() - 1))
                    }
                    error = ""
                    finishPlayback()
                }

                "seek" -> {
                    if (mode == "queue") seekQueue(intent.getIntExtra("index", queueCursor.index))
                    else seekVocabulary(intent.getIntExtra("index", cursor.index))
                }

                "seekQueue" -> {
                    if (mode == "queue") seekQueue(intent.getIntExtra("index", queueCursor.index))
                }

                "next" -> handleSkip(1)
                "previous" -> handleSkip(-1)
                "nextGroup" -> if (mode == "queue") stepQueueGroup(1) else seekVocabulary(cursor.index + 1)
                "previousGroup" -> if (mode == "queue") stepQueueGroup(-1) else seekVocabulary(cursor.index - 1)
            }
        } catch (e: Exception) {
            fail("无法启动朗读：${e.message}")
        }
        return START_NOT_STICKY
    }

    private fun handleSkip(direction: Int) {
        if (mode == "queue") stepQueueGroup(direction)
        else seekVocabulary(cursor.index + direction)
    }

    fun configure(value: JSONObject?) {
        if (value == null) return
        pendingSettings = JSONObject(value.toString())
        if (mode != "vocabulary" || cursor.status != "playing") {
            settings = pendingSettings!!
            pendingSettings = null
        }
    }

    fun configureQueue(value: JSONObject?, loopMode: String? = null) {
        if (loopMode != null) queueLoopMode = loopMode
        if (value == null) return
        pendingQueueSettings = JSONObject(value.toString())
        if (mode != "queue" || queueCursor.status != "playing") {
            queueSettings = pendingQueueSettings!!
            pendingQueueSettings = null
        }
    }

    private fun loadList(id: String) {
        val entry = manifestEntries.firstOrNull { it.getString("id") == id }
            ?: throw IllegalArgumentException("找不到 List：$id")
        val path = entry.getString("file")
        require(path.startsWith("data/") && !path.contains(".."))
        val data = JSONObject(assets.open("public/$path").bufferedReader().use { it.readText() })
        items = data.getJSONArray("items")
        require(items.length() > 0) { "List 没有词汇" }
        listId = id
    }

    private fun selectedLists(value: JSONObject = settings): List<String> {
        if (!value.optBoolean("multiListLoop") || value.optBoolean("currentOnly")) return emptyList()
        val raw = value.optJSONArray("loopListIds") ?: JSONArray()
        val selected = PlaylistOrder.resolve(
            manifestEntries.map { it.getString("id") },
            (0 until raw.length()).map { raw.optString(it) }
        )
        require(selected.isNotEmpty()) { "请至少选择一个有效的 List 进行循环播放" }
        return selected
    }

    private fun movePlaylist(ids: List<String>, direction: Int = 1) {
        var candidate = listId
        repeat(ids.size) {
            candidate = PlaylistOrder.next(ids, candidate, direction)
            loadList(candidate)
            if (hasContent()) {
                cursor.seek(if (direction < 0) items.length() - 1 else 0)
                return
            }
        }
        throw IllegalArgumentException("选中的 List 没有可朗读内容，请调整朗读字段")
    }

    private fun order(): List<String> {
        val a = settings.optJSONArray("order") ?: JSONArray()
            .put("word").put("meaning")
            .put("collocation.en").put("collocation.zh")
            .put("example.en").put("example.zh")
        return (0 until a.length()).map { a.optString(it) }.filter { it in allowed }.distinct()
    }

    private fun intSetting(source: JSONObject, key: String, default: Int, max: Int) =
        source.optInt(key, default).coerceIn(if (key.endsWith("Repeat") || key == "repeat") 1 else 0, max)

    private fun number(source: JSONObject, key: String, default: Double, min: Double, max: Double) =
        source.optDouble(key, default).let { if (it.isFinite()) it.coerceIn(min, max) else default }.toFloat()

    private fun rawFieldText(word: JSONObject, field: String): String {
        val parts = field.split('.')
        return if (parts.size == 1) word.optString(field)
        else word.optJSONObject(parts[0])?.optString(parts[1]) ?: ""
    }

    private fun filteredFieldText(word: JSONObject, field: String): String {
        val raw = rawFieldText(word, field)
        if (raw.isBlank()) return ""
        return SpeechTextFilter.filter(
            raw = raw,
            filterIpa = settings.optBoolean("filterIpa", true),
            filterBrackets = settings.optBoolean("filterBrackets", true)
        )
    }

    private fun hasContent(): Boolean =
        (0 until items.length()).any { n -> order().any { filteredFieldText(items.getJSONObject(n), it).isNotBlank() } }

    private fun speakCurrent() {
        try {
            if (mode == "queue") speakQueueNext() else speakVocabularyNext()
        } catch (e: Exception) {
            fail("TTS 引擎错误：${e.message}")
        }
    }

    private fun selectOfflineVoice(chinese: Boolean, accent: String, preferredVoice: String): Boolean {
        val locale = if (chinese) Locale.SIMPLIFIED_CHINESE else Locale.forLanguageTag(accent)
        val available = tts.voices.orEmpty().toList()
        val voiceId = OfflineVoicePolicy.select(
            available.map {
                OfflineVoice(
                    id = it.name,
                    language = it.locale.language,
                    country = it.locale.country,
                    network = it.isNetworkConnectionRequired,
                    installed = !it.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
                )
            },
            locale.language,
            locale.country,
            preferredVoice
        )
        val voice = available.firstOrNull { it.name == voiceId }
        if (voice == null || tts.setLanguage(voice.locale) < TextToSpeech.LANG_AVAILABLE || tts.setVoice(voice) == TextToSpeech.ERROR) {
            fail("缺少${if (chinese) "中文" else "英语"}离线 TTS 语言包，请到系统文字转语音设置安装离线语音包")
            return false
        }
        return true
    }

    private fun speakVocabularyNext() {
        if (!ready || destroyed || cursor.status != "playing") return
        pendingSettings?.let {
            settings = it
            pendingSettings = null
            if (!hasContent()) {
                fail("所选字段没有可朗读内容")
                return
            }
        }
        selectedLists()
        val fields = order()
        if (fields.isEmpty()) {
            fail("请至少选择一个朗读字段")
            return
        }
        if (cursor.field >= fields.size) {
            cursor.field = 0
            cursor.fieldCycle = 0
        }
        val word = items.optJSONObject(cursor.index) ?: run { finishPlayback(); return }
        if (settings.optBoolean("currentOnly") && fields.none { filteredFieldText(word, it).isNotBlank() }) {
            fail("当前单词的所选字段为空，无法循环朗读")
            return
        }
        val field = fields[cursor.field]
        val content = filteredFieldText(word, field)
        if (content.isBlank()) {
            scheduleVocab(0) { advanceVocabulary() }
            return
        }
        val chinese = field == "meaning" || field.endsWith(".zh")
        val accent = settings.optString("accent", "en-US")
        val selectedVoice = settings.optString(if (chinese) "zhVoice" else "enVoice")
        if (!selectOfflineVoice(chinese, accent, selectedVoice)) return

        tts.setSpeechRate(number(settings, if (chinese) "zhRate" else "enRate", if (chinese) 1.2 else 0.8, 0.1, 3.0))
        tts.setPitch(number(settings, "pitch", 1.0, 0.5, 2.0))

        val token = cursor.generation
        utteranceId = "v:$token:${++serial}"
        currentCharIndex = -1
        holdWake()
        publish()

        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, number(settings, "volume", 1.0, 0.0, 1.0))
        }
        if (content.length > TextToSpeech.getMaxSpeechInputLength()) {
            fail("字段超过系统 TTS 长度限制，请拆分资源内容")
            return
        }
        if (tts.speak(content, TextToSpeech.QUEUE_FLUSH, params, utteranceId) == TextToSpeech.ERROR) {
            fail("TTS 无法开始朗读")
            return
        }
        val expected = utteranceId
        handler.postDelayed({
            if (mode == "vocabulary" && cursor.accepts(token) && utteranceId == expected) {
                fail("TTS 超时，已停止以释放播放资源")
            }
        }, 240000)
    }

    private fun speakQueueNext() {
        if (!ready || destroyed || queueCursor.status != "playing") return
        pendingQueueSettings?.let {
            queueSettings = it
            pendingQueueSettings = null
        }
        val entry = queueEntries.getOrNull(queueCursor.index) ?: run { finishPlayback(); return }
        val token = queueCursor.generation
        currentCharIndex = -1
        holdWake()
        publish()

        val content = entry.speechText.trim()
        if (!entry.speak || content.isBlank()) {
            val speed = number(queueSettings, "speed", 1.0, 0.25, 3.0)
            val waitMs = (entry.fallbackMs / speed).toLong().coerceIn(250L, 20000L)
            scheduleQueue(waitMs) { advanceQueue() }
            return
        }

        val chinese = entry.lang.startsWith("zh", ignoreCase = true)
        val accent = queueSettings.optString("accent", entry.lang.ifBlank { "en-US" })
        val speakerCfg = queueSettings.optJSONObject("speakers")?.optJSONObject(entry.speaker)
        val preferredVoice = speakerCfg?.optString("voice").orEmpty()
            .ifBlank { settings.optString(if (chinese) "zhVoice" else "enVoice") }

        if (!selectOfflineVoice(chinese, accent, preferredVoice)) return

        val baseRate = speakerCfg?.optDouble("rate", if (chinese) 1.2 else 0.8)
            ?.let { if (it.isFinite()) it else if (chinese) 1.2 else 0.8 }
            ?: number(settings, if (chinese) "zhRate" else "enRate", if (chinese) 1.2 else 0.8, 0.1, 3.0).toDouble()
        val speedMul = number(queueSettings, "speed", 1.0, 0.25, 3.0).toDouble()
        val effectiveRate = (baseRate * speedMul).coerceIn(0.2, 3.0).toFloat()
        val volume = speakerCfg?.optDouble("volume", 1.0)
            ?.let { if (it.isFinite()) it.coerceIn(0.0, 1.0) else 1.0 }?.toFloat()
            ?: number(settings, "volume", 1.0, 0.0, 1.0)
        val pitch = number(queueSettings, "pitch", number(settings, "pitch", 1.0, 0.5, 2.0).toDouble(), 0.5, 2.0)

        tts.setSpeechRate(effectiveRate)
        tts.setPitch(pitch)

        utteranceId = "q:$token:${++serial}"
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume)
        }
        val speakable = if (content.length > TextToSpeech.getMaxSpeechInputLength()) {
            content.take(TextToSpeech.getMaxSpeechInputLength() - 1)
        } else {
            content
        }
        if (tts.speak(speakable, TextToSpeech.QUEUE_FLUSH, params, utteranceId) == TextToSpeech.ERROR) {
            fail("TTS 无法开始朗读")
            return
        }
        val expected = utteranceId
        handler.postDelayed({
            if (mode == "queue" && queueCursor.accepts(token) && utteranceId == expected) {
                fail("TTS 超时，已停止以释放播放资源")
            }
        }, 240000)
    }

    private fun complete(id: String?) {
        if (id == null || id != utteranceId) return
        val parts = id.split(':')
        if (parts.size < 3) return
        val kind = parts[0]
        val token = parts[1].toLongOrNull() ?: return
        utteranceId = ""
        handler.removeCallbacksAndMessages(null)
        if (kind == "v" && mode == "vocabulary" && cursor.accepts(token)) {
            advanceVocabulary()
        } else if (kind == "q" && mode == "queue" && queueCursor.accepts(token)) {
            currentCharIndex = Int.MAX_VALUE
            emitCurrentState(persist = false)
            advanceQueue()
        }
    }

    private fun advanceVocabulary() {
        try {
            val loopSettings = pendingSettings ?: settings
            val playlist = selectedLists(loopSettings)
            val boundary = cursor.advance(
                size = items.length(),
                fields = order().size,
                fieldRepeat = intSetting(settings, "fieldRepeat", 1, 20),
                repeat = intSetting(settings, "repeat", 1, 20),
                currentOnly = loopSettings.optBoolean("currentOnly"),
                loop = loopSettings.optBoolean("loop"),
                continueToNextList = playlist.isNotEmpty()
            )
            if (cursor.status == "stopped") {
                finishPlayback()
                return
            }
            if (cursor.listEnded && playlist.isNotEmpty()) {
                movePlaylist(playlist)
            }
            publish()
            val delay = intSetting(
                settings,
                if (boundary) "itemGap" else "gap",
                if (boundary) 500 else 300,
                60000
            ).toLong()
            scheduleVocab(delay) { speakCurrent() }
        } catch (e: Exception) {
            fail("无法继续朗读：${e.message}")
        }
    }

    private fun advanceQueue() {
        try {
            val result = queueCursor.advance(queueEntries, queueLoopMode)
            if (!result.continuePlaying || queueCursor.status == "stopped") {
                finishPlayback()
                return
            }
            currentCharIndex = -1
            publish()
            val speed = number(queueSettings, "speed", 1.0, 0.25, 3.0)
            val delay = (result.delayMs / speed).toLong().coerceIn(0L, 60000L)
            scheduleQueue(delay) { speakCurrent() }
        } catch (e: Exception) {
            fail("无法继续朗读：${e.message}")
        }
    }

    private fun scheduleVocab(ms: Long, block: () -> Unit) {
        val token = cursor.generation
        delayPending = true
        delayMs = ms
        handler.postDelayed({
            if (mode == "vocabulary" && cursor.accepts(token) && !destroyed) {
                delayPending = false
                block()
            }
        }, ms)
    }

    private fun scheduleQueue(ms: Long, block: () -> Unit) {
        val token = queueCursor.generation
        delayPending = true
        delayMs = ms
        handler.postDelayed({
            if (mode == "queue" && queueCursor.accepts(token) && !destroyed) {
                delayPending = false
                block()
            }
        }, ms)
    }

    private fun invalidateSpeech() {
        cursor.invalidate()
        queueCursor.invalidate()
        utteranceId = ""
        handler.removeCallbacksAndMessages(null)
        if (ready) tts.stop()
    }

    private fun seekVocabulary(n: Int) {
        if (items.length() == 0) return
        try {
            invalidateSpeech()
            delayPending = false
            val playlist = selectedLists(pendingSettings ?: settings)
            if ((n < 0 || n >= items.length()) && playlist.isNotEmpty()) {
                movePlaylist(playlist, if (n < 0) -1 else 1)
            } else {
                cursor.seek(n.coerceIn(0, items.length() - 1))
            }
            error = ""
            currentCharIndex = -1
            publish()
            if (cursor.status == "playing") speakCurrent()
        } catch (e: Exception) {
            fail("无法切换词汇：${e.message}")
        }
    }

    private fun seekQueue(n: Int) {
        if (queueEntries.isEmpty()) return
        invalidateSpeech()
        delayPending = false
        queueCursor.seek(n, queueEntries.size)
        error = ""
        currentCharIndex = -1
        publish()
        if (queueCursor.status == "playing") speakCurrent()
    }

    private fun stepQueueGroup(direction: Int) {
        if (queueEntries.isEmpty()) return
        val wrap = queueLoopMode == "list" || queueLoopMode == "multiList"
        val target = queueCursor.stepGroup(queueEntries, direction, wrap)
        seekQueue(target)
    }

    private fun pause(abandon: Boolean) {
        if (!isPlaying()) {
            if (abandon) {
                resumeOnFocus = false
                abandonFocus()
            }
            return
        }
        if (mode == "queue") queueCursor.pause() else cursor.pause()
        invalidateSpeech()
        releaseWake()
        if (abandon) {
            resumeOnFocus = false
            abandonFocus()
        }
        publish()
        if (foreground) {
            stopForeground(STOP_FOREGROUND_DETACH)
            foreground = false
        }
        getSystemService(NotificationManager::class.java).notify(1, notification())
    }

    private fun resume() {
        if (currentStatus() != "paused") return
        try {
            promote()
            if (!requestFocus()) return
        } catch (e: Exception) {
            fail("系统不允许恢复后台服务，请回到 App 点击播放：${e.message}")
            return
        }
        if (mode == "queue") queueCursor.resume() else cursor.resume()
        error = ""
        holdWake()
        publish()
        if (ready) {
            if (delayPending) {
                if (mode == "queue") scheduleQueue(delayMs) { speakCurrent() }
                else scheduleVocab(delayMs) { speakCurrent() }
            } else {
                speakCurrent()
            }
        } else {
            handler.postDelayed({ if (!ready && !destroyed) fail("TTS 引擎初始化超时") }, 15000)
        }
    }

    private fun requestFocus(): Boolean {
        if (focusHeld) return true
        focusHeld = audio.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        if (!focusHeld) fail("无法获得音频焦点，请在其他音频或通话结束后重试")
        return focusHeld
    }

    private fun abandonFocus() {
        if (focusHeld) audio.abandonAudioFocusRequest(focusRequest)
        focusHeld = false
    }

    private fun holdWake() {
        if (wakeLock.isHeld) wakeLock.release()
        wakeLock.acquire(10 * 60 * 1000L)
    }

    private fun releaseWake() {
        if (wakeLock.isHeld) wakeLock.release()
    }

    internal fun holdsWakeLock() = wakeLock.isHeld

    private fun fail(message: String) {
        error = message
        finishPlayback()
    }

    private fun finishPlayback() {
        cursor.stop()
        queueCursor.stop()
        invalidateSpeech()
        delayPending = false
        resumeOnFocus = false
        currentCharIndex = -1
        releaseWake()
        abandonFocus()
        publish()
        session.isActive = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        foreground = false
        getSystemService(NotificationManager::class.java).cancel(1)
        stopSelf()
    }

    private fun buildStateObject(): JSObject {
        return if (mode == "queue") {
            val entry = queueEntries.getOrNull(queueCursor.index)
            JSObject()
                .put("mode", "queue")
                .put("sessionKey", sessionKey)
                .put("status", queueCursor.status)
                .put("listId", entry?.listId ?: "")
                .put("index", queueCursor.index)
                .put("wordId", entry?.wordId ?: "")
                .put("itemId", entry?.id ?: "")
                .put("wordIndex", entry?.wordIndex ?: 0)
                .put("stepIndex", entry?.stepIndex ?: 0)
                .put("charIndex", currentCharIndex)
                .put("error", error)
        } else {
            val word = items.optJSONObject(cursor.index)
            JSObject()
                .put("mode", "vocabulary")
                .put("sessionKey", "reader")
                .put("status", cursor.status)
                .put("listId", listId)
                .put("index", cursor.index)
                .put("wordId", word?.optString("id") ?: "")
                .put("itemId", "")
                .put("wordIndex", cursor.index)
                .put("stepIndex", cursor.field)
                .put("charIndex", currentCharIndex)
                .put("error", error)
        }
    }

    private fun emitCurrentState(persist: Boolean) {
        PlaybackHub.emit(this, buildStateObject(), persist = persist)
    }

    private fun publish() {
        val status = currentStatus()
        emitCurrentState(persist = true)
        val actions = PlaybackState.ACTION_PLAY or
            PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_STOP or
            PlaybackState.ACTION_SKIP_TO_NEXT or
            PlaybackState.ACTION_SKIP_TO_PREVIOUS

        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(actions)
                .setState(
                    when (status) {
                        "playing" -> PlaybackState.STATE_PLAYING
                        "paused" -> PlaybackState.STATE_PAUSED
                        else -> PlaybackState.STATE_STOPPED
                    },
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    1f
                )
                .build()
        )

        val (title, subtitle) = metadataTexts()
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle)
                .build()
        )
        if (status != "stopped") {
            getSystemService(NotificationManager::class.java).notify(1, notification())
        }
    }

    private fun metadataTexts(): Pair<String, String> {
        return if (mode == "queue") {
            val entry = queueEntries.getOrNull(queueCursor.index)
            val title = entry?.title?.ifBlank { "CET-4 学习朗读" } ?: "CET-4 学习朗读"
            val sub = entry?.subtitle?.ifBlank {
                "${entry.listId} · ${queueCursor.index + 1}/${queueEntries.size}"
            } ?: "${queueCursor.index + 1}/${queueEntries.size}"
            title to sub
        } else {
            val word = items.optJSONObject(cursor.index)
            val title = word?.optString("word")?.ifBlank { "CET-4" } ?: "CET-4"
            val sub = "$listId · ${cursor.index + 1}/${items.length()}"
            title to sub
        }
    }

    private fun pending(action: String): PendingIntent {
        val intent = Intent(this, PlaybackService::class.java).setAction(action)
        return if (action == "resume") {
            PendingIntent.getForegroundService(
                this,
                action.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        } else {
            PendingIntent.getService(
                this,
                action.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }

    private fun notification(): Notification {
        val playing = isPlaying()
        val (title, sub) = metadataTexts()
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return Notification.Builder(this, "cet4_reading")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title)
            .setContentText("$sub · ${if (playing) "朗读中" else "已暂停，恢复将重读当前片段"}")
            .setContentIntent(open)
            .setOnlyAlertOnce(true)
            .setOngoing(playing)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_media_previous,
                    "上一词",
                    pending("previous")
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
                    if (playing) "暂停" else "恢复",
                    pending(if (playing) "pause" else "resume")
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_media_next,
                    "下一词",
                    pending("next")
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_menu_close_clear_cancel,
                    "停止",
                    pending("stop")
                ).build()
            )
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(session.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
            .build()
    }

    private fun promote() {
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(1, notification())
        }
        foreground = true
        session.isActive = true
    }

    override fun onDestroy() {
        destroyed = true
        cursor.stop()
        queueCursor.stop()
        invalidateSpeech()
        releaseWake()
        abandonFocus()
        tts.stop()
        tts.shutdown()
        session.release()
        unregisterReceiver(noisy)
        PlaybackHub.service = null
        val snapshot = PlaybackHub.snapshot(this).put("status", "stopped")
        PlaybackHub.emit(this, snapshot)
        super.onDestroy()
    }
}
