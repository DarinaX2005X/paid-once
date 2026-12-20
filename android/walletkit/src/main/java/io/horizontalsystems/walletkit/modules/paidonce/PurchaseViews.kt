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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.horizontalsystems.designkit.components.HSInput
import io.horizontalsystems.designkit.components.InputType
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags

@Composable
internal fun PurchaseLibrary(ui: PurchasesUiState) {
    if (ui.items.isEmpty() && !ui.busy) {
        Box(Modifier.fillMaxWidth().padding(vertical = 28.dp), contentAlignment = Alignment.Center) {
            PurchaseStubs(94)
        }
        PurchaseTitle(stringResource(R.string.po_empty))
        PurchaseHint(R.string.po_empty_body)
    } else {
        PurchaseLibraryRows(ui)
    }
    PurchaseHint(R.string.po_local)
}

@Composable
internal fun PurchaseInput(ui: PurchasesUiState) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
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
}

@Composable
internal fun PurchaseResult(ui: PurchasesUiState) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val record = ui.selected
        if (record == null) {
            Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                PurchaseStubs(64)
            }
        }
        PurchaseTitle(stringResource(ui.result), "result")
        when (ui.result) {
            R.string.po_saved -> PurchaseHint(
                if (record?.network == "sandbox") R.string.po_sandbox_body else R.string.po_saved_body
            )
            R.string.po_approved -> PurchaseHint(R.string.po_approved_body)
            R.string.po_declined -> PurchaseHint(R.string.po_declined_body)
            R.string.po_declined_local -> PurchaseHint(R.string.po_declined_offline)
        }
        if (record != null) PurchaseSummary(record)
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
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        PurchaseIdentity(item.title, item.origin, item.sku)
        Column(Modifier.purchaseGroup()) {
            PurchasePair(R.string.po_status, stringResource(purchaseMessage(item.displayStatus(System.currentTimeMillis()))), "status")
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
}

@Composable
internal fun SavedPurchase(
    item: PurchaseRecord,
    tag: String,
    enabled: Boolean,
    selected: Boolean = false,
    now: Long = System.currentTimeMillis(),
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
            .padding(horizontal = 12.dp, vertical = 15.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        PurchaseSellerMark(item.origin, item.sku, Modifier.size(42.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(sellerName(item.origin, item.sku), style = typography.headlineB, color = colors.leah)
            Text(item.title, style = typography.subhead, color = colors.leah.copy(alpha = .82f))
            if (tag.startsWith("match_")) {
                Text(item.orderId.takeLast(8), style = typography.caption, color = colors.leah.copy(alpha = .78f))
            }
        }
        Text(
            text = if (selected) stringResource(R.string.po_selected) else purchaseTerm(item, now),
            modifier = Modifier.widthIn(max = 90.dp).testTag(TestTags.purchasesElement(tag + "_term")),
            style = typography.captionSB,
            textAlign = TextAlign.End,
            color = when (item.displayStatus(now)) {
                "active" -> colors.leah
                "pending", "binding" -> colors.jacob
                else -> colors.lucian
            },
        )
        Text("›", style = typography.headline1, color = colors.leah.copy(alpha = .62f))
    }
}

@Composable
internal fun PurchaseStubs(side: Int) {
    val amber = ComposeAppTheme.colors.jacob
    val ink = ComposeAppTheme.colors.dark
    Canvas(Modifier.size(side.dp)) {
        val w = size.width
        val radius = CornerRadius(w * .08f)
        val paper = Size(w * .52f, w * .72f)
        val edge = Brush.verticalGradient(
            listOf(Color(0xFFFFF2C9), Color(0x7CFFCE67), Color(0x1AFEB745)),
            startY = w * .14f, endY = w * .81f
        )
        val faces = listOf(
            listOf(Color(0xFFAB8852), Color(0xFF614419)),
            listOf(Color(0xFFE3B963), Color(0xFF916420)),
            listOf(Color(0xFFFFEBA4), Color(0xFFFFD04A), amber)
        )
        listOf(-17f, -3f, 13f).forEachIndexed { index, angle ->
            rotate(angle) {
                val corner = Offset(w * (.13f + .08f * index), w * .14f)
                drawRoundRect(
                    brush = Brush.linearGradient(faces[index], corner, corner + Offset(w * .32f, w * .65f)),
                    topLeft = corner,
                    size = paper,
                    cornerRadius = radius
                )
                drawRoundRect(edge, corner, paper, radius, style = Stroke(width = w * .014f))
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
