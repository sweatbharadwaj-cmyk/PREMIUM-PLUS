package com.example.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.border
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.example.R
import com.example.model.MediaCatalog
import com.example.model.MediaPrefs
import com.example.model.VideoItem
import com.example.player.ActivePlaybackMode
import com.example.player.PlaybackSnapshot
import com.example.ui.theme.GlobalAppTheme
import com.example.ui.theme.GlobalThemeCatalog
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState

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

    when {
        state.activeVideo != null -> {
            title = state.activeVideo.title
            subtitle = state.activeVideo.channel
            thumbUrl = state.activeVideo.thumbnail
        }
        state.activeMusicTrack != null -> {
            title = state.activeMusicTrack.title
            subtitle = "Crystal Music · ${state.activeMusicTrack.channel}"
            thumbUrl = state.activeMusicTrack.thumbnail
        }
        state.activeRadioStation != null -> {
            title = state.activeRadioStation.name
            subtitle = "Live FM · ${state.activeRadioStation.frequency}"
            thumbUrl = null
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
                .background(CrystalGlassSheenBrush)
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
                    AsyncImage(
                        model = thumbUrl,
                        contentDescription = title,
                        contentScale = ContentScale.Crop,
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
                    .size(44.dp)
                    .testTag("mini_play_pause_btn")
            ) {
                Icon(
                    imageVector = if (playback.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                    contentDescription = if (playback.isPlaying) "Pause" else "Play",
                    tint = theme.accentPrimary
                )
            }

            if (playback.mode != ActivePlaybackMode.NONE) {
                IconButton(onClick = onNext, modifier = Modifier.size(40.dp)) {
                    Icon(Icons.Filled.SkipNext, contentDescription = "Next", tint = theme.textPrimary)
                }
            }

            IconButton(
                onClick = onClose,
                modifier = Modifier
                    .size(40.dp)
                    .testTag("mini_close_btn")
            ) {
                Icon(Icons.Filled.Close, contentDescription = "Close mini player", tint = theme.textSecondary)
            }
        }
    }
}

