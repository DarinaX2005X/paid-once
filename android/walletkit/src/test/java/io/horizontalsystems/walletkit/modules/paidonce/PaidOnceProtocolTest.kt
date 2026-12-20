package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.Base64

class PaidOnceProtocolTest {
    private val origin = "http://127.0.0.1:4211"
    private val offer = PaidOnceProtocol.offer(origin, true)
    private val request = "r".repeat(32)
    private val order = "a".repeat(32)
    private val payload = "paidonce:v1:$origin/paid-once/v1/$request"
    private val record = PurchaseRecord(
        origin, offer.sku, offer.title, order, "sandbox", offer.amountZat, "binding", null, keyAlias = "fixture"
    )

    @Test
    fun onlyLiteralLoopbackWithSingleIdInDebug() {
        assertEquals(offer to request, PaidOnceProtocol.parse(payload, true))
        assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.parse(payload, false) }
        listOf(
            "$payload/extra", "$payload?redirect=x", "$payload#fragment", "$payload%2f",
            payload.replace(origin, "$origin@untrusted.example"),
            payload.replace(origin, "http://localhost:4211"),
            payload.replace(origin, "https://127.0.0.1:4211"),
            payload.replace(origin, "http://127.0.0.1:4232")
        ).forEach { input ->
            assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.parse(input, true) }
        }
    }

    @Test
    fun folioPassRequiresExactTitleTermAndIssuer() {
        val folio = "http://localhost:4232"
        val (publisher, id) = PaidOnceProtocol.parse("paidonce:v1:$folio/paid-once/v1/$request", true)
        val enroll = challenge().apply {
            addProperty("origin", folio)
            addProperty("purpose", "enroll")
            addProperty("orderId", order)
            addProperty("sku", "reading-pass")
            addProperty("title", "30-day reading pass")
            addProperty("durationDays", 30)
            addProperty("amountZat", "125000")
        }
        PaidOnceProtocol.checkRequest(enroll, publisher, id, 0L)
        assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.checkRequest(enroll, offer, id, 0L) }
        enroll.addProperty("durationDays", 31)
        assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.checkRequest(enroll, publisher, id, 0L) }
    }

    @Test
    fun strictChallengesBoundToPurposeOfferAndTime() {
        val valid = challenge()
        fun checkRequest(data: JsonObject) = PaidOnceProtocol.checkRequest(data, offer, request, 10)
        checkRequest(valid)
        listOf(
            "sku" to "reading-pass", "network" to "mainnet", "origin" to "http://localhost:4232",
            "amountZat" to "2", "orderId" to order, "unexpected" to "test", "requestId" to order,
            "purpose" to "close", "matchCode" to "000000", "title" to "Another item"
        ).forEach { (key, value) ->
            assertThrows(PaidOnceException::class.java) { checkRequest(valid.deepCopy().apply { addProperty(key, value) }) }
        }
        assertThrows(PaidOnceException::class.java) { checkRequest(valid.deepCopy().apply { addProperty("amountZat", 200000) }) }
        val expired = assertThrows(PaidOnceException::class.java) {
            checkRequest(valid.deepCopy().apply { addProperty("expiresAt", 10) })
        }
        assertEquals("request_expired", expired.code)
        assertThrows(PaidOnceException::class.java) { PaidOnceHttp.parse("""{"a":1,"a":2}""") }
    }

    @Test
    fun invoiceCannotSwitchIssuerReceiptBindingOrReceiver() {
        val key = JsonObject().apply { addProperty("x", "example") }
        val receiver = "sim_" + "a".repeat(32)
        val valid = JsonObject().apply {
            addProperty("origin", origin)
            addProperty("sku", offer.sku)
            addProperty("receiver", receiver)
            addProperty("amountZat", offer.amountZat)
            addProperty("network", "sandbox")
            addProperty("orderId", order)
            add("publicKey", key)
            addProperty("expiresAt", 4000)
        }
        val saved = PaidOnceProtocol.invoice(record, valid, key, 0)
        assertEquals(receiver, saved.receiver)
        assertEquals("pending", saved.status)
        listOf(
            "orderId" to request, "origin" to "http://localhost:4232", "receiver" to "sim_" + "b".repeat(32),
            "amountZat" to "200001", "network" to "testnet"
        ).forEach { (field, value) ->
            assertThrows(PaidOnceException::class.java) {
                PaidOnceProtocol.invoice(saved, valid.deepCopy().apply { addProperty(field, value) }, key, 0)
            }
        }
        assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.invoice(record, valid, JsonObject(), 0) }
    }

    @Test
    fun closeRequiresBoundOrderAndSession() {
        val active = record.copy(sessionId = "s".repeat(32))
        val close = JsonObject().apply {
            addProperty("purpose", "close")
            addProperty("origin", origin)
            addProperty("requestId", request)
            addProperty("expiresAt", 1000)
            addProperty("v", 1)
            addProperty("orderId", order)
            addProperty("sessionId", active.sessionId)
        }
        PaidOnceProtocol.checkAction(close, active, "close", 0L)
        assertThrows(PaidOnceException::class.java) { PaidOnceProtocol.checkAction(close, active, "status", 0L) }
        assertThrows(PaidOnceException::class.java) {
            PaidOnceProtocol.checkAction(close, active.copy(sessionId = request), "close", 0L)
        }
    }

    @Test
    fun joseInteroperatesWithJdkP1363() {
        val keys = KeyPairGenerator.getInstance("EC").apply {
            initialize(ECGenParameterSpec("secp256r1"))
        }.generateKeyPair()
        val key = keys.public as ECPublicKey
        val jwk = PaidOnceProof.publicJwk(key)
        assertEquals(43, jwk.text("x").length)
        assertEquals(43, jwk.text("y").length)
        val data = challenge().apply { addProperty("orderId", order) }
        val signature = PaidOnceProof.sign(data, keys.private, key)
        val (header, body, raw) = signature.split('.')
        val decoder = Base64.getUrlDecoder()
        val meta = PaidOnceHttp.parse(decoder.decode(header).decodeToString())
        assertEquals("ES256", meta.text("alg"))
        assertEquals("paid-once-restore+jws", meta.text("typ"))
        assertEquals(data, PaidOnceHttp.parse(decoder.decode(body).decodeToString()))
        val bytes = decoder.decode(raw)
        assertEquals(64, bytes.size)
        val verifier = Signature.getInstance("SHA256withECDSAinP1363Format")
        verifier.initVerify(key)
        verifier.update("$header.$body".toByteArray())
        org.junit.Assert.assertTrue(verifier.verify(bytes))
    }

    private fun challenge() = JsonObject().apply {
        addProperty("v", 1)
        addProperty("purpose", "restore")
        addProperty("origin", origin)
        addProperty("requestId", request)
        addProperty("matchCode", "123 456")
        addProperty("sku", offer.sku)
        addProperty("title", offer.title)
        addProperty("amountZat", offer.amountZat)
        add("durationDays", null)
        addProperty("network", "sandbox")
        addProperty("expiresAt", 100)
    }
}
