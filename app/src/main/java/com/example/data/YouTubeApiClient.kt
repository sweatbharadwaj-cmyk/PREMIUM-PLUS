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
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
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
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private val webClientContext = """
        {
          "client": {
            "clientName": "WEB",
            "clientVersion": "2.20250214.01.00",
            "hl": "en",
            "gl": "IN"
          }
        }
    """.trimIndent()

    private val musicClientContext = """
        {
          "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20250214.01.00",
            "hl": "en",
            "gl": "IN"
          }
        }
    """.trimIndent()

    private val playerClientConfigs = listOf(
        Triple(
            "ANDROID_VR",
            "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
            """{"client":{"clientName":"ANDROID_VR","clientVersion":"1.60.19","deviceMake":"Oculus","deviceModel":"Quest 3","osName":"Android","osVersion":"12L","androidSdkVersion":32,"hl":"en","gl":"IN"}}"""
        ),
        Triple(
            "IOS",
            "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
            """{"client":{"clientName":"IOS","clientVersion":"20.10.4","deviceMake":"Apple","deviceModel":"iPhone16,2","osName":"iOS","osVersion":"18.3.2.22D82","hl":"en","gl":"IN"}}"""
        ),
        Triple(
            "ANDROID_TESTSUITE",
            "com.google.android.youtube/19.44.38 (Linux; U; Android 14) gzip",
            """{"client":{"clientName":"ANDROID_TESTSUITE","clientVersion":"1.9","androidSdkVersion":34,"hl":"en","gl":"IN"}}"""
        ),
        Triple(
            "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
            browserUa,
            """{"client":{"clientName":"TVHTML5_SIMPLY_EMBEDDED_PLAYER","clientVersion":"2.0","hl":"en","gl":"IN"},"thirdParty":{"embedUrl":"https://www.youtube.com/"}}"""
        ),
        Triple(
            "ANDROID",
            "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
            """{"client":{"clientName":"ANDROID","clientVersion":"20.10.38","androidSdkVersion":34,"hl":"en","gl":"IN"}}"""
        )
    )

    private val pipedFallbackBases = listOf(
        "https://api.piped.private.coffee",
        "https://pipedapi.kavin.rocks",
        "https://pipedapi.adminforge.de"
    )

    private val invidiousFallbackBases = listOf(
        "https://inv.nadeko.net",
        "https://yewtu.be",
        "https://invidious.nerdvpn.de"
    )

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
        liveOnly: Boolean = false
    ): List<VideoItem> = withContext(Dispatchers.IO) {
        val paramsField = if (liveOnly) ""","params":"EgJAAQ%3D%3D"""" else ""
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

    suspend fun fetchPlayableStream(videoId: String): StreamManifest? = withContext(Dispatchers.IO) {
        // 1. Direct InnerTube native clients (ANDROID_VR, IOS, ANDROID_TESTSUITE, TV_EMBED, ANDROID)
        for ((clientName, ua, ctxJson) in playerClientConfigs) {
            val payload = """{"context":$ctxJson,"videoId":${jsonEscape(videoId)},"contentCheckOk":true,"racyCheckOk":true}"""
            val reqBuilder = Request.Builder()
                .url("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
                .post(payload.toRequestBody(jsonMediaType))
                .header("User-Agent", ua)
                .header("Accept-Language", "en-IN,en;q=0.9")

            when (clientName) {
                "ANDROID_VR" -> {
                    reqBuilder.header("X-YouTube-Client-Name", "28")
                    reqBuilder.header("X-YouTube-Client-Version", "1.60.19")
                }
                "IOS" -> {
                    reqBuilder.header("X-YouTube-Client-Name", "5")
                    reqBuilder.header("X-YouTube-Client-Version", "20.10.4")
                }
                "ANDROID" -> {
                    reqBuilder.header("X-YouTube-Client-Name", "3")
                    reqBuilder.header("X-YouTube-Client-Version", "20.10.38")
                }
            }

            val manifest = runCatching {
                httpClient.newCall(reqBuilder.build()).execute().use { resp ->
                    if (!resp.isSuccessful) return@runCatching null
                    val root = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                    val status = root["playabilityStatus"]?.jsonObject?.get("status")?.jsonPrimitive?.contentOrNull
                    if (status != null && status != "OK" && status != "LIVE_STREAM_OFFLINE") {
                        return@runCatching null
                    }
                    val details = root["videoDetails"]?.jsonObject
                    val streaming = root["streamingData"]?.jsonObject ?: return@runCatching null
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
                                Triple(height, isMp4, StreamQualityOption(
                                    label = "${height}p",
                                    height = height,
                                    videoUrl = url,
                                    audioUrl = bestAudioUrl,
                                    isHls = false
                                ))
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
                        // Prefer adaptive HD streams (1080p, 720p, 480p) merged with AAC audio
                        adaptiveVideoOptions.forEach { opt ->
                            if (seenHeights.add(opt.height)) add(opt)
                        }
                        // Also include progressive muxed MP4 options as ultra-reliable backup
                        muxedOptions.forEach { opt ->
                            if (seenHeights.add(opt.height)) add(opt)
                        }
                    }

                    val bestMuxedUrl = muxedOptions.firstOrNull()?.videoUrl
                    val bestAdaptiveUrl = adaptiveVideoOptions.firstOrNull()?.videoUrl
                    val usableVideo = hlsUrl ?: bestAdaptiveUrl ?: bestMuxedUrl
                    val usableAudio = bestAudioUrl ?: bestMuxedUrl ?: hlsUrl
                    if (usableVideo == null && usableAudio == null) return@runCatching null

                    StreamManifest(
                        videoId = videoId,
                        title = details?.get("title")?.jsonPrimitive?.contentOrNull ?: "Video",
                        author = details?.get("author")?.jsonPrimitive?.contentOrNull ?: "Creator",
                        streamUrl = usableVideo,
                        audioOnlyUrl = usableAudio,
                        hlsManifestUrl = hlsUrl,
                        qualities = qualities,
                        userAgent = ua,
                        durationSec = details?.get("lengthSeconds")?.jsonPrimitive?.longOrNull ?: 0L,
                        isLive = details?.get("isLive")?.jsonPrimitive?.contentOrNull == "true"
                    )
                }
            }.getOrNull()

            if (manifest != null) return@withContext manifest
        }

        // 2. Fallback: Live Piped JSON stream resolvers
        for (base in pipedFallbackBases) {
            val piped = fetchFromPiped(base, videoId)
            if (piped != null) return@withContext piped
        }

        // 3. Fallback: Live Invidious JSON stream resolvers
        for (base in invidiousFallbackBases) {
            val inv = fetchFromInvidious(base, videoId)
            if (inv != null) return@withContext inv
        }

        null
    }

    private fun fetchFromPiped(baseUrl: String, videoId: String): StreamManifest? {
        val req = Request.Builder()
            .url("$baseUrl/streams/$videoId")
            .header("User-Agent", browserUa)
            .header("Accept", "application/json")
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val obj = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                val hlsUrl = obj["hls"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
                val audioStreams = obj["audioStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val bestAudio = audioStreams
                    .sortedByDescending { it["bitrate"]?.jsonPrimitive?.intOrNull ?: 0 }
                    .mapNotNull { it["url"]?.jsonPrimitive?.contentOrNull?.takeIf { u -> u.startsWith("http") } }
                    .firstOrNull()
                val videoStreams = obj["videoStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val qualities = buildList {
                    if (hlsUrl != null) {
                        add(StreamQualityOption("Auto HD", 1080, hlsUrl, null, isHls = true))
                    }
                    val seen = HashSet<Int>()
                    videoStreams
                        .mapNotNull { v ->
                            val url = v["url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") } ?: return@mapNotNull null
                            val videoOnly = v["videoOnly"]?.jsonPrimitive?.contentOrNull == "true"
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
                if (qualities.isEmpty() && bestAudio == null) return@runCatching null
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
                    isLive = obj["livestream"]?.jsonPrimitive?.contentOrNull == "true"
                )
            }
        }.getOrNull()
    }

    private fun fetchFromInvidious(baseUrl: String, videoId: String): StreamManifest? {
        val req = Request.Builder()
            .url("$baseUrl/api/v1/videos/$videoId")
            .header("User-Agent", browserUa)
            .header("Accept", "application/json")
            .build()
        return runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val obj = json.parseToJsonElement(resp.body?.string().orEmpty()).jsonObject
                val hlsUrl = obj["hlsUrl"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") }
                val formatStreams = obj["formatStreams"]?.jsonArray.orEmpty().map { it.jsonObject }
                val adaptive = obj["adaptiveFormats"]?.jsonArray.orEmpty().map { it.jsonObject }
                val bestAudio = adaptive
                    .filter { it["type"]?.jsonPrimitive?.contentOrNull?.startsWith("audio/") == true }
                    .mapNotNull { it["url"]?.jsonPrimitive?.contentOrNull?.takeIf { u -> u.startsWith("http") } }
                    .firstOrNull()
                val qualities = buildList {
                    if (hlsUrl != null) {
                        add(StreamQualityOption("Auto HD", 1080, hlsUrl, null, isHls = true))
                    }
                    val seen = HashSet<Int>()
                    formatStreams.mapNotNull { f ->
                        val url = f["url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("http") } ?: return@mapNotNull null
                        val res = f["resolution"]?.jsonPrimitive?.contentOrNull.orEmpty()
                        val height = Regex("(\\d{3,4})").find(res)?.groupValues?.get(1)?.toIntOrNull() ?: 360
                        StreamQualityOption("${height}p", height, url, null, isHls = false)
                    }.sortedByDescending { it.height }.forEach { if (seen.add(it.height)) add(it) }
                }
                if (qualities.isEmpty() && bestAudio == null) return@runCatching null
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
                    isLive = obj["liveNow"]?.jsonPrimitive?.contentOrNull == "true"
                )
            }
        }.getOrNull()
    }

    suspend fun fetchNextDetails(videoId: String): NextVideoPayload = withContext(Dispatchers.IO) {
        val payload = """{"context":$webClientContext,"videoId":${jsonEscape(videoId)}}"""
        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/next?prettyPrint=false")
            .post(payload.toRequestBody(jsonMediaType))
            .header("User-Agent", browserUa)
            .header("Origin", "https://www.youtube.com")
            .build()

        runCatching {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext NextVideoPayload()
                val root = json.parseToJsonElement(resp.body?.string().orEmpty())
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
            val cleanQuery = "$title $artist"
                .replace(Regex("""\([^)]*(?:official|video|audio|4k|hd|lyrics)[^)]*\)""", RegexOption.IGNORE_CASE), " ")
                .replace(Regex("""\|.*$"""), "")
                .trim()
            val url = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
                .addQueryParameter("q", cleanQuery)
                .build()
            val req = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .header("User-Agent", "BananaPlayNative/1.0")
                .build()
            runCatching {
                httpClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@withContext Pair(emptyList(), "")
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

    private fun parseLrc(rawLrc: String): List<SyncedLyricLine> {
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
                val bestThumb = thumbList?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
                    ?: "https://i.ytimg.com/vi/$id/hqdefault.jpg"
                val avatarList = (((vr["channelThumbnailSupportedRenderers"] as? JsonObject)
                    ?.get("channelThumbnailWithLinkRenderer") as? JsonObject)
                    ?.get("thumbnail") as? JsonObject)
                    ?.get("thumbnails") as? JsonArray
                val avatarUrl = avatarList?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull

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
            val avatarUrl = ((avatarSources?.get("image") as? JsonObject)?.get("sources") as? JsonArray)
                ?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
            val thumbSources = (((lvm["contentImage"] as? JsonObject)
                ?.get("thumbnailViewModel") as? JsonObject)
                ?.get("image") as? JsonObject)
                ?.get("sources") as? JsonArray
            val thumbUrl = thumbSources?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
                ?: "https://i.ytimg.com/vi/$id/hqdefault.jpg"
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

    private fun extractRelatedVideos(root: JsonElement, excludeId: String): List<VideoItem> {
        val out = mutableListOf<VideoItem>()
        val seen = hashSetOf(excludeId)

        fun walk(el: JsonElement) {
            if (out.size >= 20) return
            when (el) {
                is JsonArray -> el.forEach { walk(it) }
                is JsonObject -> {
                    val cvr = el["compactVideoRenderer"] as? JsonObject
                    if (cvr != null) {
                        val id = cvr["videoId"]?.jsonPrimitive?.contentOrNull.orEmpty()
                        if (id.length == 11 && seen.add(id)) {
                            val title = extractText(cvr["title"])
                            if (title.isNotBlank()) {
                                val channel = extractText(cvr["longBylineText"]).ifBlank { extractText(cvr["shortBylineText"]) }.ifBlank { "Creator" }
                                val views = extractText(cvr["shortViewCountText"]).ifBlank { "HD" }
                                val published = extractText(cvr["publishedTimeText"]).ifBlank { "Recent" }
                                val duration = extractText(cvr["lengthText"]).ifBlank { "LIVE" }
                                val thumbs = ((cvr["thumbnail"] as? JsonObject)?.get("thumbnails") as? JsonArray)
                                val thumb = thumbs?.lastOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
                                    ?: "https://i.ytimg.com/vi/$id/hqdefault.jpg"
                                out.add(
                                    VideoItem(
                                        id = id,
                                        title = title,
                                        channel = channel,
                                        views = views,
                                        publishedAt = published,
                                        duration = duration,
                                        category = "Related",
                                        thumbnail = thumb,
                                        kind = "video",
                                        isLive = duration.equals("LIVE", true)
                                    )
                                )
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
