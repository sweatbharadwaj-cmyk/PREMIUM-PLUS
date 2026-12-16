package com.example.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.auth.AuthUserInfo
import com.example.data.CloudSyncRepository
import com.example.data.LocalPrefsStore
import com.example.data.PersistedAppState
import com.example.data.RadioRepository
import com.example.data.YouTubeApiClient
import com.example.model.AcousticPresets
import com.example.model.MediaCatalog
import com.example.model.MediaPrefs
import com.example.model.RadioStation
import com.example.model.SponsorSegment
import com.example.model.StreamManifest
import com.example.model.StreamQualityOption
import com.example.model.SubscribedChannel
import com.example.model.SyncedLyricLine
import com.example.model.VideoChapter
import com.example.model.VideoItem
import com.example.model.WatchProgressEntry
import com.example.model.extractYouTubeVideoId
import com.example.player.ActivePlaybackMode
import com.example.player.PlaybackSnapshot
import com.example.player.UnifiedMediaController
import com.example.ui.theme.GlobalAppTheme
import com.example.ui.theme.GlobalThemeCatalog
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class RootTab { HOME, MUSIC, RADIO }

data class BananaPlayUiState(
    val authUser: AuthUserInfo? = null,
    val isCloudSynced: Boolean = false,
    val cloudSyncError: String? = null,

    val selectedTab: RootTab = RootTab.HOME,
    val activeTheme: GlobalAppTheme = GlobalThemeCatalog.defaultTheme(),
    val mediaPrefs: MediaPrefs = MediaPrefs(),
    val acousticPresetId: String = "8D Audio",

    // Home Feed
    val selectedCategory: String = "For You",
    val selectedLiveTopic: String = "All Live",
    val homeSearchQuery: String = "",
    val searchSuggestions: List<String> = emptyList(),
    val homeVideos: List<VideoItem> = emptyList(),
    val isHomeLoading: Boolean = true,
    val isHomeRefreshing: Boolean = false,
    val isHomeAppending: Boolean = false,

    // Native Video Player
    val activeVideo: VideoItem? = null,
    val isPlayerMinimized: Boolean = false,
    val selectedQualityLabel: String = "Auto",
    val streamError: String? = null,
    val sponsorSegments: List<SponsorSegment> = emptyList(),
    val chapters: List<VideoChapter> = emptyList(),
    val relatedVideos: List<VideoItem> = emptyList(),

    // Stream state & Sleep Timer
    val isResolvingStream: Boolean = false,
    val activeManifest: StreamManifest? = null,
    val playerSleepRemainingSec: Int = 0,

    // Crystal Music Hub
    val selectedMusicPlatform: String = "ytmusic",
    val selectedMusicMood: String = "Trending",
    val musicSearchQuery: String = "",
    val musicTracks: List<VideoItem> = emptyList(),
    val isMusicLoading: Boolean = false,
    val activeMusicTrack: VideoItem? = null,
    val musicRepeat: Boolean = false,
    val musicShuffle: Boolean = false,
    val syncedLyrics: List<SyncedLyricLine> = emptyList(),
    val plainLyrics: String = "",
    val isLyricsLoading: Boolean = false,

    // Live Radio Hub
    val selectedRadioCategory: String = "Hindi Music",
    val radioSearchQuery: String = "",
    val radioStations: List<RadioStation> = emptyList(),
    val isRadioLoading: Boolean = false,
    val activeRadioStation: RadioStation? = null,
    val favoriteRadioIds: List<String> = emptyList(),

    // User Library & Modals
    val watchHistory: List<VideoItem> = emptyList(),
    val watchProgress: Map<String, WatchProgressEntry> = emptyMap(),
    val savedQueue: List<VideoItem> = emptyList(),
    val subscriptions: List<SubscribedChannel> = emptyList(),
    val recentSearches: List<String> = emptyList(),
    val pinnedTopics: List<String> = emptyList(),
    val blockedChannels: List<String> = emptyList(),
    val channelWatchCounts: Map<String, Int> = emptyMap(),
    val categoryWatchCounts: Map<String, Int> = emptyMap(),
    val keywordWatchCounts: Map<String, Int> = emptyMap(),
    val showThemeStudio: Boolean = false,
    val showYouHub: Boolean = false,
    val toastMessage: String? = null
)

