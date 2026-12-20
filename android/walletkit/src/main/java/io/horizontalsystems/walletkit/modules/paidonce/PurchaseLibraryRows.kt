package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId

private enum class PurchaseFilter(val title: Int) {
    All(R.string.po_all), Active(R.string.po_active), Inactive(R.string.po_inactive)
}

internal fun PurchaseRecord.displayStatus(now: Long): String =
    if (status == "active" && entitlementEndsAt != null && entitlementEndsAt <= now) "ended" else status

@Composable
internal fun purchaseTerm(item: PurchaseRecord, now: Long = System.currentTimeMillis()): String =
    when (val status = item.displayStatus(now)) {
        "active" -> timeLeft(item.entitlementEndsAt, now)
        "ended" -> stringResource(R.string.po_short_expired)
        "revoked" -> stringResource(R.string.po_short_revoked)
        "binding", "pending" -> stringResource(R.string.po_pending_short)
        "key_missing" -> stringResource(R.string.po_last_key)
        else -> stringResource(purchaseMessage(status))
    }

@Composable
private fun timeLeft(end: Long?, now: Long): String {
    if (end == null) return stringResource(R.string.po_permanent)
    val zone = ZoneId.systemDefault()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val until = Instant.ofEpochMilli(end).atZone(zone).toLocalDate()
    return when (val days = until.toEpochDay() - today.toEpochDay()) {
        0L -> stringResource(R.string.po_left_today)
        1L -> stringResource(R.string.po_left_one)
        else -> stringResource(R.string.po_left_days, days)
    }
}

@Composable
internal fun PurchaseLibraryRows(ui: PurchasesUiState) {
    val now by produceState(initialValue = System.currentTimeMillis()) {
        while (true) {
            delay(30_000L)
            value = System.currentTimeMillis()
        }
    }
    var filter by remember { mutableStateOf(PurchaseFilter.All) }
    val rows = ui.items.withIndex().filter { (_, record) ->
        val active = record.displayStatus(now) == "active"
        filter == PurchaseFilter.All || active == (filter == PurchaseFilter.Active)
    }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        PurchaseFilters(filter, onSelect = { filter = it })
        if (rows.isEmpty() && !ui.busy) {
            PurchaseHint(if (filter == PurchaseFilter.Active) R.string.po_none_active else R.string.po_none_inactive)
        }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            rows.forEach { (index, item) ->
                SavedPurchase(item, "item_$index", enabled = !ui.busy, now = now) {
                    ui.selected = item
                    ui.go(PurchaseScreen.Detail)
                }
            }
        }
    }
}

@Composable
private fun PurchaseFilters(selected: PurchaseFilter, onSelect: (PurchaseFilter) -> Unit) {
    val colors = ComposeAppTheme.colors
    Row(
        modifier = Modifier.fillMaxWidth().selectableGroup()
            .clip(RoundedCornerShape(17.dp)).background(colors.lawrence).padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PurchaseFilter.entries.forEach { filter ->
            val checked = selected == filter
            Text(
                text = stringResource(filter.title),
                modifier = Modifier.weight(1f)
                    .clip(RoundedCornerShape(13.dp))
                    .background(if (checked) colors.jacob else colors.transparent)
                    .testTag(TestTags.purchasesElement("filter_" + filter.name.lowercase()))
                    .selectable(checked, role = Role.Tab, onClick = { onSelect(filter) })
                    .heightIn(min = 42.dp)
                    .padding(vertical = 11.dp),
                style = ComposeAppTheme.typography.subheadB,
                textAlign = TextAlign.Center,
                color = if (checked) colors.dark else colors.leah.copy(alpha = .84f),
            )
        }
    }
}
