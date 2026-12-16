package com.example

import com.example.auth.GoogleAuthHelper
import com.example.data.RadioRepository
import com.example.data.YouTubeApiClient
import com.example.model.StreamQualityOption
import com.example.model.extractYouTubeVideoId
import com.example.ui.theme.GlobalThemeCatalog
import com.example.viewmodel.selectBestQualityOption
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CoreLogicTest {

    @Test
    fun directGuestProfile_isAlwaysGuestAndInstant() {
        val guest = GoogleAuthHelper.createGuestProfile()
        assertTrue(guest.isGuest)
        assertEquals("guest_local", guest.uid)
        assertEquals("Guest", guest.displayName)
    }

    @Test
    fun autoQualitySelection_prefersSingleStreamMuxedOverAdaptive() {
        val options = listOf(
            StreamQualityOption("Auto HD", 1080, "https://cdn.example/master.m3u8", isHls = true),
            StreamQualityOption("720p", 720, "https://cdn.example/720v.mp4", audioUrl = "https://cdn.example/a.m4a", isHls = false),
            StreamQualityOption("360p", 360, "https://cdn.example/360muxed.mp4", audioUrl = null, isHls = false)
        )
        val picked = selectBestQualityOption(options, "Auto")
        assertNotNull(picked)
        assertEquals("360p", picked?.label)
        assertNull(picked?.audioUrl)
    }

    @Test
    fun explicitQualitySelection_honors1080pWhenAvailable() {
        val options = listOf(
            StreamQualityOption("1080p", 1080, "https://cdn.example/1080v.mp4", audioUrl = "https://cdn.example/a.m4a", isHls = false),
            StreamQualityOption("720p", 720, "https://cdn.example/720muxed.mp4", audioUrl = null, isHls = false),
            StreamQualityOption("360p", 360, "https://cdn.example/360muxed.mp4", audioUrl = null, isHls = false)
        )
        val picked = selectBestQualityOption(options, "1080p")
        assertNotNull(picked)
        assertEquals(1080, picked?.height)
    }

    @Test
    fun parseLrc_extractsSortedSyncedLines() {
        val api = YouTubeApiClient()
        val sample = """
            [01:05.50]Second chorus line
            [00:12.25]First verse line
            [invalid]ignore me
            [00:12.25]   
        """.trimIndent()
        val parsed = api.parseLrc(sample)
        assertEquals(2, parsed.size)
        assertEquals(12_250L, parsed[0].timeMs)
        assertEquals("First verse line", parsed[0].text)
        assertEquals(65_500L, parsed[1].timeMs)
        assertEquals("Second chorus line", parsed[1].text)
    }

    @Test
    fun radioPlaylistExtractor_unwrapsPlsAndM3u() {
        val repo = RadioRepository()
        val plsBody = """
            [playlist]
            NumberOfEntries=1
            File1=https://stream.radio.example:8000/live.mp3
            Title1=All India FM
        """.trimIndent()
        assertEquals(
            "https://stream.radio.example:8000/live.mp3",
            repo.extractStreamFromPlaylistText("https://host/listen.pls", plsBody)
        )

        val m3uBody = """
            #EXTM3U
            #EXTINF:-1,Hindi Hits FM
            http://icecast.example/hindi.aac
        """.trimIndent()
        assertEquals(
            "http://icecast.example/hindi.aac",
            repo.extractStreamFromPlaylistText("https://host/station.m3u", m3uBody)
        )
    }

    @Test
    fun youtubeVideoIdExtractor_handlesLinksAndIds() {
        assertEquals("dQw4w9WgXcQ", extractYouTubeVideoId("dQw4w9WgXcQ"))
        assertEquals("dQw4w9WgXcQ", extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=15"))
        assertEquals("dQw4w9WgXcQ", extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RD"))
        assertEquals("dQw4w9WgXcQ", extractYouTubeVideoId("https://youtube.com/shorts/dQw4w9WgXcQ"))
        assertNull(extractYouTubeVideoId("hindi motivational songs"))
    }

    @Test
    fun globalThemeCatalog_containsDistinctDarkAndLightThemes() {
        val themes = GlobalThemeCatalog.THEMES
        val darkCount = themes.count { it.isDark }
        val lightCount = themes.count { !it.isDark }
        assertTrue(darkCount >= 5)
        assertTrue(lightCount >= 10)
        assertFalse(GlobalThemeCatalog.RAINBOW_CRYSTAL.isDark)
        assertTrue(GlobalThemeCatalog.OBSIDIAN_PRISM.isDark)
        assertEquals(GlobalThemeCatalog.OBSIDIAN_PRISM.id, GlobalThemeCatalog.byId(GlobalThemeCatalog.OBSIDIAN_PRISM.id).id)
    }
}
