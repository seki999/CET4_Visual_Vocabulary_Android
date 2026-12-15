package com.seki999.cet4visualvocabulary

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.JSObject

class MainActivity : BridgeActivity() {
    private val observer: (JSObject) -> Unit = { updateKeepScreenOn() }
    private var immersiveFullscreen = false

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(VocabularyTTSPlugin::class.java)
        super.onCreate(savedInstanceState)

        // Android 15 enforces edge-to-edge: keep WebView inside system insets unless in immersive fullscreen.
        val root = findViewById<android.view.View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            if (immersiveFullscreen) {
                view.setPadding(0, 0, 0, 0)
            } else {
                val bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
                )
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            }
            WindowInsetsCompat.CONSUMED
        }

        PlaybackHub.observers.add(observer)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                bridge.webView.evaluateJavascript(
                    "(function(){ if (document.querySelector('.scrim, .lightbox, .fullscreen, .panel-overlay')) return 'modal'; if (location.hash && location.hash.startsWith('#/learn/')) return 'back'; return 'home'; })()"
                ) { raw ->
                    val mode = raw?.trim('"')
                    when (mode) {
                        "modal" -> bridge.webView.evaluateJavascript(
                            "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))",
                            null
                        )
                        "back" -> bridge.webView.evaluateJavascript("window.history.back()", null)
                        else -> moveTaskToBack(true)
                    }
                }
            }
        })

        updateKeepScreenOn()
    }

    fun updateKeepScreenOn() {
        val enabled = getSharedPreferences(PlaybackHub.PREFS, MODE_PRIVATE).getBoolean("wake", true)
        if (enabled && PlaybackHub.service?.isPlaying() == true) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    fun setImageFullscreen(enabled: Boolean) {
        immersiveFullscreen = enabled
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        val root = findViewById<android.view.View>(android.R.id.content)
        if (enabled) {
            root.setPadding(0, 0, 0, 0)
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
        ViewCompat.requestApplyInsets(root)
    }

    override fun onResume() {
        super.onResume()
        updateKeepScreenOn()
    }

    override fun onDestroy() {
        PlaybackHub.observers.remove(observer)
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        super.onDestroy()
    }
}
