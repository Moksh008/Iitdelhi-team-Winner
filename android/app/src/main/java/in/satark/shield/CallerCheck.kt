package `in`.satark.shield

/**
 * Who is calling? A check of the incoming number alone. Kotlin twin of
 * src/engine/callerCheck.js; both are tested against shared/caller-check-vectors.json.
 *
 * TRAI-assigned ranges (+91 1600/1601 service lines, 140 telemarketers) are only
 * labelled, never warned about: TRAI does not allow apps to tag or block them.
 * Then: reported on the signed feed > international > hidden. Ordinary numbers
 * raise nothing.
 */
object CallerCheck {

    data class Verdict(val kind: String, val mobile: Boolean, val level: String?, val title: String, val detail: String)

    private val TEXT = mapOf(
        "reported" to Triple("high", "Reported scam number",
            "This number is on Satark's list of numbers reported for scams. Don't share an OTP, don't install any app and don't pay. If you answer, put the call on speaker so Satark can listen."),
        "international" to Triple("caution", "International number",
            "Indian police, CBI, TRAI, banks and courier companies do not call you from foreign numbers. If the caller claims to be one of them, hang up."),
        "hidden" to Triple("caution", "Caller ID hidden",
            "You can't call this number back to check who it was. Don't share an OTP or pay anyone whose number you can't verify."),
        "registered_service" to Triple("info", "Registered service line (1600)",
            "Numbers starting 1600 / 1601 are given only to verified banks, financial and service companies under TRAI rules. Still, never share an OTP or PIN on any call."),
        "registered_promo" to Triple("info", "Registered telemarketer (140)",
            "A promotional call from a sender registered with TRAI."),
    )

    /** Kind of number, without the reported list: hidden | international | registered_service | registered_promo | ordinary. */
    fun classify(raw: String?): Pair<String, Boolean> {
        val text = raw.orEmpty().trim()
        val digits = text.filter { it in '0'..'9' }
        if (digits.isEmpty()) return "hidden" to false
        val international = (text.startsWith("+") && !digits.startsWith("91")) ||
            (digits.startsWith("00") && !digits.startsWith("0091"))
        if (international) return "international" to false
        val normalized = IntelFeed.normalizePhone(text)
        val national = if (normalized.length == 12 && normalized.startsWith("91")) normalized.substring(2) else digits
        if (national.startsWith("1600") || national.startsWith("1601")) return "registered_service" to false
        if (national.startsWith("140") && national.length == 10) return "registered_promo" to false
        return "ordinary" to Regex("^[6-9]\\d{9}$").matches(national)
    }

    fun check(raw: String?, feed: IntelFeed?): Verdict {
        var (kind, mobile) = classify(raw)
        val labelOnly = kind == "hidden" || kind.startsWith("registered_")
        if (!labelOnly && feed?.hasPhone(raw) == true) kind = "reported"
        val text = TEXT[kind]
        return Verdict(kind, mobile, text?.first, text?.second.orEmpty(), text?.third.orEmpty())
    }

    // ---- The latest incoming call, for hints during the call (e.g. a "bank" calling from a mobile number) ----

    @Volatile var lastIncoming: Verdict? = null
        private set
    @Volatile var lastIncomingAt: Long = 0L
        private set

    fun rememberIncoming(verdict: Verdict, at: Long = System.currentTimeMillis()) {
        lastIncoming = verdict
        lastIncomingAt = at
    }

    /** The latest incoming call if it rang in the last [maxAgeMs] (a call in progress). */
    fun recentIncoming(maxAgeMs: Long = 2 * 60 * 60 * 1000L, now: Long = System.currentTimeMillis()): Verdict? =
        lastIncoming?.takeIf { now - lastIncomingAt <= maxAgeMs }
}
