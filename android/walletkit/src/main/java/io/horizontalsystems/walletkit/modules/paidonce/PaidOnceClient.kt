package io.horizontalsystems.walletkit.modules.paidonce

import android.content.Context
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.UserNotAuthenticatedException
import com.google.gson.JsonObject
import com.google.gson.JsonParseException
import io.horizontalsystems.walletkit.BuildConfig
import io.horizontalsystems.walletkit.core.App
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.ProviderException

class PaidOnceClient(context: Context, private val walletId: String) {
    private val keys = PaidOnceKeys(context.applicationContext)
    private val store = PaidOnceStore(context.applicationContext, walletId, keys)
    private val debug = BuildConfig.DEBUG

    suspend fun library(): List<PurchaseRecord> = operation {
        store.read().map { if (keys.exists(it.keyAlias)) it else it.copy(status = "key_missing") }
    }

    suspend fun inspect(scan: String): PurchaseRequest = operation {
        val (offer, id) = PaidOnceProtocol.parse(scan, debug)
        val query = JsonObject().apply { addProperty("requestId", id) }
        val challenge = post(offer.origin, "challenge", query).nested("challenge")
        PaidOnceProtocol.checkRequest(challenge, offer, id, System.currentTimeMillis())
        val matches = if (challenge.text("purpose") == "restore") {
            store.read().filter {
                it.origin == offer.origin && it.sku == offer.sku && it.network == challenge.text("network")
            }.map { if (keys.exists(it.keyAlias)) it else it.copy(status = "key_missing") }
        } else {
            emptyList()
        }
        PurchaseRequest(challenge, matches)
    }

    suspend fun approve(request: PurchaseRequest, orderId: String? = null): PurchaseRecord = operation {
        val offer = PaidOnceProtocol.offer(request.origin, debug)
        PaidOnceProtocol.checkRequest(request.challenge, offer, request.requestId, System.currentTimeMillis())
        when (request.purpose) {
            "enroll" -> enroll(request)
            "restore" -> restore(request, orderId)
            else -> throw PaidOnceException("invalid_request")
        }
    }

    suspend fun decline(request: PurchaseRequest): Unit = operation {
        post(request.origin, "decline", JsonObject().apply { addProperty("requestId", request.requestId) })
        Unit
    }

    suspend fun refresh(record: PurchaseRecord): PurchaseRecord = operation {
        update(current(record))
    }

    suspend fun preparePayment(record: PurchaseRecord): PurchaseRecord = operation {
        ensurePurchase(record.network == "testnet", "invalid_invoice")
        val checked = update(current(record))
        ensurePurchase(checked.status == "pending" && checked.receiver != null, "invalid_invoice")
        ensurePurchase((checked.invoiceExpiresAt ?: 0L) > System.currentTimeMillis(), "request_expired")
        checked
    }

    suspend fun endSession(record: PurchaseRecord): PurchaseRecord = operation {
        val stored = current(record)
        ensurePurchase(stored.sessionId != null && stored.sessionId == record.sessionId, "conflict")
        action(stored, "close")
        store.save(stored.copy(sessionId = null, sessionEndsAt = null))
    }

    private fun enroll(request: PurchaseRequest): PurchaseRecord {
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

    private fun restore(request: PurchaseRequest, orderId: String?): PurchaseRecord {
        val match = if (orderId == null) request.matches.singleOrNull()
        else request.matches.singleOrNull { it.orderId == orderId }
        val record = current(match ?: throw PaidOnceException("key_missing"))
        ensurePurchase(record.origin == request.origin && record.sku == request.sku && record.network == request.network)
        val message = request.challenge.deepCopy().apply { addProperty("orderId", record.orderId) }
        val granted = submit(record, "approve", message)
        return store.save(PaidOnceProtocol.approved(record, granted, request.expiresAt))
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

    private fun post(origin: String, endpoint: String, body: JsonObject): JsonObject {
        checkProfile()
        return PaidOnceHttp.post(origin, endpoint, body, debug)
    }

    private fun checkProfile() {
        ensurePurchase(!App.pinComponent.isLocked, "wrong_wallet")
        val profile = App.accountManager.activeAccount
        ensurePurchase(profile != null && profile.id == walletId && !profile.isWatchAccount, "unauthorized")
    }

    private suspend fun <T> operation(block: () -> T): T = withContext(Dispatchers.IO) {
        mutex.withLock {
            ensureActive()
            checkProfile()
            val result = purchaseResult(block)
            checkProfile()
            result
        }
    }

    private companion object {
        val mutex = Mutex()
    }
}

private fun <T> purchaseResult(block: () -> T): T = try {
    block()
} catch (failure: UserNotAuthenticatedException) {
    throw PaidOnceException("authentication_required").apply { initCause(failure) }
} catch (failure: KeyPermanentlyInvalidatedException) {
    throw PaidOnceException("key_missing").apply { initCause(failure) }
} catch (failure: GeneralSecurityException) {
    throw PaidOnceException("key_missing").apply { initCause(failure) }
} catch (failure: ProviderException) {
    throw PaidOnceException("key_missing").apply { initCause(failure) }
} catch (failure: IOException) {
    throw PaidOnceException("storage_error").apply { initCause(failure) }
} catch (failure: JsonParseException) {
    throw PaidOnceException("storage_error").apply { initCause(failure) }
} catch (failure: NumberFormatException) {
    throw PaidOnceException("invalid_request").apply { initCause(failure) }
}
