package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.horizontalsystems.designkit.components.ButtonVariant
import io.horizontalsystems.designkit.components.HSButton
import io.horizontalsystems.designkit.components.HSLoader
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags

@Composable
internal fun PurchaseActions(ui: PurchasesUiState, scan: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (ui.busy) {
            Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.Center) {
                HSLoader(size = 22.dp)
            }
        } else {
            ui.error?.let {
                Text(
                    text = stringResource(it),
                    modifier = Modifier.fillMaxWidth().testTag(TestTags.purchasesElement("error")),
                    textAlign = TextAlign.Center,
                    color = ComposeAppTheme.colors.lucian,
                    style = ComposeAppTheme.typography.subhead,
                )
            }
            PurchaseControls(ui, scan)
        }
    }
}

@Composable
private fun PurchaseControls(ui: PurchasesUiState, scan: () -> Unit) {
    when (ui.screen) {
        PurchaseScreen.Library -> {
            PurchaseButton("scan", R.string.po_scan, onClick = scan)
            PurchaseButton("paste", R.string.po_paste, onClick = { ui.go(PurchaseScreen.Paste) }, secondary = true)
        }
        PurchaseScreen.Paste -> PurchaseButton(
            "review",
            R.string.po_open,
            onClick = { ui.inspect(ui.input.text) },
            enabled = ui.input.text.isNotBlank()
        )
        PurchaseScreen.Review -> ReviewControls(ui)
        PurchaseScreen.Finish -> PurchaseButton(
            tag = "hide_code",
            label = if (ui.orders.code != null) R.string.po_hide_code else R.string.po_return,
            onClick = ui::library,
        )
        PurchaseScreen.Result -> {
            if (ui.selected != null) {
                PurchaseButton("details", R.string.po_details, onClick = { ui.go(PurchaseScreen.Detail) })
            }
            PurchaseButton("list", R.string.po_return, secondary = ui.selected != null, onClick = ui::library)
        }
        PurchaseScreen.Detail -> DetailControls(ui)
        PurchaseScreen.Payment -> {
            PurchaseButton("send", R.string.po_sending, onClick = ui.orders::payment)
            PurchaseButton("cancel", R.string.po_cancel, secondary = true, onClick = ui::back)
        }
        PurchaseScreen.End -> {
            PurchaseButton("confirm_end", R.string.po_end, onClick = ui.orders::end)
            PurchaseButton("cancel", R.string.po_cancel, secondary = true, onClick = ui::back)
        }
    }
}

@Composable
private fun ReviewControls(ui: PurchasesUiState) {
    val enroll = ui.request?.purpose == "enroll"
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PurchaseButton("decline", R.string.po_decline, ui.orders::decline, Modifier.weight(1f), secondary = true)
        PurchaseButton(
            tag = "approve",
            label = if (enroll) R.string.po_save else R.string.po_approve,
            modifier = Modifier.weight(1.3f),
            enabled = enroll || (ui.selected != null && ui.selected?.status != "key_missing"),
            onClick = ui.orders::approve
        )
    }
}

@Composable
private fun DetailControls(ui: PurchasesUiState) {
    val record = ui.selected ?: return
    if (record.status == "key_missing") {
        PurchaseButton("list", R.string.po_return, onClick = ui::library)
    } else {
        if (record.canPay()) {
            PurchaseButton("payment", R.string.po_pay, onClick = { ui.go(PurchaseScreen.Payment) })
        }
        PurchaseButton("refresh", R.string.po_refresh, secondary = record.canPay(), onClick = ui.orders::refresh)
        if (record.hasSession()) {
            PurchaseButton("end", R.string.po_end, onClick = { ui.go(PurchaseScreen.End) }, secondary = true)
        }
    }
}

@Composable
private fun PurchaseButton(
    tag: String,
    label: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    secondary: Boolean = false,
    enabled: Boolean = true,
) {
    HSButton(
        title = stringResource(label),
        modifier = modifier.fillMaxWidth().testTag(TestTags.purchasesElement(tag)),
        variant = if (secondary) ButtonVariant.Secondary else ButtonVariant.Primary,
        enabled = enabled,
        onClick = onClick,
    )
}

internal fun PurchaseRecord.canPay(): Boolean = status == "pending" &&
    network == "testnet" && receiver != null && (invoiceExpiresAt ?: 0L) > System.currentTimeMillis()

internal fun PurchaseRecord.hasSession() = sessionId != null && (sessionEndsAt ?: 0L) > System.currentTimeMillis()
