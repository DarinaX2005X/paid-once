package io.horizontalsystems.walletkit.modules.balance

/** Reserve the whole namespace, even if parsing will fail, before generic payment routing. */
internal object PurchaseEntry {
    fun handles(text: String): Boolean = text.trimStart().startsWith("paidonce:", ignoreCase = true)

    fun possibleInvoice(address: String, zatoshis: Long): Boolean =
        address.startsWith("utest1") && address.length <= 512 && zatoshis in 1..2_100_000_000_000_000L
}
