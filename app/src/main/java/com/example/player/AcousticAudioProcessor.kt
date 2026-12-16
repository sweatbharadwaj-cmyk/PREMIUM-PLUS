package com.example.player

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.AudioProcessor.UnhandledAudioFormatException
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.nio.ByteBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Real-time ExoPlayer PCM AudioProcessor that:
 * 1. Performs true circular stereo LFO panning when 8D Audio mode is enabled.
 * 2. Measures real multi-band audio energy (sub-bass, low-mid, vocals, presence, brilliance)
 *    directly from decoded PCM samples to drive the live CosmicVisualizerCanvas bars.
 */
@OptIn(UnstableApi::class)
class AcousticAudioProcessor : BaseAudioProcessor() {
    companion object {
        const val BAR_COUNT = 20
        private const val EMIT_INTERVAL_NS = 32_000_000L // ~31 fps
    }

    @Volatile
    var enable8DPanning: Boolean = false

    @Volatile
    var orbitHz: Float = 0.22f

    @Volatile
    var bandWeights: FloatArray = FloatArray(BAR_COUNT) { 1.0f }

    private val _bars = MutableStateFlow(FloatArray(BAR_COUNT) { 0.14f })
    val bars: StateFlow<FloatArray> = _bars.asStateFlow()

    private var panPhaseRad: Double = 0.0
    private var lastEmitNs: Long = 0L

    // Simple 1-pole filters for real-time frequency band energy separation
    private var lpSub: Float = 0f
    private var lpLowMid: Float = 0f
    private var lpMid: Float = 0f
    private var prevSample: Float = 0f

    private var accSub: Float = 0f
    private var accLowMid: Float = 0f
    private var accMid: Float = 0f
    private var accHigh: Float = 0f
    private var accLeft: Float = 0f
    private var accRight: Float = 0f
    private var accSamples: Int = 0

