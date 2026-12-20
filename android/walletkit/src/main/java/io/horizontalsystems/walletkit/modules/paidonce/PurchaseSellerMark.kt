package io.horizontalsystems.walletkit.modules.paidonce

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.horizontalsystems.walletkit.R

// Display names and artwork are locally curated. A remote title or a lookalike host
// never selects an icon. New sellers keep their literal origin until explicitly added.
internal fun knownSeller(origin: String, sku: String): Int? = when {
    origin == "http://127.0.0.1:4211" && sku == "alpine-echoes" -> R.string.po_fieldwork
    origin == "http://localhost:4232" && sku == "reading-pass" -> R.string.po_folio
    else -> null
}

@Composable
internal fun sellerName(origin: String, sku: String): String {
    val name = knownSeller(origin, sku)
    return if (name == null) origin else stringResource(name)
}

@Composable
internal fun PurchaseSellerMark(origin: String, sku: String, modifier: Modifier = Modifier) {
    val name = knownSeller(origin, sku)
    Canvas(modifier.size(44.dp)) {
        val colors = when (name) {
            R.string.po_fieldwork -> listOf(Color(0xFFFF9D54), Color(0xFFFF702D))
            R.string.po_folio -> listOf(Color(0xFFDBF6EA), Color(0xFFBEE2D7))
            else -> listOf(Color(0xFFFFD873), Color(0xFFFFB700))
        }
        drawRoundRect(Brush.linearGradient(colors), cornerRadius = CornerRadius(size.minDimension * .28f))
        scale(size.minDimension / 48f, pivot = Offset.Zero) {
            when (name) {
                R.string.po_fieldwork -> fieldworkMountains()
                R.string.po_folio -> folioInitial()
                else -> {
                    drawLine(Color.Black, Offset(13f, 19f), Offset(35f, 19f), 3f, StrokeCap.Round)
                    drawLine(Color.Black, Offset(13f, 28f), Offset(27f, 28f), 3f, StrokeCap.Round)
                }
            }
        }
    }
}

private fun DrawScope.fieldworkMountains() {
    val ridge = Path().apply {
        moveTo(6.8f, 34f)
        lineTo(19.2f, 12.6f)
        lineTo(25.8f, 23.7f)
        moveTo(16.5f, 34f)
        lineTo(29.7f, 11.6f)
        lineTo(42f, 34f)
        close()
        moveTo(25f, 34f)
        lineTo(31f, 24f)
    }
    drawPath(ridge, Color(0xFF211D1A), style = Stroke(2.8f, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private fun DrawScope.folioInitial() {
    val letter = Path().apply {
        moveTo(12f, 9f)
        lineTo(36.4f, 9f)
        lineTo(37.1f, 18.1f)
        lineTo(35.5f, 18.1f)
        cubicTo(34f, 12f, 31.8f, 10.8f, 26f, 10.8f)
        lineTo(22.5f, 10.8f)
        lineTo(22.5f, 23.3f)
        lineTo(25f, 23.3f)
        cubicTo(28.7f, 23.3f, 29.7f, 22.4f, 30.4f, 18.9f)
        lineTo(32f, 18.9f)
        lineTo(32f, 30f)
        lineTo(30.4f, 30f)
        cubicTo(29.7f, 25.9f, 28.4f, 25.1f, 25f, 25.1f)
        lineTo(22.5f, 25.1f)
        lineTo(22.5f, 33.1f)
        cubicTo(22.5f, 36.4f, 23.3f, 36.8f, 27.8f, 37.2f)
        lineTo(27.8f, 39f)
        lineTo(12f, 39f)
        lineTo(12f, 37.2f)
        cubicTo(15.7f, 36.9f, 16.2f, 36.4f, 16.2f, 33.1f)
        lineTo(16.2f, 14.7f)
        cubicTo(16.2f, 11.7f, 15.8f, 11.1f, 12f, 10.7f)
        close()
    }
    drawPath(letter, Color(0xFF103D34))
}
