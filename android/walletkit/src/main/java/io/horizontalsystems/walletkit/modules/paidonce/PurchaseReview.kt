package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags

@Composable
internal fun PurchaseReview(ui: PurchasesUiState, request: PurchaseRequest) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val save = request.purpose == "enroll"
        PurchaseIdentity(request.title, request.origin, request.sku)
        ComparisonCode(request.matchCode)
        PurchaseHint(R.string.po_match)
        PurchaseHint(if (save) R.string.po_save_intro else R.string.po_proof)
        if (!ui.secured && request.network == "sandbox") PurchaseHint(R.string.po_unlocked)
        if (!save) MatchingOrders(ui, request)
        Column(Modifier.purchaseGroup()) {
            PurchasePair(R.string.po_network, stringResource(networkText(request.network)), "network")
            PurchasePair(R.string.po_access, terms(request.durationDays), "terms")
            if (save) {
                PurchasePair(R.string.po_amount, price(request.network, request.amountZat), "price")
            } else {
                ui.selected?.entitlementEndsAt?.let { PurchasePair(R.string.po_date, dateText(it), "ends_at") }
            }
            PurchasePair(R.string.po_deadline, dateText(request.expiresAt), "deadline")
        }
    }
}

@Composable
private fun MatchingOrders(ui: PurchasesUiState, request: PurchaseRequest) {
    if (request.matches.isEmpty() || ui.selected?.status == "key_missing") PurchaseHint(R.string.po_missing)
    if (request.matches.size > 1) {
        PurchaseHint(R.string.po_many)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            request.matches.forEachIndexed { index, record ->
                SavedPurchase(record, "match_$index", enabled = !ui.busy, selected = record == ui.selected) {
                    ui.selected = record
                }
            }
        }
    }
}

@Composable
private fun ComparisonCode(code: String) {
    val accent = ComposeAppTheme.colors.jacob
    val background = ComposeAppTheme.colors.tyler
    Box(
        Modifier.fillMaxWidth().padding(horizontal = 38.dp)
            .clip(RoundedCornerShape(14.dp))
            .drawBehind {
                drawRect(accent)
                drawCircle(background, 6.dp.toPx(), Offset(size.width / 2, 0f))
                drawCircle(background, 6.dp.toPx(), Offset(size.width / 2, size.height))
            }
    ) {
        Text(
            text = code,
            modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp).testTag(TestTags.purchasesElement("code")),
            style = ComposeAppTheme.typography.title3.copy(fontSize = 30.sp, letterSpacing = 2.sp, fontFeatureSettings = "tnum"),
            color = ComposeAppTheme.colors.dark,
            textAlign = TextAlign.Center,
        )
    }
}
