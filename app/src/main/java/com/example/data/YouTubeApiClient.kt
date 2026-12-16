package com.example.data

import com.example.model.NextVideoPayload
import com.example.model.RydVoteStats
import com.example.model.SponsorSegment
import com.example.model.StreamManifest
import com.example.model.StreamQualityOption
import com.example.model.SyncedLyricLine
import com.example.model.VideoChapter
import com.example.model.VideoItem
import com.example.model.formatTimecode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class YouTubeApiClient(
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val browserUa =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36"
    private val mobileChromeUa =
        "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36"

    private val webClientContext = """
        {
          "client": {
            "clientName": "WEB",
            "clientVersion": "2.20261201.01.00",
            "hl": "en",
            "gl": "IN"
          }
        }
    """.trimIndent()

    private val musicClientContext = """
        {
          "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20261201.01.00",
            "hl": "en",
            "gl": "IN"
          }
        }
    """.trimIndent()

    private val fastHttpClient: OkHttpClient = httpClient.newBuilder()
        .connectTimeout(4, TimeUnit.SECONDS)
        .readTimeout(6, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var cachedVisitorData: String? = null

    private data class PlayerClientSpec(
        val name: String,
        val clientIdHeader: String,
        val clientVersionHeader: String,
        val userAgent: String,
        val buildClientJson: (visitorData: String?) -> String
    )

    private val playerClientSpecs = listOf(
        PlayerClientSpec(
            name = "ANDROID_VR",
            clientIdHeader = "28",
            clientVersionHeader = "1.71.26",
            userAgent = "com.google.android.apps.youtube.vr.oculus/1.71.26 (Linux; U; Android 14; eureka-user Build/UP1A.231005.007) gzip",
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"ANDROID_VR","clientVersion":"1.71.26","deviceMake":"Oculus","deviceModel":"Quest 3","osName":"Android","osVersion":"14","androidSdkVersion":34,"hl":"en","gl":"IN"$vdField}}"""
            }
        ),
        PlayerClientSpec(
            name = "MWEB",
            clientIdHeader = "2",
            clientVersionHeader = "2.20261201.01.00",
            userAgent = mobileChromeUa,
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"MWEB","clientVersion":"2.20261201.01.00","osName":"Android","osVersion":"15","hl":"en","gl":"IN"$vdField}}"""
            }
        ),
        PlayerClientSpec(
            name = "IOS",
            clientIdHeader = "5",
            clientVersionHeader = "21.05.3",
            userAgent = "com.google.ios.youtube/21.05.3 (iPhone17,2; U; CPU iOS 19_2 like Mac OS X;)",
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"IOS","clientVersion":"21.05.3","deviceMake":"Apple","deviceModel":"iPhone17,2","osName":"iOS","osVersion":"19.2.23C54","hl":"en","gl":"IN"$vdField}}"""
            }
        ),
        PlayerClientSpec(
            name = "WEB_EMBEDDED_PLAYER",
            clientIdHeader = "56",
            clientVersionHeader = "1.20261201.01.00",
            userAgent = browserUa,
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"WEB_EMBEDDED_PLAYER","clientVersion":"1.20261201.01.00","hl":"en","gl":"IN"$vdField},"thirdParty":{"embedUrl":"https://www.youtube.com/"}}"""
            }
        ),
        PlayerClientSpec(
            name = "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
            clientIdHeader = "85",
            clientVersionHeader = "2.0",
            userAgent = browserUa,
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"TVHTML5_SIMPLY_EMBEDDED_PLAYER","clientVersion":"2.0","hl":"en","gl":"IN"$vdField},"thirdParty":{"embedUrl":"https://www.youtube.com/"}}"""
            }
        ),
        PlayerClientSpec(
            name = "ANDROID",
            clientIdHeader = "3",
            clientVersionHeader = "21.05.38",
            userAgent = "com.google.android.youtube/21.05.38 (Linux; U; Android 15) gzip",
            buildClientJson = { vd ->
                val vdField = if (!vd.isNullOrBlank()) ""","visitorData":${jsonEscape(vd)}""" else ""
                """{"client":{"clientName":"ANDROID","clientVersion":"21.05.38","androidSdkVersion":35,"hl":"en","gl":"IN"$vdField}}"""
            }
        )
    )

    private val pipedFallbackBases = listOf(
        "https://pipedapi.kavin.rocks",
        "https://api.piped.private.coffee",
        "https://pipedapi.adminforge.de",
        "https://pipedapi.darkness.services",
        "https://pipedapi.ducks.party",
        "https://watchapi.whatever.social"
    )

    private val invidiousFallbackBases = listOf(
        "https://inv.nadeko.net",
        "https://yewtu.be",
        "https://invidious.nerdvpn.de",
        "https://invidious.privacyredirect.com",
        "https://invidious.f5.si",
        "https://invidious.perennialte.ch",
        "https://iv.melmac.space",
        "https://invidious.lunar.icu"
    )

    @Volatile
    private var dynamicInvidiousBases: List<String> = emptyList()

    @Volatile
    private var dynamicPipedBases: List<String> = emptyList()

    @Volatile
    private var lastInstanceDiscoveryMs: Long = 0L

    /**
     * Fetches real YouTube Home / Trending browse feed (FEwhat_to_watch or FEtrending)
     * so the Home tab displays authentic YouTube videos immediately.
     */
    suspend fun fetchBrowseFeed(
        browseId: String = "FEtrending",
        category: String = "For You",
        limit: Int = 28
    ): List<VideoItem> = withContext(Dispatchers.IO) {
        val payload = """{"context":$webClientContext,"browseId":${jsonEscape(browseId)}}"""
        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .header("Accept-Language", "en-IN,en;q=0.9,hi;q=0.8")
            .build()

        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext emptyList()
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
                cacheVisitorDataFromRoot(root)
                parseVideoRenderers(root, category, limit, forceLiveOnly = false)
            }
        }.getOrElse { emptyList() }
    }

    suspend fun fetchSearchSuggestions(query: String): List<String> = withContext(Dispatchers.IO) {
        val trimmed = query.trim()
        if (trimmed.length < 2) return@withContext emptyList()
        val url = "https://suggestqueries.google.com/complete/search".toHttpUrl().newBuilder()
            .addQueryParameter("client", "firefox")
            .addQueryParameter("ds", "yt")
            .addQueryParameter("q", trimmed)
            .build()
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", browserUa)
            .build()
        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext emptyList()
                val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                val suggestions = arr.getOrNull(1)?.jsonArray ?: return@withContext emptyList()
                suggestions.mapNotNull { it.jsonPrimitive.contentOrNull?.takeIf { s -> s.isNotBlank() } }.take(8)
            }
        }.getOrElse { emptyList() }
    }

    suspend fun searchVideos(
        query: String,
        category: String = "For You",
        limit: Int = 24,
        liveOnly: Boolean = false,
        freshOnly: Boolean = false,
        sortByNewest: Boolean = false
    ): List<VideoItem> = withContext(Dispatchers.IO) {
        val spParam = when {
            liveOnly -> "EgJAAQ%3D%3D"
            sortByNewest -> "CAISAhAB"
            freshOnly -> "EgIIBA%3D%3D"
            else -> null
        }
        val paramsField = if (spParam != null) ""","params":"$spParam"""" else ""
        val payload = """{"context":$webClientContext,"query":${jsonEscape(query)}$paramsField}"""
        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/search?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .header("Accept-Language", "en-IN,en;q=0.9,hi;q=0.8")
            .build()

        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext emptyList()
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
                cacheVisitorDataFromRoot(root)
                parseVideoRenderers(root, category, limit, liveOnly)
            }
        }.getOrElse { emptyList() }
    }

    suspend fun searchMusic(
        query: String,
        category: String = "All",
        limit: Int = 28
    ): List<VideoItem> = withContext(Dispatchers.IO) {
        val payload = """{"context":$musicClientContext,"query":${jsonEscape(query)},"params":"EgWKAQIIAWoMEAMQBBAJEA4QChAF"}"""
        val req = Request.Builder()
            .url("https://music.youtube.com/youtubei/v1/search?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://music.youtube.com")
            .header("Referer", "https://music.youtube.com/")
            .build()

        val musicItems = runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching emptyList()
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
                parseYouTubeMusicData(root, category, limit)
            }
        }.getOrElse { emptyList() }

        if (musicItems.isNotEmpty()) return@withContext musicItems

        searchVideos("$query audio song", category, limit, liveOnly = false).map {
            it.copy(kind = "music")
        }
    }

    private fun cacheVisitorDataFromRoot(root: JsonElement) {
        val vd = (root as? JsonObject)
            ?.get("responseContext")?.jsonObject
            ?.get("visitorData")?.jsonPrimitive?.contentOrNull
            ?.takeIf { it.isNotBlank() }
        if (vd != null) {
            cachedVisitorData = vd
        }
    }

    private fun ensureVisitorData(): String? {
        cachedVisitorData?.let { return it }
        val payload = """{"context":$webClientContext}"""
        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .build()
        val fetched = runCatching {
            fastHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
                (root as? JsonObject)?.get("responseContext")?.jsonObject
                    ?.get("visitorData")?.jsonPrimitive?.contentOrNull
                    ?.takeIf { it.isNotBlank() }
            }
        }.getOrNull()
        if (fetched != null) cachedVisitorData = fetched
        return cachedVisitorData
    }

    suspend fun warmupResolvers() = withContext(Dispatchers.IO) {
        coroutineScope {
            launch { runCatching { ensureVisitorData() } }
            launch { runCatching { discoverLiveInstancesIfStale() } }
        }
    }

    suspend fun fetchPlayableStream(
        videoId: String,
        excludeMirrors: Set<String> = emptySet()
    ): StreamManifest? = withContext(Dispatchers.IO) {
        val visitorData = cachedVisitorData ?: withTimeoutOrNull(900L) { ensureVisitorData() }

        // Race direct InnerTube clients, watch/embed HTML extraction, and pre-verified Invidious/Piped mirrors concurrently
        val fastWinner = withTimeoutOrNull(4500L) {
            val invPool = (dynamicInvidiousBases + invidiousFallbackBases)
                .distinct()
                .filterNot { "invidious:$it" in excludeMirrors }
                .take(6)
            val pipedPool = (dynamicPipedBases + pipedFallbackBases)
                .distinct()
                .filterNot { "piped:$it" in excludeMirrors }
                .take(5)

            val clientResolvers = playerClientSpecs
                .filterNot { "client:${it.name}" in excludeMirrors }
                .map { spec ->
                    suspend { fetchFromPlayerClientSpec(spec, videoId, visitorData) }
                }
            val htmlResolvers = if ("html:watch_embed" !in excludeMirrors) {
                listOf(suspend { fetchFromWatchOrEmbedPage(videoId, verifyReachability = true) })
            } else {
                emptyList()
            }
            val allResolvers: List<suspend () -> StreamManifest?> =
                clientResolvers + htmlResolvers + invPool.map { base ->
                    suspend { fetchFromInvidious(base, videoId) }
                } + pipedPool.map { base ->
                    suspend { fetchFromPiped(base, videoId) }
                }

            raceFirstNonNull(allResolvers) { it.invoke() }
        }
        if (fastWinner != null) return@withContext fastWinner

        // Second pass: refresh live public instances if initial pool yielded none
        withTimeoutOrNull(3500L) {
            discoverLiveInstancesIfStale()
            val extraInvidious = (dynamicInvidiousBases - invidiousFallbackBases.toSet())
                .filterNot { "invidious:$it" in excludeMirrors }
                .take(5)
            val extraPiped = (dynamicPipedBases - pipedFallbackBases.toSet())
                .filterNot { "piped:$it" in excludeMirrors }
                .take(5)
            if (extraInvidious.isNotEmpty() || extraPiped.isNotEmpty()) {
                val dynamicResolvers: List<suspend () -> StreamManifest?> =
                    extraInvidious.map { base -> suspend { fetchFromInvidious(base, videoId) } } +
                        extraPiped.map { base -> suspend { fetchFromPiped(base, videoId) } }
                raceFirstNonNull(dynamicResolvers) { it.invoke() }
            } else {
                null
            }
        }
    }

    private fun fetchFromPlayerClientSpec(
        spec: PlayerClientSpec,
        videoId: String,
        visitorData: String?
    ): StreamManifest? {
        val ctxJson = spec.buildClientJson(visitorData)
        val payload = """{"context":$ctxJson,"videoId":${jsonEscape(videoId)},"contentCheckOk":true,"racyCheckOk":true}"""
        val reqBuilder = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", spec.userAgent)
            .header("Accept-Language", "en-IN,en;q=0.9")
            .header("X-YouTube-Client-Name", spec.clientIdHeader)
            .header("X-YouTube-Client-Version", spec.clientVersionHeader)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/watch?v=$videoId")
        if (!visitorData.isNullOrBlank()) {
            reqBuilder.header("X-Goog-Visitor-Id", visitorData)
        }

        val parsed = runCatching {
            fastHttpClient.newCall(reqBuilder.build()).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val root = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                parsePlayerResponseObject(root, videoId, spec.userAgent, sourceTag = "client:${spec.name}")
            }
        }.getOrNull() ?: return null

        val probeOpt = parsed.qualities.firstOrNull { !it.isHls && it.audioUrl == null } ?: parsed.qualities.firstOrNull()
        val probeUrl = probeOpt?.videoUrl ?: parsed.streamUrl
        val audioProbe = probeOpt?.audioUrl
        val videoOk = probeUrl != null && isStreamReachable(probeUrl, parsed.userAgent)
        val audioOk = audioProbe == null || isStreamReachable(audioProbe, parsed.userAgent)
        return if (videoOk && audioOk) parsed else null
    }

    private fun isChallengeOrBotPage(body: String): Boolean {
        if (body.isBlank()) return true
        val lower = body.lowercase()
        return lower.contains("checking your browser") ||
            lower.contains("automated verification failed") ||
            lower.contains("anubis") ||
            lower.contains("cf-browser-verification") ||
            lower.contains("just a moment...") ||
            lower.contains("sign in to confirm you") ||
            lower.contains("video player configuration error")
    }

    private suspend fun <I, O : Any> raceFirstNonNull(
        inputs: List<I>,
        block: suspend (I) -> O?
    ): O? {
        if (inputs.isEmpty()) return null
        return coroutineScope {
            val results = Channel<O?>(inputs.size)
            inputs.forEach { item ->
                launch {
                    val res = runCatching { block(item) }.getOrNull()
                    results.trySend(res)
                }
            }
            var winner: O? = null
            repeat(inputs.size) {
                val item = results.receive()
                if (item != null && winner == null) {
                    winner = item
                    coroutineContext.cancelChildren()
                    return@coroutineScope winner
                }
            }
            winner
        }
    }

    private fun isStreamReachable(url: String, ua: String): Boolean {
        val isHls = url.contains(".m3u8", ignoreCase = true) || url.contains("manifest/hls", ignoreCase = true)
        val reqBuilder = Request.Builder()
            .url(url)
            .header("User-Agent", ua)
        if (!isHls) {
            reqBuilder.header("Range", "bytes=0-8191")
        }
        return runCatching {
            fastHttpClient.newCall(reqBuilder.build()).execute().use { resp ->
                if (resp.code !in 200..299) return@use false
                val ctype = resp.header("Content-Type").orEmpty().lowercase()
                if (ctype.contains("text/html")) return@use false
                val buf = ByteArray(256)
                val read = resp.body?.byteStream()?.read(buf) ?: -1
                if (read <= 0) return@use false
                if (isHls) {
                    val snippet = String(buf, 0, read).trimStart()
                    snippet.startsWith("#EXTM3U") || (!snippet.startsWith("<") && !isChallengeOrBotPage(snippet))
                } else {
                    true
                }
            }
        }.getOrDefault(false)
    }

    private fun discoverLiveInstancesIfStale() {
        val now = System.currentTimeMillis()
        if (now - lastInstanceDiscoveryMs < 20 * 60 * 1000L &&
            (dynamicInvidiousBases.isNotEmpty() || dynamicPipedBases.isNotEmpty())
        ) {
            return
        }
        lastInstanceDiscoveryMs = now

        runCatching {
            val invReq = Request.Builder()
                .url("https://api.invidious.io/instances.json?sort_by=health")
                .header("User-Agent", browserUa)
                .build()
            fastHttpClient.newCall(invReq).execute().use { resp ->
                if (resp.isSuccessful) {
                    val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                    dynamicInvidiousBases = arr.mapNotNull { entry ->
                        val pair = entry.jsonArray
                        val obj = pair.getOrNull(1)?.jsonObject ?: return@mapNotNull null
                        val type = obj["type"]?.jsonPrimitive?.contentOrNull
                        val apiEnabled = obj["api"]?.jsonPrimitive?.booleanOrNull == true
                        val uri = obj["uri"]?.jsonPrimitive?.contentOrNull?.trimEnd('/')
                        if (type == "https" && apiEnabled && !uri.isNullOrBlank()) uri else null
                    }.take(10)
                }
            }
        }

        runCatching {
            val pipedReq = Request.Builder()
                .url("https://piped-instances.kavin.rocks/")
                .header("User-Agent", browserUa)
                .build()
            fastHttpClient.newCall(pipedReq).execute().use { resp ->
                if (resp.isSuccessful) {
                    val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                    dynamicPipedBases = arr.mapNotNull { entry ->
                        entry.jsonObject["api_url"]?.jsonPrimitive?.contentOrNull
                            ?.trimEnd('/')
                            ?.takeIf { it.startsWith("https://") }
                    }.take(10)
                }
            }
        }
    }

    private fun parsePlayerResponseObject(
        root: JsonObject,
        videoId: String,
        ua: String,
        sourceTag: String
    ): StreamManifest? {
        val status = root["playabilityStatus"]?.jsonObject?.get("status")?.jsonPrimitive?.contentOrNull
        if (status != null && status != "OK" && status != "LIVE_STREAM_OFFLINE") {
            return null
        }
        val details = root["videoDetails"]?.jsonObject
        val streaming = root["streamingData"]?.jsonObject ?: return null
        val hlsUrl = streaming["hlsManifestUrl"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
        val formats = streaming["formats"]?.jsonArray.orEmpty().map { it.jsonObject }
        val adaptive = streaming["adaptiveFormats"]?.jsonArray.orEmpty().map { it.jsonObject }

        val bestAudioUrl = adaptive
            .filter { it["mimeType"]?.jsonPrimitive?.contentOrNull?.startsWith("audio/") == true }
            .sortedWith(
                compareByDescending<JsonObject> {
                    it["mimeType"]?.jsonPrimitive?.contentOrNull?.contains("mp4a") == true
                }.thenByDescending { it["bitrate"]?.jsonPrimitive?.intOrNull ?: 0 }
            )
            .mapNotNull { it["url"]?.jsonPrimitive?.contentOrNull?.takeIf { u -> u.isNotBlank() } }
            .firstOrNull()

        val muxedOptions = formats
            .mapNotNull { f ->
                val url = f["url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                val height = f["height"]?.jsonPrimitive?.intOrNull ?: 360
                val label = f["qualityLabel"]?.jsonPrimitive?.contentOrNull?.ifBlank { "${height}p" } ?: "${height}p"
                StreamQualityOption(
                    label = label,
                    height = height,
                    videoUrl = url,
                    audioUrl = null,
                    isHls = false
                )
            }
            .sortedByDescending { it.height }

        val adaptiveVideoOptions = if (bestAudioUrl != null) {
            adaptive
                .filter { f ->
                    val mime = f["mimeType"]?.jsonPrimitive?.contentOrNull.orEmpty()
                    mime.startsWith("video/mp4") || mime.startsWith("video/webm")
                }
                .mapNotNull { f ->
                    val url = f["url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                    val height = f["height"]?.jsonPrimitive?.intOrNull ?: return@mapNotNull null
                    if (height > 2160) return@mapNotNull null
                    val isMp4 = f["mimeType"]?.jsonPrimitive?.contentOrNull?.startsWith("video/mp4") == true
                    Triple(
                        height,
                        isMp4,
                        StreamQualityOption(
                            label = "${height}p",
                            height = height,
                            videoUrl = url,
                            audioUrl = bestAudioUrl,
                            isHls = false
                        )
                    )
                }
                .sortedWith(compareByDescending<Triple<Int, Boolean, StreamQualityOption>> { it.first }.thenByDescending { it.second })
                .distinctBy { it.first }
                .map { it.third }
        } else {
            emptyList()
        }

        val qualities = buildList {
            if (hlsUrl != null) {
                add(
                    StreamQualityOption(
                        label = "Auto HD",
                        height = 1080,
                        videoUrl = hlsUrl,
                        audioUrl = null,
                        isHls = true
                    )
                )
            }
            val seenHeights = HashSet<Int>()
            // Prefer single-stream muxed MP4 before dual-stream adaptive MergingMediaSource to prevent buffering stalls
            muxedOptions.forEach { opt ->
                if (seenHeights.add(opt.height)) add(opt)
            }
            adaptiveVideoOptions.forEach { opt ->
                if (seenHeights.add(opt.height)) add(opt)
            }
        }

        val bestMuxedUrl = muxedOptions.firstOrNull()?.videoUrl
        val bestAdaptiveUrl = adaptiveVideoOptions.firstOrNull()?.videoUrl
        val usableVideo = hlsUrl ?: bestMuxedUrl ?: bestAdaptiveUrl
        val usableAudio = bestAudioUrl ?: bestMuxedUrl ?: hlsUrl
        if (usableVideo == null && usableAudio == null) return null

        return StreamManifest(
            videoId = videoId,
            title = details?.get("title")?.jsonPrimitive?.contentOrNull ?: "Video",
            author = details?.get("author")?.jsonPrimitive?.contentOrNull ?: "Creator",
            streamUrl = usableVideo,
            audioOnlyUrl = usableAudio,
            hlsManifestUrl = hlsUrl,
            qualities = qualities,
            userAgent = ua,
            durationSec = details?.get("lengthSeconds")?.jsonPrimitive?.longOrNull ?: 0L,
            isLive = details?.get("isLive")?.jsonPrimitive?.contentOrNull == "true",
            sourceTag = sourceTag
        )
    }

    private fun fetchFromWatchOrEmbedPage(videoId: String, verifyReachability: Boolean = false): StreamManifest? {
        val urls = listOf(
            "https://www.youtube.com/embed/$videoId?hl=en",
            "https://m.youtube.com/watch?v=$videoId&hl=en&bpctr=9999999999"
        )
        for (pageUrl in urls) {
            val req = Request.Builder()
                .url(pageUrl)
                .header("User-Agent", browserUa)
                .header("Accept-Language", "en-IN,en;q=0.9")
                .header("Cookie", "CONSENT=YES+cb.20210328-17-p0.en+FX+999")
                .build()
            val manifest = runCatching {
                fastHttpClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@runCatching null
                    val html = resp.body?.string().orEmpty()
                    val jsonStr = extractBalancedJsonAfter(html, "ytInitialPlayerResponse = ")
                        ?: extractBalancedJsonAfter(html, "\"PLAYER_RESPONSE\":\"")?.let { unescapeJsonString(it) }
                        ?: return@runCatching null
                    val root = json.parseToJsonElement(jsonStr).jsonObject
                    parsePlayerResponseObject(root, videoId, browserUa, sourceTag = "html:watch_embed")
                }
            }.getOrNull()
            if (manifest != null) {
                if (!verifyReachability) return manifest
                val probeOpt = manifest.qualities.firstOrNull { !it.isHls && it.audioUrl == null } ?: manifest.qualities.firstOrNull()
                val probeUrl = probeOpt?.videoUrl ?: manifest.streamUrl
                val audioProbe = probeOpt?.audioUrl
                val videoOk = probeUrl != null && isStreamReachable(probeUrl, manifest.userAgent)
                val audioOk = audioProbe == null || isStreamReachable(audioProbe, manifest.userAgent)
                if (videoOk && audioOk) return manifest
            }
        }
        return null
    }

    private fun extractBalancedJsonAfter(source: String, marker: String): String? {
        val idx = source.indexOf(marker)
        if (idx < 0) return null
        val start = source.indexOf('{', idx + marker.length)
        if (start < 0) return null
        var depth = 0
        var inStr = false
        var escaped = false
        for (i in start until source.length) {
            val c = source[i]
            if (escaped) {
                escaped = false
                continue
            }
            if (c == '\\' && inStr) {
                escaped = true
                continue
            }
            if (c == '"') {
                inStr = !inStr
                continue
            }
            if (!inStr) {
                if (c == '{') depth++
                else if (c == '}') {
                    depth--
                    if (depth == 0) return source.substring(start, i + 1)
                }
            }
        }
        return null
    }

    private fun unescapeJsonString(raw: String): String =
        raw.replace("\\\"", "\"").replace("\\\\", "\\")

    private fun resolveStreamUrl(baseUrl: String, raw: String?): String? {
        val trimmed = raw?.trim()?.takeIf { it.isNotBlank() } ?: return null
        val cleanBase = baseUrl.trimEnd('/')
        return when {
            trimmed.startsWith("https://") -> trimmed
            trimmed.startsWith("http://") -> trimmed.replaceFirst("http://", "https://")
            trimmed.startsWith("//") -> "https:$trimmed"
            trimmed.startsWith("/") -> "$cleanBase$trimmed"
            else -> "$cleanBase/$trimmed"
        }
    }

    private fun fetchFromPiped(baseUrl: String, videoId: String): StreamManifest? {
        val req = Request.Builder()
            .url("$baseUrl/streams/$videoId")
            .header("User-Agent", browserUa)
            .header("Accept", "application/json")
            .build()
        return runCatching {
            fastHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val raw = resp.body?.string().orEmpty()
                if (isChallengeOrBotPage(raw) || !raw.trimStart().startsWith("{")) return@runCatching null
                val obj = json.parseToJsonElement(raw).jsonObject
                val hlsUrl = resolveStreamUrl(baseUrl, obj["hls"]?.jsonPrimitive?.contentOrNull)
                val audioStreams = obj["audioStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val bestAudio = audioStreams
                    .sortedByDescending { it["bitrate"]?.jsonPrimitive?.intOrNull ?: 0 }
                    .mapNotNull { resolveStreamUrl(baseUrl, it["url"]?.jsonPrimitive?.contentOrNull) }
                    .firstOrNull()
                val videoStreams = obj["videoStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val qualities = buildList {
                    if (hlsUrl != null) {
                        add(StreamQualityOption("Auto HD", 1080, hlsUrl, null, isHls = true))
                    }
                    val seen = HashSet<Int>()
                    videoStreams
                        .mapNotNull { v ->
                            val url = resolveStreamUrl(baseUrl, v["url"]?.jsonPrimitive?.contentOrNull) ?: return@mapNotNull null
                            val videoOnly = v["videoOnly"]?.jsonPrimitive?.booleanOrNull
                                ?: (v["videoOnly"]?.jsonPrimitive?.contentOrNull == "true")
                            if (videoOnly && bestAudio == null) return@mapNotNull null
                            val qualityStr = v["quality"]?.jsonPrimitive?.contentOrNull.orEmpty()
                            val height = Regex("(\\d{3,4})").find(qualityStr)?.groupValues?.get(1)?.toIntOrNull() ?: 360
                            StreamQualityOption(
                                label = "${height}p",
                                height = height,
                                videoUrl = url,
                                audioUrl = if (videoOnly) bestAudio else null,
                                isHls = false
                            )
                        }
                        .sortedByDescending { it.height }
                        .forEach { if (seen.add(it.height)) add(it) }
                }
                val probeOpt = qualities.firstOrNull { !it.isHls && it.audioUrl == null } ?: qualities.firstOrNull()
                val probeUrl = probeOpt?.videoUrl ?: bestAudio ?: hlsUrl ?: return@runCatching null
                if (!isStreamReachable(probeUrl, browserUa)) return@runCatching null
                if (probeOpt?.audioUrl != null && !isStreamReachable(probeOpt.audioUrl, browserUa)) {
                    return@runCatching null
                }
                StreamManifest(
                    videoId = videoId,
                    title = obj["title"]?.jsonPrimitive?.contentOrNull ?: "Video",
                    author = obj["uploader"]?.jsonPrimitive?.contentOrNull ?: "Creator",
                    streamUrl = qualities.firstOrNull()?.videoUrl,
                    audioOnlyUrl = bestAudio ?: hlsUrl,
                    hlsManifestUrl = hlsUrl,
                    qualities = qualities,
                    userAgent = browserUa,
                    durationSec = obj["duration"]?.jsonPrimitive?.longOrNull ?: 0L,
                    isLive = obj["livestream"]?.jsonPrimitive?.booleanOrNull
                        ?: (obj["livestream"]?.jsonPrimitive?.contentOrNull == "true"),
                    sourceTag = "piped:$baseUrl"
                )
            }
        }.getOrNull()
    }

    private fun fetchFromInvidious(baseUrl: String, videoId: String): StreamManifest? {
        // Request local=true so Invidious proxies videoplayback through the instance itself (no IP mismatch 403 or bot-check)
        val req = Request.Builder()
            .url("$baseUrl/api/v1/videos/$videoId?local=true")
            .header("User-Agent", browserUa)
            .header("Accept", "application/json")
            .build()
        return runCatching {
            fastHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val raw = resp.body?.string().orEmpty()
                if (isChallengeOrBotPage(raw) || !raw.trimStart().startsWith("{")) return@runCatching null
                val obj = json.parseToJsonElement(raw).jsonObject
                val hlsUrl = resolveStreamUrl(baseUrl, obj["hlsUrl"]?.jsonPrimitive?.contentOrNull)
                val formatStreams = obj["formatStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val adaptive = obj["adaptiveFormats"]?.jsonArray.orEmpty().map { it.jsonObject }
                fun proxyInvidiousIfNeeded(f: JsonObject): String? {
                    val resolved = resolveStreamUrl(baseUrl, f["url"]?.jsonPrimitive?.contentOrNull) ?: return null
                    return if (resolved.contains("googlevideo.com") && !resolved.contains("local=true")) {
                        val itag = f["itag"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                        if (itag != null) "${baseUrl.trimEnd('/')}/latest_version?id=$videoId&itag=$itag&local=true" else resolved
                    } else {
                        resolved
                    }
                }
                val bestAudio = adaptive
                    .filter { it["type"]?.jsonPrimitive?.contentOrNull?.startsWith("audio/") == true }
                    .mapNotNull { proxyInvidiousIfNeeded(it) }
                    .firstOrNull()
                val adaptiveVideos = if (bestAudio != null) {
                    adaptive
                        .filter { it["type"]?.jsonPrimitive?.contentOrNull?.startsWith("video/") == true }
                        .mapNotNull { f ->
                            val url = proxyInvidiousIfNeeded(f) ?: return@mapNotNull null
                            val res = f["resolution"]?.jsonPrimitive?.contentOrNull.orEmpty()
                            val height = Regex("(\\d{3,4})").find(res)?.groupValues?.get(1)?.toIntOrNull() ?: return@mapNotNull null
                            if (height > 2160) return@mapNotNull null
                            StreamQualityOption("${height}p", height, url, bestAudio, isHls = false)
                        }
                        .sortedByDescending { it.height }
                } else {
                    emptyList()
                }
                val muxedFormatStreams = formatStreams.mapNotNull { f ->
                    val rawUrl = f["url"]?.jsonPrimitive?.contentOrNull
                    val resolved = resolveStreamUrl(baseUrl, rawUrl) ?: return@mapNotNull null
                    val finalUrl = if (resolved.contains("googlevideo.com") && !resolved.contains("local=true")) {
                        val itag = f["itag"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                        if (itag != null) "$baseUrl/latest_version?id=$videoId&itag=$itag&local=true" else resolved
                    } else {
                        resolved
                    }
                    val res = f["resolution"]?.jsonPrimitive?.contentOrNull.orEmpty()
                    val height = Regex("(\\d{3,4})").find(res)?.groupValues?.get(1)?.toIntOrNull() ?: 360
                    StreamQualityOption("${height}p", height, finalUrl, null, isHls = false)
                }.sortedByDescending { it.height }

                val qualities = buildList {
                    if (hlsUrl != null) {
                        add(StreamQualityOption("Auto HD", 1080, hlsUrl, null, isHls = true))
                    }
                    val seen = HashSet<Int>()
                    muxedFormatStreams.forEach { if (seen.add(it.height)) add(it) }
                    adaptiveVideos.forEach { if (seen.add(it.height)) add(it) }
                    val isLiveNow = obj["liveNow"]?.jsonPrimitive?.booleanOrNull == true
                    val hasSafeMuxed = any { !it.isHls && it.audioUrl == null && it.height <= 480 }
                    if (!isLiveNow && !hasSafeMuxed) {
                        add(
                            StreamQualityOption(
                                label = if (seen.contains(360)) "360p Safe" else "360p",
                                height = 360,
                                videoUrl = "${baseUrl.trimEnd('/')}/latest_version?id=$videoId&itag=18&local=true",
                                audioUrl = null,
                                isHls = false
                            )
                        )
                    }
                }
                val probeOpt = qualities.firstOrNull { !it.isHls && it.audioUrl == null } ?: qualities.firstOrNull()
                val probeUrl = probeOpt?.videoUrl ?: bestAudio ?: hlsUrl ?: return@runCatching null
                if (!isStreamReachable(probeUrl, browserUa)) return@runCatching null
                if (probeOpt?.audioUrl != null && !isStreamReachable(probeOpt.audioUrl, browserUa)) {
                    return@runCatching null
                }
                StreamManifest(
                    videoId = videoId,
                    title = obj["title"]?.jsonPrimitive?.contentOrNull ?: "Video",
                    author = obj["author"]?.jsonPrimitive?.contentOrNull ?: "Creator",
                    streamUrl = qualities.firstOrNull()?.videoUrl,
                    audioOnlyUrl = bestAudio ?: qualities.firstOrNull()?.videoUrl,
                    hlsManifestUrl = hlsUrl,
                    qualities = qualities,
                    userAgent = browserUa,
                    durationSec = obj["lengthSeconds"]?.jsonPrimitive?.longOrNull ?: 0L,
                    isLive = obj["liveNow"]?.jsonPrimitive?.booleanOrNull
                        ?: (obj["liveNow"]?.jsonPrimitive?.contentOrNull == "true"),
                    sourceTag = "invidious:$baseUrl"
                )
            }
        }.getOrNull()
    }

    suspend fun fetchNextDetails(videoId: String): NextVideoPayload = withContext(Dispatchers.IO) {
        val payload = """{"context":$webClientContext,"videoId":${jsonEscape(videoId)}}"""
        val reqBuilder = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/next?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/watch?v=$videoId")
        cachedVisitorData?.takeIf { it.isNotBlank() }?.let { vd ->
            reqBuilder.header("X-Goog-Visitor-Id", vd)
        }

        runCatching {
            httpClient.newCall(reqBuilder.build()).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext NextVideoPayload()
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
                cacheVisitorDataFromRoot(root)
                NextVideoPayload(
                    chapters = extractChapters(root),
                    relatedVideos = extractRelatedVideos(root, videoId)
                )
            }
        }.getOrElse { NextVideoPayload() }
    }

    suspend fun fetchSponsorSegments(videoId: String): List<SponsorSegment> = withContext(Dispatchers.IO) {
        val url = "https://sponsor.ajay.app/api/skipSegments?videoID=$videoId&categories=%5B%22sponsor%22,%22intro%22,%22outro%22,%22selfpromo%22%5D"
        val req = Request.Builder().url(url).get().build()
        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext emptyList()
                val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                arr.mapNotNull { entry ->
                    val obj = entry.jsonObject
                    val seg = obj["segment"]?.jsonArray ?: return@mapNotNull null
                    val start = seg.getOrNull(0)?.jsonPrimitive?.floatOrNull ?: return@mapNotNull null
                    val end = seg.getOrNull(1)?.jsonPrimitive?.floatOrNull ?: return@mapNotNull null
                    val cat = obj["category"]?.jsonPrimitive?.contentOrNull ?: "sponsor"
                    SponsorSegment(startSec = start, endSec = end, category = cat)
                }
            }
        }.getOrElse { emptyList() }
    }

    suspend fun fetchDislikeStats(videoId: String): RydVoteStats? = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("https://returnyoutubedislikeapi.com/votes?videoId=$videoId")
            .header("Accept", "application/json")
            .build()
        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext null
                val obj = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                val likes = obj["likes"]?.jsonPrimitive?.longOrNull ?: 0L
                val dislikes = obj["dislikes"]?.jsonPrimitive?.longOrNull ?: 0L
                val total = (likes + dislikes).coerceAtLeast(1L)
                val pct = ((likes * 100L) / total).toInt().coerceIn(0, 100)
                RydVoteStats(likes = likes, dislikes = dislikes, likePercent = pct)
            }
        }.getOrNull()
    }

    suspend fun fetchDeArrowTitle(videoId: String): String? = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("https://sponsor.ajay.app/api/branding?videoID=$videoId")
            .header("Accept", "application/json")
            .build()
        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext null
                val obj = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                val titles = obj["titles"]?.jsonArray ?: return@withContext null
                titles.firstNotNullOfOrNull { item ->
                    val tObj = item.jsonObject
                    val isOriginal = tObj["original"]?.jsonPrimitive?.contentOrNull == "true"
                    val votes = tObj["votes"]?.jsonPrimitive?.intOrNull ?: 0
                    val text = tObj["title"]?.jsonPrimitive?.contentOrNull?.removePrefix(">")?.trim()
                    if (!isOriginal && votes >= 0 && !text.isNullOrBlank()) text else null
                }
            }
        }.getOrNull()
    }

    private val lrcLineRegex = Regex("""\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?](.*)""")

    suspend fun fetchSyncedLyrics(title: String, artist: String): Pair<List<SyncedLyricLine>, String> =
        withContext(Dispatchers.IO) {
            val cleanTitle = title
                .replace(Regex("""\([^)]*(?:official|video|audio|4k|hd|lyrics|full|song|remix)[^)]*\)""", RegexOption.IGNORE_CASE), " ")
                .replace(Regex("""\[[^\]]*]"""), " ")
                .replace(Regex("""\|.*$"""), "")
                .replace(Regex("""\s+-\s+Topic$""", RegexOption.IGNORE_CASE), "")
                .replace(Regex("""\s+"""), " ")
                .trim()
            val cleanArtist = artist
                .replace(Regex("""\s+-\s+Topic$""", RegexOption.IGNORE_CASE), "")
                .replace(Regex("""\s+"""), " ")
                .trim()

            fun queryLrclib(q: String): Pair<List<SyncedLyricLine>, String> {
                if (q.isBlank()) return Pair(emptyList(), "")
                val url = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
                    .addQueryParameter("q", q)
                    .build()
                val req = Request.Builder()
                    .url(url)
                    .header("Accept", "application/json")
                    .header("User-Agent", "AlphaPremiumPlusNative/1.0")
                    .build()
                return runCatching {
                    httpClient.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) return@runCatching Pair(emptyList(), "")
                        val arr = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonArray
                        val synced = arr.firstNotNullOfOrNull {
                            it.jsonObject["syncedLyrics"]?.jsonPrimitive?.contentOrNull?.takeIf { s -> s.isNotBlank() }
                        }
                        val plain = arr.firstNotNullOfOrNull {
                            it.jsonObject["plainLyrics"]?.jsonPrimitive?.contentOrNull?.takeIf { s -> s.isNotBlank() }
                        }.orEmpty()
                        val parsed = if (synced != null) parseLrc(synced) else emptyList()
                        Pair(parsed, plain)
                    }
                }.getOrElse { Pair(emptyList(), "") }
            }

            val firstAttempt = queryLrclib("$cleanTitle $cleanArtist".trim())
            if (firstAttempt.first.isNotEmpty() || firstAttempt.second.isNotBlank()) {
                return@withContext firstAttempt
            }
            if (cleanTitle.isNotBlank() && cleanTitle != "$cleanTitle $cleanArtist".trim()) {
                return@withContext queryLrclib(cleanTitle)
            }
            Pair(emptyList(), "")
        }

    internal fun parseLrc(rawLrc: String): List<SyncedLyricLine> {
        val out = mutableListOf<SyncedLyricLine>()
        rawLrc.lineSequence().forEach { line ->
            val match = lrcLineRegex.find(line.trim()) ?: return@forEach
            val mins = match.groupValues[1].toLongOrNull() ?: return@forEach
            val secs = match.groupValues[2].toLongOrNull() ?: return@forEach
            val frac = match.groupValues[3].padEnd(3, '0').take(3).toLongOrNull() ?: 0L
            val text = match.groupValues[4].trim()
            if (text.isNotEmpty()) {
                out.add(SyncedLyricLine(timeMs = (mins * 60 + secs) * 1000L + frac, text = text))
            }
        }
        return out.sortedBy { it.timeMs }
    }

    private fun extractText(node: JsonElement?): String {
        val obj = node as? JsonObject ?: return ""
        obj["simpleText"]?.jsonPrimitive?.contentOrNull?.let { return it }
        obj["content"]?.jsonPrimitive?.contentOrNull?.let { return it }
        val runs = obj["runs"] as? JsonArray ?: return ""
        return buildString {
            for (r in runs) {
                (r as? JsonObject)?.get("text")?.jsonPrimitive?.contentOrNull?.let { append(it) }
            }
        }
    }

    private fun parseVideoRenderers(
        root: JsonElement,
        category: String,
        limit: Int,
        forceLiveOnly: Boolean
    ): List<VideoItem> {
        val out = ArrayList<VideoItem>(limit)
        val seen = HashSet<String>(limit * 2)

        fun tryParseStandardVideo(vr: JsonObject) {
            val id = vr["videoId"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val navUrl = (((vr["navigationEndpoint"] as? JsonObject)
                ?.get("commandMetadata") as? JsonObject)
                ?.get("webCommandMetadata") as? JsonObject)
                ?.get("url")?.jsonPrimitive?.contentOrNull.orEmpty()
            val isShort = navUrl.startsWith("/shorts/")
            if (id.length == 11 && !isShort && seen.add(id)) {
                val lengthText = extractText(vr["lengthText"])
                val isLive = lengthText.isBlank()
                if (forceLiveOnly && !isLive) return

                val title = extractText(vr["title"]).ifBlank { "Featured Video" }
                val channel = extractText(vr["ownerText"])
                    .ifBlank { extractText(vr["longBylineText"]) }
                    .ifBlank { extractText(vr["shortBylineText"]) }
                    .ifBlank { "Creator" }
                val views = extractText(vr["shortViewCountText"])
                    .ifBlank { extractText(vr["viewCountText"]) }
                    .ifBlank { if (isLive) "Live Now" else "HD" }
                val published = extractText(vr["publishedTimeText"]).ifBlank { if (isLive) "LIVE" else "Recent" }
                val thumbList = ((vr["thumbnail"] as? JsonObject)?.get("thumbnails") as? JsonArray)
                val bestThumb = normalizeThumbUrl(
                    thumbList?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull,
                    id
                )
                val avatarList = (((vr["channelThumbnailSupportedRenderers"] as? JsonObject)
                    ?.get("channelThumbnailWithLinkRenderer") as? JsonObject)
                    ?.get("thumbnail") as? JsonObject)
                    ?.get("thumbnails") as? JsonArray
                val avatarUrl = normalizeOptionalUrl(
                    avatarList?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
                )

                out.add(
                    VideoItem(
                        id = id,
                        title = title,
                        channel = channel,
                        channelAvatar = avatarUrl,
                        views = views,
                        publishedAt = published,
                        duration = if (isLive) "LIVE" else lengthText,
                        category = category,
                        thumbnail = bestThumb,
                        kind = "video",
                        isLive = isLive
                    )
                )
            }
        }

        fun tryParseLockupViewModel(lvm: JsonObject) {
            val id = lvm["contentId"]?.jsonPrimitive?.contentOrNull.orEmpty()
            if (id.length != 11 || !seen.add(id)) return
            val meta = (lvm["metadata"] as? JsonObject)?.get("lockupMetadataViewModel") as? JsonObject ?: return
            val title = extractText(meta["title"]).ifBlank { return }
            val rows = ((meta["metadata"] as? JsonObject)
                ?.get("contentMetadataViewModel") as? JsonObject)
                ?.get("metadataRows") as? JsonArray
            val rowTexts = rows.orEmpty().mapNotNull { row ->
                val parts = (row as? JsonObject)?.get("metadataParts") as? JsonArray ?: return@mapNotNull null
                parts.mapNotNull { p ->
                    extractText((p as? JsonObject)?.get("text")).takeIf { it.isNotBlank() }
                }
            }
            val channel = rowTexts.firstOrNull()?.firstOrNull() ?: "Creator"
            val metaLine = rowTexts.getOrNull(1).orEmpty()
            val views = metaLine.getOrNull(0) ?: "HD"
            val published = metaLine.getOrNull(1) ?: "Recent"
            val avatarSources = (((meta["image"] as? JsonObject)
                ?.get("decoratedAvatarViewModel") as? JsonObject)
                ?.get("avatar") as? JsonObject)
                ?.get("avatarViewModel") as? JsonObject
            val avatarUrl = normalizeOptionalUrl(
                ((avatarSources?.get("image") as? JsonObject)?.get("sources") as? JsonArray)
                    ?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
            )
            val thumbSources = (((lvm["contentImage"] as? JsonObject)
                ?.get("thumbnailViewModel") as? JsonObject)
                ?.get("image") as? JsonObject)
                ?.get("sources") as? JsonArray
            val thumbUrl = normalizeThumbUrl(
                thumbSources?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull,
                id
            )
            val overlays = ((lvm["contentImage"] as? JsonObject)
                ?.get("thumbnailViewModel") as? JsonObject)
                ?.get("overlays") as? JsonArray
            val duration = overlays.orEmpty().firstNotNullOfOrNull { ov ->
                val badges = ((ov as? JsonObject)?.get("thumbnailOverlayBadgeViewModel") as? JsonObject)
                    ?.get("thumbnailBadges") as? JsonArray
                badges?.firstOrNull()?.jsonObject
                    ?.get("thumbnailBadgeViewModel")?.jsonObject
                    ?.get("text")?.jsonPrimitive?.contentOrNull
            }.orEmpty()
            val isLive = duration.equals("LIVE", true)
            if (forceLiveOnly && !isLive) return

            out.add(
                VideoItem(
                    id = id,
                    title = title,
                    channel = channel,
                    channelAvatar = avatarUrl,
                    views = views,
                    publishedAt = published,
                    duration = duration.ifBlank { "HD" },
                    category = category,
                    thumbnail = thumbUrl,
                    kind = "video",
                    isLive = isLive
                )
            )
        }

        fun walk(el: JsonElement) {
            if (out.size >= limit) return
            when (el) {
                is JsonArray -> el.forEach { walk(it) }
                is JsonObject -> {
                    (el["videoRenderer"] as? JsonObject)?.let { tryParseStandardVideo(it); return }
                    (el["gridVideoRenderer"] as? JsonObject)?.let { tryParseStandardVideo(it); return }
                    (el["lockupViewModel"] as? JsonObject)?.let { tryParseLockupViewModel(it); return }
                    el.values.forEach { walk(it) }
                }
                else -> Unit
            }
        }

        walk(root)
        return out
    }

    private fun parseYouTubeMusicData(
        root: JsonElement,
        category: String,
        limit: Int
    ): List<VideoItem> {
        val out = ArrayList<VideoItem>(limit)
        val seen = HashSet<String>(limit * 2)

        fun upgradeThumb(url: String?, vid: String): String {
            if (url.isNullOrBlank()) return "https://i.ytimg.com/vi/$vid/hqdefault.jpg"
            return url
                .replace(Regex("=w\\d+-h\\d+[^&]*", RegexOption.IGNORE_CASE), "=w544-h544-l90-rj")
                .replace(Regex("=s\\d+[^&]*", RegexOption.IGNORE_CASE), "=s544-c-k-c0x00ffffff-no-rj")
        }

        fun walk(el: JsonElement) {
            if (out.size >= limit) return
            when (el) {
                is JsonArray -> el.forEach { walk(it) }
                is JsonObject -> {
                    val m = el["musicResponsiveListItemRenderer"] as? JsonObject
                    if (m != null) {
                        val playlistData = m["playlistItemData"] as? JsonObject
                        val vid = playlistData?.get("videoId")?.jsonPrimitive?.contentOrNull
                        if (!vid.isNullOrBlank() && seen.add(vid)) {
                            val cols = (m["flexColumns"] as? JsonArray).orEmpty().map { col ->
                                extractText((col.jsonObject["musicResponsiveListItemFlexColumnRenderer"] as? JsonObject)?.get("text"))
                            }.filter { it.isNotBlank() }
                            val title = cols.firstOrNull() ?: "Music Track"
                            val subParts = cols.drop(1).joinToString(" • ").split(Regex("\\s*[•·]\\s*")).map { it.trim() }.filter { it.isNotBlank() }
                            val duration = subParts.firstOrNull { Regex("^\\d{1,2}:\\d{2}(:\\d{2})?$").matches(it) } ?: "Audio"
                            val artist = subParts.firstOrNull { !Regex("^\\d{1,2}:\\d{2}").matches(it) && !it.equals("Song", true) && !it.equals("Video", true) } ?: "Artist"
                            val thumbs = (((m["thumbnail"] as? JsonObject)?.get("musicThumbnailRenderer") as? JsonObject)
                                ?.get("thumbnail") as? JsonObject)?.get("thumbnails") as? JsonArray
                            val bestThumb = upgradeThumb(thumbs?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull, vid)

                            out.add(
                                VideoItem(
                                    id = vid,
                                    title = title,
                                    channel = artist,
                                    views = "Crystal Audio",
                                    publishedAt = category,
                                    duration = duration,
                                    category = category,
                                    thumbnail = bestThumb,
                                    kind = "music",
                                    isLive = false
                                )
                            )
                        }
                        return
                    }
                    el.values.forEach { walk(it) }
                }
                else -> Unit
            }
        }

        walk(root)
        return out
    }

    private fun extractChapters(root: JsonElement): List<VideoChapter> {
        val chapters = mutableListOf<VideoChapter>()
        val seen = HashSet<Long>()

        fun walk(el: JsonElement) {
            if (chapters.size >= 40) return
            when (el) {
                is JsonArray -> el.forEach { walk(it) }
                is JsonObject -> {
                    val ch = el["chapterRenderer"] as? JsonObject
                    if (ch != null) {
                        val title = extractText(ch["title"])
                        val ms = ch["timeRangeStartMillis"]?.jsonPrimitive?.longOrNull
                        if (title.isNotBlank() && ms != null) {
                            val sec = ms / 1000L
                            if (seen.add(sec)) {
                                chapters.add(VideoChapter(title, sec, formatTimecode(sec)))
                            }
                        }
                        return
                    }
                    el.values.forEach { walk(it) }
                }
                else -> Unit
            }
        }
        walk(root)
        return chapters.sortedBy { it.startSec }
    }

    private fun normalizeThumbUrl(raw: String?, videoId: String): String {
        val cleaned = normalizeOptionalUrl(raw)
        return cleaned ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
    }

    private fun normalizeOptionalUrl(raw: String?): String? {
        val trimmed = raw?.trim()?.takeIf { it.isNotBlank() } ?: return null
        return when {
            trimmed.startsWith("//") -> "https:$trimmed"
            trimmed.startsWith("http://") -> trimmed.replaceFirst("http://", "https://")
            trimmed.startsWith("https://") -> trimmed
            else -> null
        }
    }

    private fun extractRelatedVideos(root: JsonElement, excludeId: String): List<VideoItem> {
        val out = mutableListOf<VideoItem>()
        val seen = hashSetOf(excludeId)

        fun tryParseCompactOrStandard(obj: JsonObject) {
            val id = obj["videoId"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val navUrl = (((obj["navigationEndpoint"] as? JsonObject)
                ?.get("commandMetadata") as? JsonObject)
                ?.get("webCommandMetadata") as? JsonObject)
                ?.get("url")?.jsonPrimitive?.contentOrNull.orEmpty()
            if (navUrl.startsWith("/shorts/")) return
            if (id.length == 11 && seen.add(id)) {
                val title = extractText(obj["title"])
                if (title.isNotBlank()) {
                    val channel = extractText(obj["longBylineText"])
                        .ifBlank { extractText(obj["shortBylineText"]) }
                        .ifBlank { extractText(obj["ownerText"]) }
                        .ifBlank { "Creator" }
                    val views = extractText(obj["shortViewCountText"])
                        .ifBlank { extractText(obj["viewCountText"]) }
                        .ifBlank { "HD" }
                    val published = extractText(obj["publishedTimeText"]).ifBlank { "Recent" }
                    val lengthText = extractText(obj["lengthText"])
                    val isLive = lengthText.isBlank() || lengthText.equals("LIVE", true)
                    val thumbs = ((obj["thumbnail"] as? JsonObject)?.get("thumbnails") as? JsonArray)
                    val thumb = normalizeThumbUrl(
                        thumbs?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull,
                        id
                    )
                    val avatar = normalizeOptionalUrl(
                        (((obj["channelThumbnail"] as? JsonObject)?.get("thumbnails") as? JsonArray)
                            ?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull)
                    )
                    out.add(
                        VideoItem(
                            id = id,
                            title = title,
                            channel = channel,
                            channelAvatar = avatar,
                            views = views,
                            publishedAt = published,
                            duration = if (isLive) "LIVE" else lengthText,
                            category = "Related",
                            thumbnail = thumb,
                            kind = "video",
                            isLive = isLive
                        )
                    )
                }
            }
        }

        fun tryParseLockup(lvm: JsonObject) {
            val id = lvm["contentId"]?.jsonPrimitive?.contentOrNull.orEmpty()
            if (id.length != 11 || !seen.add(id)) return
            val meta = (lvm["metadata"] as? JsonObject)?.get("lockupMetadataViewModel") as? JsonObject ?: return
            val title = extractText(meta["title"]).ifBlank { return }
            val rows = ((meta["metadata"] as? JsonObject)
                ?.get("contentMetadataViewModel") as? JsonObject)
                ?.get("metadataRows") as? JsonArray
            val rowTexts = rows.orEmpty().mapNotNull { row ->
                val parts = (row as? JsonObject)?.get("metadataParts") as? JsonArray ?: return@mapNotNull null
                parts.mapNotNull { p ->
                    extractText((p as? JsonObject)?.get("text")).takeIf { it.isNotBlank() }
                }
            }
            val channel = rowTexts.firstOrNull()?.firstOrNull() ?: "Creator"
            val metaLine = rowTexts.getOrNull(1).orEmpty()
            val views = metaLine.getOrNull(0) ?: "HD"
            val published = metaLine.getOrNull(1) ?: "Recent"
            val avatarSources = (((meta["image"] as? JsonObject)
                ?.get("decoratedAvatarViewModel") as? JsonObject)
                ?.get("avatar") as? JsonObject)
                ?.get("avatarViewModel") as? JsonObject
            val avatarUrl = normalizeOptionalUrl(
                ((avatarSources?.get("image") as? JsonObject)?.get("sources") as? JsonArray)
                    ?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
            )
            val thumbSources = (((lvm["contentImage"] as? JsonObject)
                ?.get("thumbnailViewModel") as? JsonObject)
                ?.get("image") as? JsonObject)
                ?.get("sources") as? JsonArray
            val thumbUrl = normalizeThumbUrl(
                thumbSources?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull,
                id
            )
            val overlays = ((lvm["contentImage"] as? JsonObject)
                ?.get("thumbnailViewModel") as? JsonObject)
                ?.get("overlays") as? JsonArray
            val duration = overlays.orEmpty().firstNotNullOfOrNull { ov ->
                val badges = ((ov as? JsonObject)?.get("thumbnailOverlayBadgeViewModel") as? JsonObject)
                    ?.get("thumbnailBadges") as? JsonArray
                badges?.firstOrNull()?.jsonObject
                    ?.get("thumbnailBadgeViewModel")?.jsonObject
                    ?.get("text")?.jsonPrimitive?.contentOrNull
            }.orEmpty()
            val isLive = duration.equals("LIVE", true)

            out.add(
                VideoItem(
                    id = id,
                    title = title,
                    channel = channel,
                    channelAvatar = avatarUrl,
                    views = views,
                    publishedAt = published,
                    duration = duration.ifBlank { "HD" },
                    category = "Related",
                    thumbnail = thumbUrl,
                    kind = "video",
                    isLive = isLive
                )
            )
        }

        fun walk(el: JsonElement) {
            if (out.size >= 20) return
            when (el) {
                is JsonArray -> el.forEach { walk(it) }
                is JsonObject -> {
                    (el["compactVideoRenderer"] as? JsonObject)?.let { tryParseCompactOrStandard(it); return }
                    (el["videoRenderer"] as? JsonObject)?.let { tryParseCompactOrStandard(it); return }
                    (el["gridVideoRenderer"] as? JsonObject)?.let { tryParseCompactOrStandard(it); return }
                    (el["lockupViewModel"] as? JsonObject)?.let { tryParseLockup(it); return }
                    el.values.forEach { walk(it) }
                }
                else -> Unit
            }
        }
        walk(root)
        return out
    }

    private fun jsonEscape(value: String): String = buildString {
        append('"')
        value.forEach { ch ->
            when (ch) {
                '"' -> append("\\\"")
                '\\' -> append("\\\\")
                '\n', '\r' -> append(' ')
                else -> append(ch)
            }
        }
        append('"')
    }
}
