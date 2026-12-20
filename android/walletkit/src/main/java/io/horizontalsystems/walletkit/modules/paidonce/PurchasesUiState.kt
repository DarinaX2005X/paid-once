package io.horizontalsystems.walletkit.modules.paidonce

import android.app.KeyguardManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.TextFieldValue
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import io.horizontalsystems.walletkit.BuildConfig
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.core.App
import io.horizontalsystems.walletkit.modules.balance.openPaidOncePayment
import io.horizontalsystems.walletkit.modules.nav3.HSNavigation
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.io.IOException

internal enum class PurchaseScreen(val title: Int) {
    Library(R.string.po_library),
    Paste(R.string.po_paste),
    Review(R.string.po_restore),
    Finish(R.string.po_finish),
    Detail(R.string.po_details),
    Result(R.string.po_library),
    Payment(R.string.po_pay),
    End(R.string.po_end),
}

// This instance lives only while the page is composed. In particular, neither a scanned
// request nor an in-flight authentication is serialized into the navigation back stack.
internal class PurchasesUiState(
    private val walletId: String,
    private val activity: FragmentActivity,
    private val scope: CoroutineScope,
    private val navigation: HSNavigation,
) {
    private val client = PaidOnceClient(activity.applicationContext, walletId)
    private var entered = false
    var screen by mutableStateOf(PurchaseScreen.Library)
    var input by mutableStateOf(TextFieldValue())
    var items by mutableStateOf<List<PurchaseRecord>>(emptyList())
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<Int?>(null)
        private set
    var request by mutableStateOf<PurchaseRequest?>(null)
        private set
    var selected by mutableStateOf<PurchaseRecord?>(null)
    var result by mutableStateOf(R.string.po_library)
        private set
    val secured = activity.getSystemService(KeyguardManager::class.java).isDeviceSecure
    val header: Int
        get() = if (request?.purpose == "enroll") R.string.po_save else screen.title

    fun enter(page: PurchasesPage) {
        if (entered) return
        entered = true
        when {
            page.scan != null -> inspect(page.scan)
            page.initialOrderId != null -> work {
                items = client.library()
                checkWallet()
                selected = items.singleOrNull {
                    it.origin == page.initialOrigin && it.orderId == page.initialOrderId &&
                        knownSeller(it.origin, it.sku) != null
                }
                if (selected != null) screen = PurchaseScreen.Detail
            }
            else -> library()
        }
    }

    fun library() = work {
        orders.clearCode()
        screen = PurchaseScreen.Library
        selected = null
        request = null
        input = TextFieldValue()
        items = client.library()
    }

    fun inspect(value: String) = work {
        val incoming = client.inspect(value.trim())
        checkWallet()
        selected = incoming.matches.singleOrNull()
        input = TextFieldValue()
        screen = PurchaseScreen.Review
        request = incoming
    }

    fun expire(expected: PurchaseRequest) {
        if (!busy && request === expected) {
            request = null
            selected = null
            screen = PurchaseScreen.Library
            error = R.string.po_timeout
        }
    }

    fun go(target: PurchaseScreen) {
        error = null
        screen = target
    }

    fun back() {
        if (busy) return
        error = null
        when (screen) {
            PurchaseScreen.Library -> navigation.removeLastOrNull()
            PurchaseScreen.Payment, PurchaseScreen.End -> screen = PurchaseScreen.Detail
            PurchaseScreen.Review -> orders.decline()
            else -> library()
        }
    }

    val orders = OrderActions()

    inner class OrderActions {
        var code by mutableStateOf<FinishCode?>(null)
            private set

        fun clearCode() {
            code?.clear()
            code = null
        }

        fun decline() = work {
            val incoming = request ?: return@work
            // Refusal is final on this phone even if the seller is unreachable.
            val message = try {
                client.decline(incoming)
                R.string.po_declined
            } catch (_: PaidOnceException) {
                R.string.po_declined_local
            }
            selected = null
            finish(message)
        }

        fun approve() = work {
            val incoming = request ?: return@work
            val orderId = selected?.orderId
            if (incoming.purpose == "restore" && orderId == null) return@work
            authenticate(incoming.network)
            ensurePurchase(incoming.expiresAt > System.currentTimeMillis(), "request_expired")
            val response = client.approve(incoming, orderId)
            checkWallet()
            selected = response.record
            if (incoming.purpose == "enroll") {
                finish(R.string.po_saved)
            } else {
                val secret = response.code ?: throw PaidOnceException("invalid_request")
                ensurePurchase(secret.deadline > System.currentTimeMillis(), "request_expired")
                request = null
                screen = PurchaseScreen.Finish
                if (activity.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
                    code = secret
                } else {
                    secret.clear()
                }
            }
        }

        fun refresh() = work {
            val record = selected ?: return@work
            authenticate(record.network)
            selected = client.refresh(record)
            finish(R.string.po_updated)
        }

        fun end() = work {
            val record = selected ?: return@work
            authenticate(record.network)
            selected = client.endSession(record)
            finish(R.string.po_ended)
        }

        fun payment() = work {
            val record = selected ?: return@work
            ensurePurchase(record.network == "testnet" && record.status == "pending", "invalid_invoice")
            authenticate(record.network)
            val verified = client.preparePayment(record)
            checkWallet()
            ensurePurchase(verified.sameOrder(record) && verified.status == "pending", "invalid_invoice")
            ensurePurchase((verified.invoiceExpiresAt ?: 0L) > System.currentTimeMillis(), "invalid_invoice")
            val address = verified.receiver ?: throw PaidOnceException("invalid_invoice")
            val amount = verified.amountZat.toLongOrNull() ?: throw PaidOnceException("invalid_invoice")
            ensurePurchase(openPaidOncePayment(navigation, walletId, address, amount), "no_send")
            screen = PurchaseScreen.Detail
        }
    }

    private fun finish(message: Int) {
        checkWallet()
        result = message
        request = null
        screen = PurchaseScreen.Result
    }

    private suspend fun authenticate(network: String) {
        if (secured) {
            verifyPurchaseOwner(activity)
        } else {
            ensurePurchase(network == "sandbox" && BuildConfig.DEBUG, "authentication_required")
        }
        checkWallet()
    }

    private fun checkWallet() = ensurePurchase(
        !App.pinComponent.isLocked && App.accountManager.activeAccount?.id == walletId &&
            App.userManager.currentUserLevelFlow.value == 0 && !App.balanceHiddenManager.balanceHiddenFlow.value,
        "wrong_wallet"
    )

    private fun work(action: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                checkWallet()
                action()
            } catch (canceled: CancellationException) {
                throw canceled
            } catch (failure: PaidOnceException) {
                error = purchaseMessage(failure.code)
            } catch (_: IOException) {
                error = R.string.po_unavailable
            } catch (_: IllegalStateException) {
                error = R.string.po_failed
            } finally {
                busy = false
                if ((request?.expiresAt ?: Long.MAX_VALUE) <= System.currentTimeMillis()) {
                    request?.let(::expire)
                }
            }
        }
    }
}
