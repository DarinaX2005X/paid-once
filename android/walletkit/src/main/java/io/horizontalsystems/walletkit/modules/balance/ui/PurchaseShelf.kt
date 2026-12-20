package io.horizontalsystems.walletkit.modules.balance.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Icon
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import io.horizontalsystems.designkit.components.ButtonVariant
import io.horizontalsystems.designkit.components.HSButton
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.core.App
import io.horizontalsystems.walletkit.core.managers.ActiveAccountState
import io.horizontalsystems.walletkit.modules.balance.openPurchases
import io.horizontalsystems.walletkit.modules.nav3.HSNavigation
import io.horizontalsystems.walletkit.modules.paidonce.PaidOnceClient
import io.horizontalsystems.walletkit.modules.paidonce.PaidOnceException
import io.horizontalsystems.walletkit.modules.paidonce.PurchaseRecord
import io.horizontalsystems.walletkit.modules.paidonce.PurchaseSellerMark
import io.horizontalsystems.walletkit.modules.paidonce.PurchaseStubs
import io.horizontalsystems.walletkit.modules.paidonce.purchaseTerm
import io.horizontalsystems.walletkit.modules.paidonce.sellerName
import io.horizontalsystems.walletkit.uiv3.TestTags
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun PurchaseShelf(
    walletId: String,
    navigation: HSNavigation,
    balanceHidden: Boolean,
    onScan: () -> Unit,
) {
    val locked by App.pinComponent.isLockedFlow.collectAsState()
    val level by App.userManager.currentUserLevelFlow.collectAsState()
    val hidden by App.balanceHiddenManager.balanceHiddenFlow.collectAsState()
    val current by App.accountManager.activeAccountStateFlow.collectAsState(ActiveAccountState.NotLoaded)
    val account = (current as? ActiveAccountState.ActiveAccount)?.account
    if (locked || level != 0 || account?.id != walletId) return

    key(walletId) {
        val historyHidden = balanceHidden || hidden
        val open = { openPurchases(navigation, walletId) }
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            PurchaseCover(historyHidden, onOpen = open)
            if (!historyHidden) {
                RecentOrders(walletId, navigation)
                HSButton(
                    title = stringResource(R.string.PaidOnce_SaveNew),
                    icon = painterResource(R.drawable.scan_24),
                    modifier = Modifier.padding(top = 12.dp).fillMaxWidth().testTag(TestTags.purchasesElement("save_new")),
                    variant = ButtonVariant.Secondary,
                    onClick = onScan,
                )
            }
        }
    }
}

@Composable
private fun RecentOrders(walletId: String, navigation: HSNavigation) {
    // Do not rememberSaveable any order data. The library is read locally only while
    // this profile is visible and the Balance page is in the foreground.
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var records by remember(walletId) { mutableStateOf(emptyList<PurchaseRecord>()) }
    LifecycleResumeEffect(walletId) {
        val job = scope.launch {
            records = try {
                PaidOnceClient(context, walletId).library().take(3)
            } catch (_: PaidOnceException) {
                // Leave diagnosis to the full library without exposing storage state here.
                emptyList()
            }
        }
        onPauseOrDispose {
            job.cancel()
            records = emptyList()
        }
    }
    if (records.isNotEmpty()) {
        val now by produceState(System.currentTimeMillis()) {
            while (true) {
                delay(30_000L)
                value = System.currentTimeMillis()
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            BalanceSectionTitle(
                title = stringResource(R.string.PaidOnce_Recent),
                action = stringResource(R.string.PaidOnce_ViewAll),
                tag = TestTags.purchasesElement("all"),
                onClick = { openPurchases(navigation, walletId) },
            )
            records.forEachIndexed { index, item ->
                RecentOrder(
                    item = item,
                    term = purchaseTerm(item, now),
                    index = index,
                    onClick = { openPurchases(navigation, walletId, order = item) },
                )
            }
        }
    }
}

@Composable
private fun PurchaseCover(hidden: Boolean, onOpen: () -> Unit) {
    val shape = RoundedCornerShape(21.dp)
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 82.dp)
            .clip(shape)
            .engravedSurface()
            .border(1.dp, Brush.linearGradient(listOf(Color(0xFF8C6415), Color(0xFF533D17), Color(0xFF816323))), shape)
            .testTag(TestTags.purchasesElement("open"))
            .clickable(enabled = !hidden, role = Role.Button, onClick = onOpen)
            .padding(start = 9.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PurchaseStubs(58)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = stringResource(R.string.PaidOnce_Entry),
                style = ComposeAppTheme.typography.headline1,
                color = Color(0xFFFFFAF0),
            )
            Text(
                text = stringResource(if (hidden) R.string.PaidOnce_Hidden else R.string.PaidOnce_Hint),
                style = ComposeAppTheme.typography.subhead,
                color = Color(0xFFFFD779),
            )
        }
        Icon(
            painter = painterResource(if (hidden) R.drawable.eye_off_24 else R.drawable.arrow_b_right_24),
            tint = Color(0xFFFFC447),
            contentDescription = null,
        )
    }
}

private fun Modifier.engravedSurface() = drawWithCache {
    val fill = Brush.horizontalGradient(listOf(Color(0xFF3C2D11), Color(0xFF211C14), Color(0xFF302611)))
    val center = Offset(size.width * 1.04f, size.height * 1.45f)
    val gold = Color(0xFFFFCB57)
    val line = Stroke(width = .65.dp.toPx())
    val step = 4.6.dp.toPx()
    val glow = Brush.radialGradient(
        listOf(gold.copy(alpha = .2f), Color.Transparent),
        center = Offset(35.dp.toPx(), 0f),
        radius = size.height,
    )
    onDrawBehind {
        drawRect(fill)
        drawRect(glow)
        repeat(38) { index ->
            drawCircle(
                color = gold.copy(alpha = .15f * (1f - index / 38f)),
                radius = (index + 1) * step,
                center = center,
                style = line,
            )
        }
    }
}

@Composable
private fun RecentOrder(item: PurchaseRecord, term: String, index: Int, onClick: () -> Unit) {
    val colors = ComposeAppTheme.colors
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 64.dp)
            .clip(RoundedCornerShape(15.dp))
            .background(colors.lawrence)
            .testTag(TestTags.purchasesElement("recent_$index"))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 11.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        PurchaseSellerMark(item.origin, item.sku, Modifier.size(38.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = sellerName(item.origin, item.sku),
                style = ComposeAppTheme.typography.headline2,
                color = colors.leah,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = item.title,
                style = ComposeAppTheme.typography.subheadR.copy(fontSize = 13.sp),
                color = colors.leah.copy(alpha = .8f),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Text(
            text = term,
            modifier = Modifier.widthIn(max = 96.dp),
            style = ComposeAppTheme.typography.captionSB,
            color = colors.leah,
            textAlign = TextAlign.End,
        )
        Icon(
            painter = painterResource(R.drawable.arrow_b_right_24),
            modifier = Modifier.size(16.dp),
            contentDescription = null,
            tint = colors.leah.copy(alpha = .55f),
        )
    }
}
