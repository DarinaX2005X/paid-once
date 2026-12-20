package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject

internal fun JsonObject.text(field: String): String {
    val value = get(field)
    ensurePurchase(value != null && value.isJsonPrimitive && value.asJsonPrimitive.isString)
    return value.asString
}

internal fun JsonObject.number(field: String): Long {
    val value = get(field)
    ensurePurchase(value != null && value.isJsonPrimitive && value.asJsonPrimitive.isNumber)
    return value.asString.toLongOrNull() ?: throw PaidOnceException("invalid_request")
}

internal fun JsonObject.nested(field: String): JsonObject {
    ensurePurchase(get(field)?.isJsonObject == true)
    return getAsJsonObject(field)
}

internal object PaidOnceProtocol {
    const val PREFIX = "/paid-once/v1/"
    private val id = Regex("[A-Za-z0-9_-]{22,128}")
    private val offers = listOf(
        PurchaseOffer("http://127.0.0.1:4211", "alpine-echoes", "Alpine Echoes", "200000", null),
        PurchaseOffer("http://localhost:4232", "reading-pass", "30-day reading pass", "125000", 30)
    )
    private val fields = setOf(
        "v", "purpose", "origin", "requestId", "matchCode", "sku", "title",
        "amountZat", "durationDays", "network", "expiresAt"
    )

    fun offer(origin: String, debug: Boolean): PurchaseOffer =
        offers.singleOrNull { debug && it.origin == origin } ?: throw PaidOnceException("unknown_issuer")

    // Compare literal origins. Never hand a scanned URL, query, fragment or callback to the HTTP stack.
    fun parse(scan: String, debug: Boolean): Pair<PurchaseOffer, String> {
        ensurePurchase(scan.length <= 256 && scan.startsWith("paidonce:v1:"))
        val value = scan.removePrefix("paidonce:v1:")
        val offer = offer(value.substringBefore(PREFIX), debug)
        val requestId = value.substringAfter(PREFIX, "")
        ensurePurchase(id.matches(requestId))
        return offer to requestId
    }

    fun checkRequest(challenge: JsonObject, offer: PurchaseOffer, requestId: String, now: Long) {
        val enroll = challenge.text("purpose") == "enroll"
        ensurePurchase(enroll || challenge.text("purpose") == "restore")
        ensurePurchase(challenge.keySet() == if (enroll) fields + "orderId" else fields)
        if (enroll) ensurePurchase(id.matches(challenge.text("orderId")))
        checkCommon(challenge, offer.origin, now)
        ensurePurchase(challenge.text("requestId") == requestId)
        ensurePurchase(challenge.text("network") in setOf("sandbox", "testnet"))
        ensurePurchase(challenge.text("matchCode").matches(Regex("[0-9]{3} [0-9]{3}")))
        ensurePurchase(challenge.text("title") == offer.title)
        ensurePurchase(challenge.text("sku") == offer.sku)
        ensurePurchase(challenge.text("amountZat") == offer.amountZat)
        if (offer.durationDays == null) ensurePurchase(challenge["durationDays"].isJsonNull)
        else ensurePurchase(challenge.number("durationDays") == offer.durationDays.toLong())
    }

    fun checkAction(challenge: JsonObject, record: PurchaseRecord, purpose: String, now: Long) {
        val base = setOf("v", "purpose", "origin", "requestId", "orderId", "expiresAt")
        val close = purpose == "close"
        ensurePurchase(close || purpose == "status")
        ensurePurchase(challenge.keySet() == if (close) base + "sessionId" else base)
        checkCommon(challenge, record.origin, now)
        ensurePurchase(challenge.text("purpose") == purpose && challenge.text("orderId") == record.orderId)
        if (close) ensurePurchase(challenge.text("sessionId") == record.sessionId)
    }

    private fun checkCommon(challenge: JsonObject, origin: String, now: Long) {
        ensurePurchase(challenge.number("v") == 1L)
        ensurePurchase(challenge.text("origin") == origin, "unknown_issuer")
        ensurePurchase(id.matches(challenge.text("requestId")))
        val expires = challenge.number("expiresAt")
        ensurePurchase(expires > now, "request_expired")
        ensurePurchase(expires <= now + 150_000)
    }

    fun invoice(record: PurchaseRecord, data: JsonObject, publicKey: JsonObject, now: Long): PurchaseRecord {
        val expected = setOf("orderId", "sku", "origin", "receiver", "amountZat", "network", "expiresAt", "publicKey")
        ensurePurchase(data.keySet() == expected, "invalid_invoice")
        ensurePurchase(data.text("orderId") == record.orderId, "invalid_invoice")
        ensurePurchase(data.text("sku") == record.sku, "invalid_invoice")
        ensurePurchase(data.text("origin") == record.origin, "invalid_invoice")
        ensurePurchase(data.text("amountZat") == record.amountZat, "invalid_invoice")
        ensurePurchase(data.text("network") == record.network, "invalid_invoice")
        ensurePurchase(data.nested("publicKey") == publicKey, "invalid_invoice")
        val receiver = data.text("receiver")
        val expires = data.number("expiresAt")
        ensurePurchase(expires <= now + 1_830_000 && expires > 0L, "invalid_invoice")
        ensurePurchase(record.receiver == null || record.receiver == receiver, "invalid_invoice")
        ensurePurchase(record.invoiceExpiresAt == null || record.invoiceExpiresAt == expires, "invalid_invoice")
        val pattern = when (record.network) {
            "sandbox" -> Regex("sim_[0-9a-f]{32}")
            "testnet" -> Regex("utest1[023456789acdefghjklmnpqrstuvwxyz]{80,300}")
            else -> throw PaidOnceException("invalid_invoice")
        }
        // The Zcash adapter must fully decode the testnet UA before send.
        ensurePurchase(pattern.matches(receiver), "invalid_invoice")
        return record.copy(receiver = receiver, invoiceExpiresAt = expires, status = "pending")
    }

    fun approved(record: PurchaseRecord, result: JsonObject, deadline: Long): PurchaseApproval {
        val sessionId = result.text("sessionId")
        ensurePurchase(id.matches(sessionId))
        val ends = entitlementEnd(result)
        ensurePurchase((record.durationDays == null) == (ends == null))
        // Exchange starts the browser's clock. Keep the close control until the latest possible end.
        val latest = minOf(deadline + 900_000, ends ?: Long.MAX_VALUE)
        val code = FinishCode(result.text("finishCode"), deadline)
        val active = record.copy(status = "active", sessionId = sessionId, sessionEndsAt = latest, entitlementEndsAt = ends)
        return PurchaseApproval(active, code)
    }

    fun entitlementEnd(data: JsonObject): Long? =
        if (data["entitlementEndsAt"]?.isJsonNull == true) null else data.number("entitlementEndsAt")
}
