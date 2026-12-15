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
import androidx.compose.foundation.border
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
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Person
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
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.example.auth.AuthUserInfo
import com.example.auth.GoogleAuthHelper
import com.example.auth.findActivity
import com.example.auth.toAuthUserInfo
import com.example.data.CloudSyncRepository
import com.example.data.LocalPrefsStore
import com.example.player.ActivePlaybackMode
import com.example.ui.components.CrystalBackdrop
import com.example.ui.components.CrystalGlassSheenBrush
import com.example.ui.components.FloatingMiniPlayer
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.SearchOverlayDialog
import com.example.ui.components.ThemeStudioDialog
import com.example.ui.components.YouSettingsSheet
import com.example.ui.components.glossyCrystalPolishOverlay
import com.example.ui.components.glossyFrostedPillBrush
import com.example.ui.components.glossyJewelBaseBrush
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
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    @Volatile
    private var isVideoActiveForPip: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val cloudRepo = CloudSyncRepository(applicationContext)
        val prefsStore = LocalPrefsStore(applicationContext)
        setContent {
            BananaPlayAuthGate(
                cloudRepo = cloudRepo,
                prefsStore = prefsStore,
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
    prefsStore: LocalPrefsStore,
    onPipEligibilityChanged: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val firebaseReady = remember(context) {
        runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)
    }
    val googleConfigured = remember(context) {
        GoogleAuthHelper.isGoogleSignInConfigured(context)
    }

    var activeUser by remember {
        mutableStateOf<AuthUserInfo?>(
            if (firebaseReady) runCatching { Firebase.auth.currentUser?.toAuthUserInfo() }.getOrNull() else null
        )
    }
    var isHydratingSession by remember { mutableStateOf(activeUser == null) }
    var isSigningIn by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    // Hydrate persisted Google/Email session from DataStore ONCE on cold launch so the app
    // NEVER re-prompts for Google Sign-In after the user has already signed in.
    LaunchedEffect(Unit) {
        val fbUser = if (firebaseReady) {
            runCatching { Firebase.auth.currentUser?.toAuthUserInfo() }.getOrNull()
        } else null
        if (fbUser != null) {
            activeUser = fbUser
            prefsStore.saveAuthUser(fbUser)
        } else {
            val saved = prefsStore.savedAuthUserFlow.first()
            if (saved != null) {
                activeUser = saved
            }
        }
        isHydratingSession = false
    }

    // Keep Firebase auth updates synced into activeUser & DataStore without ever wiping
    // a valid persisted session unexpectedly.
    DisposableEffect(firebaseReady) {
        if (!firebaseReady) {
            onDispose { }
        } else {
            val listener = FirebaseAuth.AuthStateListener { auth ->
                val fbInfo = auth.currentUser?.toAuthUserInfo()
                if (fbInfo != null) {
                    activeUser = fbInfo
                    scope.launch { prefsStore.saveAuthUser(fbInfo) }
                }
            }
            runCatching { Firebase.auth.addAuthStateListener(listener) }
            onDispose {
                runCatching { Firebase.auth.removeAuthStateListener(listener) }
            }
        }
    }

    if (isHydratingSession) {
        val defaultTheme = remember { GlobalThemeCatalog.defaultTheme() }
        BananaPlayTheme(globalTheme = defaultTheme) {
            CrystalBackdrop(theme = defaultTheme) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = defaultTheme.accentPrimary)
                }
            }
        }
        return
    }

    val user = activeUser
    if (user == null) {
        LaunchedEffect(Unit) { onPipEligibilityChanged(false) }
        val defaultTheme = remember { GlobalThemeCatalog.defaultTheme() }
        BananaPlayTheme(globalTheme = defaultTheme) {
            AuthScreen(
                theme = defaultTheme,
                isSigningIn = isSigningIn,
                isGoogleConfigured = googleConfigured,
                errorMessage = authError,
                onGoogleSignInClick = {
                    val activity = context.findActivity() ?: return@AuthScreen
                    scope.launch {
                        isSigningIn = true
                        authError = null
                        val result = GoogleAuthHelper.signInWithGoogle(activity)
                        result.onSuccess { signedInUser ->
                            prefsStore.saveAuthUser(signedInUser)
                            activeUser = signedInUser
                        }.onFailure { err ->
                            authError = err.message ?: "Google Sign-In failed. Please try again."
                        }
                        isSigningIn = false
                    }
                },
                onEmailSignIn = { email ->
                    scope.launch {
                        val profile = GoogleAuthHelper.createEmailProfile(email)
                        prefsStore.saveAuthUser(profile)
                        activeUser = profile
                        authError = null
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
                    authUser = user,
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
                        res.onSuccess { switchedUser ->
                            prefsStore.saveAuthUser(switchedUser)
                            activeUser = switchedUser
                        }.onFailure { err ->
                            prefsStore.saveAuthUser(null)
                            authError = err.message
                            activeUser = null
                        }
                    }
                },
                onSignOut = {
                    scope.launch {
                        viewModel.prepareForSignOut()
                        prefsStore.saveAuthUser(null)
                        GoogleAuthHelper.signOut(context)
                        authError = null
                        activeUser = null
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
                                    authUser = state.authUser,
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
                        onSelectTheme = { viewModel.selectTheme(it) },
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

/**
 * Floating crystal bottom dock where EVERY button (Home, Music, Radio, You)
 * is a 360-degree perfectly circular (1:1) glossy polished jewel orb.
 */
@Composable
private fun FloatingCrystalBottomDock(
    selectedTab: RootTab,
    isYouOpen: Boolean,
    authUser: AuthUserInfo?,
    onSelectTab: (RootTab) -> Unit,
    onOpenYou: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = 8.dp,
        border = BorderStroke(1.4.dp, Color(0xF5FFFFFF))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(CrystalGlassSheenBrush)
                .padding(horizontal = 10.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_home),
                selected = selectedTab == RootTab.HOME && !isYouOpen,
                filledIcon = Icons.Filled.Home,
                outlinedIcon = Icons.Outlined.Home,
                onClick = { onSelectTab(RootTab.HOME) },
                modifier = Modifier.testTag("nav_home")
            )
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_music),
                selected = selectedTab == RootTab.MUSIC && !isYouOpen,
                filledIcon = Icons.Filled.MusicNote,
                outlinedIcon = Icons.Outlined.MusicNote,
                onClick = { onSelectTab(RootTab.MUSIC) },
                modifier = Modifier.testTag("nav_music")
            )
            CrystalRoundDockItem(
                label = stringResource(R.string.tab_radio),
                selected = selectedTab == RootTab.RADIO && !isYouOpen,
                filledIcon = Icons.Filled.Radio,
                outlinedIcon = Icons.Outlined.Radio,
                onClick = { onSelectTab(RootTab.RADIO) },
                modifier = Modifier.testTag("nav_radio")
            )
            CrystalRoundYouDockItem(
                label = stringResource(R.string.tab_you),
                selected = isYouOpen,
                authUser = authUser,
                onClick = onOpenYou,
                modifier = Modifier.testTag("nav_you")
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
        glossyFrostedPillBrush(theme.accentPrimary, theme.accentSecondary)
    }
    val borderBrush = if (selected) {
        Brush.verticalGradient(listOf(Color.White, Color(0xF0FFFFFF), Color.White))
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
                .glossyCrystalPolishOverlay(isSelected = selected, isCircle = true),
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

/**
 * 360-degree perfectly circular glossy You dock button displaying the signed-in
 * Google account profile avatar/initial together with an email badge icon.
 */
@Composable
private fun CrystalRoundYouDockItem(
    label: String,
    selected: Boolean,
    authUser: AuthUserInfo?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val bgBrush = if (selected) {
        glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary)
    } else {
        glossyFrostedPillBrush(theme.accentPrimary, theme.accentSecondary)
    }
    val borderBrush = if (selected) {
        Brush.verticalGradient(listOf(Color.White, Color(0xF0FFFFFF), Color.White))
    } else {
        Brush.verticalGradient(
            listOf(
                Color.White,
                theme.accentPrimary.copy(alpha = 0.36f),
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
                .glossyCrystalPolishOverlay(isSelected = selected, isCircle = true),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(1.dp)
            ) {
                Box(modifier = Modifier.size(25.dp), contentAlignment = Alignment.Center) {
                    val photoUrl = authUser?.photoUrl
                    if (!photoUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = photoUrl,
                            contentDescription = authUser.email.ifBlank { label },
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(23.dp)
                                .clip(CircleShape)
                                .border(1.dp, Color.White, CircleShape)
                        )
                    } else if (authUser != null) {
                        Box(
                            modifier = Modifier
                                .size(23.dp)
                                .clip(CircleShape)
                                .background(
                                    if (selected) Color.White.copy(alpha = 0.24f) else theme.accentPrimary.copy(alpha = 0.18f)
                                )
                                .border(1.dp, if (selected) Color.White else theme.accentPrimary, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = (authUser.email.ifBlank { authUser.displayName }).take(1).uppercase(),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (selected) Color.White else theme.accentPrimary
                            )
                        }
                    } else {
                        Icon(
                            imageVector = Icons.Filled.Person,
                            contentDescription = label,
                            tint = if (selected) Color.White else theme.textPrimary,
                            modifier = Modifier.size(21.dp)
                        )
                    }

                    // Signed-in Email badge icon on the You avatar
                    if (authUser != null) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(Color(0xFFEA4335))
                                .border(0.8.dp, Color.White, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Email,
                                contentDescription = "Signed in with ${authUser.email}",
                                tint = Color.White,
                                modifier = Modifier.size(7.5.dp)
                            )
                        }
                    }
                }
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
