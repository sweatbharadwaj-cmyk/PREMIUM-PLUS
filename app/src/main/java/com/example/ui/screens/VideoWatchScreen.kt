package com.example.ui.screens

import android.content.Context
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.media.AudioManager
import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.automirrored.filled.QueueMusic
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.BrightnessHigh
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Forward10
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.HighQuality
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Replay10
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.Speed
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.example.R
import com.example.auth.findActivity
import com.example.model.StreamQualityOption
import com.example.model.VideoItem
import com.example.model.formatTimecode
import com.example.player.PlaybackSnapshot
import com.example.ui.components.CrystalDarkHudSheenBrush
import com.example.ui.components.CrystalGlassSheenBrush
import com.example.ui.components.CrystalPill
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.RedRoundSubscribeButton
import com.example.ui.components.VideoFeedCard
import com.example.ui.components.glossyCrystalPolishOverlay
import com.example.ui.components.glossyJewelBaseBrush
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

private val SPEED_CYCLE = listOf(0.75f, 1.0f, 1.25f, 1.5f, 1.75f, 2.0f, 2.5f)
private val ASPECT_CYCLE = listOf("fit", "fill", "stretch")
private val SLEEP_CYCLE = listOf(0, 15, 30, 60)

private enum class MxDragAxis { NONE, BRIGHTNESS, VOLUME, SEEK }

