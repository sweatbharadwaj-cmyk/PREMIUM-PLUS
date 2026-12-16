package com.example.data

import com.example.model.RadioStation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

class RadioRepository(
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val apiMirrors = listOf(
        "https://de1.api.radio-browser.info/json/stations/search",
        "https://at1.api.radio-browser.info/json/stations/search"
    )
    private val indiaM3uUrl =
        "https://raw.githubusercontent.com/junguler/m3u-radio-music-playlists/main/india.m3u"

    private val stationAccents = listOf(
        0xFFE11D48L to 0xFFF97316L,
        0xFF7C3AEDL to 0xFFEC4899L,
        0xFF059669L to 0xFF0D9488L,
        0xFFD97706L to 0xFFEA580CL,
        0xFFDB2777L to 0xFF9333EAL,
        0xFF0D9488L to 0xFF10B981L
    )

    suspend fun fetchStations(category: String = "Hindi Music", query: String = ""): List<RadioStation> =
        withContext(Dispatchers.IO) {
            val fromApi = fetchFromRadioBrowser(category, query)
            val fromM3u = if (query.isBlank() && (category == "All" || category == "Hindi Music" || category == "All India Radio")) {
                fetchCuratedM3u()
            } else {
                emptyList()
            }

            val dedup = LinkedHashMap<String, RadioStation>()
            (fromApi + fromM3u).forEach { st ->
                val key = st.streamUrl.trim().lowercase()
                if ((key.startsWith("http://") || key.startsWith("https://")) && !dedup.containsKey(key)) {
                    dedup[key] = st
                }
            }
            dedup.values.toList()
        }

    private fun fetchFromRadioBrowser(category: String, query: String): List<RadioStation> {
        for (mirror in apiMirrors) {
            val urlBuilder = mirror.toHttpUrl().newBuilder()
                .addQueryParameter("limit", "65")
                .addQueryParameter("order", "clickcount")
                .addQueryParameter("reverse", "true")
                .addQueryParameter("hidebroken", "true")

            if (query.isNotBlank()) {
                urlBuilder.addQueryParameter("name", query.trim())
            } else {
                when (category) {
                    "Hindi Music" -> {
                        urlBuilder.addQueryParameter("countrycode", "IN")
                        urlBuilder.addQueryParameter("language", "hindi")
                    }
                    "All India Radio" -> {
                        urlBuilder.addQueryParameter("countrycode", "IN")
                        urlBuilder.addQueryParameter("name", "AIR")
                    }
                    "Music FM" -> {
                        urlBuilder.addQueryParameter("countrycode", "IN")
                        urlBuilder.addQueryParameter("tag", "bollywood")
                    }
                    "Remix" -> urlBuilder.addQueryParameter("tag", "remix")
                    "Bhakti" -> urlBuilder.addQueryParameter("name", "bhakti")
                    "Ghazal" -> urlBuilder.addQueryParameter("name", "ghazal")
                    "Pakistani Music" -> urlBuilder.addQueryParameter("countrycode", "PK")
                    "News & Sports" -> {
                        urlBuilder.addQueryParameter("countrycode", "IN")
                        urlBuilder.addQueryParameter("tag", "news")
                    }
                    "Bhojpuri" -> urlBuilder.addQueryParameter("name", "bhojpuri")
                    "Haryanvi" -> urlBuilder.addQueryParameter("name", "haryanvi")
                    "Regional" -> urlBuilder.addQueryParameter("countrycode", "IN")
                    "English" -> {
                        urlBuilder.addQueryParameter("language", "english")
                        urlBuilder.addQueryParameter("tag", "pop")
                    }
                    else -> urlBuilder.addQueryParameter("countrycode", "IN")
                }
            }

            val req = Request.Builder()
                .url(urlBuilder.build())
                .header("User-Agent", "BananaPlayRadio/1.0 (RadioDroid-compatible)")
                .build()

            val parsed = runCatching {
                httpClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@runCatching emptyList()
                    val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                    arr.mapIndexedNotNull { idx, el ->
                        val obj = el.jsonObject
                        val streamUrl = obj["url_resolved"]?.jsonPrimitive?.contentOrNull
                            ?.takeIf { it.isNotBlank() }
                            ?: obj["url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                            ?: return@mapIndexedNotNull null
                        val name = obj["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                        if (name.isBlank()) return@mapIndexedNotNull null
                        val bitrate = obj["bitrate"]?.jsonPrimitive?.intOrNull ?: 128
                        val tags = obj["tags"]?.jsonPrimitive?.contentOrNull.orEmpty()
                        val language = obj["language"]?.jsonPrimitive?.contentOrNull?.replaceFirstChar { it.uppercase() }.orEmpty().ifBlank { "Hindi" }
                        val country = obj["country"]?.jsonPrimitive?.contentOrNull.orEmpty().ifBlank { "India" }
                        val favicon = obj["favicon"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
                        val (aFrom, aTo) = stationAccents[idx % stationAccents.size]
                        val freq = if (bitrate > 0) "${bitrate} kbps" else "LIVE FM"
                        val tagline = tags.split(",").map { it.trim() }.filter { it.isNotBlank() }.take(3).joinToString(" · ")
                            .ifBlank { "$language · $country Live FM" }

                        RadioStation(
                            id = obj["stationuuid"]?.jsonPrimitive?.contentOrNull ?: "rb-$idx-${streamUrl.hashCode()}",
                            name = name,
                            frequency = freq,
                            category = classifyStation(name, tags, category),
                            language = language,
                            tagline = tagline,
                            streamUrl = streamUrl,
                            favicon = favicon,
                            bitrate = bitrate,
                            country = country,
                            accentFromHex = aFrom,
                            accentToHex = aTo
                        )
                    }
                }
            }.getOrElse { emptyList() }

            if (parsed.isNotEmpty()) return parsed
        }
        return emptyList()
    }

    private fun fetchCuratedM3u(): List<RadioStation> {
        val req = Request.Builder().url(indiaM3uUrl).build()
        return runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return emptyList()
                val lines = resp.body?.string().orEmpty().lines()
                val out = mutableListOf<RadioStation>()
                var pendingName = ""
                for (raw in lines) {
                    val line = raw.trim()
                    if (line.startsWith("#EXTINF:")) {
                        pendingName = line.substringAfterLast(",", "").trim()
                    } else if (line.startsWith("http://") || line.startsWith("https://")) {
                        if (pendingName.isNotEmpty()) {
                            val (aFrom, aTo) = stationAccents[out.size % stationAccents.size]
                            out.add(
                                RadioStation(
                                    id = "m3u-${out.size}-${line.hashCode()}",
                                    name = pendingName,
                                    frequency = "LIVE FM",
                                    category = classifyStation(pendingName, "", "Hindi Music"),
                                    language = "Hindi",
                                    tagline = "All India Curated Live Stream",
                                    streamUrl = line,
                                    accentFromHex = aFrom,
                                    accentToHex = aTo
                                )
                            )
                        }
                        pendingName = ""
                    }
                    if (out.size >= 40) break
                }
                out
            }
        }.getOrElse { emptyList() }
    }

    private fun classifyStation(name: String, tags: String, fallback: String): String {
        val hay = "$name $tags".lowercase()
        return when {
            hay.contains("akashvani") || hay.contains("vividh bharati") || Regex("\\bair\\b").containsMatchIn(hay) -> "All India Radio"
            hay.contains("bhakti") || hay.contains("bhajan") || hay.contains("devotional") || hay.contains("krishna") -> "Bhakti"
            hay.contains("ghazal") || hay.contains("sufi") -> "Ghazal"
            hay.contains("remix") || hay.contains("dj") || hay.contains("club") -> "Remix"
            hay.contains("news") || hay.contains("sports") -> "News & Sports"
            hay.contains("bhojpuri") -> "Bhojpuri"
            hay.contains("haryanvi") -> "Haryanvi"
            hay.contains("mirchi") || hay.contains("red fm") || hay.contains("big fm") || hay.contains("bollywood") -> "Hindi Music"
            fallback == "All" -> "Hindi Music"
            else -> fallback
        }
    }

    suspend fun resolveDirectRadioStreamUrl(rawUrl: String): String = withContext(Dispatchers.IO) {
        val clean = rawUrl.trim()
        val path = clean.substringBefore('?').lowercase()
        if (!path.endsWith(".pls") && !path.endsWith(".m3u")) {
            return@withContext clean
        }
        val req = Request.Builder()
            .url(clean)
            .header("User-Agent", "BananaPlayRadio/1.0")
            .build()
        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use clean
                val body = resp.body?.string().orEmpty()
                extractStreamFromPlaylistText(clean, body) ?: clean
            }
        }.getOrElse { clean }
    }

    internal fun extractStreamFromPlaylistText(rawUrl: String, body: String): String? {
        if (body.isBlank()) return null
        val path = rawUrl.substringBefore('?').lowercase()
        if (path.endsWith(".pls")) {
            val fileLine = body.lineSequence()
                .map { it.trim() }
                .firstOrNull { line ->
                    line.startsWith("File", ignoreCase = true) && line.contains('=')
                }
            val candidate = fileLine?.substringAfter('=')?.trim()
            if (!candidate.isNullOrBlank() && (candidate.startsWith("http://") || candidate.startsWith("https://"))) {
                return candidate
            }
        }
        if (path.endsWith(".m3u")) {
            val candidate = body.lineSequence()
                .map { it.trim() }
                .firstOrNull { line ->
                    !line.startsWith("#") && (line.startsWith("http://") || line.startsWith("https://"))
                }
            if (!candidate.isNullOrBlank()) return candidate
        }
        return null
    }
}
