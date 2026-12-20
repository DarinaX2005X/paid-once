package io.horizontalsystems.walletkit.chain.zcash

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Source checks complement the pinger, protocol and real-device tests. */
class PaidOnceIsolationTest {
    private val root = File("..")
    private val shared = File(root, "walletkit/src/main/java/io/horizontalsystems/walletkit")

    @Test fun onlyRegisterZcashAndNeverSelectMainnet() {
        val app = File(root, "app/src/main/java/io/horizontalsystems/bankwallet/MainApp.kt").readText()
        val registrations = app.lines().filter { it.contains("ChainRegistry.register(") }
        assertTrue(registrations.single().contains("ZcashChainPlugin("))
        File("src/main/java").walkTopDown().filter { it.extension == "kt" }.forEach {
            assertFalse(it.name, it.readText().contains("ZcashNetwork.Mainnet"))
        }
        val manager = File(shared, "core/managers/ZcashLightWalletEndpointManager.kt").readText()
        assertTrue(manager.contains("https://testnet.zec.rocks:443"))
        assertFalse(manager.contains("https://zec.rocks:443"))
        val send = File(shared, "modules/balance/PurchaseNavigation.kt").readText()
        assertTrue(send.contains("adapter.isOrchardInvoice(address)"))
        assertTrue(send.contains("SendRecipientPage("))
        assertFalse(send.contains("sendProposal("))
    }

    @Test fun cleartextIsDebugLoopbackOnly() {
        val main = File(root, "walletkit/src/main/res/xml/network_security_config.xml").readText()
        val debug = File(root, "app/src/debug/res/xml/network_security_config.xml").readText()
        assertFalse(main.contains("cleartextTrafficPermitted=\"true\""))
        assertTrue(debug.contains("base-config cleartextTrafficPermitted=\"false\""))
        val hosts = Regex(">([^<>]+)</domain>").findAll(debug).map { it.groupValues[1] }.toSet()
        assertTrue(hosts == setOf("localhost", "127.0.0.1"))
    }
}