@Composable
fun SearchOverlayDialog(
    recentSearches: List<String>,
    suggestions: List<String>,
    onQueryDraftChange: (String) -> Unit,
    onSearch: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val theme = LocalGlobalTheme.current
    var query by remember { mutableStateOf("") }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        BackHandler(onBack = onDismiss)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            shape = RoundedCornerShape(26.dp),
            color = Color(0xFCFFFFFF),
            border = BorderStroke(1.2.dp, theme.glassBorder)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Search Videos or Paste Link", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = theme.textPrimary)
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close search", tint = theme.textPrimary)
                    }
                }

                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        query = it
                        onQueryDraftChange(it)
                    },
                    placeholder = { Text(stringResource(R.string.search_placeholder)) },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = {
                        if (query.isNotBlank()) onSearch(query)
                    }),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("search_dialog_input")
                )

                if (suggestions.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        suggestions.take(6).forEach { suggestion ->
                            Surface(
                                onClick = { onSearch(suggestion) },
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
                    onClick = { if (query.isNotBlank()) onSearch(query) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("search_submit_btn")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Search,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.size(8.dp))
                    Text(
                        text = stringResource(R.string.action_search),
                        color = Color.White,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold
                    )
                }

                if (recentSearches.isNotEmpty()) {
                    Text("Recent Searches", style = MaterialTheme.typography.labelLarge, color = theme.textSecondary)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(recentSearches, key = { it }) { item ->
                            CrystalPill(
                                label = item,
                                selected = false,
                                onClick = { onSearch(item) },
                                leadingIcon = { Icon(Icons.Filled.History, contentDescription = null, tint = theme.textSecondary, modifier = Modifier.size(14.dp)) }
                            )
                        }
                    }
                }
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
            color = Color(0xFCFFFFFF),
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
                            "${GlobalThemeCatalog.THEMES.size} Prismatic Crystal Glass Themes",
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
    onPlayVideo: (VideoItem) -> Unit,
    onRemoveQueue: (VideoItem) -> Unit,
    onClearQueue: () -> Unit,
    onClearHistory: () -> Unit,
    onUpdatePrefs: ((MediaPrefs) -> MediaPrefs) -> Unit,
    onTogglePinnedTopic: (String) -> Unit,
    onUnblockChannel: (String) -> Unit,
    onSelectTheme: (GlobalAppTheme) -> Unit,
    onOpenThemeStudio: () -> Unit,
    onSwitchGoogleAccount: () -> Unit,
    onSignOut: () -> Unit,
    onShowToast: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val theme = LocalGlobalTheme.current
    val context = LocalContext.current
    val tabs = remember { listOf("Themes", "Prefs", "Queue", "History", "Algorithm", "Private DNS") }
    var selectedTab by remember { mutableStateOf("Themes") }
    var selectedThemeFamily by remember { mutableStateOf("All") }
    val filteredThemes = remember(selectedThemeFamily) {
        if (selectedThemeFamily == "All") GlobalThemeCatalog.THEMES
        else GlobalThemeCatalog.THEMES.filter { it.family == selectedThemeFamily }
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
            color = Color(0xFCFFFFFF),
            border = BorderStroke(1.2.dp, theme.glassBorder)
        ) {
            Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("You · Account & Themes", style = MaterialTheme.typography.titleLarge, color = theme.textPrimary)
                        Text(
                            text = "${state.savedQueue.size} Queue · ${state.watchHistory.size} History · ${state.subscriptions.size} Subs",
                            style = MaterialTheme.typography.bodySmall,
                            color = theme.textSecondary
                        )
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close hub", tint = theme.textPrimary)
                    }
                }

                // Signed-In Gmail Account Banner with Email Icon Badge
                state.authUser?.let { user ->
                    Spacer(Modifier.height(10.dp))
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = theme.glassActiveBg,
                        border = BorderStroke(1.2.dp, theme.glassActiveBorder)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(modifier = Modifier.size(48.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(CircleShape)
                                            .background(theme.accentPrimary.copy(alpha = 0.22f))
                                            .border(1.4.dp, Color.White, CircleShape),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (!user.photoUrl.isNullOrBlank()) {
                                            AsyncImage(
                                                model = user.photoUrl,
                                                contentDescription = user.displayName,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize()
                                            )
                                        } else {
                                            Text(
                                                text = (user.email.ifBlank { user.displayName }).take(1).uppercase(),
                                                style = MaterialTheme.typography.titleMedium,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = theme.accentPrimary
                                            )
                                        }
                                    }
                                    // Signed-in Email badge on avatar
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.BottomEnd)
                                            .size(20.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFFEA4335))
                                            .border(1.2.dp, Color.White, CircleShape),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Email,
                                            contentDescription = "Signed in email",
                                            tint = Color.White,
                                            modifier = Modifier.size(12.dp)
                                        )
                                    }
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = user.displayName,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = theme.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Email,
                                            contentDescription = null,
                                            tint = Color(0xFFEA4335),
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            text = user.email.ifBlank { "Google Account Signed In" },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = theme.textSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                Surface(
                                    shape = CircleShape,
                                    color = if (state.isCloudSynced) Color(0x2E10B981) else theme.glassBg
                                ) {
                                    Text(
                                        text = if (state.isCloudSynced) "Synced" else "Signed In",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (state.isCloudSynced) Color(0xFF10B981) else theme.accentPrimary,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                CrystalPill(
                                    label = stringResource(R.string.action_switch_account),
                                    selected = false,
                                    onClick = {
                                        onDismiss()
                                        onSwitchGoogleAccount()
                                    },
                                    modifier = Modifier.testTag("switch_google_account_btn")
                                )
                                CrystalPill(
                                    label = stringResource(R.string.action_sign_out),
                                    selected = false,
                                    onClick = {
                                        onDismiss()
                                        onSignOut()
                                    },
                                    modifier = Modifier.testTag("sign_out_btn")
                                )
                            }
                        }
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

                        "Prefs" -> {
                            item {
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
                                        Column {
                                            Text("Active Crystal Theme", style = MaterialTheme.typography.labelSmall, color = theme.accentPrimary)
                                            Text(state.activeTheme.name, style = MaterialTheme.typography.titleMedium, color = theme.textPrimary)
                                        }
                                        CrystalPill(
                                            label = "Change",
                                            selected = true,
                                            onClick = { selectedTab = "Themes" }
                                        )
                                    }
                                }
                            }
                            item {
                                PrefToggleRow(
                                    title = "SponsorBlock Auto-Skip",
                                    subtitle = "Automatically skip sponsors, intros & self-promos",
                                    checked = state.mediaPrefs.sponsorBlock,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(sponsorBlock = checked) } }
                                )
                            }
                            item {
                                PrefToggleRow(
                                    title = "Autoplay Up Next",
                                    subtitle = "Continue to related videos when playback ends",
                                    checked = state.mediaPrefs.autoplayNext,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(autoplayNext = checked) } }
                                )
                            }
                            item {
                                PrefToggleRow(
                                    title = "Background Audio",
                                    subtitle = "Keep audio running when minimizing or switching tabs",
                                    checked = state.mediaPrefs.backgroundAudio,
                                    onCheckedChange = { checked -> onUpdatePrefs { it.copy(backgroundAudio = checked) } }
                                )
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
                                Text("Pin Topics for Your For You Feed", style = MaterialTheme.typography.titleSmall, color = theme.textPrimary)
                            }
                            items(MediaCatalog.QUICK_INTEREST_TOPICS, key = { it }) { topic ->
                                val pinned = topic in state.pinnedTopics
                                Surface(
                                    onClick = { onTogglePinnedTopic(topic) },
                                    shape = RoundedCornerShape(14.dp),
                                    color = if (pinned) theme.glassActiveBg else theme.glassBg,
                                    border = BorderStroke(1.dp, if (pinned) theme.glassActiveBorder else theme.glassBorder)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 11.dp),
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
                                Text(
                                    text = "Configure Android Private DNS (Settings → Network → Private DNS) for zero-battery system-wide ad & tracker filtering.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = theme.textSecondary
                                )
                            }
                            item {
                                GlossyCrystalActionButton(
                                    onClick = {
                                        runCatching {
                                            context.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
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
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = theme.glassBg,
                                    border = BorderStroke(1.dp, theme.glassBorder)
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
                                                    onShowToast("Copied ${dns.hostname}")
                                                },
                                                modifier = Modifier.size(40.dp)
                                            ) {
                                                Icon(Icons.Filled.ContentCopy, contentDescription = "Copy DNS hostname", tint = theme.accentPrimary)
                                            }
                                        }
                                        Text(dns.hostname, style = MaterialTheme.typography.labelMedium, color = theme.accentPrimary)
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
        border = BorderStroke(1.dp, theme.glassBorder)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            AsyncImage(
                model = video.thumbnail,
                contentDescription = video.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(width = 72.dp, height = 46.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFFF1F5F9))
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(video.title, style = MaterialTheme.typography.labelLarge, color = theme.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(video.channel, style = MaterialTheme.typography.bodySmall, color = theme.textSecondary, maxLines = 1)
            }
            if (onRemove != null) {
                IconButton(onClick = onRemove, modifier = Modifier.size(40.dp)) {
                    Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove item", tint = theme.textSecondary)
                }
            }
        }
    }
}
