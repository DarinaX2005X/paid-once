package io.horizontalsystems.walletkit.modules.paidonce

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.horizontalsystems.walletkit.BuildConfig
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.core.App
import io.horizontalsystems.walletkit.core.managers.ActiveAccountState
import io.horizontalsystems.walletkit.core.utils.ModuleField
import io.horizontalsystems.walletkit.modules.nav3.HSNavigation
import io.horizontalsystems.walletkit.modules.nav3.HSPage
import io.horizontalsystems.walletkit.modules.qrscanner.QRScannerActivity
import io.horizontalsystems.walletkit.uiv3.components.HSScaffold
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import kotlinx.serialization.Transient

@Serializable
data class PurchasesPage(
    val walletId: String,
    @Transient val scan: String? = null,
    @Transient val initialOrderId: String? = null,
    @Transient val initialOrigin: String? = null,
) : HSPage(screenshotEnabled = BuildConfig.DEBUG) {
    override fun contentKey() = "PurchasesPage-" + uuid
    override fun toString() = "PurchasesPage(redacted)"

    @Composable
    override fun GetContent(navigation: HSNavigation) {
        val locked by App.pinComponent.isLockedFlow.collectAsStateWithLifecycle()
        val level by App.userManager.currentUserLevelFlow.collectAsStateWithLifecycle()
        val hidden by App.balanceHiddenManager.balanceHiddenFlow.collectAsStateWithLifecycle()
        val profile by App.accountManager.activeAccountStateFlow.collectAsStateWithLifecycle(
            initialValue = ActiveAccountState.NotLoaded
        )
        val context = LocalContext.current
        val activity = remember(context) { context.hostActivity() }
        val scope = rememberCoroutineScope()
        val ui = remember(walletId, activity) {
            PurchasesUiState(walletId, activity, scope, navigation)
        }

        val visibleProfile = level == 0 && (profile as? ActiveAccountState.ActiveAccount)?.account?.id == walletId
        if (!locked && !hidden && visibleProfile) {
            PurchasesScreen(ui, this)
        } else {
            HSScaffold(title = stringResource(R.string.po_library), onBack = navigation::removeLastOrNull) {
                PurchaseHint(if (hidden && level == 0) R.string.po_hidden else R.string.po_wrong_wallet)
            }
        }
    }
}

private tailrec fun Context.hostActivity(): FragmentActivity = when (this) {
    is FragmentActivity -> this
    is ContextWrapper -> baseContext.hostActivity()
    else -> error("Wallet host unavailable")
}

@Composable
private fun PurchasesScreen(ui: PurchasesUiState, page: PurchasesPage) {
    val context = LocalContext.current
    val scanner = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            result.data?.getStringExtra(ModuleField.SCAN_ADDRESS)?.let(ui::inspect)
        }
    }
    val scan = {
        scanner.launch(QRScannerActivity.getScanQrIntent(context, showPasteButton = true))
    }

    LaunchedEffect(ui) { ui.enter(page) }
    val request = ui.request
    LaunchedEffect(request) {
        if (request != null) {
            delay((request.expiresAt - System.currentTimeMillis()).coerceAtLeast(0L))
            ui.expire(request)
        }
    }
    BackHandler(enabled = ui.screen != PurchaseScreen.Library || ui.busy, onBack = ui::back)
    HSScaffold(
        title = stringResource(ui.header),
        onBack = ui::back,
        bottomBar = { PurchaseActions(ui, scan) },
    ) {
        key(ui.screen) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                PurchaseBody(ui)
            }
        }
    }
}

@Composable
private fun PurchaseBody(ui: PurchasesUiState) {
    when (ui.screen) {
        PurchaseScreen.Library -> PurchaseLibrary(ui)
        PurchaseScreen.Paste -> PurchaseInput(ui)
        PurchaseScreen.Review -> ui.request?.let { PurchaseReview(ui, it) }
        PurchaseScreen.Finish -> ui.selected?.let { FinishInBrowser(ui, it) }
        PurchaseScreen.Detail -> ui.selected?.let { PurchaseDetails(ui, it) }
        PurchaseScreen.Result -> PurchaseResult(ui)
        PurchaseScreen.Payment -> ui.selected?.let {
            PurchaseSummary(it)
            PurchaseHint(R.string.po_pay_body)
        }
        PurchaseScreen.End -> ui.selected?.let {
            PurchaseSummary(it)
            PurchaseHint(R.string.po_end_body)
        }
    }
}
