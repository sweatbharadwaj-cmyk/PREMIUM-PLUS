package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Subscriptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.model.MediaCatalog
import com.example.model.VideoItem
import com.example.ui.components.BrandLogoHeader
import com.example.ui.components.CrystalIconButton
import com.example.ui.components.CrystalPill
import com.example.ui.components.VideoFeedCard
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeFeedScreen(
    state: BananaPlayUiState,
    onSelectCategory: (String) -> Unit,
    onSelectLiveTopic: (String) -> Unit,
    onRefresh: () -> Unit,
    onClearSearch: () -> Unit,
    onLoadMore: () -> Unit,
    onPlayVideo: (VideoItem) -> Unit,
    onToggleQueue: (VideoItem) -> Unit,
    onOpenSearch: () -> Unit,
    onOpenThemeStudio: () -> Unit,
    onOpenYouHub: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val listState = rememberLazyListState()
    val queueIds = remember(state.savedQueue) { state.savedQueue.map { it.id }.toSet() }

    val shouldLoadMore by remember {
        derivedStateOf {
            val total = listState.layoutInfo.totalItemsCount
            val lastVisible = listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
            total > 0 && lastVisible >= total - 6
        }
    }

    LaunchedEffect(shouldLoadMore, state.homeVideos.size) {
        if (shouldLoadMore) onLoadMore()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding()
    ) {
        // Top Crystal Glass Action Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            BrandLogoHeader()

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CrystalIconButton(
                    onClick = onOpenSearch,
                    modifier = Modifier.testTag("home_search_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Search,
                        contentDescription = stringResource(R.string.action_search),
                        tint = theme.textPrimary
                    )
                }

                CrystalIconButton(
                    onClick = onOpenThemeStudio,
                    modifier = Modifier.testTag("home_theme_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Palette,
                        contentDescription = stringResource(R.string.action_themes),
                        tint = theme.accentPrimary
                    )
                }

                CrystalIconButton(
                    onClick = onOpenYouHub,
                    highlighted = true,
                    modifier = Modifier.testTag("home_you_button")
                ) {
                    val photoUrl = state.authUser?.photoUrl
                    if (!photoUrl.isNullOrBlank()) {
                        coil.compose.AsyncImage(
                            model = photoUrl,
                            contentDescription = state.authUser.displayName,
                            contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Filled.Person,
                            contentDescription = stringResource(R.string.tab_you),
                            tint = theme.textPrimary
                        )
                    }
                }
            }
        }

        // Active Search Banner
        if (state.homeSearchQuery.isNotBlank()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                shape = RoundedCornerShape(16.dp),
                color = theme.glassActiveBg,
                border = BorderStroke(1.dp, theme.glassActiveBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 14.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Results for \"${state.homeSearchQuery}\"",
                        style = MaterialTheme.typography.labelLarge,
                        color = theme.textPrimary,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = onClearSearch,
                        modifier = Modifier.testTag("clear_search_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = stringResource(R.string.action_clear),
                            tint = theme.textPrimary
                        )
                    }
                }
            }
        }

        // Category Pill Strip
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(MediaCatalog.VIDEO_CATEGORIES, key = { it }) { cat ->
                CrystalPill(
                    label = MediaCatalog.shortCategoryLabel(cat),
                    selected = state.selectedCategory == cat && state.homeSearchQuery.isBlank(),
                    onClick = { onSelectCategory(cat) },
                    modifier = Modifier.testTag("category_pill_${cat.lowercase().replace(" ", "_")}")
                )
            }
        }

        // Live Subtopics Strip when Live category is selected
        if (state.selectedCategory == "Live" && state.homeSearchQuery.isBlank()) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(MediaCatalog.LIVE_SUBTOPICS, key = { it }) { topic ->
                    CrystalPill(
                        label = topic,
                        selected = state.selectedLiveTopic == topic,
                        onClick = { onSelectLiveTopic(topic) }
                    )
                }
            }
        }

        // Video Feed Body with Pull-to-Refresh
        PullToRefreshBox(
            isRefreshing = state.isHomeRefreshing,
            onRefresh = onRefresh,
            modifier = Modifier
                .fillMaxSize()
                .weight(1f)
        ) {
            when {
                state.isHomeLoading && state.homeVideos.isEmpty() -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            CircularProgressIndicator(color = theme.accentPrimary)
                            Text(
                                text = "Loading Crystal Cinema feed…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = theme.textSecondary
                            )
                        }
                    }
                }

                state.homeVideos.isEmpty() -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                imageVector = if (state.selectedCategory == "Subscriptions") Icons.Filled.Subscriptions else Icons.Filled.Refresh,
                                contentDescription = null,
                                tint = theme.accentPrimary,
                                modifier = Modifier.size(48.dp)
                            )
                            Text(
                                text = if (state.selectedCategory == "Subscriptions") {
                                    stringResource(R.string.empty_subscriptions_title)
                                } else {
                                    stringResource(R.string.empty_feed_title)
                                },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = theme.textPrimary
                            )
                            Text(
                                text = if (state.selectedCategory == "Subscriptions") {
                                    stringResource(R.string.empty_subscriptions_hint)
                                } else {
                                    stringResource(R.string.empty_feed_hint)
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = theme.textSecondary
                            )
                            if (state.selectedCategory != "Subscriptions") {
                                Button(onClick = onRefresh, modifier = Modifier.testTag("retry_feed_button")) {
                                    Text(stringResource(R.string.player_retry))
                                }
                            }
                        }
                    }
                }

                else -> {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 104.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        items(
                            items = state.homeVideos,
                            key = { it.id },
                            contentType = { "video_card" }
                        ) { video ->
                            VideoFeedCard(
                                video = video,
                                progress = state.watchProgress[video.id],
                                inQueue = video.id in queueIds,
                                onPlay = { onPlayVideo(video) },
                                onToggleQueue = { onToggleQueue(video) },
                                modifier = Modifier.widthIn(max = 640.dp)
                            )
                        }

                        if (state.isHomeAppending) {
                            item(key = "append_loader") {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(16.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(28.dp),
                                        color = theme.accentPrimary
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
