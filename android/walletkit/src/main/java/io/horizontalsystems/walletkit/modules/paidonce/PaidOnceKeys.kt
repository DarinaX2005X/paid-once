package io.horizontalsystems.walletkit.modules.paidonce

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import io.horizontalsystems.walletkit.BuildConfig
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.UUID
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

internal class PaidOnceKeys(context: Context) {
    private val keyguard = context.getSystemService(KeyguardManager::class.java)
    private val store by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }

    fun generate(network: String): String {
        val alias = "paidonce.sign." + UUID.randomUUID()
        val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_SHA256)

        if (keyguard.isDeviceSecure) {
            spec.setUserAuthenticationRequired(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                spec.setUserAuthenticationParameters(
                    30, KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
                )
            } else {
                @Suppress("DEPRECATION")
                spec.setUserAuthenticationValidityDurationSeconds(30)
            }
        } else {
            ensurePurchase(BuildConfig.DEBUG && network == "sandbox", "authentication_required")
        }

        KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").apply {
            initialize(spec.build())
            generateKeyPair()
        }
        return alias
    }

    fun exists(alias: String) = store.containsAlias(alias)

    fun publicKey(alias: String): ECPublicKey =
        store.getCertificate(alias)?.publicKey as? ECPublicKey ?: throw PaidOnceException("key_missing")

    fun privateKey(alias: String): PrivateKey =
        store.getKey(alias, null) as? PrivateKey ?: throw PaidOnceException("key_missing")

    fun storageKey(alias: String, create: Boolean): SecretKey {
        val key = store.getKey(alias, null) as? SecretKey
        if (key != null) return key
        ensurePurchase(create, "key_missing")
        val spec = KeyGenParameterSpec.Builder(
            alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(spec)
            generateKey()
        }
    }
}
