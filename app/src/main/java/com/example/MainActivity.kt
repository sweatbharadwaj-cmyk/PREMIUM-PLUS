package com.example

import android.app.PictureInPictureParams
import android.os.Build
import android.os.Bundle
import android.util.Rational
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MusicNote
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Radio
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.auth.GoogleAuthHelper
import com.example.auth.findActivity
import com.example.auth.toAuthUserInfo
import com.example.data.CloudSyncRepository
import com.example.player.ActivePlaybackMode
import com.example.ui.components.CrystalBackdrop
import com.example.ui.components.CrystalGlassActiveSheenBrush
import com.example.ui.components.CrystalGlassSheenBrush
import com.example.ui.components.FloatingMiniPlayer
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.SearchOverlayDialog
import com.example.ui.components.ThemeStudioDialog
import com.example.ui.components.YouSettingsSheet
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.HomeFeedScreen
import com.example.ui.screens.RadioHubScreen
import com.example.ui.screens.VideoWatchScreen
import com.example.ui.screens.YtMusicScreen
import com.example.ui.theme.BananaPlayTheme
import com.example.ui.theme.GlobalThemeCatalog
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.MainViewModel
import com.example.viewmodel.MainViewModelFactory
import com.example.viewmodel.RootTab
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    @Volatile
    private var isVideoActiveForPip: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val cloudRepo = CloudSyncRepository(applicationContext)
        setContent {
            BananaPlayAuthGate(
                cloudRepo = cloudRepo,
                onPipEligibilityChanged = { eligible -> isVideoActiveForPip = eligible }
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
}

@Composable
private fun BananaPlayAuthGate(
    cloudRepo: CloudSyncRepository,
    onPipEligibilityChanged: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var currentUser by remember { mutableStateOf<FirebaseUser?>(Firebase.auth.currentUser) }
    var isSigningIn by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }
    var attemptedSilentSignIn by remember { mutableStateOf(false) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose {
            Firebase.auth.removeAuthStateListener(listener)
        }
    }

    LaunchedEffect(Unit) {
        if (currentUser == null && !attemptedSilentSignIn) {
            attemptedSilentSignIn = true
            val activity = context.findActivity()
            if (activity != null) {
                isSigningIn = true
                GoogleAuthHelper.attemptAutoSignIn(activity)
                isSigningIn = false
            }
        }
    }

    val user = currentUser
    if (user == null) {
        LaunchedEffect(Unit) { onPipEligibilityChanged(false) }
        val defaultTheme = remember { GlobalThemeCatalog.defaultTheme() }
        BananaPlayTheme(globalTheme = defaultTheme) {
            AuthScreen(
                theme = defaultTheme,
                isSigningIn = isSigningIn,
                errorMessage = authError,
                onGoogleSignInClick = {
                    val activity = context.findActivity() ?: return@AuthScreen
                    scope.launch {
                        isSigningIn = true
                        authError = null
                        val result = GoogleAuthHelper.signInWithGoogle(activity)
                        result.onFailure { err ->
                            authError = err.message ?: "Google Sign-In failed. Please try again."
                        }
                        isSigningIn = false
                    }
                }
            )
        }
    } else {
        key(user.uid) {
            val app = context.applicationContext as android.app.Application
            val viewModel: MainViewModel = viewModel(
                key = user.uid,
                factory = MainViewModelFactory(
                    application = app,
                    authUser = user.toAuthUserInfo(),
                    cloudRepo = cloudRepo
                )
            )
            BananaPlayAuthenticatedApp(
                viewModel = viewModel,
                onPipEligibilityChanged = onPipEligibilityChanged,
                onSwitchGoogleAccount = {
                    val activity = context.findActivity() ?: return@BananaPlayAuthenticatedApp
                    scope.launch {
                        viewModel.prepareForSignOut()
                        GoogleAuthHelper.signOut(context)
                        val res = GoogleAuthHelper.signInWithGoogle(activity)
                        res.onFailure { err ->
                            authError = err.message
                        }
                    }
                },
                onSignOut = {
                    scope.launch {
                        viewModel.prepareForSignOut()
                        GoogleAuthHelper.signOut(context)
                    }
                }
            )
        }
    }
}

