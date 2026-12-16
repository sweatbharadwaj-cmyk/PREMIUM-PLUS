package com.example.model

import androidx.compose.runtime.Immutable
import kotlinx.serialization.Serializable
import kotlin.math.abs

@Immutable
@Serializable
data class VideoItem(
    val id: String,
    val title: String,
    val channel: String,
    val channelId: String? = null,
    val channelAvatar: String? = null,
    val views: String = "HD",
    val publishedAt: String = "Recent",
    val duration: String = "HD",
    val category: String = "For You",
    val thumbnail: String = "https://i.ytimg.com/vi/$id/hqdefault.jpg",
    val kind: String = "video", // "video" | "music"
    val isLive: Boolean = false
) {
    val channelInitials: String
        get() = makeChannelInitials(channel)

    val channelAccentHex: Long
        get() = makeChannelAccentHex(channel)

    val fallbackThumbnail: String
        get() = "https://i.ytimg.com/vi/$id/hqdefault.jpg"
}

@Immutable
data class StreamQualityOption(
    val label: String,
    val height: Int,
    val videoUrl: String,
    val audioUrl: String? = null,
    val isHls: Boolean = false
)

@Immutable
data class StreamManifest(
    val videoId: String,
    val title: String,
    val author: String,
    val streamUrl: String?,
    val audioOnlyUrl: String?,
    val hlsManifestUrl: String?,
    val qualities: List<StreamQualityOption> = emptyList(),
    val userAgent: String = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36",
    val durationSec: Long = 0L,
    val isLive: Boolean = false,
    val sourceTag: String = ""
)

@Immutable
data class SponsorSegment(
    val startSec: Float,
    val endSec: Float,
    val category: String
)

@Immutable
data class VideoChapter(
    val title: String,
    val startSec: Long,
    val timeLabel: String
)

@Immutable
data class RydVoteStats(
    val likes: Long,
    val dislikes: Long,
    val likePercent: Int
)

@Immutable
data class SyncedLyricLine(
    val timeMs: Long,
    val text: String
)

@Immutable
data class NextVideoPayload(
    val chapters: List<VideoChapter> = emptyList(),
    val relatedVideos: List<VideoItem> = emptyList()
)

@Immutable
@Serializable
data class RadioStation(
    val id: String,
    val name: String,
    val frequency: String,
    val category: String,
    val language: String,
    val tagline: String,
    val streamUrl: String,
    val favicon: String? = null,
    val bitrate: Int = 128,
    val country: String = "India",
    val accentFromHex: Long = 0xFF0284C7,
    val accentToHex: Long = 0xFF0F766E
)

@Immutable
data class MusicPlatformHub(
    val id: String,
    val name: String,
    val shortLabel: String,
    val tagline: String,
    val accentFromHex: Long,
    val accentToHex: Long,
    val moods: List<String>
)

@Immutable
@Serializable
data class SubscribedChannel(
    val id: String,
    val name: String,
    val avatarUrl: String? = null,
    val subscribedAt: Long = System.currentTimeMillis()
)

@Immutable
@Serializable
data class WatchProgressEntry(
    val currentSec: Long,
    val durationSec: Long,
    val updatedAt: Long = System.currentTimeMillis()
)

@Immutable
@Serializable
data class MediaPrefs(
    val playbackSpeed: Float = 1.0f,
    val brightness: Float = 1.0f,
    val volume: Float = 0.85f,
    val aspectMode: String = "fit", // fit, fill, stretch
    val preferredQuality: String = "Auto",
    val autoplayNext: Boolean = true,
    val backgroundAudio: Boolean = true,
    val sponsorBlock: Boolean = true
)

@Immutable
data class PrivateDnsPreset(
    val id: String,
    val provider: String,
    val hostname: String,
    val blocks: String,
    val bestFor: String
)

object MediaCatalog {
    val VIDEO_CATEGORIES = listOf(
        "For You",
        "Motivation",
        "AI",
        "Tech & Mobile",
        "Coding",
        "News & Current Affairs",
        "Education",
        "Music",
        "4K Cinema",
        "Live",
        "Movies & Trailers",
        "Cricket & Sports",
        "Podcasts",
        "Gaming",
        "Science & Space",
        "Finance & Business",
        "Health & Fitness"
    )

    val LIVE_SUBTOPICS = listOf(
        "All Live",
        "News India",
        "24/7 Music",
        "Sports & Cricket",
        "4K Space & Earth",
        "Gaming Live"
    )

    val QUICK_INTEREST_TOPICS = listOf(
        "Motivation · Osho & Premanand Ji",
        "AI & Future Tech",
        "Tech & Smartphones",
        "Coding & Dev",
        "UPSC PCS SSC & Exams",
        "Current Affairs & News",
        "Bollywood & Music",
        "Cricket & Sports",
        "4K Cinema & Travel",
        "Movies & Trailers",
        "Podcasts & Finance",
        "Gaming 4K",
        "Science & Space"
    )

