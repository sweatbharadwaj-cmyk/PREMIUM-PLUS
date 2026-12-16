package com.example

import android.Manifest
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MusicNote
import androidx.compose.material.icons.outlined.Radio
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.auth.GoogleAuthHelper
import com.example.data.CloudSyncRepository
import com.example.player.ActivePlaybackMode
import com.example.ui.components.CrystalBackdrop
import com.example.ui.components.FloatingMiniPlayer
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.ThemeStudioDialog
import com.example.ui.components.YouSettingsSheet
import com.example.ui.components.crystalCardBorderBrush
import com.example.ui.components.crystalGlassSheenBrush
import com.example.ui.components.glossyCrystalPolishOverlay
import com.example.ui.components.glossyFrostedPillBrush
import com.example.ui.components.glossyJewelBaseBrush
import com.example.ui.screens.HomeFeedScreen
import com.example.ui.screens.RadioHubScreen
import com.example.ui.screens.VideoWatchScreen
import com.example.ui.screens.YtMusicScreen
import com.example.ui.theme.BananaPlayTheme
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.MainViewModel
import com.example.viewmodel.MainViewModelFactory
import com.example.viewmodel.RootTab

class MainActivity : ComponentActivity() {
    private var isInPipModeState by mutableStateOf(false)
    private var isVideoActiveForPip: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val cloudRepo = CloudSyncRepository(applicationContext)
        setContent {
            BananaPlayDirectGuestApp(
                cloudRepo = cloudRepo,
                isInPipMode = isInPipModeState,
                onVideoActiveForPipChanged = { isVideoActiveForPip = it }
            )
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isVideoActiveForPip) {
            runCatching {
                val params = PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .build()
                enterPictureInPictureMode(params)
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        isInPipModeState = isInPictureInPictureMode
    }
}

@Composable
private fun BananaPlayDirectGuestApp(
    cloudRepo: CloudSyncRepository,
    isInPipMode: Boolean,
    onVideoActiveForPipChanged: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val guestUser = remember { GoogleAuthHelper.createGuestProfile() }
    val app = context.applicationContext as android.app.Application
    val viewModel: MainViewModel = viewModel(
        key = guestUser.uid,
        factory = MainViewModelFactory(
            application = app,
            authUser = guestUser,
            cloudRepo = cloudRepo
        )
    )
    BananaPlayAuthenticatedApp(
        viewModel = viewModel,
        isInPipMode = isInPipMode,
        onVideoActiveForPipChanged = onVideoActiveForPipChanged
    )
}

@Composable
private fun BananaPlayAuthenticatedApp(
    viewModel: MainViewModel,
    isInPipMode: Boolean,
    onVideoActiveForPipChanged: (Boolean) -> Unit
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val audioBars by viewModel.visualizerBars.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* Media3 posts notification automatically when granted */ }
    var askedNotificationPermission by remember { mutableStateOf(false) }

    val showFullVideoPlayer = state.activeVideo != null && !state.isPlayerMinimized

    LaunchedEffect(showFullVideoPlayer, playback.isPlaying) {
        onVideoActiveForPipChanged(showFullVideoPlayer && playback.isPlaying)
    }

