package io.horizontalsystems.walletkit.modules.paidonce

internal class PurchaseApproval(val record: PurchaseRecord, @Transient val code: FinishCode? = null) {
    override fun toString() = "PurchaseApproval(redacted)"
}

// Kept separately from PurchaseRecord so the persistence layer never sees the code.
internal class FinishCode(raw: String, val deadline: Long) {
    @Transient private val digits: CharArray

    init {
        ensurePurchase(raw.matches(Regex("[0-9]{8}")))
        digits = raw.toCharArray()
    }

    fun display(now: Long): String? {
        if (now >= deadline) clear()
        if (digits.first() == '\u0000') return null
        return digits.concatToString(0, 4) + " " + digits.concatToString(4, 8)
    }

    fun clear() = digits.fill('\u0000')

    override fun toString() = "FinishCode(redacted)"
}
