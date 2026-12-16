package com.example.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.auth.AuthUserInfo
import com.example.model.MediaPrefs
import com.example.model.SubscribedChannel
import com.example.model.VideoItem
import com.example.model.WatchProgressEntry
import com.example.ui.theme.GlobalThemeCatalog
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.bananaPlayDataStore by preferencesDataStore(name = "bananaplay_prefs")

data class PersistedAppState(
    val savedAuthUser: AuthUserInfo? = null,
    val themeId: String = GlobalThemeCatalog.defaultTheme().id,
    val mediaPrefs: MediaPrefs = MediaPrefs(),
    val watchHistory: List<VideoItem> = emptyList(),
    val watchProgress: Map<String, WatchProgressEntry> = emptyMap(),
    val savedQueue: List<VideoItem> = emptyList(),
    val subscriptions: List<SubscribedChannel> = emptyList(),
    val recentSearches: List<String> = emptyList(),
    val pinnedTopics: List<String> = emptyList(),
    val blockedChannels: List<String> = emptyList(),
    val favoriteRadioIds: List<String> = emptyList(),
    val acousticPresetId: String = "8D Audio",
    val channelWatchCounts: Map<String, Int> = emptyMap(),
    val categoryWatchCounts: Map<String, Int> = emptyMap(),
    val keywordWatchCounts: Map<String, Int> = emptyMap()
)

