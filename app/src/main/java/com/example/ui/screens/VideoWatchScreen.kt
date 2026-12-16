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
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.BrightnessHigh
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Forward10
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Replay10
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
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
import androidx.compose.ui.semantics.Role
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
import com.example.ui.components.CrystalPill
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.components.VideoFeedCard
import com.example.ui.components.crystalCardBorderBrush
import com.example.ui.components.crystalGlassSheenBrush
import com.example.ui.components.glossyCrystalPolishOverlay
import com.example.ui.components.glossyJewelBaseBrush
import com.example.ui.theme.LocalGlobalTheme
import com.example.viewmodel.BananaPlayUiState
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

private val SPEED_CYCLE = listOf(0.75f, 1.0f, 1.25f, 1.5f, 1.75f, 2.0f, 2.5f)
private val ASPECT_CYCLE = listOf("fit", "fill", "stretch")

private enum class MxDragAxis { NONE, BRIGHTNESS, VOLUME, SEEK }

@OptIn(UnstableApi::class)
@Composable
fun VideoWatchScreen(
    video: VideoItem,
    state: BananaPlayUiState,
    playback: PlaybackSnapshot,
    exoPlayer: ExoPlayer,
    isInPipMode: Boolean = false,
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
    onToggleQueue: (VideoItem) -> Unit,
    onBlockChannel: (String) -> Unit,
    onChangeSpeed: (Float) -> Unit,
    onChangeAspect: (String) -> Unit,
    onChangeBrightness: (Float) -> Unit,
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
    val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE || isInPipMode

    var showControls by remember { mutableStateOf(true) }
    var isLocked by remember { mutableStateOf(false) }
    var showQualityMenu by remember { mutableStateOf(false) }
    var showLandscapeUpNext by remember { mutableStateOf(false) }

    var brightnessLevel by remember {
        val currentWinBright = activity?.window?.attributes?.screenBrightness ?: -1f
        mutableFloatStateOf(
            if (currentWinBright in 0.05f..1.0f) currentWinBright
            else state.mediaPrefs.brightness.coerceIn(0.2f, 1f)
        )
    }
    var systemVolumeRatio by remember {
        val maxVol = (audioManager?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 15).coerceAtLeast(1)
        val curVol = audioManager?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: (maxVol * 0.7f).toInt()
        mutableFloatStateOf((curVol.toFloat() / maxVol.toFloat()).coerceIn(0f, 1f))
    }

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

    BackHandler {
        when {
            showQualityMenu -> showQualityMenu = false
            showLandscapeUpNext -> showLandscapeUpNext = false
            isLandscape -> exitLandscapeToPortrait()
            else -> onMinimize()
        }
    }

    LaunchedEffect(isLandscape, theme.isDark) {
        val window = activity?.window ?: return@LaunchedEffect
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (isLandscape) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            controller.isAppearanceLightStatusBars = !theme.isDark
            controller.isAppearanceLightNavigationBars = !theme.isDark
            showLandscapeUpNext = false
        }
    }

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
                controller.isAppearanceLightStatusBars = !theme.isDark
                controller.isAppearanceLightNavigationBars = !theme.isDark
            }
        }
    }

    LaunchedEffect(showControls, playback.isPlaying, showQualityMenu, showLandscapeUpNext, activeDragAxis) {
        if (showControls && playback.isPlaying && !showQualityMenu && !showLandscapeUpNext && activeDragAxis == MxDragAxis.NONE) {
            delay(3800L)
            showControls = false
        }
    }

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
    val errMsg = state.streamError ?: playback.errorMessage

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(if (isLandscape) Color.Black else theme.pageBgStart)
            .then(
                if (isLandscape) Modifier
                else Modifier.statusBarsPadding().navigationBarsPadding()
            )
    ) {
        // ==================== 100% NATIVE EXOPLAYER VIDEO STAGE ====================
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

            // Crisp thumbnail stage backdrop while resolving or initial startup buffering
            if (state.isResolvingStream || (playback.isBuffering && playback.currentPositionMs == 0L && !playback.isPlaying && errMsg == null)) {
                var stageThumb by remember(video.id, video.thumbnail) {
                    mutableStateOf(
                        video.thumbnail.trim().let { raw ->
                            when {
                                raw.startsWith("https://") -> raw
                                raw.startsWith("//") -> "https:$raw"
                                raw.startsWith("http://") -> raw.replaceFirst("http://", "https://")
                                else -> video.fallbackThumbnail
                            }
                        }
                    )
                }
                AsyncImage(
                    model = stageThumb,
                    contentDescription = video.title,
                    contentScale = ContentScale.Crop,
                    onError = {
                        if (stageThumb != video.fallbackThumbnail) {
                            stageThumb = video.fallbackThumbnail
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0x55000000))
                )
            }

            // MX Gesture Layer: Tap, Double-Tap (±10s), Long-Press (2x Boost), Left Brightness, Right Volume, Horizontal Scrub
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
                                if (!isLocked) onBoostSpeed(true)
                            },
                            onPress = {
                                tryAwaitRelease()
                                onBoostSpeed(false)
                            }
                        )
                    }
                    .pointerInput(isLocked, playback.durationMs) {
                        detectDragGestures(
                            onDragStart = { _ ->
                                if (isLocked) return@detectDragGestures
                                activeDragAxis = MxDragAxis.NONE
                                scrubDeltaMs = 0L
                                scrubStartPosMs = playback.currentPositionMs
                                audioManager?.let { am ->
                                    val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                                    val curVol = am.getStreamVolume(AudioManager.STREAM_MUSIC)
                                    systemVolumeRatio = (curVol.toFloat() / maxVol.toFloat()).coerceIn(0f, 1f)
                                }
                            },
                            onDragEnd = {
                                if (activeDragAxis == MxDragAxis.BRIGHTNESS) {
                                    onChangeBrightness(brightnessLevel)
                                } else if (activeDragAxis == MxDragAxis.SEEK && scrubDeltaMs != 0L) {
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

            // MX Vertical Brightness Meter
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

            // MX Vertical Volume Meter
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

            // MX Horizontal Scrub Seek Preview Pill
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
            if (!isInPipMode && errMsg == null && (state.isResolvingStream || playback.isBuffering)) {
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

            // 100% Native Retry + Up Next Error Overlay (ZERO WebView, ZERO Chrome Redirect)
            if (errMsg != null && !state.isResolvingStream) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xE6090D16))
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
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Surface(
                            onClick = onRetry,
                            shape = CircleShape,
                            color = Color(0xFFE11D48),
                            border = BorderStroke(1.dp, Color(0x88FFFFFF)),
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("player_retry_btn")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Filled.Refresh, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                Text(
                                    text = stringResource(R.string.player_retry),
                                    color = Color.White,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                        if (state.relatedVideos.isNotEmpty() || state.savedQueue.isNotEmpty()) {
                            Surface(
                                onClick = onPlayNext,
                                shape = CircleShape,
                                color = Color.Transparent,
                                border = BorderStroke(1.dp, Color(0x80FFFFFF)),
                                modifier = Modifier
                                    .heightIn(min = 48.dp)
                                    .testTag("player_error_up_next_btn")
                            ) {
                                Row(
                                    modifier = Modifier
                                        .background(CrystalDarkHudSheenBrush)
                                        .padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(Icons.Filled.SkipNext, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                    Text("Up Next", color = Color.White, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                        IconButton(
                            onClick = { if (isLandscape) exitLandscapeToPortrait() else onMinimize() },
                            modifier = Modifier.testTag("player_error_minimize_btn")
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = "Close error overlay", tint = Color.White)
                        }
                    }
                }
            }

            // ==================== CRYSTAL MX CINEMA HUD CONTROLS ====================
            androidx.compose.animation.AnimatedVisibility(
                visible = !isInPipMode && showControls && errMsg == null && activeDragAxis == MxDragAxis.NONE,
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
                    // TOP BAR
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
                                            text = video.channel,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color(0xFFCBD5E1),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        if (!isLocked) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (qualities.isNotEmpty()) {
                                    MxHudCrystalPill(
                                        text = state.selectedQualityLabel,
                                        highlighted = showQualityMenu,
                                        onClick = { showQualityMenu = !showQualityMenu },
                                        modifier = Modifier.testTag("player_quality_btn")
                                    )
                                }
                                MxHudCrystalPill(
                                    text = if (state.mediaPrefs.sponsorBlock) "SB On" else "SB Off",
                                    highlighted = state.mediaPrefs.sponsorBlock,
                                    onClick = onToggleSponsorBlock,
                                    icon = Icons.Filled.Shield
                                )
                                IconButton(
                                    onClick = { onSwitchToAudio(video) },
                                    modifier = Modifier.testTag("player_audio_mode_btn")
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Headphones,
                                        contentDescription = "Audio Mode",
                                        tint = Color.White,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                if (isLandscape && state.relatedVideos.isNotEmpty()) {
                                    IconButton(
                                        onClick = { showLandscapeUpNext = !showLandscapeUpNext },
                                        modifier = Modifier.testTag("player_landscape_up_next_btn")
                                    ) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Filled.QueueMusic,
                                            contentDescription = "Up Next list",
                                            tint = Color.White,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                                if (!isLandscape) {
                                    IconButton(
                                        onClick = onClose,
                                        modifier = Modifier.testTag("player_close_btn")
                                    ) {
                                        Icon(Icons.Filled.Close, contentDescription = "Close player", tint = Color.White)
                                    }
                                }
                            }
                        }
                    }

                    // CENTER TRANSPORT ROW
                    if (!isLocked) {
                        Row(
                            modifier = Modifier.align(Alignment.Center),
                            horizontalArrangement = Arrangement.spacedBy(if (isLandscape) 34.dp else 18.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(onClick = { onSeekRelative(-10_000L) }) {
                                Icon(
                                    imageVector = Icons.Filled.Replay10,
                                    contentDescription = "Rewind 10 seconds",
                                    tint = Color.White,
                                    modifier = Modifier.size(if (isLandscape) 36.dp else 30.dp)
                                )
                            }

                            Surface(
                                onClick = onTogglePlay,
                                shape = CircleShape,
                                color = Color.Transparent,
                                shadowElevation = 10.dp,
                                border = BorderStroke(1.6.dp, RainbowCrystalRimBrush),
                                modifier = Modifier
                                    .size(if (isLandscape) 66.dp else 58.dp)
                                    .testTag("player_play_pause_btn")
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary))
                                        .glossyCrystalPolishOverlay(isSelected = true, isCircle = true),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (playback.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                        contentDescription = if (playback.isPlaying) "Pause" else "Play",
                                        tint = Color.White,
                                        modifier = Modifier.size(if (isLandscape) 34.dp else 30.dp)
                                    )
                                }
                            }

                            IconButton(onClick = { onSeekRelative(10_000L) }) {
                                Icon(
                                    imageVector = Icons.Filled.Forward10,
                                    contentDescription = "Forward 10 seconds",
                                    tint = Color.White,
                                    modifier = Modifier.size(if (isLandscape) 36.dp else 30.dp)
                                )
                            }
                        }
                    }

                    // BOTTOM CONTROLS ROW (Seekbar + Speed + Aspect + Lock + Sleep + Fullscreen)
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter)
                            .padding(
                                horizontal = if (isLandscape) 20.dp else 10.dp,
                                vertical = if (isLandscape) 12.dp else 6.dp
                            )
                    ) {
                        if (!isLocked) {
                            val totalMs = playback.durationMs.coerceAtLeast(1L)
                            val sliderVal = (playback.currentPositionMs.toFloat() / totalMs.toFloat()).coerceIn(0f, 1f)
                            Slider(
                                value = sliderVal,
                                onValueChange = { frac -> onSeekTo((frac * totalMs).toLong()) },
                                colors = SliderDefaults.colors(
                                    thumbColor = Color.White,
                                    activeTrackColor = theme.accentPrimary,
                                    inactiveTrackColor = Color(0x55FFFFFF)
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(26.dp)
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (video.isLive) "LIVE" else "${formatTimecode(playback.currentPositionMs / 1000L)} / ${formatTimecode(totalMs / 1000L)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = if (video.isLive) Color(0xFFFDA4AF) else Color.White
                                    )
                                    MxHudCrystalPill(
                                        text = "${state.mediaPrefs.playbackSpeed}x",
                                        highlighted = false,
                                        onClick = {
                                            val curIdx = SPEED_CYCLE.indexOfFirst { abs(it - state.mediaPrefs.playbackSpeed) < 0.05f }
                                            onChangeSpeed(SPEED_CYCLE[(curIdx + 1) % SPEED_CYCLE.size])
                                        }
                                    )
                                    MxHudCrystalPill(
                                        text = aspectLabel,
                                        highlighted = false,
                                        onClick = {
                                            val curIdx = ASPECT_CYCLE.indexOf(state.mediaPrefs.aspectMode)
                                            onChangeAspect(ASPECT_CYCLE[(curIdx + 1) % ASPECT_CYCLE.size])
                                        }
                                    )
                                }

                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    val sleepActive = state.playerSleepRemainingSec > 0
                                    MxHudCrystalPill(
                                        text = if (sleepActive) formatTimecode(state.playerSleepRemainingSec.toLong()) else "Sleep",
                                        highlighted = sleepActive,
                                        icon = Icons.Filled.Timer,
                                        onClick = {
                                            val currentMin = (state.playerSleepRemainingSec + 59) / 60
                                            val nextMin = when {
                                                state.playerSleepRemainingSec <= 0 -> 15
                                                currentMin <= 15 -> 30
                                                currentMin <= 30 -> 60
                                                else -> 0
                                            }
                                            onCycleSleepTimer(nextMin)
                                        }
                                    )
                                    IconButton(
                                        onClick = { isLocked = true },
                                        modifier = Modifier.testTag("player_lock_btn")
                                    ) {
                                        Icon(Icons.Filled.LockOpen, contentDescription = "Lock screen", tint = Color.White, modifier = Modifier.size(20.dp))
                                    }
                                    IconButton(
                                        onClick = { toggleLandscapeOrientation() },
                                        modifier = Modifier.testTag("player_fullscreen_btn")
                                    ) {
                                        Icon(
                                            imageVector = if (isLandscape) Icons.Filled.FullscreenExit else Icons.Filled.Fullscreen,
                                            contentDescription = if (isLandscape) "Exit fullscreen" else "Fullscreen",
                                            tint = Color.White,
                                            modifier = Modifier.size(22.dp)
                                        )
                                    }
                                }
                            }
                        } else {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                MxHudCrystalPill(
                                    text = "Unlock",
                                    highlighted = true,
                                    icon = Icons.Filled.Lock,
                                    onClick = { isLocked = false },
                                    modifier = Modifier.testTag("player_unlock_btn")
                                )
                            }
                        }
                    }
                }
            }

            // Quality Selector Popup
            if (showQualityMenu && qualities.isNotEmpty() && !isInPipMode) {
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(top = 56.dp, end = 16.dp),
                    shape = RoundedCornerShape(18.dp),
                    color = Color(0xEE0F172A),
                    border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
                ) {
                    Column(
                        modifier = Modifier.padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "Stream Quality",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color(0xFF94A3B8),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                        qualities.forEach { opt ->
                            val selected = opt.label == state.selectedQualityLabel
                            Surface(
                                onClick = {
                                    showQualityMenu = false
                                    onSelectQuality(opt)
                                },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) theme.accentPrimary.copy(alpha = 0.30f) else Color.Transparent
                            ) {
                                Row(
                                    modifier = Modifier
                                        .width(140.dp)
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = opt.label,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                        color = Color.White
                                    )
                                    if (selected) {
                                        Icon(Icons.Filled.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Landscape Slide-In Up Next Drawer
            androidx.compose.animation.AnimatedVisibility(
                visible = isLandscape && showLandscapeUpNext && !isInPipMode,
                enter = slideInHorizontally(initialOffsetX = { it }) + fadeIn(),
                exit = slideOutHorizontally(targetOffsetX = { it }) + fadeOut(),
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .fillMaxHeight()
                    .width(300.dp)
            ) {
                Surface(
                    color = Color(0xEB0F172A),
                    border = BorderStroke(1.dp, Color(0x33FFFFFF))
                ) {
                    Column(modifier = Modifier.fillMaxSize().padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Up Next", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Color.White)
                            IconButton(onClick = { showLandscapeUpNext = false }) {
                                Icon(Icons.Filled.Close, contentDescription = "Close up next", tint = Color.White)
                            }
                        }
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(state.relatedVideos, key = { it.id }) { rel ->
                                Surface(
                                    onClick = {
                                        showLandscapeUpNext = false
                                        onSelectVideo(rel)
                                    },
                                    shape = RoundedCornerShape(14.dp),
                                    color = Color(0x1EFFFFFF)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(8.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        AsyncImage(
                                            model = rel.thumbnail,
                                            contentDescription = rel.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .size(width = 92.dp, height = 54.dp)
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color.Black)
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(rel.title, style = MaterialTheme.typography.labelMedium, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                            Text(rel.channel, style = MaterialTheme.typography.labelSmall, color = Color(0xFF94A3B8), maxLines = 1)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // ==================== PORTRAIT DETAILS + CHAPTERS + UP NEXT ====================
        if (!isLandscape) {
            val inQueue = state.savedQueue.any { it.id == video.id }
            val queueIds = remember(state.savedQueue) { state.savedQueue.map { it.id }.toSet() }

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item(key = "video_header") {
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = Color.Transparent,
                        shadowElevation = if (theme.isDark) 6.dp else 4.dp,
                        border = BorderStroke(1.2.dp, crystalCardBorderBrush(theme))
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(crystalGlassSheenBrush(theme))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = video.title,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = theme.textPrimary
                            )
                            Text(
                                text = "${video.channel} · ${video.views} · ${video.publishedAt}",
                                style = MaterialTheme.typography.bodySmall,
                                color = theme.textSecondary
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                CrystalPill(
                                    label = if (inQueue) stringResource(R.string.action_queue_saved) else stringResource(R.string.action_queue_add),
                                    selected = inQueue,
                                    onClick = { onToggleQueue(video) },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = if (inQueue) Icons.Filled.Check else Icons.AutoMirrored.Filled.PlaylistAdd,
                                            contentDescription = null,
                                            tint = if (inQueue) Color.White else theme.accentPrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                                CrystalPill(
                                    label = stringResource(R.string.action_listen_audio),
                                    selected = false,
                                    onClick = { onSwitchToAudio(video) },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.Filled.Headphones,
                                            contentDescription = null,
                                            tint = theme.accentPrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                                CrystalPill(
                                    label = "Hide Channel",
                                    selected = false,
                                    onClick = { onBlockChannel(video.channel) },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.Filled.VisibilityOff,
                                            contentDescription = null,
                                            tint = theme.textSecondary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                )
                            }
                        }
                    }
                }

                if (state.chapters.isNotEmpty()) {
                    item(key = "video_chapters") {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Chapters", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = theme.textPrimary)
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(state.chapters, key = { "${it.startSec}_${it.title}" }) { ch ->
                                    CrystalPill(
                                        label = "${ch.timeLabel} · ${ch.title}",
                                        selected = false,
                                        onClick = { onSeekTo(ch.startSec * 1000L) }
                                    )
                                }
                            }
                        }
                    }
                }

                if (state.relatedVideos.isNotEmpty()) {
                    item(key = "up_next_header") {
                        Text("Up Next", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = theme.textPrimary)
                    }
                    items(state.relatedVideos, key = { it.id }) { rel ->
                        VideoFeedCard(
                            video = rel,
                            progress = state.watchProgress[rel.id],
                            inQueue = rel.id in queueIds,
                            onPlay = { onSelectVideo(rel) },
                            onToggleQueue = { onToggleQueue(rel) }
                        )
                    }
                }
            }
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
        shape = RoundedCornerShape(20.dp),
        color = Color(0xD90F172A),
        border = BorderStroke(1.2.dp, RainbowCrystalRimBrush)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
            Box(
                modifier = Modifier
                    .width(8.dp)
                    .height(100.dp)
                    .clip(CircleShape)
                    .background(Color(0x44FFFFFF))
            ) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .fillMaxHeight(value.coerceIn(0f, 1f))
                        .clip(CircleShape)
                        .background(RainbowCrystalRimBrush)
                )
            }
            Text(label, style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun MxHudCrystalPill(
    text: String,
    highlighted: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null
) {
    val theme = LocalGlobalTheme.current
    Box(
        modifier = modifier
            .minimumInteractiveComponentSize()
            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            shape = CircleShape,
            color = if (highlighted) theme.accentPrimary.copy(alpha = 0.85f) else Color(0x880F172A),
            border = BorderStroke(1.dp, Color(0x80FFFFFF))
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (icon != null) {
                    Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                }
                Text(text = text, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }
}
