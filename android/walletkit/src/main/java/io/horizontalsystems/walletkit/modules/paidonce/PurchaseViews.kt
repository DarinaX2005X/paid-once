package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.horizontalsystems.designkit.components.HSInput
import io.horizontalsystems.designkit.components.InputType
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
internal fun PurchaseLibrary(ui: PurchasesUiState) {
    if (ui.items.isEmpty() && !ui.busy) {
        Box(Modifier.fillMaxWidth().padding(vertical = 28.dp), contentAlignment = Alignment.Center) {
            PurchaseStubs(94)
        }
        PurchaseTitle(stringResource(R.string.po_empty))
        PurchaseHint(R.string.po_empty_body)
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            ui.items.forEachIndexed { index, item ->
                SavedPurchase(item, "item_$index", enabled = !ui.busy) {
                    ui.selected = item
                    ui.go(PurchaseScreen.Detail)
                }
            }
        }
    }
    PurchaseHint(R.string.po_local)
}

@Composable
internal fun PurchaseInput(ui: PurchasesUiState) {
    PurchaseHint(R.string.po_paste_body)
    HSInput(
        value = ui.input,
        onValueChange = { if (it.text.length <= 1024) ui.input = it },
        type = InputType.Area,
        enabled = !ui.busy,
        minLines = 3,
        maxLines = 6,
        hint = stringResource(R.string.po_link),
        textFieldModifier = Modifier.testTag(TestTags.purchasesElement("input")),
    )
}

@Composable
internal fun PurchaseResult(ui: PurchasesUiState) {
    Box(Modifier.fillMaxWidth().padding(vertical = 24.dp), contentAlignment = Alignment.Center) {
        PurchaseStubs(72)
    }
    PurchaseTitle(stringResource(ui.result), "result")
    val record = ui.selected
    if (record != null) PurchaseSummary(record)
    when (ui.result) {
        R.string.po_saved -> PurchaseHint(
            if (record?.network == "sandbox") R.string.po_sandbox_body else R.string.po_saved_body
        )
        R.string.po_approved -> PurchaseHint(R.string.po_approved_body)
        R.string.po_declined -> PurchaseHint(R.string.po_declined_body)
        R.string.po_declined_local -> PurchaseHint(R.string.po_declined_offline)
    }
}

@Composable
internal fun PurchaseDetails(ui: PurchasesUiState, record: PurchaseRecord) {
    PurchaseSummary(record)
    if (!ui.secured && record.network == "sandbox") PurchaseHint(R.string.po_unlocked)
    if (record.hasSession()) PurchaseHint(R.string.po_session_cap_info)
    if (record.status == "binding") {
        PurchaseHint(R.string.po_check_enroll)
    } else if (record.status != "key_missing") {
        if (record.network == "sandbox" && record.status == "pending") PurchaseHint(R.string.po_sandbox_body)
        if (record.canPay()) PurchaseHint(R.string.po_paid_warning)
        PurchaseHint(R.string.po_refresh_body)
    }
}

@Composable
internal fun PurchaseSummary(item: PurchaseRecord) {
    PurchaseIdentity(item.title, item.origin)
    Column(Modifier.purchaseGroup()) {
        PurchasePair(R.string.po_status, stringResource(purchaseMessage(item.status)), "status")
        PurchasePair(R.string.po_access, terms(item.durationDays), "terms")
        item.entitlementEndsAt?.let { PurchasePair(R.string.po_date, dateText(it), "ends_at") }
        if (item.hasSession()) {
            item.sessionEndsAt?.let { PurchasePair(R.string.po_session_cap, dateText(it), "session") }
        }
        PurchasePair(R.string.po_amount, price(item.network, item.amountZat), "price")
        PurchasePair(R.string.po_order, item.orderId.takeLast(10), "order")
    }
    PurchaseHint(networkText(item.network), "network")
}

