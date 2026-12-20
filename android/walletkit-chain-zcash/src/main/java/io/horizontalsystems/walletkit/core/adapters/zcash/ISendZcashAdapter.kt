package io.horizontalsystems.walletkit.core.adapters.zcash

import cash.z.ecc.android.sdk.model.Proposal
import io.horizontalsystems.walletkit.core.chain.PurchaseReceiver
import java.math.BigDecimal

interface ISendZcashAdapter : PurchaseReceiver {
    val availableBalance: BigDecimal

    suspend fun validate(address: String): ZcashAdapter.ZCashAddressType
    suspend fun fee(amount: BigDecimal, address: String, memo: String): BigDecimal
    suspend fun proposeTransfer(amount: BigDecimal, address: String, memo: String): Proposal
    suspend fun sendProposal(proposal: Proposal): String?
}