@Composable
private fun BananaPlayAuthenticatedApp(
    viewModel: MainViewModel,
    onPipEligibilityChanged: (Boolean) -> Unit,
    onSwitchGoogleAccount: () -> Unit,
    onSignOut: () -> Unit
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()

    LaunchedEffect(state.activeVideo, state.isPlayerMinimized, playback.isPlaying) {
        onPipEligibilityChanged(
            state.activeVideo != null && !state.isPlayerMinimized && playback.isPlaying
        )
    }

    BananaPlayTheme(globalTheme = state.activeTheme) {
        val theme = LocalGlobalTheme.current
        val showFullVideoPlayer = state.activeVideo != null && !state.isPlayerMinimized
        val hasMiniPlayer = (state.activeVideo != null && state.isPlayerMinimized) ||
            state.activeMusicTrack != null ||
            state.activeRadioStation != null

        CrystalBackdrop(theme = theme) {
            Box(modifier = Modifier.fillMaxSize()) {
                Scaffold(
                    containerColor = Color.Transparent,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    bottomBar = {
                        if (!showFullVideoPlayer) {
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
                                                state.activeVideo != null -> viewModel.expandPlayer()
                                                state.activeMusicTrack != null -> viewModel.selectTab(RootTab.MUSIC)
                                                state.activeRadioStation != null -> viewModel.selectTab(RootTab.RADIO)
                                            }
                                        },
                                        onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                        onNext = {
                                            when (playback.mode) {
                                                ActivePlaybackMode.MUSIC -> viewModel.nextMusicTrack()
                                                ActivePlaybackMode.RADIO -> viewModel.nextRadioStation()
                                                ActivePlaybackMode.VIDEO -> viewModel.playNextRelatedVideo()
                                                else -> Unit
                                            }
                                        },
                                        onClose = { viewModel.closePlayer() }
                                    )
                                }

                                FloatingCrystalBottomDock(
                                    selectedTab = state.selectedTab,
                                    isYouOpen = state.showYouHub,
                                    onSelectTab = { viewModel.selectTab(it) },
                                    onOpenYou = { viewModel.setShowYouHub(true) }
                                )
                            }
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
                                    onSelectCategory = { viewModel.loadHomeCategory(it) },
                                    onSelectLiveTopic = { viewModel.selectLiveSubtopic(it) },
                                    onRefresh = { viewModel.loadHomeCategory(state.selectedCategory, isRefresh = true) },
                                    onClearSearch = { viewModel.clearHomeSearch() },
                                    onLoadMore = { viewModel.loadMoreHomeVideos() },
                                    onPlayVideo = { viewModel.openVideo(it) },
                                    onToggleQueue = { viewModel.toggleQueueItem(it) },
                                    onOpenSearch = { viewModel.setShowSearchSheet(true) },
                                    onOpenThemeStudio = { viewModel.setShowThemeStudio(true) },
                                    onOpenYouHub = { viewModel.setShowYouHub(true) }
                                )
                            }

                            RootTab.MUSIC -> {
                                YtMusicScreen(
                                    state = state,
                                    playback = playback,
                                    onSelectPlatform = { viewModel.selectMusicPlatform(it) },
                                    onSelectMood = { viewModel.selectMusicMood(it) },
                                    onSearch = { viewModel.searchMusic(it) },
                                    onPlayTrack = { viewModel.playMusicTrack(it) },
                                    onWatchVideo = { viewModel.openVideo(it, audioOnly = false) },
                                    onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                    onNextTrack = { viewModel.nextMusicTrack() },
                                    onPrevTrack = { viewModel.prevMusicTrack() },
                                    onSeekTo = { viewModel.seekUnifiedTo(it) },
                                    onToggleShuffle = { viewModel.toggleMusicShuffle() },
                                    onToggleRepeat = { viewModel.toggleMusicRepeat() },
                                    onSelectAcousticPreset = { viewModel.selectAcousticPreset(it) },
                                    onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) },
                                    onOpenThemeStudio = { viewModel.setShowThemeStudio(true) },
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
                                    onSelectCategory = { viewModel.loadRadioStations(it, "") },
                                    onSearch = { viewModel.loadRadioStations(state.selectedRadioCategory, it) },
                                    onPlayStation = { viewModel.playRadioStation(it) },
                                    onTogglePlay = { viewModel.toggleUnifiedPlayPause() },
                                    onNextStation = { viewModel.nextRadioStation() },
                                    onPrevStation = { viewModel.prevRadioStation() },
                                    onToggleFavorite = { viewModel.toggleFavoriteRadio(it) },
                                    onSelectAcousticPreset = { viewModel.selectAcousticPreset(it) },
                                    onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) },
                                    onOpenThemeStudio = { viewModel.setShowThemeStudio(true) },
                                    onRetry = {
                                        viewModel.loadRadioStations(state.selectedRadioCategory, state.radioSearchQuery)
                                    }
                                )
                            }
                        }
                    }
                }

                // Full-screen Native MX / Banana Cinema Player Overlay
                AnimatedVisibility(
                    visible = showFullVideoPlayer,
                    enter = slideInVertically(initialOffsetY = { it / 2 }) + fadeIn(),
                    exit = slideOutVertically(targetOffsetY = { it / 2 }) + fadeOut()
                ) {
                    val activeVideo = state.activeVideo
                    if (activeVideo != null) {
                        VideoWatchScreen(
                            video = activeVideo,
                            state = state,
                            playback = playback,
                            exoPlayer = viewModel.mediaController.exoPlayer,
                            isSubscribed = viewModel.isChannelSubscribed(activeVideo.channel),
                            inQueue = state.savedQueue.any { it.id == activeVideo.id },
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
                            onToggleSubscribe = { viewModel.toggleSubscribe(activeVideo) },
                            onToggleQueue = { viewModel.toggleQueueItem(it) },
                            onChangeSpeed = { spd ->
                                viewModel.updateMediaPrefs { it.copy(playbackSpeed = spd) }
                            },
                            onChangeAspect = { asp ->
                                viewModel.updateMediaPrefs { it.copy(aspectMode = asp) }
                            },
                            onChangeVolume = { vol ->
                                viewModel.updateMediaPrefs { it.copy(volume = vol) }
                            },
                            onToggleSponsorBlock = {
                                viewModel.updateMediaPrefs { it.copy(sponsorBlock = !it.sponsorBlock) }
                            },
                            onCycleSleepTimer = { viewModel.setSleepTimerMinutes(it) }
                        )
                    }
                }

                // Modals & Sheets
                if (state.showSearchSheet) {
                    SearchOverlayDialog(
                        recentSearches = state.recentSearches,
                        suggestions = state.searchSuggestions,
                        onQueryDraftChange = { viewModel.updateSearchSuggestions(it) },
                        onSearch = { viewModel.searchHome(it) },
                        onDismiss = { viewModel.setShowSearchSheet(false) }
                    )
                }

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
                        onPlayVideo = { viewModel.openVideo(it) },
                        onRemoveQueue = { viewModel.toggleQueueItem(it) },
                        onClearQueue = { viewModel.clearQueue() },
                        onClearHistory = { viewModel.clearWatchHistory() },
                        onUpdatePrefs = { viewModel.updateMediaPrefs(it) },
                        onTogglePinnedTopic = { viewModel.togglePinnedTopic(it) },
                        onUnblockChannel = { viewModel.unblockChannel(it) },
                        onOpenThemeStudio = { viewModel.setShowThemeStudio(true) },
                        onSwitchGoogleAccount = onSwitchGoogleAccount,
                        onSignOut = onSignOut,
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
                        color = Color(0xFCFFFFFF),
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

