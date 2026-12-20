package io.horizontalsystems.walletkit.core.chain

/** Implemented by the testnet adapter. No string prefix can establish the actual receiver set. */
interface PurchaseReceiver {
    suspend fun isOrchardInvoice(address: String): Boolean
}
