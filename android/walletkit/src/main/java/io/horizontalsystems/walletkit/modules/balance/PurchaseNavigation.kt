package io.horizontalsystems.walletkit.modules.balance

import io.horizontalsystems.marketkit.models.BlockchainType
import io.horizontalsystems.walletkit.core.App
import io.horizontalsystems.walletkit.core.IAdapter
import io.horizontalsystems.walletkit.core.chain.PurchaseReceiver
import io.horizontalsystems.walletkit.entities.AccountType
import io.horizontalsystems.walletkit.modules.nav3.HSNavigation
import io.horizontalsystems.walletkit.modules.paidonce.PurchasesPage
import io.horizontalsystems.walletkit.modules.paidonce.PurchaseRecord
import io.horizontalsystems.walletkit.modules.send.v2.SendRecipientPage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.math.BigDecimal

private fun currentProfile(walletId: String): Boolean {
    val account = App.accountManager.activeAccount ?: return false
    return !App.lockGate.isLocked && App.userManager.getUserLevel() == 0 && account.id == walletId &&
        account.type is AccountType.Mnemonic && !account.isWatchAccount
}

internal fun openPurchases(
    navigation: HSNavigation,
    walletId: String,
    scan: String? = null,
    order: PurchaseRecord? = null,
) {
    // QRScannerActivity can finish behind the unlock overlay.
    App.lockGate.requireUnlocked {
        if (currentProfile(walletId) && !App.balanceHiddenManager.balanceHidden) {
            navigation.slideFromRight(
                PurchasesPage(walletId, scan, initialOrderId = order?.orderId, initialOrigin = order?.origin)
            )
        }
    }
}

/** Handoff only. The regular wallet flow still validates and asks for payment confirmation. */
internal suspend fun openPaidOncePayment(
    navigation: HSNavigation,
    walletId: String,
    address: String,
    zatoshis: Long,
): Boolean {
    val wallet = App.walletManager.activeWallets.singleOrNull {
        it.account.id == walletId && it.token.blockchainType == BlockchainType.Zcash
    } ?: return false
    val adapter = App.adapterManager.getAdapterForWallet<IAdapter>(wallet) as? PurchaseReceiver
    val eligible = currentProfile(walletId) && PurchaseEntry.possibleInvoice(address, zatoshis)
    val reviewed = eligible && adapter != null && validReceiver(adapter, address)
    val ready = reviewed && currentProfile(walletId) && App.adapterManager.getAdapterForWallet<IAdapter>(wallet) === adapter
    if (ready) {
        navigation.slideFromRight(SendRecipientPage(wallet, address, BigDecimal.valueOf(zatoshis, 8)))
    }
    return ready
}

private suspend fun validReceiver(adapter: PurchaseReceiver, address: String): Boolean =
    try {
        withContext(Dispatchers.IO) { adapter.isOrchardInvoice(address) }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        false
    }
