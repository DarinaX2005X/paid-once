package io.horizontalsystems.walletkit.modules.paidonce

import android.content.Context
import android.util.AtomicFile
import com.google.gson.Gson
import java.io.File
import java.security.MessageDigest
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec

// All reads and writes are serialized across client instances by PaidOnceClient.
internal class PaidOnceStore(context: Context, walletId: String, private val keys: PaidOnceKeys) {
    private val profile = MessageDigest.getInstance("SHA-256").digest(walletId.toByteArray())
    private val alias = "paidonce.index.v1." + Base64.getUrlEncoder().withoutPadding().encodeToString(profile)
    private val file = AtomicFile(File(context.noBackupFilesDir, alias))
    private val gson = Gson()

    fun read(): List<PurchaseRecord> {
        if (!file.baseFile.exists() && !File(file.baseFile.path + ".bak").exists()) return emptyList()
        val encrypted = file.readFully()
        ensurePurchase(encrypted.size >= 28, "storage_error")
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, keys.storageKey(alias, false), GCMParameterSpec(128, encrypted, 0, 12))
        cipher.updateAAD(profile)
        val data = cipher.doFinal(encrypted, 12, encrypted.size - 12).decodeToString()
        return gson.fromJson(data, Array<PurchaseRecord>::class.java).toList()
    }

    fun save(record: PurchaseRecord): PurchaseRecord {
        val records = listOf(record) + read().filterNot { it.sameOrder(record) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, keys.storageKey(alias, true))
        cipher.updateAAD(profile)
        ensurePurchase(cipher.iv.size == 12, "storage_error")
        val data = cipher.iv + cipher.doFinal(gson.toJson(records).toByteArray())
        val handle = file.startWrite()
        var written = false
        try {
            handle.write(data)
            handle.fd.sync()
            file.finishWrite(handle)
            written = true
        } finally {
            if (!written) file.failWrite(handle)
        }
        ensurePurchase(file.readFully().contentEquals(data), "storage_error")
        return record
    }
}