class LocalPrefsStore(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    private object Keys {
        val SAVED_AUTH_USER = stringPreferencesKey("saved_auth_user")
        val THEME_ID = stringPreferencesKey("theme_id")
        val MEDIA_PREFS = stringPreferencesKey("media_prefs")
        val WATCH_HISTORY = stringPreferencesKey("watch_history")
        val WATCH_PROGRESS = stringPreferencesKey("watch_progress")
        val SAVED_QUEUE = stringPreferencesKey("saved_queue")
        val SUBSCRIPTIONS = stringPreferencesKey("subscriptions")
        val RECENT_SEARCHES = stringPreferencesKey("recent_searches")
        val PINNED_TOPICS = stringPreferencesKey("pinned_topics")
        val BLOCKED_CHANNELS = stringPreferencesKey("blocked_channels")
        val FAV_RADIO_IDS = stringPreferencesKey("fav_radio_ids")
        val ACOUSTIC_PRESET = stringPreferencesKey("acoustic_preset")
        val CHANNEL_WATCH_COUNTS = stringPreferencesKey("channel_watch_counts")
        val CATEGORY_WATCH_COUNTS = stringPreferencesKey("category_watch_counts")
        val KEYWORD_WATCH_COUNTS = stringPreferencesKey("keyword_watch_counts")
    }

    val savedAuthUserFlow: Flow<AuthUserInfo?> = context.bananaPlayDataStore.data.map { prefs ->
        val raw = prefs[Keys.SAVED_AUTH_USER]
        if (raw.isNullOrBlank()) null else runCatching { json.decodeFromString<AuthUserInfo>(raw) }.getOrNull()
    }

    val stateFlow: Flow<PersistedAppState> = context.bananaPlayDataStore.data.map { prefs ->
        val rawAuth = prefs[Keys.SAVED_AUTH_USER]
        PersistedAppState(
            savedAuthUser = if (rawAuth.isNullOrBlank()) null else runCatching { json.decodeFromString<AuthUserInfo>(rawAuth) }.getOrNull(),
            themeId = prefs[Keys.THEME_ID] ?: GlobalThemeCatalog.defaultTheme().id,
            mediaPrefs = decodeOrDefault(prefs[Keys.MEDIA_PREFS], MediaPrefs()),
            watchHistory = decodeOrDefault(prefs[Keys.WATCH_HISTORY], emptyList()),
            watchProgress = decodeOrDefault(prefs[Keys.WATCH_PROGRESS], emptyMap()),
            savedQueue = decodeOrDefault(prefs[Keys.SAVED_QUEUE], emptyList()),
            subscriptions = decodeOrDefault(prefs[Keys.SUBSCRIPTIONS], emptyList()),
            recentSearches = decodeOrDefault(prefs[Keys.RECENT_SEARCHES], emptyList()),
            pinnedTopics = decodeOrDefault(prefs[Keys.PINNED_TOPICS], emptyList()),
            blockedChannels = decodeOrDefault(prefs[Keys.BLOCKED_CHANNELS], emptyList()),
            favoriteRadioIds = decodeOrDefault(prefs[Keys.FAV_RADIO_IDS], emptyList()),
            acousticPresetId = prefs[Keys.ACOUSTIC_PRESET] ?: "8D Audio",
            channelWatchCounts = decodeOrDefault(prefs[Keys.CHANNEL_WATCH_COUNTS], emptyMap()),
            categoryWatchCounts = decodeOrDefault(prefs[Keys.CATEGORY_WATCH_COUNTS], emptyMap()),
            keywordWatchCounts = decodeOrDefault(prefs[Keys.KEYWORD_WATCH_COUNTS], emptyMap())
        )
    }

    suspend fun saveAuthUser(user: AuthUserInfo?) {
        context.bananaPlayDataStore.edit { prefs ->
            if (user == null) {
                prefs.remove(Keys.SAVED_AUTH_USER)
            } else {
                prefs[Keys.SAVED_AUTH_USER] = json.encodeToString(user)
            }
        }
    }

    suspend fun saveThemeId(id: String) {
        context.bananaPlayDataStore.edit { it[Keys.THEME_ID] = id }
    }

    suspend fun saveMediaPrefs(mediaPrefs: MediaPrefs) {
        context.bananaPlayDataStore.edit { it[Keys.MEDIA_PREFS] = json.encodeToString(mediaPrefs) }
    }

    suspend fun saveWatchHistory(items: List<VideoItem>) {
        context.bananaPlayDataStore.edit { it[Keys.WATCH_HISTORY] = json.encodeToString(items.take(60)) }
    }

    suspend fun saveWatchProgress(map: Map<String, WatchProgressEntry>) {
        context.bananaPlayDataStore.edit { it[Keys.WATCH_PROGRESS] = json.encodeToString(map) }
    }

    suspend fun saveQueue(items: List<VideoItem>) {
        context.bananaPlayDataStore.edit { it[Keys.SAVED_QUEUE] = json.encodeToString(items.take(80)) }
    }

    suspend fun saveSubscriptions(items: List<SubscribedChannel>) {
        context.bananaPlayDataStore.edit { it[Keys.SUBSCRIPTIONS] = json.encodeToString(items) }
    }

    suspend fun saveRecentSearches(items: List<String>) {
        context.bananaPlayDataStore.edit { it[Keys.RECENT_SEARCHES] = json.encodeToString(items.take(15)) }
    }

    suspend fun savePinnedTopics(items: List<String>) {
        context.bananaPlayDataStore.edit { it[Keys.PINNED_TOPICS] = json.encodeToString(items) }
    }

    suspend fun saveBlockedChannels(items: List<String>) {
        context.bananaPlayDataStore.edit { it[Keys.BLOCKED_CHANNELS] = json.encodeToString(items) }
    }

    suspend fun saveFavoriteRadioIds(ids: List<String>) {
        context.bananaPlayDataStore.edit { it[Keys.FAV_RADIO_IDS] = json.encodeToString(ids) }
    }

    suspend fun saveAcousticPresetId(id: String) {
        context.bananaPlayDataStore.edit { it[Keys.ACOUSTIC_PRESET] = id }
    }

    suspend fun saveWatchAffinities(
        channelCounts: Map<String, Int>,
        categoryCounts: Map<String, Int>,
        keywordCounts: Map<String, Int>
    ) {
        context.bananaPlayDataStore.edit { prefs ->
            prefs[Keys.CHANNEL_WATCH_COUNTS] = json.encodeToString(channelCounts)
            prefs[Keys.CATEGORY_WATCH_COUNTS] = json.encodeToString(categoryCounts)
            prefs[Keys.KEYWORD_WATCH_COUNTS] = json.encodeToString(keywordCounts)
        }
    }

    private inline fun <reified T> decodeOrDefault(raw: String?, fallback: T): T {
        if (raw.isNullOrBlank()) return fallback
        return runCatching { json.decodeFromString<T>(raw) }.getOrElse { fallback }
    }
}
