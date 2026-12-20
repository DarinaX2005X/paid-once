package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject

internal class PaidOnceExchange(
    private val store: PaidOnceStore,
    private val keys: PaidOnceKeys,
    private val debug: Boolean,
    private val checkProfile: () -> Unit
) {
    fun refresh(record: PurchaseRecord) = update(current(record))

    fun endSession(record: PurchaseRecord): PurchaseRecord {
        val stored = current(record)
        ensurePurchase(stored.sessionId != null && stored.sessionId == record.sessionId, "conflict")
        action(stored, "close")
        return store.save(stored.copy(sessionId = null, sessionEndsAt = null))
    }

    fun enroll(request: PurchaseRequest): PurchaseRecord {
        val order = request.challenge.text("orderId")
        val existing = store.read().singleOrNull {
            it.origin == request.origin && it.network == request.network && it.orderId == order
        }
        ensurePurchase(existing == null || existing.status == "binding", "conflict")
        // Persist before sending so a lost response never causes a replacement key to be registered.
        val record = existing ?: store.save(
            PurchaseRecord(
                origin = request.origin,
                sku = request.sku,
                title = request.title,
                orderId = order,
                network = request.network,
                amountZat = request.amountZat,
                durationDays = request.durationDays,
                status = "binding",
                keyAlias = keys.generate(request.network)
            )
        )
        val jwk = PaidOnceProof.publicJwk(keys.publicKey(record.keyAlias))
        val message = request.challenge.deepCopy().apply { add("publicKey", jwk) }
        val invoice = submit(record, "enroll", message).nested("invoice")
        return store.save(PaidOnceProtocol.invoice(record, invoice, jwk, System.currentTimeMillis()))
    }

    fun restore(request: PurchaseRequest, orderId: String?): PurchaseApproval {
        val match = if (orderId == null) request.matches.singleOrNull()
        else request.matches.singleOrNull { it.orderId == orderId }
        val record = current(match ?: throw PaidOnceException("key_missing"))
        ensurePurchase(record.origin == request.origin && record.sku == request.sku && record.network == request.network)
        val message = request.challenge.deepCopy().apply { addProperty("orderId", record.orderId) }
        val response = submit(record, "approve", message)
        val approval = PaidOnceProtocol.approved(record, response, request.expiresAt)
        // Only the order and revocation handle belong in local storage.
        store.save(approval.record)
        return approval
    }

    private fun current(record: PurchaseRecord): PurchaseRecord = store.read().singleOrNull {
        it.sameOrder(record) && it.keyAlias == record.keyAlias
    } ?: throw PaidOnceException("key_missing")

    private fun update(record: PurchaseRecord): PurchaseRecord {
        val response = action(record, "status")
        val status = response.text("status")
        val ends = PaidOnceProtocol.entitlementEnd(response)
        ensurePurchase(status in setOf("pending", "active", "ended", "refund", "revoked", "suspended"))
        val result = when (status) {
            "pending" -> {
                val jwk = PaidOnceProof.publicJwk(keys.publicKey(record.keyAlias))
                PaidOnceProtocol.invoice(record, response.nested("invoice"), jwk, System.currentTimeMillis())
            }
            "active" -> record.copy(status = status, entitlementEndsAt = ends)
            else -> record.copy(status = status, entitlementEndsAt = ends, sessionId = null, sessionEndsAt = null)
        }
        return store.save(result)
    }

    private fun action(record: PurchaseRecord, purpose: String): JsonObject {
        ensurePurchase(keys.exists(record.keyAlias), "key_missing")
        val fields = JsonObject().apply {
            addProperty("orderId", record.orderId)
            if (purpose == "close") addProperty("sessionId", record.sessionId)
        }
        val challenge = post(record.origin, "$purpose-request", fields).nested("challenge")
        PaidOnceProtocol.checkAction(challenge, record, purpose, System.currentTimeMillis())
        return submit(record, purpose, challenge)
    }

    private fun submit(record: PurchaseRecord, endpoint: String, data: JsonObject): JsonObject {
        checkProfile()
        val proof = PaidOnceProof.sign(data, keys.privateKey(record.keyAlias), keys.publicKey(record.keyAlias))
        return post(record.origin, endpoint, JsonObject().apply { addProperty("proof", proof) })
    }

    fun post(origin: String, endpoint: String, body: JsonObject): JsonObject {
        checkProfile()
        return PaidOnceHttp.post(origin, endpoint, body, debug)
    }
}