@Composable
private fun FloatingCrystalBottomDock(
    selectedTab: RootTab,
    isYouOpen: Boolean,
    onSelectTab: (RootTab) -> Unit,
    onOpenYou: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 8.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = 8.dp,
        border = BorderStroke(1.3.dp, Color(0xF0FFFFFF))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(CrystalGlassSheenBrush)
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CrystalDockTabItem(
                label = stringResource(R.string.tab_home),
                selected = selectedTab == RootTab.HOME && !isYouOpen,
                filledIcon = Icons.Filled.Home,
                outlinedIcon = Icons.Outlined.Home,
                onClick = { onSelectTab(RootTab.HOME) },
                modifier = Modifier.weight(1f).testTag("nav_home")
            )
            CrystalDockTabItem(
                label = stringResource(R.string.tab_music),
                selected = selectedTab == RootTab.MUSIC && !isYouOpen,
                filledIcon = Icons.Filled.MusicNote,
                outlinedIcon = Icons.Outlined.MusicNote,
                onClick = { onSelectTab(RootTab.MUSIC) },
                modifier = Modifier.weight(1f).testTag("nav_music")
            )
            CrystalDockTabItem(
                label = stringResource(R.string.tab_radio),
                selected = selectedTab == RootTab.RADIO && !isYouOpen,
                filledIcon = Icons.Filled.Radio,
                outlinedIcon = Icons.Outlined.Radio,
                onClick = { onSelectTab(RootTab.RADIO) },
                modifier = Modifier.weight(1f).testTag("nav_radio")
            )
            CrystalDockTabItem(
                label = stringResource(R.string.tab_you),
                selected = isYouOpen,
                filledIcon = Icons.Filled.Person,
                outlinedIcon = Icons.Outlined.Person,
                onClick = onOpenYou,
                modifier = Modifier.weight(1f).testTag("nav_you")
            )
        }
    }
}

@Composable
private fun CrystalDockTabItem(
    label: String,
    selected: Boolean,
    filledIcon: ImageVector,
    outlinedIcon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    Surface(
        modifier = modifier
            .heightIn(min = 48.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        shape = CircleShape,
        color = Color.Transparent,
        border = if (selected) BorderStroke(1.3.dp, RainbowCrystalRimBrush) else null
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (selected) Modifier.background(CrystalGlassActiveSheenBrush) else Modifier)
                .padding(vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Icon(
                imageVector = if (selected) filledIcon else outlinedIcon,
                contentDescription = label,
                tint = if (selected) theme.accentPrimary else theme.textSecondary,
                modifier = Modifier.size(22.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = if (selected) theme.accentPrimary else theme.textSecondary,
                maxLines = 1
            )
        }
    }
}
