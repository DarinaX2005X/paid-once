package io.horizontalsystems.walletkit.modules.paidonce

import android.os.Build
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import io.horizontalsystems.walletkit.R
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

internal suspend fun verifyPurchaseOwner(activity: FragmentActivity) = suspendCancellableCoroutine<Unit> { continuation ->
    val executor = ContextCompat.getMainExecutor(activity)
    val prompt = BiometricPrompt(activity, executor, object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
            if (continuation.isActive) continuation.resume(Unit)
        }

        override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
            if (continuation.isActive) continuation.resumeWithException(PaidOnceException("auth_cancel"))
        }
    })
    val options = BiometricPrompt.PromptInfo.Builder()
        .setTitle(activity.getString(R.string.po_auth))
        .setDescription(activity.getString(R.string.po_verify))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        options.setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)
    } else {
        @Suppress("DEPRECATION")
        options.setDeviceCredentialAllowed(true)
    }
    continuation.invokeOnCancellation { executor.execute { prompt.cancelAuthentication() } }
    prompt.authenticate(options.build())
}

internal fun purchaseMessage(code: String): Int = when (code) {
    "active" -> R.string.po_active
    "pending" -> R.string.po_pending
    "binding" -> R.string.po_binding
    "revoked" -> R.string.po_revoked
    "ended", "expired" -> R.string.po_expired
    "refund", "refunded" -> R.string.po_refund
    "suspended" -> R.string.po_suspended
    else -> purchaseError(code)
}

private fun purchaseError(code: String): Int = when (code) {
    "auth_cancel" -> R.string.po_auth_cancel
    "authentication_required" -> R.string.po_auth_required
    "wrong_wallet", "unauthorized" -> R.string.po_wrong_wallet
    "key_missing" -> R.string.po_missing
    "unknown_issuer" -> R.string.po_unknown
    else -> requestError(code)
}

private fun requestError(code: String): Int = when (code) {
    "request_expired" -> R.string.po_timeout
    "invalid_request" -> R.string.po_invalid
    "invalid_invoice" -> R.string.po_invoice
    "storage_error" -> R.string.po_storage
    "unavailable" -> R.string.po_unavailable
    "conflict", "replay" -> R.string.po_conflict
    "no_send" -> R.string.po_no_send
    else -> R.string.po_denied
}