    override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
            throw UnhandledAudioFormatException(inputAudioFormat)
        }
        if (inputAudioFormat.channelCount <= 0) {
            return AudioFormat.NOT_SET
        }
        return inputAudioFormat
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return

        val channels = inputAudioFormat.channelCount.coerceAtLeast(1)
        val sampleRate = inputAudioFormat.sampleRate.coerceAtLeast(8000)
        val bytesPerFrame = channels * 2
        val frameCount = remaining / bytesPerFrame
        if (frameCount <= 0) return

        val outBuffer = replaceOutputBuffer(frameCount * bytesPerFrame)
        val phaseStep = (2.0 * PI * orbitHz.coerceAtLeast(0.08f)) / sampleRate.toDouble()
        val do8D = enable8DPanning && channels == 2

        for (frame in 0 until frameCount) {
            if (channels == 2) {
                val rawL = inputBuffer.short
                val rawR = inputBuffer.short

                val normL = rawL / 32768f
                val normR = rawR / 32768f
                val mono = (normL + normR) * 0.5f

                // Real-time crossover energy tracking
                lpSub += 0.025f * (mono - lpSub)
                lpLowMid += 0.11f * (mono - lpLowMid)
                lpMid += 0.34f * (mono - lpMid)
                val high = mono - prevSample
                prevSample = mono

                val lowMidBand = lpLowMid - lpSub
                val midBand = lpMid - lpLowMid

                accSub += lpSub * lpSub
                accLowMid += lowMidBand * lowMidBand
                accMid += midBand * midBand
                accHigh += high * high
                accLeft += abs(normL)
                accRight += abs(normR)
                accSamples++

                if (do8D) {
                    panPhaseRad += phaseStep
                    if (panPhaseRad > 2.0 * PI) panPhaseRad -= 2.0 * PI

                    val pan = ((sin(panPhaseRad) + 1.0) * 0.5).toFloat() // 0f..1f
                    // Constant-power stereo orbit with subtle opposite-ear bleed for natural 8D room feel
                    val gainL = cos(pan * (PI * 0.5)).toFloat() * 0.88f + 0.18f
                    val gainR = sin(pan * (PI * 0.5)).toFloat() * 0.88f + 0.18f
                    val cross = mono * 0.16f

                    val outL = ((normL * gainL + cross) * 32767f).toInt().coerceIn(-32768, 32767).toShort()
                    val outR = ((normR * gainR + cross) * 32767f).toInt().coerceIn(-32768, 32767).toShort()
                    outBuffer.putShort(outL)
                    outBuffer.putShort(outR)
                } else {
                    outBuffer.putShort(rawL)
                    outBuffer.putShort(rawR)
                }
            } else {
                var sum = 0f
                for (ch in 0 until channels) {
                    val s = inputBuffer.short
                    outBuffer.putShort(s)
                    sum += s / 32768f
                }
                val mono = sum / channels
                lpSub += 0.025f * (mono - lpSub)
                lpLowMid += 0.11f * (mono - lpLowMid)
                lpMid += 0.34f * (mono - lpMid)
                val high = mono - prevSample
                prevSample = mono

                accSub += lpSub * lpSub
                accLowMid += (lpLowMid - lpSub) * (lpLowMid - lpSub)
                accMid += (lpMid - lpLowMid) * (lpMid - lpLowMid)
                accHigh += high * high
                accLeft += abs(mono)
                accRight += abs(mono)
                accSamples++
            }
        }

        outBuffer.flip()
        maybeEmitSpectrum()
    }

    private fun maybeEmitSpectrum() {
        val now = System.nanoTime()
        if (accSamples < 128 || now - lastEmitNs < EMIT_INTERVAL_NS) return
        lastEmitNs = now

        val n = accSamples.toFloat()
        val eSub = (sqrt(accSub / n) * 4.2f).coerceIn(0f, 1f)
        val eLowMid = (sqrt(accLowMid / n) * 5.0f).coerceIn(0f, 1f)
        val eMid = (sqrt(accMid / n) * 5.6f).coerceIn(0f, 1f)
        val eHigh = (sqrt(accHigh / n) * 6.5f).coerceIn(0f, 1f)
        val eL = (accLeft / n * 3.4f).coerceIn(0f, 1f)
        val eR = (accRight / n * 3.4f).coerceIn(0f, 1f)

        accSub = 0f
        accLowMid = 0f
        accMid = 0f
        accHigh = 0f
        accLeft = 0f
        accRight = 0f
        accSamples = 0

        val prev = _bars.value
        val next = FloatArray(BAR_COUNT)
        val weights = bandWeights
        for (i in 0 until BAR_COUNT) {
            // Symmetric 20-bar distribution blending real left/right channel stereo & 4 frequency bands
            val distFromCenter = abs(i - (BAR_COUNT - 1) / 2f) / ((BAR_COUNT - 1) / 2f)
            val stereoSide = if (i < BAR_COUNT / 2) eL else eR
            val rawEnergy = when {
                distFromCenter < 0.25f -> eMid * 0.65f + eLowMid * 0.35f
                distFromCenter < 0.55f -> eLowMid * 0.55f + eSub * 0.25f + stereoSide * 0.20f
                distFromCenter < 0.80f -> eSub * 0.50f + eHigh * 0.25f + stereoSide * 0.25f
                else -> eHigh * 0.60f + stereoSide * 0.40f
            }
            val weighted = (0.10f + rawEnergy * weights.getOrElse(i) { 1f } * 0.90f).coerceIn(0.08f, 1.0f)
            next[i] = prev[i] * 0.35f + weighted * 0.65f
        }
        _bars.value = next
    }

    fun resetLevels() {
        _bars.value = FloatArray(BAR_COUNT) { 0.12f }
    }

    override fun onFlush() {
        lpSub = 0f
        lpLowMid = 0f
        lpMid = 0f
        prevSample = 0f
        accSub = 0f
        accLowMid = 0f
        accMid = 0f
        accHigh = 0f
        accLeft = 0f
        accRight = 0f
        accSamples = 0
    }

    override fun onReset() {
        onFlush()
        panPhaseRad = 0.0
        resetLevels()
    }
}
