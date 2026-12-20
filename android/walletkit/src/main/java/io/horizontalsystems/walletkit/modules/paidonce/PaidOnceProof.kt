package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject
import org.bouncycastle.crypto.signers.StandardDSAEncoding
import org.bouncycastle.util.BigIntegers
import java.security.PrivateKey
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.util.Base64

internal object PaidOnceProof {
    private val base64 = Base64.getUrlEncoder().withoutPadding()

    fun publicJwk(key: ECPublicKey) = JsonObject().apply {
        addProperty("kty", "EC")
        addProperty("crv", "P-256")
        addProperty("x", base64.encodeToString(BigIntegers.asUnsignedByteArray(32, key.w.affineX)))
        addProperty("y", base64.encodeToString(BigIntegers.asUnsignedByteArray(32, key.w.affineY)))
    }

    fun sign(payload: JsonObject, privateKey: PrivateKey, publicKey: ECPublicKey): String {
        val purpose = payload["purpose"].asString
        ensurePurchase(purpose in setOf("enroll", "restore", "status", "close"))
        val header = JsonObject().apply {
            addProperty("alg", "ES256")
            addProperty("typ", "paid-once-$purpose+jws")
        }
        val input = encode(header) + "." + encode(payload)
        val der = Signature.getInstance("SHA256withECDSA").run {
            initSign(privateKey)
            update(input.toByteArray(Charsets.US_ASCII))
            sign()
        }
        // Android Keystore emits ASN.1 DER. ES256 compact JWS requires two fixed-width coordinates.
        val (r, s) = StandardDSAEncoding.INSTANCE.decode(publicKey.params.order, der)
        val raw = BigIntegers.asUnsignedByteArray(32, r) + BigIntegers.asUnsignedByteArray(32, s)
        return input + "." + base64.encodeToString(raw)
    }

    private fun encode(json: JsonObject) = base64.encodeToString(json.toString().toByteArray())
}