    val MUSIC_PLATFORM_HUBS = listOf(
        MusicPlatformHub(
            id = "ytmusic",
            name = "Crystal Music",
            shortLabel = "Music",
            tagline = "Trending Charts · Official Audio & Live Sessions",
            accentFromHex = 0xFFE11D48,
            accentToHex = 0xFF9333EA,
            moods = listOf(
                "Trending", "Bollywood", "Romance", "Lo-Fi", "Workout",
                "Party", "Indie", "Punjabi", "Bhakti", "Ghazal", "English"
            )
        ),
        MusicPlatformHub(
            id = "podcasts",
            name = "Podcasts",
            shortLabel = "Pod",
            tagline = "Full Episodes, Interviews & Hindi Audiobooks",
            accentFromHex = 0xFFD97706,
            accentToHex = 0xFFEA580C,
            moods = listOf("Trending", "Motivation", "Self-Help", "Business", "Stories", "Tech", "Spirituality")
        ),
        MusicPlatformHub(
            id = "devotional",
            name = "Devotional",
            shortLabel = "Calm",
            tagline = "Bhakti, Satsang, Meditation & Peaceful Audio",
            accentFromHex = 0xFF059669,
            accentToHex = 0xFF0D9488,
            moods = listOf("Bhakti", "Meditation", "Satsang", "Mantra", "Sufi", "Instrumental")
        ),
        MusicPlatformHub(
            id = "lofi",
            name = "Focus & Lo-Fi",
            shortLabel = "Lo-Fi",
            tagline = "Deep Study Beats, Ambient & Rain Mixes",
            accentFromHex = 0xFF7C3AED,
            accentToHex = 0xFFEC4899,
            moods = listOf("Study", "Coding", "Sleep", "Bollywood Lo-Fi", "Piano", "Rain")
        )
    )

    val RADIO_CATEGORIES = listOf(
        "Hindi Music",
        "All India Radio",
        "Music FM",
        "Remix",
        "Bhakti",
        "Ghazal",
        "Pakistani Music",
        "News & Sports",
        "Bhojpuri",
        "Haryanvi",
        "Regional",
        "English",
        "All"
    )

    val PRIVATE_DNS_PRESETS = listOf(
        PrivateDnsPreset(
            id = "adguard-default",
            provider = "AdGuard DNS (Recommended)",
            hostname = "dns.adguard-dns.com",
            blocks = "Ads, trackers, popups, in-app banners",
            bestFor = "Everyday system-wide Android ad blocking with zero battery drain."
        ),
        PrivateDnsPreset(
            id = "mullvad-base",
            provider = "Mullvad Base Filter",
            hostname = "base.dns.mullvad.net",
            blocks = "Ads, trackers, malware domains",
            bestFor = "Privacy-first users wanting zero telemetry and clean DNS."
        ),
        PrivateDnsPreset(
            id = "controld-p2",
            provider = "Control D (Ads & Trackers)",
            hostname = "p2.freedns.controld.com",
            blocks = "Ads, tracking beacons, mobile telemetry",
            bestFor = "Balanced mobile filtering with low false positives."
        ),
        PrivateDnsPreset(
            id = "adguard-family",
            provider = "AdGuard Family Shield",
            hostname = "family.adguard-dns.com",
            blocks = "Ads, trackers, adult domains, safe search",
            bestFor = "Family devices needing ad blocking plus content filtering."
        )
    )

    fun shortCategoryLabel(cat: String): String = when (cat) {
        "Tech & Mobile" -> "Tech"
        "News & Current Affairs" -> "News"
        "Movies & Trailers" -> "Movies"
        "Cricket & Sports" -> "Sports"
        "Science & Space" -> "Space"
        "Finance & Business" -> "Finance"
        "Health & Fitness" -> "Fitness"
        else -> cat
    }
}

private val CHANNEL_ACCENTS = listOf(
    0xFFD97706L,
    0xFF0284C7L,
    0xFF0F766EL,
    0xFF4F46E5L,
    0xFF059669L,
    0xFFE11D48L
)

fun makeChannelInitials(name: String): String {
    val parts = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return when {
        parts.isEmpty() -> "BP"
        parts.size == 1 -> parts[0].take(2).uppercase()
        else -> "${parts[0].first()}${parts[1].first()}".uppercase()
    }
}

fun makeChannelAccentHex(name: String): Long {
    var hash = 0
    for (c in name) hash = hash * 31 + c.code
    return CHANNEL_ACCENTS[abs(hash) % CHANNEL_ACCENTS.size]
}

private val YT_ID_REGEX = Regex("^[a-zA-Z0-9_-]{11}$")
private val YT_URL_PATTERNS = listOf(
    Regex("(?:youtube\\.com/watch\\?.*v=|youtu\\.be/|youtube\\.com/(?:embed|live|shorts)/)([a-zA-Z0-9_-]{11})")
)

fun extractYouTubeVideoId(input: String): String? {
    val trimmed = input.trim()
    if (YT_ID_REGEX.matches(trimmed)) return trimmed
    for (pattern in YT_URL_PATTERNS) {
        val match = pattern.find(trimmed)
        if (match != null) return match.groupValues[1]
    }
    return null
}

fun formatTimecode(totalSeconds: Long): String {
    val safe = totalSeconds.coerceAtLeast(0L)
    val hrs = safe / 3600
    val mins = (safe % 3600) / 60
    val secs = safe % 60
    return if (hrs > 0) {
        "%d:%02d:%02d".format(hrs, mins, secs)
    } else {
        "%d:%02d".format(mins, secs)
    }
}

fun formatCompactCount(count: Long): String = when {
    count >= 1_000_000_000L -> "%.1fB".format(count / 1_000_000_000.0)
    count >= 1_000_000L -> "%.1fM".format(count / 1_000_000.0)
    count >= 1_000L -> "%.1fK".format(count / 1_000.0)
    else -> count.toString()
}
