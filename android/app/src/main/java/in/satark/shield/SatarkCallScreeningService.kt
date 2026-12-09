package `in`.satark.shield

import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import androidx.annotation.RequiresApi

/**
 * "Warn me before I answer". Android asks this service about each incoming call
 * once the user makes Satark the call-screening app (Android 10+).
 *
 * Satark never blocks, rejects or silences a call: it always lets the call ring
 * and only shows a warning notification for a reported, international or hidden
 * number. The number is checked on the phone (hashed against the signed feed)
 * and is not stored, apart from the latest call's verdict kept in memory.
 */
@RequiresApi(Build.VERSION_CODES.Q)
class SatarkCallScreeningService : CallScreeningService() {

    override fun onScreenCall(details: Call.Details) {
        // Answer Android first (it allows ~5 s): always let the call through untouched.
        respondToCall(details, CallResponse.Builder().build())
        if (details.callDirection != Call.Details.DIRECTION_INCOMING) return
        val number = details.handle?.schemeSpecificPart
        val verdict = CallerCheck.check(number, IntelFeed.bundled(this))
        CallerCheck.rememberIncoming(verdict)
        if (verdict.level == "high" || verdict.level == "caution") {
            SecurityCenter.onCallerFlagged(this, verdict, number)
        }
    }
}
