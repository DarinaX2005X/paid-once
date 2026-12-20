package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.Gson
import com.google.gson.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class FinishCodeTest {
    private val record = PurchaseRecord(
        "http://127.0.0.1:4211", "alpine-echoes", "Alpine Echoes",
        "o".repeat(32), "sandbox", "200000", "pending", null, keyAlias = "fixture"
    )

    private fun response() = JsonObject().apply {
        addProperty("ok", true)
        addProperty("sessionId", "s".repeat(32))
        add("entitlementEndsAt", null)
    }

    @Test
    fun requiresEightAsciiDigitsAsAString() {
        val badResponses = listOf(
            response(),
            response().apply { add("finishCode", null) },
            response().apply { addProperty("finishCode", 12345678) },
        ) + listOf("1234567", "123456789", "1234 5678", "1234567a", "１２３４５６７８").map { digits ->
            response().apply { addProperty("finishCode", digits) }
        }
        badResponses.forEach {
            assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.approved(record, it, 1100) }
        }
    }

    @Test
    fun displayPreservesLeadingZeroesAndDoesNotEnterStorageOrDebugText() {
        val reply = response().apply { addProperty("finishCode", "00010506") }
        val approval = PaidOnceProtocol.approved(record, reply, 1100)
        val code = requireNotNull(approval.code)
        assertEquals("0001 0506", code.display(1099))
        assertFalse(Gson().toJson(approval.record).contains("00010506"))
        assertEquals("PurchaseApproval(redacted)", approval.toString())
        assertEquals("FinishCode(redacted)", code.toString())
        assertNull(code.display(1100))
        assertNull(code.display(1099))
    }

    @Test
    fun hidingTheScreenClearsCodeBeforeExpiry() {
        val code = FinishCode("12345678", 2000)
        code.clear()
        assertNull(code.display(1000))
    }
}
