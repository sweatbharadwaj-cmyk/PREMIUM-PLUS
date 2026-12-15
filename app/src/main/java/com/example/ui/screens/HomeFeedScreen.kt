package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Subscriptions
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.R
import com.example.model.MediaCatalog
import com.example.model.VideoItem
import com.example.ui.components.BrandLogoHeader
import com.example.ui.components.CrystalIconButton
import com.example.ui.components.CrystalPill
import com.example.ui.components.GlossyCrystalActionButton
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
        // Top Crystal Glass Action Header (Theme moved inside You Hub; Search is glossy polished pill)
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
                CrystalPill(
                    label = stringResource(R.string.action_search),
                    selected = false,
                    onClick = onOpenSearch,
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Filled.Search,
                            contentDescription = stringResource(R.string.action_search),
                            tint = theme.accentPrimary,
                            modifier = Modifier.size(18.dp)
                        )
                    },
                    modifier = Modifier.testTag("home_search_button")
                )

                CrystalIconButton(
                    onClick = onOpenYouHub,
                    size = 46.dp,
                    highlighted = state.showYouHub,
                    modifier = Modifier.testTag("home_you_button")
                ) {
                    val user = state.authUser
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        val photoUrl = user?.photoUrl
                        if (!photoUrl.isNullOrBlank()) {
                            AsyncImage(
                                model = photoUrl,
                                contentDescription = user.email.ifBlank { user.displayName },
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(3.dp)
                                    .clip(CircleShape)
                            )
                        } else if (user != null) {
                            Text(
                                text = (user.email.ifBlank { user.displayName }).take(1).uppercase(),
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (state.showYouHub) Color.White else theme.accentPrimary
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Filled.Person,
                                contentDescription = stringResource(R.string.tab_you),
                                tint = if (state.showYouHub) Color.White else theme.textPrimary
                            )
                        }
                        if (user != null) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(2.dp)
                                    .size(16.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFFEA4335))
                                    .border(1.dp, Color.White, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Email,
                                    contentDescription = user.email,
                                    tint = Color.White,
                                    modifier = Modifier.size(10.dp)
                                )
                            }
                        }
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

        // Glossy Polished Category Pill Strip (For You, Subscriptions, Motivation, etc.)
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(MediaCatalog.VIDEO_CATEGORIES, key = { it }) { cat ->
                CrystalPill(
                    label = MediaCatalog.shortCategoryLabel(cat),
                    selected = state.selectedCategory == cat && state.homeSearchQuery.isBlank(),
                    showDiamondsWhenSelected = true,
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
                        showDiamondsWhenSelected = true,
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
                                GlossyCrystalActionButton(
                                    onClick = onRefresh,
                                    modifier = Modifier.testTag("retry_feed_button")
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
