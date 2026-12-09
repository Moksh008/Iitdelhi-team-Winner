package `in`.satark.shield

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent

/**
 * Lets Satark keep hearing a phone call.
 *
 * Android silences the microphone for ordinary apps while a call is on. It makes
 * an exception for an app whose accessibility service the user has switched on,
 * provided the capture runs from a foreground service with the VOICE_RECOGNITION
 * source - which is how SatarkOverlayService records. This service does nothing
 * else: it receives no screen content and performs no actions.
 */
class SatarkAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        connected = true
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onInterrupt() = Unit

    override fun onUnbind(intent: Intent?): Boolean {
        connected = false
        return super.onUnbind(intent)
    }

    companion object {
        @Volatile private var connected = false

        /** True when the user switched Satark on under Settings > Accessibility. */
        fun isSwitchedOn(context: Context): Boolean {
            if (connected) return true
            val enabled = try {
                Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
            } catch (_: Exception) {
                ""
            }
            return enabled.split(':').any { it.substringBefore('/') == context.packageName }
        }
    }
}
