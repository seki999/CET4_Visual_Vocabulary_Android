package com.seki999.cet4visualvocabulary

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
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

        // Enable true edge-to-edge so immersive fullscreen can reclaim the navigation bar & cutout areas.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    } else {
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    }
            }
        }

        val root = findViewById<View>(android.R.id.content)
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
                    "(function(){ if (document.querySelector('.scrim, .lightbox, .fullscreen, .fs-stage, .immersive-fullscreen, .panel-overlay')) return 'modal'; if (location.hash && location.hash.startsWith('#/learn/')) return 'back'; return 'home'; })()"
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
        applySystemBars(enabled)
    }

    private fun applySystemBars(hide: Boolean) {
        val root = findViewById<View>(android.R.id.content)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (hide) {
            root.setPadding(0, 0, 0, 0)
            controller.hide(
                WindowInsetsCompat.Type.statusBars() or
                    WindowInsetsCompat.Type.navigationBars() or
                    WindowInsetsCompat.Type.systemBars()
            )
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        or View.SYSTEM_UI_FLAG_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    )
            }
        } else {
            controller.show(
                WindowInsetsCompat.Type.statusBars() or
                    WindowInsetsCompat.Type.navigationBars() or
                    WindowInsetsCompat.Type.systemBars()
            )
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
            }
        }
        ViewCompat.requestApplyInsets(root)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && immersiveFullscreen) {
            applySystemBars(true)
        }
    }

    override fun onResume() {
        super.onResume()
        updateKeepScreenOn()
        if (immersiveFullscreen) {
            applySystemBars(true)
        }
    }

    override fun onDestroy() {
        PlaybackHub.observers.remove(observer)
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        super.onDestroy()
    }
}
