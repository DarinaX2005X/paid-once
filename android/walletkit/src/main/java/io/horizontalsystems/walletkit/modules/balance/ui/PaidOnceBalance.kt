package io.horizontalsystems.walletkit.modules.balance.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.Icon
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.horizontalsystems.designkit.components.HSLoader
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.modules.balance.TotalUIState
import io.horizontalsystems.walletkit.uiv3.TestTags

@Composable
internal fun WalletTotal(
    totalState: TotalUIState,
    balanceHidden: Boolean,
    loading: Boolean,
    networkAvailable: Boolean,
    onToggle: () -> Unit,
) {
    val colors = ComposeAppTheme.colors
    val type = ComposeAppTheme.typography
    val quantity = if (balanceHidden) "***" else totalState.primaryAmountStr
    val action = stringResource(if (balanceHidden) R.string.PaidOnce_Show else R.string.PaidOnce_Hide)
    Column(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 9.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(
            modifier = Modifier.testTag(TestTags.BALANCE_TOTAL)
                .clickable(role = Role.Button, onClickLabel = action, onClick = onToggle)
                .heightIn(min = 48.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = quantity,
                modifier = Modifier.weight(1f, fill = false).alignByBaseline(),
                style = type.title1.copy(fontSize = if (quantity.length > 9) 27.sp else 38.sp),
                textAlign = TextAlign.Center,
                color = colors.leah,
            )
            Text(
                text = stringResource(R.string.PaidOnce_Unit),
                style = type.headline1,
                color = colors.leah,
                modifier = Modifier.alignByBaseline(),
            )
            Icon(
                painter = painterResource(if (balanceHidden) R.drawable.eye_off_24 else R.drawable.eye_on_24),
                contentDescription = action,
                modifier = Modifier.size(21.dp),
                tint = colors.leah.copy(alpha = .7f),
            )
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = stringResource(R.string.PaidOnce_Chain),
                style = type.subhead,
                color = colors.leah.copy(alpha = .8f),
            )
            if (!networkAvailable) {
                Icon(
                    modifier = Modifier.size(17.dp),
                    painter = painterResource(R.drawable.globe_error_24),
                    contentDescription = stringResource(R.string.Hud_Text_NoInternet),
                    tint = colors.lucian,
                )
            } else if (loading) {
                HSLoader(modifier = Modifier.testTag(TestTags.BALANCE_SYNC_INDICATOR), size = 16.dp)
            }
        }
    }
}

@Composable
internal fun AssetsHeading(onAdd: () -> Unit) {
    BalanceSectionTitle(
        title = stringResource(R.string.PaidOnce_Assets),
        action = stringResource(R.string.Button_Add),
        modifier = Modifier.padding(horizontal = 16.dp),
        tag = TestTags.BALANCE_MANAGE_COINS,
        onClick = onAdd,
    )
}

@Composable
internal fun BalanceSectionTitle(
    title: String,
    action: String,
    tag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(top = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            text = title,
            modifier = Modifier.weight(1f),
            style = ComposeAppTheme.typography.headline2,
            color = ComposeAppTheme.colors.leah,
        )
        Text(
            text = action,
            modifier = Modifier.defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                .testTag(tag).clickable(role = Role.Button, onClick = onClick)
                .padding(vertical = 14.dp),
            style = ComposeAppTheme.typography.subheadSB.copy(lineHeight = 20.sp),
            textAlign = TextAlign.End,
            color = ComposeAppTheme.colors.jacob,
        )
    }
}