    LaunchedEffect(playback.isPlaying, state.mediaPrefs.backgroundAudio) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            playback.isPlaying &&
            state.mediaPrefs.backgroundAudio &&
            !askedNotificationPermission
        ) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                askedNotificationPermission = true
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    DisposableEffect(lifecycleOwner, state.mediaPrefs.backgroundAudio, isInPipMode) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP && !state.mediaPrefs.backgroundAudio && !isInPipMode) {
                viewModel.pauseForBackgroundIfDisabled()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    BananaPlayTheme(globalTheme = state.activeTheme) {
        val theme = LocalGlobalTheme.current
        val hasMiniPlayer = (state.activeVideo != null && state.isPlayerMinimized) ||
            state.activeMusicTrack != null ||
            state.activeRadioStation != null

        CrystalBackdrop(theme = theme) {
            Box(modifier = Modifier.fillMaxSize()) {
                Scaffold(
                    containerColor = Color.Transparent,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    bottomBar = {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .navigationBarsPadding()
                        ) {
                            if (hasMiniPlayer) {
                                FloatingMiniPlayer(
                                    state = state,
                                    playback = playback,
                                    onExpand = {
                                        when {
                                            state.activeVideo != null && state.isPlayerMinimized -> viewModel.expandPlayer()
                                            state.activeMusicTrack != null -> viewModel.selectTab(RootTab.MUSIC)
                                            state.activeRadioStation != null -> viewModel.selectTab(RootTab.RADIO)
                                        }
                                    },
                                    onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                    onNext = {
                                        when (playback.mode) {
                                            ActivePlaybackMode.VIDEO -> viewModel.playNextRelatedVideo()
                                            ActivePlaybackMode.MUSIC -> viewModel.nextMusicTrack()
                                            ActivePlaybackMode.RADIO -> viewModel.nextRadioStation()
                                            else -> Unit
                                        }
                                    },
                                    onClose = { viewModel.closePlayer() }
                                )
                            }

                            FloatingCrystalBottomDock(
                                selectedTab = state.selectedTab,
                                isMenuOpen = state.showYouHub,
                                onSelectTab = { viewModel.selectTab(it) },
                                onOpenMenu = { viewModel.setShowYouHub(!state.showYouHub) }
                            )
                        }
                    }
                ) { innerPadding ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(bottom = innerPadding.calculateBottomPadding())
                    ) {
                        when (state.selectedTab) {
                            RootTab.HOME -> {
                                HomeFeedScreen(
                                    state = state,
                                    onRefresh = { viewModel.loadHomeCategory(state.selectedCategory, isRefresh = true) },
                                    onClearSearch = { viewModel.clearHomeSearch() },
                                    onLoadMore = { viewModel.loadMoreHomeVideos() },
                                    onPlayVideo = { viewModel.openVideo(it) },
                                    onToggleQueue = { viewModel.toggleQueueItem(it) }
                                )
                            }

                            RootTab.MUSIC -> {
                                YtMusicScreen(
                                    state = state,
                                    playback = playback,
                                    audioBars = audioBars,
                                    onPlayTrack = { viewModel.playMusicTrack(it) },
                                    onWatchVideo = { viewModel.openVideo(it) },
                                    onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                    onNextTrack = { viewModel.nextMusicTrack() },
                                    onPrevTrack = { viewModel.prevMusicTrack() },
                                    onSeekTo = { viewModel.seekUnifiedTo(it) },
                                    onToggleShuffle = { viewModel.toggleMusicShuffle() },
                                    onToggleRepeat = { viewModel.toggleMusicRepeat() },
                                    onSelectAcousticPreset = { viewModel.selectAcousticPreset(it) },
                                    onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) },
                                    onRetry = {
                                        viewModel.loadMusicFeed(state.selectedMusicPlatform, state.selectedMusicMood)
                                    }
                                )
                            }

                            RootTab.RADIO -> {
                                val orderedStations = remember(state.radioStations, state.favoriteRadioIds) {
                                    viewModel.orderedRadioStations()
                                }
                                RadioHubScreen(
                                    state = state,
                                    orderedStations = orderedStations,
                                    playback = playback,
                                    audioBars = audioBars,
                                    onPlayStation = { viewModel.playRadioStation(it) },
                                    onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                    onNextStation = { viewModel.nextRadioStation() },
                                    onPrevStation = { viewModel.prevRadioStation() },
                                    onToggleFavorite = { viewModel.toggleFavoriteRadio(it) },
                                    onSelectAcousticPreset = { viewModel.selectAcousticPreset(it) },
                                    onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) },
                                    onRetry = {
                                        viewModel.loadRadioStations(state.selectedRadioCategory, state.radioSearchQuery)
                                    }
                                )
                            }
                        }
                    }
                }

                // 100% Native Full-Screen ExoPlayer Cinema Overlay
                AnimatedVisibility(
                    visible = showFullVideoPlayer,
                    enter = fadeIn(),
                    exit = fadeOut()
                ) {
                    state.activeVideo?.let { video ->
                        VideoWatchScreen(
                            video = video,
                            state = state,
                            playback = playback,
                            exoPlayer = viewModel.mediaController.exoPlayer,
                            isInPipMode = isInPipMode,
                            onMinimize = { viewModel.minimizePlayer() },
                            onClose = { viewModel.closePlayer() },
                            onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                            onSeekTo = { viewModel.seekUnifiedTo(it) },
                            onSeekRelative = { viewModel.seekUnifiedRelative(it) },
                            onBoostSpeed = { viewModel.setBoostSpeed(it) },
                            onSelectQuality = { viewModel.selectStreamQuality(it) },
                            onPlayNext = { viewModel.playNextRelatedVideo() },
                            onRetry = { viewModel.retryActiveStream() },
                            onSelectVideo = { viewModel.openVideo(it) },
                            onSwitchToAudio = { viewModel.switchToAudioMode(it) },
                            onToggleQueue = { viewModel.toggleQueueItem(it) },
                            onBlockChannel = { viewModel.blockChannel(it) },
                            onChangeSpeed = { spd -> viewModel.updateMediaPrefs { it.copy(playbackSpeed = spd) } },
                            onChangeAspect = { asp -> viewModel.updateMediaPrefs { it.copy(aspectMode = asp) } },
                            onChangeBrightness = { br -> viewModel.updateMediaPrefs { it.copy(brightness = br) } },
                            onChangeVolume = { vol -> viewModel.updateMediaPrefs { it.copy(volume = vol) } },
                            onToggleSponsorBlock = { viewModel.updateMediaPrefs { it.copy(sponsorBlock = !it.sponsorBlock) } },
                            onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) },
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                }

                // Modals & Sheets
                if (state.showThemeStudio) {
                    ThemeStudioDialog(
                        activeTheme = state.activeTheme,
                        onSelectTheme = { viewModel.selectTheme(it) },
                        onDismiss = { viewModel.setShowThemeStudio(false) }
                    )
                }

                if (state.showYouHub) {
                    YouSettingsSheet(
                        state = state,
                        onSearchQueryDraft = { viewModel.updateSearchSuggestions(it) },
                        onSearchVideos = { viewModel.searchHome(it) },
                        onSelectHomeCategory = {
                            viewModel.selectTab(RootTab.HOME)
                            viewModel.loadHomeCategory(it)
                        },
                        onSelectLiveTopic = {
                            viewModel.selectTab(RootTab.HOME)
                            viewModel.selectLiveSubtopic(it)
                        },
                        onSelectMusicPlatform = {
                            viewModel.selectTab(RootTab.MUSIC)
                            viewModel.selectMusicPlatform(it)
                        },
                        onSelectMusicMood = {
                            viewModel.selectTab(RootTab.MUSIC)
                            viewModel.selectMusicMood(it)
                        },
                        onSearchMusic = {
                            viewModel.selectTab(RootTab.MUSIC)
                            viewModel.searchMusic(it)
                        },
                        onSelectRadioCategory = {
                            viewModel.selectTab(RootTab.RADIO)
                            viewModel.loadRadioStations(it, "")
                        },
                        onSearchRadio = {
                            viewModel.selectTab(RootTab.RADIO)
                            viewModel.loadRadioStations(state.selectedRadioCategory, it)
                        },
                        onPlayVideo = { viewModel.openVideo(it) },
                        onRemoveQueue = { viewModel.toggleQueueItem(it) },
                        onClearQueue = { viewModel.clearQueue() },
                        onClearHistory = { viewModel.clearWatchHistory() },
                        onRefreshPersonalizedFeed = {
                            viewModel.selectTab(RootTab.HOME)
                            viewModel.loadHomeCategory("For You", isRefresh = true)
                        },
                        onUpdatePrefs = { viewModel.updateMediaPrefs(it) },
                        onSelectAcousticPreset = { viewModel.selectAcousticPreset(it) },
                        onTogglePinnedTopic = { viewModel.togglePinnedTopic(it) },
                        onResetAlgorithm = { viewModel.resetAlgorithmSignals() },
                        onClearRecentSearches = { viewModel.clearRecentSearches() },
                        onUnblockChannel = { viewModel.unblockChannel(it) },
                        onSelectTheme = { viewModel.selectTheme(it) },
                        onOpenThemeStudio = { viewModel.setShowThemeStudio(true) },
                        onShowToast = { viewModel.showToast(it) },
                        onDismiss = { viewModel.setShowYouHub(false) }
                    )
                }

                // Floating Crystal Toast Banner
                AnimatedVisibility(
                    visible = state.toastMessage != null,
                    enter = fadeIn(),
                    exit = fadeOut(),
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 54.dp, start = 20.dp, end = 20.dp)
                ) {
                    Surface(
                        shape = CircleShape,
                        color = theme.sheetContainerColor,
                        border = BorderStroke(1.4.dp, RainbowCrystalRimBrush),
                        shadowElevation = 8.dp
                    ) {
                        Text(
                            text = state.toastMessage.orEmpty(),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = theme.textPrimary,
                            modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp)
                        )
                    }
                }
            }
        }
    }
}

