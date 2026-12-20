package io.horizontalsystems.walletkit.modules.paidonce

import android.content.Context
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
    private val exchange = PaidOnceExchange(store, keys, debug, ::checkProfile)

    suspend fun library(): List<PurchaseRecord> = operation {
        store.read().map { if (keys.exists(it.keyAlias)) it else it.copy(status = "key_missing") }
    }

    suspend fun inspect(scan: String): PurchaseRequest = operation {
        val (offer, id) = PaidOnceProtocol.parse(scan, debug)
        val query = JsonObject().apply { addProperty("requestId", id) }
        val challenge = exchange.post(offer.origin, "challenge", query).nested("challenge")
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

    internal suspend fun approve(request: PurchaseRequest, orderId: String? = null): PurchaseApproval = operation {
        val offer = PaidOnceProtocol.offer(request.origin, debug)
        PaidOnceProtocol.checkRequest(request.challenge, offer, request.requestId, System.currentTimeMillis())
        when (request.purpose) {
            "enroll" -> PurchaseApproval(exchange.enroll(request))
            "restore" -> exchange.restore(request, orderId)
            else -> throw PaidOnceException("invalid_request")
        }
    }

    suspend fun decline(request: PurchaseRequest): Unit = operation {
        exchange.post(request.origin, "decline", JsonObject().apply { addProperty("requestId", request.requestId) })
        Unit
    }

    suspend fun refresh(record: PurchaseRecord): PurchaseRecord = operation {
        exchange.refresh(record)
    }

    suspend fun preparePayment(record: PurchaseRecord): PurchaseRecord = operation {
        ensurePurchase(record.network == "testnet", "invalid_invoice")
        val checked = exchange.refresh(record)
        ensurePurchase(checked.status == "pending" && checked.receiver != null, "invalid_invoice")
        ensurePurchase((checked.invoiceExpiresAt ?: 0L) > System.currentTimeMillis(), "request_expired")
        checked
    }

    suspend fun endSession(record: PurchaseRecord): PurchaseRecord = operation {
        exchange.endSession(record)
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