@Composable
internal fun SavedPurchase(
    item: PurchaseRecord,
    tag: String,
    enabled: Boolean,
    selected: Boolean = false,
    onClick: () -> Unit,
) {
    val colors = ComposeAppTheme.colors
    val typography = ComposeAppTheme.typography
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) colors.yellow20 else colors.lawrence)
            .testTag(TestTags.purchasesElement(tag))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        PurchaseStubs(38)
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(item.title, style = typography.headline2, color = colors.leah)
            Text(item.origin, style = typography.subhead, color = colors.leah.copy(alpha = 0.82f))
            Text(
                text = stringResource(purchaseMessage(item.status)) + " · " + item.orderId.takeLast(8),
                style = typography.captionSB,
                color = colors.leah.copy(alpha = 0.8f),
            )
        }
        Text(
            text = if (selected) stringResource(R.string.po_selected) else "›",
            style = if (selected) typography.captionSB else typography.title3,
            color = colors.jacob,
        )
    }
}

@Composable
private fun PurchaseStubs(side: Int) {
    val amber = ComposeAppTheme.colors.jacob
    val ink = ComposeAppTheme.colors.dark
    Canvas(Modifier.size(side.dp)) {
        val w = size.width
        val radius = CornerRadius(w * .08f)
        listOf(-17f, -3f, 13f).forEachIndexed { index, angle ->
            rotate(angle) {
                drawRoundRect(
                    color = amber.copy(alpha = (index + 1) / 3f),
                    topLeft = Offset(w * (.13f + .08f * index), w * .14f),
                    size = Size(w * .52f, w * .72f),
                    cornerRadius = radius
                )
                if (index == 2) {
                    repeat(3) { i ->
                        val y = (.33f + .11f * i) * w
                        drawLine(ink, Offset(w * .4f, y), Offset(w * (.69f - i * .045f), y), w * .035f)
                    }
                }
            }
        }
    }
}

@Composable
internal fun PurchaseIdentity(title: String, origin: String) {
    PurchaseTitle(title)
    Text(
        text = origin,
        modifier = Modifier.fillMaxWidth().testTag(TestTags.purchasesElement("origin")),
        style = ComposeAppTheme.typography.headline2,
        color = ComposeAppTheme.colors.leah,
        textAlign = TextAlign.Center,
    )
}

@Composable
internal fun PurchaseTitle(title: String, tag: String = "title") {
    Text(
        text = title,
        modifier = Modifier.fillMaxWidth().testTag(TestTags.purchasesElement(tag)),
        style = ComposeAppTheme.typography.title3,
        color = ComposeAppTheme.colors.leah,
        textAlign = TextAlign.Center,
    )
}

@Composable
internal fun PurchaseHint(textId: Int, tag: String? = null) {
    Text(
        text = stringResource(textId),
        modifier = if (tag == null) Modifier.fillMaxWidth() else Modifier.fillMaxWidth().testTag(TestTags.purchasesElement(tag)),
        style = ComposeAppTheme.typography.subhead,
        color = ComposeAppTheme.colors.leah.copy(alpha = .8f),
        textAlign = TextAlign.Center,
    )
}

@Composable
internal fun Modifier.purchaseGroup() = fillMaxWidth()
    .clip(RoundedCornerShape(16.dp))
    .background(ComposeAppTheme.colors.lawrence)
    .padding(horizontal = 14.dp, vertical = 8.dp)

@Composable
internal fun PurchasePair(label: Int, value: String, tag: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = stringResource(label),
            modifier = Modifier.weight(.85f),
            color = ComposeAppTheme.colors.leah.copy(alpha = .76f),
            style = ComposeAppTheme.typography.subhead,
        )
        Text(
            text = value,
            modifier = Modifier.weight(1.15f).testTag(TestTags.purchasesElement(tag)),
            color = ComposeAppTheme.colors.leah,
            style = ComposeAppTheme.typography.subheadSB,
            textAlign = TextAlign.End,
        )
    }
}

internal fun dateText(at: Long): String = Instant.ofEpochMilli(at)
    .atZone(ZoneId.systemDefault())
    .format(DateTimeFormatter.ofPattern("MMM d, yyyy · HH:mm", Locale.US))

internal fun networkText(network: String) =
    if (network == "sandbox") R.string.po_sandbox else R.string.po_testnet

@Composable
internal fun terms(days: Int?): String = if (days == null) {
    stringResource(R.string.po_permanent)
} else {
    stringResource(R.string.po_days, days)
}

@Composable
internal fun price(network: String, amount: String): String {
    val coins = amount.toBigDecimalOrNull()?.movePointLeft(8)?.stripTrailingZeros()?.toPlainString() ?: "—"
    return stringResource(if (network == "sandbox") R.string.po_sandbox_amount else R.string.po_testnet_amount, coins)
}