private val CrystalFourDotFilledIcon: ImageVector by lazy { buildCrystalFourDotIcon(filled = true) }
private val CrystalFourDotOutlinedIcon: ImageVector by lazy { buildCrystalFourDotIcon(filled = false) }

private fun buildCrystalFourDotIcon(filled: Boolean): ImageVector {
    return ImageVector.Builder(
        name = if (filled) "CrystalFourDotFilled" else "CrystalFourDotOutlined",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f
    ).apply {
        val centers = listOf(7f to 7f, 17f to 7f, 7f to 17f, 17f to 17f)
        val radius = if (filled) 3.15f else 2.75f
        centers.forEach { (cx, cy) ->
            path(
                fill = if (filled) SolidColor(Color.Black) else null,
                stroke = if (filled) null else SolidColor(Color.Black),
                strokeLineWidth = if (filled) 0f else 1.85f
            ) {
                moveTo(cx, cy - radius)
                arcTo(radius, radius, 0f, isMoreThanHalf = true, isPositiveArc = false, cx, cy + radius)
                arcTo(radius, radius, 0f, isMoreThanHalf = true, isPositiveArc = false, cx, cy - radius)
                close()
            }
        }
    }.build()
}

/**
 * Floating crystal bottom dock where EVERY button (Home, Music, Radio, Menu)
 * is a 360-degree perfectly circular (1:1) glossy polished jewel orb.
 */
