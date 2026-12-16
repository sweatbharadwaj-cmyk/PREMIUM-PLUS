package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.AcousticPresets
import com.example.model.RadioStation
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
fun RadioHubScreen(
    state: BananaPlayUiState,
    orderedStations: List<RadioStation>,
    playback: PlaybackSnapshot,
    audioBars: FloatArray,
    onPlayStation: (RadioStation) -> Unit,
    onTogglePlay: () -> Unit,
    onNextStation: () -> Unit,
    onPrevStation: () -> Unit,
    onToggleFavorite: (String) -> Unit,
    onSelectAcousticPreset: (String) -> Unit,
    onCycleSleepTimer: (Int) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val activePreset = remember(state.acousticPresetId) { AcousticPresets.byId(state.acousticPresetId) }
    val favSet = remember(state.favoriteRadioIds) { state.favoriteRadioIds.toSet() }
    val displayStation = state.activeRadioStation ?: orderedStations.firstOrNull()
    val isRadioPlaying = playback.mode == ActivePlaybackMode.RADIO && playback.isPlaying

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
            // ==================== LIVE FM STUDIO STAGE ====================
            item(key = "radio_studio_stage") {
                val stageFrom = displayStation?.let { Color(it.accentFromHex) } ?: theme.accentPrimary
                val stageTo = displayStation?.let { Color(it.accentToHex) } ?: theme.accentSecondary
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
                                        stageFrom.copy(alpha = 0.12f),
                                        stageTo.copy(alpha = 0.06f)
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
                                    .size(64.dp)
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(
                                        Brush.linearGradient(
                                            listOf(stageFrom, stageTo)
                                        )
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Filled.Radio, contentDescription = null, tint = Color.White, modifier = Modifier.size(30.dp))
                            }

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (isRadioPlaying) "● LIVE ON AIR · ${displayStation?.frequency ?: "FM"}" else "LIVE FM · ${displayStation?.frequency ?: "INDIA"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isRadioPlaying) theme.liveBadgeColor else theme.accentPrimary,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = displayStation?.name ?: "All India Live Radio",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = theme.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = displayStation?.tagline ?: "Select a live station below",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = theme.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            if (displayStation != null) {
                                val isFav = displayStation.id in favSet
                                IconButton(
                                    onClick = { onToggleFavorite(displayStation.id) },
                                    modifier = Modifier.size(48.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isFav) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                                        contentDescription = if (isFav) "Remove favorite" else "Pin favorite station",
                                        tint = if (isFav) Color(0xFFF43F5E) else theme.textSecondary
                                    )
                                }
                            }
                        }

                        CosmicVisualizerCanvas(
                            isPlaying = isRadioPlaying,
                            audioBars = audioBars,
                            preset = activePreset,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(42.dp)
                        )

                        val radioError = playback.errorMessage?.takeIf { it.isNotBlank() }
                        if (playback.mode == ActivePlaybackMode.RADIO && radioError != null) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = theme.errorContainerColor,
                                border = BorderStroke(1.dp, theme.errorContentColor.copy(alpha = 0.45f)),
                                modifier = Modifier.testTag("radio_playback_error_banner")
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
                                            text = radioError,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textPrimary,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (displayStation != null) {
                                            CrystalPill(
                                                label = stringResource(R.string.player_retry),
                                                selected = true,
                                                onClick = { onPlayStation(displayStation) },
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
                                            label = "Next Station",
                                            selected = false,
                                            onClick = onNextStation,
                                            leadingIcon = {
                                                Icon(
                                                    Icons.Filled.SkipNext,
                                                    contentDescription = null,
                                                    tint = theme.accentPrimary,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                            }
                                        )
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceEvenly,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(onClick = onPrevStation) {
                                Icon(Icons.Filled.SkipPrevious, contentDescription = "Previous station", tint = theme.textPrimary, modifier = Modifier.size(30.dp))
                            }
                            CrystalIconButton(
                                onClick = {
                                    if (state.activeRadioStation == null && displayStation != null) {
                                        onPlayStation(displayStation)
                                    } else {
                                        onTogglePlay()
                                    }
                                },
                                size = 58.dp,
                                highlighted = true,
                                modifier = Modifier.testTag("radio_play_pause_btn")
                            ) {
                                if ((playback.isBuffering && playback.mode == ActivePlaybackMode.RADIO) ||
                                    (state.isResolvingStream && state.activeRadioStation != null && radioError == null)
                                ) {
                                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp), strokeWidth = 2.5.dp)
                                } else {
                                    Icon(
                                        imageVector = if (isRadioPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                        contentDescription = if (isRadioPlaying) "Pause radio" else "Play radio",
                                        tint = Color.White,
                                        modifier = Modifier.size(30.dp)
                                    )
                                }
                            }
                            IconButton(onClick = onNextStation) {
                                Icon(Icons.Filled.SkipNext, contentDescription = "Next station", tint = theme.textPrimary, modifier = Modifier.size(30.dp))
                            }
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
                        }

                        // Acoustic FX Strip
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

            // Station Directory
            if (state.isRadioLoading && orderedStations.isEmpty()) {
                item(key = "radio_loading") {
                    Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = theme.accentPrimary)
                    }
                }
            } else if (orderedStations.isEmpty()) {
                item(key = "radio_empty") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(stringResource(R.string.empty_radio_title), color = theme.textSecondary)
                        com.example.ui.components.GlossyCrystalActionButton(
                            onClick = onRetry,
                            modifier = Modifier.testTag("radio_retry_btn")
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
                items(orderedStations, key = { it.id }) { station ->
                    val isActive = state.activeRadioStation?.id == station.id
                    val isFav = station.id in favSet
                    Surface(
                        onClick = { onPlayStation(station) },
                        shape = RoundedCornerShape(20.dp),
                        color = Color.Transparent,
                        shadowElevation = if (isActive) 5.dp else 2.dp,
                        border = if (isActive) BorderStroke(1.4.dp, RainbowCrystalRimBrush) else BorderStroke(1.dp, crystalCardBorderBrush(theme)),
                        modifier = Modifier.testTag("radio_station_${station.id}")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(crystalGlassSheenBrush(theme))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(
                                        Brush.linearGradient(
                                            listOf(Color(station.accentFromHex), Color(station.accentToHex))
                                        )
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Filled.Radio, contentDescription = null, tint = Color.White, modifier = Modifier.size(22.dp))
                            }

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = station.name,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (isActive) theme.accentPrimary else theme.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${station.category} · ${station.frequency} · ${station.language}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = theme.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }

                            IconButton(
                                onClick = { onToggleFavorite(station.id) },
                                modifier = Modifier.size(48.dp)
                            ) {
                                Icon(
                                    imageVector = if (isFav) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                                    contentDescription = if (isFav) "Unpin station" else "Pin station",
                                    tint = if (isFav) Color(0xFFF43F5E) else theme.textSecondary
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
