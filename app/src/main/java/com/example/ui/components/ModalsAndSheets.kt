package com.example.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Dns
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import coil.compose.AsyncImage
import com.example.R
import com.example.data.PrivateDnsInspector
import com.example.data.PrivateDnsMode
import com.example.model.AcousticPresets
import com.example.model.MediaCatalog
import com.example.model.MediaPrefs
import com.example.model.VideoItem
import com.example.player.ActivePlaybackMode
import com.example.player.PlaybackSnapshot
import com.example.ui.theme.GlobalAppTheme
import com.example.ui.theme.GlobalThemeCatalog
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState
import com.example.viewmodel.RootTab

@Composable
fun FloatingMiniPlayer(
    state: BananaPlayUiState,
    playback: PlaybackSnapshot,
    onExpand: () -> Unit,
    onTogglePlay: () -> Unit,
    onNext: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val title: String
    val subtitle: String
    val thumbUrl: String?
    val fallbackThumbUrl: String?

    when {
        state.activeVideo != null -> {
            title = state.activeVideo.title
            subtitle = playback.errorMessage ?: state.streamError ?: "Now Playing · ${state.activeVideo.channel}"
            thumbUrl = normalizeSheetThumbUrl(state.activeVideo.thumbnail, state.activeVideo.fallbackThumbnail)
            fallbackThumbUrl = state.activeVideo.fallbackThumbnail
        }
        state.activeMusicTrack != null -> {
            title = state.activeMusicTrack.title
            subtitle = playback.errorMessage ?: "Crystal Music · ${state.activeMusicTrack.channel}"
            thumbUrl = normalizeSheetThumbUrl(state.activeMusicTrack.thumbnail, state.activeMusicTrack.fallbackThumbnail)
            fallbackThumbUrl = state.activeMusicTrack.fallbackThumbnail
        }
        state.activeRadioStation != null -> {
            title = state.activeRadioStation.name
            subtitle = playback.errorMessage ?: "Live FM · ${state.activeRadioStation.frequency}"
            thumbUrl = null
            fallbackThumbUrl = null
        }
        else -> return
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 4.dp)
            .testTag("floating_mini_player")
            .clickable(onClick = onExpand),
        shape = RoundedCornerShape(22.dp),
        color = Color.Transparent,
        border = BorderStroke(1.4.dp, RainbowCrystalRimBrush),
        shadowElevation = 7.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(crystalGlassSheenBrush(theme))
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(theme.accentPrimary.copy(alpha = 0.25f)),
                contentAlignment = Alignment.Center
            ) {
                if (thumbUrl != null) {
                    var activeThumb by remember(thumbUrl) { mutableStateOf(thumbUrl) }
                    AsyncImage(
                        model = activeThumb,
                        contentDescription = title,
                        contentScale = ContentScale.Crop,
                        onError = {
                            if (fallbackThumbUrl != null && activeThumb != fallbackThumbUrl) {
                                activeThumb = fallbackThumbUrl
                            }
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Icon(Icons.Filled.Radio, contentDescription = null, tint = theme.accentPrimary)
                }
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = theme.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = theme.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            IconButton(
                onClick = onTogglePlay,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("mini_play_pause_btn")
            ) {
                Icon(
                    imageVector = if (playback.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                    contentDescription = if (playback.isPlaying) "Pause" else "Play",
                    tint = theme.accentPrimary
                )
            }

            if (playback.mode != ActivePlaybackMode.NONE) {
                IconButton(onClick = onNext, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Filled.SkipNext, contentDescription = "Next", tint = theme.textPrimary)
                }
            }

            IconButton(
                onClick = onClose,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("mini_close_btn")
            ) {
                Icon(Icons.Filled.Close, contentDescription = "Close mini player", tint = theme.textSecondary)
            }
        }
    }
}


