package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.luminance
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
internal fun PurchaseIdentity(title: String, origin: String, sku: String) {
    val colors = ComposeAppTheme.colors
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        PurchaseSellerMark(origin, sku, Modifier.size(52.dp))
        Text(
            text = sellerName(origin, sku),
            modifier = Modifier.testTag(TestTags.purchasesElement("seller")),
            style = ComposeAppTheme.typography.headline1,
            color = colors.leah,
        )
        Text(
            text = origin,
            modifier = Modifier.fillMaxWidth().testTag(TestTags.purchasesElement("origin")),
            style = ComposeAppTheme.typography.subheadB,
            color = if (colors.tyler.luminance() < .5f) colors.jacob else colors.leah,
            textAlign = TextAlign.Center,
        )
        Text(
            text = title,
            modifier = Modifier.testTag(TestTags.purchasesElement("title")),
            style = ComposeAppTheme.typography.body,
            color = colors.leah,
            textAlign = TextAlign.Center,
        )
    }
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
internal fun Modifier.purchaseGroup(): Modifier {
    val surface = ComposeAppTheme.colors.lawrence
    val outside = ComposeAppTheme.colors.tyler
    return fillMaxWidth()
        .clip(RoundedCornerShape(16.dp))
        .background(surface)
        .drawBehind {
            drawCircle(outside, 6.dp.toPx(), Offset(0f, size.height / 2))
            drawCircle(outside, 6.dp.toPx(), Offset(size.width, size.height / 2))
        }
        .padding(horizontal = 16.dp, vertical = 6.dp)
}

@Composable
internal fun PurchasePair(label: Int, value: String, tag: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 7.dp),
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