@OptIn(UnstableApi::class)
@Composable
fun VideoWatchScreen(
    video: VideoItem,
    state: BananaPlayUiState,
    playback: PlaybackSnapshot,
    exoPlayer: ExoPlayer,
    isSubscribed: Boolean,
    inQueue: Boolean,
    onMinimize: () -> Unit,
    onClose: () -> Unit,
    onTogglePlay: () -> Unit,
    onSeekTo: (Long) -> Unit,
    onSeekRelative: (Long) -> Unit,
    onBoostSpeed: (Boolean) -> Unit,
    onSelectQuality: (StreamQualityOption) -> Unit,
    onPlayNext: () -> Unit,
    onRetry: () -> Unit,
    onSelectVideo: (VideoItem) -> Unit,
    onSwitchToAudio: (VideoItem) -> Unit,
    onToggleSubscribe: () -> Unit,
    onToggleQueue: (VideoItem) -> Unit,
    onChangeSpeed: (Float) -> Unit,
    onChangeAspect: (String) -> Unit,
    onChangeVolume: (Float) -> Unit,
    onToggleSponsorBlock: () -> Unit,
    onCycleSleepTimer: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    val audioManager = remember(context) {
        context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }
    val configuration = LocalConfiguration.current
    val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    var showControls by remember { mutableStateOf(true) }
    var isLocked by remember { mutableStateOf(false) }
    var showQualityMenu by remember { mutableStateOf(false) }
    var showLandscapeUpNext by remember { mutableStateOf(false) }
    var sleepIdx by remember { mutableIntStateOf(0) }

    // MX Player Real Hardware Brightness & System Volume state
    var brightnessLevel by remember {
        val currentWinBright = activity?.window?.attributes?.screenBrightness ?: -1f
        mutableFloatStateOf(if (currentWinBright in 0.05f..1.0f) currentWinBright else state.mediaPrefs.brightness.coerceIn(0.2f, 1f))
    }
    var systemVolumeRatio by remember {
        val maxVol = (audioManager?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 15).coerceAtLeast(1)
        val curVol = audioManager?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: (maxVol * 0.7f).toInt()
        mutableFloatStateOf((curVol.toFloat() / maxVol.toFloat()).coerceIn(0f, 1f))
    }

    // MX Gesture HUD states
    var activeDragAxis by remember { mutableStateOf(MxDragAxis.NONE) }
    var scrubDeltaMs by remember { mutableLongStateOf(0L) }
    var scrubStartPosMs by remember { mutableLongStateOf(0L) }
    var quickHudBadge by remember { mutableStateOf<String?>(null) }

    fun toggleLandscapeOrientation() {
        val act = activity ?: return
        act.requestedOrientation = if (isLandscape) {
            ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        } else {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }
    }

    fun exitLandscapeToPortrait() {
        activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        showLandscapeUpNext = false
    }

    // Back handler: exit landscape first, otherwise minimize player
    BackHandler {
        when {
            showQualityMenu -> showQualityMenu = false
            showLandscapeUpNext -> showLandscapeUpNext = false
            isLandscape -> exitLandscapeToPortrait()
            else -> onMinimize()
        }
    }

    // True Edge-to-Edge Immersive Mode in Landscape
    LaunchedEffect(isLandscape) {
        val window = activity?.window ?: return@LaunchedEffect
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (isLandscape) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            showLandscapeUpNext = false
        }
    }

    // Restore portrait orientation, window brightness, and system bars when WatchScreen leaves composition
    DisposableEffect(Unit) {
        onDispose {
            onBoostSpeed(false)
            val act = activity
            if (act != null) {
                act.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                val lp = act.window.attributes
                lp.screenBrightness = -1f
                act.window.attributes = lp
                val controller = WindowCompat.getInsetsController(act.window, act.window.decorView)
                controller.show(WindowInsetsCompat.Type.systemBars())
            }
        }
    }

    // Auto-hide HUD while playing
    LaunchedEffect(showControls, playback.isPlaying, showQualityMenu, showLandscapeUpNext, activeDragAxis) {
        if (showControls && playback.isPlaying && !showQualityMenu && !showLandscapeUpNext && activeDragAxis == MxDragAxis.NONE) {
            delay(3800L)
            showControls = false
        }
    }

    // Clear quick tap badge after short pulse
    LaunchedEffect(quickHudBadge) {
        if (quickHudBadge != null) {
            delay(950L)
            quickHudBadge = null
        }
    }

    val resizeMode = when (state.mediaPrefs.aspectMode) {
        "fill" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
        "stretch" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
        else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
    }

    val aspectLabel = when (state.mediaPrefs.aspectMode) {
        "fill" -> "ZOOM"
        "stretch" -> "STRETCH"
        else -> "FIT"
    }

    val qualities = state.activeManifest?.qualities.orEmpty()

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(if (isLandscape) Color.Black else theme.pageBgStart)
            .then(
                if (isLandscape) Modifier
                else Modifier.statusBarsPadding().navigationBarsPadding()
            )
    ) {
        // ==================== NATIVE MX / BANANA CINEMA VIDEO STAGE ====================
        Box(
            modifier = if (isLandscape) {
                Modifier
                    .fillMaxSize()
                    .background(Color.Black)
            } else {
                Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 9f)
                    .background(Color.Black)
            }
        ) {
            // 100% Native Android Media3 ExoPlayer Surface
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        player = exoPlayer
                        useController = false
                        keepScreenOn = true
                        this.resizeMode = resizeMode
                        layoutParams = ViewGroup.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                        )
                    }
                },
                update = { view ->
                    if (view.player !== exoPlayer) view.player = exoPlayer
                    view.resizeMode = resizeMode
                }
            )

            // Pro MX Player / Banana Browser Gesture Layer (Tap, Double-Tap, Long-Press 2x Boost, Brightness, Volume, Horizontal Scrub)
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(isLocked) {
                        detectTapGestures(
                            onTap = {
                                if (showQualityMenu) {
                                    showQualityMenu = false
                                } else if (showLandscapeUpNext) {
                                    showLandscapeUpNext = false
                                } else {
                                    showControls = !showControls
                                }
                            },
                            onDoubleTap = { offset ->
                                if (isLocked) return@detectTapGestures
                                if (offset.x < size.width / 2f) {
                                    onSeekRelative(-10_000L)
                                    quickHudBadge = "-10s"
                                } else {
                                    onSeekRelative(10_000L)
                                    quickHudBadge = "+10s"
                                }
                            },
                            onLongPress = {
                                if (!isLocked) {
                                    onBoostSpeed(true)
                                }
                            },
                            onPress = {
                                tryAwaitRelease()
                                onBoostSpeed(false)
                            }
                        )
                    }
                    .pointerInput(isLocked, playback.durationMs) {
                        detectDragGestures(
                            onDragStart = { startOffset ->
                                if (isLocked) return@detectDragGestures
                                activeDragAxis = MxDragAxis.NONE
                                scrubDeltaMs = 0L
                                scrubStartPosMs = playback.currentPositionMs
                                // Refresh hardware volume on gesture start
                                audioManager?.let { am ->
                                    val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                                    val curVol = am.getStreamVolume(AudioManager.STREAM_MUSIC)
                                    systemVolumeRatio = (curVol.toFloat() / maxVol.toFloat()).coerceIn(0f, 1f)
                                }
                            },
                            onDragEnd = {
                                if (activeDragAxis == MxDragAxis.SEEK && scrubDeltaMs != 0L) {
                                    val dur = playback.durationMs.coerceAtLeast(1L)
                                    val target = (scrubStartPosMs + scrubDeltaMs).coerceIn(0L, dur)
                                    onSeekTo(target)
                                }
                                activeDragAxis = MxDragAxis.NONE
                                scrubDeltaMs = 0L
                            },
                            onDragCancel = {
                                activeDragAxis = MxDragAxis.NONE
                                scrubDeltaMs = 0L
                            },
                            onDrag = { change, dragAmount ->
                                if (isLocked) return@detectDragGestures
                                change.consume()
                                if (activeDragAxis == MxDragAxis.NONE) {
                                    activeDragAxis = if (abs(dragAmount.x) > abs(dragAmount.y) * 1.15f) {
                                        MxDragAxis.SEEK
                                    } else if (change.position.x < size.width / 2f) {
                                        MxDragAxis.BRIGHTNESS
                                    } else {
                                        MxDragAxis.VOLUME
                                    }
                                }

                                when (activeDragAxis) {
                                    MxDragAxis.BRIGHTNESS -> {
                                        val delta = -dragAmount.y / (size.height * 0.72f).coerceAtLeast(180f)
                                        val nextB = (brightnessLevel + delta).coerceIn(0.05f, 1.0f)
                                        brightnessLevel = nextB
                                        activity?.window?.let { w ->
                                            val lp = w.attributes
                                            lp.screenBrightness = nextB
                                            w.attributes = lp
                                        }
                                    }

                                    MxDragAxis.VOLUME -> {
                                        val delta = -dragAmount.y / (size.height * 0.72f).coerceAtLeast(180f)
                                        val nextV = (systemVolumeRatio + delta).coerceIn(0f, 1f)
                                        systemVolumeRatio = nextV
                                        audioManager?.let { am ->
                                            val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                                            am.setStreamVolume(AudioManager.STREAM_MUSIC, (nextV * maxVol).roundToInt(), 0)
                                        }
                                        onChangeVolume(nextV.coerceAtLeast(0.15f))
                                    }

                                    MxDragAxis.SEEK -> {
                                        val msPerPixel = if (isLandscape) 120f else 150f
                                        scrubDeltaMs += (dragAmount.x * msPerPixel).toLong()
                                    }

                                    MxDragAxis.NONE -> Unit
                                }
                            }
                        )
                    }
            )

            // 2.0x Hold Boost Top Indicator Pill
            androidx.compose.animation.AnimatedVisibility(
                visible = playback.isBoostActive,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = if (isLandscape) 18.dp else 12.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xCC0F172A),
                    border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(Icons.Filled.Bolt, contentDescription = null, tint = Color(0xFFFBBF24), modifier = Modifier.size(16.dp))
                        Text("2.0x Boost", color = Color.White, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // MX Vertical Brightness Meter (Left Edge)
            androidx.compose.animation.AnimatedVisibility(
                visible = activeDragAxis == MxDragAxis.BRIGHTNESS,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .padding(start = if (isLandscape) 28.dp else 16.dp)
            ) {
                MxVerticalMeterHud(
                    icon = Icons.Filled.BrightnessHigh,
                    value = brightnessLevel,
                    label = "${(brightnessLevel * 100).roundToInt()}%"
                )
            }

            // MX Vertical Volume Meter (Right Edge)
            androidx.compose.animation.AnimatedVisibility(
                visible = activeDragAxis == MxDragAxis.VOLUME,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .padding(end = if (isLandscape) 28.dp else 16.dp)
            ) {
                MxVerticalMeterHud(
                    icon = Icons.AutoMirrored.Filled.VolumeUp,
                    value = systemVolumeRatio,
                    label = "${(systemVolumeRatio * 100).roundToInt()}%"
                )
            }

            // MX Horizontal Scrub Seek Preview Pill (Center)
            androidx.compose.animation.AnimatedVisibility(
                visible = activeDragAxis == MxDragAxis.SEEK,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier.align(Alignment.Center)
            ) {
                val dur = playback.durationMs.coerceAtLeast(1L)
                val targetMs = (scrubStartPosMs + scrubDeltaMs).coerceIn(0L, dur)
                val deltaSec = scrubDeltaMs / 1000L
                val sign = if (deltaSec >= 0) "+" else "-"
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = Color(0xD90F172A),
                    border = BorderStroke(1.3.dp, RainbowCrystalRimBrush)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 20.dp, vertical = 10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "$sign${formatTimecode(abs(deltaSec))}",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(
                            text = "${formatTimecode(targetMs / 1000L)} / ${formatTimecode(dur / 1000L)}",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color(0xFFE2E8F0)
                        )
                    }
                }
            }

            // Quick Double-Tap Skip Badge
            androidx.compose.animation.AnimatedVisibility(
                visible = quickHudBadge != null && activeDragAxis == MxDragAxis.NONE,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier.align(Alignment.Center)
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xCC0F172A),
                    border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
                ) {
                    Text(
                        text = quickHudBadge.orEmpty(),
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 20.dp, vertical = 10.dp)
                    )
                }
            }

            // Buffering / Resolving Native Stream Loader
            if (state.isResolvingStream || playback.isBuffering) {
                Column(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 3.dp,
                        modifier = Modifier.size(38.dp)
                    )
                    if (state.isResolvingStream) {
                        Text(
                            text = stringResource(R.string.player_loading_stream),
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White
                        )
                    }
                }
            }

            // Native Stream Error Overlay (ZERO YouTube Branding — Pure BananaPlay Retry / Next)
            val errMsg = state.streamError ?: playback.errorMessage
            if (errMsg != null && !state.isResolvingStream) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xE0090D16))
                        .padding(20.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = stringResource(R.string.player_stream_unavailable),
                        style = MaterialTheme.typography.titleMedium,
                        color = Color.White,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = errMsg,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFCBD5E1),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Surface(
                            onClick = onRetry,
                            shape = CircleShape,
                            color = Color(0xFFE11D48),
                            border = BorderStroke(1.dp, Color(0x88FFFFFF)),
                            modifier = Modifier.testTag("player_retry_btn")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Filled.Refresh, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                Text(stringResource(R.string.player_retry), color = Color.White, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (state.relatedVideos.isNotEmpty()) {
                            Surface(
                                onClick = onPlayNext,
                                shape = CircleShape,
                                color = Color.Transparent,
                                border = BorderStroke(1.dp, Color(0x80FFFFFF))
                            ) {
                                Row(
                                    modifier = Modifier
                                        .background(CrystalDarkHudSheenBrush)
                                        .padding(horizontal = 16.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(Icons.Filled.SkipNext, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                    Text("Play Next", color = Color.White, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                    }
                }
            }

            // ==================== CRYSTAL MX CINEMA HUD CONTROLS ====================
            androidx.compose.animation.AnimatedVisibility(
                visible = showControls && errMsg == null && activeDragAxis == MxDragAxis.NONE,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier.fillMaxSize()
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                listOf(Color(0xB8090D16), Color(0x1F090D16), Color(0xD4090D16))
                            )
                        )
                ) {
                    // TOP CRYSTAL BAR
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.TopCenter)
                            .padding(
                                horizontal = if (isLandscape) 18.dp else 8.dp,
                                vertical = if (isLandscape) 12.dp else 6.dp
                            ),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            IconButton(
                                onClick = { if (isLandscape) exitLandscapeToPortrait() else onMinimize() },
                                modifier = Modifier.testTag("player_minimize_btn")
                            ) {
                                Icon(
                                    imageVector = if (isLandscape) Icons.Filled.FullscreenExit else Icons.Filled.KeyboardArrowDown,
                                    contentDescription = if (isLandscape) "Exit fullscreen" else "Minimize player",
                                    tint = Color.White
                                )
                            }
                            if (!isLocked) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (isLandscape) video.title else video.channel,
                                        style = if (isLandscape) MaterialTheme.typography.titleSmall else MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (isLandscape) {
                                        Text(
                                            text = "${video.channel} · ${state.selectedQualityLabel}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color(0xFFE2E8F0),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            if (!isLocked) {
                                // Quality Crystal Pill
                                if (qualities.isNotEmpty()) {
                                    MxHudCrystalPill(
                                        text = state.selectedQualityLabel,
                                        highlighted = showQualityMenu,
                                        onClick = { showQualityMenu = !showQualityMenu },
                                        modifier = Modifier.testTag("player_quality_btn")
                                    )
                                }

                                // Speed Crystal Pill
                                MxHudCrystalPill(
                                    text = "${playback.playbackSpeed}x",
                                    highlighted = playback.playbackSpeed != 1.0f,
                                    onClick = {
                                        val nextIdx = (SPEED_CYCLE.indexOfFirst { it == playback.playbackSpeed } + 1) % SPEED_CYCLE.size
                                        onChangeSpeed(SPEED_CYCLE[nextIdx])
                                    }
                                )

                                // Aspect Ratio Pill
                                MxHudCrystalPill(
                                    text = aspectLabel,
                                    highlighted = state.mediaPrefs.aspectMode != "fit",
                                    onClick = {
                                        val nextIdx = (ASPECT_CYCLE.indexOf(state.mediaPrefs.aspectMode) + 1) % ASPECT_CYCLE.size
                                        onChangeAspect(ASPECT_CYCLE[nextIdx])
                                    }
                                )

                                if (isLandscape) {
                                    // Landscape Up Next Drawer Button
                                    if (state.relatedVideos.isNotEmpty()) {
                                        IconButton(onClick = { showLandscapeUpNext = !showLandscapeUpNext }) {
                                            Icon(
                                                Icons.AutoMirrored.Filled.QueueMusic,
                                                contentDescription = "Up Next",
                                                tint = if (showLandscapeUpNext) theme.accentPrimary else Color.White,
                                                modifier = Modifier.size(22.dp)
                                            )
                                        }
                                    }
                                    // Sleep Timer in landscape
                                    IconButton(
                                        onClick = {
                                            sleepIdx = (sleepIdx + 1) % SLEEP_CYCLE.size
                                            onCycleSleepTimer(SLEEP_CYCLE[sleepIdx])
                                        }
                                    ) {
                                        Icon(
                                            Icons.Filled.Timer,
                                            contentDescription = "Sleep timer",
                                            tint = if (state.playerSleepRemainingSec > 0) theme.accentPrimary else Color.White,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                            }

                            // Screen Lock Button
                            IconButton(onClick = { isLocked = !isLocked }) {
                                Icon(
                                    imageVector = if (isLocked) Icons.Filled.Lock else Icons.Filled.LockOpen,
                                    contentDescription = if (isLocked) "Unlock controls" else "Lock controls",
                                    tint = if (isLocked) Color(0xFFFBBF24) else Color.White,
                                    modifier = Modifier.size(20.dp)
                                )
                            }

                            if (!isLocked && !isLandscape) {
                                IconButton(onClick = onClose, modifier = Modifier.testTag("player_close_btn")) {
                                    Icon(Icons.Filled.Close, contentDescription = "Close player", tint = Color.White, modifier = Modifier.size(20.dp))
                                }
                            }
                        }
                    }

                    // CENTER CRYSTAL TRANSPORT CONTROLS
                    if (!isLocked) {
                        Row(
                            modifier = Modifier.align(Alignment.Center),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(if (isLandscape) 40.dp else 24.dp)
                        ) {
                            Surface(
                                onClick = {
                                    onSeekRelative(-10_000L)
                                    quickHudBadge = "-10s"
                                },
                                shape = CircleShape,
                                color = Color.Transparent,
                                border = BorderStroke(1.dp, Color(0x66FFFFFF)),
                                modifier = Modifier.size(if (isLandscape) 54.dp else 46.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(CrystalDarkHudSheenBrush),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Filled.Replay10, contentDescription = "Rewind 10s", tint = Color.White, modifier = Modifier.size(26.dp))
                                }
                            }

                            Surface(
                                onClick = onTogglePlay,
                                shape = CircleShape,
                                color = Color.Transparent,
                                border = BorderStroke(1.6.dp, RainbowCrystalRimBrush),
                                modifier = Modifier
                                    .size(if (isLandscape) 68.dp else 58.dp)
                                    .testTag("player_play_pause_btn")
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(
                                            Brush.verticalGradient(
                                                listOf(Color(0x55FFFFFF), Color(0x28FFFFFF))
                                            )
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (playback.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                        contentDescription = if (playback.isPlaying) "Pause" else "Play",
                                        tint = Color.White,
                                        modifier = Modifier.size(if (isLandscape) 38.dp else 32.dp)
                                    )
                                }
                            }

                            Surface(
                                onClick = {
                                    onSeekRelative(10_000L)
                                    quickHudBadge = "+10s"
                                },
                                shape = CircleShape,
                                color = Color.Transparent,
                                border = BorderStroke(1.dp, Color(0x66FFFFFF)),
                                modifier = Modifier.size(if (isLandscape) 54.dp else 46.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(CrystalDarkHudSheenBrush),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Filled.Forward10, contentDescription = "Forward 10s", tint = Color.White, modifier = Modifier.size(26.dp))
                                }
                            }
                        }

                        // BOTTOM PRECISION SCRUBBER & LANDSCAPE FULLSCREEN BAR
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .align(Alignment.BottomCenter)
                                .padding(
                                    horizontal = if (isLandscape) 22.dp else 12.dp,
                                    vertical = if (isLandscape) 12.dp else 4.dp
                                )
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${formatTimecode(playback.currentPositionMs / 1000L)} / ${formatTimecode(playback.durationMs / 1000L)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color.White
                                )

                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    if (state.playerSleepRemainingSec > 0) {
                                        Text(
                                            text = "Sleep ${formatTimecode(state.playerSleepRemainingSec.toLong())}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color(0xFFFBBF24)
                                        )
                                    }

                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.clickable { onToggleSponsorBlock() }
                                    ) {
                                        Icon(
                                            Icons.Filled.Shield,
                                            contentDescription = "SponsorBlock",
                                            tint = if (state.mediaPrefs.sponsorBlock) Color(0xFF34D399) else Color(0xFF94A3B8),
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Spacer(Modifier.width(3.dp))
                                        Text(
                                            text = if (state.mediaPrefs.sponsorBlock) "SB" else "Off",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color.White
                                        )
                                    }

                                    if (isLandscape) {
                                        Icon(
                                            Icons.Filled.Headphones,
                                            contentDescription = "Audio mode",
                                            tint = Color.White,
                                            modifier = Modifier
                                                .size(20.dp)
                                                .clickable {
                                                    exitLandscapeToPortrait()
                                                    onSwitchToAudio(video)
                                                }
                                        )
                                    }

                                    Icon(
                                        Icons.Filled.SkipNext,
                                        contentDescription = "Next video",
                                        tint = Color.White,
                                        modifier = Modifier
                                            .size(22.dp)
                                            .clickable { onPlayNext() }
                                    )

                                    // Fullscreen / Rotate Crystal Toggle
                                    IconButton(
                                        onClick = { toggleLandscapeOrientation() },
                                        modifier = Modifier
                                            .size(36.dp)
                                            .testTag("player_fullscreen_btn")
                                    ) {
                                        Icon(
                                            imageVector = if (isLandscape) Icons.Filled.FullscreenExit else Icons.Filled.Fullscreen,
                                            contentDescription = if (isLandscape) "Exit landscape" else "Fullscreen landscape",
                                            tint = Color.White,
                                            modifier = Modifier.size(24.dp)
                                        )
                                    }
                                }
                            }

                            if (playback.durationMs > 0L) {
                                Slider(
                                    value = playback.currentPositionMs.toFloat().coerceIn(0f, playback.durationMs.toFloat()),
                                    onValueChange = { onSeekTo(it.toLong()) },
                                    valueRange = 0f..playback.durationMs.toFloat(),
                                    colors = SliderDefaults.colors(
                                        thumbColor = Color.White,
                                        activeTrackColor = Color(0xFFE11D48),
                                        inactiveTrackColor = Color.White.copy(alpha = 0.28f)
                                    ),
                                    modifier = Modifier.height(24.dp)
                                )
                            }
                        }
                    }
                }
            }

            // Crystal Quality Selector Overlay inside Player
            androidx.compose.animation.AnimatedVisibility(
                visible = showQualityMenu && qualities.isNotEmpty(),
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = if (isLandscape) 58.dp else 48.dp, end = 14.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = Color(0xEB0F172A),
                    border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
                ) {
                    Column(
                        modifier = Modifier.padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "Stream Quality",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFFE2E8F0),
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp)
                        )
                        qualities.forEach { opt ->
                            val isSelected = opt.label == state.selectedQualityLabel
                            Surface(
                                onClick = {
                                    showQualityMenu = false
                                    onSelectQuality(opt)
                                },
                                shape = CircleShape,
                                color = if (isSelected) Color(0xFFE11D48) else Color(0x26FFFFFF)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = opt.label,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                        color = Color.White
                                    )
                                    if (isSelected) {
                                        Icon(Icons.Filled.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Landscape Slide-In Crystal "Up Next" Drawer (browse while staying in horizontal cinema!)
            androidx.compose.animation.AnimatedVisibility(
                visible = isLandscape && showLandscapeUpNext && state.relatedVideos.isNotEmpty(),
                enter = slideInHorizontally(initialOffsetX = { it }) + fadeIn(),
                exit = slideOutHorizontally(targetOffsetX = { it }) + fadeOut(),
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .fillMaxHeight()
                    .width(310.dp)
                    .padding(12.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = Color(0xE60F172A),
                    border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
                ) {
                    Column(modifier = Modifier.fillMaxSize().padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Up Next",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            IconButton(
                                onClick = { showLandscapeUpNext = false },
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(Icons.Filled.Close, contentDescription = "Close up next", tint = Color.White, modifier = Modifier.size(18.dp))
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        LazyColumn(
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            items(state.relatedVideos, key = { it.id }) { related ->
                                Surface(
                                    onClick = {
                                        showLandscapeUpNext = false
                                        onSelectVideo(related)
                                    },
                                    shape = RoundedCornerShape(14.dp),
                                    color = Color(0x1FFFFFFF),
                                    border = BorderStroke(0.8.dp, Color(0x40FFFFFF))
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        AsyncImage(
                                            model = related.thumbnail,
                                            contentDescription = related.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .size(width = 84.dp, height = 50.dp)
                                                .clip(RoundedCornerShape(10.dp))
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = related.title,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = Color.White,
                                                maxLines = 2,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = related.channel,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = Color(0xFFCBD5E1),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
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

        // ==================== PORTRAIT BELOW-PLAYER FEED (ZERO LIKE/DISLIKE, PURE ROUND RED SUBSCRIBE) ====================
        if (!isLandscape) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item(key = "video_meta") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = video.title,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.ExtraBold,
                            color = theme.textPrimary
                        )

                        Text(
                            text = "${video.views} · ${video.publishedAt} · Swipe left brightness · right volume · drag seek",
                            style = MaterialTheme.typography.bodySmall,
                            color = theme.textSecondary
                        )

                        // Clean Crystal Channel Card + ONLY ONE Pure Round RED Subscribe Button
                        Surface(
                            shape = RoundedCornerShape(22.dp),
                            color = Color.Transparent,
                            shadowElevation = 3.dp,
                            border = BorderStroke(1.2.dp, Color(0xE6FFFFFF))
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(CrystalGlassSheenBrush)
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(CircleShape)
                                            .background(Color(video.channelAccentHex))
                                            .border(1.3.dp, Color.White, CircleShape),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (!video.channelAvatar.isNullOrBlank()) {
                                            AsyncImage(
                                                model = video.channelAvatar,
                                                contentDescription = video.channel,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize()
                                            )
                                        } else {
                                            Text(video.channelInitials, color = Color.White, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                    Text(
                                        text = video.channel,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = theme.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                RedRoundSubscribeButton(
                                    isSubscribed = isSubscribed,
                                    onClick = onToggleSubscribe,
                                    modifier = Modifier.testTag("subscribe_channel_btn")
                                )
                            }
                        }

                        // Minimal Crystal-Polished Utility Pills (NO Like/Dislike, NO YouTube links)
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            item {
                                CrystalPill(
                                    label = "Fullscreen",
                                    selected = false,
                                    onClick = { toggleLandscapeOrientation() },
                                    leadingIcon = {
                                        Icon(Icons.Filled.Fullscreen, contentDescription = null, tint = theme.accentPrimary, modifier = Modifier.size(16.dp))
                                    }
                                )
                            }
                            if (qualities.isNotEmpty()) {
                                item {
                                    CrystalPill(
                                        label = state.selectedQualityLabel,
                                        selected = showQualityMenu,
                                        onClick = {
                                            showControls = true
                                            showQualityMenu = !showQualityMenu
                                        },
                                        leadingIcon = {
                                            Icon(
                                                Icons.Filled.HighQuality,
                                                contentDescription = null,
                                                tint = if (showQualityMenu) Color.White else theme.accentPrimary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    )
                                }
                            }
                            item {
                                CrystalPill(
                                    label = if (inQueue) stringResource(R.string.action_queue_saved) else stringResource(R.string.action_queue_add),
                                    selected = inQueue,
                                    onClick = { onToggleQueue(video) },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = if (inQueue) Icons.Filled.Check else Icons.AutoMirrored.Filled.PlaylistAdd,
                                            contentDescription = null,
                                            tint = if (inQueue) Color.White else theme.textPrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                            }
                            item {
                                CrystalPill(
                                    label = stringResource(R.string.action_listen_audio),
                                    selected = false,
                                    onClick = { onSwitchToAudio(video) },
                                    leadingIcon = {
                                        Icon(Icons.Filled.Headphones, contentDescription = null, tint = theme.accentPrimary, modifier = Modifier.size(16.dp))
                                    }
                                )
                            }
                            item {
                                val speedChanged = playback.playbackSpeed != 1.0f
                                CrystalPill(
                                    label = "${playback.playbackSpeed}x",
                                    selected = speedChanged,
                                    onClick = {
                                        val nextIdx = (SPEED_CYCLE.indexOfFirst { it == playback.playbackSpeed } + 1) % SPEED_CYCLE.size
                                        onChangeSpeed(SPEED_CYCLE[nextIdx])
                                    },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Filled.Speed,
                                            contentDescription = null,
                                            tint = if (speedChanged) Color.White else theme.textPrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                            }
                            item {
                                val aspectChanged = state.mediaPrefs.aspectMode != "fit"
                                CrystalPill(
                                    label = aspectLabel,
                                    selected = aspectChanged,
                                    onClick = {
                                        val nextIdx = (ASPECT_CYCLE.indexOf(state.mediaPrefs.aspectMode) + 1) % ASPECT_CYCLE.size
                                        onChangeAspect(ASPECT_CYCLE[nextIdx])
                                    },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Filled.AspectRatio,
                                            contentDescription = null,
                                            tint = if (aspectChanged) Color.White else theme.textPrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                            }
                        }

                        // Chapters Strip
                        if (state.chapters.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    text = "Chapters (${state.chapters.size})",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = theme.textPrimary
                                )
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(state.chapters, key = { it.startSec }) { ch ->
                                        CrystalPill(
                                            label = "${ch.timeLabel} · ${ch.title.take(26)}",
                                            selected = false,
                                            onClick = { onSeekTo(ch.startSec * 1000L) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (state.relatedVideos.isNotEmpty()) {
                    item(key = "up_next_header") {
                        Text(
                            text = "Up Next",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = theme.textPrimary
                        )
                    }

                    items(state.relatedVideos, key = { it.id }) { related ->
                        VideoFeedCard(
                            video = related,
                            progress = state.watchProgress[related.id],
                            inQueue = state.savedQueue.any { it.id == related.id },
                            onPlay = { onSelectVideo(related) },
                            onToggleQueue = { onToggleQueue(related) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MxHudCrystalPill(
    text: String,
    highlighted: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = Color.Transparent,
        border = BorderStroke(1.3.dp, if (highlighted) Color(0xF5FFFFFF) else Color(0xAAFFFFFF)),
        modifier = modifier
    ) {
        Box(
            modifier = Modifier
                .background(
                    if (highlighted) {
                        glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary)
                    } else {
                        CrystalDarkHudSheenBrush
                    }
                )
                .glossyCrystalPolishOverlay(isSelected = true, isCircle = false)
                .padding(horizontal = 11.dp, vertical = 5.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = text,
                color = Color.White,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun MxVerticalMeterHud(
    icon: ImageVector,
    value: Float,
    label: String
) {
    Surface(
        shape = RoundedCornerShape(22.dp),
        color = Color(0xCC0F172A),
        border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
            Box(
                modifier = Modifier
                    .width(6.dp)
                    .height(84.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.25f)),
                contentAlignment = Alignment.BottomCenter
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .fillMaxHeight(value.coerceIn(0.05f, 1f))
                        .clip(CircleShape)
                        .background(RainbowCrystalRimBrush)
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
        }
    }
}
