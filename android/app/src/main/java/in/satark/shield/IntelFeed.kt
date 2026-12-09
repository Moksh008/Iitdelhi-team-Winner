package `in`.satark.shield

import android.content.Context
import org.json.JSONObject
import java.math.BigInteger
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.ECFieldFp
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import java.security.spec.EllipticCurve
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Signed scam-intel feed (hashed phone numbers and UPI IDs). Kotlin twin of
 * src/engine/intelFeed.js: trusted only if the ECDSA P-256 signature matches the
 * pinned key, it has not expired, it was not issued in the future, and each
 * entry has reports from at least `min_sources` independent sources.
 */
class IntelFeed private constructor(private val phones: Set<String>) {

    val size: Int get() = phones.size

    fun hasPhone(number: String?): Boolean =
        !number.isNullOrBlank() && phones.contains(sha256Hex("phone:${normalizePhone(number)}"))

    companion object {
        // Must equal src/engine/intelFeedKey.js (IntelFeedTest checks this).
        const val KEY_X = "yrgJydXr-cItPs2PbfMUocqENY7oBLfVXve97Bv4wDY"
        const val KEY_Y = "QxlZHP9-HNkubhf7yYLnYPlPr7qfSbCH5Wbc4aBWV1s"
        private const val MAX_ENTRIES = 200_000
        private const val DEFAULT_MIN_SOURCES = 2

        @Volatile private var bundled: IntelFeed? = null
        @Volatile private var bundledLoaded = false

        /** The verified feed shipped in the app, or null if it fails any check. */
        fun bundled(context: Context): IntelFeed? {
            if (!bundledLoaded) synchronized(this) {
                if (!bundledLoaded) {
                    bundled = try {
                        verify(context.assets.open("scam-intel-feed.json").bufferedReader().use { it.readText() })
                    } catch (_: Exception) { null }
                    bundledLoaded = true
                }
            }
            return bundled
        }

        fun verify(signedJson: String, now: Long = System.currentTimeMillis(), x: String = KEY_X, y: String = KEY_Y): IntelFeed? = try {
            val signed = JSONObject(signedJson)
            val payloadJson = signed.getString("payload_json")
            val verifier = Signature.getInstance("SHA256withECDSA")
            verifier.initVerify(publicKey(x, y))
            verifier.update(payloadJson.toByteArray(Charsets.UTF_8))
            if (!verifier.verify(rawToDer(base64(signed.getString("signature"))))) null
            else {
                val payload = JSONObject(payloadJson)
                val issued = parseIso(payload.getString("issued_at"))
                val expires = parseIso(payload.getString("expires_at"))
                val entries = payload.optJSONArray("entries")
                when {
                    issued > now + 5 * 60 * 1000L -> null
                    expires <= now -> null
                    entries == null || entries.length() > MAX_ENTRIES -> null
                    else -> {
                        val minSources = payload.optInt("min_sources", DEFAULT_MIN_SOURCES)
                        val phones = HashSet<String>()
                        for (i in 0 until entries.length()) {
                            val e = entries.getJSONObject(i)
                            if (e.optInt("sources", 0) >= minSources && e.optString("type") == "phone") phones.add(e.getString("sha256"))
                        }
                        IntelFeed(phones)
                    }
                }
            }
        } catch (_: Exception) {
            null
        }

        /** Same as intelFeed.js: Indian numbers as 91 + last 10 digits, others as all digits. */
        fun normalizePhone(number: String): String {
            val digits = number.filter { it in '0'..'9' }
            return if (digits.length >= 10 && (digits.length == 10 || digits.startsWith("91") || digits.startsWith("0"))) {
                "91" + digits.takeLast(10)
            } else digits
        }

        fun sha256Hex(text: String): String =
            MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

        // ---- P-256 public key from the pinned JWK coordinates ----

        private val P256: ECParameterSpec by lazy {
            val p = BigInteger("ffffffff00000001000000000000000000000000ffffffffffffffffffffffff", 16)
            val a = BigInteger("ffffffff00000001000000000000000000000000fffffffffffffffffffffffc", 16)
            val b = BigInteger("5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b", 16)
            val gx = BigInteger("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296", 16)
            val gy = BigInteger("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5", 16)
            val n = BigInteger("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551", 16)
            ECParameterSpec(EllipticCurve(ECFieldFp(p), a, b), ECPoint(gx, gy), n, 1)
        }

        private fun publicKey(x: String, y: String) = KeyFactory.getInstance("EC").generatePublic(
            ECPublicKeySpec(ECPoint(BigInteger(1, base64(x)), BigInteger(1, base64(y))), P256),
        )

        /** WebCrypto signs as raw r||s; Java's verifier wants ASN.1 DER. */
        private fun rawToDer(raw: ByteArray): ByteArray {
            require(raw.size == 64)
            fun int(part: ByteArray): ByteArray {
                var bytes = part.dropWhile { it == 0.toByte() }.toByteArray()
                if (bytes.isEmpty()) bytes = byteArrayOf(0)
                if (bytes[0] < 0) bytes = byteArrayOf(0) + bytes
                return byteArrayOf(0x02, bytes.size.toByte()) + bytes
            }
            val body = int(raw.copyOfRange(0, 32)) + int(raw.copyOfRange(32, 64))
            return byteArrayOf(0x30, body.size.toByte()) + body
        }

        /** Standard or URL-safe base64, padding optional (java.util.Base64 needs API 26). */
        private fun base64(text: String): ByteArray {
            val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
            val out = java.io.ByteArrayOutputStream()
            var buffer = 0
            var bits = 0
            for (ch in text) {
                val c = when (ch) { '-' -> '+'; '_' -> '/'; else -> ch }
                if (c == '=' || c.isWhitespace()) continue
                val value = alphabet.indexOf(c)
                require(value >= 0) { "bad base64" }
                buffer = (buffer shl 6) or value
                bits += 6
                if (bits >= 8) {
                    bits -= 8
                    out.write((buffer shr bits) and 0xFF)
                }
            }
            return out.toByteArray()
        }

        private fun parseIso(text: String): Long {
            for (pattern in listOf("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'")) {
                try {
                    return SimpleDateFormat(pattern, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(text)!!.time
                } catch (_: Exception) { }
            }
            throw IllegalArgumentException("bad date $text")
        }
    }
}
