package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import io.horizontalsystems.designkit.theme.ComposeAppTheme
import io.horizontalsystems.walletkit.R
import io.horizontalsystems.walletkit.uiv3.TestTags
import kotlinx.coroutines.delay

@Composable
internal fun FinishInBrowser(ui: PurchasesUiState, record: PurchaseRecord) {
    val code = ui.orders.code
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { ui.orders.clearCode() }
    DisposableEffect(ui) {
        onDispose { ui.orders.clearCode() }
    }
    LaunchedEffect(code) {
        if (code != null) {
            delay((code.deadline - System.currentTimeMillis()).coerceAtLeast(0L))
            if (ui.orders.code === code) ui.orders.clearCode()
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
        PurchaseIdentity(record.title, record.origin, record.sku)
        val digits = code?.display(System.currentTimeMillis())
        if (code != null && digits != null) {
            Text(
                text = stringResource(R.string.po_finish_prompt, record.origin),
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                style = ComposeAppTheme.typography.headline2,
                color = ComposeAppTheme.colors.leah,
            )
            FinishDigits(digits)
            PurchaseHint(R.string.po_finish_warning)
            Column(Modifier.purchaseGroup()) {
                PurchasePair(R.string.po_deadline, dateText(code.deadline), "deadline")
            }
            PurchaseHint(R.string.po_finish_waiting)
        } else {
            PurchaseTitle(stringResource(R.string.po_code_hidden), "code_hidden")
            PurchaseHint(R.string.po_code_restart)
        }
    }
}

@Composable
private fun FinishDigits(digits: String) {
    val colors = ComposeAppTheme.colors
    val shape = RoundedCornerShape(20.dp)
    Text(
        text = digits,
        modifier = Modifier.fillMaxWidth()
            .border(2.dp, colors.jacob, shape)
            .background(colors.lawrence, shape)
            .padding(vertical = 22.dp)
            .testTag(TestTags.purchasesElement("finish_code")),
        style = ComposeAppTheme.typography.title3.copy(
            fontSize = 34.sp, letterSpacing = 2.sp, fontFeatureSettings = "tnum"
        ),
        color = if (colors.lawrence.luminance() < .5f) colors.jacob else colors.dark,
        textAlign = TextAlign.Center,
    )
}