@Composable
fun ThemeStudioDialog(
    activeTheme: GlobalAppTheme,
    onSelectTheme: (GlobalAppTheme) -> Unit,
    onDismiss: () -> Unit
) {
    val theme = LocalGlobalTheme.current
    var selectedFamily by remember { mutableStateOf("All") }

    val filtered = remember(selectedFamily) {
        if (selectedFamily == "All") GlobalThemeCatalog.THEMES
        else GlobalThemeCatalog.THEMES.filter { it.family == selectedFamily }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        BackHandler(onBack = onDismiss)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.84f)
                .padding(14.dp),
            shape = RoundedCornerShape(28.dp),
            color = theme.sheetContainerColor,
            border = BorderStroke(1.2.dp, theme.glassBorder)
        ) {
            Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Theme Studio", style = MaterialTheme.typography.titleLarge, color = theme.textPrimary)
                        Text(
                            "${GlobalThemeCatalog.THEMES.size} Light & Dark Crystal Glass Themes",
                            style = MaterialTheme.typography.bodySmall,
                            color = theme.textSecondary
                        )
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close theme studio", tint = theme.textPrimary)
                    }
                }

                Spacer(Modifier.height(10.dp))

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(GlobalThemeCatalog.FAMILIES, key = { it }) { fam ->
                        CrystalPill(
                            label = fam,
                            selected = selectedFamily == fam,
                            onClick = { selectedFamily = fam }
                        )
                    }
                }

                Spacer(Modifier.height(12.dp))

                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(filtered, key = { it.id }) { candidate ->
                        val isSelected = candidate.id == activeTheme.id
                        Surface(
                            onClick = { onSelectTheme(candidate) },
                            shape = RoundedCornerShape(18.dp),
                            border = BorderStroke(
                                width = if (isSelected) 2.dp else 1.dp,
                                color = if (isSelected) theme.accentPrimary else theme.glassBorder
                            ),
                            color = Color.Transparent,
                            modifier = Modifier.testTag("theme_item_${candidate.id}")
                        ) {
                            Column(
                                modifier = Modifier
                                    .background(
                                        Brush.linearGradient(
                                            listOf(candidate.pageBgStart, candidate.pageBgMid, candidate.pageBgEnd)
                                        )
                                    )
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(22.dp)
                                            .clip(CircleShape)
                                            .background(Brush.linearGradient(listOf(candidate.accentPrimary, candidate.accentSecondary)))
                                    )
                                    if (isSelected) {
                                        Icon(Icons.Filled.Check, contentDescription = "Active theme", tint = candidate.accentPrimary, modifier = Modifier.size(18.dp))
                                    }
                                }
                                Text(
                                    text = candidate.name,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = candidate.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = candidate.family,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = candidate.textSecondary
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun YouSettingsSheet(
    state: BananaPlayUiState,
    onSearchQueryDraft: (String) -> Unit,
    onSearchVideos: (String) -> Unit,
    onSelectHomeCategory: (String) -> Unit,
    onSelectLiveTopic: (String) -> Unit,
    onSelectMusicPlatform: (String) -> Unit,
    onSelectMusicMood: (String) -> Unit,
    onSearchMusic: (String) -> Unit,
    onSelectRadioCategory: (String) -> Unit,
    onSearchRadio: (String) -> Unit,
    onPlayVideo: (VideoItem) -> Unit,
    onRemoveQueue: (VideoItem) -> Unit,
    onClearQueue: () -> Unit,
    onClearHistory: () -> Unit,
    onRefreshPersonalizedFeed: () -> Unit,
    onUpdatePrefs: ((MediaPrefs) -> MediaPrefs) -> Unit,
    onSelectAcousticPreset: (String) -> Unit,
    onTogglePinnedTopic: (String) -> Unit,
    onResetAlgorithm: () -> Unit,
    onClearRecentSearches: () -> Unit,
    onUnblockChannel: (String) -> Unit,
    onSelectTheme: (GlobalAppTheme) -> Unit,
    onOpenThemeStudio: () -> Unit,
    onShowToast: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val theme = LocalGlobalTheme.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val tabs = remember { listOf("Browse", "Settings", "Algorithm", "Themes", "Queue", "History", "Private DNS") }
    var selectedTab by remember { mutableStateOf("Browse") }
    var searchTarget by remember(state.selectedTab) {
        mutableStateOf(
            when (state.selectedTab) {
                RootTab.MUSIC -> "Music"
                RootTab.RADIO -> "Radio"
                else -> "Videos"
            }
        )
    }
    var searchDraft by remember(searchTarget) {
        mutableStateOf(
            when (searchTarget) {
                "Music" -> state.musicSearchQuery
                "Radio" -> state.radioSearchQuery
                else -> state.homeSearchQuery
            }
        )
    }
    var selectedThemeFamily by remember { mutableStateOf("All") }
    var dnsStatus by remember(context) { mutableStateOf(PrivateDnsInspector.inspect(context)) }
    var copiedDnsId by remember { mutableStateOf<String?>(null) }
    val filteredThemes = remember(selectedThemeFamily) {
        if (selectedThemeFamily == "All") GlobalThemeCatalog.THEMES
        else GlobalThemeCatalog.THEMES.filter { it.family == selectedThemeFamily }
    }

    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                dnsStatus = PrivateDnsInspector.inspect(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        BackHandler(onBack = onDismiss)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.88f)
                .padding(14.dp),
            shape = RoundedCornerShape(28.dp),
            color = theme.sheetContainerColor,
            border = BorderStroke(1.2.dp, theme.glassBorder)
        ) {
            Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Menu & Settings", style = MaterialTheme.typography.titleLarge, color = theme.textPrimary)
                        Text(
                            text = "${state.savedQueue.size} Queue · ${state.watchHistory.size} History",
                            style = MaterialTheme.typography.bodySmall,
                            color = theme.textSecondary
                        )
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close menu", tint = theme.textPrimary)
                    }
                }

                // Local Guest Library & Quick Light/Dark Crystal Switch
                Spacer(Modifier.height(10.dp))
                val quickThemeTarget = if (theme.isDark) GlobalThemeCatalog.RAINBOW_CRYSTAL else GlobalThemeCatalog.OBSIDIAN_PRISM
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = theme.glassActiveBg,
                    border = BorderStroke(1.2.dp, theme.glassActiveBorder)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.app_name),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = theme.textPrimary
                            )
                            Text(
                                text = "Local Guest Library · ${state.watchHistory.size} watched · ${state.savedQueue.size} queued",
                                style = MaterialTheme.typography.bodySmall,
                                color = theme.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        CrystalPill(
                            label = if (theme.isDark) "Light" else "Dark",
                            selected = theme.isDark,
                            onClick = { onSelectTheme(quickThemeTarget) },
                            leadingIcon = {
                                Icon(
                                    imageVector = if (theme.isDark) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                                    contentDescription = if (theme.isDark) "Switch to light theme" else "Switch to dark theme",
                                    tint = if (theme.isDark) Color.White else theme.accentPrimary,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            modifier = Modifier.testTag("menu_quick_theme_toggle")
                        )
                    }
                }

                Spacer(Modifier.height(10.dp))

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(tabs, key = { it }) { t ->
                        CrystalPill(
                            label = t,
                            selected = selectedTab == t,
                            showDiamondsWhenSelected = true,
                            onClick = { selectedTab = t }
                        )
                    }
                }

                Spacer(Modifier.height(12.dp))

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 16.dp)
                ) {
                    when (selectedTab) {
                        "Browse" -> {
                            item {
                                fun submitUnifiedSearch(q: String) {
                                    val clean = q.trim()
                                    when (searchTarget) {
                                        "Music" -> {
                                            onSearchMusic(clean)
                                            onDismiss()
                                        }
                                        "Radio" -> {
                                            onSearchRadio(clean)
                                            onDismiss()
                                        }
                                        else -> if (clean.isNotEmpty()) {
                                            onSearchVideos(clean)
                                            onDismiss()
                                        }
                                    }
                                }

                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = theme.glassActiveBg,
                                    border = BorderStroke(1.2.dp, theme.glassActiveBorder)
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Text(
                                            text = "Search Videos, Music & Radio",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            listOf("Videos", "Music", "Radio").forEach { mode ->
                                                CrystalPill(
                                                    label = mode,
                                                    selected = searchTarget == mode,
                                                    showDiamondsWhenSelected = true,
                                                    onClick = {
                                                        searchTarget = mode
                                                        if (mode != "Videos") {
                                                            onSearchQueryDraft("")
                                                        }
                                                    },
                                                    modifier = Modifier.testTag("menu_search_target_${mode.lowercase()}")
                                                )
                                            }
                                        }
                                        OutlinedTextField(
                                            value = searchDraft,
                                            onValueChange = {
                                                searchDraft = it
                                                if (searchTarget == "Videos") {
                                                    onSearchQueryDraft(it)
                                                }
                                            },
                                            placeholder = {
                                                Text(
                                                    text = when (searchTarget) {
                                                        "Music" -> stringResource(R.string.music_search_placeholder)
                                                        "Radio" -> stringResource(R.string.radio_search_placeholder)
                                                        else -> stringResource(R.string.search_placeholder)
                                                    },
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            },
                                            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                                            trailingIcon = {
                                                if (searchDraft.isNotBlank()) {
                                                    IconButton(onClick = {
                                                        searchDraft = ""
                                                        if (searchTarget == "Videos") onSearchQueryDraft("")
                                                    }) {
                                                        Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.action_clear))
                                                    }
                                                }
                                            },
                                            singleLine = true,
                                            shape = RoundedCornerShape(16.dp),
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedTextColor = theme.textPrimary,
                                                unfocusedTextColor = theme.textPrimary,
                                                focusedPlaceholderColor = theme.textSecondary,
                                                unfocusedPlaceholderColor = theme.textSecondary,
                                                focusedBorderColor = theme.accentPrimary,
                                                unfocusedBorderColor = theme.glassBorder,
                                                focusedLeadingIconColor = theme.accentPrimary,
                                                unfocusedLeadingIconColor = theme.textSecondary,
                                                focusedTrailingIconColor = theme.textPrimary,
                                                unfocusedTrailingIconColor = theme.textSecondary
                                            ),
                                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                            keyboardActions = KeyboardActions(onSearch = { submitUnifiedSearch(searchDraft) }),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("menu_unified_search_input")
                                        )

                                        if (searchTarget == "Videos" && searchDraft.trim().length >= 2 && state.searchSuggestions.isNotEmpty()) {
                                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                state.searchSuggestions.take(5).forEach { suggestion ->
                                                    Surface(
                                                        onClick = { submitUnifiedSearch(suggestion) },
                                                        shape = RoundedCornerShape(12.dp),
                                                        color = theme.glassBg
                                                    ) {
                                                        Row(
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .padding(horizontal = 12.dp, vertical = 10.dp),
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                                        ) {
                                                            Icon(
                                                                Icons.Filled.Search,
                                                                contentDescription = null,
                                                                tint = theme.accentPrimary,
                                                                modifier = Modifier.size(16.dp)
                                                            )
                                                            Text(
                                                                text = suggestion,
                                                                style = MaterialTheme.typography.bodyMedium,
                                                                color = theme.textPrimary,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }

                                        GlossyCrystalActionButton(
                                            onClick = { submitUnifiedSearch(searchDraft) },
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("menu_search_submit_btn")
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Search,
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Spacer(Modifier.size(8.dp))
                                            Text(
                                                text = "Search $searchTarget",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }

                                        val hasActiveFilters = when (searchTarget) {
                                            "Music" -> state.musicSearchQuery.isNotBlank()
                                            "Radio" -> state.radioSearchQuery.isNotBlank()
                                            else -> state.homeSearchQuery.isNotBlank() || state.selectedCategory != "For You"
                                        }
                                        if (hasActiveFilters) {
                                            CrystalPill(
                                                label = "Reset Active Filters",
                                                selected = false,
                                                onClick = {
                                                    searchDraft = ""
                                                    onSearchQueryDraft("")
                                                    when (searchTarget) {
                                                        "Music" -> onSearchMusic("")
                                                        "Radio" -> onSearchRadio("")
                                                        else -> onSelectHomeCategory("For You")
                                                    }
                                                    onDismiss()
                                                },
                                                modifier = Modifier.testTag("menu_reset_filters_btn")
                                            )
                                        }

                                        if (searchTarget == "Videos" && state.recentSearches.isNotEmpty()) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text("Recent Searches", style = MaterialTheme.typography.labelMedium, color = theme.textSecondary)
                                                CrystalPill(
                                                    label = "Clear",
                                                    selected = false,
                                                    onClick = onClearRecentSearches,
                                                    modifier = Modifier.testTag("clear_recent_searches_btn")
                                                )
                                            }
                                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                items(state.recentSearches.take(10), key = { it }) { item ->
                                                    CrystalPill(
                                                        label = item,
                                                        selected = false,
                                                        onClick = { submitUnifiedSearch(item) },
                                                        leadingIcon = {
                                                            Icon(
                                                                Icons.Filled.History,
                                                                contentDescription = null,
                                                                tint = theme.textSecondary,
                                                                modifier = Modifier.size(14.dp)
                                                            )
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "Home Video Categories",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(MediaCatalog.VIDEO_CATEGORIES, key = { it }) { cat ->
                                                CrystalPill(
                                                    label = MediaCatalog.shortCategoryLabel(cat),
                                                    selected = state.selectedCategory == cat && state.homeSearchQuery.isBlank(),
                                                    showDiamondsWhenSelected = true,
                                                    onClick = {
                                                        onSelectHomeCategory(cat)
                                                        onDismiss()
                                                    },
                                                    modifier = Modifier.testTag("menu_home_cat_${cat.lowercase().replace(" ", "_")}")
                                                )
                                            }
                                        }
                                        if (state.selectedCategory == "Live") {
                                            Text(
                                                text = "Live Topics",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = theme.textSecondary
                                            )
                                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                items(MediaCatalog.LIVE_SUBTOPICS, key = { it }) { topic ->
                                                    CrystalPill(
                                                        label = topic,
                                                        selected = state.selectedLiveTopic == topic,
                                                        showDiamondsWhenSelected = true,
                                                        onClick = {
                                                            onSelectLiveTopic(topic)
                                                            onDismiss()
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            item {
                                val activeHub = MediaCatalog.MUSIC_PLATFORM_HUBS.firstOrNull {
                                    it.id == state.selectedMusicPlatform
                                } ?: MediaCatalog.MUSIC_PLATFORM_HUBS.first()
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "Music & Audio Hubs",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(MediaCatalog.MUSIC_PLATFORM_HUBS, key = { it.id }) { hub ->
                                                CrystalPill(
                                                    label = hub.name,
                                                    selected = state.selectedMusicPlatform == hub.id,
                                                    showDiamondsWhenSelected = true,
                                                    onClick = {
                                                        onSelectMusicPlatform(hub.id)
                                                        onDismiss()
                                                    },
                                                    modifier = Modifier.testTag("menu_music_hub_${hub.id}")
                                                )
                                            }
                                        }
                                        Text(
                                            text = "${activeHub.name} Moods",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = theme.textSecondary
                                        )
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(activeHub.moods, key = { it }) { mood ->
                                                CrystalPill(
                                                    label = mood,
                                                    selected = state.selectedMusicMood == mood && state.musicSearchQuery.isBlank(),
                                                    showDiamondsWhenSelected = true,
                                                    onClick = {
                                                        onSelectMusicMood(mood)
                                                        onDismiss()
                                                    }
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "Live Radio Stations",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(MediaCatalog.RADIO_CATEGORIES, key = { it }) { cat ->
                                                CrystalPill(
                                                    label = cat,
                                                    selected = state.selectedRadioCategory == cat && state.radioSearchQuery.isBlank(),
                                                    showDiamondsWhenSelected = true,
                                                    onClick = {
                                                        onSelectRadioCategory(cat)
                                                        onDismiss()
                                                    },
                                                    modifier = Modifier.testTag("menu_radio_cat_${cat.lowercase().replace(" ", "_")}")
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        "Themes" -> {
                            item {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Theme Studio",
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        Text(
                                            text = "Active: ${state.activeTheme.name} · ${GlobalThemeCatalog.THEMES.size} Crystal Themes",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textSecondary
                                        )
                                    }
                                    CrystalPill(
                                        label = "Full Grid",
                                        selected = false,
                                        onClick = {
                                            onDismiss()
                                            onOpenThemeStudio()
                                        },
                                        leadingIcon = {
                                            Icon(
                                                Icons.Filled.Palette,
                                                contentDescription = null,
                                                tint = theme.accentPrimary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    )
                                }
                            }
                            item {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(GlobalThemeCatalog.FAMILIES, key = { it }) { fam ->
                                        CrystalPill(
                                            label = fam,
                                            selected = selectedThemeFamily == fam,
                                            onClick = { selectedThemeFamily = fam }
                                        )
                                    }
                                }
                            }
                            items(filteredThemes.chunked(2), key = { row -> row.joinToString("_") { it.id } }) { pair ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    pair.forEach { candidate ->
                                        val isSelected = candidate.id == state.activeTheme.id
                                        Surface(
                                            onClick = { onSelectTheme(candidate) },
                                            shape = RoundedCornerShape(18.dp),
                                            border = BorderStroke(
                                                width = if (isSelected) 2.dp else 1.dp,
                                                color = if (isSelected) theme.accentPrimary else theme.glassBorder
                                            ),
                                            color = Color.Transparent,
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("you_theme_item_${candidate.id}")
                                        ) {
                                            Column(
                                                modifier = Modifier
                                                    .background(
                                                        Brush.linearGradient(
                                                            listOf(candidate.pageBgStart, candidate.pageBgMid, candidate.pageBgEnd)
                                                        )
                                                    )
                                                    .padding(12.dp),
                                                verticalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(22.dp)
                                                            .clip(CircleShape)
                                                            .background(
                                                                Brush.linearGradient(
                                                                    listOf(candidate.accentPrimary, candidate.accentSecondary)
                                                                )
                                                            )
                                                    )
                                                    if (isSelected) {
                                                        Icon(
                                                            Icons.Filled.Check,
                                                            contentDescription = "Active theme",
                                                            tint = candidate.accentPrimary,
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                }
                                                Text(
                                                    text = candidate.name,
                                                    style = MaterialTheme.typography.labelLarge,
                                                    color = candidate.textPrimary,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = candidate.family,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = candidate.textSecondary
                                                )
                                            }
                                        }
                                    }
                                    if (pair.size == 1) {
                                        Spacer(modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                        }

                        "Settings" -> {
                            item {
                                val toggleTarget = if (theme.isDark) GlobalThemeCatalog.RAINBOW_CRYSTAL else GlobalThemeCatalog.OBSIDIAN_PRISM
                                Surface(
                                    onClick = { selectedTab = "Themes" },
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassActiveBg,
                                    border = BorderStroke(1.dp, theme.glassActiveBorder)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                            Text("Active Crystal Theme", style = MaterialTheme.typography.labelSmall, color = theme.accentPrimary)
                                            Text(
                                                text = state.activeTheme.name,
                                                style = MaterialTheme.typography.titleMedium,
                                                color = theme.textPrimary,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            CrystalPill(
                                                label = if (theme.isDark) "Light" else "Dark",
                                                selected = theme.isDark,
                                                onClick = { onSelectTheme(toggleTarget) },
                                                leadingIcon = {
                                                    Icon(
                                                        imageVector = if (theme.isDark) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                                                        contentDescription = null,
                                                        tint = if (theme.isDark) Color.White else theme.accentPrimary,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                },
                                                modifier = Modifier.testTag("settings_theme_mode_toggle")
                                            )
                                            CrystalPill(
                                                label = "Themes",
                                                selected = true,
                                                onClick = { selectedTab = "Themes" }
                                            )
                                        }
                                    }
                                }
                            }
                            item {
                                PrefToggleRow(
                                    title = "SponsorBlock Auto-Skip",
                                    subtitle = "Automatically skip sponsored segments and self-promotions",
                                    checked = state.mediaPrefs.sponsorBlock,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(sponsorBlock = checked) } }
                                )
                            }
                            item {
                                PrefToggleRow(
                                    title = "Autoplay Up Next",
                                    subtitle = "Automatically play the next recommended video",
                                    checked = state.mediaPrefs.autoplayNext,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(autoplayNext = checked) } }
                                )
                            }
                            item {
                                PrefToggleRow(
                                    title = "Background Audio",
                                    subtitle = "Keep Video, Music & Radio running when backgrounded with media notification controls",
                                    checked = state.mediaPrefs.backgroundAudio,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(backgroundAudio = checked) } }
                                )
                            }
                            item {
                                val speeds = remember { listOf(0.75f, 1.0f, 1.25f, 1.5f, 2.0f) }
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text("Default Playback Speed", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(speeds, key = { it }) { spd ->
                                                CrystalPill(
                                                    label = "${spd}x",
                                                    selected = kotlin.math.abs(state.mediaPrefs.playbackSpeed - spd) < 0.05f,
                                                    onClick = { onUpdatePrefs { it.copy(playbackSpeed = spd) } }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                val aspects = remember { listOf("fit" to "Fit", "fill" to "Fill", "stretch" to "Stretch") }
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text("Cinema Aspect Ratio", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(aspects, key = { it.first }) { (mode, label) ->
                                                CrystalPill(
                                                    label = label,
                                                    selected = state.mediaPrefs.aspectMode == mode,
                                                    onClick = { onUpdatePrefs { it.copy(aspectMode = mode) } }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                val qualities = remember { listOf("Auto", "1080p", "720p", "480p", "360p") }
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text("Preferred Video Quality", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(qualities, key = { it }) { q ->
                                                CrystalPill(
                                                    label = q,
                                                    selected = state.mediaPrefs.preferredQuality == q,
                                                    onClick = { onUpdatePrefs { it.copy(preferredQuality = q) } }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.GraphicEq,
                                                contentDescription = null,
                                                tint = theme.accentPrimary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text("Acoustic FX Preset", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                        }
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(AcousticPresets.ALL, key = { it.id }) { preset ->
                                                CrystalPill(
                                                    label = preset.label,
                                                    selected = state.acousticPresetId == preset.id,
                                                    showDiamondsWhenSelected = true,
                                                    onClick = { onSelectAcousticPreset(preset.id) },
                                                    modifier = Modifier.testTag("settings_acoustic_${preset.id}")
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassActiveBg,
                                    border = BorderStroke(1.dp, theme.glassActiveBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text(
                                            text = "100% Native ExoPlayer Cinema",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        Text(
                                            text = "Zero WebView, zero browser redirects. Plays directly inside the app with MX swipe gestures, PiP, and SponsorBlock.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textSecondary
                                        )
                                    }
                                }
                            }
                        }

                        "Queue" -> {
                            if (state.savedQueue.isEmpty()) {
                                item {
                                    Text(stringResource(R.string.empty_queue_title), color = theme.textSecondary, modifier = Modifier.padding(16.dp))
                                }
                            } else {
                                item {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                        CrystalPill(label = "Clear Queue", selected = false, onClick = onClearQueue)
                                    }
                                }
                                items(state.savedQueue, key = { it.id }) { item ->
                                    CompactVideoRow(
                                        video = item,
                                        onPlay = {
                                            onDismiss()
                                            onPlayVideo(item)
                                        },
                                        onRemove = { onRemoveQueue(item) }
                                    )
                                }
                            }
                        }

                        "History" -> {
                            if (state.watchHistory.isEmpty()) {
                                item {
                                    Text(stringResource(R.string.empty_history_title), color = theme.textSecondary, modifier = Modifier.padding(16.dp))
                                }
                            } else {
                                item {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                        CrystalPill(label = "Clear History", selected = false, onClick = onClearHistory)
                                    }
                                }
                                items(state.watchHistory, key = { it.id }) { item ->
                                    CompactVideoRow(
                                        video = item,
                                        onPlay = {
                                            onDismiss()
                                            onPlayVideo(item)
                                        },
                                        onRemove = null
                                    )
                                }
                            }
                        }

                        "Algorithm" -> {
                            item {
                                val topChannels = state.channelWatchCounts.entries
                                    .sortedByDescending { it.value }
                                    .take(4)
                                val topKeywords = state.keywordWatchCounts.entries
                                    .sortedByDescending { it.value }
                                    .take(6)
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = theme.glassActiveBg,
                                    border = BorderStroke(1.2.dp, theme.glassActiveBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "Smart Watch Algorithm",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = theme.textPrimary
                                        )
                                        Text(
                                            text = "Your For You feed automatically boosts creators, topics, and videos matching what you watch most.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textSecondary
                                        )
                                        if (topChannels.isNotEmpty()) {
                                            Text(
                                                text = "Top Watched Creators: " + topChannels.joinToString(", ") { "${it.key} (${it.value}×)" },
                                                style = MaterialTheme.typography.labelMedium,
                                                color = theme.accentPrimary
                                            )
                                        }
                                        if (topKeywords.isNotEmpty()) {
                                            Text(
                                                text = "Learned Interests: " + topKeywords.joinToString(" · ") { it.key },
                                                style = MaterialTheme.typography.labelSmall,
                                                color = theme.textSecondary
                                            )
                                        }
                                        GlossyCrystalActionButton(
                                            onClick = {
                                                onDismiss()
                                                onRefreshPersonalizedFeed()
                                            },
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "Refresh For You Feed Now",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                        if (topChannels.isNotEmpty() || topKeywords.isNotEmpty() || state.pinnedTopics.isNotEmpty()) {
                                            CrystalPill(
                                                label = "Reset Algorithm",
                                                selected = false,
                                                onClick = onResetAlgorithm,
                                                modifier = Modifier.testTag("reset_algorithm_btn")
                                            )
                                        }
                                    }
                                }
                            }
                            item {
                                Text("Pin Topics for Your For You Feed", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                            }
                            items(MediaCatalog.QUICK_INTEREST_TOPICS, key = { it }) { topic ->
                                val pinned = topic in state.pinnedTopics
                                Surface(
                                    onClick = { onTogglePinnedTopic(topic) },
                                    shape = RoundedCornerShape(14.dp),
                                    color = if (pinned) theme.glassActiveBg else theme.glassBg,
                                    border = BorderStroke(1.dp, if (pinned) theme.glassActiveBorder else theme.glassBorder),
                                    modifier = Modifier.heightIn(min = 48.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(topic, style = MaterialTheme.typography.bodyMedium, color = theme.textPrimary)
                                        if (pinned) Icon(Icons.Filled.Check, contentDescription = "Pinned", tint = theme.accentPrimary)
                                    }
                                }
                            }
                            if (state.blockedChannels.isNotEmpty()) {
                                item {
                                    Spacer(Modifier.height(8.dp))
                                    Text("Blocked Channels", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                }
                                items(state.blockedChannels, key = { it }) { ch ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(ch, style = MaterialTheme.typography.bodyMedium, color = theme.textSecondary)
                                        CrystalPill(label = "Unblock", selected = false, onClick = { onUnblockChannel(ch) })
                                    }
                                }
                            }
                        }

                        "Private DNS" -> {
                            item {
                                val badgeText = when (dnsStatus.mode) {
                                    PrivateDnsMode.ACTIVE_CUSTOM -> "Active (DoT)"
                                    PrivateDnsMode.AUTOMATIC -> "Automatic"
                                    PrivateDnsMode.OFF -> "Off"
                                    PrivateDnsMode.NO_NETWORK -> "Offline"
                                    PrivateDnsMode.LEGACY_ANDROID -> "Android < 9"
                                }
                                val badgeBg = when (dnsStatus.mode) {
                                    PrivateDnsMode.ACTIVE_CUSTOM -> Color(0x2E10B981)
                                    PrivateDnsMode.AUTOMATIC -> Color(0x2E3B82F6)
                                    else -> Color(0x24F43F5E)
                                }
                                val badgeFg = when (dnsStatus.mode) {
                                    PrivateDnsMode.ACTIVE_CUSTOM -> if (theme.isDark) Color(0xFF34D399) else Color(0xFF047857)
                                    PrivateDnsMode.AUTOMATIC -> if (theme.isDark) Color(0xFF60A5FA) else Color(0xFF1D4ED8)
                                    else -> if (theme.isDark) Color(0xFFFDA4AF) else Color(0xFFBE123C)
                                }
                                val matchedPreset = dnsStatus.serverName?.let { activeHost ->
                                    MediaCatalog.PRIVATE_DNS_PRESETS.firstOrNull {
                                        activeHost.equals(it.hostname, ignoreCase = true)
                                    }
                                }
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = theme.glassActiveBg,
                                    border = BorderStroke(1.2.dp, theme.glassActiveBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.Dns,
                                                    contentDescription = null,
                                                    tint = theme.accentPrimary,
                                                    modifier = Modifier.size(20.dp)
                                                )
                                                Text(
                                                    text = "Live System DNS (${dnsStatus.networkLabel})",
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.Bold,
                                                    color = theme.textPrimary
                                                )
                                            }
                                            Surface(shape = CircleShape, color = badgeBg) {
                                                Text(
                                                    text = badgeText,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Bold,
                                                    color = badgeFg,
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                                )
                                            }
                                        }
                                        Text(
                                            text = when (dnsStatus.mode) {
                                                PrivateDnsMode.ACTIVE_CUSTOM ->
                                                    "Resolver: ${dnsStatus.serverName}" +
                                                        (matchedPreset?.let { " · ${it.provider}" } ?: "")
                                                PrivateDnsMode.AUTOMATIC ->
                                                    "System DNS-over-TLS is set to Automatic on ${dnsStatus.networkLabel}."
                                                PrivateDnsMode.OFF ->
                                                    "Private DNS is currently Off on ${dnsStatus.networkLabel}. Copy a hostname below to enable ad-blocking DNS."
                                                PrivateDnsMode.NO_NETWORK ->
                                                    "No active internet connection detected."
                                                PrivateDnsMode.LEGACY_ANDROID ->
                                                    "Android 9+ is required for live Private DNS status inspection."
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textSecondary
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            CrystalPill(
                                                label = "Re-check",
                                                selected = false,
                                                onClick = {
                                                    val updated = PrivateDnsInspector.inspect(context)
                                                    dnsStatus = updated
                                                    val statusLabel = when (updated.mode) {
                                                        PrivateDnsMode.ACTIVE_CUSTOM -> updated.serverName ?: "Active"
                                                        PrivateDnsMode.AUTOMATIC -> "Automatic"
                                                        PrivateDnsMode.OFF -> "Off"
                                                        PrivateDnsMode.NO_NETWORK -> "Offline"
                                                        PrivateDnsMode.LEGACY_ANDROID -> "Android < 9"
                                                    }
                                                    onShowToast("DNS: $statusLabel")
                                                },
                                                leadingIcon = {
                                                    Icon(
                                                        Icons.Filled.Refresh,
                                                        contentDescription = null,
                                                        tint = theme.accentPrimary,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                },
                                                modifier = Modifier.testTag("recheck_dns_btn")
                                            )
                                        }
                                    }
                                }
                            }
                            item {
                                GlossyCrystalActionButton(
                                    onClick = {
                                        val launched = runCatching {
                                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                                context.startActivity(Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY))
                                            } else {
                                                context.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
                                            }
                                        }.isSuccess
                                        if (!launched) {
                                            runCatching { context.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS)) }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Filled.Settings, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.size(8.dp))
                                    Text(
                                        text = "Open Android Network Settings",
                                        color = Color.White,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            items(MediaCatalog.PRIVATE_DNS_PRESETS, key = { it.id }) { dns ->
                                val isCopied = copiedDnsId == dns.id
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = if (isCopied) theme.glassActiveBg else theme.glassBg,
                                    border = BorderStroke(1.dp, if (isCopied) theme.glassActiveBorder else theme.glassBorder)
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(dns.provider, style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                                            IconButton(
                                                onClick = {
                                                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                                    cm.setPrimaryClip(ClipData.newPlainText("Private DNS", dns.hostname))
                                                    copiedDnsId = dns.id
                                                    onShowToast("Copied ${dns.hostname}")
                                                },
                                                modifier = Modifier.size(48.dp)
                                            ) {
                                                Icon(
                                                    imageVector = if (isCopied) Icons.Filled.Check else Icons.Filled.ContentCopy,
                                                    contentDescription = if (isCopied) "Copied DNS hostname" else "Copy DNS hostname",
                                                    tint = theme.accentPrimary
                                                )
                                            }
                                        }
                                        Text(
                                            text = if (isCopied) "${dns.hostname} · Copied" else dns.hostname,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = theme.accentPrimary
                                        )
                                        Text(dns.bestFor, style = MaterialTheme.typography.bodySmall, color = theme.textSecondary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PrefToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    val theme = LocalGlobalTheme.current
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = theme.glassBg,
        border = BorderStroke(1.dp, theme.glassBorder)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = theme.textSecondary)
            }
            Switch(checked = checked, onCheckedChange = onCheckedChange)
        }
    }
}

@Composable
private fun CompactVideoRow(
    video: VideoItem,
    onPlay: () -> Unit,
    onRemove: (() -> Unit)?
) {
    val theme = LocalGlobalTheme.current
    Surface(
        onClick = onPlay,
        shape = RoundedCornerShape(14.dp),
        color = theme.glassBg,
        border = BorderStroke(1.dp, theme.glassBorder),
        modifier = Modifier.heightIn(min = 56.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            val initialThumb = remember(video.id, video.thumbnail) {
                normalizeSheetThumbUrl(video.thumbnail, video.fallbackThumbnail)
            }
            var activeThumb by remember(video.id, initialThumb) { mutableStateOf(initialThumb) }
            AsyncImage(
                model = activeThumb,
                contentDescription = video.title,
                contentScale = ContentScale.Crop,
                onError = {
                    if (activeThumb != video.fallbackThumbnail) {
                        activeThumb = video.fallbackThumbnail
                    }
                },
                modifier = Modifier
                    .size(width = 72.dp, height = 46.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(theme.thumbPlaceholderColor)
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(video.title, style = MaterialTheme.typography.labelLarge, color = theme.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(video.channel, style = MaterialTheme.typography.bodySmall, color = theme.textSecondary, maxLines = 1)
            }
            if (onRemove != null) {
                IconButton(onClick = onRemove, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove item", tint = theme.textSecondary)
                }
            }
        }
    }
}

private fun normalizeSheetThumbUrl(url: String, fallback: String): String {
    val raw = url.trim()
    return when {
        raw.startsWith("https://") -> raw
        raw.startsWith("//") -> "https:$raw"
        raw.startsWith("http://") -> raw.replaceFirst("http://", "https://")
        else -> fallback
    }
}