@Composable
private fun FloatingCrystalBottomDock(
    selectedTab: RootTab,
    isMenuOpen: Boolean,
    onSelectTab: (RootTab) -> Unit,
    onOpenMenu: () -> Unit
) {
    val theme = LocalGlobalTheme.current
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (theme.isDark) 10.dp else 8.dp,
        border = BorderStroke(1.4.dp, crystalCardBorderBrush(theme))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(crystalGlassSheenBrush(theme))
                .padding(horizontal = 10.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_home),
                selected = selectedTab == RootTab.HOME && !isMenuOpen,
                filledIcon = Icons.Filled.Home,
                outlinedIcon = Icons.Outlined.Home,
                onClick = { onSelectTab(RootTab.HOME) },
                modifier = Modifier.testTag("nav_home")
            )
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_music),
                selected = selectedTab == RootTab.MUSIC && !isMenuOpen,
                filledIcon = Icons.Filled.MusicNote,
                outlinedIcon = Icons.Outlined.MusicNote,
                onClick = { onSelectTab(RootTab.MUSIC) },
                modifier = Modifier.testTag("nav_music")
            )
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_radio),
                selected = selectedTab == RootTab.RADIO && !isMenuOpen,
                filledIcon = Icons.Filled.Radio,
                outlinedIcon = Icons.Outlined.Radio,
                onClick = { onSelectTab(RootTab.RADIO) },
                modifier = Modifier.testTag("nav_radio")
            )
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_menu),
                selected = isMenuOpen,
                filledIcon = CrystalFourDotFilledIcon,
                outlinedIcon = CrystalFourDotOutlinedIcon,
                onClick = onOpenMenu,
                modifier = Modifier.testTag("nav_menu")
            )
        }
    }
}

@Composable
private fun CrystalRoundDockItem(
    label: String,
    selected: Boolean,
    filledIcon: ImageVector,
    outlinedIcon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val bgBrush = if (selected) {
        glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary)
    } else {
        glossyFrostedPillBrush(theme.accentPrimary, theme.accentSecondary, isDark = theme.isDark)
    }
    val borderBrush = if (selected) {
        Brush.verticalGradient(listOf(Color.White, Color(0xF0FFFFFF), Color.White))
    } else if (theme.isDark) {
        Brush.verticalGradient(
            listOf(
                Color.White.copy(alpha = 0.38f),
                theme.accentPrimary.copy(alpha = 0.42f),
                Color.White.copy(alpha = 0.22f)
            )
        )
    } else {
        Brush.verticalGradient(
            listOf(
                Color.White,
                theme.accentPrimary.copy(alpha = 0.32f),
                Color.White
            )
        )
    }

    Surface(
        onClick = onClick,
        modifier = modifier.size(60.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (selected) 8.dp else 4.dp,
        border = BorderStroke(1.5.dp, borderBrush)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(bgBrush)
                .glossyCrystalPolishOverlay(
                    isSelected = selected,
                    isCircle = true,
                    isDark = theme.isDark
                ),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(1.dp)
            ) {
                Icon(
                    imageVector = if (selected) filledIcon else outlinedIcon,
                    contentDescription = label,
                    tint = if (selected) Color.White else theme.textPrimary,
                    modifier = Modifier.size(21.dp)
                )
                Text(
                    text = label,
                    fontSize = 9.5.sp,
                    lineHeight = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (selected) Color.White else theme.textPrimary,
                    maxLines = 1
                )
            }
        }
    }
}
