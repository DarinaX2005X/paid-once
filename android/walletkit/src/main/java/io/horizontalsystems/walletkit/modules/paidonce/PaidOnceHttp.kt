package io.horizontalsystems.walletkit.modules.paidonce

import com.google.gson.JsonObject
import com.google.gson.Strictness
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import okhttp3.Dns
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.net.InetAddress
import java.net.Proxy
import java.util.concurrent.TimeUnit

internal object PaidOnceHttp {
    private val json = "application/json".toMediaType()
    private val client = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .proxy(Proxy.NO_PROXY)
        .dns(object : Dns {
            override fun lookup(hostname: String): List<InetAddress> {
                ensurePurchase(hostname == "localhost" || hostname == "127.0.0.1", "unknown_issuer")
                return listOf(InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)))
            }
        })
        .callTimeout(10, TimeUnit.SECONDS)
        .build()

    fun post(origin: String, endpoint: String, payload: JsonObject, debug: Boolean): JsonObject {
        PaidOnceProtocol.offer(origin, debug)
        val request = Request.Builder()
            .url(origin + PaidOnceProtocol.PREFIX + endpoint)
            .post(payload.toString().toRequestBody(json))
            .build()
        try {
            return client.newCall(request).execute().use { response ->
                ensurePurchase(!response.isRedirect && response.code < 500, "unavailable")
                val body = response.body ?: throw PaidOnceException("unavailable")
                ensurePurchase(body.contentType()?.subtype == "json")
                ensurePurchase(!body.source().request(16_385))
                val output = parse(body.string())
                val ok = output["ok"]
                ensurePurchase(ok?.isJsonPrimitive == true && ok.asJsonPrimitive.isBoolean)
                if (!ok.asBoolean) throw PaidOnceException(errorCode(output.text("code")))
                ensurePurchase(response.isSuccessful)
                output
            }
        } catch (failure: IOException) {
            throw PaidOnceException("unavailable").apply { initCause(failure) }
        }
    }

    private fun errorCode(code: String) = when (code) {
        "pending", "refund", "revoked", "ended", "suspended", "declined", "conflict", "replay",
        "invalid_request", "request_expired", "unavailable", "denied" -> code
        "expired" -> "request_expired"
        "badRequest", "unsupported" -> "invalid_request"
        else -> "denied"
    }

    fun parse(source: String): JsonObject = JsonReader(source.reader()).use { reader ->
        reader.strictness = Strictness.STRICT
        val result = readObject(reader, 0)
        ensurePurchase(reader.peek() == JsonToken.END_DOCUMENT)
        result
    }

    private fun readObject(input: JsonReader, depth: Int): JsonObject {
        ensurePurchase(depth <= 3 && input.peek() == JsonToken.BEGIN_OBJECT)
        val result = JsonObject()
        input.beginObject()
        while (input.hasNext()) {
            val name = input.nextName()
            ensurePurchase(!result.has(name))
            when (input.peek()) {
                JsonToken.BEGIN_OBJECT -> result.add(name, readObject(input, depth + 1))
                JsonToken.STRING -> result.addProperty(name, input.nextString())
                JsonToken.BOOLEAN -> result.addProperty(name, input.nextBoolean())
                JsonToken.NUMBER -> result.addProperty(name, input.nextString().toLong())
                JsonToken.NULL -> {
                    input.nextNull()
                    result.add(name, null)
                }
                else -> throw PaidOnceException("invalid_request")
            }
        }
        input.endObject()
        return result
    }
}
