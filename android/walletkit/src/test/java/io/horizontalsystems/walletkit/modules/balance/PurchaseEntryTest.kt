package io.horizontalsystems.walletkit.modules.balance

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PurchaseEntryTest {
    @Test fun reservedNamespaceDoesNotFallThroughToPayment() {
        assertTrue(PurchaseEntry.handles("paidonce:v1:http://127.0.0.1:4211/paid-once/v1/q"))
        assertTrue(PurchaseEntry.handles("PAIDONCE:v2:lightning:lnurl"))
        assertTrue(PurchaseEntry.handles("  paidonce:?lightning=x"))
        assertTrue(PurchaseEntry.handles("paidonce:"))
        assertFalse(PurchaseEntry.handles("zcash:utest1"))
        assertFalse(PurchaseEntry.handles("https://example.org/paidonce:"))
    }

    @Test fun denyMainnetTransparentAndNonpositiveAmountsBeforeNativeValidation() {
        assertFalse(PurchaseEntry.possibleInvoice("u1mainnet", 1))
        assertFalse(PurchaseEntry.possibleInvoice("tmTest", 1))
        assertFalse(PurchaseEntry.possibleInvoice("utest1xxx", 0))
        assertFalse(PurchaseEntry.possibleInvoice("utest1xxx", -1))
        assertFalse(PurchaseEntry.possibleInvoice("utest1xxx", Long.MAX_VALUE))
        assertTrue(PurchaseEntry.possibleInvoice("utest1xxx", 200000))
    }
}
