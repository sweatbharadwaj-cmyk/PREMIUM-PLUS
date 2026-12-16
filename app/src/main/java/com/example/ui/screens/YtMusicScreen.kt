package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Lyrics
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.model.AcousticPresets
import com.example.model.MediaCatalog
import com.example.model.VideoItem
import com.example.model.formatTimecode
import com.example.player.ActivePlaybackMode
import com.example.player.PlaybackSnapshot
import com.example.ui.components.CosmicVisualizerCanvas
import com.example.ui.components.CrystalIconButton
import com.example.ui.components.CrystalPill
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.crystalCardBorderBrush
import com.example.ui.components.crystalGlassSheenBrush
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState

@Composable
fun YtMusicScreen(
    state: BananaPlayUiState,
    playback: PlaybackSnapshot,
    audioBars: FloatArray,
    onPlayTrack: (VideoItem) -> Unit,
    onWatchVideo: (VideoItem) -> Unit,
    onTogglePlay: () -> Unit,
    onNextTrack: () -> Unit,
    onPrevTrack: () -> Unit,
    onSeekTo: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onToggleRepeat: () -> Unit,
    onSelectAcousticPreset: (String) -> Unit,
    onCycleSleepTimer: (Int) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val activeHub = remember(state.selectedMusicPlatform) {
        MediaCatalog.MUSIC_PLATFORM_HUBS.firstOrNull { it.id == state.selectedMusicPlatform }
            ?: MediaCatalog.MUSIC_PLATFORM_HUBS.first()
    }
    val activePreset = remember(state.acousticPresetId) { AcousticPresets.byId(state.acousticPresetId) }
    val isMusicPlaying = playback.mode == ActivePlaybackMode.MUSIC && playback.isPlaying
    val displayTrack = state.activeMusicTrack ?: state.musicTracks.firstOrNull()

    var showLyrics by remember { mutableStateOf(false) }

    Column(
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding()
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 108.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // ==================== COSMIC MUSIC STAGE ====================
            item(key = "cosmic_music_stage") {
                Surface(
                    shape = RoundedCornerShape(26.dp),
                    color = theme.glassBg,
                    shadowElevation = 3.dp,
                    border = BorderStroke(1.3.dp, RainbowCrystalRimBrush)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.linearGradient(
                                    listOf(
                                        Color(activeHub.accentFromHex).copy(alpha = 0.12f),
                                        Color(activeHub.accentToHex).copy(alpha = 0.06f)
                                    )
                                )
                            )
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(72.dp)
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(theme.thumbPlaceholderColor),
                                contentAlignment = Alignment.Center
                            ) {
                                if (displayTrack != null) {
                                    val initialStageThumb = remember(displayTrack.id, displayTrack.thumbnail) {
                                        normalizeMusicThumbUrl(displayTrack.thumbnail, displayTrack.fallbackThumbnail)
                                    }
                                    var stageThumb by remember(displayTrack.id, initialStageThumb) {
                                        mutableStateOf(initialStageThumb)
                                    }
                                    AsyncImage(
                                        model = stageThumb,
                                        contentDescription = displayTrack.title,
                                        contentScale = ContentScale.Crop,
                                        onError = {
                                            if (stageThumb != displayTrack.fallbackThumbnail) {
                                                stageThumb = displayTrack.fallbackThumbnail
                                            }
                                        },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                } else {
                                    Icon(Icons.Filled.MusicNote, contentDescription = null, tint = theme.accentPrimary, modifier = Modifier.size(32.dp))
                                }
                            }

                            Column(modifier = Modifier.weight(1f)) {
                                val moodOrSearch = if (state.musicSearchQuery.isNotBlank()) {
                                    "Search: ${state.musicSearchQuery}"
                                } else {
                                    state.selectedMusicMood
                                }
                                Text(
                                    text = "${activeHub.name} · $moodOrSearch · ${activePreset.label}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = theme.accentPrimary,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = displayTrack?.title ?: activeHub.tagline,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = theme.textPrimary,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = displayTrack?.channel ?: "Tap any track below to play",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = theme.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        // Live Cosmic Frequency Bars
                        CosmicVisualizerCanvas(
                            isPlaying = isMusicPlaying,
                            audioBars = audioBars,
                            preset = activePreset,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                        )

                        val musicError = playback.errorMessage?.takeIf { it.isNotBlank() }
                        if (playback.mode == ActivePlaybackMode.MUSIC && musicError != null) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = theme.errorContainerColor,
                                border = BorderStroke(1.dp, theme.errorContentColor.copy(alpha = 0.45f)),
                                modifier = Modifier.testTag("music_playback_error_banner")
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.ErrorOutline,
                                            contentDescription = null,
                                            tint = theme.errorContentColor,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text(
                                            text = musicError,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textPrimary,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (displayTrack != null) {
                                            CrystalPill(
                                                label = stringResource(R.string.player_retry),
                                                selected = true,
                                                onClick = { onPlayTrack(displayTrack) },
                                                leadingIcon = {
                                                    Icon(
                                                        Icons.Filled.Refresh,
                                                        contentDescription = null,
                                                        tint = Color.White,
                                                        modifier = Modifier.size(14.dp)
                                                    )
                                                }
                                            )
                                        }
                                        CrystalPill(
                                            label = "Next",
                                            selected = false,
                                            onClick = onNextTrack,
                                            leadingIcon = {
                                                Icon(
                                                    Icons.Filled.SkipNext,
                                                    contentDescription = null,
                                                    tint = theme.accentPrimary,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                            }
                                        )
                                        if (displayTrack != null) {
                                            CrystalPill(
                                                label = "Watch Video",
                                                selected = false,
                                                onClick = { onWatchVideo(displayTrack) },
                                                leadingIcon = {
                                                    Icon(
                                                        Icons.Filled.Movie,
                                                        contentDescription = null,
                                                        tint = theme.textPrimary,
                                                        modifier = Modifier.size(14.dp)
                                                    )
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Progress Slider (when music active)
                        if (playback.mode == ActivePlaybackMode.MUSIC && playback.durationMs > 0L) {
                            Column {
                                Slider(
                                    value = playback.currentPositionMs.toFloat().coerceIn(0f, playback.durationMs.toFloat()),
                                    onValueChange = { onSeekTo(it.toLong()) },
                                    valueRange = 0f..playback.durationMs.toFloat(),
                                    colors = SliderDefaults.colors(
                                        thumbColor = theme.accentPrimary,
                                        activeTrackColor = theme.accentPrimary
                                    ),
                                    modifier = Modifier.height(24.dp)
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(formatTimecode(playback.currentPositionMs / 1000L), style = MaterialTheme.typography.labelSmall, color = theme.textSecondary)
                                    Text(formatTimecode(playback.durationMs / 1000L), style = MaterialTheme.typography.labelSmall, color = theme.textSecondary)
                                }
                            }
                        }

                        // Transport Controls Row
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceEvenly,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(onClick = onToggleShuffle) {
                                Icon(
                                    Icons.Filled.Shuffle,
                                    contentDescription = "Shuffle",
                                    tint = if (state.musicShuffle) theme.accentPrimary else theme.textSecondary
                                )
                            }
                            IconButton(onClick = onPrevTrack) {
                                Icon(Icons.Filled.SkipPrevious, contentDescription = "Previous track", tint = theme.textPrimary, modifier = Modifier.size(30.dp))
                            }
                            CrystalIconButton(
                                onClick = {
                                    if (state.activeMusicTrack == null && displayTrack != null) {
                                        onPlayTrack(displayTrack)
                                    } else {
                                        onTogglePlay()
                                    }
                                },
                                size = 58.dp,
                                highlighted = true,
                                modifier = Modifier.testTag("music_play_pause_btn")
                            ) {
                                if ((playback.isBuffering && playback.mode == ActivePlaybackMode.MUSIC) ||
                                    (state.isResolvingStream && state.activeMusicTrack != null && musicError == null)
                                ) {
                                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp), strokeWidth = 2.5.dp)
                                } else {
                                    Icon(
                                        imageVector = if (isMusicPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                        contentDescription = if (isMusicPlaying) "Pause" else "Play",
                                        tint = Color.White,
                                        modifier = Modifier.size(30.dp)
                                    )
                                }
                            }
                            IconButton(onClick = onNextTrack) {
                                Icon(Icons.Filled.SkipNext, contentDescription = "Next track", tint = theme.textPrimary, modifier = Modifier.size(30.dp))
                            }
                            IconButton(onClick = onToggleRepeat) {
                                Icon(
                                    Icons.Filled.Repeat,
                                    contentDescription = "Repeat",
                                    tint = if (state.musicRepeat) theme.accentPrimary else theme.textSecondary
                                )
                            }
                        }

                        // Lyrics, Sleep Timer & Video Toggle Strip
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CrystalPill(
                                label = stringResource(R.string.action_lyrics),
                                selected = showLyrics,
                                onClick = { showLyrics = !showLyrics },
                                leadingIcon = {
                                    Icon(
                                        Icons.Filled.Lyrics,
                                        contentDescription = null,
                                        tint = if (showLyrics) Color.White else theme.accentPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            )
                            val sleepActive = state.playerSleepRemainingSec > 0
                            CrystalPill(
                                label = if (sleepActive) formatTimecode(state.playerSleepRemainingSec.toLong()) else "Sleep",
                                selected = sleepActive,
                                onClick = {
                                    val currentMin = (state.playerSleepRemainingSec + 59) / 60
                                    val nextMin = when {
                                        state.playerSleepRemainingSec <= 0 -> 15
                                        currentMin <= 15 -> 30
                                        currentMin <= 30 -> 60
                                        else -> 0
                                    }
                                    onCycleSleepTimer(nextMin)
                                },
                                leadingIcon = {
                                    Icon(
                                        Icons.Filled.Timer,
                                        contentDescription = null,
                                        tint = if (sleepActive) Color.White else theme.textPrimary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            )
                            if (displayTrack != null) {
                                CrystalPill(
                                    label = "Video",
                                    selected = false,
                                    onClick = { onWatchVideo(displayTrack) },
                                    leadingIcon = { Icon(Icons.Filled.Movie, contentDescription = null, tint = theme.textPrimary, modifier = Modifier.size(16.dp)) }
                                )
                            }
                        }

                        // Synced Karaoke Lyrics Panel (LRCLIB)
                        if (showLyrics) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = theme.glassBg,
                                border = BorderStroke(1.dp, theme.glassBorder)
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text("Synced Lyrics (LRCLIB)", style = MaterialTheme.typography.labelSmall, color = theme.accentPrimary)
                                    when {
                                        state.isLyricsLoading -> Text("Fetching lyrics…", style = MaterialTheme.typography.bodySmall, color = theme.textSecondary)
                                        state.syncedLyrics.isNotEmpty() -> {
                                            val activeIdx = state.syncedLyrics.indexOfLast { it.timeMs <= playback.currentPositionMs }
                                            val windowStart = if (activeIdx > 4) (activeIdx - 3).coerceAtMost((state.syncedLyrics.size - 16).coerceAtLeast(0)) else 0
                                            state.syncedLyrics.drop(windowStart).take(16).forEachIndexed { offset, line ->
                                                val actualIdx = windowStart + offset
                                                Text(
                                                    text = line.text,
                                                    style = MaterialTheme.typography.bodyMedium,
                                                    fontWeight = if (actualIdx == activeIdx) FontWeight.Bold else FontWeight.Normal,
                                                    color = if (actualIdx == activeIdx) theme.accentPrimary else theme.textSecondary,
                                                    modifier = Modifier.clickable { onSeekTo(line.timeMs) }
                                                )
                                            }
                                        }
                                        state.plainLyrics.isNotBlank() -> {
                                            Text(
                                                text = state.plainLyrics.take(600),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = theme.textPrimary
                                            )
                                        }
                                        else -> Text("No synced lyrics found for this track yet.", style = MaterialTheme.typography.bodySmall, color = theme.textSecondary)
                                    }
                                }
                            }
                        }

                        // 12 Acoustic FX Preset Strip
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(AcousticPresets.ALL, key = { it.id }) { preset ->
                                val isSelected = preset.id == state.acousticPresetId
                                CrystalPill(
                                    label = "${preset.shortLabel} · ${preset.label}",
                                    selected = isSelected,
                                    onClick = { onSelectAcousticPreset(preset.id) },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Filled.GraphicEq,
                                            contentDescription = null,
                                            tint = if (isSelected) Color.White else theme.accentPrimary,
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                )
                            }
                        }
                    }
                }
            }

            // Track List
            if (state.isMusicLoading && state.musicTracks.isEmpty()) {
                item(key = "music_loading") {
                    Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = theme.accentPrimary)
                    }
                }
            } else if (state.musicTracks.isEmpty()) {
                item(key = "music_empty") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "No tracks loaded yet",
                            style = MaterialTheme.typography.titleSmall,
                            color = theme.textPrimary
                        )
                        com.example.ui.components.GlossyCrystalActionButton(
                            onClick = onRetry,
                            modifier = Modifier.testTag("music_retry_btn")
                        ) {
                            Text(
                                text = stringResource(R.string.player_retry),
                                color = Color.White,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            } else {
                items(state.musicTracks, key = { it.id }) { track ->
                    val isCurrent = state.activeMusicTrack?.id == track.id
                    Surface(
                        onClick = { onPlayTrack(track) },
                        shape = RoundedCornerShape(20.dp),
                        color = Color.Transparent,
                        shadowElevation = if (isCurrent) 5.dp else 2.dp,
                        border = if (isCurrent) BorderStroke(1.4.dp, RainbowCrystalRimBrush) else BorderStroke(1.dp, crystalCardBorderBrush(theme)),
                        modifier = Modifier.testTag("music_track_${track.id}")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(crystalGlassSheenBrush(theme))
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            val initialRowThumb = remember(track.id, track.thumbnail) {
                                normalizeMusicThumbUrl(track.thumbnail, track.fallbackThumbnail)
                            }
                            var rowThumb by remember(track.id, initialRowThumb) {
                                mutableStateOf(initialRowThumb)
                            }
                            AsyncImage(
                                model = rowThumb,
                                contentDescription = track.title,
                                contentScale = ContentScale.Crop,
                                onError = {
                                    if (rowThumb != track.fallbackThumbnail) {
                                        rowThumb = track.fallbackThumbnail
                                    }
                                },
                                modifier = Modifier
                                    .size(54.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(theme.thumbPlaceholderColor)
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = track.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (isCurrent) theme.accentPrimary else theme.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${track.channel} · ${track.duration}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = theme.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(
                                onClick = { onWatchVideo(track) },
                                modifier = Modifier.size(48.dp)
                            ) {
                                Icon(Icons.Filled.Movie, contentDescription = "Watch music video", tint = theme.textSecondary)
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun normalizeMusicThumbUrl(url: String, fallback: String): String {
    val raw = url.trim()
    return when {
        raw.startsWith("https://") -> raw
        raw.startsWith("//") -> "https:$raw"
        raw.startsWith("http://") -> raw.replaceFirst("http://", "https://")
        else -> fallback
    }
}
