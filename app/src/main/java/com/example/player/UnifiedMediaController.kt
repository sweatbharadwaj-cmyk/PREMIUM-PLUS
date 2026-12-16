package com.example.player

import android.content.ComponentName
import android.content.Context
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.PresetReverb
import android.media.audiofx.Virtualizer
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.MergingMediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.example.model.AcousticPreset
import com.example.model.AcousticPresets
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class ActivePlaybackMode { NONE, VIDEO, MUSIC, RADIO }

data class PlaybackSnapshot(
    val mode: ActivePlaybackMode = ActivePlaybackMode.NONE,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val currentPositionMs: Long = 0L,
    val durationMs: Long = 0L,
    val playbackSpeed: Float = 1.0f,
    val isBoostActive: Boolean = false,
    val pitch: Float = 1.0f,
    val volume: Float = 0.85f,
    val errorMessage: String? = null
)

@OptIn(UnstableApi::class)
class UnifiedMediaController(context: Context) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    val exoPlayer: ExoPlayer = SharedMediaEngine.getOrCreatePlayer(appContext)
    private val acousticProcessor: AcousticAudioProcessor = SharedMediaEngine.acousticProcessor
    val visualizerBars: StateFlow<FloatArray> = acousticProcessor.bars

    private val _snapshot = MutableStateFlow(PlaybackSnapshot())
    val snapshot: StateFlow<PlaybackSnapshot> = _snapshot.asStateFlow()

    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var virtualizer: Virtualizer? = null
    private var presetReverb: PresetReverb? = null
    private var attachedAudioSessionId: Int = C.AUDIO_SESSION_ID_UNSET
    private var currentPreset: AcousticPreset = AcousticPresets.ALL.first()
    private var positionJob: Job? = null
    private var baseSpeedBeforeBoost: Float = 1.0f
    private var sessionControllerFuture: ListenableFuture<MediaController>? = null

    var onTrackEnded: (() -> Unit)? = null
    var onStreamError: ((String) -> Boolean)? = null

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            _snapshot.update { it.copy(isPlaying = isPlaying) }
            if (!isPlaying) {
                acousticProcessor.resetLevels()
            }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            val buffering = playbackState == Player.STATE_BUFFERING
            val dur = exoPlayer.duration.takeIf { it > 0L && it != C.TIME_UNSET } ?: 0L
            _snapshot.update {
                it.copy(
                    isBuffering = buffering,
                    durationMs = if (dur > 0L) dur else it.durationMs,
                    errorMessage = if (playbackState == Player.STATE_READY) null else it.errorMessage
                )
            }
            if (playbackState == Player.STATE_READY) {
                applyAcousticPreset(currentPreset)
            }
            if (playbackState == Player.STATE_ENDED) {
                acousticProcessor.resetLevels()
                onTrackEnded?.invoke()
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            acousticProcessor.resetLevels()
            val msg = error.localizedMessage ?: "Stream playback interrupted"
            val handledByFallback = onStreamError?.invoke(msg) == true
            if (!handledByFallback) {
                _snapshot.update {
                    it.copy(
                        isBuffering = false,
                        isPlaying = false,
                        errorMessage = msg
                    )
                }
            }
        }
    }

    init {
        exoPlayer.addListener(playerListener)
        applyAcousticPreset(currentPreset)

        positionJob = scope.launch {
            while (true) {
                val pos = exoPlayer.currentPosition.coerceAtLeast(0L)
                val dur = exoPlayer.duration.takeIf { it > 0L && it != C.TIME_UNSET } ?: 0L
                _snapshot.update { cur ->
                    if (cur.currentPositionMs != pos || (dur > 0L && cur.durationMs != dur)) {
                        cur.copy(
                            currentPositionMs = pos,
                            durationMs = if (dur > 0L) dur else cur.durationMs
                        )
                    } else {
                        cur
                    }
                }
                delay(350L)
            }
        }
    }

    private fun ensureMediaServiceConnected() {
        if (sessionControllerFuture != null) return
        runCatching {
            val token = SessionToken(
                appContext,
                ComponentName(appContext, NativeMediaPlaybackService::class.java)
            )
            sessionControllerFuture = MediaController.Builder(appContext, token).buildAsync()
        }
    }

    fun playStream(
        videoUrl: String,
        audioUrl: String? = null,
        isHls: Boolean = false,
        userAgent: String = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36",
        mode: ActivePlaybackMode,
        title: String = "Alpha Premium Plus",
        artist: String = "Crystal Cinema",
        artworkUrl: String? = null,
        startPositionMs: Long = 0L,
        speed: Float = _snapshot.value.playbackSpeed,
        pitch: Float = _snapshot.value.pitch
    ) {
        if (videoUrl.isBlank()) {
            reportStreamError("Stream link was empty. Trying backup…", mode)
            return
        }
        ensureMediaServiceConnected()
        val safeSpeed = speed.coerceIn(0.5f, 2.5f)
        val safePitch = pitch.coerceIn(0.5f, 2.0f)
        baseSpeedBeforeBoost = safeSpeed

        _snapshot.update {
            it.copy(
                mode = mode,
                isBuffering = true,
                errorMessage = null,
                currentPositionMs = startPositionMs,
                durationMs = if (startPositionMs > 0L) it.durationMs else 0L,
                playbackSpeed = safeSpeed,
                isBoostActive = false,
                pitch = safePitch
            )
        }

        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(userAgent)
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(10_000)
            .setReadTimeoutMs(15_000)

        val metadata = MediaMetadata.Builder()
            .setTitle(title)
            .setArtist(artist)
            .apply {
                val safeArt = artworkUrl?.trim()?.takeIf { it.startsWith("http") }
                if (safeArt != null) {
                    setArtworkUri(Uri.parse(safeArt))
                }
            }
            .build()

        val mediaItem = MediaItem.Builder()
            .setUri(videoUrl)
            .setMediaMetadata(metadata)
            .build()

        val looksLikeHls = isHls || videoUrl.contains(".m3u8", ignoreCase = true) || videoUrl.contains("manifest/hls", ignoreCase = true)

        val fastErrorPolicy = DefaultLoadErrorHandlingPolicy(1)
        val mediaSource = when {
            looksLikeHls -> {
                HlsMediaSource.Factory(httpFactory)
                    .setAllowChunklessPreparation(true)
                    .setLoadErrorHandlingPolicy(fastErrorPolicy)
                    .createMediaSource(mediaItem)
            }
            !audioUrl.isNullOrBlank() && audioUrl != videoUrl -> {
                val videoSource = ProgressiveMediaSource.Factory(httpFactory)
                    .setLoadErrorHandlingPolicy(fastErrorPolicy)
                    .createMediaSource(mediaItem)
                val audioSource = ProgressiveMediaSource.Factory(httpFactory)
                    .setLoadErrorHandlingPolicy(fastErrorPolicy)
                    .createMediaSource(MediaItem.fromUri(audioUrl))
                MergingMediaSource(true, videoSource, audioSource)
            }
            else -> {
                ProgressiveMediaSource.Factory(httpFactory)
                    .setLoadErrorHandlingPolicy(fastErrorPolicy)
                    .createMediaSource(mediaItem)
            }
        }

        exoPlayer.setMediaSource(mediaSource)
        exoPlayer.playbackParameters = PlaybackParameters(safeSpeed, safePitch)
        exoPlayer.volume = _snapshot.value.volume
        exoPlayer.prepare()
        if (startPositionMs > 0L) {
            exoPlayer.seekTo(startPositionMs)
        }
        exoPlayer.playWhenReady = true
    }

    fun playUri(
        uri: String,
        mode: ActivePlaybackMode,
        title: String = "Live Radio",
        artist: String = "Crystal FM",
        artworkUrl: String? = null,
        startPositionMs: Long = 0L,
        speed: Float = _snapshot.value.playbackSpeed,
        pitch: Float = _snapshot.value.pitch,
        userAgent: String = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36"
    ) {
        playStream(
            videoUrl = uri,
            audioUrl = null,
            isHls = uri.contains(".m3u8", ignoreCase = true),
            userAgent = userAgent,
            mode = mode,
            title = title,
            artist = artist,
            artworkUrl = artworkUrl,
            startPositionMs = startPositionMs,
            speed = speed,
            pitch = pitch
        )
    }

    fun setTemporaryBoostSpeed(active: Boolean) {
        if (active) {
            if (!_snapshot.value.isBoostActive) {
                baseSpeedBeforeBoost = _snapshot.value.playbackSpeed
            }
            exoPlayer.playbackParameters = PlaybackParameters(2.0f, _snapshot.value.pitch)
            _snapshot.update { it.copy(isBoostActive = true) }
        } else if (_snapshot.value.isBoostActive) {
            exoPlayer.playbackParameters = PlaybackParameters(baseSpeedBeforeBoost, _snapshot.value.pitch)
            _snapshot.update { it.copy(isBoostActive = false, playbackSpeed = baseSpeedBeforeBoost) }
        }
    }

    fun togglePlayPause() {
        if (exoPlayer.isPlaying) {
            exoPlayer.pause()
        } else {
            if (exoPlayer.playbackState == Player.STATE_ENDED) {
                exoPlayer.seekTo(0L)
            }
            exoPlayer.play()
        }
    }

    fun replayCurrent() {
        exoPlayer.seekTo(0L)
        exoPlayer.playWhenReady = true
        exoPlayer.play()
        _snapshot.update { it.copy(currentPositionMs = 0L, errorMessage = null) }
    }

    fun reportStreamError(
        message: String,
        mode: ActivePlaybackMode = _snapshot.value.mode
    ) {
        _snapshot.update {
            it.copy(
                mode = if (mode != ActivePlaybackMode.NONE) mode else it.mode,
                isBuffering = false,
                isPlaying = false,
                errorMessage = message
            )
        }
    }

    fun pause() {
        exoPlayer.pause()
    }

    fun stop() {
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        acousticProcessor.resetLevels()
        _snapshot.update {
            it.copy(
                mode = ActivePlaybackMode.NONE,
                isPlaying = false,
                isBuffering = false,
                isBoostActive = false,
                currentPositionMs = 0L,
                durationMs = 0L,
                errorMessage = null
            )
        }
    }

    fun seekTo(positionMs: Long) {
        val safe = positionMs.coerceAtLeast(0L)
        exoPlayer.seekTo(safe)
        _snapshot.update { it.copy(currentPositionMs = safe) }
    }

    fun seekRelative(deltaMs: Long) {
        val target = (exoPlayer.currentPosition + deltaMs).coerceAtLeast(0L)
        val dur = exoPlayer.duration.takeIf { it > 0L && it != C.TIME_UNSET }
        seekTo(if (dur != null) target.coerceAtMost(dur) else target)
    }

    fun setPlaybackSpeedAndPitch(speed: Float, pitch: Float = _snapshot.value.pitch) {
        val clampedSpeed = speed.coerceIn(0.5f, 2.5f)
        val clampedPitch = pitch.coerceIn(0.5f, 2.0f)
        baseSpeedBeforeBoost = clampedSpeed
        exoPlayer.playbackParameters = PlaybackParameters(clampedSpeed, clampedPitch)
        _snapshot.update { it.copy(playbackSpeed = clampedSpeed, pitch = clampedPitch, isBoostActive = false) }
    }

    fun setVolume(vol: Float) {
        val clamped = vol.coerceIn(0f, 1f)
        exoPlayer.volume = clamped
        _snapshot.update { it.copy(volume = clamped) }
    }

    fun applyAcousticPreset(preset: AcousticPreset) {
        currentPreset = preset

        // Software DSP: real-time 8D stereo panning + spectrum band shaping
        acousticProcessor.enable8DPanning = preset.enable8DPanning
        acousticProcessor.orbitHz = preset.orbitSpeed.coerceAtLeast(0.18f)
        acousticProcessor.bandWeights = FloatArray(AcousticAudioProcessor.BAR_COUNT) { idx ->
            preset.barWeights.getOrElse(idx % preset.barWeights.size) { 1f }
        }

        val sessionId = exoPlayer.audioSessionId
        if (sessionId == C.AUDIO_SESSION_ID_UNSET || sessionId <= 0) return

        if (attachedAudioSessionId != sessionId) {
            releaseAudioEffects()
            attachedAudioSessionId = sessionId
        }

        runCatching {
            if (equalizer == null) {
                equalizer = Equalizer(0, sessionId).apply { enabled = true }
            }
            equalizer?.let { eq ->
                val numBands = eq.numberOfBands.toInt()
                val range = eq.bandLevelRange
                val minLvl = range[0].toInt()
                val maxLvl = range[1].toInt()
                for (band in 0 until numBands) {
                    val target = preset.eqBandsMb.getOrElse(band) { 0 }.toInt()
                        .coerceIn(minLvl, maxLvl).toShort()
                    eq.setBandLevel(band.toShort(), target)
                }
            }
        }

        runCatching {
            if (bassBoost == null) {
                bassBoost = BassBoost(0, sessionId).apply { enabled = true }
            }
            bassBoost?.let { bb ->
                if (bb.strengthSupported) {
                    bb.setStrength(preset.bassBoostStrength.coerceIn(0, 1000))
                }
            }
        }

        runCatching {
            if (virtualizer == null) {
                virtualizer = Virtualizer(0, sessionId).apply { enabled = true }
            }
            virtualizer?.let { virt ->
                if (virt.strengthSupported) {
                    virt.enabled = preset.virtualizerStrength > 0
                    virt.setStrength(preset.virtualizerStrength.coerceIn(0, 1000))
                }
            }
        }

        runCatching {
            if (presetReverb == null) {
                presetReverb = PresetReverb(0, sessionId)
            }
            presetReverb?.let { rev ->
                rev.preset = preset.reverbPreset
                rev.enabled = preset.reverbPreset != PresetReverb.PRESET_NONE
            }
        }
    }

    private fun releaseAudioEffects() {
        runCatching { equalizer?.release() }
        runCatching { bassBoost?.release() }
        runCatching { virtualizer?.release() }
        runCatching { presetReverb?.release() }
        equalizer = null
        bassBoost = null
        virtualizer = null
        presetReverb = null
    }

    fun release() {
        positionJob?.cancel()
        exoPlayer.removeListener(playerListener)
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        acousticProcessor.resetLevels()
        releaseAudioEffects()
        sessionControllerFuture?.let { MediaController.releaseFuture(it) }
        sessionControllerFuture = null
    }
}
