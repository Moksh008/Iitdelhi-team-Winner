package `in`.satark.shield

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

/** Same vectors as tests/callerCheck.test.mjs, plus the feed's signature checks. */
class CallerCheckTest {
    private val root = File("../..").takeIf { File(it, "shared").isDirectory } ?: File("..")
    private val shared = File(root, "shared")
    private val signedFeed = File(shared, "scam-intel-feed.json").readText()
    private val feed = IntelFeed.verify(signedFeed)

    @Test
    fun bundledFeedVerifies() {
        assertNotNull("bundled feed must pass the signature check", feed)
        assertEquals(5, feed!!.size)
    }

    @Test
    fun tamperedFeedIsRejected() {
        val signed = JSONObject(signedFeed)
        signed.put("payload_json", signed.getString("payload_json").replace("\"sources\":2", "\"sources\":3"))
        assertNull(IntelFeed.verify(signed.toString()))
    }

    @Test
    fun expiredFeedIsRejected() {
        assertNull(IntelFeed.verify(signedFeed, now = 4_102_444_800_000L)) // year 2100
    }

    @Test
    fun pinnedKeyMatchesWebApp() {
        val js = File(root, "src/engine/intelFeedKey.js").readText()
        assertEquals(IntelFeed.KEY_X, Regex("\"x\":\\s*\"([^\"]+)\"").find(js)!!.groupValues[1])
        assertEquals(IntelFeed.KEY_Y, Regex("\"y\":\\s*\"([^\"]+)\"").find(js)!!.groupValues[1])
    }

    @Test
    fun sharedVectorsMatch() {
        val cases = JSONObject(File(shared, "caller-check-vectors.json").readText()).getJSONArray("cases")
        for (i in 0 until cases.length()) {
            val case = cases.getJSONObject(i)
            val number = case.getString("number")
            val verdict = CallerCheck.check(number, feed)
            assertEquals(number, case.getString("kind"), verdict.kind)
            assertEquals(number, case.getBoolean("mobile"), verdict.mobile)
        }
    }

    @Test
    fun ordinaryNumbersRaiseNothing() {
        assertNull(CallerCheck.check("+91 98765 43210", feed).level)
    }
}