class MainViewModel(
    application: Application,
    private val authUser: AuthUserInfo,
    private val cloudRepo: CloudSyncRepository
) : AndroidViewModel(application) {
    private val uid: String = authUser.uid
    private val isGuestSession: Boolean = authUser.isGuest
    private val api = YouTubeApiClient()
    private val radioRepo = RadioRepository()
    private val prefsStore = LocalPrefsStore(application)
    val mediaController = UnifiedMediaController(application)

    private val _uiState = MutableStateFlow(BananaPlayUiState(authUser = authUser))
    val uiState: StateFlow<BananaPlayUiState> = _uiState.asStateFlow()

    val playbackState: StateFlow<PlaybackSnapshot> = mediaController.snapshot
    val visualizerBars: StateFlow<FloatArray> = mediaController.visualizerBars

    private var homePage = 0
    private var prefetchedHomePage: List<VideoItem> = emptyList()
    private var homeLoadJob: Job? = null
    private var homePrefetchJob: Job? = null
    private var homeAppendJob: Job? = null
    private var musicLoadJob: Job? = null
    private var radioLoadJob: Job? = null
    private var streamLoadJob: Job? = null
    private var bufferingWatchdogJob: Job? = null
    private var sleepTimerJob: Job? = null
    private var sponsorLoopJob: Job? = null
    private var cloudObserveJob: Job? = null
    private var suggestJob: Job? = null
    private var musicLoadedOnce = false
    private var radioLoadedOnce = false
    private val triedQualityLabels = HashSet<String>()
    private val triedMirrorTags = HashSet<String>()
    private var triedMusicFallbackUrl = false
    private var lastProgressSaveAtMs = 0L

    private val categoryQueryPools: Map<String, List<String>> = mapOf(
        "For You" to listOf(
            "trending videos india today",
            "popular hindi tech science podcast latest",
            "latest bollywood trailers music 4k",
            "cricket highlights india latest hd",
            "hindi documentary motivation business stories"
        ),
        "Motivation" to listOf(
            "premanand ji maharaj latest satsang pravachan vrindavan",
            "osho hindi pravachan meditation life wisdom",
            "hindi motivational podcast self improvement discipline",
            "best hindi book summary atomic habits chanakya niti"
        ),
        "AI" to listOf(
            "new ai tools news today hindi english",
            "artificial intelligence latest update gemini openai claude",
            "ai agents coding automation tutorial latest"
        ),
        "Tech & Mobile" to listOf(
            "latest smartphone launch review india",
            "flagship phone camera comparison latest india",
            "gadgets laptops earbuds new launch review india"
        ),
        "Coding" to listOf(
            "kotlin jetpack compose android tutorial project",
            "web development react typescript ai build latest",
            "system design backend software engineering latest"
        ),
        "News & Current Affairs" to listOf(
            "daily current affairs today hindi english india",
            "today breaking news india world headlines",
            "geopolitics india world affairs latest analysis"
        ),
        "Education" to listOf(
            "upsc cse preparation strategy current affairs",
            "science and technology lecture upsc ssc",
            "khan sir studyiq drishti ias latest lecture"
        ),
        "Music" to listOf(
            "new bollywood song official video 4k latest",
            "arijit singh shreya ghoshal latest romantic songs",
            "coke studio india unplugged live song"
        ),
        "4K Cinema" to listOf(
            "4k 60fps hdr ultra hd cinematic nature wildlife",
            "4k hdr scenic earth aerial drone mountains",
            "4k hdr night city tokyo dubai drone"
        ),
        "Live" to listOf(
            "india live news channel stream today",
            "live 24/7 lofi chill study radio music",
            "earth from space nasa 4k live cam"
        ),
        "Movies & Trailers" to listOf(
            "official movie trailer 4k india latest new",
            "south indian action movie trailer hindi 4k"
        ),
        "Cricket & Sports" to listOf(
            "cricket match highlights latest full hd india",
            "ipl t20 cricket thriller highlights"
        ),
        "Podcasts" to listOf(
            "hindi podcast latest episode full",
            "raj shamani ranveer show nikhil kamath podcast"
        ),
        "Gaming" to listOf(
            "pc gaming gameplay 4k 60fps ultra graphics",
            "gta 5 rdr2 cyberpunk 4k realistic gameplay"
        ),
        "Science & Space" to listOf(
            "space science documentary latest 4k",
            "isro nasa rocket launch space news latest"
        ),
        "Finance & Business" to listOf(
            "indian stock market nifty sensex analysis today",
            "personal finance investing mutual funds india"
        ),
        "Health & Fitness" to listOf(
            "home workout fitness routine science",
            "yoga pranayama morning routine wellness india"
        )
    )

    private val liveSubtopicQueries = mapOf(
        "All Live" to "live news music sports india 24/7",
        "News India" to "india hindi news live channel tv",
        "24/7 Music" to "hindi bollywood lofi music radio 24/7 live",
        "Sports & Cricket" to "cricket football sports live match stream",
        "4K Space & Earth" to "earth from space nasa 4k nature live cam",
        "Gaming Live" to "bgmi gta valorant gaming live stream india"
    )

    init {
        mediaController.onTrackEnded = { handlePlaybackEnded() }
        mediaController.onStreamError = { _ -> tryFallbackStreamQuality() }
        startSponsorBlockAndProgressLoop()

        viewModelScope.launch {
            launch { api.warmupResolvers() }
            val saved = prefsStore.stateFlow.first()
            applyPersistedState(saved)
            val isFirebaseMatch = !isGuestSession && runCatching {
                Firebase.auth.currentUser?.uid == uid
            }.getOrDefault(false)
            if (isFirebaseMatch) {
                cloudRepo.ensureUserProfile(
                    user = authUser,
                    fallbackPrefs = saved.mediaPrefs,
                    themeId = saved.themeId,
                    acousticPresetId = saved.acousticPresetId
                )
                startCloudObservation()
            }
            loadHomeCategory("For You")
        }
    }

    private fun startCloudObservation() {
        cloudObserveJob?.cancel()
        cloudObserveJob = viewModelScope.launch {
            cloudRepo.observeUserCloudState(uid).collect { cloud ->
                val prof = cloud.profile
                if (prof != null) {
                    val syncedTheme = GlobalThemeCatalog.byId(prof.themeId)
                    val syncedPrefs = _uiState.value.mediaPrefs.copy(
                        sponsorBlock = prof.sponsorBlock,
                        autoplayNext = prof.autoplayNext,
                        backgroundAudio = prof.backgroundAudio,
                        playbackSpeed = prof.playbackSpeed.toFloat().coerceIn(0.25f, 3.0f),
                        aspectMode = prof.aspectMode
                    )
                    mediaController.setPlaybackSpeedAndPitch(syncedPrefs.playbackSpeed, 1.0f)
                    mediaController.applyAcousticPreset(AcousticPresets.byId(prof.acousticPresetId))

                    _uiState.update { st ->
                        st.copy(
                            isCloudSynced = true,
                            cloudSyncError = cloud.syncError,
                            activeTheme = syncedTheme,
                            acousticPresetId = prof.acousticPresetId,
                            mediaPrefs = syncedPrefs,
                            pinnedTopics = prof.pinnedTopics,
                            blockedChannels = prof.blockedChannels,
                            favoriteRadioIds = prof.favoriteRadioIds,
                            recentSearches = prof.recentSearches,
                            watchHistory = cloud.watchHistory,
                            watchProgress = cloud.watchProgress,
                            savedQueue = cloud.savedQueue,
                            subscriptions = cloud.subscriptions
                        )
                    }
                } else {
                    _uiState.update { st ->
                        st.copy(
                            cloudSyncError = cloud.syncError,
                            watchHistory = if (cloud.watchHistory.isNotEmpty()) cloud.watchHistory else st.watchHistory,
                            watchProgress = if (cloud.watchProgress.isNotEmpty()) cloud.watchProgress else st.watchProgress,
                            savedQueue = if (cloud.savedQueue.isNotEmpty()) cloud.savedQueue else st.savedQueue,
                            subscriptions = if (cloud.subscriptions.isNotEmpty()) cloud.subscriptions else st.subscriptions
                        )
                    }
                }
            }
        }
    }

    fun prepareForSignOut() {
        cloudObserveJob?.cancel()
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        sleepTimerJob?.cancel()
        mediaController.stop()
    }

    fun pauseForBackgroundIfDisabled() {
        if (!_uiState.value.mediaPrefs.backgroundAudio) {
            mediaController.pause()
        }
    }

    private fun applyPersistedState(saved: PersistedAppState) {
        val theme = GlobalThemeCatalog.byId(saved.themeId)
        mediaController.setVolume(saved.mediaPrefs.volume)
        mediaController.setPlaybackSpeedAndPitch(saved.mediaPrefs.playbackSpeed, 1.0f)
        mediaController.applyAcousticPreset(AcousticPresets.byId(saved.acousticPresetId))
        _uiState.update {
            it.copy(
                activeTheme = theme,
                mediaPrefs = saved.mediaPrefs,
                acousticPresetId = saved.acousticPresetId,
                watchHistory = saved.watchHistory,
                watchProgress = saved.watchProgress,
                savedQueue = saved.savedQueue,
                subscriptions = saved.subscriptions,
                recentSearches = saved.recentSearches,
                pinnedTopics = saved.pinnedTopics,
                blockedChannels = saved.blockedChannels,
                favoriteRadioIds = saved.favoriteRadioIds,
                channelWatchCounts = saved.channelWatchCounts,
                categoryWatchCounts = saved.categoryWatchCounts,
                keywordWatchCounts = saved.keywordWatchCounts
            )
        }
    }

    fun selectTab(tab: RootTab) {
        _uiState.update { it.copy(selectedTab = tab, showYouHub = false) }
        if (tab == RootTab.MUSIC && !musicLoadedOnce) {
            musicLoadedOnce = true
            loadMusicFeed(_uiState.value.selectedMusicPlatform, _uiState.value.selectedMusicMood)
        }
        if (tab == RootTab.RADIO && !radioLoadedOnce) {
            radioLoadedOnce = true
            loadRadioStations(_uiState.value.selectedRadioCategory, "")
        }
    }

    // ==================== HOME FEED (REAL YOUTUBE BROWSE + PERSONALIZED) ====================

    fun loadHomeCategory(category: String, isRefresh: Boolean = false) {
        homeLoadJob?.cancel()
        homePrefetchJob?.cancel()
        homeAppendJob?.cancel()
        homePage = 0
        prefetchedHomePage = emptyList()

        val prev = _uiState.value
        val isSwitchingCategory = category != prev.selectedCategory || prev.homeSearchQuery.isNotBlank()

        _uiState.update {
            it.copy(
                selectedCategory = category,
                homeSearchQuery = "",
                homeVideos = if (isSwitchingCategory) emptyList() else it.homeVideos,
                isHomeLoading = !isRefresh && (it.homeVideos.isEmpty() || isSwitchingCategory),
                isHomeRefreshing = isRefresh
            )
        }

        homeLoadJob = viewModelScope.launch {
            val isLive = category == "Live"
            val combined = when {
                category == "For You" -> loadPersonalizedYouTubeHome()
                isLive -> {
                    val query = liveSubtopicQueries[_uiState.value.selectedLiveTopic] ?: "live news music india 24/7"
                    api.searchVideos(query, category, limit = 26, liveOnly = true)
                }
                else -> {
                    val query = queryForHomeCategory(category, 0)
                    val freshDef = async { api.searchVideos(query, category, limit = 20, freshOnly = true) }
                    val newestDef = async { api.searchVideos(query, category, limit = 16, sortByNewest = true) }
                    val freshItems = freshDef.await()
                    val newestItems = newestDef.await()
                    val merged = LinkedHashMap<String, VideoItem>()
                    newestItems.forEach { merged.putIfAbsent(it.id, it) }
                    freshItems.forEach { merged.putIfAbsent(it.id, it) }
                    val baseList = if (merged.isNotEmpty()) {
                        merged.values.toList()
                    } else {
                        api.searchVideos(query, category, limit = 26)
                    }
                    rankByFreshness(baseList)
                }
            }

            val filtered = filterBlocked(combined)
            _uiState.update { st ->
                st.copy(
                    homeVideos = if (filtered.isNotEmpty()) filtered else st.homeVideos,
                    isHomeLoading = false,
                    isHomeRefreshing = false
                )
            }
            prefetchNextHomePage(category, 1, isLive = isLive)
        }
    }

    private suspend fun loadPersonalizedYouTubeHome(): List<VideoItem> {
        val st = _uiState.value

        // Build ranked seed queries from what the user watches & searches most
        val rankedSeedQueries = buildAlgorithmSeedQueries(st)

        val homeDef = viewModelScope.async { api.fetchBrowseFeed("FEwhat_to_watch", "For You", limit = 22) }
        val trendingDef = viewModelScope.async { api.fetchBrowseFeed("FEtrending", "For You", limit = 20) }
        val freshTrendingDef = viewModelScope.async {
            api.searchVideos("trending new videos today india", "For You", limit = 18, freshOnly = true)
        }
        val newestTodayDef = viewModelScope.async {
            api.searchVideos("new latest video today india", "For You", limit = 14, sortByNewest = true)
        }
        val seedDefs = rankedSeedQueries.take(3).map { seed ->
            viewModelScope.async { api.searchVideos(seed, "For You", limit = 14, freshOnly = true) }
        }

        val personalItems = seedDefs.flatMap { it.await() }
        val newestTodayItems = newestTodayDef.await()
        val freshTrendingItems = freshTrendingDef.await()
        val trendingItems = trendingDef.await()
        val homeItems = homeDef.await()

        val merged = LinkedHashMap<String, VideoItem>()
        val sourceRanks = HashMap<String, Double>()
        personalItems.forEachIndexed { idx, item ->
            merged.putIfAbsent(item.id, item)
            sourceRanks[item.id] = maxOf(sourceRanks[item.id] ?: 0.0, 26.0 - idx * 0.6)
        }
        freshTrendingItems.forEachIndexed { idx, item ->
            merged.putIfAbsent(item.id, item)
            sourceRanks[item.id] = maxOf(sourceRanks[item.id] ?: 0.0, 22.0 - idx * 0.5)
        }
        newestTodayItems.forEachIndexed { idx, item ->
            merged.putIfAbsent(item.id, item)
            sourceRanks[item.id] = maxOf(sourceRanks[item.id] ?: 0.0, 18.0 - idx * 0.5)
        }
        trendingItems.forEachIndexed { idx, item ->
            merged.putIfAbsent(item.id, item)
            sourceRanks[item.id] = maxOf(sourceRanks[item.id] ?: 0.0, 15.0 - idx * 0.3)
        }
        homeItems.forEachIndexed { idx, item ->
            merged.putIfAbsent(item.id, item)
            sourceRanks[item.id] = maxOf(sourceRanks[item.id] ?: 0.0, 12.0 - idx * 0.3)
        }

        if (merged.isEmpty()) {
            val fallback = api.searchVideos(queryForHomeCategory("For You", 0), "For You", limit = 26, freshOnly = true)
            fallback.forEach { merged.putIfAbsent(it.id, it) }
        }
        return rankVideosByAlgorithm(merged.values.toList(), st, sourceRanks)
    }

    private fun buildAlgorithmSeedQueries(st: BananaPlayUiState): List<String> {
        val seeds = LinkedHashSet<String>()

        // 1. Most-watched creators (watch counts + watch history recency)
        val channelScores = HashMap<String, Double>()
        st.channelWatchCounts.forEach { (ch, count) ->
            channelScores[ch] = (channelScores[ch] ?: 0.0) + count * 10.0
        }
        st.watchHistory.take(15).forEachIndexed { idx, v ->
            val progressBonus = st.watchProgress[v.id]?.let { prog ->
                if (prog.durationSec > 10L && prog.currentSec * 100L / prog.durationSec >= 40L) 8.0 else 0.0
            } ?: 0.0
            channelScores[v.channel] = (channelScores[v.channel] ?: 0.0) + (10.0 - idx * 0.5) + progressBonus
        }
        channelScores.entries
            .filter { it.key.isNotBlank() && it.key != "Direct Link" && it.key != "YouTube" }
            .sortedByDescending { it.value }
            .take(2)
            .forEach { (channel, _) -> seeds.add("$channel latest") }

        // 2. Top watched categories & keywords & pinned topics
        st.pinnedTopics.take(2).forEach { seeds.add("$it latest") }
        st.categoryWatchCounts.entries
            .filter { it.key !in setOf("For You", "Search", "Subscriptions") }
            .sortedByDescending { it.value }
            .take(2)
            .forEach { (cat, _) ->
                val pool = categoryQueryPools[cat]
                if (!pool.isNullOrEmpty()) seeds.add(pool.first()) else seeds.add("$cat latest")
            }

        val topKeywords = st.keywordWatchCounts.entries
            .sortedByDescending { it.value }
            .take(3)
            .map { it.key }
        if (topKeywords.size >= 2) {
            seeds.add(topKeywords.joinToString(" ") + " latest")
        } else if (st.recentSearches.isNotEmpty()) {
            seeds.add("${st.recentSearches.first()} latest")
        }

        return seeds.toList()
    }

    private fun freshnessScore(publishedAt: String): Double {
        val p = publishedAt.trim().lowercase()
        if (p.isEmpty() || p == "recent") return 6.0
        if (p.contains("live") || p.contains("just now") || p.contains("second")) return 50.0
        if (p.contains("minute")) return 46.0
        val num = Regex("(\\d+)").find(p)?.groupValues?.get(1)?.toIntOrNull() ?: 1
        return when {
            p.contains("hour") -> (42.0 - num * 0.8).coerceAtLeast(28.0)
            p.contains("day") -> when {
                num <= 1 -> 24.0
                num <= 3 -> 18.0
                else -> 12.0
            }
            p.contains("week") -> if (num <= 1) 4.0 else -6.0
            p.contains("month") -> -18.0
            p.contains("year") -> -36.0
            else -> 4.0
        }
    }

    private fun rankByFreshness(candidates: List<VideoItem>): List<VideoItem> {
        if (candidates.size <= 1) return candidates
        return candidates
            .mapIndexed { idx, video ->
                val score = freshnessScore(video.publishedAt) - idx * 0.35
                video to score
            }
            .sortedByDescending { it.second }
            .map { it.first }
    }

    private fun rankVideosByAlgorithm(
        candidates: List<VideoItem>,
        st: BananaPlayUiState = _uiState.value,
        sourceBonus: Map<String, Double> = emptyMap()
    ): List<VideoItem> {
        if (candidates.size <= 1) return candidates

        val historyIds = st.watchHistory.map { it.id }.toSet()
        val channelCountLower = st.channelWatchCounts.entries.associate { it.key.lowercase() to it.value }

        // Average completion ratio per channel from watchProgress
        val channelCompletionBonus = HashMap<String, Double>()
        for (hist in st.watchHistory) {
            val prog = st.watchProgress[hist.id] ?: continue
            if (prog.durationSec > 10L) {
                val ratio = prog.currentSec.toDouble() / prog.durationSec.toDouble()
                if (ratio >= 0.40) {
                    val key = hist.channel.lowercase()
                    channelCompletionBonus[key] = maxOf(channelCompletionBonus[key] ?: 0.0, ratio * 22.0)
                }
            }
        }

        val pinnedTokens = st.pinnedTopics.flatMap { extractTopicKeywords(it) }.toSet()
        val recentSearchTokens = st.recentSearches.take(5).flatMap { extractTopicKeywords(it) }.toSet()

        val scored = candidates.mapIndexed { idx, video ->
            val chLower = video.channel.lowercase()
            val chWatches = channelCountLower[chLower] ?: 0
            val catWatches = st.categoryWatchCounts[video.category] ?: 0
            val titleTokens = extractTopicKeywords(video.title)

            var score = (sourceBonus[video.id] ?: (10.0 - idx * 0.25)) + freshnessScore(video.publishedAt)
            score += chWatches * 28.0
            score += channelCompletionBonus[chLower] ?: 0.0
            score += catWatches * 16.0

            for (tok in titleTokens) {
                score += (st.keywordWatchCounts[tok] ?: 0) * 10.0
                if (tok in pinnedTokens) score += 26.0
                if (tok in recentSearchTokens) score += 14.0
            }

            // Slightly demote already-watched videos so fresh videos rise to top
            if (video.id in historyIds) {
                val prog = st.watchProgress[video.id]
                val completed = prog != null && prog.durationSec > 10L && prog.currentSec.toDouble() / prog.durationSec.toDouble() >= 0.75
                score -= if (completed) 55.0 else 25.0
            }

            video to score
        }.toMutableList()

        // Diversity-aware greedy selection: prevents a single channel from dominating every consecutive slot
        val result = ArrayList<VideoItem>(scored.size)
        val pickedChannelCounts = HashMap<String, Int>()
        while (scored.isNotEmpty()) {
            var bestIdx = 0
            var bestAdjusted = Double.NEGATIVE_INFINITY
            for (i in scored.indices) {
                val (vid, baseScore) = scored[i]
                val chPenalty = (pickedChannelCounts[vid.channel.lowercase()] ?: 0) * 18.0
                val adjusted = baseScore - chPenalty
                if (adjusted > bestAdjusted) {
                    bestAdjusted = adjusted
                    bestIdx = i
                }
            }
            val chosen = scored.removeAt(bestIdx).first
            result.add(chosen)
            val key = chosen.channel.lowercase()
            pickedChannelCounts[key] = (pickedChannelCounts[key] ?: 0) + 1
        }
        return result
    }

    fun selectLiveSubtopic(topic: String) {
        _uiState.update { it.copy(selectedLiveTopic = topic) }
        loadHomeCategory("Live")
    }

    fun updateSearchSuggestions(draftQuery: String) {
        suggestJob?.cancel()
        if (draftQuery.trim().length < 2) {
            _uiState.update { it.copy(searchSuggestions = emptyList()) }
            return
        }
        suggestJob = viewModelScope.launch {
            delay(220L)
            val list = api.fetchSearchSuggestions(draftQuery)
            _uiState.update { it.copy(searchSuggestions = list) }
        }
    }

    fun searchHome(rawQuery: String) {
        val clean = rawQuery.trim()
        if (clean.isEmpty()) return

        val extractedId = extractYouTubeVideoId(clean)
        if (extractedId != null) {
            val directItem = VideoItem(
                id = extractedId,
                title = "Direct Stream ($extractedId)",
                channel = "Direct Link",
                thumbnail = "https://i.ytimg.com/vi/$extractedId/hqdefault.jpg"
            )
            _uiState.update { it.copy(showYouHub = false, searchSuggestions = emptyList()) }
            openVideo(directItem)
            return
        }

        recordRecentSearch(clean)
        homeLoadJob?.cancel()
        homePrefetchJob?.cancel()
        homeAppendJob?.cancel()
        homePage = 0
        prefetchedHomePage = emptyList()

        _uiState.update {
            it.copy(
                selectedTab = RootTab.HOME,
                homeSearchQuery = clean,
                searchSuggestions = emptyList(),
                homeVideos = emptyList(),
                isHomeLoading = true,
                showYouHub = false
            )
        }

        homeLoadJob = viewModelScope.launch {
            val freshDef = async { api.searchVideos(clean, "Search", limit = 20, freshOnly = true) }
            val defaultDef = async { api.searchVideos(clean, "Search", limit = 20) }
            val merged = LinkedHashMap<String, VideoItem>()
            freshDef.await().forEach { merged.putIfAbsent(it.id, it) }
            defaultDef.await().forEach { merged.putIfAbsent(it.id, it) }
            val results = rankByFreshness(filterBlocked(merged.values.toList()))
            _uiState.update { it.copy(homeVideos = results, isHomeLoading = false) }
            prefetchNextHomePage(clean, 1, isSearch = true)
        }
    }

    fun clearHomeSearch() {
        loadHomeCategory(_uiState.value.selectedCategory)
    }

    fun loadMoreHomeVideos() {
        val st = _uiState.value
        if (st.isHomeLoading) return

        if (prefetchedHomePage.isNotEmpty()) {
            val buffered = prefetchedHomePage
            prefetchedHomePage = emptyList()
            homePage += 1
            appendUniqueHomeVideos(buffered)
            val key = st.homeSearchQuery.ifBlank { st.selectedCategory }
            prefetchNextHomePage(key, homePage + 1, isSearch = st.homeSearchQuery.isNotBlank(), isLive = st.selectedCategory == "Live")
            return
        }

        if (homeAppendJob?.isActive == true) return
        homeAppendJob = viewModelScope.launch {
            _uiState.update { it.copy(isHomeAppending = true) }
            val nextPage = homePage + 1
            val isSearch = st.homeSearchQuery.isNotBlank()
            val isLive = !isSearch && st.selectedCategory == "Live"
            val query = if (isSearch) {
                "${st.homeSearchQuery} latest $nextPage"
            } else {
                queryForHomeCategory(st.selectedCategory, nextPage)
            }
            val batch = filterBlocked(
                api.searchVideos(query, st.selectedCategory, limit = 22, liveOnly = isLive, freshOnly = !isLive)
            )
            if (batch.isNotEmpty()) {
                homePage = nextPage
                appendUniqueHomeVideos(batch)
            }
            _uiState.update { it.copy(isHomeAppending = false) }
            val key = st.homeSearchQuery.ifBlank { st.selectedCategory }
            prefetchNextHomePage(key, homePage + 1, isSearch = isSearch, isLive = isLive)
        }
    }

    private fun prefetchNextHomePage(key: String, page: Int, isSearch: Boolean = false, isLive: Boolean = false) {
        homePrefetchJob?.cancel()
        homePrefetchJob = viewModelScope.launch {
            val query = if (isSearch) "$key best $page" else queryForHomeCategory(key, page)
            prefetchedHomePage = filterBlocked(
                api.searchVideos(query, key, limit = 22, liveOnly = isLive, freshOnly = !isLive)
            )
        }
    }

    private fun appendUniqueHomeVideos(incoming: List<VideoItem>) {
        _uiState.update { st ->
            val seen = st.homeVideos.mapTo(HashSet(st.homeVideos.size + incoming.size)) { it.id }
            val fresh = incoming.filter { seen.add(it.id) }
            if (fresh.isEmpty()) st else {
                val ordered = if (st.selectedCategory == "For You" && st.homeSearchQuery.isBlank()) {
                    rankVideosByAlgorithm(fresh, st)
                } else {
                    rankByFreshness(fresh)
                }
                st.copy(homeVideos = st.homeVideos + ordered)
            }
        }
    }

    private fun queryForHomeCategory(category: String, page: Int): String {
        val st = _uiState.value
        if (category == "For You") {
            val dynamicSeeds = buildAlgorithmSeedQueries(st)
            if (dynamicSeeds.isNotEmpty() && (page % 2 == 1 || st.channelWatchCounts.isNotEmpty())) {
                return dynamicSeeds[page % dynamicSeeds.size]
            }
        }
        val pool = categoryQueryPools[category] ?: listOf("$category latest video india", "$category trending 4k")
        val base = pool[page % pool.size]
        val cycle = page / pool.size
        return if (cycle == 0) base else "$base new $cycle"
    }

    private fun filterBlocked(items: List<VideoItem>): List<VideoItem> {
        val blocked = _uiState.value.blockedChannels.map { it.lowercase() }.toSet()
        if (blocked.isEmpty()) return items
        return items.filterNot { it.channel.lowercase() in blocked }
    }

    // ==================== 100% NATIVE IN-APP EXOPLAYER PLAYBACK ====================

    private fun startBufferingWatchdog(expectedMode: ActivePlaybackMode) {
        bufferingWatchdogJob?.cancel()
        bufferingWatchdogJob = viewModelScope.launch {
            var waitedMs = 0L
            while (waitedMs < 11_000L) {
                delay(500L)
                waitedMs += 500L
                val pb = playbackState.value
                if (pb.mode != expectedMode || pb.errorMessage != null) return@launch
                if (!pb.isBuffering || pb.isPlaying || pb.currentPositionMs >= 400L) return@launch
            }
            val pb = playbackState.value
            if (pb.mode == expectedMode && pb.isBuffering && !pb.isPlaying && pb.currentPositionMs < 400L) {
                if (!tryFallbackStreamQuality()) {
                    val msg = "Stream timed out while buffering. Tap Retry or Next."
                    if (expectedMode == ActivePlaybackMode.VIDEO) {
                        _uiState.update { it.copy(streamError = msg) }
                    }
                    mediaController.reportStreamError(msg, expectedMode)
                }
            }
        }
    }

    fun openVideo(video: VideoItem, audioOnly: Boolean = false) {
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        mediaController.stop()
        triedQualityLabels.clear()
        triedMirrorTags.clear()
        triedMusicFallbackUrl = false
        recordWatchHistory(video)

        val savedEntry = _uiState.value.watchProgress[video.id]
        val startPosMs = if (
            !video.isLive &&
            savedEntry != null &&
            savedEntry.durationSec > 15L &&
            savedEntry.currentSec in 5L until (savedEntry.durationSec - 8L)
        ) {
            savedEntry.currentSec * 1000L
        } else {
            0L
        }

        _uiState.update {
            it.copy(
                activeVideo = if (audioOnly) null else video,
                activeMusicTrack = if (audioOnly) video else null,
                activeRadioStation = null,
                selectedTab = if (audioOnly) RootTab.MUSIC else it.selectedTab,
                isPlayerMinimized = false,
                isResolvingStream = true,
                activeManifest = null,
                streamError = null,
                selectedQualityLabel = it.mediaPrefs.preferredQuality,
                sponsorSegments = emptyList(),
                chapters = emptyList(),
                relatedVideos = emptyList(),
                syncedLyrics = emptyList(),
                plainLyrics = "",
                isLyricsLoading = audioOnly,
                showYouHub = false,
                showThemeStudio = false
            )
        }

        streamLoadJob = viewModelScope.launch {
            val manifestDef = async { api.fetchPlayableStream(video.id) }
            val nextDef = async { api.fetchNextDetails(video.id) }
            val sponsorDef = async {
                if (!audioOnly && _uiState.value.mediaPrefs.sponsorBlock) {
                    api.fetchSponsorSegments(video.id)
                } else {
                    emptyList()
                }
            }
            val lyricsDef = if (audioOnly) async { api.fetchSyncedLyrics(video.title, video.channel) } else null

            val manifest = manifestDef.await()
            val prefs = _uiState.value.mediaPrefs

            if (manifest != null) {
                if (manifest.sourceTag.isNotBlank()) triedMirrorTags.add(manifest.sourceTag)
                if (audioOnly) {
                    val audioUrl = manifest.audioOnlyUrl ?: manifest.streamUrl ?: manifest.hlsManifestUrl
                    if (audioUrl != null) {
                        mediaController.playStream(
                            videoUrl = audioUrl,
                            audioUrl = null,
                            isHls = audioUrl == manifest.hlsManifestUrl,
                            userAgent = manifest.userAgent,
                            mode = ActivePlaybackMode.MUSIC,
                            speed = prefs.playbackSpeed,
                            title = video.title,
                            artist = video.channel,
                            artworkUrl = video.thumbnail.ifBlank { video.fallbackThumbnail },
                            startPositionMs = startPosMs
                        )
                        startBufferingWatchdog(ActivePlaybackMode.MUSIC)
                    } else {
                        mediaController.reportStreamError(
                            "Audio stream could not be loaded.",
                            ActivePlaybackMode.MUSIC
                        )
                    }
                } else {
                    val chosen = pickQualityOption(manifest, prefs.preferredQuality)
                    if (chosen != null) {
                        triedQualityLabels.add(chosen.label)
                        _uiState.update { it.copy(selectedQualityLabel = chosen.label, streamError = null) }
                        mediaController.playStream(
                            videoUrl = chosen.videoUrl,
                            audioUrl = chosen.audioUrl,
                            isHls = chosen.isHls,
                            userAgent = manifest.userAgent,
                            mode = ActivePlaybackMode.VIDEO,
                            speed = prefs.playbackSpeed,
                            title = video.title,
                            artist = video.channel,
                            artworkUrl = video.thumbnail.ifBlank { video.fallbackThumbnail },
                            startPositionMs = startPosMs
                        )
                        startBufferingWatchdog(ActivePlaybackMode.VIDEO)
                    } else {
                        val fallbackUrl = manifest.hlsManifestUrl ?: manifest.streamUrl
                        if (fallbackUrl != null) {
                            triedQualityLabels.add("Auto")
                            _uiState.update { it.copy(selectedQualityLabel = "Auto", streamError = null) }
                            mediaController.playStream(
                                videoUrl = fallbackUrl,
                                audioUrl = null,
                                isHls = fallbackUrl == manifest.hlsManifestUrl,
                                userAgent = manifest.userAgent,
                                mode = ActivePlaybackMode.VIDEO,
                                speed = prefs.playbackSpeed,
                                title = video.title,
                                artist = video.channel,
                                artworkUrl = video.thumbnail.ifBlank { video.fallbackThumbnail },
                                startPositionMs = startPosMs
                            )
                            startBufferingWatchdog(ActivePlaybackMode.VIDEO)
                        } else {
                            _uiState.update {
                                it.copy(streamError = "This video stream is currently blocked or unavailable. Tap Retry or Up Next.")
                            }
                            mediaController.reportStreamError(
                                "This video stream is currently blocked or unavailable.",
                                ActivePlaybackMode.VIDEO
                            )
                        }
                    }
                }
            } else {
                if (audioOnly) {
                    mediaController.reportStreamError(
                        "Audio stream could not be loaded for this track.",
                        ActivePlaybackMode.MUSIC
                    )
                } else {
                    _uiState.update {
                        it.copy(streamError = "Could not load video stream right now. Tap Retry or choose Up Next.")
                    }
                    mediaController.reportStreamError(
                        "Could not load video stream right now.",
                        ActivePlaybackMode.VIDEO
                    )
                }
            }

            val nextPayload = nextDef.await()
            val sponsors = sponsorDef.await()
            val lyrics = lyricsDef?.await()
            _uiState.update {
                it.copy(
                    isResolvingStream = false,
                    activeManifest = manifest,
                    chapters = nextPayload.chapters,
                    relatedVideos = filterBlocked(nextPayload.relatedVideos),
                    sponsorSegments = sponsors,
                    syncedLyrics = lyrics?.first ?: it.syncedLyrics,
                    plainLyrics = lyrics?.second ?: it.plainLyrics,
                    isLyricsLoading = false
                )
            }
        }
    }

    internal fun pickQualityOption(manifest: StreamManifest, preferred: String): StreamQualityOption? =
        selectBestQualityOption(manifest.qualities, preferred)

    fun selectStreamQuality(option: StreamQualityOption) {
        val video = _uiState.value.activeVideo ?: return
        val manifest = _uiState.value.activeManifest ?: return
        val resumeMs = playbackState.value.currentPositionMs.coerceAtLeast(0L)
        triedQualityLabels.add(option.label)
        _uiState.update { it.copy(selectedQualityLabel = option.label, streamError = null) }
        mediaController.playStream(
            videoUrl = option.videoUrl,
            audioUrl = option.audioUrl,
            isHls = option.isHls,
            userAgent = manifest.userAgent,
            mode = ActivePlaybackMode.VIDEO,
            speed = _uiState.value.mediaPrefs.playbackSpeed,
            title = video.title,
            artist = video.channel,
            artworkUrl = video.thumbnail.ifBlank { video.fallbackThumbnail },
            startPositionMs = resumeMs
        )
        startBufferingWatchdog(ActivePlaybackMode.VIDEO)
    }

    private fun tryFallbackStreamQuality(): Boolean {
        val st = _uiState.value
        val manifest = st.activeManifest
        if (st.activeVideo != null && manifest != null) {
            val nextOpt = manifest.qualities.firstOrNull { it.label !in triedQualityLabels && !it.isHls && it.audioUrl == null }
                ?: manifest.qualities.firstOrNull { it.label !in triedQualityLabels && it.isHls }
                ?: manifest.qualities.firstOrNull { it.label !in triedQualityLabels }
            if (nextOpt != null) {
                triedQualityLabels.add(nextOpt.label)
                val resumeMs = playbackState.value.currentPositionMs.coerceAtLeast(0L)
                _uiState.update { it.copy(selectedQualityLabel = nextOpt.label, streamError = null) }
                mediaController.playStream(
                    videoUrl = nextOpt.videoUrl,
                    audioUrl = nextOpt.audioUrl,
                    isHls = nextOpt.isHls,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.VIDEO,
                    speed = st.mediaPrefs.playbackSpeed,
                    title = st.activeVideo.title,
                    artist = st.activeVideo.channel,
                    artworkUrl = st.activeVideo.thumbnail.ifBlank { st.activeVideo.fallbackThumbnail },
                    startPositionMs = resumeMs
                )
                startBufferingWatchdog(ActivePlaybackMode.VIDEO)
                return true
            }
            val hlsUrl = manifest.hlsManifestUrl
            if (hlsUrl != null && "HLS-FALLBACK" !in triedQualityLabels) {
                triedQualityLabels.add("HLS-FALLBACK")
                val resumeMs = playbackState.value.currentPositionMs.coerceAtLeast(0L)
                _uiState.update { it.copy(selectedQualityLabel = "Auto", streamError = null) }
                mediaController.playStream(
                    videoUrl = hlsUrl,
                    audioUrl = null,
                    isHls = true,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.VIDEO,
                    speed = st.mediaPrefs.playbackSpeed,
                    title = st.activeVideo.title,
                    artist = st.activeVideo.channel,
                    artworkUrl = st.activeVideo.thumbnail.ifBlank { st.activeVideo.fallbackThumbnail },
                    startPositionMs = resumeMs
                )
                startBufferingWatchdog(ActivePlaybackMode.VIDEO)
                return true
            }
            if (triedMirrorTags.size < 3) {
                val targetVideo = st.activeVideo
                val resumeMs = playbackState.value.currentPositionMs.coerceAtLeast(0L)
                val excluded = triedMirrorTags.toSet()
                streamLoadJob?.cancel()
                bufferingWatchdogJob?.cancel()
                _uiState.update { it.copy(isResolvingStream = true, streamError = null) }
                streamLoadJob = viewModelScope.launch {
                    val backup = api.fetchPlayableStream(targetVideo.id, excludeMirrors = excluded)
                    if (_uiState.value.activeVideo?.id != targetVideo.id) return@launch
                    if (backup != null) {
                        if (backup.sourceTag.isNotBlank()) triedMirrorTags.add(backup.sourceTag)
                        triedQualityLabels.clear()
                        val chosen = pickQualityOption(backup, st.mediaPrefs.preferredQuality)
                        val playUrl = chosen?.videoUrl ?: backup.hlsManifestUrl ?: backup.streamUrl
                        if (playUrl != null) {
                            val label = chosen?.label ?: "Auto"
                            triedQualityLabels.add(label)
                            _uiState.update {
                                it.copy(
                                    isResolvingStream = false,
                                    activeManifest = backup,
                                    selectedQualityLabel = label,
                                    streamError = null
                                )
                            }
                            mediaController.playStream(
                                videoUrl = playUrl,
                                audioUrl = chosen?.audioUrl,
                                isHls = chosen?.isHls ?: (playUrl == backup.hlsManifestUrl),
                                userAgent = backup.userAgent,
                                mode = ActivePlaybackMode.VIDEO,
                                speed = _uiState.value.mediaPrefs.playbackSpeed,
                                title = targetVideo.title,
                                artist = targetVideo.channel,
                                artworkUrl = targetVideo.thumbnail.ifBlank { targetVideo.fallbackThumbnail },
                                startPositionMs = resumeMs
                            )
                            startBufferingWatchdog(ActivePlaybackMode.VIDEO)
                            return@launch
                        }
                    }
                    _uiState.update {
                        it.copy(
                            isResolvingStream = false,
                            streamError = "Source blocked across backup mirrors. Tap Retry or play Up Next."
                        )
                    }
                    mediaController.reportStreamError(
                        "Source blocked across backup mirrors.",
                        ActivePlaybackMode.VIDEO
                    )
                }
                return true
            }
            _uiState.update {
                it.copy(streamError = "Source interrupted playback. Tap Retry or play Up Next.")
            }
            return false
        }
        if (st.activeMusicTrack != null && manifest != null) {
            if (!triedMusicFallbackUrl) {
                val altUrl = listOfNotNull(manifest.streamUrl, manifest.hlsManifestUrl)
                    .firstOrNull { it != manifest.audioOnlyUrl }
                if (altUrl != null) {
                    triedMusicFallbackUrl = true
                    val track = st.activeMusicTrack
                    mediaController.playStream(
                        videoUrl = altUrl,
                        audioUrl = null,
                        isHls = altUrl == manifest.hlsManifestUrl,
                        userAgent = manifest.userAgent,
                        mode = ActivePlaybackMode.MUSIC,
                        speed = st.mediaPrefs.playbackSpeed,
                        title = track.title,
                        artist = track.channel,
                        artworkUrl = track.thumbnail.ifBlank { track.fallbackThumbnail }
                    )
                    startBufferingWatchdog(ActivePlaybackMode.MUSIC)
                    return true
                }
            }
            if (triedMirrorTags.size < 3) {
                val track = st.activeMusicTrack
                val excluded = triedMirrorTags.toSet()
                streamLoadJob?.cancel()
                bufferingWatchdogJob?.cancel()
                _uiState.update { it.copy(isResolvingStream = true) }
                streamLoadJob = viewModelScope.launch {
                    val backup = api.fetchPlayableStream(track.id, excludeMirrors = excluded)
                    if (_uiState.value.activeMusicTrack?.id != track.id) return@launch
                    val backupAudio = backup?.audioOnlyUrl ?: backup?.streamUrl ?: backup?.hlsManifestUrl
                    if (backup != null && backupAudio != null) {
                        if (backup.sourceTag.isNotBlank()) triedMirrorTags.add(backup.sourceTag)
                        triedMusicFallbackUrl = false
                        _uiState.update { it.copy(isResolvingStream = false, activeManifest = backup) }
                        mediaController.playStream(
                            videoUrl = backupAudio,
                            audioUrl = null,
                            isHls = backupAudio == backup.hlsManifestUrl,
                            userAgent = backup.userAgent,
                            mode = ActivePlaybackMode.MUSIC,
                            speed = _uiState.value.mediaPrefs.playbackSpeed,
                            title = track.title,
                            artist = track.channel,
                            artworkUrl = track.thumbnail.ifBlank { track.fallbackThumbnail }
                        )
                        startBufferingWatchdog(ActivePlaybackMode.MUSIC)
                    } else {
                        _uiState.update { it.copy(isResolvingStream = false) }
                        mediaController.reportStreamError(
                            "Audio stream unavailable across backup mirrors. Tap Retry or Next.",
                            ActivePlaybackMode.MUSIC
                        )
                    }
                }
                return true
            }
        }
        return false
    }

    fun toggleUnifiedPlayPause() {
        mediaController.togglePlayPause()
    }

    fun seekUnifiedTo(positionMs: Long) {
        mediaController.seekTo(positionMs)
    }

    fun seekUnifiedRelative(deltaMs: Long) {
        mediaController.seekRelative(deltaMs)
    }

    fun setBoostSpeed(active: Boolean) {
        mediaController.setTemporaryBoostSpeed(active)
    }

    fun minimizePlayer() {
        _uiState.update { it.copy(isPlayerMinimized = true) }
    }

    fun expandPlayer() {
        _uiState.update { it.copy(isPlayerMinimized = false) }
    }

    fun retryActiveStream() {
        val st = _uiState.value
        when {
            st.activeVideo != null -> openVideo(st.activeVideo)
            st.activeMusicTrack != null -> playMusicTrack(st.activeMusicTrack)
            st.activeRadioStation != null -> playRadioStation(st.activeRadioStation)
        }
    }

    fun playNextRelatedVideo() {
        val st = _uiState.value
        val curId = st.activeVideo?.id
        val next = st.relatedVideos.firstOrNull { it.id != curId }
            ?: st.savedQueue.firstOrNull { it.id != curId }
            ?: st.homeVideos.firstOrNull { it.id != curId }
        if (next != null) {
            openVideo(next)
        } else {
            showToast("No Up Next video available")
        }
    }

    fun switchToAudioMode(video: VideoItem) {
        openVideo(video, audioOnly = true)
    }

    fun closePlayer() {
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        mediaController.stop()
        _uiState.update {
            it.copy(
                activeVideo = null,
                isPlayerMinimized = false,
                streamError = null,
                chapters = emptyList(),
                relatedVideos = emptyList(),
                sponsorSegments = emptyList(),
                activeMusicTrack = null,
                activeRadioStation = null,
                activeManifest = null,
                isResolvingStream = false
            )
        }
    }

    // ==================== YT MUSIC HUB ====================

    fun selectMusicPlatform(platformId: String) {
        val hub = MediaCatalog.MUSIC_PLATFORM_HUBS.firstOrNull { it.id == platformId }
            ?: MediaCatalog.MUSIC_PLATFORM_HUBS.first()
        val mood = if (_uiState.value.selectedMusicMood in hub.moods) _uiState.value.selectedMusicMood else hub.moods.first()
        loadMusicFeed(platformId, mood)
    }

    fun selectMusicMood(mood: String) {
        loadMusicFeed(_uiState.value.selectedMusicPlatform, mood)
    }

    fun loadMusicFeed(platformId: String, mood: String) {
        musicLoadJob?.cancel()
        musicLoadedOnce = true
        _uiState.update {
            it.copy(
                selectedMusicPlatform = platformId,
                selectedMusicMood = mood,
                musicSearchQuery = "",
                isMusicLoading = true
            )
        }
        musicLoadJob = viewModelScope.launch {
            val query = when (platformId) {
                "podcasts" -> "hindi english $mood podcast full episode audio"
                "devotional" -> "$mood bhajan aarti mantra satsang audio"
                "lofi" -> "$mood lofi chill focus instrumental beats audio"
                else -> when (mood) {
                    "Trending" -> "top trending indian songs official audio latest"
                    "Bollywood" -> "new bollywood hit songs arijit singh official audio"
                    "Punjabi" -> "latest punjabi hit songs official audio"
                    "Indie" -> "indian indie unplugged coke studio songs"
                    "English" -> "top global pop hits official audio"
                    "Workout" -> "high energy gym workout music mix"
                    else -> "$mood hit songs india official audio"
                }
            }
            val tracks = api.searchMusic(query, mood, limit = 28)
            _uiState.update { it.copy(musicTracks = tracks, isMusicLoading = false) }
        }
    }

    fun searchMusic(query: String) {
        val clean = query.trim()
        if (clean.isEmpty()) {
            loadMusicFeed(_uiState.value.selectedMusicPlatform, _uiState.value.selectedMusicMood)
            return
        }
        musicLoadJob?.cancel()
        musicLoadedOnce = true
        _uiState.update { it.copy(musicSearchQuery = clean, isMusicLoading = true) }
        musicLoadJob = viewModelScope.launch {
            val tracks = api.searchMusic(clean, "Search", limit = 28)
            _uiState.update { it.copy(musicTracks = tracks, isMusicLoading = false) }
        }
    }

    fun playMusicTrack(track: VideoItem) {
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        mediaController.stop()
        triedMirrorTags.clear()
        triedMusicFallbackUrl = false
        recordWatchHistory(track)
        _uiState.update {
            it.copy(
                activeVideo = null,
                isPlayerMinimized = false,
                streamError = null,
                activeMusicTrack = track,
                activeRadioStation = null,
                isResolvingStream = true,
                syncedLyrics = emptyList(),
                plainLyrics = "",
                isLyricsLoading = true,
                showYouHub = false,
                showThemeStudio = false
            )
        }

        streamLoadJob = viewModelScope.launch {
            val manifestDef = async { api.fetchPlayableStream(track.id) }
            val lyricsDef = async { api.fetchSyncedLyrics(track.title, track.channel) }

            val manifest = manifestDef.await()
            val audioUrl = manifest?.audioOnlyUrl ?: manifest?.streamUrl ?: manifest?.hlsManifestUrl
            if (manifest != null && audioUrl != null) {
                if (manifest.sourceTag.isNotBlank()) triedMirrorTags.add(manifest.sourceTag)
                mediaController.playStream(
                    videoUrl = audioUrl,
                    audioUrl = null,
                    isHls = audioUrl == manifest.hlsManifestUrl,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.MUSIC,
                    speed = _uiState.value.mediaPrefs.playbackSpeed,
                    title = track.title,
                    artist = track.channel,
                    artworkUrl = track.thumbnail.ifBlank { track.fallbackThumbnail }
                )
                startBufferingWatchdog(ActivePlaybackMode.MUSIC)
            } else {
                mediaController.reportStreamError(
                    "Audio stream could not be loaded for this track.",
                    ActivePlaybackMode.MUSIC
                )
            }

            val (synced, plain) = lyricsDef.await()
            _uiState.update {
                it.copy(
                    isResolvingStream = false,
                    activeManifest = manifest,
                    syncedLyrics = synced,
                    plainLyrics = plain,
                    isLyricsLoading = false
                )
            }
        }
    }

    fun nextMusicTrack() {
        val list = _uiState.value.musicTracks
        if (list.isEmpty()) return
        val cur = _uiState.value.activeMusicTrack
        val next = if (_uiState.value.musicShuffle && list.size > 1) {
            list.filterNot { it.id == cur?.id }.random()
        } else {
            val idx = list.indexOfFirst { it.id == cur?.id }
            list[(idx + 1) % list.size]
        }
        playMusicTrack(next)
    }

    fun prevMusicTrack() {
        val list = _uiState.value.musicTracks
        if (list.isEmpty()) return
        val cur = _uiState.value.activeMusicTrack
        val idx = list.indexOfFirst { it.id == cur?.id }
        val prev = list[if (idx <= 0) list.lastIndex else idx - 1]
        playMusicTrack(prev)
    }

    fun toggleMusicRepeat() {
        _uiState.update { it.copy(musicRepeat = !it.musicRepeat) }
    }

    fun toggleMusicShuffle() {
        _uiState.update { it.copy(musicShuffle = !it.musicShuffle) }
    }

    // ==================== LIVE RADIO HUB ====================

    fun loadRadioStations(category: String, query: String = _uiState.value.radioSearchQuery) {
        radioLoadJob?.cancel()
        radioLoadedOnce = true
        _uiState.update {
            it.copy(
                selectedRadioCategory = category,
                radioSearchQuery = query,
                isRadioLoading = true
            )
        }
        radioLoadJob = viewModelScope.launch {
            val stations = radioRepo.fetchStations(category, query)
            _uiState.update { it.copy(radioStations = stations, isRadioLoading = false) }
        }
    }

    fun playRadioStation(station: RadioStation) {
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        _uiState.update {
            it.copy(
                activeVideo = null,
                isPlayerMinimized = false,
                streamError = null,
                activeRadioStation = station,
                activeMusicTrack = null,
                isResolvingStream = true,
                showYouHub = false,
                showThemeStudio = false
            )
        }
        streamLoadJob = viewModelScope.launch {
            val resolvedUrl = radioRepo.resolveDirectRadioStreamUrl(station.streamUrl)
            if (_uiState.value.activeRadioStation?.id != station.id) return@launch
            _uiState.update { it.copy(isResolvingStream = false) }
            mediaController.playUri(
                uri = resolvedUrl,
                mode = ActivePlaybackMode.RADIO,
                speed = 1.0f,
                pitch = 1.0f,
                title = station.name,
                artist = "${station.category} · ${station.frequency}"
            )
        }
    }

    fun nextRadioStation() {
        val list = orderedRadioStations()
        if (list.isEmpty()) return
        val curIdx = list.indexOfFirst { it.id == _uiState.value.activeRadioStation?.id }
        playRadioStation(list[(curIdx + 1) % list.size])
    }

    fun prevRadioStation() {
        val list = orderedRadioStations()
        if (list.isEmpty()) return
        val curIdx = list.indexOfFirst { it.id == _uiState.value.activeRadioStation?.id }
        playRadioStation(list[if (curIdx <= 0) list.lastIndex else curIdx - 1])
    }

    fun toggleFavoriteRadio(stationId: String) {
        val current = _uiState.value.favoriteRadioIds
        val updated = (if (stationId in current) current - stationId else listOf(stationId) + current).take(100)
        _uiState.update { it.copy(favoriteRadioIds = updated) }
        viewModelScope.launch {
            prefsStore.saveFavoriteRadioIds(updated)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("favoriteRadioIds" to updated))
        }
    }

    fun orderedRadioStations(): List<RadioStation> {
        val favs = _uiState.value.favoriteRadioIds
        val stations = _uiState.value.radioStations
        if (favs.isEmpty()) return stations
        val favMap = favs.withIndex().associate { (i, id) -> id to i }
        return stations.sortedBy { favMap[it.id] ?: Int.MAX_VALUE }
    }

    // ==================== ACOUSTIC FX, SLEEP TIMER & PREFS ====================

    fun selectAcousticPreset(presetId: String) {
        val preset = AcousticPresets.byId(presetId)
        mediaController.applyAcousticPreset(preset)
        _uiState.update { it.copy(acousticPresetId = preset.id) }
        viewModelScope.launch {
            prefsStore.saveAcousticPresetId(preset.id)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("acousticPresetId" to preset.id.take(64)))
        }
        showToast("${preset.label} · ${preset.tagline}")
    }

    fun setSleepTimerMinutes(minutes: Int) {
        sleepTimerJob?.cancel()
        if (minutes <= 0) {
            _uiState.update { it.copy(playerSleepRemainingSec = 0) }
            showToast("Sleep timer turned off")
            return
        }
        val totalSec = minutes * 60
        _uiState.update { it.copy(playerSleepRemainingSec = totalSec) }
        showToast("Sleep timer set for $minutes min")
        sleepTimerJob = viewModelScope.launch {
            var remaining = totalSec
            while (remaining > 0) {
                delay(1000L)
                remaining -= 1
                _uiState.update { it.copy(playerSleepRemainingSec = remaining) }
            }
            mediaController.pause()
            showToast("Sleep timer finished · Playback paused")
        }
    }

    fun updateMediaPrefs(updater: (MediaPrefs) -> MediaPrefs) {
        val prev = _uiState.value.mediaPrefs
        val updated = updater(prev)
        _uiState.update { it.copy(mediaPrefs = updated) }
        mediaController.setVolume(updated.volume)
        mediaController.setPlaybackSpeedAndPitch(updated.playbackSpeed)

        // Apply Preferred Video Quality immediately if a video manifest is already loaded
        if (updated.preferredQuality != prev.preferredQuality) {
            val st = _uiState.value
            val manifest = st.activeManifest
            if (st.activeVideo != null && manifest != null) {
                val chosen = pickQualityOption(manifest, updated.preferredQuality)
                if (chosen != null && chosen.label != st.selectedQualityLabel) {
                    selectStreamQuality(chosen)
                }
            }
        }

        // Fetch SponsorBlock segments immediately if toggled ON during an active video
        if (!prev.sponsorBlock && updated.sponsorBlock) {
            val activeVid = _uiState.value.activeVideo
            if (activeVid != null && _uiState.value.sponsorSegments.isEmpty()) {
                viewModelScope.launch {
                    val segs = api.fetchSponsorSegments(activeVid.id)
                    if (_uiState.value.activeVideo?.id == activeVid.id && _uiState.value.mediaPrefs.sponsorBlock) {
                        _uiState.update { it.copy(sponsorSegments = segs) }
                    }
                }
            }
        }

        viewModelScope.launch {
            prefsStore.saveMediaPrefs(updated)
            if (!isGuestSession) {
                cloudRepo.updateProfileFields(
                    uid,
                    mapOf(
                        "sponsorBlock" to updated.sponsorBlock,
                        "autoplayNext" to updated.autoplayNext,
                        "backgroundAudio" to updated.backgroundAudio,
                        "playbackSpeed" to updated.playbackSpeed.toDouble().coerceIn(0.25, 3.0),
                        "aspectMode" to CloudSyncRepository.safeAspectMode(updated.aspectMode)
                    )
                )
            }
        }
    }

    fun selectTheme(theme: GlobalAppTheme) {
        _uiState.update { it.copy(activeTheme = theme) }
        viewModelScope.launch {
            prefsStore.saveThemeId(theme.id)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("themeId" to theme.id.take(64)))
        }
    }

    fun clearRecentSearches() {
        _uiState.update { it.copy(recentSearches = emptyList()) }
        viewModelScope.launch {
            prefsStore.saveRecentSearches(emptyList())
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("recentSearches" to emptyList<String>()))
        }
        showToast("Cleared recent searches")
    }

    fun resetAlgorithmSignals() {
        _uiState.update {
            it.copy(
                pinnedTopics = emptyList(),
                channelWatchCounts = emptyMap(),
                categoryWatchCounts = emptyMap(),
                keywordWatchCounts = emptyMap()
            )
        }
        viewModelScope.launch {
            prefsStore.savePinnedTopics(emptyList())
            prefsStore.saveWatchAffinities(emptyMap(), emptyMap(), emptyMap())
            if (!isGuestSession) {
                cloudRepo.updateProfileFields(uid, mapOf("pinnedTopics" to emptyList<String>()))
            }
        }
        showToast("Personalization algorithm reset")
    }

    // ==================== QUEUE, HISTORY, ALGORITHM ====================

    fun toggleQueueItem(video: VideoItem) {
        val current = _uiState.value.savedQueue
        val exists = current.any { it.id == video.id }
        val updated = if (exists) current.filterNot { it.id == video.id } else listOf(video) + current
        _uiState.update { it.copy(savedQueue = updated) }
        viewModelScope.launch {
            prefsStore.saveQueue(updated)
            if (!isGuestSession) {
                if (exists) cloudRepo.removeQueueItem(uid, video.id) else cloudRepo.addQueueItem(uid, video)
            }
        }
        showToast(if (exists) "Removed from Watch Later" else "Added to Watch Later")
    }

    fun clearQueue() {
        _uiState.update { it.copy(savedQueue = emptyList()) }
        viewModelScope.launch {
            prefsStore.saveQueue(emptyList())
            if (!isGuestSession) cloudRepo.clearQueue(uid)
        }
    }

    fun togglePinnedTopic(topic: String) {
        val current = _uiState.value.pinnedTopics
        val updated = (if (topic in current) current - topic else listOf(topic) + current).take(30)
        _uiState.update { it.copy(pinnedTopics = updated) }
        viewModelScope.launch {
            prefsStore.savePinnedTopics(updated)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("pinnedTopics" to updated))
        }
    }

    fun blockChannel(channelName: String) {
        val current = _uiState.value.blockedChannels
        if (channelName in current) return
        val updated = (current + channelName).take(100)
        _uiState.update { st ->
            st.copy(
                blockedChannels = updated,
                homeVideos = st.homeVideos.filterNot { it.channel.equals(channelName, ignoreCase = true) }
            )
        }
        viewModelScope.launch {
            prefsStore.saveBlockedChannels(updated)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("blockedChannels" to updated))
        }
        showToast("Blocked $channelName from feed")
    }

    fun unblockChannel(channelName: String) {
        val updated = _uiState.value.blockedChannels - channelName
        _uiState.update { it.copy(blockedChannels = updated) }
        viewModelScope.launch {
            prefsStore.saveBlockedChannels(updated)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("blockedChannels" to updated))
        }
    }

    fun clearWatchHistory() {
        _uiState.update {
            it.copy(
                watchHistory = emptyList(),
                watchProgress = emptyMap(),
                channelWatchCounts = emptyMap(),
                categoryWatchCounts = emptyMap(),
                keywordWatchCounts = emptyMap()
            )
        }
        viewModelScope.launch {
            prefsStore.saveWatchHistory(emptyList())
            prefsStore.saveWatchProgress(emptyMap())
            prefsStore.saveWatchAffinities(emptyMap(), emptyMap(), emptyMap())
            if (!isGuestSession) cloudRepo.clearWatchHistory(uid)
        }
    }

    fun setShowThemeStudio(show: Boolean) {
        _uiState.update { it.copy(showThemeStudio = show) }
    }

    fun setShowYouHub(show: Boolean) {
        _uiState.update { it.copy(showYouHub = show) }
    }

    fun showToast(message: String) {
        _uiState.update { it.copy(toastMessage = message) }
        viewModelScope.launch {
            delay(2400L)
            _uiState.update { if (it.toastMessage == message) it.copy(toastMessage = null) else it }
        }
    }

    private fun recordWatchHistory(item: VideoItem) {
        val st = _uiState.value
        val updated = listOf(item) + st.watchHistory.filterNot { it.id == item.id }

        val updatedChannels = st.channelWatchCounts.toMutableMap()
        val chKey = item.channel.trim()
        if (chKey.isNotEmpty() && chKey != "Direct Link" && chKey != "YouTube") {
            updatedChannels[chKey] = (updatedChannels[chKey] ?: 0) + 1
        }

        val updatedCategories = st.categoryWatchCounts.toMutableMap()
        val catKey = item.category.trim()
        if (catKey.isNotEmpty() && catKey !in setOf("For You", "Search", "Subscriptions")) {
            updatedCategories[catKey] = (updatedCategories[catKey] ?: 0) + 1
        }

        val updatedKeywords = st.keywordWatchCounts.toMutableMap()
        extractTopicKeywords(item.title).forEach { kw ->
            updatedKeywords[kw] = (updatedKeywords[kw] ?: 0) + 1
        }
        val cappedChannels = capAffinityMap(updatedChannels, 40)
        val cappedCategories = capAffinityMap(updatedCategories, 20)
        val cappedKeywords = capAffinityMap(updatedKeywords, 60)

        _uiState.update {
            it.copy(
                watchHistory = updated.take(60),
                channelWatchCounts = cappedChannels,
                categoryWatchCounts = cappedCategories,
                keywordWatchCounts = cappedKeywords
            )
        }
        viewModelScope.launch {
            prefsStore.saveWatchHistory(updated)
            prefsStore.saveWatchAffinities(cappedChannels, cappedCategories, cappedKeywords)
            if (!isGuestSession) {
                val prev = _uiState.value.watchProgress[item.id]
                cloudRepo.upsertWatchHistory(
                    uid = uid,
                    video = item,
                    currentSec = prev?.currentSec ?: 0L,
                    durationSec = prev?.durationSec ?: 0L
                )
            }
        }
    }

    private fun recordRecentSearch(query: String) {
        val st = _uiState.value
        val updated = (listOf(query) + st.recentSearches.filterNot { it.equals(query, ignoreCase = true) }).take(20)
        val updatedKeywords = st.keywordWatchCounts.toMutableMap()
        extractTopicKeywords(query).forEach { kw ->
            updatedKeywords[kw] = (updatedKeywords[kw] ?: 0) + 2
        }
        val cappedKeywords = capAffinityMap(updatedKeywords, 60)
        _uiState.update { it.copy(recentSearches = updated, keywordWatchCounts = cappedKeywords) }
        viewModelScope.launch {
            prefsStore.saveRecentSearches(updated)
            prefsStore.saveWatchAffinities(st.channelWatchCounts, st.categoryWatchCounts, cappedKeywords)
            if (!isGuestSession) cloudRepo.updateProfileFields(uid, mapOf("recentSearches" to updated))
        }
    }

    private fun capAffinityMap(source: Map<String, Int>, maxSize: Int): Map<String, Int> {
        if (source.size <= maxSize) return source
        return source.entries
            .sortedByDescending { it.value }
            .take(maxSize)
            .associate { it.key to it.value }
    }

    private fun extractTopicKeywords(text: String): List<String> {
        val stopWords = setOf(
            "the", "and", "for", "with", "from", "this", "that", "your", "you", "are",
            "was", "have", "has", "will", "how", "what", "why", "who", "when", "where",
            "official", "video", "videos", "song", "songs", "music", "latest", "new",
            "full", "episode", "live", "today", "hindi", "english", "india", "indian",
            "trailer", "status", "shorts", "short", "part", "ft", "feat", "vs", "hd", "uhd"
        )
        return text.lowercase()
            .replace(Regex("[^a-z0-9\\s]"), " ")
            .split(Regex("\\s+"))
            .filter { it.length >= 3 && it !in stopWords && !it.all { ch -> ch.isDigit() } }
            .distinct()
            .take(8)
    }

    private fun startSponsorBlockAndProgressLoop() {
        sponsorLoopJob?.cancel()
        sponsorLoopJob = viewModelScope.launch {
            while (true) {
                delay(900L)
                val pb = playbackState.value
                val st = _uiState.value
                val activeVid = st.activeVideo ?: continue
                if (pb.mode != ActivePlaybackMode.VIDEO || !pb.isPlaying) continue

                val posSec = pb.currentPositionMs / 1000f
                val durSec = (pb.durationMs / 1000L).coerceAtLeast(0L)

                if (st.mediaPrefs.sponsorBlock && st.sponsorSegments.isNotEmpty()) {
                    val seg = st.sponsorSegments.firstOrNull { posSec >= it.startSec && posSec < (it.endSec - 0.5f) }
                    if (seg != null) {
                        mediaController.seekTo((seg.endSec * 1000f).toLong())
                        showToast("Skipped ${seg.category} segment")
                    }
                }

                val now = System.currentTimeMillis()
                if (now - lastProgressSaveAtMs >= 4000L && posSec >= 2f) {
                    lastProgressSaveAtMs = now
                    saveVideoWatchProgress(activeVid.id, posSec.toLong(), durSec)
                }
            }
        }
    }

    private fun saveVideoWatchProgress(videoId: String, currentSec: Long, durationSec: Long) {
        val entry = WatchProgressEntry(currentSec = currentSec, durationSec = durationSec)
        val updated = (_uiState.value.watchProgress + (videoId to entry)).toMutableMap()
        if (updated.size > 150) {
            val oldestKey = updated.entries.minByOrNull { it.value.updatedAt }?.key
            if (oldestKey != null) updated.remove(oldestKey)
        }
        _uiState.update { it.copy(watchProgress = updated) }
        viewModelScope.launch {
            prefsStore.saveWatchProgress(updated)
            if (!isGuestSession) {
                cloudRepo.updateHistoryProgress(uid, videoId, currentSec, durationSec)
            }
        }
    }

    private fun handlePlaybackEnded() {
        val pb = playbackState.value
        val st = _uiState.value
        when (pb.mode) {
            ActivePlaybackMode.VIDEO -> {
                st.activeVideo?.let { vid ->
                    val durSec = (pb.durationMs / 1000L).coerceAtLeast(0L)
                    saveVideoWatchProgress(vid.id, durSec, durSec)
                }
                if (st.mediaPrefs.autoplayNext) {
                    playNextRelatedVideo()
                }
            }
            ActivePlaybackMode.MUSIC -> {
                if (st.musicRepeat) {
                    mediaController.replayCurrent()
                } else {
                    nextMusicTrack()
                }
            }
            else -> Unit
        }
    }

    override fun onCleared() {
        super.onCleared()
        cloudObserveJob?.cancel()
        musicLoadJob?.cancel()
        radioLoadJob?.cancel()
        streamLoadJob?.cancel()
        bufferingWatchdogJob?.cancel()
        sleepTimerJob?.cancel()
        sponsorLoopJob?.cancel()
        mediaController.release()
    }
}

