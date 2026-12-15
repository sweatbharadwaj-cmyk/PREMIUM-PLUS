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

    // Watch Player (100% Native MX ExoPlayer)
    val activeVideo: VideoItem? = null,
    val activeVideoStartSec: Long = 0L,
    val isPlayerMinimized: Boolean = false,
    val isResolvingStream: Boolean = false,
    val activeManifest: StreamManifest? = null,
    val selectedQualityLabel: String = "Auto HD",
    val streamError: String? = null,
    val sponsorSegments: List<SponsorSegment> = emptyList(),
    val chapters: List<VideoChapter> = emptyList(),
    val relatedVideos: List<VideoItem> = emptyList(),
    val playerSleepRemainingSec: Int = 0,
    val lastSkippedNotice: String? = null,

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
    val showThemeStudio: Boolean = false,
    val showYouHub: Boolean = false,
    val showSearchSheet: Boolean = false,
    val toastMessage: String? = null
)

class MainViewModel(
    application: Application,
    private val authUser: AuthUserInfo,
    private val cloudRepo: CloudSyncRepository
) : AndroidViewModel(application) {
    private val uid: String = authUser.uid
    private val api = YouTubeApiClient()
    private val radioRepo = RadioRepository()
    private val prefsStore = LocalPrefsStore(application)
    val mediaController = UnifiedMediaController(application)

    private val _uiState = MutableStateFlow(BananaPlayUiState(authUser = authUser))
    val uiState: StateFlow<BananaPlayUiState> = _uiState.asStateFlow()

    val playbackState: StateFlow<PlaybackSnapshot> = mediaController.snapshot
    private var activeQualityIndex: Int = 0

    private var homePage = 0
    private var prefetchedHomePage: List<VideoItem> = emptyList()
    private var homePrefetchJob: Job? = null
    private var homeAppendJob: Job? = null
    private var streamLoadJob: Job? = null
    private var sleepTimerJob: Job? = null
    private var sponsorWatchJob: Job? = null
    private var progressSaveJob: Job? = null
    private var cloudObserveJob: Job? = null
    private var suggestJob: Job? = null
    private var musicLoadedOnce = false
    private var radioLoadedOnce = false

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

        viewModelScope.launch {
            val saved = prefsStore.stateFlow.first()
            applyPersistedState(saved)
            val isFirebaseMatch = runCatching {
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

        startSponsorBlockAndProgressLoop()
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
        sponsorWatchJob?.cancel()
        sleepTimerJob?.cancel()
        mediaController.stop()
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
                favoriteRadioIds = saved.favoriteRadioIds
            )
        }
    }

    fun selectTab(tab: RootTab) {
        _uiState.update { it.copy(selectedTab = tab) }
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
        homePrefetchJob?.cancel()
        homeAppendJob?.cancel()
        homePage = 0
        prefetchedHomePage = emptyList()

        _uiState.update {
            it.copy(
                selectedCategory = category,
                homeSearchQuery = "",
                isHomeLoading = !isRefresh && it.homeVideos.isEmpty(),
                isHomeRefreshing = isRefresh
            )
        }

        if (category == "Subscriptions") {
            loadSubscriptionsFeed()
            return
        }

        viewModelScope.launch {
            val isLive = category == "Live"
            val combined = if (category == "For You") {
                loadPersonalizedYouTubeHome()
            } else {
                val query = if (isLive) {
                    liveSubtopicQueries[_uiState.value.selectedLiveTopic] ?: "live news music india 24/7"
                } else {
                    queryForHomeCategory(category, 0)
                }
                api.searchVideos(query, category, limit = 26, liveOnly = isLive)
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
        val personalSeedQuery: String? = when {
            st.subscriptions.isNotEmpty() -> "${st.subscriptions.first().name} latest"
            st.watchHistory.isNotEmpty() -> "${st.watchHistory.first().channel} latest"
            st.pinnedTopics.isNotEmpty() -> "${st.pinnedTopics.first()} latest"
            else -> null
        }

        val homeDef = viewModelScope.async { api.fetchBrowseFeed("FEwhat_to_watch", "For You", limit = 24) }
        val trendingDef = viewModelScope.async { api.fetchBrowseFeed("FEtrending", "For You", limit = 24) }
        val personalDef = viewModelScope.async {
            if (personalSeedQuery != null) {
                api.searchVideos(personalSeedQuery, "For You", limit = 12)
            } else {
                emptyList()
            }
        }

        val homeItems = homeDef.await()
        val trendingItems = trendingDef.await()
        val personalItems = personalDef.await()

        val merged = LinkedHashMap<String, VideoItem>()
        // Interleave personalized picks + YouTube Home + YouTube Trending for a genuine YouTube feel
        val maxLen = maxOf(homeItems.size, trendingItems.size, personalItems.size)
        for (i in 0 until maxLen) {
            personalItems.getOrNull(i)?.let { merged.putIfAbsent(it.id, it) }
            homeItems.getOrNull(i)?.let { merged.putIfAbsent(it.id, it) }
            trendingItems.getOrNull(i)?.let { merged.putIfAbsent(it.id, it) }
        }

        if (merged.isEmpty()) {
            val fallback = api.searchVideos(queryForHomeCategory("For You", 0), "For You", limit = 26)
            fallback.forEach { merged.putIfAbsent(it.id, it) }
        }
        return merged.values.toList()
    }

    fun selectLiveSubtopic(topic: String) {
        _uiState.update { it.copy(selectedLiveTopic = topic) }
        loadHomeCategory("Live")
    }

    private fun loadSubscriptionsFeed() {
        val subs = _uiState.value.subscriptions
        if (subs.isEmpty()) {
            _uiState.update { it.copy(homeVideos = emptyList(), isHomeLoading = false, isHomeRefreshing = false) }
            return
        }
        viewModelScope.launch {
            val batches = subs.take(6).map { ch ->
                async { api.searchVideos("${ch.name} latest video", "Subscriptions", limit = 6) }
            }.flatMap { it.await() }
            val unique = LinkedHashMap<String, VideoItem>()
            filterBlocked(batches).forEach { unique.putIfAbsent(it.id, it) }
            _uiState.update {
                it.copy(
                    homeVideos = unique.values.toList(),
                    isHomeLoading = false,
                    isHomeRefreshing = false
                )
            }
        }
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
            _uiState.update { it.copy(showSearchSheet = false, searchSuggestions = emptyList()) }
            openVideo(directItem)
            return
        }

        recordRecentSearch(clean)
        homePrefetchJob?.cancel()
        homeAppendJob?.cancel()
        homePage = 0
        prefetchedHomePage = emptyList()

        _uiState.update {
            it.copy(
                selectedTab = RootTab.HOME,
                homeSearchQuery = clean,
                searchSuggestions = emptyList(),
                isHomeLoading = true,
                showSearchSheet = false
            )
        }

        viewModelScope.launch {
            val results = filterBlocked(api.searchVideos(clean, "Search", limit = 28))
            _uiState.update { it.copy(homeVideos = results, isHomeLoading = false) }
            prefetchNextHomePage(clean, 1, isSearch = true)
        }
    }

    fun clearHomeSearch() {
        loadHomeCategory(_uiState.value.selectedCategory)
    }

    fun loadMoreHomeVideos() {
        val st = _uiState.value
        if (st.isHomeLoading || st.selectedCategory == "Subscriptions") return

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
            val batch = filterBlocked(api.searchVideos(query, st.selectedCategory, limit = 22, liveOnly = isLive))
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
            prefetchedHomePage = filterBlocked(api.searchVideos(query, key, limit = 22, liveOnly = isLive))
        }
    }

    private fun appendUniqueHomeVideos(incoming: List<VideoItem>) {
        _uiState.update { st ->
            val seen = st.homeVideos.mapTo(HashSet(st.homeVideos.size + incoming.size)) { it.id }
            val fresh = incoming.filter { seen.add(it.id) }
            if (fresh.isEmpty()) st else st.copy(homeVideos = st.homeVideos + fresh)
        }
    }

    private fun queryForHomeCategory(category: String, page: Int): String {
        val st = _uiState.value
        if (category == "For You") {
            val dynamicSeeds = buildList {
                st.pinnedTopics.forEach { add("$it latest") }
                st.subscriptions.take(3).forEach { add("${it.name} latest") }
                st.watchHistory.take(2).forEach { add("${it.channel} videos") }
            }
            if (dynamicSeeds.isNotEmpty() && page % 2 == 1) {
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

    // ==================== NATIVE MX CINEMA PLAYER (100% EXOPLAYER) ====================

    fun openVideo(video: VideoItem, audioOnly: Boolean = false) {
        streamLoadJob?.cancel()
        mediaController.stop()
        activeQualityIndex = 0
        recordWatchHistory(video)
        val resumeSec = if (video.isLive) 0L else (_uiState.value.watchProgress[video.id]?.currentSec ?: 0L).let {
            if (it > 8L) it else 0L
        }

        _uiState.update {
            it.copy(
                activeVideo = video,
                activeVideoStartSec = resumeSec,
                activeMusicTrack = if (audioOnly) video else null,
                activeRadioStation = null,
                isPlayerMinimized = audioOnly,
                isResolvingStream = true,
                activeManifest = null,
                selectedQualityLabel = "Auto HD",
                streamError = null,
                sponsorSegments = emptyList(),
                chapters = emptyList(),
                relatedVideos = emptyList()
            )
        }

        streamLoadJob = viewModelScope.launch {
            val manifestDef = async { api.fetchPlayableStream(video.id) }
            val nextDef = async { api.fetchNextDetails(video.id) }
            val sponsorDef = async {
                if (_uiState.value.mediaPrefs.sponsorBlock) api.fetchSponsorSegments(video.id) else emptyList()
            }

            val manifest = manifestDef.await()
            val chosenOpt = manifest?.qualities?.firstOrNull()
            var errorMsg: String? = null

            if (manifest != null && chosenOpt != null) {
                activeQualityIndex = 0
                mediaController.playStream(
                    videoUrl = chosenOpt.videoUrl,
                    audioUrl = chosenOpt.audioUrl,
                    isHls = chosenOpt.isHls,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.VIDEO,
                    startPositionMs = resumeSec * 1000L,
                    speed = _uiState.value.mediaPrefs.playbackSpeed
                )
            } else if (manifest != null && (manifest.hlsManifestUrl ?: manifest.streamUrl ?: manifest.audioOnlyUrl) != null) {
                val url = manifest.hlsManifestUrl ?: manifest.streamUrl ?: manifest.audioOnlyUrl!!
                mediaController.playStream(
                    videoUrl = url,
                    audioUrl = null,
                    isHls = url == manifest.hlsManifestUrl,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.VIDEO,
                    startPositionMs = resumeSec * 1000L,
                    speed = _uiState.value.mediaPrefs.playbackSpeed
                )
            } else {
                errorMsg = "Could not load native stream. Tap Retry to try again."
            }

            val nextPayload = nextDef.await()
            val segments = sponsorDef.await()

            _uiState.update {
                it.copy(
                    isResolvingStream = false,
                    activeManifest = manifest,
                    selectedQualityLabel = chosenOpt?.label ?: "HD",
                    streamError = errorMsg,
                    sponsorSegments = segments,
                    chapters = nextPayload.chapters,
                    relatedVideos = filterBlocked(nextPayload.relatedVideos)
                )
            }
        }
    }

    fun selectStreamQuality(option: StreamQualityOption) {
        val manifest = _uiState.value.activeManifest ?: return
        val idx = manifest.qualities.indexOfFirst { it.label == option.label }
        if (idx >= 0) activeQualityIndex = idx
        val currentPos = playbackState.value.currentPositionMs.coerceAtLeast(0L)
        _uiState.update { it.copy(selectedQualityLabel = option.label, streamError = null) }
        mediaController.playStream(
            videoUrl = option.videoUrl,
            audioUrl = option.audioUrl,
            isHls = option.isHls,
            userAgent = manifest.userAgent,
            mode = ActivePlaybackMode.VIDEO,
            startPositionMs = currentPos,
            speed = _uiState.value.mediaPrefs.playbackSpeed
        )
        showToast("Quality · ${option.label}")
    }

    private fun tryFallbackStreamQuality(): Boolean {
        val st = _uiState.value
        val manifest = st.activeManifest ?: return false
        if (st.activeVideo == null) return false
        val nextIdx = activeQualityIndex + 1
        if (nextIdx >= manifest.qualities.size) return false
        activeQualityIndex = nextIdx
        val nextOpt = manifest.qualities[nextIdx]
        val currentPos = playbackState.value.currentPositionMs.coerceAtLeast(0L)
        _uiState.update { it.copy(selectedQualityLabel = nextOpt.label, streamError = null) }
        mediaController.playStream(
            videoUrl = nextOpt.videoUrl,
            audioUrl = nextOpt.audioUrl,
            isHls = nextOpt.isHls,
            userAgent = manifest.userAgent,
            mode = ActivePlaybackMode.VIDEO,
            startPositionMs = currentPos,
            speed = st.mediaPrefs.playbackSpeed
        )
        return true
    }

    fun setBoostSpeed(active: Boolean) {
        mediaController.setTemporaryBoostSpeed(active)
    }

    fun retryActiveStream() {
        _uiState.value.activeVideo?.let { openVideo(it, audioOnly = false) }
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

    fun minimizePlayer() {
        _uiState.update { it.copy(isPlayerMinimized = true) }
    }

    fun expandPlayer() {
        _uiState.update { it.copy(isPlayerMinimized = false) }
    }

    fun closePlayer() {
        streamLoadJob?.cancel()
        mediaController.stop()
        _uiState.update {
            it.copy(
                activeVideo = null,
                activeMusicTrack = null,
                activeRadioStation = null,
                isPlayerMinimized = false,
                activeManifest = null,
                streamError = null
            )
        }
    }

    fun playNextRelatedVideo() {
        val next = _uiState.value.relatedVideos.firstOrNull()
            ?: _uiState.value.savedQueue.firstOrNull()
            ?: return
        openVideo(next)
    }

    fun switchToAudioMode(video: VideoItem) {
        _uiState.update { it.copy(selectedTab = RootTab.MUSIC, isPlayerMinimized = true) }
        playMusicTrack(video)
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
        _uiState.update {
            it.copy(
                selectedMusicPlatform = platformId,
                selectedMusicMood = mood,
                musicSearchQuery = "",
                isMusicLoading = true
            )
        }
        viewModelScope.launch {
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
        _uiState.update { it.copy(musicSearchQuery = clean, isMusicLoading = true) }
        viewModelScope.launch {
            val tracks = api.searchMusic(clean, "Search", limit = 28)
            _uiState.update { it.copy(musicTracks = tracks, isMusicLoading = false) }
        }
    }

    fun playMusicTrack(track: VideoItem) {
        streamLoadJob?.cancel()
        mediaController.stop()
        recordWatchHistory(track)
        _uiState.update {
            it.copy(
                activeMusicTrack = track,
                activeVideo = null,
                activeRadioStation = null,
                isPlayerMinimized = true,
                isResolvingStream = true,
                syncedLyrics = emptyList(),
                plainLyrics = "",
                isLyricsLoading = true
            )
        }

        streamLoadJob = viewModelScope.launch {
            val manifestDef = async { api.fetchPlayableStream(track.id) }
            val lyricsDef = async { api.fetchSyncedLyrics(track.title, track.channel) }

            val manifest = manifestDef.await()
            val audioUrl = manifest?.audioOnlyUrl ?: manifest?.streamUrl ?: manifest?.hlsManifestUrl
            if (manifest != null && audioUrl != null) {
                mediaController.playStream(
                    videoUrl = audioUrl,
                    audioUrl = null,
                    isHls = audioUrl == manifest.hlsManifestUrl,
                    userAgent = manifest.userAgent,
                    mode = ActivePlaybackMode.MUSIC,
                    speed = _uiState.value.mediaPrefs.playbackSpeed
                )
            } else {
                showToast("Audio stream unavailable, try next track")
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
        _uiState.update {
            it.copy(
                selectedRadioCategory = category,
                radioSearchQuery = query,
                isRadioLoading = true
            )
        }
        viewModelScope.launch {
            val stations = radioRepo.fetchStations(category, query)
            _uiState.update { it.copy(radioStations = stations, isRadioLoading = false) }
        }
    }

    fun playRadioStation(station: RadioStation) {
        streamLoadJob?.cancel()
        _uiState.update {
            it.copy(
                activeRadioStation = station,
                activeVideo = null,
                activeMusicTrack = null,
                isPlayerMinimized = true
            )
        }
        mediaController.playUri(
            uri = station.streamUrl,
            mode = ActivePlaybackMode.RADIO,
            speed = 1.0f,
            pitch = 1.0f
        )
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
            cloudRepo.updateProfileFields(uid, mapOf("favoriteRadioIds" to updated))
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
            cloudRepo.updateProfileFields(uid, mapOf("acousticPresetId" to preset.id.take(64)))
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
        val updated = updater(_uiState.value.mediaPrefs)
        _uiState.update { it.copy(mediaPrefs = updated) }
        mediaController.setVolume(updated.volume)
        mediaController.setPlaybackSpeedAndPitch(updated.playbackSpeed)
        viewModelScope.launch {
            prefsStore.saveMediaPrefs(updated)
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

    fun selectTheme(theme: GlobalAppTheme) {
        _uiState.update { it.copy(activeTheme = theme) }
        viewModelScope.launch {
            prefsStore.saveThemeId(theme.id)
            cloudRepo.updateProfileFields(uid, mapOf("themeId" to theme.id.take(64)))
        }
    }

    // ==================== QUEUE, SUBSCRIPTIONS, HISTORY, ALGORITHM ====================

    fun toggleQueueItem(video: VideoItem) {
        val current = _uiState.value.savedQueue
        val exists = current.any { it.id == video.id }
        val updated = if (exists) current.filterNot { it.id == video.id } else listOf(video) + current
        _uiState.update { it.copy(savedQueue = updated) }
        viewModelScope.launch {
            prefsStore.saveQueue(updated)
            if (exists) cloudRepo.removeQueueItem(uid, video.id) else cloudRepo.addQueueItem(uid, video)
        }
        showToast(if (exists) "Removed from Watch Later" else "Added to Watch Later")
    }

    fun clearQueue() {
        _uiState.update { it.copy(savedQueue = emptyList()) }
        viewModelScope.launch {
            prefsStore.saveQueue(emptyList())
            cloudRepo.clearQueue(uid)
        }
    }

    fun toggleSubscribe(video: VideoItem) {
        val current = _uiState.value.subscriptions
        val rawKey = video.channelId?.takeIf { it.isNotBlank() } ?: video.channel
        val safeKey = CloudSyncRepository.safeChannelDocId(rawKey)
        val existing = current.firstOrNull {
            it.id == safeKey || it.name.equals(video.channel, ignoreCase = true)
        }
        val updated = if (existing != null) {
            current.filterNot { it.id == existing.id || it.name.equals(video.channel, ignoreCase = true) }
        } else {
            listOf(SubscribedChannel(id = safeKey, name = video.channel, avatarUrl = video.channelAvatar)) + current
        }
        _uiState.update { it.copy(subscriptions = updated) }
        viewModelScope.launch {
            prefsStore.saveSubscriptions(updated)
            if (existing != null) {
                cloudRepo.removeSubscription(uid, existing.id)
            } else {
                cloudRepo.addSubscription(
                    uid,
                    SubscribedChannel(id = safeKey, name = video.channel, avatarUrl = video.channelAvatar)
                )
            }
        }
        showToast(if (existing != null) "Unsubscribed from ${video.channel}" else "Subscribed to ${video.channel}")
    }

    fun isChannelSubscribed(channelName: String): Boolean =
        _uiState.value.subscriptions.any { it.name.equals(channelName, ignoreCase = true) }

    fun togglePinnedTopic(topic: String) {
        val current = _uiState.value.pinnedTopics
        val updated = (if (topic in current) current - topic else listOf(topic) + current).take(30)
        _uiState.update { it.copy(pinnedTopics = updated) }
        viewModelScope.launch {
            prefsStore.savePinnedTopics(updated)
            cloudRepo.updateProfileFields(uid, mapOf("pinnedTopics" to updated))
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
            cloudRepo.updateProfileFields(uid, mapOf("blockedChannels" to updated))
        }
        showToast("Blocked $channelName from feed")
    }

    fun unblockChannel(channelName: String) {
        val updated = _uiState.value.blockedChannels - channelName
        _uiState.update { it.copy(blockedChannels = updated) }
        viewModelScope.launch {
            prefsStore.saveBlockedChannels(updated)
            cloudRepo.updateProfileFields(uid, mapOf("blockedChannels" to updated))
        }
    }

    fun clearWatchHistory() {
        _uiState.update { it.copy(watchHistory = emptyList(), watchProgress = emptyMap()) }
        viewModelScope.launch {
            prefsStore.saveWatchHistory(emptyList())
            prefsStore.saveWatchProgress(emptyMap())
            cloudRepo.clearWatchHistory(uid)
        }
    }

    fun setShowThemeStudio(show: Boolean) {
        _uiState.update { it.copy(showThemeStudio = show) }
    }

    fun setShowYouHub(show: Boolean) {
        _uiState.update { it.copy(showYouHub = show) }
    }

    fun setShowSearchSheet(show: Boolean) {
        _uiState.update { it.copy(showSearchSheet = show, searchSuggestions = if (!show) emptyList() else it.searchSuggestions) }
    }

    fun showToast(message: String) {
        _uiState.update { it.copy(toastMessage = message) }
        viewModelScope.launch {
            delay(2400L)
            _uiState.update { if (it.toastMessage == message) it.copy(toastMessage = null) else it }
        }
    }

    private fun recordWatchHistory(item: VideoItem) {
        val updated = listOf(item) + _uiState.value.watchHistory.filterNot { it.id == item.id }
        _uiState.update { it.copy(watchHistory = updated.take(60)) }
        viewModelScope.launch {
            prefsStore.saveWatchHistory(updated)
            val prev = _uiState.value.watchProgress[item.id]
            cloudRepo.upsertWatchHistory(
                uid = uid,
                video = item,
                currentSec = prev?.currentSec ?: 0L,
                durationSec = prev?.durationSec ?: 0L
            )
        }
    }

    private fun recordRecentSearch(query: String) {
        val updated = (listOf(query) + _uiState.value.recentSearches.filterNot { it.equals(query, ignoreCase = true) }).take(20)
        _uiState.update { it.copy(recentSearches = updated) }
        viewModelScope.launch {
            prefsStore.saveRecentSearches(updated)
            cloudRepo.updateProfileFields(uid, mapOf("recentSearches" to updated))
        }
    }

    private fun handlePlaybackEnded() {
        val pb = playbackState.value
        when (pb.mode) {
            ActivePlaybackMode.MUSIC -> {
                if (_uiState.value.musicRepeat) {
                    seekUnifiedTo(0L)
                    toggleUnifiedPlayPause()
                } else {
                    nextMusicTrack()
                }
            }
            ActivePlaybackMode.VIDEO -> {
                if (_uiState.value.mediaPrefs.autoplayNext) {
                    playNextRelatedVideo()
                }
            }
            else -> Unit
        }
    }

    private fun startSponsorBlockAndProgressLoop() {
        sponsorWatchJob = viewModelScope.launch {
            var lastSavedAt = 0L
            while (true) {
                val st = _uiState.value
                val pb = playbackState.value
                if (pb.isPlaying && pb.mode == ActivePlaybackMode.VIDEO) {
                    val posSec = pb.currentPositionMs / 1000f
                    if (st.mediaPrefs.sponsorBlock && st.sponsorSegments.isNotEmpty()) {
                        val hit = st.sponsorSegments.firstOrNull { posSec >= it.startSec && posSec < it.endSec - 0.5f }
                        if (hit != null) {
                            seekUnifiedTo((hit.endSec * 1000L).toLong())
                            showToast("SponsorBlock skipped ${hit.category}")
                        }
                    }
                    val activeId = st.activeVideo?.id
                    val now = System.currentTimeMillis()
                    if (activeId != null && pb.durationMs > 10_000L && now - lastSavedAt > 8000L) {
                        lastSavedAt = now
                        val curSec = pb.currentPositionMs / 1000L
                        val durSec = pb.durationMs / 1000L
                        val entry = WatchProgressEntry(currentSec = curSec, durationSec = durSec)
                        val updatedMap = st.watchProgress + (activeId to entry)
                        _uiState.update { it.copy(watchProgress = updatedMap) }
                        progressSaveJob?.cancel()
                        progressSaveJob = launch {
                            prefsStore.saveWatchProgress(updatedMap)
                            cloudRepo.updateHistoryProgress(uid, activeId, curSec, durSec)
                        }
                    }
                }
                delay(500L)
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        cloudObserveJob?.cancel()
        sponsorWatchJob?.cancel()
        sleepTimerJob?.cancel()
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
