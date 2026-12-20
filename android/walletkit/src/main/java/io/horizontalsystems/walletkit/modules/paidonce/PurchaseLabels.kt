package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
internal fun PurchaseIdentity(title: String, origin: String) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        PurchaseTitle(title)
        Text(
            text = origin,
            modifier = Modifier.fillMaxWidth().testTag(TestTags.purchasesElement("origin")),
            style = ComposeAppTheme.typography.headline2,
            color = ComposeAppTheme.colors.leah,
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