class MainViewModelFactory(
    private val application: Application,
    private val authUser: AuthUserInfo,
    private val cloudRepo: CloudSyncRepository
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        if (modelClass.isAssignableFrom(MainViewModel::class.java)) {
            return MainViewModel(application, authUser, cloudRepo) as T
        }
        throw IllegalArgumentException("Unknown ViewModel class: ${modelClass.name}")
    }
}

internal fun selectBestQualityOption(
    qualities: List<StreamQualityOption>,
    preferred: String
): StreamQualityOption? {
    if (qualities.isEmpty()) return null
    if (preferred.equals("Auto", ignoreCase = true)) {
        return qualities.firstOrNull { !it.isHls && it.audioUrl == null && it.height in 360..720 }
            ?: qualities.firstOrNull { !it.isHls && it.audioUrl == null && it.height <= 720 }
            ?: qualities.firstOrNull { it.isHls }
            ?: qualities.firstOrNull { it.height <= 720 }
            ?: qualities.lastOrNull()
    }
    val targetHeight = when {
        preferred.contains("1080") -> 1080
        preferred.contains("720") -> 720
        preferred.contains("480") -> 480
        preferred.contains("360") -> 360
        else -> 720
    }
    return qualities.filter { it.height <= targetHeight }
        .sortedWith(
            compareByDescending<StreamQualityOption> { it.height }
                .thenByDescending { !it.isHls && it.audioUrl == null }
        )
        .firstOrNull()
        ?: qualities.lastOrNull()
}
