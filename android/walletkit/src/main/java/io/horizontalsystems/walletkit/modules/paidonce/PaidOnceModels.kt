package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject

class PaidOnceException(val code: String) : Exception(code)

internal fun ensurePurchase(condition: Boolean, code: String = "invalid_request") {
    if (!condition) throw PaidOnceException(code)
}

internal data class PurchaseOffer(
    val origin: String,
    val sku: String,
    val title: String,
    val amountZat: String,
    val durationDays: Int?
)

class PurchaseRequest internal constructor(
    internal val challenge: JsonObject,
    val matches: List<PurchaseRecord>
) {
    val purpose = challenge["purpose"].asString
    val origin = challenge["origin"].asString
    val sku = challenge["sku"].asString
    val title = challenge["title"].asString
    val amountZat = challenge["amountZat"].asString
    val network = challenge["network"].asString
    val matchCode = challenge["matchCode"].asString
    val durationDays = challenge["durationDays"].takeUnless { it.isJsonNull }?.asInt
    val expiresAt = challenge["expiresAt"].asLong
    internal val requestId = challenge["requestId"].asString
}

@ConsistentCopyVisibility
data class PurchaseRecord internal constructor(
    val origin: String,
    val sku: String,
    val title: String,
    val orderId: String,
    val network: String,
    val amountZat: String,
    val status: String,
    val durationDays: Int?,
    val receiver: String? = null,
    val invoiceExpiresAt: Long? = null,
    val entitlementEndsAt: Long? = null,
    val sessionEndsAt: Long? = null,
    internal val keyAlias: String,
    internal val sessionId: String? = null
) {
    internal fun sameOrder(other: PurchaseRecord) =
        origin == other.origin && network == other.network && orderId == other.orderId

    override fun toString() = "PurchaseRecord(redacted)"
}
